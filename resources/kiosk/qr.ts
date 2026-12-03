export type ParsedQrPayload = {
  userUuid: string
  otp: string
  step: number
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

// Legacy short form kept for older cards: v1:<uuid>:<otp>:<step>
const LEGACY_PATTERN = new RegExp(`^v1:(${UUID}):([0-9]{6}):([0-9]{1,15})$`, 'i')
// Server-issued signed form (TotpService::issuePayload): tatap:qr:v1:<uuid>:<issued_ts>:<otp>:<sig>
const SIGNED_PATTERN = new RegExp(`^tatap:qr:v1:(${UUID}):([0-9]{9,12}):([0-9]{6,8}):([0-9a-f]{8,128})$`, 'i')

const STEP_SECONDS = 10

/**
 * Parses the payload rendered on the student card. Format only: authenticity,
 * expiry and replay are decided by `POST /api/v1/kiosk/verify-qr` (03 §4.4).
 */
export function parseQrPayload(value: string): ParsedQrPayload | null {
  const raw = value.trim()

  const signed = SIGNED_PATTERN.exec(raw)
  if (signed !== null) {
    const [, userUuid, issuedTs, otp] = signed
    if (userUuid === undefined || issuedTs === undefined || otp === undefined) return null
    return { userUuid, otp, step: Math.floor(Number(issuedTs) / STEP_SECONDS) }
  }

  const legacy = LEGACY_PATTERN.exec(raw)
  if (legacy !== null) {
    const [, userUuid, otp, step] = legacy
    if (userUuid === undefined || otp === undefined || step === undefined) return null
    const parsedStep = Number(step)
    if (!Number.isSafeInteger(parsedStep) || parsedStep <= 0) return null
    return { userUuid, otp, step: parsedStep }
  }

  return null
}
