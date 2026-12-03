import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openKioskQueue, type KioskQueue } from './queue'
import { buildSyncPayloads, drainQueue, flushQueue, toSyncPayload } from './sync'
import type { KioskTransport, SyncBatchResponse, SyncEventPayload } from './types'

let queue: KioskQueue

beforeEach(async () => {
  queue = await openKioskQueue(new IDBFactory())
})

function event(index: number, now = 1_000) {
  return {
    clientEventId: `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    direction: 'IN' as const,
    clientTimestamp: new Date(now + index).toISOString(),
    faceCropBase64: 'AAAA',
    now,
  }
}

function transport(
  handler: (events: SyncEventPayload[]) => SyncBatchResponse,
): Pick<KioskTransport, 'syncBatch'> {
  return { syncBatch: vi.fn(async (events: SyncEventPayload[]) => handler(events)) }
}

describe('OFFLINE-01/OFFLINE-02 idempotent sync reconciliation', () => {
  it('acknowledges ACCEPTED and DUPLICATE, keeps CONFLICT, and preserves per-item results', async () => {
    await queue.enqueue(event(1))
    await queue.enqueue(event(2))
    await queue.enqueue(event(3))

    const batchTransport = transport(() => ({
      results: [
        { client_event_id: event(1).clientEventId, result: 'ACCEPTED', attendance_status: 'ON_TIME' },
        { client_event_id: event(2).clientEventId, result: 'DUPLICATE' },
        { client_event_id: event(3).clientEventId, result: 'CONFLICT', reason: 'CLOCK_SKEW' },
      ],
    }))

    const summary = await flushQueue(queue, batchTransport, 2_000)
    expect(summary).toEqual({ sent: 3, accepted: 1, duplicate: 1, conflict: 1, retained: 1 })

    const remaining = await queue.list()
    expect(remaining.map((item) => item.clientEventId)).toEqual([event(3).clientEventId])
    expect(remaining[0]?.faceCropBase64).toBe('AAAA')
  })

  it('retries with the same client_event_id and can then acknowledge the prior conflict', async () => {
    await queue.enqueue(event(1))
    const first = transport(() => ({
      results: [{ client_event_id: event(1).clientEventId, result: 'CONFLICT', reason: 'CLOCK_SKEW' }],
    }))
    await flushQueue(queue, first, 2_000)

    const retryBatches: SyncEventPayload[][] = []
    const retry = transport((events) => {
      retryBatches.push(events)
      return {
        results: [{ client_event_id: event(1).clientEventId, result: 'DUPLICATE' }],
      }
    })
    const summary = await flushQueue(queue, retry, 2_000)

    expect(summary).toMatchObject({ sent: 1, duplicate: 1, retained: 0 })
    expect(await queue.list()).toHaveLength(0)

    expect(retryBatches[0]?.[0]?.client_event_id).toBe(event(1).clientEventId)
  })

  it('keeps events the server did not return and never invents an ACK', async () => {
    await queue.enqueue(event(1))
    await queue.enqueue(event(2))
    const partial = transport(() => ({
      results: [{ client_event_id: event(1).clientEventId, result: 'ACCEPTED' }],
    }))

    const summary = await flushQueue(queue, partial, 2_000)
    expect(summary).toMatchObject({ sent: 2, accepted: 1, retained: 1 })
    expect((await queue.list()).map((item) => item.clientEventId)).toEqual([event(2).clientEventId])
  })

  it('drains 101 events in deterministic 100 + 1 batches', async () => {
    for (let index = 0; index < 101; index += 1) {
      await queue.enqueue(event(index, 1_000))
    }
    const calls: number[] = []
    const batchTransport = transport((events) => {
      calls.push(events.length)
      return {
        results: events.map((item) => ({
          client_event_id: item.client_event_id,
          result: 'ACCEPTED' as const,
        })),
      }
    })

    const summary = await drainQueue(queue, batchTransport, 2_000)
    expect(calls).toEqual([100, 1])
    expect(summary).toMatchObject({ sent: 101, accepted: 101, retained: 0 })
    expect(await queue.list()).toHaveLength(0)
  })

  it('never includes identity or queue metadata in the sync payload', async () => {
    await queue.enqueue(event(1))
    const [payload] = buildSyncPayloads(await queue.list())
    expect(payload).toEqual({
      client_event_id: event(1).clientEventId,
      direction: 'IN',
      client_timestamp: event(1).clientTimestamp,
      face_crop_base64: 'AAAA',
      gate_pass_token: null,
    })
    expect(toSyncPayload({ ...(await queue.list())[0]!, expired: true })).toBeNull()
  })
})
