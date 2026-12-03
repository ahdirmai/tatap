import { Head } from '@inertiajs/react'
import { FilePen, RefreshCw, Save, ShieldAlert } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import {
  Drawer,
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingState,
  PageHead,
  Pill,
  errorCode,
  errorText,
  statusTone,
  useApi,
} from '../components/ops/ui'
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest, formatDateId, formatTimeWib } from '../lib/api'

interface Correction {
  id: string
  target_type: string
  target_id: string
  student_id: string | null
  student_name: string | null
  classroom_name: string | null
  target_date: string | null
  old_value: Record<string, unknown> | null
  new_value: Record<string, unknown> | null
  reason: string
  corrected_by: string
  corrected_by_name: string
  corrected_at: string
}

interface CorrectableDay {
  id: string
  student_id: string
  student_name: string
  classroom_id: number | null
  classroom_name: string | null
  attendance_date: string
  day_status: string
  departure_status: string
  first_in_at: string | null
  last_out_at: string | null
  late_minutes: number
}

interface CorrectionsResponse {
  data: Correction[]
  correctable_days: CorrectableDay[]
  meta: { date: string; can_correct_history: boolean }
}

interface AttendanceCorrectionsProps {
  canCorrectHistory: boolean
}

const STATUS_OPTIONS = ['HADIR', 'TERLAMBAT', 'IZIN', 'SAKIT', 'ALPHA', 'DISPENSASI', 'BELUM_HADIR'] as const

const STATUS_LABELS: Record<string, string> = {
  HADIR: 'Hadir',
  TERLAMBAT: 'Terlambat',
  IZIN: 'Izin',
  SAKIT: 'Sakit',
  ALPHA: 'Alpha',
  DISPENSASI: 'Dispensasi',
  BELUM_HADIR: 'Belum hadir',
  BOLOS_JP: 'Bolos JP',
}

function localToday(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`
}

function valueLabel(value: Record<string, unknown> | null): string {
  if (value === null) return '—'
  const status = value.day_status ?? value.status
  if (typeof status === 'string') return STATUS_LABELS[status] ?? status
  return '—'
}

export default function AttendanceCorrections({ canCorrectHistory }: AttendanceCorrectionsProps) {
  const today = localToday()
  const [date, setDate] = useState(today)
  const corrections = useApi<CorrectionsResponse>(
    `/api/v1/attendance/corrections?date=${encodeURIComponent(date)}`
  )
  const [search, setSearch] = useState('')
  const [target, setTarget] = useState<CorrectableDay | null>(null)
  const [newStatus, setNewStatus] = useState('')
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const historyPermission = corrections.data?.meta.can_correct_history ?? canCorrectHistory
  const isPast = date < today
  const isFuture = date > today
  const lockedByWindow = (isPast && !historyPermission) || isFuture

  const openDrawer = (day: CorrectableDay) => {
    setTarget(day)
    setNewStatus('')
    setReason('')
    setFormError(null)
  }

  const closeDrawer = () => {
    if (submitting) return
    setTarget(null)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (target === null) return
    if (newStatus === '') {
      setFormError('Pilih status baru.')
      return
    }
    if (reason.trim().length < 5 || reason.trim().length > 500) {
      setFormError('Alasan harus 5 sampai 500 karakter.')
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      await apiRequest('/api/v1/attendance/corrections', {
        method: 'POST',
        body: {
          target_type: 'ATTENDANCE_DAY',
          target_id: target.id,
          new_status: newStatus,
          reason: reason.trim(),
        },
      })
      setNotice(
        `Koreksi ${target.student_name} tersimpan: ${STATUS_LABELS[target.day_status] ?? target.day_status} → ${
          STATUS_LABELS[newStatus] ?? newStatus
        }.`
      )
      setTarget(null)
      corrections.reload()
    } catch (err) {
      if (errorCode(err) === 'CORRECTION_WINDOW_EXCEEDED') {
        setFormError('Tanggal ini di luar batas koreksi. Koreksi tanggal lampau hanya untuk Kepala Sekolah.')
      } else {
        setFormError(errorText(err, 'Koreksi gagal disimpan.'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const filteredDays = (corrections.data?.correctable_days ?? []).filter((day) => {
    const q = search.trim().toLowerCase()
    if (q === '') return true
    return `${day.student_name} ${day.classroom_name ?? ''}`.toLowerCase().includes(q)
  })

  return (
    <TatapLayout active="corrections">
      <Head title="Koreksi Presensi" />

      <PageHead
        kicker="Koreksi ber-audit"
        title="Koreksi presensi"
        sub="Koreksi tidak menghapus riwayat. Perubahan menyimpan status sebelum dan sesudah, alasan, aktor, serta waktu."
        actions={
          <button
            type="button"
            className="btn"
            onClick={corrections.reload}
            disabled={corrections.loading}
          >
            <RefreshCw className={`size-4 ${corrections.loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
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
            <strong>Koreksi tersimpan</strong>
            <span>{notice}</span>
          </InlineAlert>
        </div>
      )}

      <div className="alert info mb-4">
        <ShieldAlert className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <div>
          <strong>Batas koreksi</strong>
          <span>
            {historyPermission
              ? 'Anda dapat mengoreksi tanggal hari ini dan tanggal lampau. Setiap koreksi masuk audit log.'
              : 'Hanya tanggal hari ini yang dapat dikoreksi. Tanggal lampau memerlukan izin koreksi riwayat (Kepala Sekolah).'}
          </span>
        </div>
      </div>

      {corrections.error && !corrections.data && (
        <ErrorState message={corrections.error} onRetry={corrections.reload} />
      )}
      {corrections.loading && !corrections.data && <LoadingState label="Memuat data koreksi…" />}

      {corrections.data && (
        <div className="bento">
          <section className="card span-8">
            <div className="card-head">
              <div>
                <h2>Presensi harian</h2>
                <p className="card-sub">Pilih baris untuk mengoreksi status presensi harian.</p>
              </div>
              <Pill tone="info">{filteredDays.length} baris</Pill>
            </div>

            <div className="row mb-3 justify-between gap-3">
              <div className="field max-w-xs">
                <label htmlFor="correctionDate">Tanggal</label>
                <input
                  id="correctionDate"
                  type="date"
                  className="input"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>
              <div className="field max-w-xs grow">
                <label htmlFor="correctionSearch">Cari siswa</label>
                <input
                  id="correctionSearch"
                  type="search"
                  className="input"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Nama atau rombel"
                />
              </div>
            </div>

            {lockedByWindow && (
              <div className="mb-3">
                <InlineAlert tone="warn">
                  <strong>{isFuture ? 'Tanggal masa depan' : 'Di luar batas koreksi'}</strong>
                  <span>
                    {isFuture
                      ? 'Tidak dapat mengoreksi presensi di masa depan.'
                      : 'Tanggal lampau hanya dapat dikoreksi oleh Kepala Sekolah.'}
                  </span>
                </InlineAlert>
              </div>
            )}

            {filteredDays.length === 0 ? (
              <EmptyState
                icon={FilePen}
                title="Tidak ada data presensi"
                description="Belum ada presensi harian pada tanggal ini, atau kata kunci tidak cocok."
              />
            ) : (
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Siswa</th>
                      <th scope="col">Rombel</th>
                      <th scope="col">Status</th>
                      <th scope="col">Masuk</th>
                      <th scope="col">Terlambat</th>
                      <th scope="col" className="actions-cell">
                        Aksi
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDays.map((day) => {
                      const disabled = lockedByWindow
                      return (
                        <tr key={day.id}>
                          <td>
                            <span className="cell-name">{day.student_name}</span>
                          </td>
                          <td>{day.classroom_name ?? '—'}</td>
                          <td>
                            <Pill tone={statusTone(day.day_status)}>
                              {STATUS_LABELS[day.day_status] ?? day.day_status}
                            </Pill>
                          </td>
                          <td className="mono">{formatTimeWib(day.first_in_at)}</td>
                          <td className="mono">{day.late_minutes} menit</td>
                          <td className="actions-cell">
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={disabled}
                              title={
                                disabled
                                  ? isFuture
                                    ? 'Tidak dapat mengoreksi tanggal masa depan'
                                    : 'Hanya Kepala Sekolah untuk koreksi tanggal lampau'
                                  : undefined
                              }
                              onClick={() => openDrawer(day)}
                            >
                              Koreksi
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card span-4">
            <div className="card-head">
              <div>
                <h2>Ringkasan status</h2>
                <p className="card-sub">{formatDateId(`${date}T12:00:00`)}</p>
              </div>
            </div>
            <div className="stack">
              {STATUS_OPTIONS.map((status) => {
                const count = (corrections.data?.correctable_days ?? []).filter(
                  (day) => day.day_status === status
                ).length
                return (
                  <div key={status} className="between">
                    <Pill tone={statusTone(status)}>{STATUS_LABELS[status] ?? status}</Pill>
                    <span className="mono text-lg font-semibold">{count}</span>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="table-wrap span-12">
            <div className="between px-5 pb-3 pt-5">
              <div>
                <div className="card-title">Audit koreksi terakhir</div>
                <h3 className="mt-0.5">Before / after tersimpan</h3>
              </div>
              <Pill tone="hadir">{corrections.data.data.length} catatan</Pill>
            </div>
            {corrections.data.data.length === 0 ? (
              <EmptyState title="Belum ada koreksi" description="Koreksi yang tersimpan akan muncul di sini." />
            ) : (
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Tanggal</th>
                      <th scope="col">Siswa</th>
                      <th scope="col">Sebelum</th>
                      <th scope="col">Sesudah</th>
                      <th scope="col">Oleh</th>
                      <th scope="col">Alasan</th>
                      <th scope="col">Waktu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {corrections.data.data.map((row) => (
                      <tr key={row.id}>
                        <td className="cell-primary">
                          {row.target_date ? formatDateId(`${row.target_date}T12:00:00`) : '—'}
                          <div className="cell-sub">
                            {row.target_type === 'LESSON_ATTENDANCE' ? 'Presensi JP' : 'Presensi harian'}
                          </div>
                        </td>
                        <td>
                          <span className="cell-name">{row.student_name ?? '—'}</span>
                          <div className="cell-sub">{row.classroom_name ?? '—'}</div>
                        </td>
                        <td>
                          <Pill tone="neutral">{valueLabel(row.old_value)}</Pill>
                        </td>
                        <td>
                          <Pill tone="hadir">{valueLabel(row.new_value)}</Pill>
                        </td>
                        <td>{row.corrected_by_name}</td>
                        <td>
                          <span className="tiny muted">{row.reason}</span>
                        </td>
                        <td className="mono">
                          {formatDateId(row.corrected_at)} {formatTimeWib(row.corrected_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      <Drawer
        open={target !== null}
        onClose={closeDrawer}
        title="Koreksi presensi"
        sub={
          target
            ? `${target.student_name} · ${target.classroom_name ?? 'Tanpa rombel'} · ${formatDateId(
                `${target.attendance_date}T12:00:00`
              )}`
            : undefined
        }
      >
        {target && (
          <form onSubmit={submit} className="stack">
            {formError && (
              <InlineAlert tone="error" live>
                <strong>Koreksi gagal disimpan</strong>
                <span>{formError}</span>
              </InlineAlert>
            )}

            <div className="rounded-xl border border-[var(--line)] p-3">
              <div className="between">
                <span className="tiny muted">Status saat ini</span>
                <Pill tone={statusTone(target.day_status)}>
                  {STATUS_LABELS[target.day_status] ?? target.day_status}
                </Pill>
              </div>
              <div className="between mt-2">
                <span className="tiny muted">Masuk gerbang</span>
                <span className="mono text-sm">{formatTimeWib(target.first_in_at)}</span>
              </div>
              <div className="between mt-2">
                <span className="tiny muted">Keterlambatan</span>
                <span className="mono text-sm">{target.late_minutes} menit</span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="correctionStatus">Status baru</label>
              <select
                id="correctionStatus"
                className="select"
                required
                value={newStatus}
                onChange={(event) => setNewStatus(event.target.value)}
              >
                <option value="">Pilih status baru</option>
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status] ?? status}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="correctionReason">Alasan koreksi</label>
              <textarea
                id="correctionReason"
                className="textarea"
                rows={3}
                minLength={5}
                maxLength={500}
                required
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Contoh: surat dokter diserahkan pagi ini."
              />
              <span className="hint">{reason.trim().length}/500 karakter. Wajib, minimal 5 karakter.</span>
            </div>

            <div className="alert info">
              <ShieldAlert className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <div>
                <strong>Dampak koreksi</strong>
                <span>
                  Status sebelum dan sesudah disimpan di audit. Bila status berubah, sistem mengantrekan
                  notifikasi WhatsApp ke wali murid yang menyetujui notifikasi.
                </span>
              </div>
            </div>

            <div className="row justify-end">
              <button type="button" className="btn" onClick={closeDrawer} disabled={submitting}>
                Batal
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Save className="size-4" strokeWidth={1.75} />
                {submitting ? 'Menyimpan…' : 'Simpan koreksi'}
              </button>
            </div>
          </form>
        )}
      </Drawer>
    </TatapLayout>
  )
}
