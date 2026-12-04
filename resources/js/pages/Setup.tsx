import { Head, Link, router, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileSpreadsheet,
  KeyRound,
  MapPin,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ApiClientError, apiRequest, formatDateId } from '../lib/api'
import { TatapBrandMark } from '../components/TatapBrandMark'
import type { SharedPageProps } from '../types/tatap'

interface SchoolSettingsData {
  id: number
  npsn: string | null
  school_name: string | null
  address: string | null
  principal_name: string | null
  principal_nip: string | null
  logo_path: string | null
  primary_color: string
  timezone: string
  gate_open_time: string
  late_after_time: string
  dismissal_time: string
  geofence_lat: number | null
  geofence_lng: number | null
  geofence_radius_meters: number
  face_match_threshold: number
  face_match_margin: number
  max_students: number
}

interface LicenseDetail {
  status: 'ACTIVE' | 'GRACE' | 'READ_ONLY' | 'UNLICENSED'
  state: 'ACTIVE' | 'GRACE' | 'READ_ONLY' | 'UNLICENSED'
  expires_at: string | null
  grace_days: number
  grace_days_remaining: number | null
  fingerprint_matched: boolean
  signature_verified: boolean
  hardware_fingerprint: string
  licensed_fingerprint: string | null
  max_students: number
}

interface SetupPayload {
  data: {
    settings: SchoolSettingsData
    completed: boolean
    license: LicenseDetail
  }
}

const STEPS = [
  { id: 1, label: 'Lisensi' },
  { id: 2, label: 'Identitas Sekolah' },
  { id: 3, label: 'Zona Waktu & Gerbang' },
  { id: 4, label: 'Impor Dapodik' },
  { id: 5, label: 'Rekam Wajah' },
  { id: 6, label: 'Selesai' },
] as const

const ACCENT_OPTIONS = ['#BEF264', '#D9F99D', '#DCFCE7', '#FEF08A', '#E0F2FE']

export default function Setup() {
  const { auth, csrf_token } = usePage<SharedPageProps>().props
  const permissions = auth.user?.permissions ?? []
  const canActivateLicense = permissions.includes('license.manage')

  const [step, setStep] = useState<number>(1)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const [completed, setCompleted] = useState(false)
  const [license, setLicense] = useState<LicenseDetail | null>(null)

  // License activation input (Step 1)
  const [licenseInput, setLicenseInput] = useState('')
  const [activatingLicense, setActivatingLicense] = useState(false)
  const [copiedFp, setCopiedFp] = useState(false)

  // School settings form state (Steps 2 & 3)
  const [npsn, setNpsn] = useState('')
  const [schoolName, setSchoolName] = useState('')
  const [principalName, setPrincipalName] = useState('')
  const [principalNip, setPrincipalNip] = useState('')
  const [address, setAddress] = useState('')
  const [primaryColor, setPrimaryColor] = useState('#D9F99D')
  const [timezone, setTimezone] = useState('Asia/Jakarta')
  const [gateOpenTime, setGateOpenTime] = useState('06:00')
  const [lateAfterTime, setLateAfterTime] = useState('07:00')
  const [dismissalTime, setDismissalTime] = useState('15:00')
  const [geofenceLat, setGeofenceLat] = useState('')
  const [geofenceLng, setGeofenceLng] = useState('')
  const [geofenceRadius, setGeofenceRadius] = useState(100)
  const [maxStudents, setMaxStudents] = useState(1000)

  const hydrateFromSettings = (s: SchoolSettingsData) => {
    setNpsn(s.npsn ?? '')
    setSchoolName(s.school_name ?? '')
    setPrincipalName(s.principal_name ?? '')
    setPrincipalNip(s.principal_nip ?? '')
    setAddress(s.address ?? '')
    setPrimaryColor(s.primary_color || '#D9F99D')
    setTimezone(s.timezone || 'Asia/Jakarta')
    setGateOpenTime((s.gate_open_time || '06:00').slice(0, 5))
    setLateAfterTime((s.late_after_time || '07:00').slice(0, 5))
    setDismissalTime((s.dismissal_time || '15:00').slice(0, 5))
    setGeofenceLat(s.geofence_lat !== null && s.geofence_lat !== undefined ? String(s.geofence_lat) : '')
    setGeofenceLng(s.geofence_lng !== null && s.geofence_lng !== undefined ? String(s.geofence_lng) : '')
    setGeofenceRadius(s.geofence_radius_meters ?? 100)
    setMaxStudents(s.max_students ?? 1000)
  }

  const fetchSetup = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await apiRequest<SetupPayload>('/api/v1/setup')
      hydrateFromSettings(res.data.settings)
      setCompleted(res.data.completed)
      setLicense(res.data.license)
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : 'Gagal memuat konfigurasi setup sekolah.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchSetup()
  }, [fetchSetup])

  const saveSettings = async (): Promise<boolean> => {
    setErrorMessage(null)
    setSuccessMessage(null)

    if (!npsn.trim() || !schoolName.trim()) {
      setErrorMessage('Nama sekolah dan NPSN wajib diisi terlebih dahulu.')
      return false
    }

    if (gateOpenTime >= lateAfterTime || lateAfterTime >= dismissalTime) {
      setErrorMessage('Urutan jam gerbang wajib memenuhi: jam buka < batas terlambat < jam pulang.')
      return false
    }

    setSaving(true)
    try {
      const parsedLat = geofenceLat.trim() !== '' ? Number(geofenceLat) : null
      const parsedLng = geofenceLng.trim() !== '' ? Number(geofenceLng) : null

      const res = await apiRequest<SetupPayload>('/api/v1/setup', {
        method: 'PUT',
        headers: csrf_token ? { 'X-CSRF-TOKEN': csrf_token } : undefined,
        body: {
          npsn: npsn.trim(),
          school_name: schoolName.trim(),
          address: address.trim() || null,
          principal_name: principalName.trim() || null,
          principal_nip: principalNip.trim() || null,
          primary_color: primaryColor,
          timezone,
          gate_open_time: gateOpenTime,
          late_after_time: lateAfterTime,
          dismissal_time: dismissalTime,
          geofence_lat: Number.isFinite(parsedLat) ? parsedLat : null,
          geofence_lng: Number.isFinite(parsedLng) ? parsedLng : null,
          geofence_radius_meters: geofenceRadius,
          max_students: maxStudents,
        },
      })

      hydrateFromSettings(res.data.settings)
      setLicense(res.data.license)
      setCompleted(res.data.completed)
      setSuccessMessage('Pengaturan sekolah berhasil disimpan.')
      return true
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Gagal menyimpan pengaturan sekolah.'
      )
      return false
    } finally {
      setSaving(false)
    }
  }

  const handleActivateLicense = async () => {
    setErrorMessage(null)
    setSuccessMessage(null)

    if (!licenseInput.trim()) {
      setErrorMessage('Masukkan payload atau token lisensi Ed25519 terlebih dahulu.')
      return
    }

    setActivatingLicense(true)
    try {
      const res = await apiRequest<{ data: LicenseDetail }>('/api/v1/license/activate', {
        method: 'POST',
        headers: csrf_token ? { 'X-CSRF-TOKEN': csrf_token } : undefined,
        body: { license_key: licenseInput.trim() },
      })
      setLicense(res.data)
      setLicenseInput('')
      setSuccessMessage('Lisensi berhasil diverifikasi dan diaktifkan.')
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Aktivasi lisensi gagal diproses.'
      )
    } finally {
      setActivatingLicense(false)
    }
  }

  const handleLicenseFileUpload = async (file: File | null) => {
    if (!file) return
    setErrorMessage(null)
    setSuccessMessage(null)
    setActivatingLicense(true)
    try {
      const formData = new FormData()
      formData.append('license_file', file)
      const res = await apiRequest<{ data: LicenseDetail }>('/api/v1/license/activate', {
        method: 'POST',
        headers: csrf_token ? { 'X-CSRF-TOKEN': csrf_token } : undefined,
        formData,
      })
      setLicense(res.data)
      setSuccessMessage(`Berkas lisensi "${file.name}" berhasil diaktifkan.`)
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Berkas lisensi tidak valid.'
      )
    } finally {
      setActivatingLicense(false)
    }
  }

  const handleCopyFingerprint = async () => {
    if (!license?.hardware_fingerprint) return
    try {
      await navigator.clipboard.writeText(license.hardware_fingerprint)
      setCopiedFp(true)
      window.setTimeout(() => setCopiedFp(false), 2000)
    } catch {
      setErrorMessage('Gagal menyalin fingerprint ke papan klip.')
    }
  }

  const handleNext = async () => {
    setErrorMessage(null)
    setSuccessMessage(null)

    if (step === 2 || step === 3) {
      const ok = await saveSettings()
      if (!ok) return
    }

    if (step < 6) {
      setStep((s) => s + 1)
    }
  }

  const handleComplete = async () => {
    setErrorMessage(null)
    setSuccessMessage(null)
    setCompleting(true)

    try {
      const saved = await saveSettings()
      if (!saved) {
        setCompleting(false)
        return
      }

      await apiRequest('/api/v1/setup/complete', {
        method: 'POST',
        headers: csrf_token ? { 'X-CSRF-TOKEN': csrf_token } : undefined,
      })

      setCompleted(true)
      router.visit('/app')
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Gagal menyelesaikan setup awal.'
      )
      setCompleting(false)
    }
  }

  const isReadOnly = license?.state === 'READ_ONLY'

  const licensePillClass = (state?: string) => {
    if (state === 'ACTIVE') return 'pill active'
    if (state === 'GRACE') return 'pill grace'
    if (state === 'READ_ONLY') return 'pill read_only'
    return 'pill neutral'
  }

  return (
    <>
      <Head title="Setup Awal Sekolah" />
      <div className="min-h-dvh bg-[var(--canvas)] text-[var(--ink)]">
        <div className="page max-w-[980px] pt-8">
          <div className="between mb-6 flex-wrap gap-3">
            <div className="login-logo">
              <TatapBrandMark size={40} />
              <div>
                <div className="text-base font-bold tracking-tight">Setup Awal Sekolah</div>
                <div className="text-xs font-medium text-[var(--muted-strong)]">
                  Konfigurasi single-tenant server TATAP
                </div>
              </div>
            </div>

            <div className="row">
              {completed && <span className="pill active">Setup Selesai</span>}
              <Link href="/app" className="btn btn-sm">
                Ke Aplikasi
              </Link>
            </div>
          </div>

          <div className="steps" role="tablist" aria-label="Tahapan setup">
            {STEPS.map((item) => {
              const isCurrent = item.id === step
              const isDone = item.id < step || (completed && item.id === 6)
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => {
                    setErrorMessage(null)
                    setSuccessMessage(null)
                    setStep(item.id)
                  }}
                  className={`step cursor-pointer ${isCurrent ? 'active' : isDone ? 'done' : ''}`}
                >
                  <span className="n">
                    {isDone && !isCurrent ? <Check className="size-3" strokeWidth={2.5} /> : item.id}
                  </span>
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>

          {loadError && (
            <div className="alert error mb-4" role="alert">
              <AlertTriangle className="size-5 shrink-0" strokeWidth={1.75} />
              <div className="grow">
                <strong>Gagal memuat data setup</strong>
                <span>{loadError}</span>
              </div>
              <button type="button" onClick={() => void fetchSetup()} className="btn btn-sm">
                <RefreshCw className="size-3.5" strokeWidth={1.75} />
                Muat ulang
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="alert error mb-4" role="alert">
              <AlertTriangle className="size-5 shrink-0" strokeWidth={1.75} />
              <div>
                <strong>Periksa kembali input Anda</strong>
                <span>{errorMessage}</span>
              </div>
            </div>
          )}

          {successMessage && (
            <div className="alert info mb-4" role="status">
              <CheckCircle2 className="size-5 shrink-0 text-[var(--on-sage)]" strokeWidth={1.75} />
              <div>
                <strong>Berhasil</strong>
                <span>{successMessage}</span>
              </div>
            </div>
          )}

          {loading ? (
            <div className="card">
              <div className="space-y-4">
                <div className="h-6 w-56 animate-pulse rounded-lg bg-slate-200" />
                <div className="h-4 w-80 animate-pulse rounded-lg bg-slate-100" />
                <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
                  <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-12 animate-pulse rounded-xl bg-slate-100 sm:col-span-2" />
                </div>
              </div>
            </div>
          ) : (
            <>
              {step === 1 && (
                <div className="card">
                  <div className="card-head">
                    <div>
                      <div className="card-title flex items-center gap-1.5">
                        <KeyRound className="size-4" strokeWidth={1.75} />
                        Langkah 1 · Lisensi Offline Ed25519
                      </div>
                      <h2 className="mt-1">Verifikasi lisensi perangkat server</h2>
                      <p className="card-sub">
                        Lisensi mengikat instalasi ke fingerprint 2-dari-3 perangkat ini tanpa
                        memerlukan koneksi internet.
                      </p>
                    </div>
                    <span className={licensePillClass(license?.state)}>
                      {license?.state ?? 'UNLICENSED'}
                    </span>
                  </div>

                  <div className="form-grid">
                    <div className="field full">
                      <label htmlFor="setupHardwareFp">Fingerprint Perangkat Saat Ini</label>
                      <div className="flex gap-2">
                        <input
                          id="setupHardwareFp"
                          type="text"
                          readOnly
                          value={license?.hardware_fingerprint ?? 'Tidak tersedia'}
                          className="input mono grow bg-[var(--surface-muted)]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleCopyFingerprint()}
                          className="btn shrink-0"
                        >
                          <Copy className="size-4" strokeWidth={1.75} />
                          {copiedFp ? 'Tersalin' : 'Salin'}
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-muted)] p-4">
                      <div className="tiny muted">Kedaluwarsa Lisensi</div>
                      <div className="mt-1 font-semibold mono">
                        {license?.expires_at ? formatDateId(license.expires_at) : 'Belum aktif'}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-muted)] p-4">
                      <div className="tiny muted">Kuota Siswa Terlisensi</div>
                      <div className="mt-1 font-semibold mono">
                        {license?.max_students?.toLocaleString('id-ID') ?? '1.000'} siswa
                      </div>
                    </div>
                  </div>

                  {canActivateLicense ? (
                    <div className="mt-5 rounded-2xl border border-[var(--line)] p-4">
                      <div className="between mb-3 flex-wrap gap-2">
                        <div>
                          <div className="text-sm font-semibold">Aktivasi / Perbarui Lisensi</div>
                          <div className="tiny muted">
                            Tempel JSON/token lisensi Ed25519 atau unggah berkas `.lic` dari vendor.
                          </div>
                        </div>
                        <label className="btn btn-sm cursor-pointer">
                          <Upload className="size-3.5" strokeWidth={1.75} />
                          Unggah Berkas Lisensi
                          <input
                            type="file"
                            accept=".lic,.json,.txt"
                            className="hidden"
                            disabled={activatingLicense}
                            onChange={(e) => void handleLicenseFileUpload(e.target.files?.[0] ?? null)}
                          />
                        </label>
                      </div>

                      <div className="field">
                        <label htmlFor="setupLicenseKey">Payload / Kunci Lisensi</label>
                        <textarea
                          id="setupLicenseKey"
                          rows={3}
                          value={licenseInput}
                          onChange={(e) => setLicenseInput(e.target.value)}
                          placeholder='Tempel JSON {"payload":...,"signature":...} atau token lisensi'
                          className="textarea mono text-xs"
                        />
                      </div>

                      <div className="row mt-3">
                        <button
                          type="button"
                          onClick={() => void handleActivateLicense()}
                          disabled={activatingLicense}
                          className="btn btn-primary btn-sm"
                        >
                          <ShieldCheck className="size-4" strokeWidth={1.75} />
                          {activatingLicense ? 'Memverifikasi...' : 'Aktifkan Lisensi'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="alert info mt-4">
                      <ShieldCheck className="size-5 shrink-0" strokeWidth={1.75} />
                      <div>
                        <strong>Aktivasi dikelola oleh Super Admin / Kepala Sekolah</strong>
                        <span>
                          Anda dapat melanjutkan konfigurasi identitas sekolah pada langkah berikutnya.
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {step === 2 && (
                <div className="card">
                  <div className="card-head">
                    <div>
                      <div className="card-title flex items-center gap-1.5">
                        <Building2 className="size-4" strokeWidth={1.75} />
                        Langkah 2 · Identitas Sekolah
                      </div>
                      <h2 className="mt-1">Profil &amp; Kop Dokumen Sekolah</h2>
                      <p className="card-sub">
                        Digunakan pada kop cetak PDF, kartu pelajar digital, dan halaman masuk.
                      </p>
                    </div>
                    <span className="pill info">Wajib</span>
                  </div>

                  <div className="form-grid">
                    <div className="field full">
                      <label htmlFor="setupSchoolName">Nama Sekolah</label>
                      <input
                        id="setupSchoolName"
                        type="text"
                        required
                        disabled={isReadOnly}
                        value={schoolName}
                        onChange={(e) => setSchoolName(e.target.value)}
                        placeholder="Contoh: SMA Negeri 1 Cendekia"
                        className="input"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="setupNpsn">NPSN</label>
                      <input
                        id="setupNpsn"
                        type="text"
                        required
                        disabled={isReadOnly}
                        value={npsn}
                        onChange={(e) => setNpsn(e.target.value)}
                        placeholder="8 digit NPSN"
                        className="input mono"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="setupMaxStudents">Kapasitas Maksimal Siswa</label>
                      <input
                        id="setupMaxStudents"
                        type="number"
                        min={1}
                        max={50000}
                        disabled={isReadOnly}
                        value={maxStudents}
                        onChange={(e) => setMaxStudents(Number(e.target.value) || 1000)}
                        className="input mono"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="setupPrincipalName">Nama Kepala Sekolah</label>
                      <input
                        id="setupPrincipalName"
                        type="text"
                        disabled={isReadOnly}
                        value={principalName}
                        onChange={(e) => setPrincipalName(e.target.value)}
                        placeholder="Nama lengkap dan gelar"
                        className="input"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="setupPrincipalNip">NIP Kepala Sekolah</label>
                      <input
                        id="setupPrincipalNip"
                        type="text"
                        disabled={isReadOnly}
                        value={principalNip}
                        onChange={(e) => setPrincipalNip(e.target.value)}
                        placeholder="18 digit NIP"
                        className="input mono"
                      />
                    </div>

                    <div className="field full">
                      <label htmlFor="setupAddress">Alamat Lengkap Sekolah</label>
                      <textarea
                        id="setupAddress"
                        rows={2}
                        disabled={isReadOnly}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Jalan, kelurahan, kecamatan, kabupaten/kota"
                        className="textarea"
                      />
                    </div>

                    <div className="field full">
                      <label>Warna Aksen Antarmuka</label>
                      <div className="row">
                        {ACCENT_OPTIONS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => setPrimaryColor(hex)}
                            aria-label={`Pilih warna aksen ${hex}`}
                            className="icon-btn"
                            style={{
                              background: hex,
                              outline:
                                primaryColor.toUpperCase() === hex.toUpperCase()
                                  ? '3px solid var(--ink)'
                                  : 'none',
                              outlineOffset: '2px',
                            }}
                          />
                        ))}
                        <span className="tiny muted mono ml-1">{primaryColor}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="card">
                  <div className="card-head">
                    <div>
                      <div className="card-title flex items-center gap-1.5">
                        <Clock className="size-4" strokeWidth={1.75} />
                        Langkah 3 · Zona Waktu, Jam Gerbang &amp; Geofence
                      </div>
                      <h2 className="mt-1">Aturan Jendela Presensi Harian</h2>
                      <p className="card-sub">
                        State machine gerbang memakai jam ini setiap hari sekolah, kecuali ada
                        override di Kalender Akademik.
                      </p>
                    </div>
                  </div>

                  <div className="form-grid">
                    <div className="field full">
                      <label htmlFor="setupTimezone">Zona Waktu Server Sekolah</label>
                      <select
                        id="setupTimezone"
                        disabled={isReadOnly}
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        className="select"
                      >
                        <option value="Asia/Jakarta">WIB — Asia/Jakarta</option>
                        <option value="Asia/Makassar">WITA — Asia/Makassar</option>
                        <option value="Asia/Jayapura">WIT — Asia/Jayapura</option>
                      </select>
                    </div>

                    <div className="field">
                      <label htmlFor="setupGateOpen">Jam Gerbang Dibuka</label>
                      <input
                        id="setupGateOpen"
                        type="time"
                        disabled={isReadOnly}
                        value={gateOpenTime}
                        onChange={(e) => setGateOpenTime(e.target.value)}
                        className="input mono"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="setupLateAfter">Batas Terlambat</label>
                      <input
                        id="setupLateAfter"
                        type="time"
                        disabled={isReadOnly}
                        value={lateAfterTime}
                        onChange={(e) => setLateAfterTime(e.target.value)}
                        className="input mono"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="setupDismissal">Jam Pulang Sekolah</label>
                      <input
                        id="setupDismissal"
                        type="time"
                        disabled={isReadOnly}
                        value={dismissalTime}
                        onChange={(e) => setDismissalTime(e.target.value)}
                        className="input mono"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="setupRadius">
                        Radius Geofence: <span className="mono font-bold">{geofenceRadius} m</span>
                      </label>
                      <input
                        id="setupRadius"
                        type="range"
                        min={50}
                        max={500}
                        step={10}
                        disabled={isReadOnly}
                        value={geofenceRadius}
                        onChange={(e) => setGeofenceRadius(Number(e.target.value))}
                        className="mt-2 w-full accent-[var(--ink)]"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="setupLat">Latitude Sekolah (opsional)</label>
                      <input
                        id="setupLat"
                        type="number"
                        step="0.000001"
                        disabled={isReadOnly}
                        value={geofenceLat}
                        onChange={(e) => setGeofenceLat(e.target.value)}
                        placeholder="-6.200000"
                        className="input mono"
                      />
                    </div>

                    <div className="field">
                      <label htmlFor="setupLng">Longitude Sekolah (opsional)</label>
                      <input
                        id="setupLng"
                        type="number"
                        step="0.000001"
                        disabled={isReadOnly}
                        value={geofenceLng}
                        onChange={(e) => setGeofenceLng(e.target.value)}
                        placeholder="106.816666"
                        className="input mono"
                      />
                    </div>

                    <div className="field full">
                      <div className="relative grid h-40 place-items-center overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-muted)]">
                        <div
                          className="grid place-items-center rounded-full border-2 border-dashed border-[var(--muted-strong)] bg-[#bef264]/25 transition-all"
                          style={{
                            width: `${Math.min(140, Math.max(72, Math.round(geofenceRadius / 3)))}px`,
                            height: `${Math.min(140, Math.max(72, Math.round(geofenceRadius / 3)))}px`,
                          }}
                        >
                          <MapPin className="size-5 text-[var(--ink)]" strokeWidth={1.75} />
                        </div>
                        <span className="tiny muted absolute bottom-2.5 left-3">
                          Ilustrasi radius check-in guru · {geofenceRadius} meter
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="card">
                  <div className="card-head">
                    <div>
                      <div className="card-title flex items-center gap-1.5">
                        <FileSpreadsheet className="size-4" strokeWidth={1.75} />
                        Langkah 4 · Impor Data Master Dapodik
                      </div>
                      <h2 className="mt-1">Impor Siswa, Guru, Rombel &amp; Jadwal</h2>
                      <p className="card-sub">
                        Langkah ini bersifat opsional saat setup awal. Anda dapat mengunggah berkas
                        CSV/Excel Dapodik sekarang atau langsung melanjutkan setup.
                      </p>
                    </div>
                    <span className="pill neutral">Opsional</span>
                  </div>

                  <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-muted)] p-5">
                    <p className="text-sm text-[var(--muted-strong)]">
                      Modul Impor Dapodik memvalidasi NISN/NIP sebagai kunci unik, membuat akun staf
                      dan siswa secara massal, serta menghasilkan laporan baris gagal apabila ada
                      kesalahan format.
                    </p>
                    <div className="row mt-4">
                      <Link href="/app/master/impor" className="btn btn-primary">
                        <FileSpreadsheet className="size-4" strokeWidth={1.75} />
                        Buka Impor Dapodik
                      </Link>
                      <button
                        type="button"
                        onClick={() => setStep(5)}
                        className="btn btn-ghost"
                      >
                        Lewati dulu
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {step === 5 && (
                <div className="card">
                  <div className="card-head">
                    <div>
                      <div className="card-title flex items-center gap-1.5">
                        <ScanFace className="size-4" strokeWidth={1.75} />
                        Langkah 5 · Rekam Wajah Biometrik
                      </div>
                      <h2 className="mt-1">Enrollment Wajah Siswa Berbasis Persetujuan</h2>
                      <p className="card-sub">
                        Minimal satu foto jelas per siswa dengan persetujuan biometrik (consent)
                        aktif sesuai UU PDP.
                      </p>
                    </div>
                    <span className="pill neutral">Opsional</span>
                  </div>

                  <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-muted)] p-5">
                    <p className="text-sm text-[var(--muted-strong)]">
                      Enrollment wajah dapat dijalankan secara batch dari foto kelas atau kamera
                      langsung setelah data siswa masuk. Siswa yang belum memiliki embedding wajah
                      tetap dapat presensi dengan Kartu QR Dinamis.
                    </p>
                    <div className="row mt-4">
                      <Link href="/app/enrollment" className="btn btn-primary">
                        <ScanFace className="size-4" strokeWidth={1.75} />
                        Buka Enrollment Biometrik
                      </Link>
                      <button
                        type="button"
                        onClick={() => setStep(6)}
                        className="btn btn-ghost"
                      >
                        Lanjut ke Ringkasan
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {step === 6 && (
                <div className="card">
                  <div className="card-head">
                    <div>
                      <div className="card-title flex items-center gap-1.5">
                        <CheckCircle2 className="size-4" strokeWidth={1.75} />
                        Langkah 6 · Konfirmasi &amp; Selesai
                      </div>
                      <h2 className="mt-1">Ringkasan Konfigurasi Sekolah</h2>
                      <p className="card-sub">
                        Periksa kembali identitas dan jam gerbang sebelum menandai setup selesai.
                      </p>
                    </div>
                    <span className="pill active">Siap</span>
                  </div>

                  <div className="form-grid rounded-2xl border border-[var(--line)] bg-[var(--surface-muted)] p-5">
                    <div>
                      <div className="tiny muted">Nama Sekolah</div>
                      <strong className="mt-0.5 block">{schoolName || 'Belum diisi'}</strong>
                    </div>
                    <div>
                      <div className="tiny muted">NPSN</div>
                      <strong className="mono mt-0.5 block">{npsn || 'Belum diisi'}</strong>
                    </div>
                    <div>
                      <div className="tiny muted">Kepala Sekolah</div>
                      <strong className="mt-0.5 block">{principalName || '—'}</strong>
                    </div>
                    <div>
                      <div className="tiny muted">Zona Waktu</div>
                      <strong className="mt-0.5 block">{timezone}</strong>
                    </div>
                    <div>
                      <div className="tiny muted">Jendela Gerbang</div>
                      <strong className="mono mt-0.5 block">
                        Buka {gateOpenTime} · Terlambat {lateAfterTime} · Pulang {dismissalTime}
                      </strong>
                    </div>
                    <div>
                      <div className="tiny muted">Status Lisensi</div>
                      <div className="mt-1">
                        <span className={licensePillClass(license?.state)}>
                          {license?.state ?? 'UNLICENSED'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="alert info mt-4">
                    <CheckCircle2 className="size-5 shrink-0 text-[var(--on-sage)]" strokeWidth={1.75} />
                    <div>
                      <strong>Siap menerima operasional harian</strong>
                      <span>
                        Setelah selesai, Anda dapat memasangkan perangkat kiosk di menu Perangkat
                        dan memantau notifikasi WhatsApp di menu Operasional.
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="between mt-5 flex-wrap gap-3">
                <span className="tiny muted">
                  Langkah {step} dari {STEPS.length}
                </span>
                <div className="row">
                  <button
                    type="button"
                    disabled={step === 1 || saving || completing}
                    onClick={() => {
                      setErrorMessage(null)
                      setSuccessMessage(null)
                      setStep((s) => Math.max(1, s - 1))
                    }}
                    className="btn"
                  >
                    <ArrowLeft className="size-4" strokeWidth={1.75} />
                    Kembali
                  </button>

                  {step < 6 ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleNext()}
                      className="btn btn-primary"
                    >
                      {saving ? 'Menyimpan...' : step === 2 || step === 3 ? 'Simpan & Lanjut' : 'Lanjut'}
                      <ArrowRight className="size-4" strokeWidth={1.75} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={completing || isReadOnly}
                      onClick={() => void handleComplete()}
                      className="btn btn-primary"
                    >
                      <Check className="size-4" strokeWidth={1.75} />
                      {completing ? 'Menyelesaikan...' : 'Selesaikan Setup'}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
