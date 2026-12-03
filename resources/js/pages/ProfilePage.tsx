import { Head, router, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Phone,
  RefreshCw,
  Save,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatDateId, formatInitials, formatTimeWib } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

interface ProfileData {
  id: string
  identity_number: string
  full_name: string
  photo_path: string | null
  phone_wa: string | null
  is_active: boolean
  last_login_at: string | null
  roles: string[]
  permissions: string[]
}

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin',
  kepala_sekolah: 'Kepala Sekolah',
  operator_tu: 'Operator TU',
  guru_piket: 'Guru Piket',
  guru_bk: 'Guru BK',
  wali_kelas: 'Wali Kelas',
  guru_mapel: 'Guru Mapel',
  satpam: 'Satpam',
  siswa: 'Siswa',
}

export default function ProfilePage() {
  const { auth, csrf_token } = usePage<SharedPageProps>().props
  const [profile, setProfile] = useState<ProfileData | null>(
    auth.user
      ? {
          id: auth.user.id,
          identity_number: auth.user.identity_number,
          full_name: auth.user.full_name,
          photo_path: auth.user.photo_path ?? null,
          phone_wa: auth.user.phone_wa ?? null,
          is_active: true,
          last_login_at: null,
          roles: auth.user.roles,
          permissions: auth.user.permissions,
        }
      : null
  )

  const [fullName, setFullName] = useState(auth.user?.full_name ?? '')
  const [phoneWa, setPhoneWa] = useState(auth.user?.phone_wa ?? '')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const loadProfile = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const res = await apiRequest<{ data: ProfileData }>('/api/v1/me')
      setProfile(res.data)
      setFullName(res.data.full_name)
      setPhoneWa(res.data.phone_wa ?? '')
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Gagal memuat profil akun.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadProfile()
  }, [loadProfile])

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    if (!fullName.trim()) {
      setErrorMessage('Nama lengkap wajib diisi.')
      return
    }

    setSaving(true)
    try {
      const res = await apiRequest<{ data: ProfileData }>('/api/v1/me', {
        method: 'PATCH',
        headers: csrf_token ? { 'X-CSRF-TOKEN': csrf_token } : undefined,
        body: {
          full_name: fullName.trim(),
          phone_wa: phoneWa.trim() || null,
        },
      })

      setProfile(res.data)
      setFullName(res.data.full_name)
      setPhoneWa(res.data.phone_wa ?? '')
      setSuccessMessage('Profil akun berhasil diperbarui.')
      router.reload({ only: ['auth'] })
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Gagal memperbarui profil.'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <TatapLayout active="profile">
      <Head title="Profil Akun" />

      <div className="page-head">
        <div>
          <div className="kicker">Akun Pengguna · F-32</div>
          <h1>Profil &amp; Hak Akses</h1>
          <p>
            Kelola nama tampilan dan nomor WhatsApp aktif Anda. Peran dan izin dikelola secara
            terpusat oleh Operator Tata Usaha.
          </p>
        </div>
        <div className="actions">
          <button
            type="button"
            onClick={() => void loadProfile()}
            disabled={loading}
            className="btn"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            Muat ulang
          </button>
        </div>
      </div>

      {errorMessage && (
        <div className="alert error mb-5" role="alert">
          <AlertTriangle className="size-5 shrink-0" strokeWidth={1.75} />
          <div>
            <strong>Terjadi kendala</strong>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {successMessage && (
        <div className="alert info mb-5" role="status">
          <CheckCircle2 className="size-5 shrink-0 text-[var(--on-sage)]" strokeWidth={1.75} />
          <div>
            <strong>Perubahan tersimpan</strong>
            <span>{successMessage}</span>
          </div>
        </div>
      )}

      {loading && !profile ? (
        <div className="bento">
          <div className="card span-5">
            <div className="h-44 animate-pulse rounded-2xl bg-slate-100" />
          </div>
          <div className="card span-7">
            <div className="h-44 animate-pulse rounded-2xl bg-slate-100" />
          </div>
        </div>
      ) : (
        <div className="bento">
          <section className="card span-5">
            <div className="card-head">
              <div>
                <div className="card-title">Identitas Akun</div>
                <h2 className="mt-0.5">{profile?.full_name ?? '—'}</h2>
              </div>
              <span className={`pill ${profile?.is_active ? 'active' : 'neutral'}`}>
                {profile?.is_active ? 'Aktif' : 'Nonaktif'}
              </span>
            </div>

            <div className="row mb-5 gap-4">
              <div className="avatar xl lime" aria-hidden="true">
                {formatInitials(profile?.full_name)}
              </div>
              <div className="min-w-0">
                <div className="tiny muted">Nomor Identitas (NIP / NISN)</div>
                <div className="mono text-lg font-bold tracking-tight">
                  {profile?.identity_number ?? '—'}
                </div>
                <div className="tiny muted mt-1">
                  Login terakhir:{' '}
                  {profile?.last_login_at
                    ? `${formatDateId(profile.last_login_at)}, ${formatTimeWib(profile.last_login_at)} WIB`
                    : 'Sesi saat ini'}
                </div>
              </div>
            </div>

            <hr className="hr" />

            <div>
              <div className="card-title mb-2 flex items-center gap-1.5">
                <ShieldCheck className="size-4" strokeWidth={1.75} />
                Peran Terdaftar
              </div>
              {profile && profile.roles.length > 0 ? (
                <div className="row">
                  {profile.roles.map((role) => (
                    <span key={role} className="pill info">
                      {ROLE_LABELS[role] ?? role}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="tiny muted">Belum ada peran yang ditetapkan.</p>
              )}
            </div>
          </section>

          <section className="card span-7">
            <div className="card-head">
              <div>
                <div className="card-title flex items-center gap-1.5">
                  <UserRound className="size-4" strokeWidth={1.75} />
                  Data Pribadi
                </div>
                <h2 className="mt-0.5">Perbarui Informasi Kontak</h2>
                <p className="card-sub">
                  Nomor WhatsApp digunakan untuk menerima pengingat sistem dan notifikasi operasional.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="stack">
              <div className="form-grid">
                <div className="field full">
                  <label htmlFor="profileIdentity">Nomor Identitas (tidak dapat diubah sendiri)</label>
                  <input
                    id="profileIdentity"
                    type="text"
                    readOnly
                    value={profile?.identity_number ?? ''}
                    className="input mono bg-[var(--surface-muted)] text-[var(--muted-strong)]"
                  />
                </div>

                <div className="field full">
                  <label htmlFor="profileFullName">Nama Lengkap</label>
                  <input
                    id="profileFullName"
                    type="text"
                    required
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nama lengkap sesuai data sekolah"
                    className="input"
                  />
                </div>

                <div className="field full">
                  <label htmlFor="profilePhoneWa">Nomor WhatsApp</label>
                  <div className="relative">
                    <input
                      id="profilePhoneWa"
                      type="tel"
                      maxLength={20}
                      value={phoneWa}
                      onChange={(e) => setPhoneWa(e.target.value)}
                      placeholder="Contoh: 081234567890 atau 6281234567890"
                      className="input mono pr-10"
                    />
                    <Phone
                      className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]"
                      strokeWidth={1.75}
                    />
                  </div>
                </div>
              </div>

              <div className="row mt-2">
                <button type="submit" disabled={saving} className="btn btn-primary">
                  <Save className="size-4" strokeWidth={1.75} />
                  {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </section>

          <section className="card span-12">
            <div className="card-head">
              <div>
                <div className="card-title flex items-center gap-1.5">
                  <KeyRound className="size-4" strokeWidth={1.75} />
                  Izin Akses Sesi (RBAC)
                </div>
                <h2 className="mt-0.5">
                  {profile?.permissions.length ?? 0} izin aktif untuk akun Anda
                </h2>
                <p className="card-sub">
                  Seluruh akses halaman dan API ditegakkan oleh server berdasarkan daftar izin ini.
                </p>
              </div>
            </div>

            {profile && profile.permissions.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {profile.permissions.map((perm) => (
                  <span key={perm} className="pill neutral mono">
                    {perm}
                  </span>
                ))}
              </div>
            ) : (
              <p className="tiny muted">Tidak ada izin khusus tercatat pada sesi ini.</p>
            )}
          </section>
        </div>
      )}
    </TatapLayout>
  )
}
