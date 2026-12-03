/**
 * Canonical same-origin API client with XSRF-TOKEN cookie support
 * and TATAP ApiError envelope parsing (03 §4.1).
 */

export class ApiClientError extends Error {
  public readonly status: number
  public readonly code: string
  public readonly requestId?: string

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message)
    this.status = status
    this.code = code
    this.requestId = requestId
  }
}

function getCsrfCookie(): string {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/)
  const token = match?.[1]
  if (token) {
    return decodeURIComponent(token)
  }
  return ''
}

export async function apiRequest<T = unknown>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
    body?: unknown
    formData?: FormData
    headers?: Record<string, string>
  } = {}
): Promise<T> {
  const method = options.method ?? 'GET'
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers ?? {}),
  }

  if (method !== 'GET') {
    const xsrf = getCsrfCookie()
    if (xsrf) {
      headers['X-XSRF-TOKEN'] = xsrf
    }
  }

  let body: BodyInit | undefined
  if (options.formData) {
    body = options.formData
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  const res = await fetch(url, {
    method,
    headers,
    body,
    credentials: 'same-origin',
  })

  if (res.status === 204) {
    return undefined as T
  }

  const text = await res.text()
  let parsed: Record<string, unknown> = {}
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>
    } catch {
      parsed = {}
    }
  }

  if (!res.ok) {
    const err = (parsed.error ?? {}) as Record<string, unknown>
    const code = typeof err.code === 'string' ? err.code : `HTTP_${res.status}`
    const message =
      typeof err.message === 'string'
        ? err.message
        : typeof parsed.message === 'string'
          ? parsed.message
          : 'Permintaan gagal diproses. Silakan coba lagi.'
    const requestId = typeof err.request_id === 'string' ? err.request_id : undefined
    throw new ApiClientError(res.status, code, message, requestId)
  }

  return parsed as T
}

export function formatInitials(name?: string | null): string {
  if (!name) return 'TT'
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

export function formatTimeWib(iso?: string | null): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    })
  } catch {
    return iso
  }
}

export function formatDateId(iso?: string | null): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return iso
  }
}
