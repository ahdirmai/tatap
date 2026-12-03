import { Head, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  Eye,
  IdCard,
  RefreshCw,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { QrMatrix } from '../components/ui/QrMatrix'
import { StatusBadge } from '../components/ui/StatusBadge'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatInitials } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

interface QrPayload {
  qr_payload: string
  step: number
  step_seconds: number
  expires_in: number
  ttl_seconds: number
  expires_at: string
}

export default function StudentCard() {
  const { auth } = usePage<SharedPageProps>().props
  const [payload, setPayload] = useState<QrPayload | null>(null)
  const [remaining, setRemaining] = useState(0)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [expired, setExpired] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  )

  const load = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setOnline(false)
      return
    }
    setLoading(true)
    try {
      const res = await apiRequest<{ data: QrPayload }>('/api/v1/me/card/qr')
      setPayload(res.data)
      setRemaining(Math.max(1, res.data.expires_in))
      setExpired(false)
      setBlocked(false)
      setErrorMessage(null)
    } catch (err) {
      setExpired(true)
      setBlocked(err instanceof ApiClientError && (err.status === 401 || err.status === 403))
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'Kode QR tidak dapat diperbarui — periksa koneksi lalu coba lagi.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRemaining((value) => (value > 0 ? value - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (remaining > 0 || payload === null || loading || !online) return
    void load()
  }, [remaining, payload, loading, online, load])

  useEffect(() => {
    const onOnline = () => {
      setOnline(true)
      void load()
    }
    const onOffline = () => {
      setOnline(false)
      setPayload(null)
      setRemaining(0)
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [load])

  useEffect(() => {
    if (!zoomOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setZoomOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [zoomOpen])

  const user = auth.user
  const canRenderQr = online && payload !== null && !expired

  return (
    <TatapLayout active="card" maxWidth="mobile">
      <Head title="Kartu Pelajar Digital" />

      <div className="page-head">
        <div>
          <div className="kicker">Kartu Digital · Dinamis</div>
          <h1>Kartu pelajar</h1>
          <p>Kode QR diperbarui otomatis oleh server setiap detik berganti.</p>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => void load()}
          disabled={loading || !online}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Perbarui
        </button>
      </div>

      {user === null ? (
        <div className="alert error">
          <ShieldAlert className="size-5 shrink-0" aria-hidden="true" />
          <div>Sesi akun tidak ditemukan. Masuk ulang untuk membuka kartu.</div>
        </div>
      ) : (
        <>
          <div className="card tight">
            <div className="row gap-3">
              <span className="avatar lg lime" aria-hidden="true">
                {formatInitials(user.full_name)}
              </span>
              <div className="grow min-w-0">
                <div className="text-base font-bold truncate">{user.full_name}</div>
                <div className="tiny muted">NISN {user.identity_number}</div>
                <div className="mt-1">
                  <StatusBadge tone={canRenderQr ? 'present' : 'warning'}>
                    {canRenderQr ? 'Kartu aktif' : online ? 'Menunggu kode' : 'Offline'}
                  </StatusBadge>
                </div>
              </div>
            </div>
          </div>

          <div className="card mt-3">
            {!online ? (
              <div className="alert warn" role="status">
                <WifiOff className="size-5 shrink-0" aria-hidden="true" />
                <div>
                  <strong>QR dinamis tidak tersedia offline</strong>
                  <span>
                    Kode harus diterbitkan server. Tunjukkan kartu fisik atau gunakan jalur manual di
                    gerbang.
                  </span>
                </div>
              </div>
            ) : expired || errorMessage !== null ? (
              <div className="alert error" role="alert">
                <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
                <div className="grow">
                  <strong>{blocked ? 'Kartu tidak tersedia' : 'Kode kedaluwarsa'}</strong>
                  <span>{errorMessage ?? 'Kode tidak dapat diperbarui saat ini.'}</span>
                </div>
                {!blocked && (
                  <button type="button" className="btn btn-sm" onClick={() => void load()}>
                    Coba lagi
                  </button>
                )}
              </div>
            ) : payload === null ? (
              <p className="muted" role="status">
                Memuat kode QR…
              </p>
            ) : (
              <div className="flex flex-col items-center">
                <div className="rounded-2xl border border-[var(--line)] bg-white p-3">
                  <QrMatrix
                    value={payload.qr_payload}
                    size={240}
                    label={`Kode QR kartu pelajar ${user.full_name}`}
                  />
                </div>
                <div className="mt-3 w-full">
                  <div className="progress">
                    <span
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(100, (remaining / Math.max(1, payload.step_seconds)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="tiny muted mt-1 text-center" role="status" aria-live="polite">
                    {remaining > 0 ? `${remaining} detik tersisa` : 'Memperbarui kode…'}
                  </p>
                </div>
                <div className="alert warn mt-3 w-full">
                  <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                  <div>
                    <strong>Jangan screenshot</strong>
                    <span>
                      Kode berubah setiap {payload.step_seconds} detik dan hanya berlaku singkat.
                      Tangkapan layar dapat ditolak pemindai.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm mt-3"
                  onClick={() => setZoomOpen(true)}
                >
                  <Eye className="size-4" aria-hidden="true" />
                  Perbesar QR
                </button>
              </div>
            )}
          </div>

          <div className="alert info mt-3">
            <IdCard className="size-5 shrink-0" aria-hidden="true" />
            <div>
              <strong>Kartu ini untuk cadangan</strong>
              <span>Gerbang utama memakai verifikasi wajah. Tunjukkan QR hanya bila diminta petugas.</span>
            </div>
          </div>
        </>
      )}

      {zoomOpen && payload !== null && user !== null && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[rgba(15,23,42,0.6)] p-4"
          role="presentation"
          onClick={() => setZoomOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="QR kartu pelajar diperbesar"
            className="card w-full max-w-sm"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="between mb-3">
              <div>
                <div className="text-sm font-bold">{user.full_name}</div>
                <div className="tiny muted">Berlaku {remaining} detik lagi</div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setZoomOpen(false)}
                aria-label="Tutup QR besar"
                autoFocus
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="grid place-items-center">
              <QrMatrix
                value={payload.qr_payload}
                size={300}
                label={`QR besar kartu pelajar ${user.full_name}`}
              />
            </div>
          </div>
        </div>
      )}
    </TatapLayout>
  )
}
