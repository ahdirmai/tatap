import { Head } from '@inertiajs/react'
import { AlertTriangle, MessageCircle, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest } from '../lib/api'
import { StatusBadge } from '../components/ui/StatusBadge'

interface SharedStatus {
  reachable: boolean
  session: string
  status: string
  qr_required: boolean
  me: { id?: string; name?: string } | null
  plan: 'FREE' | 'PAID'
  weekly_limit: number | null
}

interface QrPayload {
  session: string
  status: string | null
  qr: string | null
}

export default function PlatformWhatsApp() {
  const [status, setStatus] = useState<SharedStatus | null>(null)
  const [qr, setQr] = useState<QrPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [qrLoading, setQrLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [qrError, setQrError] = useState<string | null>(null)

  const loadStatus = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiRequest<{ data: SharedStatus }>('/api/v1/platform/whatsapp')
      setStatus(res.data)
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Status gateway TATAP gagal dimuat.')
    } finally {
      setLoading(false)
    }
  }, [])

  const loadQr = useCallback(async () => {
    setQrLoading(true)
    setQrError(null)
    try {
      const res = await apiRequest<{ data: QrPayload }>('/api/v1/platform/whatsapp/qr')
      setQr(res.data)
    } catch (err) {
      setQrError(err instanceof ApiClientError ? err.message : 'QR gateway TATAP belum tersedia.')
    } finally {
      setQrLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  useEffect(() => {
    if (status?.qr_required) void loadQr()
  }, [status?.qr_required, loadQr])

  return (
    <TatapLayout active="platform-wa">
      <Head title="WhatsApp TATAP" />

      <div className="page-head">
        <div>
          <div className="kicker">
            <MessageCircle aria-hidden="true" className="size-4" />
            Platform · Super Admin
          </div>
          <h1>Koneksi WhatsApp TATAP</h1>
          <p>Nomor resmi TATAP yang dipakai seluruh akun FREE. Sesi terpisah dari WhatsApp sekolah.</p>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => void loadStatus()} disabled={loading}>
          <RefreshCw aria-hidden="true" className={`size-4 ${loading ? 'animate-spin' : ''}`} />
          Muat ulang
        </button>
      </div>

      {error !== null && (
        <div className="alert error mb-4" role="alert">
          <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
          <div>{error}</div>
        </div>
      )}

      {loading && status === null ? (
        <section className="card">
          <p className="muted">Memeriksa gateway WhatsApp TATAP…</p>
        </section>
      ) : status !== null ? (
        <div className="bento">
          <section className="card span-5">
            <div className="card-head">
              <div>
                <div className="card-title">Gateway bersama</div>
                <h2>WAHA TATAP</h2>
              </div>
              <StatusBadge tone={status.status === 'WORKING' ? 'present' : 'warning'}>
                {status.status}
              </StatusBadge>
            </div>
            <div className="stack">
              <div className="between">
                <span className="tiny">Sesi</span>
                <span className="mono tiny">{status.session}</span>
              </div>
              <div className="between">
                <span className="tiny">Nomor terhubung</span>
                <span className="tiny mono">{status.me?.id ?? 'Belum ada'}</span>
              </div>
              <div className="between">
                <span className="tiny">Paket aktif</span>
                <span className="tiny">{status.plan}</span>
              </div>
              <div className="between">
                <span className="tiny">Kuota FREE / minggu</span>
                <span className="tiny">{status.weekly_limit ?? 'Tanpa batas'}</span>
              </div>
              <div className="between">
                <span className="tiny">Terjangkau</span>
                <span className="tiny">{status.reachable ? 'Ya' : 'Tidak'}</span>
              </div>
            </div>
          </section>

          <section className="card span-7">
            <div className="card-head">
              <div>
                <div className="card-title">Pairing nomor TATAP</div>
                <h2>Pindai dengan ponsel resmi</h2>
              </div>
              {status.qr_required && (
                <button type="button" className="btn btn-sm" onClick={() => void loadQr()} disabled={qrLoading}>
                  Muat ulang QR
                </button>
              )}
            </div>

            {status.status === 'WORKING' ? (
              <p className="muted text-sm">
                Sesi sudah terhubung sebagai {status.me?.id ?? 'nomor TATAP'}. Tidak perlu scan ulang.
              </p>
            ) : (
              <>
                <p className="muted text-sm">
                  Buka WhatsApp → Perangkat Tertaut → Tautkan perangkat. QR khusus nomor TATAP, bukan QR sekolah.
                </p>
                {qrLoading && <p className="muted text-sm mt-3">Memuat QR…</p>}
                {qrError !== null && <p className="alert error mt-3 text-sm">{qrError}</p>}
                {qr?.qr ? (
                  <img
                    src={qr.qr}
                    alt="QR koneksi WhatsApp TATAP"
                    width={280}
                    height={280}
                    className="mx-auto mt-4 rounded-xl border border-[var(--line)] bg-white p-3"
                  />
                ) : (
                  !qrLoading && <p className="muted text-sm mt-3">QR belum tersedia. Muat ulang.</p>
                )}
              </>
            )}
          </section>
        </div>
      ) : null}
    </TatapLayout>
  )
}
