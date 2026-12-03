export type ParsedQrPayload = {
  userUuid: string
  otp: string
  step: number
}

const QR_PATTERN =
  /^v1:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):([0-9]{6}):([0-9]{1,15})$/i

/**
 * Parses the server-issued `v1:<user_uuid>:<otp>:<step>` payload.
 * Format only: expiry and replay are decided by the server (03 §4.4).
 */
export function parseQrPayload(value: string): ParsedQrPayload | null {
  const match = QR_PATTERN.exec(value.trim())
  if (match === null) return null
  const [, userUuid, otp, step] = match
  if (userUuid === undefined || otp === undefined || step === undefined) return null
  const parsedStep = Number(step)
  if (!Number.isSafeInteger(parsedStep) || parsedStep <= 0) return null
  return { userUuid, otp, step: parsedStep }
}
