import { describe, expect, it } from 'vitest'
import {
  QUEUE_LIMIT,
  initialKioskState,
  kioskReducer,
  phaseTimeoutMs,
  toPublicResult,
  ttsForResult,
} from './state'
import type { VerifyResponse } from './types'

const base = () => initialKioskState({ paired: true })

describe('kiosk state machine (K1-K8)', () => {
  it('boots unpaired and ignores camera/result actions until paired', () => {
    const unpaired = initialKioskState({ paired: false })
    expect(unpaired.phase).toBe('UNPAIRED')

    const afterCamera = kioskReducer(unpaired, { type: 'camera', phase: 'PROCESSING' })
    expect(afterCamera.phase).toBe('UNPAIRED')

    const afterResult = kioskReducer(
      unpaired,
      { type: 'result', result: { phase: 'NO_MATCH', direction: 'IN' } },
    )
    expect(afterResult.phase).toBe('UNPAIRED')
    expect(afterResult.result).toBeNull()
  })

  it('requires a second tap to change direction', () => {
    const requested = kioskReducer(base(), { type: 'direction_request' })
    expect(requested.pendingDirection).toBe('OUT')
    expect(requested.direction).toBe('IN')

    const confirmed = kioskReducer(requested, { type: 'direction_confirm' })
    expect(confirmed.direction).toBe('OUT')
    expect(confirmed.pendingDirection).toBeNull()
  })

  it('retains exactly 500 events and surfaces queue-full at the 501st', () => {
    const full = kioskReducer(base(), { type: 'queue_stats', count: QUEUE_LIMIT, expiredCount: 0, limit: QUEUE_LIMIT })
    expect(full.queueCount).toBe(500)

    const offlineQueued = kioskReducer(
      { ...full, phase: 'OFFLINE_QUEUED', result: { phase: 'OFFLINE_QUEUED', direction: 'IN', queueNumber: 500 } },
      { type: 'queue_full', count: 500 },
    )
    expect(offlineQueued.phase).toBe('QUEUE_FULL')
    expect(offlineQueued.result).toMatchObject({ phase: 'QUEUE_FULL', queueCount: 500 })
  })

  it('recovers from queue-full after the queue drains below the cap', () => {
    const full = kioskReducer(base(), {
      type: 'queue_full',
      count: QUEUE_LIMIT,
    })
    expect(full.phase).toBe('QUEUE_FULL')

    const recovered = kioskReducer(full, {
      type: 'queue_stats',
      count: QUEUE_LIMIT - 1,
      expiredCount: 0,
      limit: QUEUE_LIMIT,
    })
    expect(recovered).toMatchObject({ phase: 'IDLE', result: null, queueCount: QUEUE_LIMIT - 1 })
  })

  it('clears a visible identity the moment connectivity drops', () => {
    const matched = kioskReducer(base(), {
      type: 'result',
      result: {
        phase: 'MATCH',
        identity: { name: 'Budi Santoso', classroom: 'XI IPA 2' },
        direction: 'IN',
        attendanceStatus: 'ON_TIME',
        recordedAt: '2026-12-03T06:47:12+07:00',
      },
    })
    expect(matched.result).toMatchObject({ identity: { name: 'Budi Santoso' } })

    const offline = kioskReducer(matched, { type: 'connectivity', offline: true })
    expect(offline.result).toBeNull()
    expect(offline.phase).toBe('IDLE')
  })

  it('never keeps identity on an offline result even if one arrives late', () => {
    const offline = { ...base(), offline: true }
    const matched = kioskReducer(offline, {
      type: 'result',
      result: {
        phase: 'MATCH',
        identity: { name: 'Budi Santoso', classroom: 'XI IPA 2' },
        direction: 'IN',
        attendanceStatus: 'ON_TIME',
        recordedAt: null,
      },
    })
    expect(matched.result).toMatchObject({ phase: 'MATCH', identity: null })
  })

  it('falls back to UNPAIRED and clears a visible identity when the device is revoked', () => {
    const matched = kioskReducer(base(), {
      type: 'result',
      result: {
        phase: 'MATCH',
        identity: { name: 'Budi Santoso', classroom: 'XI IPA 2' },
        direction: 'IN',
        attendanceStatus: 'ON_TIME',
        recordedAt: null,
      },
    })
    const revoked = kioskReducer(matched, { type: 'paired', paired: false })
    expect(revoked).toMatchObject({ phase: 'UNPAIRED', paired: false, result: null })
  })

  it('uses the documented display timeouts and waits on staff for AMBIGUOUS', () => {
    expect(phaseTimeoutMs('DETECTING')).toBe(3000)
    expect(phaseTimeoutMs('LIVENESS')).toBe(5000)
    expect(phaseTimeoutMs('PROCESSING')).toBe(2000)
    expect(phaseTimeoutMs('MATCH')).toBe(2000)
    expect(phaseTimeoutMs('LATE')).toBe(2500)
    expect(phaseTimeoutMs('AMBIGUOUS')).toBeNull()
    expect(phaseTimeoutMs('QUEUE_FULL')).toBeNull()
  })
})

describe('public result mapping (UX-02, KIOSK-02)', () => {
  it('maps MATCH to the minimum identity and never copies NISN or unknown fields', () => {
    const response: VerifyResponse = {
      decision: 'MATCH',
      user: { name: 'Budi Santoso', classroom: 'XI IPA 2' },
      attendance: { status: 'ON_TIME', recorded_at: '2026-12-03T06:47:12+07:00' },
      tts_message: 'Selamat pagi, Budi Santoso. Kelas sebelas IPA dua.',
    }
    Object.assign(response.user ?? {}, {
      identity_number: '0078123456',
      nisn: '0078123456',
      photo_url: '/private/budi.jpg',
    })

    const result = toPublicResult(response, 'IN')
    expect(result).toEqual({
      phase: 'MATCH',
      identity: { name: 'Budi Santoso', classroom: 'XI IPA 2' },
      direction: 'IN',
      attendanceStatus: 'ON_TIME',
      recordedAt: '2026-12-03T06:47:12+07:00',
    })
    expect(JSON.stringify(result)).not.toContain('0078123456')
    expect(JSON.stringify(result)).not.toContain('budi.jpg')
  })

  it('maps LATE and EARLY_LEAVE to the amber phase', () => {
    expect(
      toPublicResult(
        { decision: 'MATCH', user: { name: 'Ani' }, attendance: { status: 'LATE' } },
        'IN',
      ).phase,
    ).toBe('LATE')
    expect(
      toPublicResult(
        { decision: 'MATCH', user: { name: 'Ani' }, attendance: { status: 'EARLY_LEAVE' } },
        'OUT',
      ),
    ).toMatchObject({ phase: 'LATE', attendanceStatus: 'EARLY_LEAVE' })
  })

  it.each(['AMBIGUOUS', 'NO_MATCH', 'SPOOF_SUSPECT', 'DUPLICATE'] as const)(
    'drops any user object on %s',
    (decision) => {
      const result = toPublicResult(
        {
          decision,
          user: { name: 'Budi Santoso', classroom: 'XI IPA 2' },
          attendance: { status: 'ON_TIME' },
        },
        'IN',
      )
      expect(result).not.toHaveProperty('identity')
      expect(JSON.stringify(result)).not.toContain('Budi Santoso')
      expect(JSON.stringify(result)).not.toContain('XI IPA 2')
    },
  )

  it('maps an unknown decision to a safe error envelope', () => {
    const result = toPublicResult({ decision: 'SOMETHING_NEW' }, 'IN')
    expect(result).toMatchObject({ phase: 'ERROR', code: 'INVALID_RESPONSE' })
  })

  it('speaks only static status text, never an identity', () => {
    for (const decision of ['MATCH', 'LATE', 'NO_MATCH', 'AMBIGUOUS', 'SPOOF_SUSPECT', 'OFFLINE_QUEUED'] as const) {
      const text = ttsForResult(
        decision === 'OFFLINE_QUEUED'
          ? { phase: 'OFFLINE_QUEUED', direction: 'IN', queueNumber: 1 }
          : decision === 'MATCH' || decision === 'LATE'
            ? {
                phase: decision,
                identity: { name: 'Budi Santoso', classroom: 'XI IPA 2' },
                direction: 'IN',
                attendanceStatus: 'ON_TIME',
                recordedAt: null,
              }
            : { phase: decision, direction: 'IN' },
      )
      expect(text).not.toMatch(/Budi|Santoso|XI IPA/)
    }
  })
})
