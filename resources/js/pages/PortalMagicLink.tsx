import { Head, router, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Paperclip,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { ApiClientError, apiRequest, formatDateId, formatInitials, formatTimeWib } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

type PortalScreen = 'exchange' | 'proof' | 'leave' | 'consent' | 'expired'

const GATE_STATUS_LABELS: Record<string, string> = {
  ON_TIME: 'Tepat waktu',
  LATE: 'Terlambat',
  EARLY_LEAVE: 'Pulang lebih awal',
  NORMAL_LEAVE: 'Pulang normal',
  PROVISIONAL: 'Menunggu verifikasi',
  REJECTED: 'Ditolak',
}
type LeaveType = 'SAKIT' | 'IZIN' | 'DISPENSASI'

interface PortalChild {
  id: string
  full_name: string
  classroom: string | null
}

interface PortalGateToday {
  direction: 'IN' | 'OUT'
  status: string
  occurred_at: string
}

interface LeaveRow {
  id: string
  leave_type: LeaveType
  start_date: string
  end_date: string
  reason: string
  attachment_path: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
  decision_note: string | null
  submitted_by_name: string
}

interface CalendarRow {
  id: number
  date: string
  type: 'SCHOOL_DAY' | 'HOLIDAY' | 'EVENT' | 'EXAM'
  gate_open_time: string | null
  late_after_time: string | null
  dismissal_time: string | null
  note: string | null
}

type ConsentType = 'BIOMETRIC' | 'WA_NOTIFICATION' | 'PHOTO_CAPTURE'

interface ConsentRow {
  id: string
  type: ConsentType
  is_active: boolean
  granted_at: string
  revoked_at: string | null
  granted_by_name: string
}

interface DsrRow {
  id: string
  request_type: 'EXPORT' | 'DELETE'
  status: 'RECEIVED' | 'IN_REVIEW' | 'COMPLETED' | 'REJECTED'
  note: string | null
  created_at: string
}

const TYPE_LABELS: Record<LeaveType, string> = {
  SAKIT: 'Sakit',
  IZIN: 'Izin',
  DISPENSASI: 'Dispensasi',
}

const CONSENT_LABELS: Record<ConsentType, string> = {
  BIOMETRIC: 'Biometrik wajah',
  WA_NOTIFICATION: 'Notifikasi WhatsApp',
  PHOTO_CAPTURE: 'Foto & dokumentasi',
}

const todayIso = () => new Date().toLocaleDateString('en-CA')

const isoDaysAgo = (days: number): string => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date.toLocaleDateString('en-CA')
}

const isActiveStatus = (status: LeaveRow['status']): boolean =>
  status === 'PENDING' || status === 'APPROVED'

function PortalShell({
  title,
  showNav = false,
  children,
}: {
  title: string
  showNav?: boolean
  children: ReactNode
}) {
  const { school } = usePage<SharedPageProps>().props
  const [leaving, setLeaving] = useState(false)

  const logout = async () => {
    setLeaving(true)
    try {
      await apiRequest('/api/v1/portal/logout', { method: 'POST' })
    } finally {
      router.visit('/')
    }
  }

  return (
    <>
      <Head title={title} />
      <main className="mobile-shell">
        <header className="flex flex-wrap items-center gap-3 pb-4">
          <span className="inline-grid size-10 place-items-center rounded-xl bg-[var(--ink)] text-sm font-extrabold text-[var(--lime-strong)]">
            TT
          </span>
          <div className="min-w-0 grow">
            <div className="text-sm font-bold leading-tight">{school?.school_name ?? 'Portal Orang Tua'}</div>
            <div className="tiny muted">Portal Orang Tua</div>
          </div>
          {showNav && (
            <nav className="order-3 flex w-full shrink-0 gap-1" aria-label="Navigasi portal">
              <a href="/portal" className="btn btn-sm no-underline">
                Bukti
              </a>
              <a href="/portal/izin" className="btn btn-sm no-underline">
                Izin
              </a>
              <a href="/portal/consent" className="btn btn-sm no-underline">
                Consent
              </a>
              <button
                type="button"
                className="icon-btn"
                onClick={() => void logout()}
                disabled={leaving}
                aria-label="Keluar dari portal"
              >
                <LogOut className="size-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </header>
        {children}
      </main>
    </>
  )
}

function ExchangeScreen({ token }: { token: string }) {
  const [invalid, setInvalid] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true

    // Token must never remain in the address bar or app state after exchange.
    if (window.location.search !== '') {
      window.history.replaceState({}, '', window.location.pathname)
    }

    const run = async () => {
      if (token === '') {
        setInvalid(true)
        return
      }
      try {
        await apiRequest('/api/v1/portal/session', {
          method: 'POST',
          body: { token },
        })
        router.visit('/portal', { replace: true })
      } catch {
        setInvalid(true)
      }
    }
    void run()
  }, [token])

  if (invalid) {
    return (
      <PortalShell title="Tautan tidak valid">
        <ExpiredBody />
      </PortalShell>
    )
  }

  return (
    <PortalShell title="Membuka portal">
      <div className="card text-center" role="status" aria-live="polite">
        <Loader2 className="mx-auto mb-3 size-8 animate-spin" aria-hidden="true" />
        <h1 className="text-base font-bold">Membuka portal aman</h1>
        <p className="muted text-sm mt-1">Tautan sedang diverifikasi. Jangan tutup halaman ini.</p>
      </div>
    </PortalShell>
  )
}

function ExpiredBody() {
  const { school } = usePage<SharedPageProps>().props
  const [leaving, setLeaving] = useState(false)

  const logout = async () => {
    setLeaving(true)
    try {
      await apiRequest('/api/v1/portal/logout', { method: 'POST' })
    } finally {
      router.visit('/')
    }
  }

  return (
    <>
      <div className="card text-center">
        <Lock className="mx-auto mb-3 size-10 text-[var(--muted-strong)]" aria-hidden="true" />
        <h1 className="text-lg font-bold">Tautan tidak valid atau sudah kedaluwarsa</h1>
        <p className="muted text-sm mt-2">
          Tautan portal hanya berlaku sekali dan dalam waktu terbatas. Tidak ada data siswa yang
          ditampilkan pada halaman ini.
        </p>
        <p className="muted text-sm mt-2">
          Minta tautan baru ke tata usaha {school?.school_name ?? 'sekolah'}.
        </p>
        <div className="alert info mt-3 text-left">
          <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
          <div>
            <strong>Privasi terjaga</strong>
            <span>Demi keamanan, sekolah tidak menampilkan nama, kelas, atau foto anak di sini.</span>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-block mt-3"
          onClick={() => void logout()}
          disabled={leaving}
        >
          <LogOut className="size-4" aria-hidden="true" />
          {leaving ? 'Keluar…' : 'Keluar dari portal'}
        </button>
      </div>
    </>
  )
}

function ProofScreen() {
  const { school } = usePage<SharedPageProps>().props
  const [child, setChild] = useState<PortalChild | null>(null)
  const [gateToday, setGateToday] = useState<PortalGateToday | null>(null)
  const [leaves, setLeaves] = useState<LeaveRow[]>([])
  const [calendar, setCalendar] = useState<CalendarRow[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const [childRes, leaveRes, calendarRes] = await Promise.all([
        apiRequest<{ data: { child: PortalChild; gate_today: PortalGateToday | null } }>('/api/v1/portal/child'),
        apiRequest<{ data: LeaveRow[] }>('/api/v1/portal/leave-requests'),
        apiRequest<{ data: CalendarRow[] }>(
          `/api/v1/portal/calendar?from=${isoDaysAgo(7)}&to=${todayIso()}&per_page=50`
        ),
      ])
      setChild(childRes.data.child)
      setGateToday(childRes.data.gate_today)
      setLeaves(leaveRes.data)
      setCalendar(calendarRes.data)
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.visit('/portal/keluar', { replace: true })
        return
      }
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Gagal memuat data anak — periksa koneksi lalu coba lagi.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const today = calendar.find((row) => row.date === todayIso()) ?? null
  const recentLeaves = leaves.filter((leave) => leave.end_date >= isoDaysAgo(7)).slice(0, 5)

  return (
    <PortalShell title="Portal Orang Tua" showNav>
      <div className="alert info mb-3">
        <KeyRound className="size-4 shrink-0" aria-hidden="true" />
        <div>Tautan aman sekali pakai. Jangan bagikan tautan atau tangkapan layar halaman ini.</div>
      </div>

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

      {loading && child === null ? (
        <div className="card" role="status">
          <p className="muted">Memuat data anak…</p>
        </div>
      ) : child !== null ? (
        <>
          <div className="card tight">
            <div className="row gap-3">
              <span className="avatar lg lime" aria-hidden="true">
                {formatInitials(child.full_name)}
              </span>
              <div className="grow">
                <div className="tiny muted">Ananda</div>
                <div className="text-base font-bold">{child.full_name}</div>
                <div className="tiny muted">{child.classroom ?? 'Kelas belum ditetapkan'}</div>
              </div>
              <span className="pill hadir">Aktif</span>
            </div>
          </div>

          <div className="card mt-3">
            <div className="card-head">
              <h2 className="card-title">
                <CalendarDays className="size-4" aria-hidden="true" /> Gerbang hari ini
              </h2>
            </div>
            {today !== null ? (
              <div className="between">
                <div>
                  <div className="text-sm font-semibold">
                    {today.type === 'HOLIDAY'
                      ? 'Hari libur'
                      : today.type === 'EVENT'
                        ? 'Kegiatan sekolah'
                        : today.type === 'EXAM'
                          ? 'Hari ujian'
                          : 'Hari sekolah'}
                  </div>
                  {today.note !== null && <div className="tiny muted">{today.note}</div>}
                </div>
                <span className={`pill ${today.type === 'HOLIDAY' ? 'alpha' : 'hadir'}`}>
                  {today.type}
                </span>
              </div>
            ) : (
              <p className="muted text-sm">Hari sekolah reguler.</p>
            )}
            <div className="grid grid-cols-3 gap-2 mt-3 text-center">
              <div>
                <div className="text-sm font-bold">{school?.gate_open_time ?? '—'}</div>
                <div className="tiny muted">Gerbang buka</div>
              </div>
              <div>
                <div className="text-sm font-bold">{school?.late_after_time ?? '—'}</div>
                <div className="tiny muted">Batas terlambat</div>
              </div>
              <div>
                <div className="text-sm font-bold">{school?.dismissal_time ?? '—'}</div>
                <div className="tiny muted">Pulang</div>
              </div>
            </div>
            <div className={gateToday === null ? 'alert info mt-3' : 'alert success mt-3'}>
              <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
              <div>
                <strong>Bukti gerbang hari ini</strong>
                <span>
                  {gateToday === null
                    ? 'Belum ada catatan gerbang untuk hari ini. Hubungi tata usaha sekolah bila memerlukan bukti tertulis.'
                    : `${gateToday.direction === 'IN' ? 'Masuk' : 'Pulang'} tercatat ${formatTimeWib(gateToday.occurred_at)} WIB · ${GATE_STATUS_LABELS[gateToday.status] ?? gateToday.status}`}
                </span>
              </div>
            </div>
          </div>

          <div className="card mt-3">
            <div className="card-head">
              <h2 className="card-title">
                <ClipboardList className="size-4" aria-hidden="true" /> 7 hari terakhir
              </h2>
            </div>
            {calendar.length === 0 ? (
              <p className="muted text-sm">Tidak ada agenda khusus dalam 7 hari terakhir.</p>
            ) : (
              <ul className="stack">
                {calendar.map((row) => (
                  <li key={row.id} className="between border-b border-[var(--line)] pb-2 last:border-0">
                    <div>
                      <div className="text-sm font-semibold">{formatDateId(row.date)}</div>
                      <div className="tiny muted">{row.note ?? row.type}</div>
                    </div>
                    <span className={`pill ${row.type === 'HOLIDAY' ? 'alpha' : 'info'}`}>
                      {row.type}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="card mt-3">
            <div className="card-head">
              <h2 className="card-title">
                <FileText className="size-4" aria-hidden="true" /> Izin terbaru
              </h2>
            </div>
            {recentLeaves.length === 0 ? (
              <p className="muted text-sm">Belum ada pengajuan izin dalam 7 hari terakhir.</p>
            ) : (
              <ul className="stack">
                {recentLeaves.map((leave) => (
                  <li key={leave.id} className="between border-b border-[var(--line)] pb-2 last:border-0">
                    <div>
                      <div className="text-sm font-semibold">{TYPE_LABELS[leave.leave_type]}</div>
                      <div className="tiny muted">
                        {formatDateId(leave.start_date)} · {leave.reason}
                      </div>
                      {leave.attachment_path !== null && (
                        <a
                          className="tiny font-semibold underline"
                          href={`/api/v1/portal/leave-requests/${encodeURIComponent(leave.id)}/attachment`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Lihat lampiran
                        </a>
                      )}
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
            )}
            <a href="/portal/izin" className="btn btn-block mt-3 no-underline">
              Ajukan izin
            </a>
          </div>
        </>
      ) : null}
    </PortalShell>
  )
}

function LeaveScreen() {
  const [child, setChild] = useState<PortalChild | null>(null)
  const [gateToday, setGateToday] = useState<PortalGateToday | null>(null)
  const [leaveType, setLeaveType] = useState<LeaveType>('SAKIT')
  const [startDate, setStartDate] = useState(todayIso())
  const [endDate, setEndDate] = useState(todayIso())
  const [reason, setReason] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [existing, setExisting] = useState<LeaveRow[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<LeaveRow | null>(null)
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  )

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
    const load = async () => {
      try {
        const [childRes, leaveRes] = await Promise.all([
          apiRequest<{ data: { child: PortalChild; gate_today: PortalGateToday | null } }>('/api/v1/portal/child'),
          apiRequest<{ data: LeaveRow[] }>('/api/v1/portal/leave-requests'),
        ])
        setChild(childRes.data.child)
      setGateToday(childRes.data.gate_today)
        setExisting(leaveRes.data)
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          router.visit('/portal/keluar', { replace: true })
          return
        }
        setErrorMessage(
          err instanceof ApiClientError ? err.message : 'Gagal memuat data anak.'
        )
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [])

  const pickFile = (selected: File | null) => {
    setErrorMessage(null)
    if (selected === null) {
      setFile(null)
      return
    }
    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(selected.type)) {
      setErrorMessage('Lampiran harus JPG, PNG, atau PDF.')
      return
    }
    if (selected.size > 5 * 1024 * 1024) {
      setErrorMessage('Ukuran lampiran maksimal 5 MB.')
      return
    }
    setFile(selected)
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)
    if (!online) {
      setErrorMessage('Belum tersimpan — koneksi diperlukan untuk mengirim pengajuan.')
      return
    }
    if (!startDate || !endDate) {
      setErrorMessage('Tanggal mulai dan selesai wajib diisi.')
      return
    }
    if (endDate < startDate) {
      setErrorMessage('Tanggal selesai tidak boleh sebelum tanggal mulai.')
      return
    }
    if (reason.trim().length < 5) {
      setErrorMessage('Keterangan minimal 5 karakter.')
      return
    }
    const overlap = existing.some(
      (row) =>
        isActiveStatus(row.status) && row.start_date <= endDate && row.end_date >= startDate
    )
    if (overlap) {
      setErrorMessage('Sudah ada pengajuan aktif pada rentang tanggal tersebut.')
      return
    }
    setSubmitting(true)
    try {
      const form = new FormData()
      form.append('leave_type', leaveType)
      form.append('start_date', startDate)
      form.append('end_date', endDate)
      form.append('reason', reason.trim())
      if (file !== null) form.append('attachment', file)
      const res = await apiRequest<{ data: LeaveRow }>('/api/v1/portal/leave-requests', {
        method: 'POST',
        formData: form,
      })
      setSubmitted(res.data)
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Pengajuan gagal dikirim — periksa koneksi lalu coba lagi.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PortalShell title="Ajukan Izin" showNav>
      <a href="/portal" className="back-link">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Portal
      </a>

      <div className="page-head">
        <div>
          <div className="kicker">Pengajuan Izin · Portal</div>
          <h1>{submitted !== null ? 'Pengajuan terkirim' : 'Ajukan izin'}</h1>
          <p>
            {loading
              ? 'Memuat data anak…'
              : child !== null
                ? `Untuk ${child.full_name} · ${child.classroom ?? 'kelas belum ditetapkan'}`
                : 'Data anak tidak tersedia.'}
          </p>
        </div>
      </div>

      {errorMessage !== null && (
        <div className="alert error mb-3" role="alert">
          <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
          <div>{errorMessage}</div>
        </div>
      )}

      {submitted !== null ? (
        <>
          <div className="card text-center">
            <CheckCircle2 className="mx-auto mb-3 size-12 text-[var(--on-sage)]" aria-hidden="true" />
            <h2 className="text-base font-bold">Menunggu wali kelas</h2>
            <p className="muted text-sm mt-1">
              {TYPE_LABELS[submitted.leave_type]} pada {formatDateId(submitted.start_date)}
              {submitted.end_date !== submitted.start_date
                ? ` – ${formatDateId(submitted.end_date)}`
                : ''}{' '}
              untuk {child?.full_name ?? 'ananda'} sudah diajukan.
            </p>
            <div className="mt-3">
              <span className="pill pending">Menunggu</span>
            </div>
          </div>
          <a href="/portal" className="btn btn-primary btn-block mt-3 no-underline">
            Kembali ke portal
          </a>
        </>
      ) : (
        <form onSubmit={(event) => void submit(event)} noValidate>
          <div className="tabs mb-3" role="tablist" aria-label="Jenis izin">
            {(Object.keys(TYPE_LABELS) as LeaveType[]).map((type) => (
              <button
                key={type}
                type="button"
                role="tab"
                className={`tab ${leaveType === type ? 'active' : ''}`}
                aria-selected={leaveType === type}
                onClick={() => setLeaveType(type)}
              >
                {TYPE_LABELS[type]}
              </button>
            ))}
          </div>

          <div className="card">
            <div className="stack">
              <div className="field">
                <label htmlFor="portal-start">Tanggal mulai</label>
                <input
                  id="portal-start"
                  className="input"
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(event) => setStartDate(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="portal-end">Tanggal selesai</label>
                <input
                  id="portal-end"
                  className="input"
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(event) => setEndDate(event.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="portal-reason">Keterangan</label>
                <textarea
                  id="portal-reason"
                  className="textarea"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Contoh: demam, surat dokter terlampir."
                  maxLength={1000}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="portal-file">Lampiran (opsional)</label>
                <label className="input flex items-center gap-2 cursor-pointer" htmlFor="portal-file">
                  <Paperclip className="size-4" aria-hidden="true" />
                  <span className="grow truncate text-sm">
                    {file !== null ? file.name : 'Pilih JPG, PNG, atau PDF'}
                  </span>
                  <span className="tiny muted">Maks 5 MB</span>
                </label>
                <input
                  id="portal-file"
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png,application/pdf"
                  onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
                />
                {file !== null && (
                  <button
                    type="button"
                    className="btn btn-sm self-start"
                    onClick={() => pickFile(null)}
                  >
                    Hapus lampiran
                  </button>
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-block mt-3"
            disabled={submitting || child === null || !online}
            aria-busy={submitting}
          >
            <Check className="size-4" aria-hidden="true" />
            {submitting ? 'Mengirim…' : 'Kirim pengajuan'}
          </button>
          {!online && (
            <p className="tiny muted text-center mt-2">
              Belum tersimpan — koneksi diperlukan. Tidak ada draft lokal.
            </p>
          )}
        </form>
      )}
    </PortalShell>
  )
}

function ConsentScreen() {
  const [consents, setConsents] = useState<ConsentRow[]>([])
  const [dsr, setDsr] = useState<DsrRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busyType, setBusyType] = useState<ConsentType | null>(null)
  const [busyRequest, setBusyRequest] = useState<'EXPORT' | 'DELETE' | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  )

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

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [consentRes, dsrRes] = await Promise.all([
        apiRequest<{ data: ConsentRow[] }>('/api/v1/portal/consents'),
        apiRequest<{ data: DsrRow[] }>('/api/v1/portal/dsr'),
      ])
      setConsents(consentRes.data)
      setDsr(dsrRes.data)
      setErrorMessage(null)
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.visit('/portal/keluar', { replace: true })
        return
      }
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Gagal memuat data consent — periksa koneksi lalu coba lagi.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const mutate = async (type: ConsentType, action: 'grant' | 'revoke') => {
    setBusyType(type)
    setErrorMessage(null)
    setNotice(null)
    try {
      await apiRequest('/api/v1/portal/consents', {
        method: 'POST',
        body: { type, action },
      })
      setNotice(
        action === 'grant'
          ? `Consent ${CONSENT_LABELS[type]} dicatat.`
          : `Consent ${CONSENT_LABELS[type]} dicabut.`
      )
      await load()
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Perubahan consent gagal disimpan.'
      )
    } finally {
      setBusyType(null)
    }
  }

  const requestDsr = async (requestType: 'EXPORT' | 'DELETE') => {
    setBusyRequest(requestType)
    setErrorMessage(null)
    setNotice(null)
    try {
      const res = await apiRequest<{
        data: { request?: DsrRow; legal_hold?: boolean; biometric_revoked?: boolean }
      }>('/api/v1/portal/dsr', {
        method: 'POST',
        body: { request_type: requestType, note: null },
      })
      setNotice(
        requestType === 'EXPORT'
          ? 'Permintaan salinan data dicatat.'
          : res.data.legal_hold === true
            ? `Permintaan penghapusan dicatat untuk tinjauan retensi${
                res.data.biometric_revoked === true ? '; consent biometrik dicabut' : ''
              }. Data presensi dan audit tidak dihapus.`
            : 'Permintaan penghapusan data dicatat untuk ditinjau.'
      )
      await load()
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Permintaan data gagal dikirim.'
      )
    } finally {
      setBusyRequest(null)
    }
  }

  return (
    <PortalShell title="Consent & Data" showNav>
      <a href="/portal" className="back-link">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Portal
      </a>

      <div className="page-head">
        <div>
          <div className="kicker">Privasi · F-09</div>
          <h1>Consent &amp; data anak</h1>
          <p>Kelola izin pemrosesan data dan permintaan subjek data untuk anak pada sesi ini.</p>
        </div>
      </div>

      {errorMessage !== null && (
        <div className="alert error mb-3" role="alert">
          <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
          <div>{errorMessage}</div>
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

      {!online && (
        <div className="alert warn mb-3" role="status">
          <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
          <div>
            <strong>Mode offline</strong>
            <span>Perubahan consent dan permintaan data memerlukan koneksi ke server.</span>
          </div>
        </div>
      )}

      {loading && consents.length === 0 ? (
        <div className="card" role="status">
          <p className="muted">Memuat data consent…</p>
        </div>
      ) : (
        <>
          <div className="card">
            <div className="card-head">
              <h2 className="card-title">
                <ShieldCheck className="size-4" aria-hidden="true" /> Izin aktif
              </h2>
            </div>
            <div className="stack">
              {(Object.keys(CONSENT_LABELS) as ConsentType[]).map((type) => {
                const active = consents.find((row) => row.type === type && row.is_active) ?? null
                return (
                  <div key={type} className="border-b border-[var(--line)] pb-3 last:border-0">
                    <div className="between">
                      <div>
                        <div className="text-sm font-semibold">{CONSENT_LABELS[type]}</div>
                        <div className="tiny muted">
                          {active !== null
                            ? `Diberikan ${formatDateId(active.granted_at)} oleh ${active.granted_by_name}`
                            : 'Belum ada consent aktif'}
                        </div>
                      </div>
                      <span className={`pill ${active !== null ? 'hadir' : 'neutral'}`}>
                        {active !== null ? 'Aktif' : 'Tidak aktif'}
                      </span>
                    </div>
                    <div className="row mt-2">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => void mutate(type, 'grant')}
                        disabled={busyType !== null || active !== null || !online}
                        aria-busy={busyType === type}
                      >
                        Beri izin
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => void mutate(type, 'revoke')}
                        disabled={busyType !== null || active === null || !online}
                        aria-busy={busyType === type}
                      >
                        Cabut
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="card mt-3">
            <div className="alert info">
              <Lock className="size-4 shrink-0" aria-hidden="true" />
              <div>
                <strong>Retensi data</strong>
                <span>
                  Data biometrik dipakai untuk verifikasi kehadiran dan disimpan selama anak aktif
                  di sekolah. Penghapusan mengikuti tinjauan retensi data presensi dan log audit
                  sekolah.
                </span>
              </div>
            </div>
          </div>

          <div className="card mt-3">
            <div className="card-head">
              <h2 className="card-title">
                <Download className="size-4" aria-hidden="true" /> Permintaan data
              </h2>
            </div>
            <div className="row">
              <button
                type="button"
                className="btn btn-sm grow"
                onClick={() => void requestDsr('EXPORT')}
                disabled={busyRequest !== null || !online}
                aria-busy={busyRequest === 'EXPORT'}
              >
                <Download className="size-4" aria-hidden="true" />
                Minta salinan data
              </button>
              <button
                type="button"
                className="btn btn-sm grow"
                onClick={() => void requestDsr('DELETE')}
                disabled={busyRequest !== null || !online}
                aria-busy={busyRequest === 'DELETE'}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Minta hapus data
              </button>
            </div>

            {dsr.length > 0 && (
              <ul className="stack mt-3">
                {dsr.slice(0, 5).map((row) => (
                  <li key={row.id} className="between border-b border-[var(--line)] pb-2 last:border-0">
                    <div>
                      <div className="text-sm font-semibold">
                        {row.request_type === 'EXPORT' ? 'Salinan data' : 'Penghapusan data'}
                      </div>
                      <div className="tiny muted">{formatDateId(row.created_at)}</div>
                    </div>
                    <span
                      className={`pill ${
                        row.status === 'COMPLETED'
                          ? 'approved'
                          : row.status === 'REJECTED'
                            ? 'rejected'
                            : 'pending'
                      }`}
                    >
                      {row.status === 'COMPLETED'
                        ? 'Selesai'
                        : row.status === 'REJECTED'
                          ? 'Ditolak'
                          : row.status === 'IN_REVIEW'
                            ? 'Ditinjau'
                            : 'Diterima'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </PortalShell>
  )
}

export default function PortalMagicLink({
  screen,
  token = '',
}: {
  screen: PortalScreen
  token?: string
}) {
  switch (screen) {
    case 'exchange':
      return <ExchangeScreen token={token} />
    case 'proof':
      return <ProofScreen />
    case 'leave':
      return <LeaveScreen />
    case 'consent':
      return <ConsentScreen />
    case 'expired':
      return (
        <PortalShell title="Tautan tidak valid">
          <ExpiredBody />
        </PortalShell>
      )
    default:
      return (
        <PortalShell title="Tautan tidak valid">
          <ExpiredBody />
        </PortalShell>
      )
  }
}
