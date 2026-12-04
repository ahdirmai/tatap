import { useState, type RefObject } from 'react'
import { QUEUE_LIMIT, type KioskState } from './state'
import type { PublicResult } from './types'

export type PairingPanelProps = {
  busy: boolean
  error: string | null
  onSubmit: (pairingCode: string) => void
}

type StateViewProps = {
  state: KioskState
  videoRef: RefObject<HTMLVideoElement | null>
  clock: string
  dateLabel: string
  cameraReady: boolean
  syncBusy: boolean
  diagnosticsOpen: boolean
  onCapture: () => void
  onEnableCamera: () => void
  onOpenQr: () => void
  onDirectionRequest: () => void
  onDirectionConfirm: () => void
  onDirectionCancel: () => void
  onSync: () => void
  onClearExpired: () => void
  onToggleDiagnostics: () => void
  onReset: () => void
  pairing?: PairingPanelProps
}

function resultTone(result: PublicResult): string {
  switch (result.phase) {
    case 'MATCH':
      return 'border-status-present-fg/20 bg-status-present'
    case 'LATE':
      return 'border-status-warning-fg/20 bg-status-warning'
    case 'SPOOF_SUSPECT':
      return 'border-status-danger-fg/20 bg-status-danger'
    case 'AMBIGUOUS':
      return 'border-status-warning-fg/20 bg-status-warning'
    case 'OFFLINE_QUEUED':
    case 'QUEUE_FULL':
      return 'border-status-info-fg/20 bg-status-info'
    default:
      return 'border-black/10 bg-surface'
  }
}

function ResultCard({ result }: { result: PublicResult }) {
  if (result.phase === 'MATCH' || result.phase === 'LATE') {
    const late = result.phase === 'LATE'
    return (
      <div
        role="status"
        aria-live="polite"
        className={`kiosk-result ${resultTone(result)}`}
      >
        <div className="min-w-0">
          <p className="text-3xl font-bold leading-tight text-ink">
            {result.identity?.name ?? 'Presensi tercatat'}
          </p>
          {result.identity?.classroom ? (
            <p className="mt-1 text-xl text-ink-muted">{result.identity.classroom}</p>
          ) : null}
          <p className={`mt-2 text-lg font-semibold ${late ? 'text-status-warning-fg' : 'text-status-present-fg'}`}>
            {late
              ? result.attendanceStatus === 'EARLY_LEAVE'
                ? 'Pulang lebih awal, menunggu verifikasi petugas'
                : 'Terlambat'
              : result.direction === 'IN'
                ? 'Masuk tepat waktu'
                : 'Pulang'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold text-ink">{result.recordedAt ? timeOf(result.recordedAt) : ''}</p>
          <p className="mt-1 text-sm font-medium text-ink-muted">{result.direction === 'IN' ? 'MASUK' : 'PULANG'}</p>
        </div>
      </div>
    )
  }

  let title = ''
  let body = ''
  let detail: string | null = null

  switch (result.phase) {
    case 'DUPLICATE':
      title = 'Sudah tercatat hari ini'
      body = 'Tidak ada pencatatan kedua. Hubungi petugas bila ada kekeliruan.'
      break
    case 'NO_MATCH':
      title = 'Wajah belum dikenali'
      body = 'Coba lagi dengan pencahayaan lebih baik, atau gunakan QR pada kartu pelajar.'
      break
    case 'AMBIGUOUS':
      title = 'Perlu konfirmasi petugas'
      body = 'Kandidat terlalu mirip. Identitas tidak ditampilkan di layar publik.'
      break
    case 'SPOOF_SUSPECT':
      title = 'Gunakan wajah asli'
      body = 'Foto layar atau video tidak diterima. Percobaan ini tidak dicatat.'
      break
    case 'OFFLINE_QUEUED':
      title = 'Tersimpan sementara, menunggu verifikasi'
      body = 'Identitas diverifikasi setelah koneksi pulih.'
      detail = `Antrean #${result.queueNumber}`
      break
    case 'QUEUE_FULL':
      title = 'Antrean penuh'
      body = 'Sinkronkan antrean atau hapus event kedaluwarsa sebelum memindai lagi.'
      detail = `${result.queueCount} dari ${QUEUE_LIMIT} event tersimpan`
      break
    case 'ERROR':
      title = 'Terjadi gangguan'
      body = errorBody(result.code)
      detail = `Kode: ${result.code}${result.requestId ? ` · ${result.requestId}` : ''}`
      break
    case 'UNPAIRED':
      title = 'Perangkat belum dipasangkan'
      body = 'Operator TU memasangkan perangkat dari menu Perangkat.'
      break
    default:
      title = 'Status tidak dikenali'
      body = 'Hubungi petugas.'
  }

  return (
    <div role="status" aria-live="polite" className={`kiosk-result ${resultTone(result)}`}>
      <div className="min-w-0">
        <p className="text-2xl font-bold text-ink">{title}</p>
        <p className="mt-1 text-base text-ink-muted">{body}</p>
        {detail ? <p className="mt-2 text-lg font-semibold text-status-info-fg">{detail}</p> : null}
      </div>
    </div>
  )
}

function timeOf(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}

function errorBody(code: string): string {
  switch (code) {
    case 'QR_EXPIRED':
      return 'QR kedaluwarsa. Minta siswa memuat ulang kartu.'
    case 'QR_REPLAY':
      return 'QR sudah dipakai. Minta siswa memuat ulang kartu.'
    case 'MODEL_UNAVAILABLE':
    case 'BIOMETRIC_UNAVAILABLE':
      return 'Layanan biometrik tidak tersedia. Gunakan QR.'
    case 'CAMERA_UNAVAILABLE':
      return 'Kamera tidak tersedia. Gunakan QR atau hubungi petugas.'
    default:
      return 'Hubungi petugas.'
  }
}

function PairingForm({ busy, error, onSubmit }: PairingPanelProps) {
  const [code, setCode] = useState('')
  const trimmed = code.trim()

  return (
    <form
      className="mx-auto mt-5 flex w-full max-w-sm flex-col gap-3 text-left"
      onSubmit={(event) => {
        event.preventDefault()
        if (trimmed !== '' && !busy) onSubmit(trimmed)
      }}
    >
      <div className="field">
        <label htmlFor="kiosk-pairing-code">Kode pairing dari operator TU</label>
        <input
          id="kiosk-pairing-code"
          className="input text-lg"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          disabled={busy}
        />
      </div>
      <button
        type="submit"
        className="kiosk-button kiosk-button-primary kiosk-button-tall"
        disabled={busy || trimmed === ''}
      >
        {busy ? 'Memasangkan…' : 'Pasangkan perangkat'}
      </button>
      <p role="alert" aria-live="polite" className="min-h-5 text-sm font-medium text-status-danger-fg">
        {error ?? ''}
      </p>
    </form>
  )
}

function StageHint({ state }: { state: KioskState }) {
  if (!state.paired) {
    return (
      <div className="text-center">
        <p className="text-3xl font-bold">Perangkat belum dipasangkan</p>
        <p className="mx-auto mt-3 max-w-xl text-lg text-ink-muted">
          Pairing dilakukan operator TU dari menu Perangkat. Kamera dan verifikasi aktif setelah
          perangkat memiliki token.
        </p>
      </div>
    )
  }

  if (state.result) return null

  if (state.offline) {
    return (
      <div className="text-center">
        <p className="text-3xl font-bold">Mode offline</p>
        <p className="mx-auto mt-3 max-w-xl text-lg text-ink-muted">
          Scan wajah disimpan sementara. Identitas tidak ditampilkan dan diverifikasi setelah
          koneksi pulih. QR tidak tersedia saat offline.
        </p>
      </div>
    )
  }

  let title = 'Silakan menatap kamera'
  let body = 'Pemindaian otomatis aktif — berdiri di dalam bingkai, tanpa menekan tombol.'

  if (state.phase === 'DETECTING') {
    title = 'Mencari wajah'
    body = 'Hadapkan wajah ke kamera. Pemindaian berjalan otomatis.'
  } else if (state.phase === 'LIVENESS') {
    title = 'Kedipkan mata atau hadapkan wajah lurus'
    body = 'Verifikasi liveness dari server bersifat otoritatif.'
  } else if (state.phase === 'PROCESSING') {
    title = 'Memverifikasi'
    body = 'Mohon tunggu sebentar.'
  }

  return (
    <div className="text-center">
      <p className="text-3xl font-bold">{title}</p>
      <p className="mx-auto mt-3 max-w-xl text-lg text-ink-muted">{body}</p>
    </div>
  )
}

export function StateView({
  state,
  videoRef,
  clock,
  dateLabel,
  cameraReady,
  syncBusy,
  diagnosticsOpen,
  onCapture,
  onEnableCamera,
  onOpenQr,
  onDirectionRequest,
  onDirectionConfirm,
  onDirectionCancel,
  onSync,
  onClearExpired,
  onToggleDiagnostics,
  onReset,
  pairing,
}: StateViewProps) {
  const cameraBlocked = !state.paired
  const captureDisabled =
    !state.paired || !cameraReady || state.phase === 'PROCESSING' || state.phase === 'QUEUE_FULL'
  const qrDisabled = !state.paired || state.offline

  return (
    <div className="kiosk-shell">
      <header className="kiosk-header">
        <div className="flex items-center gap-3">
          <img
            src="/brand/tatap-icon-dark.svg"
            alt=""
            aria-hidden="true"
            width={36}
            height={36}
            className="size-9 shrink-0 rounded-xl"
          />
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-ink-muted">TATAP · Gerbang</p>
            <p className="mt-0.5 text-sm text-ink-muted">{dateLabel}</p>
          </div>
        </div>
        <p className="kiosk-clock" aria-label={`Waktu perangkat ${clock}`}>
          {clock}
        </p>
        <div className="flex flex-wrap items-center justify-end gap-2 text-sm font-medium">
          <span className={`kiosk-chip ${state.offline ? 'kiosk-chip-info' : 'kiosk-chip-neutral'}`}>
            <span className={`kiosk-dot ${state.offline ? 'bg-status-info-fg' : 'bg-status-present-fg'}`} aria-hidden="true" />
            {state.offline ? 'Offline' : 'Online'}
          </span>
          <span className="kiosk-chip kiosk-chip-neutral">
            Antrean {state.queueCount}/{QUEUE_LIMIT}
          </span>
          {state.paired && cameraReady ? (
            <span className="kiosk-chip kiosk-chip-info">
              <span className="kiosk-dot bg-status-info-fg" aria-hidden="true" />
              Auto-pindai
            </span>
          ) : null}
          {state.paired ? (
            <span className="kiosk-chip kiosk-chip-neutral">
              {cameraReady ? 'Kamera siap' : 'Kamera nonaktif'}
            </span>
          ) : (
            <span className="kiosk-chip kiosk-chip-warning">Belum dipasangkan</span>
          )}
        </div>
      </header>

      <main className="kiosk-main">
        <div className="kiosk-direction" role="group" aria-label="Arah presensi">
          <button
            type="button"
            className={`kiosk-segment ${state.direction === 'IN' ? 'kiosk-segment-active' : ''}`}
            aria-pressed={state.direction === 'IN'}
            onClick={state.direction === 'OUT' ? onDirectionRequest : undefined}
          >
            Masuk
          </button>
          <button
            type="button"
            className={`kiosk-segment ${state.direction === 'OUT' ? 'kiosk-segment-active' : ''}`}
            aria-pressed={state.direction === 'OUT'}
            onClick={state.direction === 'IN' ? onDirectionRequest : undefined}
          >
            Pulang
          </button>
        </div>

        {state.pendingDirection ? (
          <div className="kiosk-direction-confirm" role="alert">
            <p className="text-base font-semibold">
              Ganti arah ke {state.pendingDirection === 'IN' ? 'Masuk' : 'Pulang'}?
            </p>
            <div className="mt-2 flex gap-3">
              <button type="button" className="kiosk-button kiosk-button-primary" onClick={onDirectionConfirm}>
                Ya, ganti
              </button>
              <button type="button" className="kiosk-button" onClick={onDirectionCancel}>
                Batal
              </button>
            </div>
          </div>
        ) : null}

        <div className={`kiosk-stage ${state.phase === 'LATE' ? 'kiosk-stage-late' : ''} ${state.phase === 'SPOOF_SUSPECT' ? 'kiosk-stage-danger' : ''}`}>
          <video
            ref={videoRef}
            className={`kiosk-video ${cameraBlocked ? 'hidden' : ''}`}
            playsInline
            muted
            aria-label="Pratinjau kamera kiosk"
          />
          {state.paired ? <div className="kiosk-guide" aria-hidden="true" /> : null}
          {state.result === null ? (
            <div className="kiosk-stage-copy" aria-live="polite">
              <StageHint state={state} />
              {!state.paired && pairing ? <PairingForm {...pairing} /> : null}
            </div>
          ) : null}
          {state.phase === 'PROCESSING' && state.result === null ? (
            <div className="kiosk-processing" role="status" aria-live="assertive">
              <span className="kiosk-spinner" aria-hidden="true" />
              <p className="text-2xl font-bold text-white">Memindai wajah…</p>
              <p className="mt-1 text-sm text-slate-200">Mencocokkan dengan data sekolah</p>
            </div>
          ) : null}
          {state.result ? <ResultCard result={state.result} /> : null}
        </div>
      </main>

      <footer className="kiosk-footer">
        {state.paired && !cameraReady && !state.offline ? (
          <button type="button" className="kiosk-button kiosk-button-tall" onClick={onEnableCamera}>
            Aktifkan kamera
          </button>
        ) : (
          <button
            type="button"
            className="kiosk-button kiosk-button-tall"
            onClick={onCapture}
            disabled={captureDisabled}
          >
            {state.phase === 'PROCESSING' ? 'Memproses' : 'Pindai sekarang'}
          </button>
        )}
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="kiosk-button kiosk-button-tall"
            onClick={onOpenQr}
            disabled={qrDisabled}
            title={state.offline ? 'QR tidak tersedia saat offline' : undefined}
          >
            Mode QR
          </button>
          {state.result && state.result.phase !== 'OFFLINE_QUEUED' ? (
            <button type="button" className="kiosk-button kiosk-button-tall" onClick={onReset}>
              Selesai
            </button>
          ) : null}
          {!state.offline && state.queueCount > 0 ? (
            <button
              type="button"
              className="kiosk-button kiosk-button-tall"
              onClick={onSync}
              disabled={syncBusy}
            >
              {syncBusy ? 'Menyinkronkan' : 'Sinkronkan'}
            </button>
          ) : null}
          {state.queueExpiredCount > 0 ? (
            <button type="button" className="kiosk-button kiosk-button-tall" onClick={onClearExpired}>
              Hapus kedaluwarsa
            </button>
          ) : null}
        </div>
        <button
          type="button"
          className="kiosk-button"
          onClick={onToggleDiagnostics}
          aria-expanded={diagnosticsOpen}
        >
          Diagnostik
        </button>
      </footer>

      {diagnosticsOpen ? (
        <aside className="kiosk-diagnostics" aria-label="Diagnostik kiosk">
          <p className="text-base font-bold">Diagnostik</p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">Perangkat</dt>
              <dd className="font-medium">{state.paired ? 'Terpasang' : 'Belum dipasangkan'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">Kamera</dt>
              <dd className="font-medium">{cameraReady ? 'Siap' : 'Tidak aktif'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">Jaringan</dt>
              <dd className="font-medium">{state.offline ? 'Offline' : 'Online'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">Antrean</dt>
              <dd className="font-medium">
                {state.queueCount} aktif, {state.queueExpiredCount} kedaluwarsa
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-muted">Jam</dt>
              <dd className="font-medium">Waktu perangkat</dd>
            </div>
          </dl>
          {state.queueExpiredCount > 0 ? (
            <button type="button" className="kiosk-button mt-4 w-full" onClick={onClearExpired}>
              Hapus {state.queueExpiredCount} event kedaluwarsa
            </button>
          ) : null}
          <p className="mt-4 text-xs text-ink-muted">
            Panel ini read-only. Tidak ada identitas, crop, token, atau kunci HMAC yang ditampilkan.
          </p>
        </aside>
      ) : null}
    </div>
  )
}
