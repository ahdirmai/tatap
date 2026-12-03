import { Head, usePage } from '@inertiajs/react'
import { CalendarClock, Printer, QrCode, Search, Ticket, Undo2 } from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import {
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingState,
  Modal,
  PageHead,
  Pill,
  errorText,
  statusTone,
  useApi,
} from '../components/ops/ui'
import { QrMatrix } from '../components/ui/QrMatrix'
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest, formatDateId, formatTimeWib } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

interface GatePass {
  id: string
  student_id: string
  student_name: string
  classroom_name: string | null
  reason: string
  valid_from: string
  valid_until: string
  returned_at: string | null
  status: string
  overdue_unreturned: boolean
  created_at: string
  student_identity?: string
  classroom_id?: number | null
  issued_by?: string
  issued_by_name?: string
}

interface StudentRow {
  id: string
  identity_number: string
  full_name: string
  classroom_id: number | null
  classroom_name: string | null
  is_active: boolean
}

interface IssuedPass {
  id: string
  student_name: string
  classroom_name: string | null
  reason: string
  valid_from: string
  valid_until: string
  status: string
  qr_token: string
  printable: {
    school_name: string
    student_name: string
    classroom_name: string | null
    reason: string
    valid_until: string
    issued_by_name: string
  }
}

interface GatePassesProps {
  canIssue: boolean
  canValidate: boolean
}

const FILTERS = [
  ['ALL', 'Semua'],
  ['ACTIVE', 'Aktif'],
  ['RETURNED', 'Kembali'],
  ['EXPIRED', 'Kedaluwarsa'],
  ['REVOKED', 'Dicabut'],
] as const

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Aktif',
  RETURNED: 'Kembali',
  EXPIRED: 'Kedaluwarsa',
  REVOKED: 'Dicabut',
}

function localDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`
}

export default function GatePasses({ canIssue, canValidate }: GatePassesProps) {
  const { school } = usePage<SharedPageProps>().props
  const passes = useApi<{ data: GatePass[] }>('/api/v1/gate-passes')

  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('ALL')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<StudentRow[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [selected, setSelected] = useState<StudentRow | null>(null)
  const [reason, setReason] = useState('')
  const [validDate, setValidDate] = useState(() => localDateInput(new Date()))
  const [validTime, setValidTime] = useState(() => (school?.dismissal_time ?? '14:00').slice(0, 5))
  const [formError, setFormError] = useState<string | null>(null)
  const [issuing, setIssuing] = useState(false)
  const [issued, setIssued] = useState<IssuedPass | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [returningId, setReturningId] = useState<string | null>(null)

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      setSearchError(null)
      setSearching(false)
      return
    }

    let alive = true
    setSearching(true)
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{ data: StudentRow[] }>(
          `/api/v1/master/students?q=${encodeURIComponent(q)}&view=aktif&per_page=8`
        )
        if (alive) {
          setResults(res.data)
          setSearchError(null)
        }
      } catch (err) {
        if (alive) {
          setResults([])
          setSearchError(errorText(err, 'Pencarian siswa gagal.'))
        }
      } finally {
        if (alive) setSearching(false)
      }
    }, 300)

    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [query])

  const issue = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)
    setNotice(null)

    if (selected === null) {
      setFormError('Pilih siswa terlebih dahulu.')
      return
    }
    if (reason.trim().length < 5 || reason.trim().length > 500) {
      setFormError('Alasan harus 5 sampai 500 karakter.')
      return
    }

    const until = new Date(`${validDate}T${validTime}:00`)
    if (Number.isNaN(until.getTime())) {
      setFormError('Waktu berlaku tidak valid.')
      return
    }
    if (until.getTime() <= Date.now()) {
      setFormError('Waktu berlaku harus setelah waktu sekarang.')
      return
    }

    setIssuing(true)
    try {
      const res = await apiRequest<{ data: IssuedPass }>('/api/v1/gate-passes', {
        method: 'POST',
        body: {
          student_id: selected.id,
          reason: reason.trim(),
          valid_from: new Date().toISOString(),
          valid_until: until.toISOString(),
        },
      })
      setIssued(res.data)
      setNotice(`Gate Pass untuk ${res.data.student_name} diterbitkan.`)
      setReason('')
      setQuery('')
      setSelected(null)
      passes.reload()
    } catch (err) {
      setFormError(errorText(err, 'Gate Pass gagal diterbitkan.'))
    } finally {
      setIssuing(false)
    }
  }

  const markReturn = async (pass: GatePass) => {
    setReturningId(pass.id)
    setActionError(null)
    setNotice(null)
    try {
      await apiRequest(`/api/v1/gate-passes/${pass.id}/return`, { method: 'POST' })
      setNotice(`Gate Pass ${pass.student_name} ditandai kembali.`)
      passes.reload()
    } catch (err) {
      setActionError(errorText(err, 'Pengembalian Gate Pass gagal dicatat.'))
    } finally {
      setReturningId(null)
    }
  }

  const rows = (passes.data?.data ?? []).filter((row) => filter === 'ALL' || row.status === filter)
  const activeCount = (passes.data?.data ?? []).filter((row) => row.status === 'ACTIVE').length

  return (
    <TatapLayout active="gate-passes">
      <Head title="Gate Pass" />

      <PageHead
        kicker="Operasional · Izin keluar sementara"
        title="Gate Pass"
        sub="Terbitkan QR izin keluar. Satpam memvalidasi di gerbang keluar dan saat kembali."
        actions={
          <button type="button" className="btn" onClick={passes.reload} disabled={passes.loading}>
            <Undo2 className="size-4" strokeWidth={1.75} />
            Muat ulang
          </button>
        }
      />

      <div aria-live="polite" className="sr-only">
        {notice ?? actionError ?? ''}
      </div>

      {notice && (
        <div className="mb-4">
          <InlineAlert tone="info" live>
            <strong>Tersimpan</strong>
            <span>{notice}</span>
          </InlineAlert>
        </div>
      )}

      {actionError && (
        <div className="mb-4">
          <InlineAlert tone="error" live>
            <strong>Gagal mencatat pengembalian</strong>
            <span>{actionError}</span>
          </InlineAlert>
        </div>
      )}

      {passes.error && !passes.data && <ErrorState message={passes.error} onRetry={passes.reload} />}
      {passes.loading && !passes.data && <LoadingState label="Memuat Gate Pass…" />}

      <div className="bento">
        {canIssue && (
          <section className="card span-5">
            <div className="card-head">
              <div>
                <h2>Terbitkan pass</h2>
                <p className="card-sub">Berlaku sampai jam yang dipilih, maksimal satu hari sekolah.</p>
              </div>
            </div>

            <form onSubmit={issue} className="stack">
              {formError && (
                <InlineAlert tone="error" live>
                  <strong>Data belum lengkap</strong>
                  <span>{formError}</span>
                </InlineAlert>
              )}

              <div className="field">
                <label htmlFor="passStudentSearch">Siswa</label>
                {selected ? (
                  <div className="between rounded-xl border border-[var(--line)] p-3">
                    <div>
                      <div className="cell-name">{selected.full_name}</div>
                      <div className="cell-sub mono">
                        {selected.identity_number}
                        {selected.classroom_name ? ` · ${selected.classroom_name}` : ''}
                      </div>
                    </div>
                    <button type="button" className="btn btn-sm" onClick={() => setSelected(null)}>
                      Ganti
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <input
                        id="passStudentSearch"
                        type="search"
                        className="input pl-9"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Cari nama atau NISN (minimal 2 karakter)"
                        autoComplete="off"
                      />
                    </div>
                    {searchError && <span className="hint text-[var(--on-coral)]">{searchError}</span>}
                    {searching && <span className="hint">Mencari siswa…</span>}
                    {!searching && query.trim().length >= 2 && results.length === 0 && !searchError && (
                      <span className="hint">Tidak ada siswa aktif yang cocok.</span>
                    )}
                    {results.length > 0 && (
                      <ul className="mt-2 max-h-56 divide-y divide-[var(--line)] overflow-y-auto rounded-xl border border-[var(--line)]">
                        {results.map((student) => (
                          <li key={student.id}>
                            <button
                              type="button"
                              className="w-full px-3 py-2 text-left hover:bg-[var(--surface-muted)]"
                              onClick={() => {
                                setSelected(student)
                                setResults([])
                                setQuery('')
                              }}
                            >
                              <span className="cell-name block">{student.full_name}</span>
                              <span className="cell-sub mono block">
                                {student.identity_number}
                                {student.classroom_name ? ` · ${student.classroom_name}` : ''}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>

              <div className="field">
                <label htmlFor="passReason">Alasan keluar</label>
                <textarea
                  id="passReason"
                  className="textarea"
                  rows={2}
                  minLength={5}
                  maxLength={500}
                  required
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Contoh: kontrol dokter gigi di puskesmas."
                />
                <span className="hint">{reason.trim().length}/500 karakter.</span>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label htmlFor="passDate">Tanggal</label>
                  <input
                    id="passDate"
                    type="date"
                    className="input"
                    value={validDate}
                    min={localDateInput(new Date())}
                    onChange={(event) => setValidDate(event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="passTime">Berlaku sampai</label>
                  <input
                    id="passTime"
                    type="time"
                    className="input"
                    value={validTime}
                    onChange={(event) => setValidTime(event.target.value)}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-block" disabled={issuing}>
                <QrCode className="size-4" strokeWidth={1.75} />
                {issuing ? 'Menerbitkan…' : 'Terbitkan Gate Pass'}
              </button>
            </form>

            <div className="alert warn mt-4">
              <CalendarClock className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <div>
                <strong>Hanya untuk izin sementara</strong>
                <span>Izin sakit lebih dari satu hari memakai alur pengajuan orang tua, bukan Gate Pass.</span>
              </div>
            </div>
          </section>
        )}

        <section className={`card ${canIssue ? 'span-7' : 'span-12'}`}>
          <div className="card-head">
            <div>
              <h2>Daftar Gate Pass</h2>
              <p className="card-sub">
                {activeCount} pass aktif ·{' '}
                {passes.data ? `${passes.data.data.length} catatan terakhir` : 'memuat data'}
              </p>
            </div>
            <Pill tone="hadir">Tersinkron</Pill>
          </div>

          <div className="filter-chips mb-3">
            {FILTERS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`chip ${filter === value ? 'active' : ''}`}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>

          {rows.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title="Belum ada Gate Pass"
              description={
                canIssue
                  ? 'Terbitkan pass untuk siswa yang perlu keluar sementara.'
                  : 'Tidak ada pass pada filter ini.'
              }
            />
          ) : (
            <div className="stack">
              {rows.map((pass) => (
                <div key={pass.id} className="rounded-2xl border border-[var(--line)] p-3">
                  <div className="between items-start gap-3">
                    <div className="grow">
                      <div className="row gap-2">
                        <span className="cell-name">{pass.student_name}</span>
                        <Pill tone={statusTone(pass.status)}>{STATUS_LABELS[pass.status] ?? pass.status}</Pill>
                        {pass.overdue_unreturned && <Pill tone="alpha">Belum kembali</Pill>}
                      </div>
                      <div className="cell-sub">
                        {pass.classroom_name ?? 'Tanpa rombel'}
                        {pass.student_identity ? ` · ${pass.student_identity}` : ''}
                      </div>
                      <div className="tiny mt-1 text-[var(--muted-strong)]">{pass.reason}</div>
                      <div className="tiny muted mt-1">
                        Berlaku {formatDateId(pass.valid_from)} {formatTimeWib(pass.valid_from)} —{' '}
                        {formatDateId(pass.valid_until)} {formatTimeWib(pass.valid_until)}
                        {pass.returned_at ? ` · kembali ${formatTimeWib(pass.returned_at)}` : ''}
                      </div>
                      {pass.issued_by_name && (
                        <div className="tiny muted mt-1">Diterbitkan oleh {pass.issued_by_name}</div>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      {canValidate && pass.status === 'ACTIVE' && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={returningId === pass.id}
                          onClick={() => void markReturn(pass)}
                        >
                          <Undo2 className="size-3.5" strokeWidth={1.75} />
                          {returningId === pass.id ? 'Menyimpan…' : 'Tandai kembali'}
                        </button>
                      )}
                      <a
                        className="btn btn-ghost btn-sm"
                        href={`/app/print/gate-pass?id=${encodeURIComponent(pass.id)}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Printer className="size-3.5" strokeWidth={1.75} />
                        Cetak
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <Modal
        open={issued !== null}
        onClose={() => setIssued(null)}
        title="Gate Pass siap"
        sub={issued ? `${issued.student_name} · ${issued.classroom_name ?? 'Tanpa rombel'}` : undefined}
        wide
        footer={
          <>
            {issued && (
              <a
                className="btn"
                href={`/app/print/gate-pass?id=${encodeURIComponent(issued.id)}`}
                target="_blank"
                rel="noreferrer"
              >
                <Printer className="size-4" strokeWidth={1.75} />
                Cetak slip 80 mm
              </a>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setIssued(null)}>
              Tutup
            </button>
          </>
        }
      >
        {issued && (
          <div className="stack">
            <InlineAlert tone="warn">
              <strong>Token QR hanya ditampilkan sekali</strong>
              <span>
                Server menyimpan hash token. Cetak slip sekarang; daftar pass tidak akan menampilkan QR lagi.
              </span>
            </InlineAlert>

            <div className="bento">
              <div className="card span-6" style={{ boxShadow: 'none' }}>
                <div className="card-title">QR keluar</div>
                <div className="mt-3 flex justify-center">
                  <QrMatrix value={issued.qr_token} size={200} label={`QR Gate Pass ${issued.student_name}`} />
                </div>
                <p className="hint mt-3 text-center">
                  Tunjukkan QR ini ke satpam saat keluar dan kembali.
                </p>
              </div>

              <div className="span-6 overflow-x-auto">
                <div className="paper-slip" style={{ border: '1px solid var(--line)' }}>
                  <div className="text-center text-[10px] uppercase tracking-widest">Gate Pass</div>
                  <div className="mt-1 text-center text-[9px] text-[var(--muted-strong)]">
                    {issued.printable.school_name}
                  </div>
                  <div className="my-2 flex justify-center">
                    <QrMatrix value={issued.qr_token} size={120} label="QR slip Gate Pass" />
                  </div>
                  <div className="space-y-1 text-[9px]">
                    <div className="between">
                      <span>Nama</span>
                      <strong>{issued.student_name}</strong>
                    </div>
                    <div className="between">
                      <span>Kelas</span>
                      <strong>{issued.classroom_name ?? '—'}</strong>
                    </div>
                    <div className="between">
                      <span>Alasan</span>
                      <strong className="text-right">{issued.reason}</strong>
                    </div>
                    <div className="between">
                      <span>Berlaku</span>
                      <strong>{formatTimeWib(issued.valid_until)}</strong>
                    </div>
                  </div>
                  <div className="mt-2 text-center text-[8px] text-[var(--muted-strong)]">
                    Kembali sebelum waktu berlaku berakhir.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </TatapLayout>
  )
}
