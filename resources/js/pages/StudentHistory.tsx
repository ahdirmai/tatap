import { Head, Link, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  CalendarCheck,
  ChevronDown,
  History,
  RefreshCw,
  ShieldAlert,
  Ticket,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatDateId, formatTimeWib } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

interface HistoryData {
  student: {
    id: string
    identity_number: string
    full_name: string
    classroom_id: number | null
    classroom_name: string | null
    discipline_points: number
  }
  period: { from: string; to: string }
  summary: {
    HADIR: number
    TERLAMBAT: number
    SAKIT: number
    IZIN: number
    DISPENSASI: number
    ALPHA: number
    BOLOS_JP: number
    discipline_points: number
  }
  attendance_days: {
    id: string
    attendance_date: string
    day_status: string
    departure_status: string | null
    first_in_at: string | null
    last_out_at: string | null
    late_minutes: number
    late_reason: string | null
  }[]
  gate_events: {
    id: string
    direction: string
    method: string
    status: string
    attended_on: string
    occurred_at: string
  }[]
  violations: {
    id: string
    violation_code: string
    violation_name: string
    points: number
    occurred_at: string
    note: string | null
    is_voided: boolean
  }[]
  active_gate_passes: {
    id: string
    reason: string
    valid_from: string
    valid_until: string
    status: string
  }[]
  leave_requests: {
    id: string
    leave_type: string
    start_date: string
    end_date: string
    reason: string
    status: string
    decision_note: string | null
  }[]
}

const DAY_LABEL: Record<string, string> = {
  HADIR: 'Hadir',
  TERLAMBAT: 'Terlambat',
  SAKIT: 'Sakit',
  IZIN: 'Izin',
  DISPENSASI: 'Dispensasi',
  ALPHA: 'Alpha',
  BOLOS_JP: 'Bolos JP',
}

const dayTone = (status: string): string =>
  status === 'HADIR'
    ? 'hadir'
    : status === 'TERLAMBAT'
      ? 'terlambat'
      : status === 'ALPHA' || status === 'BOLOS_JP'
        ? 'alpha'
        : 'izin'

const leaveLabel = (type: string): string =>
  type === 'SAKIT' ? 'Sakit' : type === 'IZIN' ? 'Izin' : 'Dispensasi'

interface StudentOption {
  id: string
  full_name: string
  identity_number: string
  classroom_name: string | null
}

export default function StudentHistory() {
  const { auth } = usePage<SharedPageProps>().props
  const canSubmitLeave = auth.user?.permissions.includes('leave.submit') ?? false
  const isStudent = auth.user?.roles.includes('siswa') ?? false
  const canSearchStudents = auth.user?.permissions.includes('master.view') ?? false
  const [data, setData] = useState<HistoryData | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [selected, setSelected] = useState<StudentOption | null>(null)
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState<StudentOption[]>([])
  const [searching, setSearching] = useState(false)

  const load = useCallback(async (studentId?: string) => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const suffix = studentId ? `?student_id=${encodeURIComponent(studentId)}` : ''
      const res = await apiRequest<{ data: HistoryData }>(`/api/v1/history${suffix}`)
      setData(res.data)
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Gagal memuat riwayat kehadiran — periksa koneksi lalu coba lagi.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isStudent) void load()
    else setLoading(false)
  }, [isStudent, load])

  useEffect(() => {
    if (isStudent || !canSearchStudents) return
    const timer = window.setTimeout(() => {
      void (async () => {
        setSearching(true)
        try {
          const res = await apiRequest<{ data: StudentOption[] }>(
            `/api/v1/master/students?per_page=10&q=${encodeURIComponent(query.trim())}`
          )
          setOptions(res.data)
        } catch {
          setOptions([])
        } finally {
          setSearching(false)
        }
      })()
    }, 300)
    return () => window.clearTimeout(timer)
  }, [canSearchStudents, isStudent, query])

  const pickStudent = (student: StudentOption) => {
    setSelected(student)
    setOptions([])
    void load(student.id)
  }

  return (
    <TatapLayout active="history" maxWidth="mobile">
      <Head title="Riwayat Kehadiran" />

      <div className="page-head">
        <div>
          <div className="kicker">Riwayat · 30 hari</div>
          <h1>Riwayat kehadiran</h1>
          <p>
            {data !== null
              ? `${data.student.full_name} · ${data.student.classroom_name ?? 'Tanpa rombel'}`
              : 'Memuat data kehadiran…'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => void load(selected?.id)}
          disabled={loading}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Muat ulang
        </button>
      </div>

      {!isStudent && (
        <div className="card mb-3">
          <div className="card-head">
            <div>
              <h2 className="card-title">Pilih siswa</h2>
              <p className="card-sub">
                {canSearchStudents
                  ? 'Cari nama atau NISN. Wali kelas dibatasi ke rombel perwaliannya.'
                  : 'Akun Anda tidak memiliki akses pencarian siswa.'}
              </p>
            </div>
            {selected !== null && <span className="chip">{selected.full_name}</span>}
          </div>
          {canSearchStudents && (
            <label className="field">
              <span className="label">Nama atau NISN</span>
              <input
                className="input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Contoh: Nadia atau 0081234501"
                autoComplete="off"
              />
            </label>
          )}
          {searching && <p className="muted text-sm mt-2">Mencari siswa…</p>}
          {options.length > 0 && (
            <ul className="mt-3 flex flex-col gap-2" role="list">
              {options.map((student) => (
                <li key={student.id}>
                  <button
                    type="button"
                    className="btn btn-sm w-full justify-between"
                    onClick={() => pickStudent(student)}
                  >
                    <span>{student.full_name}</span>
                    <span className="mono text-xs">
                      {student.identity_number}
                      {student.classroom_name ? ` · ${student.classroom_name}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {errorMessage !== null && (
        <div className="alert error mb-3" role="alert">
          <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
          <div className="grow">
            <strong>Gagal memuat</strong>
            <span>{errorMessage}</span>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => void load()}>
            Coba lagi
          </button>
        </div>
      )}

      {loading && data === null && (
        <div className="card" role="status">
          <p className="muted">Memuat riwayat kehadiran…</p>
        </div>
      )}

      {!loading && data === null && errorMessage === null && (isStudent || selected !== null) && (
        <div className="card text-center">
          <History className="mx-auto mb-3 size-8 text-[var(--muted-strong)]" aria-hidden="true" />
          <h2 className="text-base font-bold">Belum ada data</h2>
          <p className="muted text-sm mt-1">Riwayat akan muncul setelah ada catatan kehadiran.</p>
        </div>
      )}

      {data !== null && (
        <>
          <div className="card tight">
            <div className="between">
              <div>
                <div className="tiny muted">Poin kedisiplinan tercatat</div>
                <div className="kpi text-[34px]">{data.summary.discipline_points}</div>
              </div>
              <div className="text-right">
                <span className={`pill ${data.summary.BOLOS_JP > 0 ? 'alpha' : 'hadir'}`}>
                  {data.summary.BOLOS_JP > 0 ? `${data.summary.BOLOS_JP} bolos JP` : 'Baik'}
                </span>
                <div className="tiny muted mt-1">{data.summary.HADIR + data.summary.TERLAMBAT} hari hadir</div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3 text-center">
              <div>
                <div className="text-base font-bold">{data.summary.HADIR}</div>
                <div className="tiny muted">Hadir</div>
              </div>
              <div>
                <div className="text-base font-bold">{data.summary.TERLAMBAT}</div>
                <div className="tiny muted">Terlambat</div>
              </div>
              <div>
                <div className="text-base font-bold">
                  {data.summary.IZIN + data.summary.SAKIT + data.summary.DISPENSASI}
                </div>
                <div className="tiny muted">Izin / sakit</div>
              </div>
            </div>
          </div>

          <div className="card mt-3">
            <div className="card-head">
              <h2 className="card-title">
                <Ticket className="size-4" aria-hidden="true" /> Gate pass aktif
              </h2>
            </div>
            {data.active_gate_passes.length === 0 ? (
              <p className="muted text-sm">Tidak ada gate pass aktif.</p>
            ) : (
              <ul className="stack">
                {data.active_gate_passes.map((pass) => (
                  <li key={pass.id} className="between border-b border-[var(--line)] pb-2 last:border-0">
                    <div>
                      <div className="text-sm font-semibold">{pass.reason}</div>
                      <div className="tiny muted">
                        {formatTimeWib(pass.valid_from)} – {formatTimeWib(pass.valid_until)}
                      </div>
                    </div>
                    <span className="pill active">{pass.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4 mb-2 text-sm font-bold">Timeline harian</div>
          {data.attendance_days.length === 0 ? (
            <div className="card text-center">
              <CalendarCheck
                className="mx-auto mb-3 size-8 text-[var(--muted-strong)]"
                aria-hidden="true"
              />
              <h2 className="text-base font-bold">Belum ada catatan</h2>
              <p className="muted text-sm mt-1">
                Tidak ada catatan kehadiran pada periode {formatDateId(data.period.from)} –{' '}
                {formatDateId(data.period.to)}.
              </p>
            </div>
          ) : (
            <div className="stack">
              {data.attendance_days.map((day) => {
                const dayLeaves = data.leave_requests.filter(
                  (leave) => leave.start_date <= day.attendance_date && leave.end_date >= day.attendance_date
                )
                const dayViolations = data.violations.filter(
                  (violation) => violation.occurred_at.slice(0, 10) === day.attendance_date
                )
                const dayGateEvents = data.gate_events.filter(
                  (event) => event.attended_on === day.attendance_date
                )

                return (
                  <details className="card" key={day.id}>
                    <summary className="flex cursor-pointer list-none items-center gap-3">
                      <span className={`pill ${dayTone(day.day_status)}`}>
                        {DAY_LABEL[day.day_status] ?? day.day_status}
                      </span>
                      <span className="grow">
                        <span className="block text-sm font-semibold">
                          {formatDateId(day.attendance_date)}
                        </span>
                        <span className="block tiny muted">
                          Masuk {formatTimeWib(day.first_in_at)} · Pulang{' '}
                          {formatTimeWib(day.last_out_at)}
                          {day.late_minutes > 0 ? ` · terlambat ${day.late_minutes} menit` : ''}
                        </span>
                      </span>
                      <ChevronDown className="size-4 text-[var(--muted-strong)]" aria-hidden="true" />
                    </summary>

                    <div className="mt-3 border-t border-[var(--line)] pt-3">
                      {day.late_reason !== null && (
                        <p className="tiny muted">Alasan terlambat: {day.late_reason}</p>
                      )}
                      <div className="tiny muted">
                        {dayGateEvents.length} peristiwa gerbang · status pulang{' '}
                        {day.departure_status ?? '—'}
                      </div>

                      {dayLeaves.length > 0 && (
                        <ul className="mt-2 stack">
                          {dayLeaves.map((leave) => (
                            <li key={leave.id} className="between">
                              <span className="text-sm">
                                {leaveLabel(leave.leave_type)} · {leave.status}
                              </span>
                              <span className="tiny muted">{leave.reason}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {dayViolations.length > 0 && (
                        <ul className="mt-2 stack">
                          {dayViolations.map((violation) => (
                            <li key={violation.id} className="between">
                              <span className="text-sm">
                                <ShieldAlert
                                  className="mr-1 inline size-4 text-[var(--on-coral)]"
                                  aria-hidden="true"
                                />
                                {violation.violation_name}
                                {violation.is_voided ? ' (dibatalkan)' : ''}
                              </span>
                              <span className="tiny muted">{violation.points} poin</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {dayGateEvents.length > 0 && (
                        <ul className="mt-2 stack">
                          {dayGateEvents.map((event) => (
                            <li key={event.id} className="between">
                              <span className="tiny">
                                {event.direction === 'IN' ? 'Masuk' : 'Keluar'} · {event.method}
                              </span>
                              <span className="tiny muted">
                                {formatTimeWib(event.occurred_at)} · {event.status}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </details>
                )
              })}
            </div>
          )}

          {data.leave_requests.length > 0 && (
            <div className="card mt-3">
              <div className="card-head">
                <h2 className="card-title">
                  <CalendarCheck className="size-4" aria-hidden="true" /> Pengajuan izin
                </h2>
              </div>
              <ul className="stack">
                {data.leave_requests.slice(0, 5).map((leave) => (
                  <li key={leave.id} className="between border-b border-[var(--line)] pb-2 last:border-0">
                    <div>
                      <div className="text-sm font-semibold">{leaveLabel(leave.leave_type)}</div>
                      <div className="tiny muted">
                        {formatDateId(leave.start_date)}
                        {leave.end_date !== leave.start_date ? ` – ${formatDateId(leave.end_date)}` : ''}
                      </div>
                    </div>
                    <span
                      className={`pill ${
                        leave.status === 'APPROVED'
                          ? 'approved'
                          : leave.status === 'REJECTED'
                            ? 'rejected'
                            : leave.status === 'CANCELLED'
                              ? 'neutral'
                              : 'pending'
                      }`}
                    >
                      {leave.status === 'APPROVED'
                        ? 'Disetujui'
                        : leave.status === 'REJECTED'
                          ? 'Ditolak'
                          : leave.status === 'CANCELLED'
                            ? 'Dibatalkan'
                            : 'Menunggu'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {canSubmitLeave && (
            <Link href="/app/leave/new" className="btn btn-block mt-3 no-underline">
              Ajukan izin
            </Link>
          )}
        </>
      )}
    </TatapLayout>
  )
}
