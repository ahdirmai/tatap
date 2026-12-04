import { useEffect, useReducer, useRef, useState } from 'react'
import { clearCredentials, createKioskTransport, fetchKioskConfig, pairDevice } from './apiClient'
import {
  CameraUnavailableError,
  CropTooLargeError,
  captureFaceCrop,
  startKioskCamera,
  stopKioskCamera,
} from './capture'
import {
  KioskQueue,
  QueueFullError,
  type QueueStats,
} from './queue'
import { parseQrPayload } from './qr'
import {
  QUEUE_LIMIT,
  initialKioskState,
  kioskReducer,
  phaseTimeoutMs,
  toPublicResult,
  ttsForResult,
} from './state'
import { StateView } from './StateView'
import { drainQueue } from './sync'
import {
  KioskHttpError,
  type Direction,
  type KioskTransport,
  type PublicResult,
  type VerifyResponse,
} from './types'

type KioskAppProps = {
  queue: KioskQueue
  paired: boolean
  transport?: KioskTransport
  speak?: (text: string) => void
}

type BarcodeDetectorLike = {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>>
}

type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorLike

type FaceDetectorLike = {
  detect(source: CanvasImageSource): Promise<Array<unknown>>
}

type FaceDetectorConstructor = new (options?: {
  fastMode?: boolean
  maxDetectedFaces?: number
}) => FaceDetectorLike

declare global {
  interface Window {
    BarcodeDetector?: BarcodeDetectorConstructor
    FaceDetector?: FaceDetectorConstructor
  }
}

const browserSpeech = (text: string): void => {
  if (!('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'id-ID'
    utterance.rate = 0.97
    window.speechSynthesis.speak(utterance)
  } catch {
    // Audio is optional; visual state never waits for TTS.
  }
}

const PROCESSING_MIN_VISIBLE_MS = 750
const waitForMinimumProcessing = async (startedAt: number): Promise<void> => {
  const remaining = PROCESSING_MIN_VISIBLE_MS - (performance.now() - startedAt)
  if (remaining > 0) {
    await new Promise((resolve) => window.setTimeout(resolve, remaining))
  }
}

const queueStatsAction = (stats: QueueStats) =>
  ({ type: 'queue_stats', count: stats.total, expiredCount: stats.expired, limit: QUEUE_LIMIT }) as const

export function KioskApp({ queue, paired, transport, speak = browserSpeech }: KioskAppProps) {
  const [state, dispatch] = useReducer(
    kioskReducer,
    initialKioskState({ paired, offline: typeof navigator !== 'undefined' && !navigator.onLine }),
  )
  const [clock, setClock] = useState(() => new Date())
  const [cameraReady, setCameraReady] = useState(false)
  const [cameraAttempt, setCameraAttempt] = useState(0)
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false)
  const [syncBusy, setSyncBusy] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [qrError, setQrError] = useState<string | null>(null)
  const [pairingBusy, setPairingBusy] = useState(false)
  const [pairingError, setPairingError] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const qrVideoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const qrStreamRef = useRef<MediaStream | null>(null)
  const syncingRef = useRef(false)
  const directionTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const transportRef = useRef(transport)
  const stateRef = useRef(state)
  const captureRef = useRef<() => Promise<void>>(async () => {})

  stateRef.current = state

  useEffect(() => {
    if (transport !== undefined) transportRef.current = transport
  }, [transport])

  const forgetCredentials = () => {
    clearCredentials()
    transportRef.current = undefined
  }

  const handlePair = async (pairingCode: string): Promise<void> => {
    setPairingBusy(true)
    setPairingError(null)
    try {
      const pairedKiosk = await pairDevice(pairingCode)
      await fetchKioskConfig(pairedKiosk.credentials)
      transportRef.current = createKioskTransport(pairedKiosk.credentials)
      dispatch({ type: 'paired', paired: true })
    } catch (error) {
      setPairingError(
        error instanceof KioskHttpError
          ? error.message
          : 'Pairing gagal. Periksa jaringan lalu minta kode baru ke operator TU.',
      )
    } finally {
      setPairingBusy(false)
    }
  }

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const refreshQueue = async () => {
    await queue.markExpired()
    dispatch(queueStatsAction(await queue.stats()))
  }

  useEffect(() => {
    void refreshQueue()
    const timer = setInterval(() => void refreshQueue(), 30_000)
    return () => clearInterval(timer)
  }, [queue])

  useEffect(() => {
    const goOnline = () => dispatch({ type: 'connectivity', offline: false })
    const goOffline = () => {
      dispatch({ type: 'connectivity', offline: true })
      setQrOpen(false)
    }
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  useEffect(() => {
    if (!state.paired || qrOpen) {
      setCameraReady(false)
      return
    }
    let active = true
    const video = videoRef.current
    if (video === null) return

    startKioskCamera(video)
      .then((stream) => {
        if (!active) {
          stopKioskCamera(stream)
          return
        }
        streamRef.current = stream
        setCameraReady(true)
      })
      .catch((error: unknown) => {
        setCameraReady(false)
        dispatch({
          type: 'error',
          code: error instanceof CameraUnavailableError ? error.code : 'CAMERA_UNAVAILABLE',
          message:
            error instanceof CameraUnavailableError
              ? error.message
              : 'Kamera tidak dapat diakses. Periksa izin dan HTTPS.',
        })
      })

    return () => {
      active = false
      setCameraReady(false)
      stopKioskCamera(streamRef.current)
      streamRef.current = null
    }
  }, [state.paired, qrOpen, cameraAttempt])

  useEffect(() => {
    if (state.result === null) return
    const timeout = phaseTimeoutMs(state.result.phase)
    if (timeout === null) return
    const timer = setTimeout(() => dispatch({ type: 'reset' }), timeout)
    return () => clearTimeout(timer)
  }, [state.result])

  useEffect(() => {
    if (state.pendingDirection === null) return
    directionTimer.current = setTimeout(() => dispatch({ type: 'direction_cancel' }), 4000)
    return () => {
      clearTimeout(directionTimer.current ?? undefined)
    }
  }, [state.pendingDirection])

  // Auto-capture: native FaceDetector when available, otherwise a
  // motion/stability heuristic. The manual button remains as a fallback.
  useEffect(() => {
    if (!state.paired || !cameraReady || qrOpen) return
    const video = videoRef.current
    if (video === null) return

    let cancelled = false
    let cooldownUntil = 0
    let previous: Float32Array | null = null
    let stableFrames = 0
    let lastMotionAt = 0

    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const context = canvas.getContext('2d', { willReadFrequently: true })
    const detector =
      typeof window.FaceDetector === 'function'
        ? new window.FaceDetector({ fastMode: true, maxDetectedFaces: 4 })
        : null

    const readyToScan = () => {
      const current = stateRef.current
      return !cancelled && current.paired && current.phase === 'IDLE' && Date.now() >= cooldownUntil && video.videoWidth > 0
    }

    const trigger = () => {
      cooldownUntil = Date.now() + 2200
      stableFrames = 0
      lastMotionAt = 0
      previous = null
      void captureRef.current()
    }

    const timer = window.setInterval(async () => {
      if (!readyToScan()) return

      if (detector !== null) {
        try {
          const faces = await detector.detect(video)
          if (!cancelled && faces.length === 1 && readyToScan()) trigger()
        } catch {
          // First frames may fail; the motion fallback below still applies.
        }
        return
      }

      if (context === null) return
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
      const gray = new Float32Array(canvas.width * canvas.height)
      for (let index = 0; index < gray.length; index += 1) {
        const offset = index * 4
        gray[index] = (data[offset] ?? 0) * 0.299 + (data[offset + 1] ?? 0) * 0.587 + (data[offset + 2] ?? 0) * 0.114
      }

      if (previous !== null) {
        let diff = 0
        for (let index = 0; index < gray.length; index += 1) {
          diff += Math.abs((gray[index] ?? 0) - (previous[index] ?? 0))
        }
        const averageDiff = diff / gray.length
        const now = Date.now()

        if (averageDiff > 7) {
          lastMotionAt = now
          stableFrames = 0
        } else if (lastMotionAt > 0 && now - lastMotionAt < 5000 && averageDiff < 2.2) {
          stableFrames += 1
          if (stableFrames >= 2) trigger()
        }
      }

      previous = gray
    }, 420)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [state.paired, cameraReady, qrOpen])

  const enqueueProvisional = async (
    cropBase64: string,
    direction: Direction,
    clientTimestamp: string,
  ): Promise<void> => {
    try {
      await queue.enqueue({
        clientEventId: crypto.randomUUID(),
        direction,
        clientTimestamp,
        faceCropBase64: cropBase64,
      })
      const stats = await queue.stats()
      dispatch(queueStatsAction(stats))
      const result: PublicResult = {
        phase: 'OFFLINE_QUEUED',
        direction,
        queueNumber: stats.active,
      }
      dispatch({ type: 'result', result })
      speak(ttsForResult(result) ?? '')
    } catch (error) {
      if (error instanceof QueueFullError) {
        dispatch({ type: 'queue_full', count: error.count })
        void refreshQueue()
        return
      }
      dispatch({
        type: 'error',
        code: 'QUEUE_WRITE_FAILED',
        message: 'Event tidak dapat disimpan. Hubungi petugas.',
      })
    }
  }

  const handleCapture = async (): Promise<void> => {
    const video = videoRef.current
    if (!stateRef.current.paired || video === null || !cameraReady) return
    dispatch({ type: 'camera', phase: 'PROCESSING' })
    const startedAt = performance.now()

    let crop: string
    try {
      crop = await captureFaceCrop(video)
    } catch (error) {
      dispatch({
        type: 'error',
        code: error instanceof CropTooLargeError ? error.code : 'CAPTURE_FAILED',
        message:
          error instanceof CropTooLargeError
            ? 'Crop wajah melebihi 40 KB. Dekatkan wajah dan coba lagi.'
            : 'Wajah gagal diambil. Coba lagi.',
      })
      return
    }

    const direction = stateRef.current.direction
    const clientTimestamp = new Date().toISOString()

    if (stateRef.current.offline || transportRef.current === undefined) {
      await waitForMinimumProcessing(startedAt)
      await enqueueProvisional(crop, direction, clientTimestamp)
      return
    }

    try {
      const response = await transportRef.current.verifyFace({
        faceCropBase64: crop,
        direction,
        clientEventId: crypto.randomUUID(),
        clientTimestamp,
      })
      const result = toPublicResult(response, direction)
      await waitForMinimumProcessing(startedAt)
      dispatch({ type: 'result', result })
      speak(ttsForResult(result) ?? '')
    } catch (error) {
      await waitForMinimumProcessing(startedAt)
      if (error instanceof KioskHttpError) {
        if (error.status === 401 || error.status === 403) {
          forgetCredentials()
          dispatch({ type: 'paired', paired: false })
          return
        }
        dispatch({
          type: 'error',
          code: error.code,
          message: error.message,
          requestId: error.requestId,
        })
        return
      }
      if (error instanceof TypeError) {
        dispatch({ type: 'connectivity', offline: true })
        await enqueueProvisional(crop, direction, clientTimestamp)
        return
      }
      dispatch({
        type: 'error',
        code: 'VERIFY_FAILED',
        message: 'Verifikasi gagal. Hubungi petugas.',
      })
    }
  }

  captureRef.current = handleCapture

  const handleSync = async (): Promise<void> => {
    const activeTransport = transportRef.current
    if (!stateRef.current.paired || stateRef.current.offline || activeTransport === undefined || syncingRef.current) {
      return
    }
    syncingRef.current = true
    setSyncBusy(true)
    try {
      await drainQueue(queue, activeTransport)
      await refreshQueue()
    } catch {
      dispatch({
        type: 'error',
        code: 'SYNC_FAILED',
        message: 'Sinkronisasi gagal. Antrean tetap tersimpan.',
      })
    } finally {
      syncingRef.current = false
      setSyncBusy(false)
    }
  }

  useEffect(() => {
    if (!state.offline && state.paired && transportRef.current !== undefined && state.queueCount > 0) {
      void handleSync()
    }
  }, [state.offline, state.paired, state.queueCount])

  const finishQr = (response: VerifyResponse) => {
    setQrOpen(false)
    const result = toPublicResult(response, stateRef.current.direction)
    dispatch({ type: 'result', result })
    speak(ttsForResult(result) ?? '')
  }

  useEffect(() => {
    if (!qrOpen) {
      stopKioskCamera(qrStreamRef.current)
      qrStreamRef.current = null
      return
    }

    const detectorConstructor = window.BarcodeDetector
    const video = qrVideoRef.current
    if (detectorConstructor === undefined || video === null) {
      setQrError('Pemindai QR tidak didukung di perangkat ini.')
      return
    }

    const detector = new detectorConstructor({ formats: ['qr_code'] })
    let active = true
    let detecting = false
    let finished = false
    let timer: ReturnType<typeof setInterval> | null = null

    const tick = async () => {
      if (!active || finished || detecting || video.readyState < 2) return
      detecting = true
      try {
        const codes = await detector.detect(video)
        const raw = codes[0]?.rawValue
        if (!active || raw === undefined) return
        const parsed = parseQrPayload(raw)
        if (parsed === null) {
          setQrError('Format QR tidak dikenali. Minta siswa memuat ulang kartu.')
          return
        }
        const activeTransport = transportRef.current
        if (activeTransport === undefined || stateRef.current.offline) {
          setQrError('QR tidak tersedia saat offline.')
          return
        }
        const response = await activeTransport.verifyQr({
          qrPayload: raw,
          direction: stateRef.current.direction,
          clientEventId: crypto.randomUUID(),
          clientTimestamp: new Date().toISOString(),
        })
        if (active) {
          finished = true
          finishQr(response)
        }
      } catch (error) {
        if (error instanceof KioskHttpError) {
          if (error.status === 401 || error.status === 403) {
            forgetCredentials()
            setQrOpen(false)
            dispatch({ type: 'paired', paired: false })
          } else {
            setQrError(error.message)
          }
        } else if (active) {
          setQrError('QR gagal diverifikasi. Coba lagi.')
        }
      } finally {
        detecting = false
      }
    }

    startKioskCamera(video)
      .then((stream) => {
        if (!active) {
          stopKioskCamera(stream)
          return
        }
        qrStreamRef.current = stream
        timer = setInterval(() => void tick(), 600)
      })
      .catch(() => setQrError('Kamera QR tidak dapat diakses.'))

    return () => {
      active = false
      clearInterval(timer ?? undefined)
      stopKioskCamera(qrStreamRef.current)
      qrStreamRef.current = null
    }
  }, [qrOpen])

  const handleClearExpired = async (): Promise<void> => {
    try {
      await queue.clearExpired()
      await refreshQueue()
    } catch {
      dispatch({
        type: 'error',
        code: 'QUEUE_CLEAR_FAILED',
        message: 'Event kedaluwarsa tidak dapat dihapus. Coba lagi.',
      })
    }
  }

  const openQr = () => {
    setQrError(null)
    setQrOpen(true)
  }

  return (
    <>
      <StateView
        state={state}
        videoRef={videoRef}
        clock={clock.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
        dateLabel={clock.toLocaleDateString('id-ID', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })}
        cameraReady={cameraReady}
        syncBusy={syncBusy}
        diagnosticsOpen={diagnosticsOpen}
        onCapture={() => void handleCapture()}
        onEnableCamera={() => setCameraAttempt((value) => value + 1)}
        onOpenQr={openQr}
        onDirectionRequest={() => dispatch({ type: 'direction_request' })}
        onDirectionConfirm={() => dispatch({ type: 'direction_confirm' })}
        onDirectionCancel={() => dispatch({ type: 'direction_cancel' })}
        onSync={() => void handleSync()}
        onClearExpired={() => void handleClearExpired()}
        onToggleDiagnostics={() => setDiagnosticsOpen((open) => !open)}
        onReset={() => dispatch({ type: 'reset' })}
        pairing={{ busy: pairingBusy, error: pairingError, onSubmit: (code) => void handlePair(code) }}
      />

      {qrOpen ? (
        <div
          className="kiosk-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Pemindai QR"
          onKeyDown={(event) => {
            if (event.key === 'Escape') setQrOpen(false)
          }}
        >
          <video ref={qrVideoRef} className="kiosk-video" playsInline muted aria-label="Kamera pemindai QR" />
          <div className="kiosk-qr-frame" aria-hidden="true" />
          <p className="kiosk-overlay-copy">
            Arahkan QR pada kartu pelajar ke dalam kotak. QR berumur pendek dan diverifikasi server.
          </p>
          {qrError ? (
            <p role="alert" className="kiosk-overlay-error">
              {qrError}
            </p>
          ) : null}
          <button
            type="button"
            className="kiosk-button kiosk-button-tall"
            onClick={() => setQrOpen(false)}
            autoFocus
          >
            Batal
          </button>
        </div>
      ) : null}
    </>
  )
}
