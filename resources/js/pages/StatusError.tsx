import { Head, Link, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  ArrowLeft,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  WifiOff,
} from 'lucide-react'
import type { SharedPageProps } from '../types/tatap'

interface StatusErrorProps {
  code?: number
  title?: string
  message?: string
}

const DEFAULT_META: Record<
  number,
  { title: string; message: string; tone: 'coral' | 'amber' | 'neutral' }
> = {
  401: {
    title: 'Sesi telah berakhir',
    message:
      'Anda perlu masuk kembali untuk melanjutkan aktivitas. Data yang sudah tersimpan tetap aman.',
    tone: 'amber',
  },
  403: {
    title: 'Akses ditolak',
    message:
      'Peran akun Anda tidak memiliki izin untuk membuka halaman ini. Hubungi Operator TU jika akses diperlukan.',
    tone: 'coral',
  },
  404: {
    title: 'Halaman tidak ditemukan',
    message:
      'Alamat yang Anda buka tidak tersedia atau telah dipindahkan. Periksa tautan lalu kembali ke beranda.',
    tone: 'neutral',
  },
  419: {
    title: 'Token sesi kedaluwarsa',
    message:
      'Muat ulang halaman agar token keamanan CSRF diperbarui secara otomatis sebelum mengirim formulir kembali.',
    tone: 'amber',
  },
  429: {
    title: 'Terlalu banyak permintaan',
    message: 'Sistem membatasi percobaan sementara demi keamanan. Tunggu beberapa saat lalu coba lagi.',
    tone: 'amber',
  },
  500: {
    title: 'Terjadi gangguan pada server',
    message:
      'Permintaan belum dapat diselesaikan. Data yang sudah tercatat tidak berubah—silakan muat ulang dalam beberapa saat.',
    tone: 'coral',
  },
  503: {
    title: 'Layanan sedang pemeliharaan',
    message:
      'Server sedang diperbarui atau tidak dapat dijangkau sementara. Operasional gerbang tetap berjalan dengan antrean offline.',
    tone: 'amber',
  },
}

export default function StatusError({ code = 404, title, message }: StatusErrorProps) {
  const { auth, school } = usePage<SharedPageProps>().props
  const fallback = DEFAULT_META[code] ?? DEFAULT_META[404]!
  const resolvedTitle = title && title.trim() !== '' ? title : fallback.title
  const resolvedMessage = message && message.trim() !== '' ? message : fallback.message

  const renderIcon = () => {
    if (code === 403 || code === 401) return <Lock className="size-7" strokeWidth={1.75} />
    if (code === 404) return <Search className="size-7" strokeWidth={1.75} />
    if (code === 503) return <WifiOff className="size-7" strokeWidth={1.75} />
    if (code === 419 || code === 429) return <ShieldAlert className="size-7" strokeWidth={1.75} />
    return <AlertTriangle className="size-7" strokeWidth={1.75} />
  }

  const iconToneClass =
    fallback.tone === 'coral'
      ? 'bg-[var(--coral)] text-[var(--on-coral)]'
      : fallback.tone === 'amber'
        ? 'bg-[var(--amber)] text-[var(--on-amber)]'
        : 'bg-[var(--surface-muted)] text-[var(--ink)]'

  const homeHref = auth?.user ? '/app' : '/login'

  return (
    <>
      <Head title={`${code} · ${resolvedTitle}`} />
      <div className="bento-mesh flex min-h-dvh flex-col items-center justify-center bg-[var(--canvas)] px-4 py-12 text-[var(--ink)]">
        <div className="mb-6 flex items-center gap-2.5 text-sm font-bold tracking-tight">
          <span className="inline-grid size-8 place-items-center rounded-xl bg-[var(--ink)] text-xs font-extrabold text-[var(--lime-strong)]">
            TT
          </span>
          <span>{school?.school_name ?? 'TATAP Smart School'}</span>
        </div>

        <section className="card w-full max-w-[640px] px-8 py-12 text-center">
          <div
            className={`mx-auto mb-5 grid size-16 place-items-center rounded-2xl border border-[var(--line)] ${iconToneClass}`}
            aria-hidden="true"
          >
            {renderIcon()}
          </div>

          <div className="kpi mb-2 text-[var(--ink)]">{code}</div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)]">{resolvedTitle}</h1>
          <p className="mx-auto mt-3 max-w-[460px] text-sm leading-relaxed text-[var(--muted-strong)]">
            {resolvedMessage}
          </p>

          <div className="row mt-8 justify-center">
            <Link href={homeHref} className="btn btn-primary">
              <ArrowLeft className="size-4" strokeWidth={1.75} />
              Kembali ke Beranda
            </Link>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn"
            >
              <RefreshCw className="size-4" strokeWidth={1.75} />
              Muat Ulang
            </button>
          </div>
        </section>
      </div>
    </>
  )
}
