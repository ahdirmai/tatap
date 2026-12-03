import { Head } from '@inertiajs/react'
import { DoorOpen, RefreshCw, Save, Timer, TriangleAlert } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import {
  ErrorState,
  InlineAlert,
  LoadingState,
  Modal,
  PageHead,
  Pill,
  EmptyState,
  errorCode,
  errorText,
  statusTone,
} from '../components/ops/ui'
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest, formatDateId, formatTimeWib } from '../lib/api'

interface GateEvent {
  id: string
  user_id: string
  full_name: string
  classroom_name: string | null
  direction: string
  method: string
  status: string
  device_code: string | null
  occurred_at: string
  device_name?: string | null
  synced_offline?: boolean
}

interface LateStudent {
  attendance_day_id: string
  user_id: string
  full_name: string
  classroom_name: string | null
  day_status: string
  first_in_at: string | null
  late_minutes: number
  late_reason?: string | null
  late_reason_by?: string | null
  late_handled_at?: string | null
  late_handled_by?: string | null
  discipline_points?: number
}

interface GateFeed {
  date: string
  generated_at: string
  minimal_view: boolean
  summary: Record<string, number>
  events: GateEvent[]
  late_students: LateStudent[]
}

interface GateMonitorProps {
  canFollowUp: boolean
  isSatpamOnly: boolean
}

interface LateReasonResult {
  id: string
  late_reason: string | null
  late_reason_by: string | null
  late_handled_at: string | null
  late_handled_by: string | null
}

const DIRECTION_LABELS: Record<string, string> = { IN: 'Masuk', OUT: 'Keluar' }
const METHOD_LABELS: Record<string, string> = {
  FACE_REC: 'Wajah',
  DYNAMIC_QR: 'QR dinamis',
  GPS_SELF: 'GPS mandiri',
  MANUAL: 'Manual',
}
const GATE_STATUS_KEYS = ['HADIR', 'TERLAMBAT', 'BELUM_HADIR', 'IZIN', 'SAKIT', 'ALPHA', 'DISPENSASI'] as const

const EVENT_STATUS_LABELS: Record<string, string> = {
  ON_TIME: 'Tepat waktu',
  LATE: 'Terlambat',
  EARLY_LEAVE: 'Pulang awal',
  NORMAL_LEAVE: 'Pulang normal',
  PROVISIONAL: 'Sementara',
  REJECTED: 'Ditolak',
}

export default function GateMonitor({ canFollowUp, isSatpamOnly }: GateMonitorProps) {
  const [feed, setFeed] = useState<GateFeed | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pollError, setPollError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | 'IN' | 'OUT' | 'LATE'>('all')
  const [reasonTarget, setReasonTarget] = useState<LateStudent | null>(null)
  const [reasonText, setReasonText] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [savingReason, setSavingReason] = useState(false)
  const [followupId, setFollowupId] = useState<string | null>(null)

  const mounted = useRef(true)
  const hasData = useRef(false)

  const load = useCallback(async (silent: boolean) => {
    if (!silent) {
      setLoading(true)
      setError(null)
    }
    try {
      const res = await apiRequest<{ data: GateFeed }>('/api/v1/gate/feed')
      if (!mounted.current) return
      setFeed(res.data)
      hasData.current = true
      setError(null)
      setPollError(null)
    } catch (err) {
      if (!mounted.current) return
      if (hasData.current) {
        setPollError(errorText(err, 'Pembaruan otomatis gagal.'))
      } else {
        setError(errorText(err, 'Gagal memuat data gerbang.'))
      }
    } finally {
      if (mounted.current && !silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    void load(false)

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true)
    }, 15000)

    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(true)
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      mounted.current = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  const patchLateStudent = (attendanceDayId: string, patch: Partial<LateStudent>) => {
    setFeed((prev) =>
      prev === null
        ? prev
        : {
            ...prev,
            late_students: prev.late_students.map((row) =>
              row.attendance_day_id === attendanceDayId ? { ...row, ...patch } : row
            ),
          }
    )
  }

  const openReason = (student: LateStudent) => {
    setReasonTarget(student)
    setReasonText(student.late_reason ?? '')
    setReasonError(null)
  }

  const submitReason = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (reasonTarget === null) return
    const value = reasonText.trim()
    if (value.length < 5 || value.length > 120) {
      setReasonError('Alasan harus 5 sampai 120 karakter.')
      return
    }
    setSavingReason(true)
    setReasonError(null)
    try {
      const res = await apiRequest<{ data: LateReasonResult }>('/api/v1/gate/reasons', {
        method: 'POST',
        body: { attendance_day_id: reasonTarget.attendance_day_id, late_reason: value },
      })
      patchLateStudent(reasonTarget.attendance_day_id, {
        late_reason: res.data.late_reason,
        late_reason_by: res.data.late_reason_by,
        late_handled_at: res.data.late_handled_at,
      })
      setReasonTarget(null)
      setNotice('Alasan keterlambatan tersimpan.')
    } catch (err) {
      setReasonError(
        errorCode(err) === 'CORRECTION_WINDOW_EXCEEDED'
          ? 'Tanggal ini sudah lewat; koreksi riwayat hanya untuk Kepala Sekolah.'
          : errorText(err, 'Alasan gagal disimpan.')
      )
    } finally {
      setSavingReason(false)
    }
  }

  const markFollowup = async (student: LateStudent) => {
    setFollowupId(student.attendance_day_id)
    setNotice(null)
    setActionError(null)
    try {
      const res = await apiRequest<{ data: LateReasonResult }>(
        `/api/v1/attendance/${student.attendance_day_id}/late-followup`,
        { method: 'PATCH' }
      )
      patchLateStudent(student.attendance_day_id, {
        late_handled_at: res.data.late_handled_at,
        late_handled_by: res.data.late_handled_by,
        late_reason: res.data.late_reason,
      })
      setNotice(`Tindak lanjut ${student.full_name} tercatat.`)
    } catch (err) {
      setNotice(null)
      setActionError(errorText(err, 'Tindak lanjut gagal dicatat.'))
    } finally {
      setFollowupId(null)
    }
  }

  const summary = feed?.summary ?? {}
  const totalStudents = GATE_STATUS_KEYS.reduce((sum, key) => sum + (summary[key] ?? 0), 0)
  const missingReasons = feed?.late_students.filter((row) => !row.late_reason).length ?? 0

  const visibleEvents = (feed?.events ?? []).filter((row) => {
    if (filter === 'all') return true
    if (filter === 'LATE') return row.status === 'LATE' || row.status === 'TERLAMBAT'
    return row.direction === filter
  })

  return (
    <TatapLayout active="gate">
      <Head title="Monitor Gerbang" />

      <PageHead
        kicker={isSatpamOnly ? 'Satpam · Gerbang utama' : 'Operasional · Gerbang utama'}
        title="Monitor gerbang"
        sub={
          isSatpamOnly
            ? 'Scan masuk dan keluar terbaru. Data poin kedisiplinan dan alasan tidak ditampilkan pada tampilan satpam.'
            : 'Scan masuk, keterlambatan, dan izin keluar. Data diperbarui otomatis setiap 15 detik saat tab aktif.'
        }
        actions={
          <button type="button" className="btn" onClick={() => void load(false)} disabled={loading}>
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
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

      {actionError && (
        <div className="mb-4">
          <InlineAlert tone="error" live>
            <strong>Tindak lanjut gagal dicatat</strong>
            <span>{actionError}</span>
          </InlineAlert>
        </div>
      )}

      {pollError && feed && (
        <div className="mb-4">
          <InlineAlert tone="warn" live>
            <TriangleAlert className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <div className="grow">
              <strong>Pembaruan otomatis gagal</strong>
              <span>{pollError}. Data terakhir pukul {formatTimeWib(feed.generated_at)} tetap ditampilkan.</span>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => void load(true)}>
              Coba lagi
            </button>
          </InlineAlert>
        </div>
      )}

      {error && !feed && <ErrorState message={error} onRetry={() => void load(false)} />}

      {loading && !feed && <LoadingState label="Memuat data gerbang…" />}

      {feed && (
        <>
          {!isSatpamOnly && (
            <div className="bento mb-6">
              <div className="card span-3">
                <div className="card-title">Hadir hari ini</div>
                <div className="kpi">{summary.HADIR ?? 0}</div>
                <div className="card-sub">dari {totalStudents} siswa tercatat</div>
              </div>
              <div className="card span-3">
                <div className="card-title">Terlambat</div>
                <div className="kpi">{summary.TERLAMBAT ?? 0}</div>
                <div className={`delta ${missingReasons > 0 ? 'warn' : 'good'} mt-1`}>
                  <Timer className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  {missingReasons > 0 ? `${missingReasons} belum ada alasan` : 'Semua alasan tercatat'}
                </div>
              </div>
              <div className="card span-3">
                <div className="card-title">Belum hadir</div>
                <div className="kpi">{summary.BELUM_HADIR ?? 0}</div>
                <div className="card-sub">belum ada presensi harian</div>
              </div>
              <div className="card span-3">
                <div className="card-title">Bolos JP</div>
                <div className="kpi">{summary.BOLOS_JP ?? 0}</div>
                <div className="card-sub">siswa dengan JP bolos hari ini</div>
              </div>
            </div>
          )}

          <div className="bento">
            <section className="card span-7">
              <div className="card-head">
                <div>
                  <h2>Scan terakhir</h2>
                  <p className="card-sub">
                    {formatDateId(`${feed.date}T12:00:00`)} · diperbarui {formatTimeWib(feed.generated_at)} WIB
                  </p>
                </div>
                <Pill tone="hadir">Live</Pill>
              </div>

              <div className="filter-chips mb-3">
                {(
                  [
                    ['all', 'Semua'],
                    ['IN', 'Masuk'],
                    ['OUT', 'Keluar'],
                    ['LATE', 'Terlambat'],
                  ] as const
                ).map(([value, label]) => (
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

              {visibleEvents.length > 0 ? (
                <div className="table-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Waktu</th>
                        <th scope="col">Siswa</th>
                        <th scope="col">Kelas</th>
                        <th scope="col">Arah</th>
                        <th scope="col">Metode</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleEvents.map((row) => (
                        <tr key={row.id}>
                          <td className="cell-primary mono">{formatTimeWib(row.occurred_at)}</td>
                          <td>
                            <span className="cell-name">{row.full_name}</span>
                            {row.synced_offline && <div className="cell-sub">Tersinkron dari offline</div>}
                          </td>
                          <td>{row.classroom_name ?? '—'}</td>
                          <td>{DIRECTION_LABELS[row.direction] ?? row.direction}</td>
                          <td>
                            {METHOD_LABELS[row.method] ?? row.method}
                            {row.device_code && <div className="cell-sub mono">{row.device_code}</div>}
                          </td>
                          <td>
                            <Pill tone={statusTone(row.status)}>
                              {EVENT_STATUS_LABELS[row.status] ?? row.status}
                            </Pill>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState
                  icon={DoorOpen}
                  title="Tidak ada scan pada filter ini"
                  description="Ubah filter atau muat ulang data gerbang."
                />
              )}
            </section>

            <section className="card span-5">
              <div className="card-head">
                <div>
                  <h2>Keterlambatan</h2>
                  <p className="card-sub">
                    {isSatpamOnly
                      ? 'Daftar siswa terlambat hari ini.'
                      : 'Catat alasan sebelum jam pelajaran pertama.'}
                  </p>
                </div>
                {!isSatpamOnly && (
                  <Pill tone={missingReasons > 0 ? 'pending' : 'hadir'}>
                    {missingReasons > 0 ? `${missingReasons} belum` : 'Lengkap'}
                  </Pill>
                )}
              </div>

              {feed.late_students.length === 0 ? (
                <EmptyState title="Tidak ada keterlambatan" description="Belum ada siswa berstatus TERLAMBAT hari ini." />
              ) : (
                <div className="stack">
                  {feed.late_students.map((row) => (
                    <div key={row.attendance_day_id} className="rounded-2xl border border-[var(--line)] p-3">
                      <div className="between items-start gap-3">
                        <div className="grow">
                          <div className="cell-name">{row.full_name}</div>
                          <div className="cell-sub">
                            {row.classroom_name ?? 'Tanpa rombel'} · masuk {formatTimeWib(row.first_in_at)} ·{' '}
                            {row.late_minutes} menit
                          </div>
                          {!isSatpamOnly && row.late_reason && (
                            <div className="tiny mt-1 text-[var(--muted-strong)]">Alasan: {row.late_reason}</div>
                          )}
                          {!isSatpamOnly && row.late_handled_at && (
                            <div className="tiny mt-1 text-[var(--on-sage)]">
                              Ditindaklanjuti {formatTimeWib(row.late_handled_at)}
                            </div>
                          )}
                        </div>
                        {!isSatpamOnly && canFollowUp && (
                          <div className="flex flex-col items-end gap-1">
                            <button type="button" className="btn btn-sm" onClick={() => openReason(row)}>
                              {row.late_reason ? 'Ubah alasan' : 'Catat alasan'}
                            </button>
                            {!row.late_handled_at && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                disabled={followupId === row.attendance_day_id}
                                onClick={() => void markFollowup(row)}
                              >
                                {followupId === row.attendance_day_id ? 'Menyimpan…' : 'Tandai ditindaklanjuti'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {!isSatpamOnly && canFollowUp && !row.late_reason && (
                        <p className="hint mt-2">Alasan belum dicatat. Isi 5–120 karakter.</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      <Modal
        open={reasonTarget !== null}
        onClose={() => (savingReason ? undefined : setReasonTarget(null))}
        title="Catat alasan terlambat"
        sub={
          reasonTarget
            ? `${reasonTarget.full_name} · ${reasonTarget.classroom_name ?? 'Tanpa rombel'} · masuk ${formatTimeWib(reasonTarget.first_in_at)}`
            : undefined
        }
        footer={
          <>
            <button type="button" className="btn" onClick={() => setReasonTarget(null)} disabled={savingReason}>
              Batal
            </button>
            <button type="submit" form="late-reason-form" className="btn btn-primary" disabled={savingReason}>
              <Save className="size-4" strokeWidth={1.75} />
              {savingReason ? 'Menyimpan…' : 'Simpan alasan'}
            </button>
          </>
        }
      >
        <form id="late-reason-form" onSubmit={submitReason} className="stack">
          {reasonError && (
            <InlineAlert tone="error" live>
              <strong>Alasan gagal disimpan</strong>
              <span>{reasonError}</span>
            </InlineAlert>
          )}
          <div className="field">
            <label htmlFor="lateReason">Alasan</label>
            <textarea
              id="lateReason"
              className="textarea"
              rows={3}
              minLength={5}
              maxLength={120}
              required
              value={reasonText}
              onChange={(event) => setReasonText(event.target.value)}
              placeholder="Contoh: ban sepeda bocor, antre angkutan, urusan keluarga."
            />
            <span className="hint">{reasonText.trim().length}/120 karakter. Minimal 5 karakter.</span>
          </div>
        </form>
      </Modal>
    </TatapLayout>
  )
}
