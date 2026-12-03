import { Head, Link, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gauge,
  Printer,
  RefreshCw,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatDateId, formatTimeWib } from '../lib/api'
import { resolveNavigation } from '../lib/navigation'
import type { SharedPageProps } from '../types/tatap'

interface AttendanceCounts {
  HADIR?: number
  TERLAMBAT?: number
  BELUM_HADIR?: number
  IZIN?: number
  SAKIT?: number
  ALPHA?: number
  DISPENSASI?: number
  BOLOS_JP?: number
}

interface TrendDay {
  date: string
  present: number
  late: number
  absent: number
  bolos: number
  attendance_rate_pct: number
}

interface ClassroomRow {
  classroom_id: number
  name: string
  grade_level: string | number
  total_students: number
  present: number
  late: number
  absent: number
  bolos: number
  attendance_rate_pct: number
}

interface ExecutiveData {
  today: {
    date: string
    total_active_students: number
    present_count: number
    attendance_rate_pct: number
    counts: AttendanceCounts
  }
  trend_7_days: TrendDay[]
  classrooms: ClassroomRow[]
  late_bolos_trend: Array<{ date: string; late: number; bolos: number }>
  pending_documents_count: number
  early_warning_summary: {
    total_flagged: number
    critical_count: number
    high_count: number
    warning_count: number
  }
  generated_at: string
}

interface GateEvent {
  id: string
  full_name: string
  classroom_name: string | null
  direction: string
  method: string
  status: string
  occurred_at: string
}

const TREND_ROWS = 8

export default function ExecutiveDashboard() {
  const { auth, nav } = usePage<SharedPageProps>().props
  const [data, setData] = useState<ExecutiveData | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [gateEvents, setGateEvents] = useState<GateEvent[]>([])
  const [gateError, setGateError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const res = await apiRequest<{ data: ExecutiveData }>('/api/v1/dashboard/executive')
      setData(res.data)
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Gagal memuat dashboard eksekutif.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const navIds = new Set(resolveNavigation(nav ?? []).map((item) => item.id))
  const permissions = new Set(auth.user?.permissions ?? [])
  const canMonitorGate = permissions.has('gate.monitor')

  const loadGateFeed = useCallback(async () => {
    if (!canMonitorGate) return
    setGateError(null)
    try {
      const res = await apiRequest<{ data: { events: GateEvent[] } }>(
        '/api/v1/gate/feed?limit=5'
      )
      setGateEvents(res.data.events)
    } catch (err) {
      setGateError(
        err instanceof ApiClientError ? err.message : 'Gagal memuat aktivitas gerbang.'
      )
    }
  }, [canMonitorGate])

  useEffect(() => {
    void loadGateFeed()
  }, [loadGateFeed])
  const counts = data?.today.counts ?? {}
  const lateCount = counts.TERLAMBAT ?? 0
  const alphaCount = counts.ALPHA ?? 0
  const bolosCount = counts.BOLOS_JP ?? 0
  const notRecorded = counts.BELUM_HADIR ?? 0

  const trend = data?.trend_7_days ?? []
  const averageRate =
    trend.length > 0
      ? trend.reduce((total, day) => total + day.attendance_rate_pct, 0) / trend.length
      : 0
  const daysWithLate = trend.filter((day) => day.late > 0).length
  const daysWithAbsence = trend.filter((day) => day.absent > 0).length

  const gradeRows = new Map<
    string,
    { students: number; present: number; late: number; absent: number; bolos: number }
  >()
  for (const room of data?.classrooms ?? []) {
    const key = String(room.grade_level ?? '—')
    const current = gradeRows.get(key) ?? {
      students: 0,
      present: 0,
      late: 0,
      absent: 0,
      bolos: 0,
    }
    gradeRows.set(key, {
      students: current.students + room.total_students,
      present: current.present + room.present,
      late: current.late + room.late,
      absent: current.absent + room.absent,
      bolos: current.bolos + room.bolos,
    })
  }

  return (
    <>
      <Head title="Dashboard Eksekutif" />
      <TatapLayout active="dashboard">
        <div className="page-head">
          <div>
            <div className="kicker">
              <Gauge aria-hidden="true" className="size-4" />
              {data ? formatDateId(data.today.date) : 'Ringkasan eksekutif'}
            </div>
            <h1>Kehadiran dan kedisiplinan sekolah</h1>
            <p>
              Angka dihitung dari presensi gerbang, presensi jam pelajaran, dan catatan
              kedisiplinan pada server sekolah.
              {data && <> Diperbarui {formatTimeWib(data.generated_at)} WIB.</>}
            </p>
          </div>
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                void loadDashboard()
                void loadGateFeed()
              }}
              disabled={loading}
            >
              <RefreshCw aria-hidden="true" className={loading ? 'animate-spin' : ''} />
              Muat ulang
            </button>
            {data && data.today.total_active_students > 0 && (
              <Link href="/app/print/eksekutif" className="btn btn-primary">
                <Printer aria-hidden="true" />
                Cetak laporan
              </Link>
            )}
          </div>
        </div>

        <div aria-live="polite" className="sr-only">
          {loading ? 'Memuat dashboard' : errorMessage ?? 'Dashboard siap'}
        </div>

        {loading && !data && (
          <section className="card span-12">
            <div className="card-title">Memuat…</div>
            <p className="card-sub">Mengambil ringkasan kehadiran dari server sekolah.</p>
          </section>
        )}

        {errorMessage && (
          <div className="alert error" role="alert">
            <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
            <div className="grow">
              <strong>Gagal memuat — coba lagi</strong>
              {errorMessage}
            </div>
            <button type="button" className="btn btn-sm" onClick={() => void loadDashboard()}>
              Coba lagi
            </button>
          </div>
        )}

        {data && (
          <div className="bento">
            <section className="card span-3">
              <div className="card-title">Kehadiran hari ini</div>
              <div className="kpi">{data.today.attendance_rate_pct}%</div>
              <div className="delta good">
                <CheckCircle2 aria-hidden="true" className="size-4" />
                {data.today.present_count} dari {data.today.total_active_students} siswa
              </div>
              <div className="card-sub">Hadir, terlambat, dan dispensasi dihitung hadir.</div>
            </section>

            <section className="card span-3">
              <div className="card-title">Terlambat</div>
              <div className="kpi">{lateCount}</div>
              <div className="delta warn">
                <Clock aria-hidden="true" className="size-4" />
                {notRecorded} siswa belum tercatat hari ini
              </div>
              <div className="card-sub">Scan gerbang setelah batas jam masuk.</div>
            </section>

            <section className="card span-3">
              <div className="card-title">Alpha atau bolos</div>
              <div className="kpi">{alphaCount + bolosCount}</div>
              <div className="delta bad">
                <AlertTriangle aria-hidden="true" className="size-4" />
                {alphaCount} alpha · {bolosCount} siswa bolos JP
              </div>
              <div className="card-sub">Tanpa izin dan tanpa gate pass.</div>
            </section>

            <section className="card span-3">
              <div className="card-title">Siswa aktif</div>
              <div className="kpi">{data.today.total_active_students}</div>
              <div className="delta">
                <Users aria-hidden="true" className="size-4" />
                {data.classrooms.length} rombel terdaftar
              </div>
              <div className="card-sub">Data kehadiran per {formatDateId(data.today.date)}.</div>
            </section>

            <section className="card span-8">
              <div className="card-head">
                <div>
                  <div className="card-title">Tren {trend.length} hari terakhir</div>
                  <h2>Kehadiran harian</h2>
                </div>
              </div>
              {trend.length === 0 ? (
                <p className="card-sub">Belum ada data tren pada rentang ini.</p>
              ) : (
                <>
                  <div
                    className="dotmatrix"
                    role="img"
                    aria-label={`Tren kehadiran ${trend.length} hari terakhir`}
                    style={{ gridTemplateColumns: `repeat(${trend.length}, minmax(0, 1fr))` }}
                  >
                    {trend.map((day) => {
                      const filled = Math.round((day.attendance_rate_pct / 100) * TREND_ROWS)
                      const lateSegment = day.late > 0 ? 1 : 0
                      const absentSegment = day.absent > 0 ? 1 : 0
                      const presentDots = Math.min(
                        filled,
                        TREND_ROWS - lateSegment - absentSegment
                      )
                      return (
                        <div
                          key={day.date}
                          className="dotcol"
                          title={`${formatDateId(day.date)}: ${day.attendance_rate_pct}% hadir, ${day.late} terlambat, ${day.absent} absen, ${day.bolos} bolos`}
                        >
                          {Array.from({ length: TREND_ROWS }, (_, index) => {
                            let tone = ''
                            if (index < presentDots) tone = 'on'
                            else if (index < presentDots + lateSegment) tone = 'late'
                            else if (index < presentDots + lateSegment + absentSegment) tone = 'alpha'
                            return <span key={index} className={`dot-cell ${tone}`} />
                          })}
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[var(--muted-strong)]">
                    <span className="inline-flex items-center gap-1.5">
                      <i className="size-2.5 rounded-full bg-[var(--chart-green)]" aria-hidden="true" />
                      Hadir
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <i className="size-2.5 rounded-full bg-[#facc15]" aria-hidden="true" />
                      Ada keterlambatan
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <i className="size-2.5 rounded-full bg-[#f87171]" aria-hidden="true" />
                      Ada alpha/sakit/izin
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-3">
                    <div>
                      <div className="kpi-md">{averageRate.toFixed(1)}%</div>
                      <div className="tiny text-[var(--muted-strong)]">rata-rata hadir</div>
                    </div>
                    <div>
                      <div className="kpi-md">{daysWithLate}</div>
                      <div className="tiny text-[var(--muted-strong)]">hari ada keterlambatan</div>
                    </div>
                    <div>
                      <div className="kpi-md">{daysWithAbsence}</div>
                      <div className="tiny text-[var(--muted-strong)]">hari ada ketidakhadiran</div>
                    </div>
                  </div>
                </>
              )}
            </section>

            <section className="card span-4">
              <div className="card-head">
                <div>
                  <div className="card-title">Per tingkat</div>
                  <h2>Rata-rata hari ini</h2>
                </div>
              </div>
              {gradeRows.size === 0 ? (
                <p className="card-sub">Belum ada rombel yang terdaftar.</p>
              ) : (
                <div className="stack">
                  {[...gradeRows.entries()].map(([grade, row]) => {
                    const rate =
                      row.students > 0 ? Math.round((row.present / row.students) * 1000) / 10 : 0
                    return (
                      <div key={grade}>
                        <div className="between">
                          <span className="tiny">
                            <strong>Tingkat {grade}</strong> · {rate}%
                          </span>
                          <span className="tiny text-[var(--muted-strong)]">
                            {row.late} terlambat
                          </span>
                        </div>
                        <div className="progress mt-1">
                          <span style={{ width: `${rate}%` }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            <section className="card span-4">
              <div className="card-head">
                <div>
                  <div className="card-title">Gerbang langsung</div>
                  <h2>Scan terakhir</h2>
                </div>
                {gateEvents.length > 0 && <span className="pill hadir">Live</span>}
              </div>
              {gateError ? (
                <p className="card-sub">{gateError}</p>
              ) : gateEvents.length === 0 ? (
                <p className="card-sub">Belum ada scan gerbang hari ini.</p>
              ) : (
                <div className="stack">
                  {gateEvents.map((event) => (
                    <div key={event.id} className="flex items-center gap-3 py-2">
                      <div className="grow">
                        <div className="cell-name">{event.full_name}</div>
                        <div className="cell-sub">
                          {event.classroom_name ?? '—'} · {event.method} · {event.direction}
                        </div>
                      </div>
                      <span className="mono tiny">{formatTimeWib(event.occurred_at)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="row mt-4">
                {navIds.has('gate') && (
                  <Link href="/app/gate" className="btn btn-sm">
                    Buka monitor gerbang
                  </Link>
                )}
              </div>
            </section>

            <section className="card span-4">
              <div className="card-head">
                <div>
                  <div className="card-title">Tindak lanjut</div>
                  <h2>Perlu perhatian</h2>
                </div>
              </div>
              <div className="stack">
                <div className="flex items-center gap-3 py-2">
                  <div className="grow">
                    <div className="cell-name">Persetujuan dokumen menunggu</div>
                    <div className="cell-sub">Surat dan dispensasi di kotak persetujuan</div>
                  </div>
                  <span className="pill pending">{data.pending_documents_count}</span>
                </div>
                <div className="flex items-center gap-3 py-2">
                  <div className="grow">
                    <div className="cell-name">Siswa di radar perwalian</div>
                    <div className="cell-sub">
                      {data.early_warning_summary.critical_count} kritis ·{' '}
                      {data.early_warning_summary.high_count} tinggi
                    </div>
                  </div>
                  <span className="pill late">{data.early_warning_summary.total_flagged}</span>
                </div>
              </div>
              <div className="row mt-4">
                {navIds.has('documents') && permissions.has('document.decide') && (
                  <Link href="/app/documents" className="btn btn-sm">
                    Buka persetujuan
                  </Link>
                )}
                {navIds.has('early-warning') && permissions.has('earlywarning.view') && (
                  <Link href="/app/early-warning" className="btn btn-sm">
                    Buka perwalian
                  </Link>
                )}
              </div>
            </section>

            <section className="table-wrap span-12">
              <div className="between px-5 pt-4 pb-3">
                <div>
                  <div className="card-title">Kehadiran per rombel</div>
                  <h3 className="mt-0.5">Rincian hari ini</h3>
                </div>
              </div>
              {data.classrooms.length === 0 ? (
                <p className="card-sub px-5 pb-5">Belum ada rombel dengan data kehadiran.</p>
              ) : (
                <div className="table-scroll">
                  <table className="table responsive-table">
                    <thead>
                      <tr>
                        <th>Rombel</th>
                        <th className="num">Siswa</th>
                        <th className="num">Hadir</th>
                        <th className="num">Terlambat</th>
                        <th className="num">Absen</th>
                        <th className="num">Bolos JP</th>
                        <th className="num">Persentase</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.classrooms.map((room) => (
                        <tr key={room.classroom_id}>
                          <td data-label="Rombel" className="cell-primary">
                            <span className="cell-name">{room.name}</span>
                            <span className="cell-sub">Tingkat {room.grade_level}</span>
                          </td>
                          <td data-label="Siswa" className="num">
                            {room.total_students}
                          </td>
                          <td data-label="Hadir" className="num">
                            {room.present}
                          </td>
                          <td data-label="Terlambat" className="num">
                            {room.late}
                          </td>
                          <td data-label="Absen" className="num">
                            {room.absent}
                          </td>
                          <td data-label="Bolos JP" className="num">
                            {room.bolos}
                          </td>
                          <td data-label="Persentase" className="num">
                            {room.attendance_rate_pct}%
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
      </TatapLayout>
    </>
  )
}
