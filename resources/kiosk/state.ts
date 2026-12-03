import type {
  AttendanceStatus,
  Direction,
  KioskPhase,
  PublicResult,
  SafeIdentity,
  VerifyResponse,
} from './types'

export type KioskState = {
  phase: KioskPhase
  result: PublicResult | null
  direction: Direction
  pendingDirection: Direction | null
  offline: boolean
  paired: boolean
  queueCount: number
  queueExpiredCount: number
}

export type KioskAction =
  | { type: 'camera'; phase: 'IDLE' | 'DETECTING' | 'LIVENESS' | 'PROCESSING' }
  | { type: 'result'; result: PublicResult }
  | { type: 'error'; code: string; message: string; requestId?: string | null }
  | { type: 'queue_stats'; count: number; expiredCount: number; limit: number }
  | { type: 'queue_full'; count: number }
  | { type: 'connectivity'; offline: boolean }
  | { type: 'paired'; paired: boolean }
  | { type: 'direction_request' }
  | { type: 'direction_confirm' }
  | { type: 'direction_cancel' }
  | { type: 'reset' }

export const QUEUE_LIMIT = 500

export function initialKioskState(options: {
  paired: boolean
  offline?: boolean
  queueCount?: number
  queueExpiredCount?: number
}): KioskState {
  const queueCount = options.queueCount ?? 0
  return {
    phase: options.paired ? 'IDLE' : 'UNPAIRED',
    result: null,
    direction: 'IN',
    pendingDirection: null,
    offline: options.offline ?? false,
    paired: options.paired,
    queueCount,
    queueExpiredCount: options.queueExpiredCount ?? 0,
  }
}

const isIdentityVisible = (result: PublicResult | null): boolean =>
  (result?.phase === 'MATCH' || result?.phase === 'LATE') && result.identity !== null

export function kioskReducer(state: KioskState, action: KioskAction): KioskState {
  switch (action.type) {
    case 'camera':
      if (!state.paired || state.phase === 'UNPAIRED') return state
      return { ...state, phase: action.phase, result: null, pendingDirection: null }

    case 'result': {
      if (!state.paired) return state
      const result = state.offline && isIdentityVisible(action.result)
        ? stripIdentity(action.result)
        : action.result
      return { ...state, phase: result.phase, result, pendingDirection: null }
    }

    case 'error':
      if (!state.paired) return state
      return {
        ...state,
        phase: 'ERROR',
        result: {
          phase: 'ERROR',
          code: action.code,
          message: action.message,
          requestId: action.requestId ?? null,
        },
        pendingDirection: null,
      }

    case 'queue_stats': {
      const full = action.count >= action.limit
      const recovering = state.phase === 'QUEUE_FULL' && !full
      return {
        ...state,
        queueCount: action.count,
        queueExpiredCount: action.expiredCount,
        phase: full && state.phase === 'OFFLINE_QUEUED'
          ? 'QUEUE_FULL'
          : recovering
            ? 'IDLE'
            : state.phase,
        result:
          full && state.result?.phase === 'OFFLINE_QUEUED'
            ? { phase: 'QUEUE_FULL', queueCount: action.count }
            : recovering
              ? null
              : state.result,
      }
    }

    case 'queue_full':
      return {
        ...state,
        phase: 'QUEUE_FULL',
        result: { phase: 'QUEUE_FULL', queueCount: action.count },
        pendingDirection: null,
      }

    case 'connectivity':
      return {
        ...state,
        offline: action.offline,
        result: action.offline && isIdentityVisible(state.result) ? null : state.result,
        phase: action.offline && isIdentityVisible(state.result) ? 'IDLE' : state.phase,
      }

    case 'paired':
      return action.paired
        ? { ...state, paired: true, phase: state.phase === 'UNPAIRED' ? 'IDLE' : state.phase }
        : { ...initialKioskState({ paired: false, offline: state.offline }), queueCount: state.queueCount, queueExpiredCount: state.queueExpiredCount }

    case 'direction_request':
      if (state.pendingDirection !== null) return state
      return { ...state, pendingDirection: state.direction === 'IN' ? 'OUT' : 'IN' }

    case 'direction_confirm':
      if (state.pendingDirection === null) return state
      return { ...state, direction: state.pendingDirection, pendingDirection: null }

    case 'direction_cancel':
      return { ...state, pendingDirection: null }

    case 'reset':
      return { ...state, phase: state.paired ? 'IDLE' : 'UNPAIRED', result: null, pendingDirection: null }
  }
}

/**
 * Display timeouts from 04 §5.2. AMBIGUOUS intentionally has none: it waits
 * for a staff decision. The UI schedules the reset; the reducer stays pure.
 */
export function phaseTimeoutMs(phase: KioskPhase): number | null {
  switch (phase) {
    case 'DETECTING':
      return 3000
    case 'LIVENESS':
      return 5000
    case 'PROCESSING':
      return 2000
    case 'MATCH':
      return 2000
    case 'LATE':
      return 2500
    case 'NO_MATCH':
      return 2000
    case 'SPOOF_SUSPECT':
      return 2000
    case 'OFFLINE_QUEUED':
      return 2000
    case 'ERROR':
      return 5000
    default:
      return null
  }
}

/** Identity on the public screen is restricted to a confirmed online match. */
export function stripIdentity(result: PublicResult): PublicResult {
  if (result.phase === 'MATCH' || result.phase === 'LATE') {
    return { ...result, identity: null }
  }
  return result
}

function readIdentity(response: VerifyResponse): SafeIdentity | null {
  const name = response.user?.name
  if (typeof name !== 'string' || name.trim() === '') return null
  const classroom = response.user?.classroom
  return {
    name,
    classroom: typeof classroom === 'string' && classroom.trim() !== '' ? classroom : null,
  }
}

const ATTENDANCE_STATUS_BY_VALUE: Record<string, AttendanceStatus> = {
  ON_TIME: 'ON_TIME',
  LATE: 'LATE',
  NORMAL_LEAVE: 'NORMAL_LEAVE',
  EARLY_LEAVE: 'EARLY_LEAVE',
  PROVISIONAL: 'PROVISIONAL',
}

function readAttendanceStatus(value: unknown): AttendanceStatus {
  return typeof value === 'string' ? (ATTENDANCE_STATUS_BY_VALUE[value] ?? 'ON_TIME') : 'ON_TIME'
}

/**
 * Maps an untrusted `verify-face` / `verify-qr` response to the public screen.
 * `identity_number`/NISN and any other user field is never copied.
 * AMBIGUOUS, NO_MATCH, SPOOF_SUSPECT and DUPLICATE cannot carry an identity.
 */
export function toPublicResult(response: VerifyResponse, direction: Direction): PublicResult {
  const attendanceStatus = readAttendanceStatus(response.attendance?.status)
  const recordedAt =
    typeof response.attendance?.recorded_at === 'string' && response.attendance.recorded_at.trim() !== ''
      ? response.attendance.recorded_at
      : null

  switch (response.decision) {
    case 'MATCH': {
      const phase = attendanceStatus === 'LATE' || attendanceStatus === 'EARLY_LEAVE' ? 'LATE' : 'MATCH'
      return {
        phase,
        identity: readIdentity(response),
        direction,
        attendanceStatus,
        recordedAt,
      }
    }
    case 'DUPLICATE':
      return { phase: 'DUPLICATE', direction, attendanceStatus: response.attendance?.status ? attendanceStatus : null, recordedAt }
    case 'NO_MATCH':
      return { phase: 'NO_MATCH', direction }
    case 'AMBIGUOUS':
      return { phase: 'AMBIGUOUS', direction }
    case 'SPOOF_SUSPECT':
      return { phase: 'SPOOF_SUSPECT', direction }
    default:
      return {
        phase: 'ERROR',
        code: typeof response.error?.code === 'string' ? response.error.code : 'INVALID_RESPONSE',
        message:
          typeof response.error?.message === 'string' && response.error.message.trim() !== ''
            ? response.error.message
            : 'Respons verifikasi tidak dikenali. Hubungi petugas.',
        requestId: typeof response.error?.request_id === 'string' ? response.error.request_id : null,
      }
  }
}

/** Fixed, identity-free speech. Server `tts_message` is never spoken verbatim. */
export function ttsForResult(result: PublicResult): string | null {
  switch (result.phase) {
    case 'MATCH':
      return 'Presensi tercatat. Terima kasih.'
    case 'LATE':
      return result.attendanceStatus === 'EARLY_LEAVE'
        ? 'Kepulangan lebih awal tercatat. Menunggu verifikasi petugas.'
        : 'Presensi tercatat. Terlambat.'
    case 'DUPLICATE':
      return 'Presensi hari ini sudah tercatat.'
    case 'NO_MATCH':
      return 'Wajah belum dikenali. Silakan coba lagi atau gunakan kode QR.'
    case 'AMBIGUOUS':
      return 'Perlu konfirmasi petugas. Silakan gunakan kode QR.'
    case 'SPOOF_SUSPECT':
      return 'Gunakan wajah asli. Percobaan ini tidak dicatat.'
    case 'OFFLINE_QUEUED':
      return 'Presensi tersimpan sementara. Menunggu verifikasi.'
    default:
      return null
  }
}
