import { Head } from '@inertiajs/react'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { apiRequest } from '../lib/api'
import { StatusBadge } from '../components/ui/StatusBadge'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PageHead,
  errorText,
} from '../components/datapages/ui'

interface CalendarRow {
  id: number
  date: string
  type: string
  gate_open_time: string | null
  late_after_time: string | null
  dismissal_time: string | null
  note: string | null
}

interface ResolvedRow {
  date: string
  type: string
  gate_open_time: string | null
  late_after_time: string | null
  dismissal_time: string | null
  alpha_eligible: boolean
  late_eligible: boolean
}

interface CalendarPayload {
  data: CalendarRow[]
  resolved: ResolvedRow[]
  meta: { page: number; per_page: number; total: number }
}

const TYPES: { value: string; label: string }[] = [
  { value: 'SCHOOL_DAY', label: 'Hari sekolah' },
  { value: 'HOLIDAY', label: 'Libur' },
  { value: 'EVENT', label: 'Acara sekolah' },
  { value: 'EXAM', label: 'Ujian' },
]

const TYPE_LABEL: Record<string, string> = Object.fromEntries(TYPES.map((t) => [t.value, t.label]))

function monthLabel(month: string): string {
  const [year, m] = month.split('-')
  const date = new Date(Number(year), Number(m) - 1, 1)
  return date.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
}

function currentMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split('-').map(Number)
  const date = new Date(Number(year), Number(m) - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function tagClass(type: string): string {
  switch (type) {
    case 'HOLIDAY':
      return 'holiday'
    case 'EXAM':
      return 'exam'
    case 'EVENT':
      return 'event'
    default:
      return 'school_day'
  }
}

export default function AcademicCalendar({ canManage, isPortal }: { canManage: boolean; isPortal: boolean }) {
  const [month, setMonth] = useState(currentMonth())
  const [payload, setPayload] = useState<CalendarPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [openDate, setOpenDate] = useState<string | null>(null)
  const [type, setType] = useState('SCHOOL_DAY')
  const [gateOpen, setGateOpen] = useState('')
  const [lateAfter, setLateAfter] = useState('')
  const [dismissal, setDismissal] = useState('')
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const endpoint = isPortal ? '/api/v1/portal/calendar' : '/api/v1/calendar'

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiRequest<CalendarPayload>(`${endpoint}?month=${month}`)
      setPayload(res)
    } catch (err) {
      setError(errorText(err, 'Kalender gagal dimuat.'))
    } finally {
      setLoading(false)
    }
  }, [endpoint, month])

  useEffect(() => {
    void load()
  }, [load])

  const overrides = useMemo(() => {
    const map = new Map<string, CalendarRow>()
    for (const row of payload?.data ?? []) map.set(row.date, row)
    return map
  }, [payload])

  const resolvedMap = useMemo(() => {
    const map = new Map<string, ResolvedRow>()
    for (const row of payload?.resolved ?? []) map.set(row.date, row)
    return map
  }, [payload])

  const days = useMemo(() => {
    const [year, m] = month.split('-').map(Number)
    const first = new Date(Number(year), Number(m) - 1, 1)
    const daysInMonth = new Date(Number(year), Number(m), 0).getDate()
    const lead = (first.getDay() + 6) % 7
    const cells: (number | null)[] = Array.from({ length: lead }, () => null)
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d)
    return cells
  }, [month])

  const openDay = (date: string) => {
    const existing = overrides.get(date)
    const resolved = resolvedMap.get(date)
    setOpenDate(date)
    setType(existing?.type ?? resolved?.type ?? 'SCHOOL_DAY')
    setGateOpen(existing?.gate_open_time ?? resolved?.gate_open_time ?? '')
    setLateAfter(existing?.late_after_time ?? resolved?.late_after_time ?? '')
    setDismissal(existing?.dismissal_time ?? resolved?.dismissal_time ?? '')
    setNote(existing?.note ?? '')
    setFormError(null)
    setWarnings([])
  }

  const saveDay = async () => {
    if (!openDate) return
    setSaving(true)
    setFormError(null)
    setWarnings([])
    try {
      const existing = overrides.get(openDate)
      const body = {
        type,
        gate_open_time: type === 'HOLIDAY' ? null : gateOpen || null,
        late_after_time: type === 'HOLIDAY' ? null : lateAfter || null,
        dismissal_time: type === 'HOLIDAY' ? null : dismissal || null,
        note: note.trim() || null,
      }
      const res = existing
        ? await apiRequest<{ warnings?: { message?: string }[] }>(`/api/v1/calendar/${existing.id}`, {
            method: 'PATCH',
            body,
          })
        : await apiRequest<{ warnings?: { message?: string }[] }>('/api/v1/calendar', {
            method: 'POST',
            body: { date: openDate, ...body },
          })
      setWarnings((res.warnings ?? []).map((w) => w.message ?? 'Konflik jadwal terdeteksi.').filter(Boolean))
      setNotice(`Kalender ${openDate} disimpan.`)
      await load()
    } catch (err) {
      setFormError(errorText(err, 'Kalender gagal disimpan. Periksa format waktu.'))
    } finally {
      setSaving(false)
    }
  }

  const deleteDay = async () => {
    const existing = openDate ? overrides.get(openDate) : undefined
    if (!existing) return
    setSaving(true)
    setFormError(null)
    try {
      await apiRequest(`/api/v1/calendar/${existing.id}`, { method: 'DELETE' })
      setNotice('Override dihapus. Tanggal kembali ke jadwal reguler.')
      setOpenDate(null)
      await load()
    } catch (err) {
      setFormError(errorText(err, 'Override gagal dihapus.'))
    } finally {
      setSaving(false)
    }
  }

  const today = new Date()
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

  const readOnlyDay = openDate ? resolvedMap.get(openDate) : undefined

  return (
    <TatapLayout active="calendar">
      <Head title="Kalender Akademik — TATAP" />
      <main id="main-content" className="page">
        <PageHead
          kicker={isPortal ? 'Portal orang tua · Kalender' : 'Kalender akademik'}
          title="Kalender dan jam operasional"
          sub={
            canManage
              ? 'Atur jenis hari dan jendela waktu per tanggal tanpa mengubah jadwal pelajaran mingguan.'
              : 'Jadwal hari sekolah, libur, dan jendela waktu gerbang. Hanya pengelola kalender yang dapat mengubah.'
          }
          actions={
            canManage && !isPortal ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openDay(todayKey)}
              >
                <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" />
                Tambah override
              </button>
            ) : undefined
          }
        />

        {notice && (
          <div className="alert info mb-4" role="status" aria-live="polite">
            <div>{notice}</div>
          </div>
        )}

        <div className="bento">
          <div className="card span-8">
            <div className="card-head flex-wrap gap-3">
              <div>
                <h2 className="capitalize">{monthLabel(month)}</h2>
                <p className="card-sub">Klik tanggal untuk melihat atau mengubah jendela waktu.</p>
              </div>
              <div className="row">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Bulan sebelumnya"
                  onClick={() => setMonth((m) => shiftMonth(m, -1))}
                >
                  <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Bulan berikutnya"
                  onClick={() => setMonth((m) => shiftMonth(m, 1))}
                >
                  <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>

            {loading ? (
              <LoadingState label="Memuat kalender…" />
            ) : error ? (
              <ErrorState message={error} onRetry={() => void load()} />
            ) : (
              <>
                <div className="cal-grid">
                  {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => (
                    <div key={d} className="cal-dow">
                      {d}
                    </div>
                  ))}
                  {days.map((day, index) => {
                    if (day === null) {
                      return <div key={`empty-${index}`} className="cal-day outside" aria-hidden="true" />
                    }
                    const key = `${month}-${String(day).padStart(2, '0')}`
                    const override = overrides.get(key)
                    const resolved = resolvedMap.get(key)
                    const dayType = override?.type ?? resolved?.type ?? 'SCHOOL_DAY'
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`cal-day ${key === todayKey ? 'today' : ''}`}
                        onClick={() => openDay(key)}
                        aria-label={`${day} ${monthLabel(month)} — ${TYPE_LABEL[dayType] ?? dayType}`}
                      >
                        <span className="d">{day}</span>
                        <span className={`tag ${tagClass(dayType)}`}>{TYPE_LABEL[dayType] ?? dayType}</span>
                        {override?.note && <span className="text-[9.5px] text-[var(--muted-strong)]">{override.note}</span>}
                      </button>
                    )
                  })}
                </div>
                <div className="mt-4 flex flex-wrap gap-4 text-xs text-[var(--muted-strong)]">
                  {TYPES.map((t) => (
                    <span key={t.value} className="inline-flex items-center gap-1.5">
                      <i className={`size-2.5 rounded-full ${tagClass(t.value) === 'holiday' ? 'bg-[var(--coral)]' : tagClass(t.value) === 'exam' ? 'bg-[var(--amber)]' : tagClass(t.value) === 'event' ? 'bg-[var(--lime)]' : 'bg-[var(--sage)]'}`} />
                      {t.label}
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>

          <div className="card span-4">
            <div className="card-head">
              <div>
                <h2>Override aktif</h2>
                <p className="card-sub">{overrides.size} tanggal diubah pada bulan ini.</p>
              </div>
              <CalendarDays className="size-5 text-[var(--muted-strong)]" strokeWidth={1.6} aria-hidden="true" />
            </div>
            {loading ? (
              <LoadingState />
            ) : overrides.size === 0 ? (
              <EmptyState title="Belum ada override" description="Semua tanggal memakai jendela waktu sekolah." />
            ) : (
              <ul className="stack">
                {Array.from(overrides.values())
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .map((row) => (
                    <li key={row.id} className="rounded-xl border border-[var(--line)] p-3">
                      <div className="between gap-2">
                        <span className="text-sm font-semibold">{row.date}</span>
                        <StatusBadge tone={row.type === 'HOLIDAY' ? 'danger' : 'neutral'}>
                          {TYPE_LABEL[row.type] ?? row.type}
                        </StatusBadge>
                      </div>
                      <p className="mt-1 text-xs text-[var(--muted-strong)]">
                        {row.type === 'HOLIDAY'
                          ? 'Libur — tidak ada presensi gerbang.'
                          : `Masuk ${row.gate_open_time ?? '—'} · terlambat ${row.late_after_time ?? '—'} · pulang ${row.dismissal_time ?? '—'}`}
                      </p>
                      {row.note && <p className="text-xs text-[var(--muted-strong)]">{row.note}</p>}
                      <button type="button" className="btn btn-sm mt-2" onClick={() => openDay(row.date)}>
                        {canManage ? 'Ubah' : 'Lihat'}
                      </button>
                    </li>
                  ))}
              </ul>
            )}
            {!canManage && (
              <div className="alert info mt-4">
                <div>
                  <strong>Akses baca saja</strong>
                  Perubahan kalender memerlukan izin pengelolaan kalender.
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {canManage ? (
        <Modal
          open={openDate !== null}
          onClose={() => setOpenDate(null)}
          title={openDate ?? 'Ubah kalender'}
          sub="Jenis hari dan jendela waktu untuk tanggal ini."
          footer={
            <>
              <button type="button" className="btn" onClick={() => setOpenDate(null)}>
                Batal
              </button>
              {openDate && overrides.has(openDate) && (
                <button type="button" className="btn btn-danger" disabled={saving} onClick={() => void deleteDay()}>
                  <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                  Hapus override
                </button>
              )}
              <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void saveDay()}>
                {saving ? 'Menyimpan…' : 'Simpan'}
              </button>
            </>
          }
        >
          {formError && (
            <div className="alert error mb-4" role="alert" aria-live="assertive">
              <div>{formError}</div>
            </div>
          )}
          {warnings.length > 0 && (
            <div className="alert warn mb-4" role="status">
              <div>
                <strong>Peringatan jadwal</strong>
                <ul className="mt-1 list-inside list-disc text-xs">
                  {warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="cal-type">Jenis hari</label>
              <select id="cal-type" className="select" value={type} onChange={(e) => setType(e.target.value)}>
                {TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="cal-open">Gerbang dibuka</label>
              <input
                id="cal-open"
                type="time"
                className="input"
                value={gateOpen}
                onChange={(e) => setGateOpen(e.target.value)}
                disabled={type === 'HOLIDAY'}
              />
            </div>
            <div className="field">
              <label htmlFor="cal-late">Batas terlambat</label>
              <input
                id="cal-late"
                type="time"
                className="input"
                value={lateAfter}
                onChange={(e) => setLateAfter(e.target.value)}
                disabled={type === 'HOLIDAY'}
              />
            </div>
            <div className="field">
              <label htmlFor="cal-dismissal">Jam pulang</label>
              <input
                id="cal-dismissal"
                type="time"
                className="input"
                value={dismissal}
                onChange={(e) => setDismissal(e.target.value)}
                disabled={type === 'HOLIDAY'}
              />
            </div>
            <div className="field full">
              <label htmlFor="cal-note">Catatan</label>
              <input
                id="cal-note"
                className="input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Upacara HUT sekolah"
                maxLength={500}
              />
            </div>
          </div>
          <p className="mt-3 text-xs text-[var(--muted-strong)]">
            Kosongkan jam untuk memakai pengaturan sekolah. Jadwal pelajaran mingguan tidak diubah.
          </p>
        </Modal>
      ) : (
        <Modal
          open={openDate !== null}
          onClose={() => setOpenDate(null)}
          title={openDate ?? 'Detail hari'}
          sub="Kalender bersifat baca saja untuk akun Anda."
          footer={
            <button type="button" className="btn" onClick={() => setOpenDate(null)}>
              Tutup
            </button>
          }
        >
          {readOnlyDay ? (
            <dl className="grid grid-cols-1 gap-3 text-sm">
              <div className="rounded-xl border border-[var(--line)] p-3">
                <dt className="text-xs text-[var(--muted-strong)]">Jenis hari</dt>
                <dd className="font-semibold">{TYPE_LABEL[readOnlyDay.type] ?? readOnlyDay.type}</dd>
              </div>
              <div className="rounded-xl border border-[var(--line)] p-3">
                <dt className="text-xs text-[var(--muted-strong)]">Jendela waktu</dt>
                <dd className="font-semibold">
                  {readOnlyDay.type === 'HOLIDAY'
                    ? 'Libur'
                    : `Masuk ${readOnlyDay.gate_open_time ?? '—'} · terlambat ${readOnlyDay.late_after_time ?? '—'} · pulang ${readOnlyDay.dismissal_time ?? '—'}`}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--line)] p-3">
                <dt className="text-xs text-[var(--muted-strong)]">Evaluasi alpha</dt>
                <dd className="font-semibold">{readOnlyDay.alpha_eligible ? 'Berlaku' : 'Tidak berlaku'}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-[var(--muted-strong)]">Detail hari tidak tersedia.</p>
          )}
        </Modal>
      )}
    </TatapLayout>
  )
}
