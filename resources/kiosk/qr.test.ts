import { describe, expect, it } from 'vitest'
import { parseQrPayload } from './qr'

describe('K6 QR payload parsing (format only, no local TOTP)', () => {
  it('parses the server-issued payload', () => {
    expect(parseQrPayload('v1:8f14e45f-ea71-4b2c-9a11-001122334455:492817:176473003')).toEqual({
      userUuid: '8f14e45f-ea71-4b2c-9a11-001122334455',
      otp: '492817',
      step: 176473003,
    })
  })

  it('parses the signed payload issued by TotpService', () => {
    expect(
      parseQrPayload(
        'tatap:qr:v1:8f14e45f-ea71-4b2c-9a11-001122334455:1764730030:492817:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      ),
    ).toEqual({
      userUuid: '8f14e45f-ea71-4b2c-9a11-001122334455',
      otp: '492817',
      step: 176473003,
    })
  })

  it('tolerates surrounding whitespace', () => {
    expect(
      parseQrPayload('  v1:8f14e45f-ea71-4b2c-9a11-001122334455:492817:176473003\n'),
    ).not.toBeNull()
  })

  it.each([
    'v2:8f14e45f-ea71-4b2c-9a11-001122334455:492817:176473003',
    'v1:not-a-uuid:492817:176473003',
    'v1:8f14e45f-ea71-4b2c-9a11-001122334455:12345:176473003',
    'v1:8f14e45f-ea71-4b2c-9a11-001122334455:492817:0',
    'https://example.test/v1:8f14e45f-ea71-4b2c-9a11-001122334455:492817:176473003',
    '',
  ])('rejects malformed payload %j', (payload) => {
    expect(parseQrPayload(payload)).toBeNull()
  })
})
