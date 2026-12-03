// @vitest-environment node
import { createHmac } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createKioskTransport,
  fetchKioskConfig,
  isRecord,
  pairDevice,
  type KioskCredentials,
} from './apiClient'

const credentials: KioskCredentials = {
  deviceId: '0c9d1a7e-6f3b-4c8d-9e2a-111122223333',
  deviceToken: 'tk1.device.nonce.mac',
  hmacSecret: 'ab'.repeat(32),
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

type FetchStub = { mock: { calls: Array<[string, RequestInit]> } }

function stubFetch(response: Response): FetchStub {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock as unknown as FetchStub
}

function firstCall(fetchMock: FetchStub): { url: string; init: RequestInit } {
  const call = fetchMock.mock.calls[0]
  if (call === undefined) throw new Error('fetch was not called')
  const [url, init] = call
  return { url, init }
}

function expectServerSignature(init: RequestInit, rawBody: string): void {
  const headers = init.headers
  if (!isRecord(headers)) throw new Error('headers must be a plain object')
  const timestamp = headers['X-Timestamp']
  const signature = headers['X-Signature']
  if (typeof timestamp !== 'string' || typeof signature !== 'string') {
    throw new Error('X-Timestamp and X-Signature are required')
  }
  expect(headers.Authorization).toBe(`Bearer ${credentials.deviceToken}`)
  expect(headers['X-Device-Id']).toBe(credentials.deviceId)
  expect(Math.abs(Date.now() / 1000 - Number(timestamp))).toBeLessThan(5)
  expect(signature).toBe(createHmac('sha256', credentials.hmacSecret).update(`${timestamp}.${rawBody}`).digest('hex'))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AuthenticateKioskDevice HMAC contract', () => {
  it('signs verify-face as HMAC-SHA256(timestamp + "." + raw JSON body)', async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        decision: 'MATCH',
        user: { name: 'Budi Santoso', classroom: 'XI IPA 2' },
        attendance: { status: 'ON_TIME' },
      }),
    )

    const response = await createKioskTransport(credentials).verifyFace({
      faceCropBase64: '/9j/4AAQ',
      direction: 'IN',
      clientEventId: '10000000-0000-4000-8000-000000000001',
      clientTimestamp: '2026-12-04T06:47:00.000Z',
    })

    expect(response.decision).toBe('MATCH')
    const { url, init } = firstCall(fetchMock)
    expect(url).toBe('/api/v1/kiosk/verify-face')
    expect(init.method).toBe('POST')
    const rawBody = String(init.body)
    expect(JSON.parse(rawBody)).toEqual({
      client_event_id: '10000000-0000-4000-8000-000000000001',
      direction: 'IN',
      client_timestamp: '2026-12-04T06:47:00.000Z',
      face_crop_base64: '/9j/4AAQ',
    })
    expectServerSignature(init, rawBody)
  })

  it('signs config GET over the empty body suffix', async () => {
    const fetchMock = stubFetch(jsonResponse({ data: { device: { id: 'd1' } } }))

    await fetchKioskConfig(credentials)

    const { url, init } = firstCall(fetchMock)
    expect(url).toBe('/api/v1/kiosk/config')
    expect(init.method).toBe('GET')
    expect(init.body).toBeUndefined()
    expectServerSignature(init, '')
  })
})

describe('kiosk response handling', () => {
  it('returns a NO_MATCH verification outcome instead of throwing on 422', async () => {
    stubFetch(
      jsonResponse({ error: { code: 'NO_MATCH', message: 'Wajah tidak dikenali.', request_id: '01J' } }, 422),
    )

    const response = await createKioskTransport(credentials).verifyQr({
      qrPayload: `v1:10000000-0000-4000-8000-000000000001:123456:176473003`,
      direction: 'IN',
      clientEventId: '10000000-0000-4000-8000-000000000002',
      clientTimestamp: '2026-12-04T06:47:00.000Z',
    })

    expect(response.decision).toBe('NO_MATCH')
    expect(response.error?.request_id).toBe('01J')
  })

  it('throws a KioskHttpError when the device token is rejected', async () => {
    stubFetch(jsonResponse({ error: { code: 'DEVICE_REVOKED', message: 'Perangkat dicabut.', request_id: '01K' } }, 401))

    await expect(
      createKioskTransport(credentials).verifyFace({
        faceCropBase64: '/9j/4AAQ',
        direction: 'IN',
        clientEventId: '10000000-0000-4000-8000-000000000003',
        clientTimestamp: '2026-12-04T06:47:00.000Z',
      }),
    ).rejects.toMatchObject({ status: 401, code: 'DEVICE_REVOKED', requestId: '01K' })
  })

  it('maps sync-batch SYNCED/REJECTED results to the queue acknowledgement vocabulary', async () => {
    const results = [
      { client_event_id: 'a', status: 'SYNCED', result: 'SYNCED', attendance_status: 'ON_TIME' },
      { client_event_id: 'b', status: 'REJECTED', result: 'REJECTED', reason: 'CLOCK_SKEW' },
      { client_event_id: 'c', status: 'DUPLICATE', result: 'DUPLICATE' },
    ]
    const fetchMock = stubFetch(jsonResponse({ data: { results, summary: {} }, results }))

    const response = await createKioskTransport(credentials).syncBatch([])

    expect(response.results).toEqual([
      { client_event_id: 'a', result: 'ACCEPTED', attendance_status: 'ON_TIME' },
      { client_event_id: 'b', result: 'CONFLICT', reason: 'CLOCK_SKEW' },
      { client_event_id: 'c', result: 'DUPLICATE' },
    ])
    const { init } = firstCall(fetchMock)
    expect(JSON.parse(String(init.body))).toEqual({ events: [] })
  })

  it('returns the issued token and secret from pairing', async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        data: {
          device_id: credentials.deviceId,
          code: 'KIOSK-UTAMA-01',
          name: 'Gerbang Utama',
          location: 'Lobby',
          device_token: credentials.deviceToken,
          hmac_secret: credentials.hmacSecret,
        },
      }),
    )

    const paired = await pairDevice('  ABCD1234 ')

    expect(paired.credentials).toEqual(credentials)
    expect(paired.device.code).toBe('KIOSK-UTAMA-01')
    const { url, init } = firstCall(fetchMock)
    expect(url).toBe('/api/v1/kiosk/pair')
    expect(JSON.parse(String(init.body))).toEqual({ pairing_code: 'ABCD1234' })
    expect(init.headers).not.toHaveProperty('X-Signature')
  })
})
