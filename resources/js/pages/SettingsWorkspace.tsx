import { Head, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileKey2,
  History,
  RefreshCw,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { Dialog } from '../components/workspaces/Dialog'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatDateId, formatTimeWib } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

type TabId = 'sekolah' | 'lisensi' | 'backup' | 'audit'

interface SchoolSettings {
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
  status: string
  state: string
  school_name: string | null
  npsn: string | null
  expires_at: string | null
  grace_days: number
  grace_started_at: string | null
  grace_days_remaining: number | null
  last_seen_at: string | null
  clock_rollback_detected: boolean
  fingerprint_matched: boolean
  signature_verified: boolean
  hardware_fingerprint: string
  licensed_fingerprint: string | null
  max_students: number
}

interface BackupItem {
  filename: string
  format: string
  size_bytes: number
  sha256: string
  created_at: string
  table_counts: Record<string, number> | null
  last_restore_drill: { action: string; verified_at: string; actor_id: string | null } | null
}

interface AuditRow {
  id: number
  actor_name: string | null
  actor_identity_number: string | null
  action: string
  entity_type: string | null
  entity_id: string | null
  ip: string | null
  created_at: string
}

interface SchoolForm {
  school_name: string
  npsn: string
  address: string
  principal_name: string
  principal_nip: string
  primary_color: string
  timezone: string
  gate_open_time: string
  late_after_time: string
  dismissal_time: string
}

const EMPTY_SCHOOL_FORM: SchoolForm = {
  school_name: '',
  npsn: '',
  address: '',
  principal_name: '',
  principal_nip: '',
  primary_color: '#D9F99D',
  timezone: 'Asia/Jakarta',
  gate_open_time: '06:00',
  late_after_time: '07:00',
  dismissal_time: '15:00',
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function licenseTone(state: string): 'hadir' | 'late' | 'failed' | 'neutral' {
  if (state === 'ACTIVE') return 'hadir'
  if (state === 'GRACE') return 'late'
  if (state === 'READ_ONLY') return 'failed'
  return 'neutral'
}

export default function SettingsWorkspace() {
  const { auth, license: sharedLicense } = usePage<SharedPageProps>().props
  const permissions = new Set(auth.user?.permissions ?? [])
  const canSchool = permissions.has('school.settings')
  const canLicense = permissions.has('license.manage')
  const canBackup = permissions.has('backup.manage')
  const canAudit = permissions.has('audit.view')
  const canSupport = permissions.has('support.access')
  const readOnly = sharedLicense?.read_only === true

  const availableTabs: TabId[] = [
    ...(canSchool ? (['sekolah'] as const) : []),
    ...(canLicense ? (['lisensi'] as const) : []),
    ...(canBackup ? (['backup'] as const) : []),
    ...(canAudit ? (['audit'] as const) : []),
  ]
  const [tab, setTab] = useState<TabId>(availableTabs[0] ?? 'sekolah')

  // School profile
  const [schoolForm, setSchoolForm] = useState<SchoolForm>(EMPTY_SCHOOL_FORM)
  const [settingsLoading, setSettingsLoading] = useState(false)
  const [settingsError, setSettingsError] = useState<string | null>(null)
  const [schoolSaving, setSchoolSaving] = useState(false)
  const [schoolFormError, setSchoolFormError] = useState<string | null>(null)
  const [schoolMessage, setSchoolMessage] = useState<string | null>(null)

  // License
  const [license, setLicense] = useState<LicenseDetail | null>(null)
  const [licenseLoading, setLicenseLoading] = useState(false)
  const [licenseError, setLicenseError] = useState<string | null>(null)
  const [activationMode, setActivationMode] = useState<'file' | 'payload'>('file')
  const [licenseFile, setLicenseFile] = useState<File | null>(null)
  const [licenseKey, setLicenseKey] = useState('')
  const [activating, setActivating] = useState(false)
  const [activationError, setActivationError] = useState<string | null>(null)
  const [activationMessage, setActivationMessage] = useState<string | null>(null)
  const [fingerprintCopied, setFingerprintCopied] = useState(false)

  // Backups
  const [backups, setBackups] = useState<BackupItem[]>([])
  const [lastDrill, setLastDrill] = useState<{ filename: string; verified_at: string } | null>(null)
  const [backupsLoading, setBackupsLoading] = useState(false)
  const [backupsError, setBackupsError] = useState<string | null>(null)
  const [creatingBackup, setCreatingBackup] = useState(false)
  const [backupMessage, setBackupMessage] = useState<string | null>(null)
  const [verifyingFile, setVerifyingFile] = useState<string | null>(null)
  const [restoreTarget, setRestoreTarget] = useState<BackupItem | null>(null)
  const [restoreConfirmation, setRestoreConfirmation] = useState('')
  const [restoring, setRestoring] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)

  // Audit
  const [auditRows, setAuditRows] = useState<AuditRow[]>([])
  const [auditPage, setAuditPage] = useState(1)
  const [auditLastPage, setAuditLastPage] = useState(1)
  const [auditTotal, setAuditTotal] = useState(0)
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditError, setAuditError] = useState<string | null>(null)
  const [auditFilters, setAuditFilters] = useState({
    action: '',
    entity_type: '',
    from: '',
    to: '',
  })
  const [auditQuery, setAuditQuery] = useState({
    action: '',
    entity_type: '',
    from: '',
    to: '',
  })
  const [supportReason, setSupportReason] = useState('')
  const [supportTicket, setSupportTicket] = useState('')
  const [supportStarting, setSupportStarting] = useState(false)
  const [supportError, setSupportError] = useState<string | null>(null)
  const [supportResult, setSupportResult] = useState<{ expires_at: string } | null>(null)

  const loadSettings = useCallback(async () => {
    if (!canSchool) return
    setSettingsLoading(true)
    setSettingsError(null)
    try {
      const res = await apiRequest<{ data: { settings: SchoolSettings } }>('/api/v1/settings')
      const settings = res.data.settings
      setSchoolForm({
        school_name: settings.school_name ?? '',
        npsn: settings.npsn ?? '',
        address: settings.address ?? '',
        principal_name: settings.principal_name ?? '',
        principal_nip: settings.principal_nip ?? '',
        primary_color: settings.primary_color,
        timezone: settings.timezone,
        gate_open_time: settings.gate_open_time.slice(0, 5),
        late_after_time: settings.late_after_time.slice(0, 5),
        dismissal_time: settings.dismissal_time.slice(0, 5),
      })
    } catch (err) {
      setSettingsError(
        err instanceof ApiClientError ? err.message : 'Gagal memuat profil sekolah.'
      )
    } finally {
      setSettingsLoading(false)
    }
  }, [canSchool])

  const loadLicense = useCallback(async () => {
    if (!canLicense) return
    setLicenseLoading(true)
    setLicenseError(null)
    try {
      const res = await apiRequest<{ data: LicenseDetail }>('/api/v1/license')
      setLicense(res.data)
    } catch (err) {
      setLicenseError(err instanceof ApiClientError ? err.message : 'Gagal memuat status lisensi.')
    } finally {
      setLicenseLoading(false)
    }
  }, [canLicense])

  const loadBackups = useCallback(async () => {
    if (!canBackup) return
    setBackupsLoading(true)
    setBackupsError(null)
    try {
      const res = await apiRequest<{
        data: BackupItem[]
        meta: { last_restore_drill: { filename: string; verified_at: string } | null }
      }>('/api/v1/backups')
      setBackups(res.data)
      setLastDrill(res.meta.last_restore_drill)
    } catch (err) {
      setBackupsError(err instanceof ApiClientError ? err.message : 'Gagal memuat daftar backup.')
    } finally {
      setBackupsLoading(false)
    }
  }, [canBackup])

  const loadAudit = useCallback(async () => {
    if (!canAudit) return
    setAuditLoading(true)
    setAuditError(null)
    try {
      const query = new URLSearchParams({
        page: String(auditPage),
        per_page: '25',
      })
      if (auditQuery.action.trim()) query.set('action', auditQuery.action.trim())
      if (auditQuery.entity_type.trim()) {
        query.set('entity_type', auditQuery.entity_type.trim())
      }
      if (auditQuery.from) query.set('from', auditQuery.from)
      if (auditQuery.to) query.set('to', auditQuery.to)
      const res = await apiRequest<{
        data: AuditRow[]
        meta: { last_page: number; total: number }
      }>(`/api/v1/audit?${query.toString()}`)
      setAuditRows(res.data)
      setAuditLastPage(res.meta.last_page)
      setAuditTotal(res.meta.total)
    } catch (err) {
      setAuditError(err instanceof ApiClientError ? err.message : 'Gagal memuat log audit.')
    } finally {
      setAuditLoading(false)
    }
  }, [auditQuery, auditPage, canAudit])

  useEffect(() => {
    if (tab === 'sekolah') void loadSettings()
    if (tab === 'lisensi') void loadLicense()
    if (tab === 'backup') void loadBackups()
    if (tab === 'audit') void loadAudit()
  }, [tab, loadSettings, loadLicense, loadBackups, loadAudit])

  const handleSchoolSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSchoolFormError(null)
    setSchoolMessage(null)

    if (schoolForm.school_name.trim().length === 0) {
      setSchoolFormError('Nama sekolah wajib diisi.')
      return
    }
    if (schoolForm.npsn.trim().length === 0) {
      setSchoolFormError('NPSN wajib diisi.')
      return
    }
    for (const [label, value] of [
      ['Jam buka gerbang', schoolForm.gate_open_time],
      ['Batas terlambat', schoolForm.late_after_time],
      ['Jam pulang', schoolForm.dismissal_time],
    ] as const) {
      if (!TIME_PATTERN.test(value)) {
        setSchoolFormError(`${label} harus berformat HH:MM.`)
        return
      }
    }
    if (
      !(
        schoolForm.gate_open_time < schoolForm.late_after_time &&
        schoolForm.late_after_time < schoolForm.dismissal_time
      )
    ) {
      setSchoolFormError('Urutan jam wajib: buka gerbang < batas terlambat < jam pulang.')
      return
    }

    setSchoolSaving(true)
    try {
      const res = await apiRequest<{ data: { settings: SchoolSettings } }>('/api/v1/settings', {
        method: 'PATCH',
        body: {
          school_name: schoolForm.school_name.trim(),
          npsn: schoolForm.npsn.trim(),
          address: schoolForm.address.trim() || null,
          principal_name: schoolForm.principal_name.trim() || null,
          principal_nip: schoolForm.principal_nip.trim() || null,
          primary_color: schoolForm.primary_color,
          timezone: schoolForm.timezone.trim(),
          gate_open_time: schoolForm.gate_open_time,
          late_after_time: schoolForm.late_after_time,
          dismissal_time: schoolForm.dismissal_time,
        },
      })
      setSchoolForm((current) => ({
        ...current,
        school_name: res.data.settings.school_name ?? current.school_name,
        npsn: res.data.settings.npsn ?? current.npsn,
      }))
      setSchoolMessage('Profil sekolah disimpan. Kop laporan memakai data terbaru.')
    } catch (err) {
      setSchoolFormError(
        err instanceof ApiClientError ? err.message : 'Gagal menyimpan profil sekolah.'
      )
    } finally {
      setSchoolSaving(false)
    }
  }

  const handleActivateLicense = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setActivationError(null)
    setActivationMessage(null)

    if (activationMode === 'file' && !licenseFile) {
      setActivationError('Pilih berkas lisensi terlebih dahulu.')
      return
    }
    if (activationMode === 'payload' && licenseKey.trim().length === 0) {
      setActivationError('Tempelkan payload lisensi terlebih dahulu.')
      return
    }

    setActivating(true)
    try {
      let res: { data: LicenseDetail }
      if (activationMode === 'file' && licenseFile) {
        const formData = new FormData()
        formData.append('license_file', licenseFile)
        res = await apiRequest<{ data: LicenseDetail }>('/api/v1/license/activate', {
          method: 'POST',
          formData,
        })
      } else {
        res = await apiRequest<{ data: LicenseDetail }>('/api/v1/license/activate', {
          method: 'POST',
          body: { license_key: licenseKey.trim() },
        })
      }
      setLicense(res.data)
      setLicenseKey('')
      setLicenseFile(null)
      setActivationMessage('Lisensi terverifikasi dan diaktifkan pada perangkat ini.')
    } catch (err) {
      setActivationError(err instanceof ApiClientError ? err.message : 'Aktivasi lisensi gagal.')
    } finally {
      setActivating(false)
    }
  }

  const handleCreateBackup = async () => {
    setCreatingBackup(true)
    setBackupMessage(null)
    setBackupsError(null)
    try {
      const res = await apiRequest<{ data: BackupItem }>('/api/v1/backups', { method: 'POST' })
      setBackupMessage(`Backup ${res.data.filename} dibuat.`)
      await loadBackups()
    } catch (err) {
      setBackupsError(err instanceof ApiClientError ? err.message : 'Gagal membuat backup.')
    } finally {
      setCreatingBackup(false)
    }
  }

  const handleVerifyBackup = async (item: BackupItem) => {
    setVerifyingFile(item.filename)
    setBackupMessage(null)
    setBackupsError(null)
    try {
      await apiRequest('/api/v1/backups/restore', {
        method: 'POST',
        body: {
          filename: item.filename,
          expected_sha256: item.sha256,
          mode: 'dry_run',
        },
      })
      setBackupMessage(`Checksum ${item.filename} cocok. Snapshot dapat dipulihkan.`)
      await loadBackups()
    } catch (err) {
      setBackupsError(
        err instanceof ApiClientError ? err.message : 'Verifikasi snapshot gagal.'
      )
    } finally {
      setVerifyingFile(null)
    }
  }

  const handleRestore = async () => {
    if (!restoreTarget) return
    if (restoreConfirmation !== 'RESTORE') {
      setRestoreError('Ketik RESTORE dengan huruf kapital untuk melanjutkan.')
      return
    }
    setRestoring(true)
    setRestoreError(null)
    try {
      await apiRequest('/api/v1/backups/restore', {
        method: 'POST',
        body: {
          filename: restoreTarget.filename,
          expected_sha256: restoreTarget.sha256,
          mode: 'restore',
          confirmed: true,
        },
      })
      setBackupMessage(`Permintaan restore ${restoreTarget.filename} dicatat di audit.`)
      setRestoreTarget(null)
      setRestoreConfirmation('')
      await loadBackups()
    } catch (err) {
      setRestoreError(err instanceof ApiClientError ? err.message : 'Restore snapshot gagal.')
    } finally {
      setRestoring(false)
    }
  }

  const handleSupportSession = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSupportError(null)
    if (supportReason.trim().length < 5) {
      setSupportError('Alasan sesi dukungan minimal 5 karakter.')
      return
    }
    setSupportStarting(true)
    try {
      const res = await apiRequest<{ data: { expires_at: string } }>('/api/v1/support/session', {
        method: 'POST',
        body: {
          reason: supportReason.trim(),
          ticket_ref: supportTicket.trim() || null,
        },
      })
      setSupportResult(res.data)
      setSupportReason('')
      setSupportTicket('')
    } catch (err) {
      setSupportError(err instanceof ApiClientError ? err.message : 'Gagal membuka sesi dukungan.')
    } finally {
      setSupportStarting(false)
    }
  }

  return (
    <>
      <Head title="Pengaturan" />
      <TatapLayout active="settings">
        <div className="page-head">
          <div>
            <div className="kicker">
              <ShieldCheck aria-hidden="true" className="size-4" />
              Pengaturan · Single tenant
            </div>
            <h1>Sekolah, lisensi, dan pemulihan data</h1>
            <p>
              Identitas sekolah dipakai di kop laporan dan halaman login. Lisensi terikat
              fingerprint perangkat, bukan akun pengguna.
            </p>
          </div>
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (tab === 'sekolah') void loadSettings()
                if (tab === 'lisensi') void loadLicense()
                if (tab === 'backup') void loadBackups()
                if (tab === 'audit') void loadAudit()
              }}
            >
              <RefreshCw aria-hidden="true" />
              Muat ulang
            </button>
          </div>
        </div>

        {readOnly && (
          <div className="alert warn mb-4">
            <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
            <div>
              <strong>Mode baca saja lisensi</strong>
              Perubahan profil sekolah dinonaktifkan sampai lisensi diaktifkan kembali. Aktivasi
              lisensi tetap tersedia untuk pemulihan.
            </div>
          </div>
        )}

        {availableTabs.length === 0 ? (
          <div className="alert error" role="alert">
            <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
            <div>Akun ini tidak memiliki izin pada bagian pengaturan mana pun.</div>
          </div>
        ) : (
          <>
            <div className="tabs" role="tablist" aria-label="Bagian pengaturan">
              {availableTabs.map((item) => (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  id={`settings-tab-${item}`}
                  aria-selected={tab === item}
                  aria-controls={`settings-panel-${item}`}
                  className={`tab ${tab === item ? 'active' : ''}`}
                  onClick={() => setTab(item)}
                >
                  {item === 'sekolah'
                    ? 'Sekolah'
                    : item === 'lisensi'
                      ? 'Lisensi'
                      : item === 'backup'
                        ? 'Backup'
                        : 'Audit'}
                </button>
              ))}
            </div>

            {tab === 'sekolah' && canSchool && (
              <section
                role="tabpanel"
                id="settings-panel-sekolah"
                aria-labelledby="settings-tab-sekolah"
                className="card mt-4"
              >
                <div className="card-head">
                  <div>
                    <div className="card-title">Profil sekolah</div>
                    <h2>Identitas dan jadwal gerbang</h2>
                    <p className="card-sub">
                      Perubahan langsung memengaruhi kop dokumen setelah disimpan.
                    </p>
                  </div>
                </div>

                {settingsError && (
                  <div className="alert error mb-4" role="alert">
                    <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                    <div className="grow">{settingsError}</div>
                    <button type="button" className="btn btn-sm" onClick={() => void loadSettings()}>
                      Coba lagi
                    </button>
                  </div>
                )}

                {settingsLoading ? (
                  <p className="card-sub">Memuat…</p>
                ) : (
                  <form onSubmit={(event) => void handleSchoolSubmit(event)} noValidate>
                    <div className="form-grid">
                      <div className="field">
                        <label htmlFor="school-name">Nama sekolah</label>
                        <input
                          id="school-name"
                          className="input"
                          value={schoolForm.school_name}
                          onChange={(event) =>
                            setSchoolForm({ ...schoolForm, school_name: event.target.value })
                          }
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="school-npsn">NPSN</label>
                        <input
                          id="school-npsn"
                          className="input mono"
                          value={schoolForm.npsn}
                          onChange={(event) =>
                            setSchoolForm({ ...schoolForm, npsn: event.target.value })
                          }
                          required
                        />
                      </div>
                      <div className="field full">
                        <label htmlFor="school-address">Alamat</label>
                        <input
                          id="school-address"
                          className="input"
                          value={schoolForm.address}
                          onChange={(event) =>
                            setSchoolForm({ ...schoolForm, address: event.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="school-principal">Kepala sekolah</label>
                        <input
                          id="school-principal"
                          className="input"
                          value={schoolForm.principal_name}
                          onChange={(event) =>
                            setSchoolForm({ ...schoolForm, principal_name: event.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="school-principal-nip">NIP kepala sekolah</label>
                        <input
                          id="school-principal-nip"
                          className="input mono"
                          value={schoolForm.principal_nip}
                          onChange={(event) =>
                            setSchoolForm({ ...schoolForm, principal_nip: event.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="school-color">Warna utama</label>
                        <input
                          id="school-color"
                          className="input mono"
                          value={schoolForm.primary_color}
                          onChange={(event) =>
                            setSchoolForm({ ...schoolForm, primary_color: event.target.value })
                          }
                          placeholder="#D9F99D"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="school-timezone">Zona waktu</label>
                        <input
                          id="school-timezone"
                          className="input mono"
                          value={schoolForm.timezone}
                          onChange={(event) =>
                            setSchoolForm({ ...schoolForm, timezone: event.target.value })
                          }
                          placeholder="Asia/Jakarta"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="school-gate-open">Jam buka gerbang</label>
                        <input
                          id="school-gate-open"
                          className="input mono"
                          type="time"
                          value={schoolForm.gate_open_time}
                          onChange={(event) =>
                            setSchoolForm({ ...schoolForm, gate_open_time: event.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="school-late">Batas terlambat</label>
                        <input
                          id="school-late"
                          className="input mono"
                          type="time"
                          value={schoolForm.late_after_time}
                          onChange={(event) =>
                            setSchoolForm({ ...schoolForm, late_after_time: event.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="school-dismissal">Jam pulang</label>
                        <input
                          id="school-dismissal"
                          className="input mono"
                          type="time"
                          value={schoolForm.dismissal_time}
                          onChange={(event) =>
                            setSchoolForm({ ...schoolForm, dismissal_time: event.target.value })
                          }
                        />
                      </div>
                    </div>

                    {schoolFormError && (
                      <div className="alert error mt-3" role="alert">
                        <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                        <div>{schoolFormError}</div>
                      </div>
                    )}
                    <div aria-live="polite" className="sr-only">
                      {schoolMessage ?? ''}
                    </div>
                    {schoolMessage && (
                      <div className="alert info mt-3">
                        <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
                        <div>{schoolMessage}</div>
                      </div>
                    )}
                    <div className="row mt-4">
                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={schoolSaving || readOnly}
                      >
                        <Save aria-hidden="true" />
                        {schoolSaving ? 'Menyimpan…' : 'Simpan profil'}
                      </button>
                    </div>
                  </form>
                )}
              </section>
            )}

            {tab === 'lisensi' && canLicense && (
              <section
                role="tabpanel"
                id="settings-panel-lisensi"
                aria-labelledby="settings-tab-lisensi"
                className="mt-4"
              >
                <div className="bento">
                  <section className="card span-6">
                    <div className="card-head">
                      <div>
                        <div className="card-title">Status lisensi</div>
                        <h2>{(license?.school_name ?? schoolForm.school_name) || 'Sekolah'}</h2>
                      </div>
                      <span className={`pill ${licenseTone(license?.state ?? 'UNLICENSED')}`}>
                        {license?.state ?? 'UNLICENSED'}
                      </span>
                    </div>
                    {licenseError && (
                      <div className="alert error mb-3" role="alert">
                        <div className="grow">{licenseError}</div>
                        <button type="button" className="btn btn-sm" onClick={() => void loadLicense()}>
                          Coba lagi
                        </button>
                      </div>
                    )}
                    {licenseLoading && !license ? (
                      <p className="card-sub">Memuat…</p>
                    ) : license ? (
                      <div className="stack">
                        <div className="between">
                          <span className="tiny">Tanda tangan Ed25519</span>
                          <span className="tiny mono">
                            {license.signature_verified ? 'Terverifikasi' : 'Tidak terverifikasi'}
                          </span>
                        </div>
                        <div className="between">
                          <span className="tiny">Fingerprint perangkat</span>
                          <span className="tiny mono">
                            {license.fingerprint_matched ? 'Cocok' : 'Tidak cocok'}
                          </span>
                        </div>
                        <div className="between">
                          <span className="tiny">Berlaku sampai</span>
                          <span className="tiny mono">
                            {license.expires_at ? formatDateId(license.expires_at) : '—'}
                          </span>
                        </div>
                        <div className="between">
                          <span className="tiny">Masa tenggang</span>
                          <span className="tiny mono">
                            {license.grace_days_remaining !== null
                              ? `${license.grace_days_remaining} hari tersisa`
                              : `${license.grace_days} hari`}
                          </span>
                        </div>
                        <div className="between">
                          <span className="tiny">Kuota siswa</span>
                          <span className="tiny mono">{license.max_students}</span>
                        </div>
                        {license.clock_rollback_detected && (
                          <div className="alert error">
                            <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                            <div>
                              <strong>Jam sistem mundur</strong>
                              Perangkat terdeteksi mundur lebih dari batas toleransi. Masa tenggang
                              tidak diperpanjang otomatis.
                            </div>
                          </div>
                        )}
                      </div>
                    ) : null}

                    {license?.state === 'READ_ONLY' && (
                      <div className="alert error mt-3">
                        <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                        <div>
                          <strong>Mode baca saja</strong>
                          Lisensi kedaluwarsa dan masa tenggang selesai. Perubahan konfigurasi
                          diblokir; aktivasi lisensi baru tetap dapat dilakukan.
                        </div>
                      </div>
                    )}
                    {license?.state === 'GRACE' && (
                      <div className="alert warn mt-3">
                        <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                        <div>
                          <strong>Masa tenggang</strong>
                          {license.grace_days_remaining ?? 0} hari tersisa sebelum mode baca saja.
                          Segera ajukan perpanjangan lisensi.
                        </div>
                      </div>
                    )}

                    <div className="hr" />
                    <div className="field">
                      <label htmlFor="hardware-fingerprint">Fingerprint perangkat</label>
                      <input
                        id="hardware-fingerprint"
                        className="input mono"
                        readOnly
                        value={license?.hardware_fingerprint ?? ''}
                      />
                    </div>
                    <div className="row mt-2">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          if (!license) return
                          void navigator.clipboard
                            .writeText(license.hardware_fingerprint)
                            .then(() => setFingerprintCopied(true))
                            .catch(() => setFingerprintCopied(false))
                        }}
                      >
                        <Copy aria-hidden="true" />
                        {fingerprintCopied ? 'Tersalin' : 'Salin fingerprint'}
                      </button>
                      <span className="text-xs text-[var(--muted-strong)]">
                        Kirim fingerprint ke vendor saat meminta lisensi.
                      </span>
                    </div>
                  </section>

                  <section className="card span-6">
                    <div className="card-head">
                      <div>
                        <div className="card-title">Aktivasi lisensi</div>
                        <h2>Offline Ed25519</h2>
                        <p className="card-sub">
                          Lisensi ditandatangani vendor dan diverifikasi tanpa jaringan.
                        </p>
                      </div>
                      <FileKey2 aria-hidden="true" className="size-5 text-[var(--muted-strong)]" />
                    </div>
                    <form onSubmit={(event) => void handleActivateLicense(event)} noValidate>
                      <div className="filter-chips mb-3" role="group" aria-label="Metode aktivasi">
                        <button
                          type="button"
                          className={`chip ${activationMode === 'file' ? 'active' : ''}`}
                          aria-pressed={activationMode === 'file'}
                          onClick={() => setActivationMode('file')}
                        >
                          Berkas lisensi
                        </button>
                        <button
                          type="button"
                          className={`chip ${activationMode === 'payload' ? 'active' : ''}`}
                          aria-pressed={activationMode === 'payload'}
                          onClick={() => setActivationMode('payload')}
                        >
                          Tempel payload
                        </button>
                      </div>

                      {activationMode === 'file' ? (
                        <div className="field">
                          <label htmlFor="license-file">Berkas .lic</label>
                          <input
                            id="license-file"
                            className="input"
                            type="file"
                            accept=".lic,.txt,application/json,text/plain"
                            onChange={(event) => setLicenseFile(event.target.files?.[0] ?? null)}
                          />
                          <span className="text-xs text-[var(--muted-strong)]">
                            Tidak diunggah ke internet; dibaca oleh server lokal.
                          </span>
                        </div>
                      ) : (
                        <div className="field">
                          <label htmlFor="license-key">Payload bertanda tangan</label>
                          <textarea
                            id="license-key"
                            className="textarea mono"
                            value={licenseKey}
                            onChange={(event) => setLicenseKey(event.target.value)}
                            placeholder="Base64 payload lisensi dari vendor"
                          />
                        </div>
                      )}

                      {activationError && (
                        <div className="alert error mt-3" role="alert">
                          <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                          <div>{activationError}</div>
                        </div>
                      )}
                      <div aria-live="polite" className="sr-only">
                        {activationMessage ?? ''}
                      </div>
                      {activationMessage && (
                        <div className="alert info mt-3">
                          <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
                          <div>{activationMessage}</div>
                        </div>
                      )}
                      <div className="row mt-4">
                        <button type="submit" className="btn btn-primary" disabled={activating}>
                          <Upload aria-hidden="true" />
                          {activating ? 'Memverifikasi…' : 'Aktifkan lisensi'}
                        </button>
                      </div>
                    </form>
                  </section>
                </div>
              </section>
            )}

            {tab === 'backup' && canBackup && (
              <section
                role="tabpanel"
                id="settings-panel-backup"
                aria-labelledby="settings-tab-backup"
                className="card mt-4"
              >
                <div className="card-head">
                  <div>
                    <div className="card-title">Backup dan pemulihan</div>
                    <h2>Snapshot database</h2>
                    <p className="card-sub">
                      Snapshot disimpan di server sekolah. Setiap restore memerlukan konfirmasi
                      tertulis dan dicatat di audit.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void handleCreateBackup()}
                    disabled={creatingBackup}
                  >
                    <Database aria-hidden="true" />
                    {creatingBackup ? 'Menyiapkan…' : 'Backup sekarang'}
                  </button>
                </div>

                {lastDrill && (
                  <p className="card-sub mb-3">
                    Restore terverifikasi terakhir: {lastDrill.filename} pada{' '}
                    {formatDateId(lastDrill.verified_at)} {formatTimeWib(lastDrill.verified_at)}.
                  </p>
                )}

                {backupsError && (
                  <div className="alert error mb-3" role="alert">
                    <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                    <div className="grow">{backupsError}</div>
                    <button type="button" className="btn btn-sm" onClick={() => void loadBackups()}>
                      Coba lagi
                    </button>
                  </div>
                )}
                <div aria-live="polite" className="sr-only">
                  {backupMessage ?? ''}
                </div>
                {backupMessage && (
                  <div className="alert info mb-3">
                    <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
                    <div>{backupMessage}</div>
                  </div>
                )}

                {backupsLoading && backups.length === 0 ? (
                  <p className="card-sub">Memuat…</p>
                ) : backups.length === 0 ? (
                  <p className="card-sub">
                    Belum ada backup. Buat snapshot pertama sebelum melakukan perubahan besar.
                  </p>
                ) : (
                  <div className="table-scroll">
                    <table className="table responsive-table">
                      <thead>
                        <tr>
                          <th>Berkas</th>
                          <th>Dibuat</th>
                          <th className="num">Ukuran</th>
                          <th>Checksum</th>
                          <th>Restore terakhir</th>
                          <th style={{ textAlign: 'right' }}>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {backups.map((item) => (
                          <tr key={item.filename}>
                            <td data-label="Berkas" className="cell-primary">
                              <span className="cell-name">{item.filename}</span>
                              <span className="cell-sub">{item.format}</span>
                            </td>
                            <td data-label="Dibuat">
                              {formatDateId(item.created_at)} · {formatTimeWib(item.created_at)}
                            </td>
                            <td data-label="Ukuran" className="num">
                              {formatBytes(item.size_bytes)}
                            </td>
                            <td data-label="Checksum" className="mono max-w-[180px] truncate" title={item.sha256}>
                              {item.sha256.slice(0, 16)}…
                            </td>
                            <td data-label="Restore terakhir">
                              {item.last_restore_drill
                                ? `${formatDateId(item.last_restore_drill.verified_at)}`
                                : '—'}
                            </td>
                            <td className="actions-cell" data-label="Aksi">
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => void handleVerifyBackup(item)}
                                  disabled={verifyingFile === item.filename}
                                >
                                  <Download aria-hidden="true" />
                                  {verifyingFile === item.filename ? 'Memeriksa…' : 'Verifikasi'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-danger"
                                  onClick={() => {
                                    setRestoreTarget(item)
                                    setRestoreConfirmation('')
                                    setRestoreError(null)
                                  }}
                                >
                                  Restore
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {tab === 'audit' && canAudit && (
              <section
                role="tabpanel"
                id="settings-panel-audit"
                aria-labelledby="settings-tab-audit"
                className="mt-4"
              >
                <div className="bento">
                  <section className="table-wrap span-8">
                    <div className="card-head px-5 pt-4">
                      <div>
                        <div className="card-title">Log audit</div>
                        <h2>{auditTotal} peristiwa</h2>
                      </div>
                    </div>
                    <form
                      className="form-grid px-5 pb-3"
                      onSubmit={(event) => {
                        event.preventDefault()
                        setAuditQuery(auditFilters)
                        setAuditPage(1)
                      }}
                    >
                      <div className="field">
                        <label htmlFor="audit-action">Aksi</label>
                        <input
                          id="audit-action"
                          className="input mono"
                          value={auditFilters.action}
                          onChange={(event) =>
                            setAuditFilters({ ...auditFilters, action: event.target.value })
                          }
                          placeholder="device.created"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="audit-entity">Tipe entitas</label>
                        <input
                          id="audit-entity"
                          className="input mono"
                          value={auditFilters.entity_type}
                          onChange={(event) =>
                            setAuditFilters({ ...auditFilters, entity_type: event.target.value })
                          }
                          placeholder="device"
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="audit-from">Dari tanggal</label>
                        <input
                          id="audit-from"
                          className="input"
                          type="date"
                          value={auditFilters.from}
                          onChange={(event) =>
                            setAuditFilters({ ...auditFilters, from: event.target.value })
                          }
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="audit-to">Sampai tanggal</label>
                        <input
                          id="audit-to"
                          className="input"
                          type="date"
                          value={auditFilters.to}
                          onChange={(event) =>
                            setAuditFilters({ ...auditFilters, to: event.target.value })
                          }
                        />
                      </div>
                      <div className="row full">
                        <button type="submit" className="btn btn-sm" disabled={auditLoading}>
                          <History aria-hidden="true" />
                          Terapkan filter
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => {
                            setAuditFilters({ action: '', entity_type: '', from: '', to: '' })
                            setAuditQuery({ action: '', entity_type: '', from: '', to: '' })
                            setAuditPage(1)
                          }}
                        >
                          Reset
                        </button>
                      </div>
                    </form>

                    {auditError && (
                      <div className="alert error mx-5 mb-3" role="alert">
                        <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                        <div className="grow">{auditError}</div>
                        <button type="button" className="btn btn-sm" onClick={() => void loadAudit()}>
                          Coba lagi
                        </button>
                      </div>
                    )}

                    {auditLoading && auditRows.length === 0 ? (
                      <p className="card-sub px-5 pb-5">Memuat…</p>
                    ) : auditRows.length === 0 ? (
                      <p className="card-sub px-5 pb-5">Belum ada log pada filter ini.</p>
                    ) : (
                      <>
                        <div className="table-scroll">
                          <table className="table responsive-table">
                            <thead>
                              <tr>
                                <th>Waktu</th>
                                <th>Aktor</th>
                                <th>Aksi</th>
                                <th>Entitas</th>
                                <th>IP</th>
                              </tr>
                            </thead>
                            <tbody>
                              {auditRows.map((row) => (
                                <tr key={row.id}>
                                  <td data-label="Waktu" className="mono">
                                    {formatDateId(row.created_at)} · {formatTimeWib(row.created_at)}
                                  </td>
                                  <td data-label="Aktor">
                                    {row.actor_name ?? 'Sistem'}
                                    {row.actor_identity_number && (
                                      <span className="cell-sub mono">{row.actor_identity_number}</span>
                                    )}
                                  </td>
                                  <td data-label="Aksi" className="mono">
                                    {row.action}
                                  </td>
                                  <td data-label="Entitas">
                                    {row.entity_type ?? '—'}
                                    {row.entity_id && (
                                      <span className="cell-sub truncate">{row.entity_id}</span>
                                    )}
                                  </td>
                                  <td data-label="IP" className="mono">
                                    {row.ip ?? '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="between px-5 py-4">
                          <span className="text-xs text-[var(--muted-strong)]">
                            Halaman {auditPage} dari {auditLastPage}
                          </span>
                          <div className="row">
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setAuditPage((page) => Math.max(1, page - 1))}
                              disabled={auditPage <= 1 || auditLoading}
                            >
                              Sebelumnya
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() =>
                                setAuditPage((page) => Math.min(auditLastPage, page + 1))
                              }
                              disabled={auditPage >= auditLastPage || auditLoading}
                            >
                              Berikutnya
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </section>

                  {canSupport && (
                    <section className="card span-4">
                      <div className="card-head">
                        <div>
                          <div className="card-title">Sesi dukungan vendor</div>
                          <h2>Time-limited</h2>
                          <p className="card-sub">
                            Sesi dicatat di audit dan berakhir otomatis setelah 4 jam.
                          </p>
                        </div>
                      </div>
                      <form onSubmit={(event) => void handleSupportSession(event)} noValidate>
                        <div className="field">
                          <label htmlFor="support-reason">Alasan</label>
                          <textarea
                            id="support-reason"
                            className="textarea"
                            value={supportReason}
                            onChange={(event) => setSupportReason(event.target.value)}
                            required
                          />
                        </div>
                        <div className="field mt-3">
                          <label htmlFor="support-ticket">Referensi tiket (opsional)</label>
                          <input
                            id="support-ticket"
                            className="input mono"
                            value={supportTicket}
                            onChange={(event) => setSupportTicket(event.target.value)}
                          />
                        </div>
                        {supportError && (
                          <div className="alert error mt-3" role="alert">
                            <div>{supportError}</div>
                          </div>
                        )}
                        {supportResult && (
                          <div className="alert info mt-3">
                            <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
                            <div>
                              Sesi dukungan aktif sampai{' '}
                              {formatDateId(supportResult.expires_at)}{' '}
                              {formatTimeWib(supportResult.expires_at)}.
                            </div>
                          </div>
                        )}
                        <div className="row mt-4">
                          <button type="submit" className="btn" disabled={supportStarting}>
                            {supportStarting ? 'Membuka…' : 'Buka sesi dukungan'}
                          </button>
                        </div>
                      </form>
                    </section>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </TatapLayout>

      <Dialog
        open={restoreTarget !== null}
        title="Restore snapshot"
        description="Tindakan ini menimpa data aktif dan tercatat di audit."
        onClose={() => {
          setRestoreTarget(null)
          setRestoreConfirmation('')
          setRestoreError(null)
        }}
        footer={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setRestoreTarget(null)
                setRestoreConfirmation('')
                setRestoreError(null)
              }}
              disabled={restoring}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void handleRestore()}
              disabled={restoring || restoreConfirmation !== 'RESTORE'}
            >
              {restoring ? 'Memulihkan…' : 'Restore data'}
            </button>
          </>
        }
      >
        {restoreTarget && (
          <div className="stack">
            <div className="alert warn">
              <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
              <div>
                <strong>{restoreTarget.filename}</strong>
                Dibuat {formatDateId(restoreTarget.created_at)} ·{' '}
                {formatBytes(restoreTarget.size_bytes)}. Pastikan snapshot sudah terverifikasi.
              </div>
            </div>
            <div className="field">
              <label htmlFor="restore-confirmation">
                Ketik RESTORE untuk melanjutkan
              </label>
              <input
                id="restore-confirmation"
                className="input mono"
                value={restoreConfirmation}
                onChange={(event) => setRestoreConfirmation(event.target.value)}
                autoComplete="off"
              />
            </div>
            {restoreError && (
              <div className="alert error" role="alert">
                <div>{restoreError}</div>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </>
  )
}
