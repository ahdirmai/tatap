import { Head, usePage } from '@inertiajs/react'
import { Check, FileText, Plus, RefreshCw, ShieldCheck, X } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest, formatDateId } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'
import { StatusBadge } from '../components/ui/StatusBadge'
import { QrMatrix } from '../components/ui/QrMatrix'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PageHead,
  errorText,
} from '../components/datapages/ui'

interface DocumentRow {
  id: string
  type: string
  requested_by: string
  requested_by_name: string
  subject_user_id: string | null
  subject_user_name: string | null
  title: string
  payload: {
    description?: string
    effective_date?: string
    end_date?: string
    destination?: string
    reference_number?: string
  } | null
  status: string
  decided_by: string | null
  decided_by_name: string | null
  decided_at: string | null
  decision_note: string | null
  verification_code: string | null
  verify_url: string | null
  created_at: string
}

interface Student {
  id: string
  identity_number: string
  full_name: string
}

const TYPE_LABEL: Record<string, string> = {
  SURAT_TUGAS: 'Surat tugas',
  DISPENSASI: 'Dispensasi',
  LAINNYA: 'Lainnya',
}

const STATUS_TONE: Record<string, 'warning' | 'present' | 'danger' | 'neutral'> = {
  PENDING: 'warning',
  APPROVED: 'present',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
}

export default function DocumentsApproval({
  canRequest,
  canDecide,
  initialMode,
}: {
  canRequest: boolean
  canDecide: boolean
  initialMode: string
}) {
  const { auth } = usePage<SharedPageProps>().props
  const [mode, setMode] = useState<'list' | 'request'>(
    initialMode === 'request' && canRequest ? 'request' : 'list'
  )
  const [rows, setRows] = useState<DocumentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [type, setType] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [requestType, setRequestType] = useState('SURAT_TUGAS')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [effectiveDate, setEffectiveDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [destination, setDestination] = useState('')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [subjectUserId, setSubjectUserId] = useState('')
  const [subjectQuery, setSubjectQuery] = useState('')
  const [students, setStudents] = useState<Student[]>([])
  const [studentsError, setStudentsError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [decideTarget, setDecideTarget] = useState<{ row: DocumentRow; decision: 'APPROVED' | 'REJECTED' } | null>(
    null
  )
  const [decisionNote, setDecisionNote] = useState('')
  const [decideError, setDecideError] = useState<string | null>(null)
  const [decideBusy, setDecideBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    if (type) params.set('type', type)
    try {
      const res = await apiRequest<{ data: DocumentRow[] }>(
        `/api/v1/documents${params.size > 0 ? `?${params.toString()}` : ''}`
      )
      setRows(res.data)
    } catch (err) {
      setError(errorText(err, 'Daftar dokumen gagal dimuat.'))
    } finally {
      setLoading(false)
    }
  }, [status, type])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (mode !== 'request' || !canRequest) return
    const t = window.setTimeout(() => {
      void (async () => {
        setStudentsError(null)
        try {
          const params = new URLSearchParams({ per_page: '10' })
          if (subjectQuery.trim()) params.set('q', subjectQuery.trim())
          const res = await apiRequest<{ data: Student[] }>(`/api/v1/master/students?${params.toString()}`)
          setStudents(res.data)
        } catch (err) {
          setStudents([])
          setStudentsError(errorText(err, 'Pencarian siswa tidak tersedia untuk akun ini.'))
        }
      })()
    }, 350)
    return () => window.clearTimeout(t)
  }, [mode, canRequest, subjectQuery])

  const selected = rows.find((r) => r.id === selectedId) ?? rows[0] ?? null

  const submitRequest = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFormError(null)
    if (!title.trim() || title.trim().length < 3) {
      setFormError('Judul wajib diisi minimal 3 karakter.')
      return
    }
    if (!description.trim() || description.trim().length < 5) {
      setFormError('Ringkasan kebutuhan wajib diisi minimal 5 karakter.')
      return
    }
    if (effectiveDate && endDate && endDate < effectiveDate) {
      setFormError('Tanggal selesai tidak boleh sebelum tanggal mulai.')
      return
    }
    setSubmitting(true)
    try {
      await apiRequest('/api/v1/documents', {
        method: 'POST',
        body: {
          type: requestType,
          title: title.trim(),
          subject_user_id: subjectUserId || null,
          payload: {
            description: description.trim(),
            effective_date: effectiveDate || null,
            end_date: endDate || null,
            destination: destination.trim() || null,
            reference_number: referenceNumber.trim() || null,
          },
        },
      })
      setNotice('Pengajuan dokumen dikirim dan menunggu keputusan.')
      setTitle('')
      setDescription('')
      setEffectiveDate('')
      setEndDate('')
      setDestination('')
      setReferenceNumber('')
      setSubjectUserId('')
      setMode('list')
      await load()
    } catch (err) {
      setFormError(errorText(err, 'Pengajuan dokumen gagal dikirim.'))
    } finally {
      setSubmitting(false)
    }
  }

  const submitDecision = async () => {
    if (!decideTarget) return
    if (decisionNote.trim() === '') {
      setDecideError('Catatan keputusan wajib diisi untuk jejak audit.')
      return
    }
    setDecideBusy(true)
    setDecideError(null)
    try {
      await apiRequest(`/api/v1/documents/${decideTarget.row.id}/decide`, {
        method: 'POST',
        body: { decision: decideTarget.decision, decision_note: decisionNote.trim() },
      })
      setNotice(
        decideTarget.decision === 'APPROVED'
          ? 'Dokumen disetujui dan kode verifikasi diterbitkan.'
          : 'Pengajuan dokumen ditolak dengan catatan.'
      )
      setDecideTarget(null)
      setDecisionNote('')
      await load()
    } catch (err) {
      setDecideError(errorText(err, 'Keputusan dokumen gagal disimpan.'))
    } finally {
      setDecideBusy(false)
    }
  }

  const canDecideRow = (row: DocumentRow) =>
    canDecide && row.status === 'PENDING' && row.requested_by !== auth.user?.id

  return (
    <TatapLayout active="documents">
      <Head title="Persetujuan Dokumen — TATAP" />
      <main id="main-content" className="page">
        <PageHead
          kicker="Kotak persetujuan · Dokumen sekolah"
          title="Pengajuan dan persetujuan dokumen"
          sub="Surat tugas, dispensasi, dan dokumen lain. QR dan kode verifikasi hanya memeriksa keaslian internal — bukan tanda tangan elektronik tersertifikasi."
          actions={
            <>
              <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
                <RefreshCw className="size-4" strokeWidth={1.75} aria-hidden="true" />
                Muat ulang
              </button>
              {canRequest && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setMode(mode === 'request' ? 'list' : 'request')}
                >
                  <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  {mode === 'request' ? 'Lihat daftar' : 'Ajukan dokumen'}
                </button>
              )}
            </>
          }
        />

        {notice && (
          <div className="alert info mb-4" role="status" aria-live="polite">
            <div>{notice}</div>
          </div>
        )}

        {mode === 'request' && canRequest ? (
          <div className="bento">
            <form className="card span-7" onSubmit={(e) => void submitRequest(e)}>
              <div className="card-head">
                <div>
                  <h2>Pengajuan dokumen baru</h2>
                  <p className="card-sub">Pengajuan diteruskan ke kepala sekolah untuk diputuskan.</p>
                </div>
                <FileText className="size-5 text-[var(--muted-strong)]" strokeWidth={1.6} aria-hidden="true" />
              </div>
              {formError && (
                <div className="alert error mb-4" role="alert" aria-live="assertive">
                  <div>{formError}</div>
                </div>
              )}
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="doc-type">Jenis dokumen</label>
                  <select id="doc-type" className="select" value={requestType} onChange={(e) => setRequestType(e.target.value)}>
                    {Object.entries(TYPE_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="doc-ref">Nomor referensi (opsional)</label>
                  <input
                    id="doc-ref"
                    className="input"
                    value={referenceNumber}
                    onChange={(e) => setReferenceNumber(e.target.value)}
                    maxLength={60}
                  />
                </div>
                <div className="field full">
                  <label htmlFor="doc-title">Judul pengajuan</label>
                  <input
                    id="doc-title"
                    className="input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Surat tugas pendampingan lomba"
                    required
                    minLength={3}
                    maxLength={150}
                  />
                </div>
                <div className="field full">
                  <label htmlFor="doc-description">Ringkasan kebutuhan</label>
                  <textarea
                    id="doc-description"
                    className="textarea"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Jelaskan keperluan dokumen secara singkat."
                    required
                    minLength={5}
                    maxLength={2000}
                  />
                </div>
                <div className="field">
                  <label htmlFor="doc-effective">Tanggal mulai (opsional)</label>
                  <input
                    id="doc-effective"
                    type="date"
                    className="input"
                    value={effectiveDate}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="doc-end">Tanggal selesai (opsional)</label>
                  <input
                    id="doc-end"
                    type="date"
                    className="input"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
                <div className="field full">
                  <label htmlFor="doc-destination">Tujuan (opsional)</label>
                  <input
                    id="doc-destination"
                    className="input"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="Contoh: Panitia lomba kabupaten"
                    maxLength={150}
                  />
                </div>
                <div className="field full">
                  <label htmlFor="doc-subject">Siswa terkait (opsional)</label>
                  <input
                    id="doc-subject"
                    className="input"
                    value={subjectQuery}
                    onChange={(e) => setSubjectQuery(e.target.value)}
                    placeholder="Cari nama atau NISN"
                  />
                  {studentsError && <p className="text-xs text-[var(--on-amber)]">{studentsError}</p>}
                  {students.length > 0 && (
                    <select
                      className="select mt-1"
                      aria-label="Pilih siswa terkait"
                      value={subjectUserId}
                      onChange={(e) => setSubjectUserId(e.target.value)}
                    >
                      <option value="">Tidak terkait siswa tertentu</option>
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name} · {s.identity_number}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button type="button" className="btn" onClick={() => setMode('list')}>
                  Batal
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Mengirim…' : 'Kirim pengajuan'}
                </button>
              </div>
            </form>
            <div className="card span-5">
              <div className="card-head">
                <div>
                  <h2>Alur persetujuan</h2>
                  <p className="card-sub">Dari pengajuan sampai kode verifikasi.</p>
                </div>
              </div>
              <ol className="stack text-sm text-[var(--muted-strong)]">
                <li>1. Pemohon mengisi jenis, judul, dan ringkasan kebutuhan.</li>
                <li>2. Kepala sekolah memutuskan dengan catatan wajib.</li>
                <li>3. Persetujuan menerbitkan kode verifikasi dan tautan publik.</li>
                <li>4. Halaman verifikasi hanya menampilkan metadata non-PII.</li>
              </ol>
              <div className="alert info mt-4">
                <ShieldCheck className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <strong>Bukan TTE tersertifikasi</strong>
                  Verifikasi memeriksa keaslian internal dokumen sekolah, bukan tanda tangan elektronik bersertifikat.
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bento">
            <div className="card span-4">
              <div className="card-head flex-wrap gap-3">
                <div>
                  <h2>Daftar pengajuan</h2>
                  <p className="card-sub">
                    {rows.filter((r) => r.status === 'PENDING').length} menunggu tindakan
                  </p>
                </div>
              </div>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="doc-filter-status">Status</label>
                  <select id="doc-filter-status" className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="">Semua</option>
                    <option value="PENDING">PENDING</option>
                    <option value="APPROVED">APPROVED</option>
                    <option value="REJECTED">REJECTED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="doc-filter-type">Jenis</label>
                  <select id="doc-filter-type" className="select" value={type} onChange={(e) => setType(e.target.value)}>
                    <option value="">Semua</option>
                    {Object.entries(TYPE_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4">
                {loading ? (
                  <LoadingState />
                ) : error ? (
                  <ErrorState message={error} onRetry={() => void load()} />
                ) : rows.length === 0 ? (
                  <EmptyState title="Belum ada dokumen" description="Ubah filter atau ajukan dokumen baru." />
                ) : (
                  <ul className="stack" aria-live="polite">
                    {rows.map((row) => (
                      <li key={row.id}>
                        <button
                          type="button"
                          className={`w-full rounded-xl border p-3 text-left ${
                            selected?.id === row.id
                              ? 'border-[var(--ink)] bg-[var(--lime)]/20'
                              : 'border-[var(--line)]'
                          }`}
                          onClick={() => setSelectedId(row.id)}
                          aria-pressed={selected?.id === row.id}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge tone={STATUS_TONE[row.status] ?? 'neutral'}>{row.status}</StatusBadge>
                            <span className="text-[11px] text-[var(--muted-strong)]">
                              {TYPE_LABEL[row.type] ?? row.type}
                            </span>
                          </div>
                          <div className="mt-1.5 text-sm font-semibold">{row.title}</div>
                          <div className="text-xs text-[var(--muted-strong)]">
                            {row.requested_by_name} · {formatDateId(row.created_at)}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="card span-8">
              {selected ? (
                <>
                  <div className="card-head flex-wrap gap-3">
                    <div>
                      <div className="card-title">{TYPE_LABEL[selected.type] ?? selected.type}</div>
                      <h2>{selected.title}</h2>
                      <p className="card-sub">
                        Diajukan oleh {selected.requested_by_name} pada {formatDateId(selected.created_at)}
                        {selected.subject_user_name ? ` · untuk ${selected.subject_user_name}` : ''}
                      </p>
                    </div>
                    <StatusBadge tone={STATUS_TONE[selected.status] ?? 'neutral'}>{selected.status}</StatusBadge>
                  </div>

                  <dl className="grid grid-cols-1 gap-3 text-sm md:grid-cols-2">
                    <div className="rounded-xl border border-[var(--line)] p-3">
                      <dt className="text-xs text-[var(--muted-strong)]">Jenis</dt>
                      <dd className="font-semibold">{TYPE_LABEL[selected.type] ?? selected.type}</dd>
                    </div>
                    <div className="rounded-xl border border-[var(--line)] p-3">
                      <dt className="text-xs text-[var(--muted-strong)]">Referensi</dt>
                      <dd className="font-semibold">{selected.payload?.reference_number ?? '—'}</dd>
                    </div>
                    <div className="rounded-xl border border-[var(--line)] p-3">
                      <dt className="text-xs text-[var(--muted-strong)]">Tanggal kegiatan</dt>
                      <dd className="font-semibold">
                        {selected.payload?.effective_date
                          ? `${formatDateId(selected.payload.effective_date)}${
                              selected.payload.end_date ? ` – ${formatDateId(selected.payload.end_date)}` : ''
                            }`
                          : '—'}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-[var(--line)] p-3">
                      <dt className="text-xs text-[var(--muted-strong)]">Tujuan</dt>
                      <dd className="font-semibold">{selected.payload?.destination ?? '—'}</dd>
                    </div>
                    <div className="rounded-xl border border-[var(--line)] p-3 md:col-span-2">
                      <dt className="text-xs text-[var(--muted-strong)]">Ringkasan</dt>
                      <dd>{selected.payload?.description ?? '—'}</dd>
                    </div>
                  </dl>

                  {selected.status === 'APPROVED' && selected.verification_code && (
                    <div className="mt-4 flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--line)] p-4">
                      {selected.verify_url && (
                        <QrMatrix value={selected.verify_url} size={132} label="QR verifikasi dokumen" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs text-[var(--muted-strong)]">Kode verifikasi</div>
                        <div className="mono break-all text-sm font-semibold">{selected.verification_code}</div>
                        {selected.verify_url && (
                          <a className="card-link mt-1" href={selected.verify_url} target="_blank" rel="noreferrer">
                            Buka /verify/{selected.verification_code}
                          </a>
                        )}
                        <p className="mt-1 text-xs text-[var(--muted-strong)]">
                          Verifikasi keaslian internal; bukan TTE tersertifikasi.
                        </p>
                      </div>
                    </div>
                  )}

                  {selected.status !== 'PENDING' && (
                    <div className={`alert mt-4 ${selected.status === 'APPROVED' ? 'info' : 'error'}`}>
                      <div>
                        <strong>Sudah diproses</strong>
                        {selected.decided_by_name
                          ? `Diputuskan oleh ${selected.decided_by_name} pada ${formatDateId(selected.decided_at)}.`
                          : 'Dokumen telah diputuskan.'}
                        {selected.decision_note && (
                          <span className="mt-1 block text-xs">Catatan: {selected.decision_note}</span>
                        )}
                      </div>
                    </div>
                  )}

                  {canDecideRow(selected) && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          setDecideTarget({ row: selected, decision: 'APPROVED' })
                          setDecisionNote('')
                          setDecideError(null)
                        }}
                      >
                        <Check className="size-4" strokeWidth={1.75} aria-hidden="true" />
                        Setujui
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => {
                          setDecideTarget({ row: selected, decision: 'REJECTED' })
                          setDecisionNote('')
                          setDecideError(null)
                        }}
                      >
                        <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
                        Tolak
                      </button>
                      <span className="text-xs text-[var(--muted-strong)]">
                        Pemohon tidak dapat menyetujui dokumennya sendiri.
                      </span>
                    </div>
                  )}

                  {!canDecide && selected.status === 'PENDING' && (
                    <p className="mt-4 text-xs text-[var(--muted-strong)]">
                      Menunggu keputusan kepala sekolah. Akun Anda tidak memiliki izin keputusan.
                    </p>
                  )}
                </>
              ) : (
                <EmptyState title="Pilih pengajuan" description="Daftar pengajuan tampil di panel kiri." />
              )}
            </div>
          </div>
        )}
      </main>

      <Modal
        open={decideTarget !== null}
        onClose={() => setDecideTarget(null)}
        title={decideTarget?.decision === 'APPROVED' ? 'Setujui dokumen' : 'Tolak dokumen'}
        sub={decideTarget?.row.title}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setDecideTarget(null)}>
              Batal
            </button>
            <button
              type="button"
              className={`btn ${decideTarget?.decision === 'APPROVED' ? 'btn-primary' : 'btn-danger'}`}
              disabled={decideBusy}
              onClick={() => void submitDecision()}
            >
              {decideBusy ? 'Menyimpan…' : decideTarget?.decision === 'APPROVED' ? 'Setujui dokumen' : 'Tolak dokumen'}
            </button>
          </>
        }
      >
        {decideError && (
          <div className="alert error mb-4" role="alert" aria-live="assertive">
            <div>{decideError}</div>
          </div>
        )}
        <div className="field">
          <label htmlFor="decision-note">Catatan keputusan (wajib)</label>
          <textarea
            id="decision-note"
            className="textarea"
            value={decisionNote}
            onChange={(e) => setDecisionNote(e.target.value)}
            placeholder="Alasan atau instruksi tambahan untuk pemohon."
            maxLength={500}
          />
        </div>
        <p className="mt-3 text-xs text-[var(--muted-strong)]">
          {decideTarget?.decision === 'APPROVED'
            ? 'Persetujuan menerbitkan kode verifikasi. Kode bukan tanda tangan elektronik tersertifikasi.'
            : 'Penolakan menyimpan catatan pada dokumen dan terlihat oleh pemohon.'}
        </p>
      </Modal>
    </TatapLayout>
  )
}
