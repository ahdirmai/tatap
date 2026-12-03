import { Head, Link } from '@inertiajs/react'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Lock,
  RefreshCw,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest } from '../lib/api'

interface ScheduleSession {
  id: string
  opened_at: string
  closed_at: string | null
  teaching_journal: string | null
}

interface Schedule {
  date: string
  start_time: string
  end_time: string
  subject: { name: string }
  classroom: { id: number; name: string }
  session: ScheduleSession | null
}

interface DayRow {
  day_status: string
}

interface AttendanceResponse {
  data: DayRow[]
  meta?: { total?: number }
}

const SUMMARY_STATUSES = ['HADIR', 'TERLAMBAT', 'SAKIT', 'IZIN', 'DISPENSASI', 'ALPHA'] as const

export default function TeachingJournalClose({ sessionId }: { sessionId: string }) {
  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [summary, setSummary] = useState<Record<string, number>>({})
  const [journal, setJournal] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const [closedAt, setClosedAt] = useState<string | null>(null)
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  )

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const sessions = await apiRequest<{ data: Schedule[] }>('/api/v1/teacher/sessions')
      const found = sessions.data.find((row) => row.session?.id === sessionId) ?? null
      if (found === null || found.session === null) {
        setLoadError('Sesi mengajar tidak ditemukan pada jadwal hari ini.')
        return
      }
      setSchedule(found)
      setClosedAt(found.session.closed_at)
      setJournal(found.session.teaching_journal ?? '')

      const attendance = await apiRequest<AttendanceResponse>(
        `/api/v1/attendance?date=${encodeURIComponent(found.date)}&classroom_id=${found.classroom.id}`
      )
      const counts: Record<string, number> = {}
      for (const row of attendance.data) {
        counts[row.day_status] = (counts[row.day_status] ?? 0) + 1
      }
      setSummary(counts)
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : 'Gagal memuat ringkasan sesi — periksa koneksi lalu coba lagi.'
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

  useEffect(() => {
    if (!confirming) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirming(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirming])

  const submit = async () => {
    setConfirming(false)
    if (!online) {
      setSaveError('Belum tersimpan — koneksi diperlukan untuk menutup sesi.')
      return
    }
    const trimmed = journal.trim()
    if (trimmed.length < 10) {
      setSaveError('Jurnal minimal 10 karakter agar dapat diaudit.')
      return
    }
    if (trimmed.length > 1000) {
      setSaveError('Jurnal maksimal 1000 karakter.')
      return
    }
    setSaving(true)
    setSaveError(null)
    setNotice(null)
    try {
      const res = await apiRequest<{ data: { closed_at: string; teaching_journal: string } }>(
        `/api/v1/teacher/sessions/${sessionId}/close`,
        { method: 'POST', body: { teaching_journal: trimmed } }
      )
      setNotice('Sesi ditutup. Jurnal mengajar tersimpan.')
      setClosedAt(res.data.closed_at)
      setJournal(res.data.teaching_journal)
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'SESSION_ALREADY_CLOSED') {
        setClosedAt(new Date().toISOString())
        setNotice('Sesi ini sudah ditutup sebelumnya.')
      } else {
        setSaveError(
          err instanceof ApiClientError ? err.message : 'Gagal menutup sesi — coba lagi.'
        )
      }
    } finally {
      setSaving(false)
    }
  }

  const isClosed = closedAt !== null
  const totalStudents =
    summary.HADIR !== undefined ||
    summary.TERLAMBAT !== undefined ||
    summary.SAKIT !== undefined ||
    summary.IZIN !== undefined ||
    summary.DISPENSASI !== undefined
      ? SUMMARY_STATUSES.reduce((sum, status) => sum + (summary[status] ?? 0), 0)
      : 0

  return (
    <TatapLayout active="teaching" maxWidth="mobile">
      <Head title="Tutup Sesi & Jurnal" />

      <Link href="/app/teaching" className="back-link">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Jadwal mengajar
      </Link>

      <div className="page-head">
        <div>
          <div className="kicker">Jurnal Mengajar · Sesi</div>
          <h1>{isClosed ? 'Sesi ditutup' : 'Tutup sesi'}</h1>
          <p>
            {schedule !== null
              ? `${schedule.classroom.name} · ${schedule.subject.name} · ${schedule.start_time}–${schedule.end_time}`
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
            <span>Belum tersimpan — koneksi diperlukan untuk menutup sesi. Jurnal tidak disimpan lokal.</span>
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

      <p className="sr-only" role="status" aria-live="polite">
        {notice ?? ''}
      </p>

      {notice !== null && (
        <div className="alert info mb-3">
          <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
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
          <p className="muted">Memuat ringkasan…</p>
        </div>
      ) : (
        <>
          <div className="card tight">
            <div className="between mb-2">
              <span className="kpi-label">Ringkasan kehadiran gerbang hari ini</span>
              <span className="tiny muted">{totalStudents} siswa</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="kpi text-[28px]">{summary.HADIR ?? 0}</div>
                <div className="kpi-label">Hadir</div>
              </div>
              <div>
                <div className="kpi text-[28px]">
                  {(summary.IZIN ?? 0) + (summary.SAKIT ?? 0) + (summary.DISPENSASI ?? 0)}
                </div>
                <div className="kpi-label">Izin / sakit</div>
              </div>
              <div>
                <div className="kpi text-[28px]">
                  {summary.ALPHA ?? 0}
                </div>
                <div className="kpi-label">Alpha</div>
              </div>
            </div>
            {summary.TERLAMBAT !== undefined && summary.TERLAMBAT > 0 && (
              <p className="tiny muted mt-2">{summary.TERLAMBAT} siswa tercatat terlambat di gerbang.</p>
            )}
          </div>

          <div className="card mt-3">
            <div className="field">
              <label htmlFor="teaching-journal">Jurnal mengajar</label>
              <textarea
                id="teaching-journal"
                className="textarea"
                value={journal}
                onChange={(event) => setJournal(event.target.value)}
                placeholder="Tulis topik, aktivitas, dan catatan kelas (10–1000 karakter)."
                minLength={10}
                maxLength={1000}
                disabled={isClosed || saving}
                aria-describedby="journal-hint"
              />
              <span id="journal-hint" className="tiny muted">
                {journal.trim().length}/1000 karakter · minimal 10 karakter. Jurnal dikirim langsung ke server.
              </span>
            </div>
          </div>

          {isClosed ? (
            <Link href="/app/teaching" className="btn btn-primary btn-block mt-4 no-underline">
              Kembali ke jadwal mengajar
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-block mt-4"
              onClick={() => {
                if (!online) {
                  setSaveError('Belum tersimpan — koneksi diperlukan untuk menutup sesi.')
                  return
                }
                const trimmed = journal.trim()
                if (trimmed.length < 10) {
                  setSaveError('Jurnal minimal 10 karakter agar dapat diaudit.')
                  return
                }
                setSaveError(null)
                setConfirming(true)
              }}
              disabled={saving || !online}
              aria-busy={saving}
            >
              <Lock className="size-4" aria-hidden="true" />
              {saving ? 'Menutup sesi…' : 'Tutup sesi dan kirim'}
            </button>
          )}
          {!online && !isClosed && (
            <p className="tiny muted text-center mt-2">
              Belum tersimpan — koneksi diperlukan. Tidak ada draft lokal.
            </p>
          )}
        </>
      )}

      {confirming && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[rgba(15,23,42,0.45)] p-4"
          role="presentation"
          onClick={() => setConfirming(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="close-confirm-title"
            className="card w-full max-w-sm"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="close-confirm-title" className="text-base font-bold">
              Tutup sesi sekarang?
            </h2>
            <p className="muted text-sm mt-1">
              Presensi dan jurnal langsung tersimpan di server. Setelah ditutup, presensi tidak dapat
              diubah tanpa koreksi ber-audit.
            </p>
            <div className="row mt-4">
              <button
                type="button"
                className="btn btn-primary grow"
                onClick={() => void submit()}
                autoFocus
              >
                Ya, tutup sesi
              </button>
              <button type="button" className="btn" onClick={() => setConfirming(false)}>
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </TatapLayout>
  )
}
