import {
  KioskHttpError,
  type KioskTransport,
  type SyncBatchResponse,
  type SyncEventPayload,
  type SyncItemResult,
  type VerifyFaceInput,
  type VerifyQrInput,
  type VerifyResponse,
} from './types'

/**
 * Device pairing credentials for the stateless kiosk API (03 §4.1).
 *
 * Kept in memory and mirrored to sessionStorage so a reload of the kiosk tab
 * does not require a fresh one-time pairing code. Nothing long-lived is
 * written: closing the browser ends the session.
 * ponytail: sessionStorage only; upgrade to IndexedDB + WebCrypto-wrapped
 * secret if unattended kiosk reboots must survive without an operator.
 */
export type KioskCredentials = {
  deviceId: string
  deviceToken: string
  hmacSecret: string
}

export type PairedKiosk = {
  credentials: KioskCredentials
  device: { code: string; name: string; location: string | null }
}

const STORAGE_KEY = 'tatap.kiosk.credentials.v1'
const PAIR_PATH = '/api/v1/kiosk/pair'
const CONFIG_PATH = '/api/v1/kiosk/config'
const VERIFY_FACE_PATH = '/api/v1/kiosk/verify-face'
const VERIFY_QR_PATH = '/api/v1/kiosk/verify-qr'
const SYNC_PATH = '/api/v1/kiosk/sync-batch'

/** 422 codes that are verification outcomes, not transport failures. */
const VERIFY_OUTCOMES: Record<string, true> = {
  NO_MATCH: true,
  AMBIGUOUS: true,
  SPOOF_SUSPECT: true,
  BIOMETRIC_QUALITY_LOW: true,
  QR_EXPIRED: true,
  QR_REPLAY: true,
  ACCOUNT_INACTIVE: true,
  INVALID_PAYLOAD: true,
}

const SYNC_RESULT_BY_STATUS: Record<string, SyncItemResult['result']> = {
  SYNCED: 'ACCEPTED',
  ACCEPTED: 'ACCEPTED',
  DUPLICATE: 'DUPLICATE',
  REJECTED: 'CONFLICT',
  CONFLICT: 'CONFLICT',
}

const encoder = new TextEncoder()

/** Canonical response-shape guard for this standalone kiosk bundle. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * Kiosk tablets must keep their pairing across a full reboot, so the credential
 * lives in localStorage. The kiosk is a dedicated, physically controlled device;
 * the secret is still never rendered and is cleared on 401/403.
 */
function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function loadCredentials(): KioskCredentials | null {
  // Drop the legacy sessionStorage copy from the previous build.
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage may be unavailable; ignore.
  }

  const raw = storage()?.getItem(STORAGE_KEY)
  if (typeof raw !== 'string' || raw === '') return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return null
    const { deviceId, deviceToken, hmacSecret } = parsed
    if (typeof deviceId !== 'string' || deviceId === '') return null
    if (typeof deviceToken !== 'string' || deviceToken === '') return null
    if (typeof hmacSecret !== 'string' || hmacSecret === '') return null
    return { deviceId, deviceToken, hmacSecret }
  } catch {
    return null
  }
}

export function saveCredentials(credentials: KioskCredentials): void {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(credentials))
  } catch {
    // Storage can be unavailable (private mode, quota). In-memory use still works.
  }
}

export function clearCredentials(): void {
  try {
    storage()?.removeItem(STORAGE_KEY)
  } catch {
    // Nothing to clear.
  }
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(message))
  let hex = ''
  for (const byte of new Uint8Array(signature)) {
    hex += byte.toString(16).padStart(2, '0')
  }
  return hex
}

/**
 * Signs exactly what AuthenticateKioskDevice verifies:
 * HMAC-SHA256(secret, X-Timestamp + "." + raw body), lowercase hex, ±60s.
 */
async function signedFetch(
  credentials: KioskCredentials,
  method: 'GET' | 'POST',
  path: string,
  payload?: unknown,
): Promise<Response> {
  const rawBody = payload === undefined ? '' : JSON.stringify(payload)
  const timestamp = String(Math.floor(Date.now() / 1000))
  const signature = await hmacSha256Hex(credentials.hmacSecret, `${timestamp}.${rawBody}`)

  const headers: Record<string, string> = {
    Authorization: `Bearer ${credentials.deviceToken}`,
    'X-Device-Id': credentials.deviceId,
    'X-Timestamp': timestamp,
    'X-Signature': signature,
    Accept: 'application/json',
  }
  if (payload !== undefined) headers['Content-Type'] = 'application/json'

  return fetch(path, {
    method,
    headers,
    body: payload === undefined ? undefined : rawBody,
    credentials: 'same-origin',
    cache: 'no-store',
  })
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (text === '') return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

type Failure = { code: string; message: string; requestId: string | null }

function readFailure(body: unknown, status: number): Failure {
  const error = isRecord(body) && isRecord(body.error) ? body.error : null
  const code = error !== null && typeof error.code === 'string' ? error.code : 'HTTP_ERROR'
  const message = error !== null && typeof error.message === 'string'
    ? error.message
    : isRecord(body) && typeof body.message === 'string'
      ? body.message
      : `Permintaan gagal (${status}).`
  const requestId = error !== null && typeof error.request_id === 'string' ? error.request_id : null
  return { code, message, requestId }
}


export async function pairDevice(pairingCode: string): Promise<PairedKiosk> {
  const response = await fetch(PAIR_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ pairing_code: pairingCode.trim() }),
    credentials: 'same-origin',
    cache: 'no-store',
  })
  const body = await readBody(response)
  if (!response.ok) {
    const failure = readFailure(body, response.status)
    throw new KioskHttpError(response.status, failure.code, failure.message, failure.requestId)
  }

  const data = isRecord(body) && isRecord(body.data) ? body.data : null
  const deviceId = data?.device_id
  const deviceToken = data?.device_token
  const hmacSecret = data?.hmac_secret
  const code = data?.code
  if (
    typeof deviceId !== 'string' || deviceId === ''
    || typeof deviceToken !== 'string' || deviceToken === ''
    || typeof hmacSecret !== 'string' || hmacSecret === ''
    || typeof code !== 'string'
  ) {
    throw new KioskHttpError(response.status, 'PAIR_RESPONSE_INVALID', 'Respons pairing tidak dikenali.')
  }

  const credentials: KioskCredentials = { deviceId, deviceToken, hmacSecret }
  saveCredentials(credentials)
  return {
    credentials,
    device: {
      code,
      name: typeof data?.name === 'string' ? data.name : '',
      location: typeof data?.location === 'string' ? data.location : null,
    },
  }
}

/** Validates stored credentials against the device-authenticated config endpoint. */
export async function fetchKioskConfig(credentials: KioskCredentials): Promise<void> {
  const response = await signedFetch(credentials, 'GET', CONFIG_PATH)
  const body = await readBody(response)
  if (!response.ok) {
    const failure = readFailure(body, response.status)
    throw new KioskHttpError(response.status, failure.code, failure.message, failure.requestId)
  }
  const data = isRecord(body) && isRecord(body.data) ? body.data : null
  if (data === null || !isRecord(data.device)) {
    throw new KioskHttpError(response.status, 'CONFIG_INVALID', 'Konfigurasi kiosk tidak dikenali.')
  }
}

async function verify(
  credentials: KioskCredentials,
  path: string,
  payload: Record<string, unknown>,
): Promise<VerifyResponse> {
  const response = await signedFetch(credentials, 'POST', path, payload)
  const body = await readBody(response)

  if (response.ok) {
    const data = isRecord(body) && isRecord(body.data) ? body.data : isRecord(body) ? body : null
    return data === null ? {} : (data as VerifyResponse)
  }

  const failure = readFailure(body, response.status)
  if (response.status === 422 && VERIFY_OUTCOMES[failure.code] === true) {
    return {
      decision: failure.code,
      error: {
        code: failure.code,
        message: failure.message,
        request_id: failure.requestId ?? undefined,
      },
    }
  }
  throw new KioskHttpError(response.status, failure.code, failure.message, failure.requestId)
}

function normalizeSyncResults(body: unknown): SyncItemResult[] {
  const envelope = isRecord(body) ? body : {}
  const nested = isRecord(envelope.data) ? envelope.data : {}
  const list = Array.isArray(envelope.results)
    ? envelope.results
    : Array.isArray(nested.results)
      ? nested.results
      : []

  const results: SyncItemResult[] = []
  for (const item of list) {
    if (!isRecord(item)) continue
    const clientEventId = item.client_event_id
    const rawStatus = typeof item.status === 'string' ? item.status : item.result
    const mapped = typeof rawStatus === 'string' ? SYNC_RESULT_BY_STATUS[rawStatus] : undefined
    if (typeof clientEventId !== 'string' || mapped === undefined) continue

    const result: SyncItemResult = { client_event_id: clientEventId, result: mapped }
    if (typeof item.attendance_status === 'string') result.attendance_status = item.attendance_status
    if (typeof item.reason === 'string') result.reason = item.reason
    results.push(result)
  }
  return results
}

export function createKioskTransport(credentials: KioskCredentials): KioskTransport {
  return {
    verifyFace(input: VerifyFaceInput) {
      const payload: Record<string, unknown> = {
        client_event_id: input.clientEventId,
        direction: input.direction,
        client_timestamp: input.clientTimestamp,
        face_crop_base64: input.faceCropBase64,
      }
      if (input.gatePassToken !== undefined) payload.gate_pass_token = input.gatePassToken
      return verify(credentials, VERIFY_FACE_PATH, payload)
    },

    verifyQr(input: VerifyQrInput) {
      return verify(credentials, VERIFY_QR_PATH, {
        client_event_id: input.clientEventId,
        direction: input.direction,
        client_timestamp: input.clientTimestamp,
        qr_payload: input.qrPayload,
      })
    },

    async syncBatch(events: SyncEventPayload[]): Promise<SyncBatchResponse> {
      const response = await signedFetch(credentials, 'POST', SYNC_PATH, { events })
      const body = await readBody(response)
      if (!response.ok) {
    const failure = readFailure(body, response.status)
    throw new KioskHttpError(response.status, failure.code, failure.message, failure.requestId)
  }
      return { results: normalizeSyncResults(body) }
    },
  }
}
