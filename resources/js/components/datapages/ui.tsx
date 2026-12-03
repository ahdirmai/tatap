import { AlertTriangle, RefreshCw, X } from 'lucide-react'
import { type ReactNode, useEffect, useId } from 'react'
import { ApiClientError } from '../../lib/api'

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
  if (err instanceof ApiClientError) {
    return err.message
  }
  return fallback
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

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="px-6 py-12 text-center" role="status">
      <div className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-[var(--surface-muted)] text-[var(--muted-strong)]">
        <AlertTriangle className="size-5" strokeWidth={1.6} aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold text-[var(--ink)]">{title}</p>
      {description && <p className="mt-1 text-xs text-[var(--muted-strong)]">{description}</p>}
    </div>
  )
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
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
          wide ? 'max-w-3xl' : 'max-w-xl'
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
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
      <aside className="absolute right-0 top-0 h-dvh w-full overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-6 shadow-2xl lg:w-[480px]">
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

export async function downloadFile(url: string, fallbackName: string, init?: RequestInit): Promise<void> {
  const method = init?.method ?? 'GET'
  const headers = new Headers(init?.headers)
  if (method !== 'GET') {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)
    if (match?.[1]) headers.set('X-XSRF-TOKEN', decodeURIComponent(match[1]))
  }
  const res = await fetch(url, { credentials: 'same-origin', ...init, headers })
  if (!res.ok) {
    let message = 'Berkas gagal diunduh.'
    try {
      const parsed = (await res.json()) as { error?: { message?: string }; message?: string }
      message = parsed.error?.message ?? parsed.message ?? message
    } catch {
      // non-JSON error body
    }
    throw new ApiClientError(res.status, `HTTP_${res.status}`, message)
  }
  const blob = await res.blob()
  const disposition = res.headers.get('Content-Disposition') ?? ''
  const match = /filename="?([^"]+)"?/.exec(disposition)
  const name = match?.[1] ?? fallbackName
  const href = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.download = name
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(href)
}

export function FieldError({ children }: { children?: string | null }) {
  if (!children) return null
  return (
    <p className="text-xs font-medium text-[var(--on-coral)]" role="alert">
      {children}
    </p>
  )
}
