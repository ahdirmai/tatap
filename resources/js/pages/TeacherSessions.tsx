import { Head, Link, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  DoorOpen,
  MapPin,
  RefreshCw,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatTimeWib } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

interface ScheduleSession {
  id: string
  teacher_id: string
  teacher_name: string
  substitute_for_teacher_id: string | null
  opened_at: string
  closed_at: string | null
  teaching_journal: string | null
  verification_method: string
}

interface Schedule {
  schedule_id: number
  date: string
  jp_start: number
  jp_end: number
  start_time: string
  end_time: string
  room: string | null
  subject: { id: number; code: string; name: string }
  classroom: { id: number; name: string }
  teacher: { id: string; full_name: string }
  is_substitute_assignment: boolean
  substitution: {
    id: number
    substitute_teacher_id: string
    substitute_teacher_name: string
    reason: string | null
  } | null
  session: ScheduleSession | null
}

interface CalendarInfo {
  date: string
  type: 'SCHOOL_DAY' | 'HOLIDAY' | 'EVENT' | 'EXAM'
  gate_open_time: string | null
  late_after_time: string | null
  dismissal_time: string | null
}

interface SessionsResponse {
  data: Schedule[]
  sessions: ScheduleSession[]
  calendar: CalendarInfo
}

export default function TeacherSessions() {
  const { auth, school } = usePage<SharedPageProps>().props
  const [response, setResponse] = useState<SessionsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [openingId, setOpeningId] = useState<number | null>(null)
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  )

  const canJournal = auth.user?.permissions.includes('session.journal') ?? false
  const canOpen = auth.user?.permissions.includes('session.open') ?? false

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const res = await apiRequest<SessionsResponse>('/api/v1/teacher/sessions')
      setResponse(res)
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Gagal memuat jadwal mengajar — periksa koneksi lalu coba lagi.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => {
      setOnline(false)
      setNotice('Koneksi terputus. Sesi tidak dapat dibuka sampai koneksi pulih.')
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const openSession = async (schedule: Schedule) => {
    if (!online) {
      setNotice('Belum tersimpan — koneksi diperlukan untuk membuka sesi.')
      return
    }
    setOpeningId(schedule.schedule_id)
    setErrorMessage(null)
    setNotice(null)
    try {
      const checkIn = await apiRequest<{ data: { verification_token: string } }>(
        '/api/v1/teacher/check-in',
        {
          method: 'POST',
          body: { schedule_id: schedule.schedule_id, method: 'MANUAL' },
        }
      )
      await apiRequest('/api/v1/teacher/sessions/open', {
        method: 'POST',
        body: {
          schedule_id: schedule.schedule_id,
          verification_method: 'MANUAL',
          verification_token: checkIn.data.verification_token,
        },
      })
      setNotice(`Sesi ${schedule.subject.name} ${schedule.classroom.name} berhasil dibuka.`)
      await load()
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Gagal membuka sesi mengajar — coba lagi.'
      )
    } finally {
      setOpeningId(null)
    }
  }

  const schedules = response?.data ?? []
  const activeCount = schedules.filter(
    (s) => s.session !== null && s.session.closed_at === null
  ).length
  const isHoliday = response?.calendar.type === 'HOLIDAY'

  return (
    <TatapLayout active="teaching" maxWidth="mobile">
      <Head title="Jadwal Mengajar" />

      <div className="page-head">
        <div>
          <div className="kicker">Mengajar · Hari ini</div>
          <h1>Jadwal Mengajar</h1>
          <p>
            {school?.school_name ?? 'Sekolah'} · buka sesi, isi presensi, dan tutup dengan jurnal.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Muat ulang
        </button>
      </div>

      {!online && (
        <div className="alert warn" role="status">
          <WifiOff className="size-5 shrink-0" aria-hidden="true" />
          <div>
            <strong>Mode offline</strong>
            <span>Membuka sesi dan menyimpan presensi memerlukan koneksi ke server sekolah.</span>
          </div>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {notice ?? ''}
      </p>

      {notice !== null && (
        <div className="alert info mt-3">
          <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
          <div>{notice}</div>
        </div>
      )}

      {errorMessage !== null && (
        <div className="alert error mt-3" role="alert">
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

      {loading && response === null && (
        <div className="card mt-4" role="status">
          <p className="muted">Memuat jadwal mengajar…</p>
        </div>
      )}

      {!loading && !errorMessage && isHoliday && (
        <div className="alert warn mt-3">
          <Clock3 className="size-5 shrink-0" aria-hidden="true" />
          <div>
            <strong>Hari libur</strong>
            <span>Kalender akademik menandai hari ini sebagai libur. Sesi mengajar tidak dibuka.</span>
          </div>
        </div>
      )}

      {!loading && !errorMessage && response !== null && (
        <>
          <div className="grid grid-cols-3 gap-2 mt-4">
            <div className="card tight text-center">
              <div className="kpi text-[32px]">{schedules.length}</div>
              <div className="kpi-label">Sesi hari ini</div>
            </div>
            <div className="card tight text-center">
              <div className="kpi text-[32px]">{activeCount}</div>
              <div className="kpi-label">Sedang berlangsung</div>
            </div>
            <div className="card tight text-center">
              <div className="kpi text-[32px]">{schedules.filter((s) => s.session?.closed_at).length}</div>
              <div className="kpi-label">Sudah ditutup</div>
            </div>
          </div>

          {schedules.length === 0 ? (
            <div className="card mt-4 text-center">
              <BookOpen className="mx-auto mb-3 size-8 text-[var(--muted-strong)]" aria-hidden="true" />
              <h2 className="text-base font-bold">Belum ada jadwal</h2>
              <p className="muted text-sm mt-1">
                Tidak ada jadwal mengajar untuk Anda pada hari ini.
              </p>
            </div>
          ) : (
            <div className="stack mt-4">
              {schedules.map((schedule) => {
                const session = schedule.session
                const isActive = session !== null && session.closed_at === null
                const isClosed = session !== null && session.closed_at !== null
                const opening = openingId === schedule.schedule_id
                const substitute = schedule.substitution

                return (
                  <article className="card" key={schedule.schedule_id}>
                    <div className="between">
                      <div className="grow">
                        <div className="text-sm font-bold">
                          JP {schedule.jp_start}–{schedule.jp_end} · {schedule.classroom.name}
                        </div>
                        <div className="tiny muted">
                          {schedule.subject.name} · {schedule.start_time}–{schedule.end_time}
                          {schedule.room !== null ? ` · ${schedule.room}` : ''}
                        </div>
                      </div>
                      <span
                        className={`pill ${
                          isActive ? 'active' : isClosed ? 'neutral' : 'belum_hadir'
                        }`}
                      >
                        {isActive ? 'Berlangsung' : isClosed ? 'Selesai' : 'Belum dibuka'}
                      </span>
                    </div>

                    {(substitute !== null || (session !== null && session.substitute_for_teacher_id !== null)) && (
                      <div className="alert warn mt-3">
                        <ArrowLeftRight className="size-4 shrink-0" aria-hidden="true" />
                        <div>
                          <strong>Inval</strong>
                          <span>
                            {substitute !== null
                              ? `Dipegang ${substitute.substitute_teacher_name}`
                              : `Menggantikan ${schedule.teacher.full_name}`}
                            {substitute?.reason ? ` · ${substitute.reason}` : ''}
                          </span>
                        </div>
                      </div>
                    )}

                    {schedule.is_substitute_assignment && (
                      <p className="tiny muted mt-2">
                        <MapPin className="inline size-3.5" aria-hidden="true" /> Penugasan guru
                        pengganti untuk jadwal {schedule.teacher.full_name}.
                      </p>
                    )}

                    {session !== null && (
                      <p className="tiny muted mt-2">
                        Dibuka {formatTimeWib(session.opened_at)}
                        {session.closed_at !== null
                          ? ` · ditutup ${formatTimeWib(session.closed_at)}`
                          : ''}{' '}
                        · verifikasi {session.verification_method}
                      </p>
                    )}

                    <div className="row mt-3">
                      {session === null && !isHoliday && canOpen && (
                        <button
                          type="button"
                          className="btn btn-primary grow"
                          onClick={() => void openSession(schedule)}
                          disabled={!online || opening}
                          aria-busy={opening}
                        >
                          <DoorOpen className="size-4" aria-hidden="true" />
                          {opening ? 'Membuka…' : 'Check-in & buka sesi'}
                        </button>
                      )}
                      {session !== null && (
                        <Link
                          href={`/app/teaching/${session.id}`}
                          className="btn btn-primary grow no-underline"
                        >
                          <CheckCircle2 className="size-4" aria-hidden="true" />
                          {isClosed ? 'Lihat presensi' : 'Isi presensi'}
                        </Link>
                      )}
                      {session !== null && !isClosed && canJournal && (
                        <Link
                          href={`/app/teaching/${session.id}/close`}
                          className="btn no-underline"
                        >
                          Tutup & jurnal
                        </Link>
                      )}
                      {session === null && !isHoliday && !canOpen && (
                        <p className="tiny muted">Sesi belum dibuka oleh guru pengampu.</p>
                      )}
                    </div>

                    {!online && session === null && canOpen && (
                      <p className="tiny muted mt-2">
                        Belum tersimpan — koneksi diperlukan untuk membuka sesi.
                      </p>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </>
      )}
    </TatapLayout>
  )
}
