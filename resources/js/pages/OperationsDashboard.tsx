import { Head, Link, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  MonitorSmartphone,
  RefreshCw,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatDateId, formatTimeWib } from '../lib/api'
import { type NavItemId, resolveNavigation } from '../lib/navigation'
import type { SharedPageProps } from '../types/tatap'

interface DeviceRow {
  id: string
  code: string
  name: string
  location: string | null
  is_active: boolean
  last_seen_at: string | null
}

interface OperationsData {
  date: string
  devices: {
    total: number
    active: number
    inactive: number
    online_recently: number
    list: DeviceRow[]
  }
  gate_activity_today: {
    total_scans: number
    offline_synced_count: number
    provisional_count: number
    rejected_attempts_count: number
  }
  outbox: { PENDING: number; SENT: number; FAILED: number }
  enrollment: {
    total_active_students: number
    enrolled_students: number
    progress_pct: number
    pending_reviews: number
  }
  license: {
    status: string
    expires_at: string | null
    grace_days: number
    grace_started_at: string | null
    max_students: number
    active_students: number
  }
  data_health: {
    total_issues: number
    breakdown: {
      students_without_classroom: number
      students_without_guardian: number
      students_without_face: number
      students_without_biometric_consent: number
      classrooms_without_homeroom: number
    }
  }
  generated_at: string
}

interface QuickAction {
  href: string
  label: string
  description: string
  permissions: string[]
  navId?: NavItemId
}

const QUICK_ACTIONS: QuickAction[] = [
  {
    href: '/app/operations/notifications',
    label: 'Notifikasi WhatsApp',
    description: 'Template, outbox, dan status gateway',
    permissions: ['notification.manage'],
  },
  {
    href: '/app/devices',
    label: 'Perangkat kiosk',
    description: 'Pasangkan dan cabut kiosk gerbang',
    permissions: ['device.view', 'device.manage'],
    navId: 'devices',
  },
  {
    href: '/app/gate',
    label: 'Monitor gerbang',
    description: 'Scan masuk dan keterlambatan hari ini',
    permissions: ['gate.monitor'],
    navId: 'gate',
  },
  {
    href: '/app/enrollment',
    label: 'Biometrik',
    description: 'Cakupan wajah dan tinjauan pendaftaran',
    permissions: ['enrollment.view', 'enrollment.manage'],
    navId: 'enrollment',
  },
  {
    href: '/app/reports',
    label: 'Rekap kehadiran',
    description: 'Ekspor e-Rapor dan rekap semester',
    permissions: ['report.export'],
    navId: 'reports',
  },
  {
    href: '/app/master/impor',
    label: 'Impor Dapodik',
    description: 'Muat siswa, guru, dan rombel dari Excel',
    permissions: ['master.import'],
    navId: 'master',
  },
  {
    href: '/app/settings',
    label: 'Pengaturan',
    description: 'Lisensi, backup, dan audit',
    permissions: ['school.settings', 'license.manage', 'backup.manage', 'audit.view'],
    navId: 'settings',
  },
  {
    href: '/app/dashboard',
    label: 'Dashboard eksekutif',
    description: 'Ringkasan kehadiran seluruh sekolah',
    permissions: ['dashboard.executive'],
    navId: 'dashboard',
  },
]

function licenseLabel(status: string): string {
  if (status === 'VALID') return 'Aktif'
  if (status === 'GRACE') return 'Masa tenggang'
  if (status === 'READ_ONLY') return 'Baca saja'
  return 'Belum terpasang'
}

export default function OperationsDashboard() {
  const { auth, nav } = usePage<SharedPageProps>().props
  const [data, setData] = useState<OperationsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const res = await apiRequest<{ data: OperationsData }>('/api/v1/dashboard/operations')
      setData(res.data)
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Gagal memuat dashboard operasional.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const permissions = new Set(auth.user?.permissions ?? [])
  const navIds = new Set(resolveNavigation(nav ?? []).map((item) => item.id))
  const actions = QUICK_ACTIONS.filter(
    (action) =>
      action.permissions.some((permission) => permissions.has(permission)) && (action.navId === undefined || navIds.has(action.navId))
  )

  return (
    <>
      <Head title="Dashboard Operasional" />
      <TatapLayout active="operations">
        <div className="page-head">
          <div>
            <div className="kicker">
              <MonitorSmartphone aria-hidden="true" className="size-4" />
              {data ? formatDateId(data.date) : 'Operasional harian'}
            </div>
            <h1>Kesiapan sistem sekolah</h1>
            <p>
              Status perangkat, gerbang, antrean notifikasi, dan kesehatan data pada server sekolah.
              {data && <> Diperbarui {formatTimeWib(data.generated_at)} WIB.</>}
            </p>
          </div>
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => void loadDashboard()}
              disabled={loading}
            >
              <RefreshCw aria-hidden="true" className={loading ? 'animate-spin' : ''} />
              Muat ulang
            </button>
          </div>
        </div>

        <div aria-live="polite" className="sr-only">
          {loading ? 'Memuat dashboard operasional' : errorMessage ?? 'Dashboard siap'}
        </div>

        {loading && !data && (
          <section className="card span-12">
            <div className="card-title">Memuat…</div>
            <p className="card-sub">Mengambil status operasional dari server sekolah.</p>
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
              <div className="card-title">Perangkat aktif</div>
              <div className="kpi">
                {data.devices.active}
                <span className="text-sm font-semibold text-[var(--muted-strong)]">
                  {' '}
                  / {data.devices.total}
                </span>
              </div>
              <div className="delta good">{data.devices.online_recently} terhubung 15 menit terakhir</div>
              <div className="card-sub">
                {data.devices.inactive > 0
                  ? `${data.devices.inactive} perangkat dicabut atau nonaktif`
                  : 'Semua perangkat terdaftar aktif'}
              </div>
            </section>

            <section className="card span-3">
              <div className="card-title">Scan gerbang hari ini</div>
              <div className="kpi">{data.gate_activity_today.total_scans}</div>
              <div className="delta">
                {data.gate_activity_today.offline_synced_count} tersinkron offline ·{' '}
                {data.gate_activity_today.provisional_count} sementara
              </div>
              <div className="card-sub">
                {data.gate_activity_today.rejected_attempts_count} percobaan scan ditolak.
              </div>
            </section>

            <section className="card span-3">
              <div className="card-title">Antrean notifikasi</div>
              <div className="kpi">{data.outbox.PENDING}</div>
              <div className={`delta ${data.outbox.FAILED > 0 ? 'bad' : 'good'}`}>
                {data.outbox.FAILED > 0
                  ? `${data.outbox.FAILED} gagal perlu diulang`
                  : 'Tidak ada pengiriman gagal'}
              </div>
              <div className="card-sub">{data.outbox.SENT} pesan sudah terkirim.</div>
            </section>

            <section className="card span-3">
              <div className="card-title">Cakupan biometrik</div>
              <div className="kpi">{data.enrollment.progress_pct}%</div>
              <div className="delta">
                {data.enrollment.enrolled_students} dari {data.enrollment.total_active_students} siswa
              </div>
              <div className="card-sub">{data.enrollment.pending_reviews} pendaftaran menunggu tinjauan.</div>
            </section>

            <section className="card span-4">
              <div className="card-head">
                <div>
                  <div className="card-title">Aksi cepat</div>
                  <h2>Sesuai izin akun</h2>
                </div>
              </div>
              {actions.length === 0 ? (
                <p className="card-sub">Tidak ada permukaan operasional yang tersedia untuk akun ini.</p>
              ) : (
                <div className="stack">
                  {actions.map((action) => (
                    <Link key={action.href} href={action.href} className="flex items-center gap-3 py-2 no-underline">
                      <div className="grow">
                        <div className="cell-name">{action.label}</div>
                        <div className="cell-sub">{action.description}</div>
                      </div>
                      <ArrowUpRight aria-hidden="true" className="size-4 text-[var(--muted-strong)]" />
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section className="card span-8">
              <div className="card-head">
                <div>
                  <div className="card-title">Status perangkat</div>
                  <h2>Kiosk terdaftar</h2>
                </div>
                <Link href="/app/devices" className="card-link">
                  Kelola perangkat
                </Link>
              </div>
              {data.devices.list.length === 0 ? (
                <p className="card-sub">Belum ada perangkat kiosk yang terdaftar.</p>
              ) : (
                <div className="table-scroll">
                  <table className="table responsive-table">
                    <thead>
                      <tr>
                        <th>Perangkat</th>
                        <th>Lokasi</th>
                        <th>Terakhir terlihat</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.devices.list.map((device) => (
                        <tr key={device.id}>
                          <td data-label="Perangkat" className="cell-primary">
                            <span className="cell-name">{device.name}</span>
                            <span className="cell-sub mono block">{device.code}</span>
                          </td>
                          <td data-label="Lokasi">{device.location ?? '—'}</td>
                          <td data-label="Terakhir terlihat">
                            {device.last_seen_at ? formatTimeWib(device.last_seen_at) : 'Belum pernah'}
                          </td>
                          <td data-label="Status">
                            <span className={`pill ${device.is_active ? 'hadir' : 'offline'}`}>
                              {device.is_active ? 'Aktif' : 'Dicabut'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="card span-4">
              <div className="card-head">
                <div>
                  <div className="card-title">Lisensi</div>
                  <h2>{licenseLabel(data.license.status)}</h2>
                </div>
                <span className={`pill ${data.license.status === 'VALID' ? 'hadir' : 'late'}`}>
                  {data.license.status}
                </span>
              </div>
              <div className="stack">
                <div className="flex items-center gap-3 py-2">
                  <div className="grow">
                    <div className="cell-name">Masa berlaku</div>
                    <div className="cell-sub">
                      {data.license.expires_at
                        ? formatDateId(data.license.expires_at)
                        : 'Tidak tercatat'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 py-2">
                  <div className="grow">
                    <div className="cell-name">Kuota siswa</div>
                    <div className="cell-sub">
                      {data.license.active_students} dari {data.license.max_students}
                    </div>
                  </div>
                </div>
              </div>
              {navIds.has('settings') && (
                <div className="row mt-4">
                  <Link href="/app/settings?tab=lisensi" className="btn btn-sm">
                    Buka lisensi
                  </Link>
                </div>
              )}
            </section>

            <section className="card span-6">
              <div className="card-head">
                <div>
                  <div className="card-title">Kesehatan data</div>
                  <h2>{data.data_health.total_issues} temuan</h2>
                </div>
                <span className={`pill ${data.data_health.total_issues > 0 ? 'late' : 'hadir'}`}>
                  {data.data_health.total_issues > 0 ? 'Perlu perbaikan' : 'Bersih'}
                </span>
              </div>
              {data.data_health.total_issues === 0 ? (
                <p className="card-sub">Tidak ada data siswa atau rombel yang perlu dilengkapi.</p>
              ) : (
                <div className="stack">
                  <div className="between">
                    <span className="tiny">Siswa tanpa rombel</span>
                    <span className="mono tiny">{data.data_health.breakdown.students_without_classroom}</span>
                  </div>
                  <div className="between">
                    <span className="tiny">Siswa tanpa wali terdaftar</span>
                    <span className="mono tiny">{data.data_health.breakdown.students_without_guardian}</span>
                  </div>
                  <div className="between">
                    <span className="tiny">Siswa tanpa wajah terdaftar</span>
                    <span className="mono tiny">{data.data_health.breakdown.students_without_face}</span>
                  </div>
                  <div className="between">
                    <span className="tiny">Siswa tanpa persetujuan biometrik</span>
                    <span className="mono tiny">
                      {data.data_health.breakdown.students_without_biometric_consent}
                    </span>
                  </div>
                  <div className="between">
                    <span className="tiny">Rombel tanpa wali kelas</span>
                    <span className="mono tiny">{data.data_health.breakdown.classrooms_without_homeroom}</span>
                  </div>
                </div>
              )}
            </section>

            <section className="card span-6">
              <div className="card-head">
                <div>
                  <div className="card-title">Antrean tindakan</div>
                  <h2>Notifikasi dan tinjauan</h2>
                </div>
                <Bell aria-hidden="true" className="size-5 text-[var(--muted-strong)]" />
              </div>
              <div className="stack">
                <div className="flex items-center gap-3 py-2">
                  <div className="grow">
                    <div className="cell-name">Outbox menunggu</div>
                    <div className="cell-sub">Pesan yang belum diproses gateway</div>
                  </div>
                  <span className="pill pending">{data.outbox.PENDING}</span>
                </div>
                <div className="flex items-center gap-3 py-2">
                  <div className="grow">
                    <div className="cell-name">Outbox gagal</div>
                    <div className="cell-sub">Dapat diulang dari ruang notifikasi</div>
                  </div>
                  <span className={`pill ${data.outbox.FAILED > 0 ? 'failed' : 'hadir'}`}>
                    {data.outbox.FAILED}
                  </span>
                </div>
                <div className="flex items-center gap-3 py-2">
                  <div className="grow">
                    <div className="cell-name">Tinjauan pendaftaran wajah</div>
                    <div className="cell-sub">Menunggu keputusan operator</div>
                  </div>
                  <span className="pill pending">{data.enrollment.pending_reviews}</span>
                </div>
              </div>
              <div className="row mt-4">
                {permissions.has('notification.manage') && (
                  <Link href="/app/operations/notifications" className="btn btn-sm">
                    Buka notifikasi
                  </Link>
                )}
                {navIds.has('enrollment') && (
                  <Link href="/app/enrollment" className="btn btn-sm">
                    Tinjau biometrik
                  </Link>
                )}
              </div>
            </section>
          </div>
        )}
      </TatapLayout>
    </>
  )
}
