import { Head, usePage } from '@inertiajs/react'
import { CalendarCheck, Check, FileText, RefreshCw, X } from 'lucide-react'
import { type FormEvent, useState } from 'react'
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
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest, formatDateId } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

interface LeaveRequest {
  id: string
  student_id: string
  student_name: string
  student_identity: string
  classroom_id: number | null
  classroom_name: string | null
  submitted_by: string
  submitted_by_name: string
  leave_type: string
  start_date: string
  end_date: string
  attachment_path: string | null
  reason: string
  status: string
  decided_by: string | null
  decided_by_name: string | null
  decided_at: string | null
  decision_note: string | null
  created_at: string
}

interface LeaveApprovalProps {
  canApprove: boolean
}

const TABS = [
  ['PENDING', 'Menunggu'],
  ['APPROVED', 'Disetujui'],
  ['REJECTED', 'Ditolak'],
  ['CANCELLED', 'Dibatalkan'],
] as const

const TYPE_LABELS: Record<string, string> = {
  SAKIT: 'Sakit',
  IZIN: 'Izin',
  DISPENSASI: 'Dispensasi',
}

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Menunggu',
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak',
  CANCELLED: 'Dibatalkan',
}

function dateLabel(value: string): string {
  return formatDateId(`${value}T12:00:00`)
}

export default function LeaveApproval({ canApprove }: LeaveApprovalProps) {
  const { auth } = usePage<SharedPageProps>().props
  const leave = useApi<{ data: LeaveRequest[] }>('/api/v1/leave-requests')

  const [tab, setTab] = useState<(typeof TABS)[number][0]>('PENDING')
  const [decisionTarget, setDecisionTarget] = useState<{
    request: LeaveRequest
    decision: 'APPROVED' | 'REJECTED'
  } | null>(null)
  const [note, setNote] = useState('')
  const [decisionError, setDecisionError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const rows = leave.data?.data ?? []
  const userId = auth.user?.id ?? null

  const counts = TABS.map(([status]) => rows.filter((row) => row.status === status).length)
  const visible = rows.filter((row) => row.status === tab)

  const openDecision = (request: LeaveRequest, decision: 'APPROVED' | 'REJECTED') => {
    setDecisionTarget({ request, decision })
    setNote('')
    setDecisionError(null)
  }

  const closeDecision = () => {
    if (saving) return
    setDecisionTarget(null)
  }

  const submitDecision = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (decisionTarget === null) return
    const trimmed = note.trim()

    if (decisionTarget.decision === 'REJECTED' && trimmed.length < 5) {
      setDecisionError('Alasan penolakan wajib diisi, minimal 5 karakter.')
      return
    }
    if (trimmed.length > 500) {
      setDecisionError('Catatan maksimal 500 karakter.')
      return
    }

    setSaving(true)
    setDecisionError(null)
    try {
      const res = await apiRequest<{ updated_attendance_dates: string[] }>(
        `/api/v1/leave-requests/${decisionTarget.request.id}/decide`,
        {
          method: 'POST',
          body: {
            decision: decisionTarget.decision,
            decision_note: trimmed === '' ? null : trimmed,
          },
        }
      )
      const affected = res.updated_attendance_dates?.length ?? 0
      setNotice(
        decisionTarget.decision === 'APPROVED'
          ? `Izin ${decisionTarget.request.student_name} disetujui. ${affected} tanggal presensi diperbarui.`
          : `Pengajuan ${decisionTarget.request.student_name} ditolak.`
      )
      setDecisionTarget(null)
      leave.reload()
    } catch (err) {
      setDecisionError(errorText(err, 'Keputusan gagal disimpan.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <TatapLayout active="leave">
      <Head title="Persetujuan Izin" />

      <PageHead
        kicker="Persetujuan izin"
        title="Persetujuan izin dan sakit"
        sub="Verifikasi lampiran dan tanggal sebelum memproses. Persetujuan mengubah status presensi pada tanggal terkait."
        actions={
          <button type="button" className="btn" onClick={leave.reload} disabled={leave.loading}>
            <RefreshCw className={`size-4 ${leave.loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            Muat ulang
          </button>
        }
      />

      <div aria-live="polite" className="sr-only">
        {notice ?? ''}
      </div>

      {notice && (
        <div className="mb-4">
          <InlineAlert tone="info" live>
            <strong>Tersimpan</strong>
            <span>{notice}</span>
          </InlineAlert>
        </div>
      )}

      <div className="alert warn mb-4">
        <CalendarCheck className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <div>
          <strong>Dampak persetujuan</strong>
          <span>
            Status seluruh jam pelajaran pada tanggal tersebut ikut berubah menjadi Sakit, Izin, atau
            Dispensasi. Notifikasi WhatsApp diantrekan ke pemohon.
          </span>
        </div>
      </div>

      {leave.error && !leave.data && <ErrorState message={leave.error} onRetry={leave.reload} />}
      {leave.loading && !leave.data && <LoadingState label="Memuat pengajuan izin…" />}

      {leave.data && (
        <>
          <div className="tabs mb-4" aria-label="Status pengajuan">
            {TABS.map(([status, label], index) => (
              <button
                key={status}
                type="button"
                aria-pressed={tab === status}
                className={`tab ${tab === status ? 'active' : ''}`}
                onClick={() => setTab(status)}
              >
                {label} ({counts[index] ?? 0})
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={FileText}
                title="Tidak ada pengajuan"
                description="Semua izin pada tab ini sudah diproses atau belum ada pengajuan."
              />
            </div>
          ) : (
            <div className="bento">
              {visible.map((request) => {
                const conflicts = rows.filter(
                  (other) =>
                    other.id !== request.id &&
                    other.student_id === request.student_id &&
                    (other.status === 'PENDING' || other.status === 'APPROVED') &&
                    request.start_date <= other.end_date &&
                    other.start_date <= request.end_date
                )
                const isOwn = userId !== null && (request.submitted_by === userId || request.student_id === userId)
                const canDecideThis = canApprove && request.status === 'PENDING' && !isOwn
                const attachmentIsUrl =
                  request.attachment_path !== null && /^https?:\/\//i.test(request.attachment_path)

                return (
                  <section key={request.id} className="card span-6">
                    <div className="card-head">
                      <div>
                        <div className="cell-name text-base">{request.student_name}</div>
                        <div className="cell-sub">
                          {request.classroom_name ?? 'Tanpa rombel'} · NISN {request.student_identity}
                        </div>
                        <div className="cell-sub">
                          Diajukan {request.submitted_by_name} · {formatDateId(request.created_at)}
                        </div>
                      </div>
                      <Pill tone={statusTone(request.leave_type)}>
                        {TYPE_LABELS[request.leave_type] ?? request.leave_type}
                      </Pill>
                    </div>

                    <div className="form-grid mb-3">
                      <div>
                        <div className="tiny muted">Tanggal</div>
                        <strong>
                          {dateLabel(request.start_date)}
                          {request.end_date !== request.start_date ? ` – ${dateLabel(request.end_date)}` : ''}
                        </strong>
                      </div>
                      <div>
                        <div className="tiny muted">Status</div>
                        <Pill tone={statusTone(request.status)}>
                          {STATUS_LABELS[request.status] ?? request.status}
                        </Pill>
                      </div>
                    </div>

                    <p className="tiny mb-3 text-[var(--muted-strong)]">{request.reason}</p>

                    {request.attachment_path ? (
                      attachmentsBlock(request.id, request.attachment_path, attachmentIsUrl)
                    ) : (
                      <p className="tiny muted mb-3">Tidak ada lampiran pada pengajuan ini.</p>
                    )}

                    {conflicts.length > 0 && (
                      <div className="mb-3">
                        <InlineAlert tone="warn">
                          <strong>Bentrok tanggal</strong>
                          <span>
                            Siswa memiliki pengajuan lain yang tumpang tindih:{' '}
                            {conflicts
                              .slice(0, 2)
                              .map(
                                (other) =>
                                  `${dateLabel(other.start_date)}${
                                    other.end_date !== other.start_date ? `–${dateLabel(other.end_date)}` : ''
                                  } (${STATUS_LABELS[other.status] ?? other.status})`
                              )
                              .join(', ')}
                            .
                          </span>
                        </InlineAlert>
                      </div>
                    )}

                    {request.decision_note && (
                      <div className="rounded-xl border border-[var(--line)] p-3">
                        <div className="tiny muted">Catatan keputusan</div>
                        <p className="tiny">{request.decision_note}</p>
                        {request.decided_by_name && (
                          <div className="tiny muted mt-1">
                            Oleh {request.decided_by_name}
                            {request.decided_at ? ` · ${formatDateId(request.decided_at)}` : ''}
                          </div>
                        )}
                      </div>
                    )}

                    {request.status === 'PENDING' && (
                      <div className="row mt-3">
                        {isOwn ? (
                          <span className="tiny muted">
                            Pengajuan ini diajukan oleh akun Anda dan tidak dapat Anda setujui sendiri.
                          </span>
                        ) : canApprove ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={() => openDecision(request, 'APPROVED')}
                            >
                              <Check className="size-4" strokeWidth={1.75} />
                              Setujui
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger"
                              onClick={() => openDecision(request, 'REJECTED')}
                            >
                              <X className="size-4" strokeWidth={1.75} />
                              Tolak
                            </button>
                          </>
                        ) : (
                          <span className="tiny muted">
                            Hanya wali kelas dari rombel siswa ini yang dapat memproses pengajuan.
                          </span>
                        )}
                      </div>
                    )}
                  </section>
                )
              })}
            </div>
          )}
        </>
      )}

      <Modal
        open={decisionTarget !== null}
        onClose={closeDecision}
        title={decisionTarget?.decision === 'APPROVED' ? 'Setujui pengajuan izin' : 'Tolak pengajuan izin'}
        sub={
          decisionTarget
            ? `${decisionTarget.request.student_name} · ${dateLabel(decisionTarget.request.start_date)}${
                decisionTarget.request.end_date !== decisionTarget.request.start_date
                  ? `–${dateLabel(decisionTarget.request.end_date)}`
                  : ''
              }`
            : undefined
        }
        footer={
          <>
            <button type="button" className="btn" onClick={closeDecision} disabled={saving}>
              Batal
            </button>
            <button
              type="submit"
              form="leave-decision-form"
              className={`btn ${decisionTarget?.decision === 'REJECTED' ? 'btn-danger' : 'btn-primary'}`}
              disabled={saving}
            >
              {saving
                ? 'Menyimpan…'
                : decisionTarget?.decision === 'REJECTED'
                  ? 'Tolak pengajuan'
                  : 'Setujui pengajuan'}
            </button>
          </>
        }
      >
        <form id="leave-decision-form" onSubmit={submitDecision} className="stack">
          {decisionError && (
            <InlineAlert tone="error" live>
              <strong>Keputusan gagal disimpan</strong>
              <span>{decisionError}</span>
            </InlineAlert>
          )}

          {decisionTarget?.decision === 'APPROVED' ? (
            <div className="alert info">
              <CalendarCheck className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <div>
                <strong>Presensi akan diperbarui</strong>
                <span>
                  Setiap tanggal dalam rentang izin akan diubah menjadi{' '}
                  {TYPE_LABELS[decisionTarget.request.leave_type] ?? decisionTarget.request.leave_type}.
                </span>
              </div>
            </div>
          ) : (
            <p className="tiny muted">
              Alasan penolakan dikirim ke pemohon melalui WhatsApp. Berikan alasan yang jelas.
            </p>
          )}

          <div className="field">
            <label htmlFor="decisionNote">
              Catatan keputusan {decisionTarget?.decision === 'REJECTED' ? '(wajib)' : '(opsional)'}
            </label>
            <textarea
              id="decisionNote"
              className="textarea"
              rows={3}
              maxLength={500}
              required={decisionTarget?.decision === 'REJECTED'}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={
                decisionTarget?.decision === 'REJECTED'
                  ? 'Contoh: lampiran tidak terbaca atau tanggal tidak sesuai.'
                  : 'Catatan tambahan untuk pemohon.'
              }
            />
            <span className="hint">{note.trim().length}/500 karakter.</span>
          </div>
        </form>
      </Modal>
    </TatapLayout>
  )
}

function attachmentsBlock(requestId: string, path: string, isUrl: boolean) {
  const parts = path.split('/')
  const name = parts[parts.length - 1] ?? path
  const href = isUrl ? path : `/api/v1/leave-requests/${encodeURIComponent(requestId)}/attachment`

  return (
    <div className="mb-3 flex items-start gap-3 rounded-xl border border-[var(--line)] p-3">
      <FileText className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <div className="grow">
        <a className="text-sm font-semibold underline" href={href} target="_blank" rel="noreferrer">
          {name}
        </a>
        <span className="cell-sub">Lampiran tersimpan privat di server sekolah.</span>
      </div>
      <Pill tone="neutral">Lampiran</Pill>
    </div>
  )
}
