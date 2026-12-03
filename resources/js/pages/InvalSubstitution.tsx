import { Head } from '@inertiajs/react'
import { ArrowLeftRight, Check, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest, formatDateId } from '../lib/api'
import { StatusBadge } from '../components/ui/StatusBadge'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PageHead,
  errorText,
} from '../components/datapages/ui'

interface Substitution {
  id: string
  schedule_id: number
  date: string
  reason: string | null
  schedule: { jp_start: number; jp_end: number; start_time: string; end_time: string; room: string | null }
  subject: { code: string; name: string }
  classroom: { id: number; name: string }
  original_teacher: { id: string; full_name: string }
  substitute_teacher: { id: string; full_name: string }
  created_by: { full_name: string }
  session: { id: string; opened_at: string; closed_at: string | null } | null
}

interface Teacher {
  id: string
  full_name: string
  identity_number: string
}

interface Schedule {
  id: number
  semester_name: string
  classroom_name: string
  subject_code: string
  subject_name: string
  teacher_name: string
  day_of_week: number
  jp_start: number
  jp_end: number
  start_time: string
  end_time: string
  room: string | null
}

function todayIso(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function dayOfWeek(date: string): number {
  const parsed = new Date(`${date}T00:00:00`)
  const day = parsed.getDay()
  return day === 0 ? 7 : day
}

export default function InvalSubstitution({ canManage }: { canManage: boolean }) {
  const [date, setDate] = useState(todayIso())
  const [absentTeacher, setAbsentTeacher] = useState('')
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [teachersError, setTeachersError] = useState<string | null>(null)
  const [substitutions, setSubstitutions] = useState<Substitution[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [scheduleId, setScheduleId] = useState('')
  const [substituteId, setSubstituteId] = useState('')
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [revoking, setRevoking] = useState<string | null>(null)
  const [scheduleError, setScheduleError] = useState<string | null>(null)

  const loadSubstitutions = useCallback(async () => {
    setLoading(true)
    setError(null)
    const params = new URLSearchParams({ date })
    if (absentTeacher) params.set('teacher_id', absentTeacher)
    try {
      const res = await apiRequest<{ data: Substitution[] }>(`/api/v1/substitutions?${params.toString()}`)
      setSubstitutions(res.data)
    } catch (err) {
      setError(errorText(err, 'Daftar inval gagal dimuat.'))
    } finally {
      setLoading(false)
    }
  }, [date, absentTeacher])

  useEffect(() => {
    void loadSubstitutions()
  }, [loadSubstitutions])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setTeachersError(null)
      try {
        const res = await apiRequest<{ data: Teacher[] }>('/api/v1/master/teachers?per_page=100')
        if (!cancelled) setTeachers(res.data)
      } catch (err) {
        if (!cancelled) {
          setTeachers([])
          setTeachersError(errorText(err, 'Daftar guru tidak dapat dimuat.'))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!absentTeacher || !date) {
      setSchedules([])
      setScheduleId('')
      return
    }
    let cancelled = false
    void (async () => {
      setScheduleError(null)
      try {
        const params = new URLSearchParams({
          teacher_id: absentTeacher,
          day_of_week: String(dayOfWeek(date)),
          per_page: '50',
        })
        const res = await apiRequest<{ data: Schedule[] }>(`/api/v1/master/schedules?${params.toString()}`)
        if (!cancelled) {
          setSchedules(res.data)
          setScheduleId('')
        }
      } catch (err) {
        if (!cancelled) {
          setSchedules([])
          setScheduleId('')
          setScheduleError(errorText(err, 'Jadwal guru tidak dapat dimuat.'))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [absentTeacher, date])

  const sameTeacher = substituteId !== '' && substituteId === absentTeacher

  const assign = async () => {
    setFormError(null)
    setNotice(null)
    if (!scheduleId || !date || !substituteId) {
      setFormError('Pilih jadwal, tanggal, dan guru pengganti.')
      return
    }
    setSaving(true)
    try {
      await apiRequest('/api/v1/substitutions', {
        method: 'POST',
        body: {
          schedule_id: Number(scheduleId),
          date,
          substitute_teacher_id: substituteId,
          reason: reason.trim() || undefined,
        },
      })
      setNotice('Guru pengganti ditugaskan. Akses sesi mengajar terkait dibuka untuk pengganti.')
      setReason('')
      setSubstituteId('')
      await loadSubstitutions()
    } catch (err) {
      setFormError(errorText(err, 'Penugasan inval gagal disimpan.'))
    } finally {
      setSaving(false)
    }
  }

  const revoke = async (substitution: Substitution) => {
    setRevoking(substitution.id)
    setNotice(null)
    try {
      await apiRequest(`/api/v1/substitutions/${substitution.id}`, { method: 'DELETE' })
      setNotice('Penugasan inval dicabut.')
      await loadSubstitutions()
    } catch (err) {
      setNotice(errorText(err, 'Inval gagal dicabut.'))
    } finally {
      setRevoking(null)
    }
  }

  return (
    <TatapLayout active="inval">
      <Head title="Penugasan Inval — TATAP" />
      <main id="main-content" className="page">
        <PageHead
          kicker="Operasional · Guru pengganti"
          title="Penugasan inval"
          sub="Sesi JP tetap berjalan saat guru mapel berhalangan. Akses pengganti dibatasi ke jadwal dan tanggal yang ditugaskan."
          actions={
            <button type="button" className="btn" onClick={() => void loadSubstitutions()} disabled={loading}>
              <RefreshCw className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Muat ulang
            </button>
          }
        />

        {notice && (
          <div className="alert info mb-4" role="status" aria-live="polite">
            <div>{notice}</div>
          </div>
        )}

        <div className="bento">
          <div className="card span-5">
            <div className="card-head">
              <div>
                <h2>Tugaskan pengganti</h2>
                <p className="card-sub">Pilih guru berhalangan lalu jadwal JP pada tanggal tersebut.</p>
              </div>
              <ArrowLeftRight className="size-5 text-[var(--muted-strong)]" strokeWidth={1.6} aria-hidden="true" />
            </div>

            {!canManage && (
              <div className="alert warn mb-4">
                <div>
                  <strong>Akses baca saja</strong>
                  Penugasan dan pencabutan inval memerlukan izin pengelolaan inval.
                </div>
              </div>
            )}

            {teachersError && (
              <div className="alert warn mb-4" role="status">
                <div>{teachersError}</div>
              </div>
            )}

            <div className="form-grid">
              <div className="field full">
                <label htmlFor="inval-date">Tanggal</label>
                <input
                  id="inval-date"
                  type="date"
                  className="input"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div className="field full">
                <label htmlFor="inval-absent">Guru berhalangan</label>
                <select
                  id="inval-absent"
                  className="select"
                  value={absentTeacher}
                  onChange={(e) => setAbsentTeacher(e.target.value)}
                >
                  <option value="">Semua guru (filter)</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} · {t.identity_number}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field full">
                <label htmlFor="inval-schedule">Jadwal / JP</label>
                <select
                  id="inval-schedule"
                  className="select"
                  value={scheduleId}
                  onChange={(e) => setScheduleId(e.target.value)}
                  disabled={!absentTeacher || schedules.length === 0}
                >
                  <option value="">
                    {!absentTeacher
                      ? 'Pilih guru berhalangan dahulu'
                      : schedules.length === 0
                        ? 'Tidak ada jadwal pada hari ini'
                        : 'Pilih jadwal'}
                  </option>
                  {schedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.classroom_name} · {s.subject_name} · JP {s.jp_start}–{s.jp_end} ({s.start_time}–{s.end_time})
                    </option>
                  ))}
                </select>
                {scheduleError && <p className="text-xs text-[var(--on-amber)]">{scheduleError}</p>}
              </div>
              <div className="field full">
                <label htmlFor="inval-substitute">Guru pengganti</label>
                <select
                  id="inval-substitute"
                  className="select"
                  value={substituteId}
                  onChange={(e) => setSubstituteId(e.target.value)}
                >
                  <option value="">Pilih guru pengganti</option>
                  {teachers
                    .filter((t) => t.id !== absentTeacher)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="field full">
                <label htmlFor="inval-reason">Alasan (opsional)</label>
                <input
                  id="inval-reason"
                  className="input"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Contoh: dinas luar, sakit"
                  maxLength={500}
                />
              </div>
            </div>

            {sameTeacher && (
              <div className="alert warn mt-4" role="status">
                <div>
                  <strong>Guru tidak boleh menggantikan dirinya</strong>
                  Pilih guru pengganti lain yang tidak mengajar pada JP tersebut.
                </div>
              </div>
            )}
            {formError && (
              <div className="alert error mt-4" role="alert" aria-live="assertive">
                <div>{formError}</div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!canManage || saving || sameTeacher}
                onClick={() => void assign()}
              >
                <Check className="size-4" strokeWidth={1.75} aria-hidden="true" />
                {saving ? 'Menyimpan…' : 'Tugaskan'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setAbsentTeacher('')
                  setScheduleId('')
                  setSubstituteId('')
                  setReason('')
                  setFormError(null)
                }}
              >
                Reset
              </button>
            </div>
          </div>

          <div className="card span-7">
            <div className="card-head">
              <div>
                <h2>Inval pada {formatDateId(date)}</h2>
                <p className="card-sub">{substitutions.length} penugasan dari server.</p>
              </div>
            </div>
            {loading ? (
              <LoadingState />
            ) : error ? (
              <ErrorState message={error} onRetry={() => void loadSubstitutions()} />
            ) : substitutions.length === 0 ? (
              <EmptyState title="Belum ada inval" description="Semua sesi pada tanggal ini dipegang guru aslinya." />
            ) : (
              <div className="table-wrap">
                <div className="table-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">JP</th>
                        <th scope="col">Kelas / mapel</th>
                        <th scope="col">Guru asli</th>
                        <th scope="col">Pengganti</th>
                        <th scope="col">Sesi</th>
                        <th scope="col" style={{ textAlign: 'right' }}>
                          Aksi
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {substitutions.map((s) => (
                        <tr key={s.id}>
                          <td>
                            <div className="cell-name">
                              JP {s.schedule.jp_start}–{s.schedule.jp_end}
                            </div>
                            <div className="cell-sub mono">
                              {s.schedule.start_time}–{s.schedule.end_time}
                            </div>
                          </td>
                          <td>
                            <div className="cell-name">{s.classroom.name}</div>
                            <div className="cell-sub">
                              {s.subject.code} · {s.subject.name}
                            </div>
                          </td>
                          <td>{s.original_teacher.full_name}</td>
                          <td>
                            <div className="cell-name">{s.substitute_teacher.full_name}</div>
                            {s.reason && <div className="cell-sub">{s.reason}</div>}
                          </td>
                          <td>
                            {s.session ? (
                              <StatusBadge tone={s.session.closed_at ? 'neutral' : 'present'}>
                                {s.session.closed_at ? 'Ditutup' : 'Dibuka'}
                              </StatusBadge>
                            ) : (
                              <StatusBadge tone="neutral">Belum dibuka</StatusBadge>
                            )}
                          </td>
                          <td className="actions-cell">
                            {canManage && (
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                disabled={revoking === s.id || s.session?.closed_at != null}
                                onClick={() => void revoke(s)}
                              >
                                <Trash2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                                {revoking === s.id ? 'Mencabut…' : 'Cabut'}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <p className="mt-3 text-xs text-[var(--muted-strong)]">
              Inval yang sesinya sudah ditutup tidak dapat dicabut. Konflik jadwal guru pengganti ditolak server dengan
              pesan khusus.
            </p>
          </div>
        </div>
      </main>
    </TatapLayout>
  )
}
