import type { Direction } from './types'

export const QUEUE_DB_NAME = 'tatap-kiosk'
const QUEUE_DB_VERSION = 1
export const QUEUE_STORE = 'face_events'
export const MAX_QUEUE_EVENTS = 500
export const MAX_QUEUE_AGE_MS = 24 * 60 * 60 * 1000
export const MAX_BATCH_EVENTS = 100
export const MAX_BATCH_BYTES = 8 * 1024 * 1024

export type QueuedFaceEvent = {
  clientEventId: string
  direction: Direction
  clientTimestamp: string
  /** Base64 JPEG crop. Cleared when the event expires or is acknowledged. */
  faceCropBase64: string
  enqueuedAt: number
  expiresAt: number
  expired: boolean
}

export type EnqueueInput = {
  clientEventId: string
  direction: Direction
  clientTimestamp: string
  faceCropBase64: string
  now?: number
}

export type QueueStats = {
  total: number
  expired: number
  active: number
  full: boolean
  oldestExpiresAt: number | null
}

export class QueueFullError extends Error {
  readonly count: number
  constructor(count: number) {
    super(`Kiosk offline queue is full (${count}/${MAX_QUEUE_EVENTS}).`)
    this.name = 'QueueFullError'
    this.count = count
  }
}

export class DuplicateEventError extends Error {
  constructor(clientEventId: string) {
    super(`client_event_id ${clientEventId} is already queued.`)
    this.name = 'DuplicateEventError'
  }
}

export function base64Bytes(value: string): number {
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0
  return Math.floor((value.length * 3) / 4) - padding
}

function done(tx: IDBTransaction): Promise<void> {
  const { promise, resolve, reject } = Promise.withResolvers<void>()
  tx.oncomplete = () => resolve()
  tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
  tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  return promise
}

function resultOf<T>(request: IDBRequest<T>): Promise<T> {
  const { promise, resolve, reject } = Promise.withResolvers<T>()
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
  return promise
}

export class KioskQueue {
  private readonly db: IDBDatabase

  constructor(db: IDBDatabase) {
    this.db = db
  }

  async enqueue(input: EnqueueInput): Promise<QueuedFaceEvent> {
    const now = input.now ?? Date.now()
    const event: QueuedFaceEvent = {
      clientEventId: input.clientEventId,
      direction: input.direction,
      clientTimestamp: input.clientTimestamp,
      faceCropBase64: input.faceCropBase64,
      enqueuedAt: now,
      expiresAt: now + MAX_QUEUE_AGE_MS,
      expired: false,
    }

    return new Promise<QueuedFaceEvent>((resolve, reject) => {
      const tx = this.db.transaction(QUEUE_STORE, 'readwrite')
      const store = tx.objectStore(QUEUE_STORE)
      let rejection: Error | null = null

      const countRequest = store.count()
      countRequest.onsuccess = () => {
        if (countRequest.result >= MAX_QUEUE_EVENTS) {
          rejection = new QueueFullError(countRequest.result)
          tx.abort()
          return
        }
        const addRequest = store.add(event)
        addRequest.onerror = () => {
          rejection =
            addRequest.error?.name === 'ConstraintError'
              ? new DuplicateEventError(input.clientEventId)
              : (addRequest.error ?? new Error('Could not queue kiosk event'))
        }
      }

      tx.oncomplete = () => resolve(event)
      tx.onabort = () =>
        reject(rejection ?? tx.error ?? new Error('Could not queue kiosk event'))
    })
  }

  async list(): Promise<QueuedFaceEvent[]> {
    const tx = this.db.transaction(QUEUE_STORE, 'readonly')
    const events = await resultOf(tx.objectStore(QUEUE_STORE).getAll())
    await done(tx)
    return events.sort(
      (a, b) =>
        a.clientTimestamp.localeCompare(b.clientTimestamp) || a.enqueuedAt - b.enqueuedAt,
    )
  }

  /** Marks aged events as expired and drops their crop. Never deletes the row. */
  async markExpired(now = Date.now()): Promise<number> {
    const tx = this.db.transaction(QUEUE_STORE, 'readwrite')
    const store = tx.objectStore(QUEUE_STORE)
    let marked = 0

    const cursorRequest = store.openCursor()
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result
      if (!cursor) return
      const event = cursor.value as QueuedFaceEvent
      if (!event.expired && event.expiresAt <= now) {
        marked += 1
        cursor.update({ ...event, expired: true, faceCropBase64: '' })
      }
      cursor.continue()
    }

    await done(tx)
    return marked
  }

  async takeBatch(now = Date.now()): Promise<QueuedFaceEvent[]> {
    const events = await this.list()
    const batch: QueuedFaceEvent[] = []
    let bytes = 0

    for (const event of events) {
      if (event.expired || event.expiresAt <= now || event.faceCropBase64 === '') continue
      const size = base64Bytes(event.faceCropBase64)
      if (batch.length >= MAX_BATCH_EVENTS) break
      if (bytes + size > MAX_BATCH_BYTES) break
      batch.push(event)
      bytes += size
    }

    return batch
  }

  async acknowledge(clientEventId: string): Promise<void> {
    const tx = this.db.transaction(QUEUE_STORE, 'readwrite')
    tx.objectStore(QUEUE_STORE).delete(clientEventId)
    await done(tx)
  }

  /** Explicit operator action from K8. Expired rows are not silently purged. */
  async clearExpired(): Promise<number> {
    const tx = this.db.transaction(QUEUE_STORE, 'readwrite')
    const store = tx.objectStore(QUEUE_STORE)
    let deleted = 0

    const cursorRequest = store.openCursor()
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result
      if (!cursor) return
      const event = cursor.value as QueuedFaceEvent
      if (event.expired) {
        deleted += 1
        cursor.delete()
      }
      cursor.continue()
    }

    await done(tx)
    return deleted
  }

  async stats(now = Date.now()): Promise<QueueStats> {
    const events = await this.list()
    const expired = events.filter((event) => event.expired || event.expiresAt <= now).length
    const oldest = events.filter((event) => !event.expired).at(0)
    return {
      total: events.length,
      expired,
      active: events.length - expired,
      full: events.length >= MAX_QUEUE_EVENTS,
      oldestExpiresAt: oldest?.expiresAt ?? null,
    }
  }
}

export function openKioskQueue(
  factory: IDBFactory = indexedDB,
): Promise<KioskQueue> {
  const { promise, resolve, reject } = Promise.withResolvers<KioskQueue>()
  const request = factory.open(QUEUE_DB_NAME, QUEUE_DB_VERSION)
  request.onupgradeneeded = () => {
    const db = request.result
    if (db.objectStoreNames.contains(QUEUE_STORE)) return
    const store = db.createObjectStore(QUEUE_STORE, { keyPath: 'clientEventId' })
    store.createIndex('enqueuedAt', 'enqueuedAt')
    store.createIndex('expiresAt', 'expiresAt')
  }
  request.onsuccess = () => resolve(new KioskQueue(request.result))
  request.onerror = () => reject(request.error ?? new Error('Could not open kiosk queue'))
  return promise
}
