import { Head, Link, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  RefreshCw,
  Search,
  Users,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatInitials } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

interface ScheduleSession {
  id: string
  opened_at: string
  closed_at: string | null
}

interface Schedule {
  schedule_id: number
  date: string
  start_time: string
  end_time: string
  subject: { name: string }
  classroom: { id: number; name: string }
  session: ScheduleSession | null
}

interface StudentRow {
  id: string
  identity_number: string
  full_name: string
  photo_path: string | null
  is_active: boolean
}

interface DayRow {
  student_id: string
  student_name: string
  day_status: string
}

type Status = 'HADIR' | 'SAKIT' | 'IZIN' | 'ALPHA'

const STATUSES: { value: Status; short: string; label: string }[] = [
  { value: 'HADIR', short: 'H', label: 'Hadir' },
  { value: 'SAKIT', short: 'S', label: 'Sakit' },
  { value: 'IZIN', short: 'I', label: 'Izin' },
  { value: 'ALPHA', short: 'A', label: 'Alpha' },
]

function prefillFromGate(dayStatus: string | undefined): Status {
  if (dayStatus === 'HADIR' || dayStatus === 'TERLAMBAT') return 'HADIR'
  if (dayStatus === 'SAKIT' || dayStatus === 'IZIN' || dayStatus === 'DISPENSASI') {
    return dayStatus === 'DISPENSASI' ? 'IZIN' : dayStatus
  }
  return 'ALPHA'
}

export default function LessonAttendance({ sessionId }: { sessionId: string }) {
  const { auth } = usePage<SharedPageProps>().props
  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [roster, setRoster] = useState<StudentRow[]>([])
  const [statuses, setStatuses] = useState<Record<string, Status>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  )

  const canJournal = auth.user?.permissions.includes('session.journal') ?? false

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const sessions = await apiRequest<{ data: Schedule[] }>('/api/v1/teacher/sessions')
      const found = sessions.data.find((row) => row.session?.id === sessionId) ?? null
      if (found === null || found.session === null) {
        setSchedule(null)
        setLoadError('Sesi mengajar tidak ditemukan pada jadwal hari ini.')
        return
      }
      setSchedule(found)

      const [students, days] = await Promise.all([
        apiRequest<{ data: StudentRow[] }>(
          `/api/v1/master/siswa?classroom_id=${found.classroom.id}&per_page=100&status=active`
        ),
        apiRequest<{ data: DayRow[] }>(
          `/api/v1/attendance?date=${encodeURIComponent(found.date)}&classroom_id=${found.classroom.id}`
        ),
      ])

      const gateByStudent = new Map(days.data.map((day) => [day.student_id, day.day_status]))
      const next: Record<string, Status> = {}
      for (const student of students.data) {
        next[student.id] = prefillFromGate(gateByStudent.get(student.id))
      }
      setRoster(students.data)
      setStatuses(next)
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : 'Gagal memuat sesi dan daftar siswa — periksa koneksi lalu coba lagi.'
      )
    } finally {
      setLoading(false)
    }
  }, [sessionId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (q === '') return roster
    return roster.filter(
      (student) =>
        student.full_name.toLowerCase().includes(q) ||
        student.identity_number.toLowerCase().includes(q)
    )
  }, [roster, search])

  const counts = useMemo(() => {
    const result: Record<Status, number> = { HADIR: 0, SAKIT: 0, IZIN: 0, ALPHA: 0 }
    for (const student of roster) {
      const status = statuses[student.id]
      if (status !== undefined) result[status] += 1
    }
    return result
  }, [roster, statuses])

  const setStatus = (studentId: string, status: Status) => {
    setStatuses((current) => ({ ...current, [studentId]: status }))
  }

  const markAllPresent = () => {
    const next: Record<string, Status> = {}
    for (const student of roster) next[student.id] = 'HADIR'
    setStatuses(next)
    setNotice('Semua siswa ditandai hadir. Sesuaikan yang perlu sebelum menyimpan.')
  }

  const submit = async () => {
    if (schedule === null) return
    if (!online) {
      setSaveError('Belum tersimpan — koneksi diperlukan untuk menyimpan presensi.')
      return
    }
    if (roster.length === 0) {
      setSaveError('Belum ada siswa pada rombel ini.')
      return
    }
    setSaving(true)
    setSaveError(null)
    setNotice(null)
    try {
      const attendances = roster.map((student) => ({
        student_id: student.id,
        status: statuses[student.id] ?? 'ALPHA',
      }))
      const res = await apiRequest<{ data: unknown[]; bolos_detected?: unknown[] }>(
        `/api/v1/teacher/sessions/${sessionId}/attendance`,
        { method: 'PUT', body: { attendances } }
      )
      const bolos = res.bolos_detected?.length ?? 0
      setNotice(
        `Presensi tersimpan (${attendances.length} siswa)${
          bolos > 0 ? ` · ${bolos} indikasi bolos JP tercatat otomatis` : ''
        }.`
      )
    } catch (err) {
      setSaveError(
        err instanceof ApiClientError ? err.message : 'Presensi gagal disimpan — coba lagi.'
      )
    } finally {
      setSaving(false)
    }
  }

  const closed = schedule?.session?.closed_at !== null && schedule?.session !== null

  return (
    <TatapLayout active="teaching" maxWidth="mobile">
      <Head title="Presensi Kelas" />

      <Link href="/app/teaching" className="back-link">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Jadwal mengajar
      </Link>

      <div className="page-head">
        <div>
          <div className="kicker">Presensi · Sesi</div>
          <h1>{schedule?.classroom.name ?? 'Presensi kelas'}</h1>
          <p>
            {schedule !== null
              ? `${schedule.subject.name} · ${schedule.start_time}–${schedule.end_time}`
              : 'Memuat detail sesi…'}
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
        <div className="alert warn mb-3" role="status">
          <WifiOff className="size-5 shrink-0" aria-hidden="true" />
          <div>
            <strong>Mode offline</strong>
            <span>Belum tersimpan — koneksi diperlukan untuk menyimpan presensi.</span>
          </div>
        </div>
      )}

      {loadError !== null && (
        <div className="alert error mb-3" role="alert">
          <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
          <div className="grow">
            <strong>Gagal memuat</strong>
            <span>{loadError}</span>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => void load()}>
            Coba lagi
          </button>
        </div>
      )}

      {closed && (
        <div className="alert warn mb-3" role="status">
          <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
          <div>
            <strong>Sesi sudah ditutup</strong>
            <span>Presensi tidak dapat diubah langsung. Ajukan koreksi bila perlu.</span>
          </div>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {notice ?? ''}
      </p>

      {notice !== null && (
        <div className="alert info mb-3">
          <Check className="size-5 shrink-0" aria-hidden="true" />
          <div>{notice}</div>
        </div>
      )}

      {saveError !== null && (
        <div className="alert error mb-3" role="alert">
          <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
          <div>{saveError}</div>
        </div>
      )}

      {loading && schedule === null ? (
        <div className="card" role="status">
          <p className="muted">Memuat daftar siswa…</p>
        </div>
      ) : roster.length === 0 ? (
        <div className="card text-center">
          <Users className="mx-auto mb-3 size-8 text-[var(--muted-strong)]" aria-hidden="true" />
          <h2 className="text-base font-bold">Belum ada siswa</h2>
          <p className="muted text-sm mt-1">
            Rombel ini belum memiliki siswa aktif, atau daftar tidak dapat dimuat.
          </p>
        </div>
      ) : (
        <>
          <div className="card tight">
            <div className="row justify-between">
              <span className="pill hadir">H {counts.HADIR}</span>
              <span className="pill sakit">S {counts.SAKIT}</span>
              <span className="pill izin">I {counts.IZIN}</span>
              <span className="pill alpha">A {counts.ALPHA}</span>
              <span className="tiny muted">{roster.length} siswa</span>
            </div>
          </div>

          <label className="search mt-3 flex items-center gap-2 rounded-xl border border-[var(--line)] bg-white px-3">
            <Search className="size-4 text-[var(--muted-strong)]" aria-hidden="true" />
            <input
              className="input border-0 bg-transparent px-0"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama atau NISN"
              aria-label="Cari siswa"
            />
          </label>

          <div className="between mt-3">
            <span className="tiny muted">H hadir · S sakit · I izin · A alpha</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={markAllPresent}
              disabled={closed}
            >
              Semua hadir
            </button>
          </div>
          <p className="tiny muted mt-1">
            Status awal mengikuti data gerbang hari ini. Periksa dan sesuaikan sebelum menyimpan.
          </p>

          {filtered.length === 0 ? (
            <div className="card mt-3 text-center">
              <h2 className="text-base font-bold">Tidak ada siswa</h2>
              <p className="muted text-sm mt-1">Ubah kata kunci pencarian.</p>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2">
              {filtered.map((student) => {
                const current = statuses[student.id] ?? 'ALPHA'
                return (
                  <div className="card tight" key={student.id}>
                    <div className="row gap-2">
                      <span className="avatar shrink-0" aria-hidden="true">
                        {formatInitials(student.full_name)}
                      </span>
                      <div className="grow min-w-0">
                        <div className="truncate text-[13px] font-bold" title={student.full_name}>
                          {student.full_name}
                        </div>
                        <div className="tiny muted truncate">{student.identity_number}</div>
                      </div>
                    </div>
                    <div
                      className="mt-2 grid grid-cols-4 gap-1"
                      role="group"
                      aria-label={`Status ${student.full_name}`}
                    >
                      {STATUSES.map((option) => {
                        const active = current === option.value
                        return (
                          <button
                            key={option.value}
                            type="button"
                            className={`min-h-[44px] rounded-lg border text-xs font-bold ${
                              active
                                ? 'border-[var(--ink)] bg-[var(--ink)] text-white'
                                : 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted-strong)]'
                            }`}
                            onClick={() => setStatus(student.id, option.value)}
                            aria-pressed={active}
                            aria-label={`${option.label} — ${student.full_name}`}
                            disabled={closed}
                          >
                            {option.short}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <button
            type="button"
            className="btn btn-primary btn-block mt-4"
            onClick={() => void submit()}
            disabled={saving || !online || closed}
            aria-busy={saving}
          >
            <Check className="size-4" aria-hidden="true" />
            {saving ? 'Menyimpan…' : 'Simpan presensi'}
          </button>
          {!online && (
            <p className="tiny muted text-center mt-2">
              Belum tersimpan — koneksi diperlukan. Tidak ada draft lokal.
            </p>
          )}

          {schedule?.session && canJournal && !closed && (
            <Link
              href={`/app/teaching/${sessionId}/close`}
              className="btn btn-block mt-2 no-underline"
            >
              Lanjut tutup sesi &amp; isi jurnal
            </Link>
          )}
        </>
      )}
    </TatapLayout>
  )
}
