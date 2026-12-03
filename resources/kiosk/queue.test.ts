import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  MAX_BATCH_BYTES,
  MAX_BATCH_EVENTS,
  MAX_QUEUE_AGE_MS,
  MAX_QUEUE_EVENTS,
  QueueFullError,
  DuplicateEventError,
  base64Bytes,
  openKioskQueue,
  type KioskQueue,
} from './queue'

let queue: KioskQueue

beforeEach(async () => {
  queue = await openKioskQueue(new IDBFactory())
})

function input(index: number, crop = 'AAAA', now = 1_000) {
  return {
    clientEventId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    direction: index % 2 === 0 ? ('IN' as const) : ('OUT' as const),
    clientTimestamp: new Date(now + index).toISOString(),
    faceCropBase64: crop,
    now,
  }
}

describe('OFFLINE-04 queue cap, TTL, and no identity', () => {
  it('keeps exactly 500 events and refuses the 501st without deleting old rows', async () => {
    for (let index = 0; index < MAX_QUEUE_EVENTS; index += 1) {
      await queue.enqueue(input(index))
    }
    expect(await queue.list()).toHaveLength(MAX_QUEUE_EVENTS)

    await expect(queue.enqueue(input(MAX_QUEUE_EVENTS))).rejects.toBeInstanceOf(QueueFullError)
    const events = await queue.list()
    expect(events).toHaveLength(MAX_QUEUE_EVENTS)
    expect(events.some((event) => event.clientEventId === input(MAX_QUEUE_EVENTS).clientEventId)).toBe(false)
    expect(events[0]?.clientEventId).toBe(input(0).clientEventId)
  })

  it('stores only crop, direction, client id, and timestamps', async () => {
    const event = await queue.enqueue(input(1))
    expect(Object.keys(event).sort()).toEqual(
      ['clientEventId', 'clientTimestamp', 'direction', 'enqueuedAt', 'expiresAt', 'expired', 'faceCropBase64'].sort(),
    )
    expect(JSON.stringify(event)).not.toMatch(/name|classroom|nisn|embedding|status/i)
  })

  it('marks >24h events expired, drops the crop, and excludes them from sync batches', async () => {
    await queue.enqueue(input(1, 'AAAA', 0))
    const marked = await queue.markExpired(MAX_QUEUE_AGE_MS + 1)
    expect(marked).toBe(1)

    const [event] = await queue.list()
    expect(event).toMatchObject({ expired: true, faceCropBase64: '' })
    expect(await queue.takeBatch(MAX_QUEUE_AGE_MS + 1)).toHaveLength(0)

    const stats = await queue.stats(MAX_QUEUE_AGE_MS + 1)
    expect(stats).toMatchObject({ total: 1, expired: 1, active: 0 })
  })

  it('deletes expired rows only through the explicit operator action', async () => {
    await queue.enqueue(input(1, 'AAAA', 0))
    await queue.enqueue(input(2, 'AAAA', 0))
    await queue.markExpired(MAX_QUEUE_AGE_MS + 1)
    expect(await queue.list()).toHaveLength(2)

    expect(await queue.clearExpired()).toBe(2)
    expect(await queue.list()).toHaveLength(0)
  })

  it('rejects a duplicate client_event_id instead of overwriting', async () => {
    await queue.enqueue(input(1, 'AAAA'))
    await expect(queue.enqueue(input(1, 'BBBB'))).rejects.toBeInstanceOf(DuplicateEventError)
    const [event] = await queue.list()
    expect(event?.faceCropBase64).toBe('AAAA')
  })
})

describe('OFFLINE-01/OFFLINE-05 ordered batches within 100 events and 8 MB', () => {
  it('returns at most 100 events ordered by client timestamp', async () => {
    for (let index = 0; index < 101; index += 1) {
      await queue.enqueue(input(index, 'AAAA', 1_000))
    }
    const batch = await queue.takeBatch(2_000)
    expect(batch).toHaveLength(MAX_BATCH_EVENTS)
    expect(batch[0]?.clientTimestamp).toBe(input(0).clientTimestamp)
    expect(batch.at(-1)?.clientTimestamp).toBe(input(99).clientTimestamp)
  })

  it('stops before the 8 MB payload cap', async () => {
    const crop = 'A'.repeat(200_000)
    for (let index = 0; index < 60; index += 1) {
      await queue.enqueue(input(index, crop, 1_000))
    }
    const batch = await queue.takeBatch(2_000)
    const bytes = batch.reduce((total, event) => total + base64Bytes(event.faceCropBase64), 0)
    expect(batch.length).toBeLessThan(MAX_BATCH_EVENTS)
    expect(bytes).toBeLessThanOrEqual(MAX_BATCH_BYTES)
  })

  it('removes an acknowledged event and keeps non-expired data intact', async () => {
    await queue.enqueue(input(1))
    await queue.enqueue(input(2))
    await queue.acknowledge(input(1).clientEventId)
    const events = await queue.list()
    expect(events).toHaveLength(1)
    expect(events[0]?.clientEventId).toBe(input(2).clientEventId)
  })
})
