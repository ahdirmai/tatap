import { Head, usePage } from '@inertiajs/react'
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  MonitorSmartphone,
  Plus,
  RefreshCw,
  RotateCw,
  ShieldOff,
} from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { Dialog } from '../components/workspaces/Dialog'
import { TatapLayout } from '../layouts/TatapLayout'
import { ApiClientError, apiRequest, formatDateId, formatTimeWib } from '../lib/api'
import type { SharedPageProps } from '../types/tatap'

interface Device {
  id: string
  code: string
  name: string
  location: string | null
  is_active: boolean
  paired: boolean
  online: boolean
  last_seen_at: string | null
  created_at: string
}

interface PairingCode {
  code: string
  expiresAt: string
  deviceLabel: string
}

interface RotateResponse {
  device_id: string
  code: string
  name: string
  pairing_code: string
  pairing_expires_at: string
}

export default function DevicesWorkspace() {
  const { auth, license } = usePage<SharedPageProps>().props
  const canManage =
    auth.user?.permissions.includes('device.manage') === true && license?.read_only !== true

  const [devices, setDevices] = useState<Device[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [location, setLocation] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const [pairing, setPairing] = useState<PairingCode | null>(null)
  const [copied, setCopied] = useState(false)
  const [rotatingId, setRotatingId] = useState<string | null>(null)
  const [revokeTarget, setRevokeTarget] = useState<Device | null>(null)
  const [revoking, setRevoking] = useState(false)
  const [revokeError, setRevokeError] = useState<string | null>(null)

  const loadDevices = useCallback(async () => {
    setLoading(true)
    setErrorMessage(null)
    try {
      const res = await apiRequest<{ data: Device[] }>('/api/v1/devices')
      setDevices(res.data)
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Gagal memuat daftar perangkat.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadDevices()
  }, [loadDevices])

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setCreateError(null)
    setFeedback(null)

    const trimmedCode = code.trim()
    if (!/^[A-Za-z0-9_-]+$/.test(trimmedCode)) {
      setCreateError('Kode perangkat wajib diisi; hanya huruf, angka, garis bawah, dan tanda minus.')
      return
    }
    if (name.trim().length === 0) {
      setCreateError('Nama perangkat wajib diisi.')
      return
    }

    setCreating(true)
    try {
      const res = await apiRequest<{
        data: Device & { pairing_code: string; pairing_expires_at: string }
      }>('/api/v1/devices', {
        method: 'POST',
        body: {
          code: trimmedCode,
          name: name.trim(),
          location: location.trim() || undefined,
        },
      })
      setCode('')
      setName('')
      setLocation('')
      setPairing({
        code: res.data.pairing_code,
        expiresAt: res.data.pairing_expires_at,
        deviceLabel: `${res.data.name} (${res.data.code})`,
      })
      setFeedback(`Perangkat ${res.data.code} dibuat dan menunggu pemasangan.`)
      await loadDevices()
    } catch (err) {
      setCreateError(err instanceof ApiClientError ? err.message : 'Gagal membuat perangkat.')
    } finally {
      setCreating(false)
    }
  }

  const handleRotate = async (device: Device) => {
    setRotatingId(device.id)
    setErrorMessage(null)
    setFeedback(null)
    try {
      const res = await apiRequest<{ data: RotateResponse }>(
        `/api/v1/devices/${device.id}/rotate`,
        { method: 'POST' }
      )
      setPairing({
        code: res.data.pairing_code,
        expiresAt: res.data.pairing_expires_at,
        deviceLabel: `${res.data.name} (${res.data.code})`,
      })
      setFeedback(`Kredensial ${res.data.code} dirotasi. Pasangkan ulang kiosk.`)
      await loadDevices()
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Gagal merotasi perangkat.')
    } finally {
      setRotatingId(null)
    }
  }

  const handleRevoke = async () => {
    if (!revokeTarget) return
    setRevoking(true)
    setRevokeError(null)
    try {
      await apiRequest(`/api/v1/devices/${revokeTarget.id}/revoke`, { method: 'POST' })
      setFeedback(`Perangkat ${revokeTarget.code} dicabut dan tidak dapat dipakai lagi.`)
      setRevokeTarget(null)
      await loadDevices()
    } catch (err) {
      setRevokeError(err instanceof ApiClientError ? err.message : 'Gagal mencabut perangkat.')
    } finally {
      setRevoking(false)
    }
  }

  const copyPairingCode = async () => {
    if (!pairing) return
    try {
      await navigator.clipboard.writeText(pairing.code)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const closePairing = () => {
    setPairing(null)
    setCopied(false)
  }

  return (
    <>
      <Head title="Perangkat Kiosk" />
      <TatapLayout active="devices">
        <div className="page-head">
          <div>
            <div className="kicker">
              <MonitorSmartphone aria-hidden="true" className="size-4" />
              Operasional · Perangkat
            </div>
            <h1>Perangkat kiosk gerbang</h1>
            <p>
              Daftarkan kiosk, pasangkan dengan kode sekali pakai, dan cabut akses perangkat yang
              hilang. Rahasia kredensial perangkat tidak pernah ditampilkan ulang.
            </p>
          </div>
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => void loadDevices()}
              disabled={loading}
            >
              <RefreshCw aria-hidden="true" className={loading ? 'animate-spin' : ''} />
              Muat ulang
            </button>
          </div>
        </div>

        <div aria-live="polite" className="sr-only">
          {loading ? 'Memuat perangkat' : errorMessage ?? feedback ?? ''}
        </div>

        {feedback && (
          <div className="alert info mb-4">
            <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
            <div>{feedback}</div>
          </div>
        )}

        {errorMessage && (
          <div className="alert error mb-4" role="alert">
            <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
            <div className="grow">
              <strong>Gagal memuat — coba lagi</strong>
              {errorMessage}
            </div>
            <button type="button" className="btn btn-sm" onClick={() => void loadDevices()}>
              Coba lagi
            </button>
          </div>
        )}

        <div className="bento">
          {canManage && (
            <section className="card span-4">
              <div className="card-head">
                <div>
                  <div className="card-title">Daftarkan perangkat</div>
                  <h2>Kiosk baru</h2>
                </div>
                <Plus aria-hidden="true" className="size-5 text-[var(--muted-strong)]" />
              </div>
              <form onSubmit={(event) => void handleCreate(event)} noValidate>
                <div className="form-grid">
                  <div className="field full">
                    <label htmlFor="device-code">Kode perangkat</label>
                    <input
                      id="device-code"
                      className="input mono"
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      placeholder="KIOSK-GERBANG-01"
                      required
                    />
                  </div>
                  <div className="field full">
                    <label htmlFor="device-name">Nama</label>
                    <input
                      id="device-name"
                      className="input"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Gerbang utama"
                      required
                    />
                  </div>
                  <div className="field full">
                    <label htmlFor="device-location">Lokasi (opsional)</label>
                    <input
                      id="device-location"
                      className="input"
                      value={location}
                      onChange={(event) => setLocation(event.target.value)}
                      placeholder="Lobi sekolah"
                    />
                  </div>
                </div>
                {createError && (
                  <div className="alert error mt-3" role="alert">
                    <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
                    <div>{createError}</div>
                  </div>
                )}
                <div className="row mt-4">
                  <button type="submit" className="btn btn-primary" disabled={creating}>
                    <Plus aria-hidden="true" />
                    {creating ? 'Menyimpan…' : 'Daftarkan'}
                  </button>
                </div>
              </form>
              <p className="card-sub mt-3">
                Kode pemasangan ditampilkan satu kali setelah perangkat dibuat.
              </p>
            </section>
          )}

          <section className={`table-wrap ${canManage ? 'span-8' : 'span-12'}`}>
            <div className="between px-5 pt-4 pb-3">
              <div>
                <div className="card-title">Daftar perangkat</div>
                <h3 className="mt-0.5">{devices.length} terdaftar</h3>
              </div>
              {!canManage && (
                <span className="pill neutral">
                  {license?.read_only ? 'Lisensi baca saja' : 'Hanya lihat'}
                </span>
              )}
            </div>

            {loading && devices.length === 0 ? (
              <p className="card-sub px-5 pb-5">Memuat…</p>
            ) : devices.length === 0 ? (
              <p className="card-sub px-5 pb-5">
                Belum ada perangkat kiosk. Daftarkan kiosk gerbang pertama untuk memulai.
              </p>
            ) : (
              <div className="table-scroll">
                <table className="table responsive-table">
                  <thead>
                    <tr>
                      <th>Perangkat</th>
                      <th>Lokasi</th>
                      <th>Pemasangan</th>
                      <th>Terakhir terlihat</th>
                      <th>Status</th>
                      {canManage && <th style={{ textAlign: 'right' }}>Aksi</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {devices.map((device) => (
                      <tr key={device.id}>
                        <td data-label="Perangkat" className="cell-primary">
                          <span className="cell-name">{device.name}</span>
                          <span className="cell-sub mono block">{device.code}</span>
                        </td>
                        <td data-label="Lokasi">{device.location ?? '—'}</td>
                        <td data-label="Pemasangan">
                          <span className={`pill ${device.paired ? 'hadir' : 'pending'}`}>
                            {device.paired ? 'Terpasang' : 'Belum dipasangkan'}
                          </span>
                        </td>
                        <td data-label="Terakhir terlihat">
                          {device.last_seen_at ? (
                            <>
                              {formatDateId(device.last_seen_at)} ·{' '}
                              {formatTimeWib(device.last_seen_at)}
                              <span className={`pill ml-2 ${device.online ? 'hadir' : 'offline'}`}>
                                {device.online ? 'Online' : 'Offline'}
                              </span>
                            </>
                          ) : (
                            'Belum pernah'
                          )}
                        </td>
                        <td data-label="Status">
                          <span className={`pill ${device.is_active ? 'hadir' : 'failed'}`}>
                            {device.is_active ? 'Aktif' : 'Dicabut'}
                          </span>
                        </td>
                        {canManage && (
                          <td className="actions-cell" data-label="Aksi">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => void handleRotate(device)}
                                disabled={!device.is_active || rotatingId === device.id}
                              >
                                <RotateCw aria-hidden="true" />
                                {rotatingId === device.id ? 'Merotasi…' : 'Rotasi'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                onClick={() => {
                                  setRevokeTarget(device)
                                  setRevokeError(null)
                                }}
                                disabled={!device.is_active}
                              >
                                <ShieldOff aria-hidden="true" />
                                Cabut
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </TatapLayout>

      <Dialog
        open={pairing !== null}
        title="Kode pemasangan kiosk"
        description="Tampilkan kode ini di perangkat kiosk untuk menyelesaikan pemasangan."
        onClose={closePairing}
        footer={
          <button type="button" className="btn btn-primary" onClick={closePairing}>
            Saya sudah mencatat
          </button>
        }
      >
        {pairing && (
          <div className="stack">
            <div className="alert warn" role="alert">
              <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
              <div>
                <strong>Kode hanya ditampilkan satu kali</strong>
                Setelah dialog ditutup, kode tidak dapat dilihat lagi. Jika hilang, rotasi ulang
                kredensial perangkat.
              </div>
            </div>
            <div className="between">
              <span className="tiny text-[var(--muted-strong)]">{pairing.deviceLabel}</span>
              <span className="tiny">
                Berlaku sampai {formatTimeWib(pairing.expiresAt)}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <code className="mono flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-4 py-3 text-lg font-bold tracking-widest">
                {pairing.code}
              </code>
              <button type="button" className="btn" onClick={() => void copyPairingCode()}>
                <Copy aria-hidden="true" />
                {copied ? 'Tersalin' : 'Salin'}
              </button>
            </div>
            {copied && (
              <p className="tiny text-[var(--muted-strong)]">Kode disalin ke papan klip.</p>
            )}
          </div>
        )}
      </Dialog>

      <Dialog
        open={revokeTarget !== null}
        title="Cabut perangkat"
        description="Perangkat yang dicabut tidak dapat memakai kredensial lamanya lagi."
        onClose={() => {
          setRevokeTarget(null)
          setRevokeError(null)
        }}
        footer={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setRevokeTarget(null)
                setRevokeError(null)
              }}
              disabled={revoking}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void handleRevoke()}
              disabled={revoking}
            >
              {revoking ? 'Mencabut…' : 'Cabut perangkat'}
            </button>
          </>
        }
      >
        {revokeTarget && (
          <div className="stack">
            <div className="alert warn">
              <AlertTriangle aria-hidden="true" className="size-5 shrink-0" />
              <div>
                <strong>{revokeTarget.name}</strong>
                {revokeTarget.code} akan langsung ditolak oleh gateway. Pasang perangkat pengganti
                bila kiosk masih dibutuhkan.
              </div>
            </div>
            {revokeError && (
              <div className="alert error" role="alert">
                <div>{revokeError}</div>
              </div>
            )}
          </div>
        )}
      </Dialog>
    </>
  )
}
