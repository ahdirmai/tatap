import { Head, router, usePage } from '@inertiajs/react'
import { AlertTriangle, Eye, EyeOff, Lock, ShieldAlert, UserRound } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { ApiClientError, apiRequest } from '../lib/api'
import { TatapBrandMark } from '../components/TatapBrandMark'
import type { SharedPageProps } from '../types/tatap'

export default function Login() {
  const { school, license, csrf_token } = usePage<SharedPageProps>().props
  const [identityNumber, setIdentityNumber] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const schoolDisplayName = school?.school_name || 'TATAP Smart School'
  const actualSchoolName = school?.actual_school_name || schoolDisplayName

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErrorMessage(null)

    const trimmedIdentity = identityNumber.trim()
    if (!trimmedIdentity || !password) {
      setErrorMessage('Nomor identitas (NIP/NISN) dan kata sandi wajib diisi.')
      return
    }

    setSubmitting(true)
    try {
      await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        body: {
          identity_number: trimmedIdentity,
          password,
        },
        headers: csrf_token ? { 'X-CSRF-TOKEN': csrf_token } : undefined,
      })

      router.visit('/app')
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('Tidak dapat terhubung ke server. Periksa jaringan lokal sekolah.')
      }
      setSubmitting(false)
    }
  }

  return (
    <>
      <Head title="Masuk" />
      <div className="login-shell">
        <aside className="login-brand">
          <div className="login-logo">
            <TatapBrandMark logoPath={school?.logo_path} size={40} />
            <div>
              <div className="text-base font-bold tracking-tight text-[var(--ink)]">TATAP</div>
              <div className="text-xs font-medium text-[var(--muted-strong)]">{schoolDisplayName}</div>
            </div>
          </div>

          <div className="login-quote my-10">
            <h1>Sekali tatap, hadir tercatat.</h1>
            <p>
              Kehadiran gerbang biometrik, presensi jam pelajaran, perizinan, dan tindak lanjut
              kedisiplinan dalam satu sistem terintegrasi di server lokal sekolah.
            </p>
          </div>

          <div className="login-meta">
            {school?.npsn && <span className="mono">NPSN {school.npsn}</span>}
            <span>{actualSchoolName}</span>
            {school?.timezone && <span>Zona {school.timezone}</span>}
            {school?.gate_open_time && school?.late_after_time && (
              <span className="mono">
                Gerbang {school.gate_open_time.slice(0, 5)} · Batas {school.late_after_time.slice(0, 5)}
              </span>
            )}
          </div>
        </aside>

        <section className="login-panel">
          <div className="login-card card">
            <div className="mb-6">
              <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-semibold text-[var(--muted-strong)]">
                <Lock className="size-3.5" strokeWidth={1.75} />
                <span>Akses Staf &amp; Siswa</span>
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-[var(--ink)]">Masuk ke TATAP</h2>
              <p className="mt-1.5 text-sm text-[var(--muted-strong)]">
                Gunakan NIP, NISN, atau nomor identitas sekolah Anda. Orang tua tidak perlu masuk di
                halaman ini—cukup buka Magic Link dari WhatsApp resmi sekolah.
              </p>
            </div>

            {license && (license.state === 'GRACE' || license.state === 'READ_ONLY') && (
              <div className={`alert mb-4 ${license.state === 'READ_ONLY' ? 'error' : 'warn'}`}>
                <ShieldAlert className="size-5 shrink-0" strokeWidth={1.75} />
                <div>
                  <strong>
                    {license.state === 'READ_ONLY'
                      ? 'Mode Baca Saja Aktif'
                      : `Masa Tenggang Lisensi (${license.grace_days_remaining ?? 0} hari tersisa)`}
                  </strong>
                  <span>
                    Presensi gerbang tetap beroperasi. Masuk sebagai administrator untuk memperbarui
                    lisensi di menu Pengaturan.
                  </span>
                </div>
              </div>
            )}

            {errorMessage && (
              <div className="alert error mb-4" role="alert">
                <AlertTriangle className="size-5 shrink-0" strokeWidth={1.75} />
                <div>
                  <strong>Gagal masuk</strong>
                  <span>{errorMessage}</span>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="stack">
              <div className="field">
                <label htmlFor="identity_number">Nomor Identitas (NIP / NISN)</label>
                <div className="relative">
                  <input
                    id="identity_number"
                    name="identity_number"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    required
                    disabled={submitting}
                    value={identityNumber}
                    onChange={(e) => setIdentityNumber(e.target.value)}
                    placeholder="Masukkan NIP atau NISN"
                    className="input pr-10 mono"
                  />
                  <UserRound
                    className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="password">Kata Sandi</label>
                <div className="relative">
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    disabled={submitting}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="input pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-[var(--muted-strong)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="size-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary btn-block mt-2"
              >
                {submitting ? 'Memeriksa kredensial...' : 'Masuk'}
              </button>
            </form>

            <hr className="hr" />

            <p className="tiny muted text-center">
              Lupa kata sandi atau akun terkunci? Hubungi Operator Tata Usaha sekolah untuk reset
              kredensial.
            </p>
          </div>
        </section>
      </div>
    </>
  )
}
