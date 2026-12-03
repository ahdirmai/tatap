export type Direction = 'IN' | 'OUT'

/** Camera/result phases from 04 §5.2 plus the kiosk-only boot and queue states. */
export type KioskPhase =
  | 'IDLE'
  | 'DETECTING'
  | 'LIVENESS'
  | 'PROCESSING'
  | 'MATCH'
  | 'LATE'
  | 'NO_MATCH'
  | 'AMBIGUOUS'
  | 'SPOOF_SUSPECT'
  | 'DUPLICATE'
  | 'OFFLINE_QUEUED'
  | 'ERROR'
  | 'QUEUE_FULL'
  | 'UNPAIRED'

export type AttendanceStatus =
  | 'ON_TIME'
  | 'LATE'
  | 'NORMAL_LEAVE'
  | 'EARLY_LEAVE'
  | 'PROVISIONAL'

/** Only these fields may ever reach the public screen for a confirmed match. */
export type SafeIdentity = {
  name: string
  classroom: string | null
}

export type PublicResult =
  | {
      phase: 'MATCH' | 'LATE'
      identity: SafeIdentity | null
      direction: Direction
      attendanceStatus: AttendanceStatus
      recordedAt: string | null
    }
  | {
      phase: 'DUPLICATE'
      direction: Direction
      attendanceStatus: AttendanceStatus | null
      recordedAt: string | null
    }
  | {
      phase: 'NO_MATCH' | 'AMBIGUOUS' | 'SPOOF_SUSPECT'
      direction: Direction
    }
  | {
      phase: 'OFFLINE_QUEUED'
      direction: Direction
      queueNumber: number
    }
  | {
      phase: 'ERROR'
      code: string
      message: string
      requestId: string | null
    }
  | {
      phase: 'QUEUE_FULL'
      queueCount: number
    }
  | {
      phase: 'UNPAIRED'
    }

/** Any face/QR response is untrusted; this is the only API shape the mapper reads. */
export type VerifyResponse = {
  decision?: string
  user?: {
    name?: string
    classroom?: string | null
  }
  attendance?: {
    status?: string
    recorded_at?: string
  }
  tts_message?: string
  error?: {
    code?: string
    message?: string
    request_id?: string
  }
}

export type SyncEventPayload = {
  client_event_id: string
  direction: Direction
  client_timestamp: string
  face_crop_base64: string
  gate_pass_token: null
}

export type SyncItemResult = {
  client_event_id: string
  result: 'ACCEPTED' | 'DUPLICATE' | 'CONFLICT'
  attendance_status?: string
  reason?: string
}

export type SyncBatchResponse = {
  results: SyncItemResult[]
}

export type VerifyFaceInput = {
  faceCropBase64: string
  direction: Direction
  clientEventId: string
  clientTimestamp: string
  gatePassToken?: string
}

export type VerifyQrInput = {
  qrPayload: string
  direction: Direction
  clientEventId: string
  clientTimestamp: string
}

export type KioskTransport = {
  verifyFace(input: VerifyFaceInput): Promise<VerifyResponse>
  verifyQr(input: VerifyQrInput): Promise<VerifyResponse>
  syncBatch(events: SyncEventPayload[]): Promise<SyncBatchResponse>
}

export class KioskHttpError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId: string | null

  constructor(status: number, code: string, message: string, requestId: string | null = null) {
    super(message)
    this.name = 'KioskHttpError'
    this.status = status
    this.code = code
    this.requestId = requestId
  }
}
