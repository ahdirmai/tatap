import { AlertTriangle, Inbox, RefreshCw, X, type LucideIcon } from 'lucide-react'
import { type ReactNode, useEffect, useId, useState } from 'react'
import { ApiClientError, apiRequest } from '../../lib/api'

export function PageHead({
  kicker,
  title,
  sub,
  actions,
}: {
  kicker: string
  title: string
  sub?: string
  actions?: ReactNode
}) {
  return (
    <div className="page-head">
      <div>
        <div className="kicker">{kicker}</div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  )
}

export function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiClientError ? err.message : fallback
}

export function errorCode(err: unknown): string | null {
  return err instanceof ApiClientError ? err.code : null
}

export function LoadingState({ label = 'Memuat…' }: { label?: string }) {
  return (
    <div className="card" role="status" aria-live="polite">
      <div className="flex items-center gap-3 text-sm text-[var(--muted-strong)]">
        <span className="size-4 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--ink)]" />
        {label}
      </div>
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="alert error" role="alert">
      <AlertTriangle className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <div className="grow">
        <strong>Gagal memuat</strong>
        <span>{message} — coba lagi.</span>
      </div>
      {onRetry && (
        <button type="button" className="btn btn-sm" onClick={onRetry}>
          <RefreshCw className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          Coba lagi
        </button>
      )}
    </div>
  )
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  children,
}: {
  icon?: LucideIcon
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <div className="px-6 py-12 text-center" role="status">
      <div className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-[var(--surface-muted)] text-[var(--muted-strong)]">
        <Icon className="size-5" strokeWidth={1.6} aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold text-[var(--ink)]">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-md text-xs text-[var(--muted-strong)]">{description}</p>}
      {children && <div className="mt-3">{children}</div>}
    </div>
  )
}

export function InlineAlert({
  tone = 'error',
  live = false,
  children,
}: {
  tone?: 'error' | 'warn' | 'info'
  live?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={`alert ${tone}`}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={live ? 'polite' : undefined}
    >
      {children}
    </div>
  )
}

const TONES: Record<string, string> = {
  hadir: 'hadir',
  approved: 'hadir',
  active: 'hadir',
  returned: 'hadir',
  on_time: 'hadir',
  valid: 'hadir',
  late: 'late',
  terlambat: 'late',
  pending: 'late',
  izin: 'late',
  sakit: 'late',
  grace: 'late',
  warning: 'late',
  high: 'late',
  provisional: 'late',
  early_leave: 'info',
  normal_leave: 'neutral',
  alpha: 'alpha',
  bolos_jp: 'alpha',
  rejected: 'alpha',
  expired: 'alpha',
  revoked: 'alpha',
  critical: 'alpha',
  failed: 'alpha',
  conflict: 'alpha',
  dispensasi: 'info',
  info: 'info',
  neutral: 'neutral',
  offline: 'neutral',
}

export function statusTone(status: string): string {
  return TONES[status.toLowerCase()] ?? 'neutral'
}

export function Pill({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`pill ${tone}`}>{children}</span>
}

export function Modal({
  open,
  onClose,
  title,
  sub,
  children,
  footer,
  wide = false,
}: {
  open: boolean
  onClose: () => void
  title: string
  sub?: string
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex p-4" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button
        type="button"
        className="absolute inset-0 bg-[rgba(15,23,42,0.45)]"
        aria-label="Tutup dialog"
        onClick={onClose}
      />
      <div
        className={`card relative m-auto max-h-[90dvh] w-full overflow-y-auto ${
          wide ? 'max-w-4xl' : 'max-w-xl'
        }`}
      >
        <div className="card-head">
          <div>
            <h2 id={titleId}>{title}</h2>
            {sub && <p className="card-sub">{sub}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">
            <X aria-hidden="true" strokeWidth={1.75} />
          </button>
        </div>
        <div>{children}</div>
        {footer && <div className="mt-5 flex flex-wrap items-center justify-end gap-2">{footer}</div>}
      </div>
    </div>
  )
}

export function Drawer({
  open,
  onClose,
  title,
  sub,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  sub?: string
  children: ReactNode
}) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button
        type="button"
        className="absolute inset-0 bg-[rgba(15,23,42,0.45)]"
        aria-label="Tutup panel"
        onClick={onClose}
      />
      <aside className="absolute right-0 top-0 h-dvh w-full overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-6 shadow-2xl lg:w-[520px]">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id={titleId} className="text-xl font-semibold tracking-tight">
              {title}
            </h2>
            {sub && <p className="mt-1 text-xs text-[var(--muted-strong)]">{sub}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">
            <X aria-hidden="true" strokeWidth={1.75} />
          </button>
        </div>
        {children}
      </aside>
    </div>
  )
}

export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(url !== null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (url === null) {
      setData(null)
      setLoading(false)
      setError(null)
      return
    }

    let alive = true
    setLoading(true)
    setError(null)
    apiRequest<T>(url)
      .then((result) => {
        if (alive) {
          setData(result)
          setLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (alive) {
          setError(errorText(err, 'Gagal memuat data.'))
          setLoading(false)
        }
      })

    return () => {
      alive = false
    }
  }, [url, tick])

  return {
    data,
    loading,
    error,
    reload: () => setTick((value) => value + 1),
    setData,
  }
}
