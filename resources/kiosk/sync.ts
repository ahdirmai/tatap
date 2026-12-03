import type { KioskQueue, QueuedFaceEvent } from './queue'
import { MAX_BATCH_BYTES, MAX_BATCH_EVENTS, base64Bytes } from './queue'
import type { KioskTransport, SyncEventPayload, SyncItemResult } from './types'

export type FlushSummary = {
  sent: number
  accepted: number
  duplicate: number
  conflict: number
  retained: number
}

export function toSyncPayload(event: QueuedFaceEvent): SyncEventPayload | null {
  if (event.expired || event.faceCropBase64 === '') return null
  return {
    client_event_id: event.clientEventId,
    direction: event.direction,
    client_timestamp: event.clientTimestamp,
    face_crop_base64: event.faceCropBase64,
    gate_pass_token: null,
  }
}

/** Mirrors the sync-batch limits so a malformed batch cannot be built client-side. */
export function buildSyncPayloads(events: QueuedFaceEvent[]): SyncEventPayload[] {
  const payloads: SyncEventPayload[] = []
  let bytes = 0
  for (const event of events) {
    if (payloads.length >= MAX_BATCH_EVENTS) break
    const payload = toSyncPayload(event)
    if (payload === null) continue
    const size = base64Bytes(payload.face_crop_base64)
    if (bytes + size > MAX_BATCH_BYTES) break
    payloads.push(payload)
    bytes += size
  }
  return payloads
}

function isSyncItemResult(item: unknown): item is SyncItemResult {
  if (typeof item !== 'object' || item === null) return false
  if (!('client_event_id' in item) || typeof item.client_event_id !== 'string') return false
  if (!('result' in item) || typeof item.result !== 'string') return false
  return item.result === 'ACCEPTED' || item.result === 'DUPLICATE' || item.result === 'CONFLICT'
}

function normalizeResults(value: unknown): SyncItemResult[] {
  if (typeof value !== 'object' || value === null || !('results' in value)) return []
  return Array.isArray(value.results) ? value.results.filter(isSyncItemResult) : []
}

/**
 * Sends one batch and acknowledges only terminal server results.
 * CONFLICT, unknown, or missing results stay queued with their crop intact so a
 * retry can reuse the same client_event_id without duplicating attendance.
 */
export async function flushQueue(
  queue: KioskQueue,
  transport: Pick<KioskTransport, 'syncBatch'>,
  now = Date.now(),
): Promise<FlushSummary> {
  const events = await queue.takeBatch(now)
  if (events.length === 0) {
    return { sent: 0, accepted: 0, duplicate: 0, conflict: 0, retained: 0 }
  }

  const payloads = buildSyncPayloads(events)
  const response = await transport.syncBatch(payloads)
  const results = normalizeResults(response)
  const byId = new Map(results.map((result) => [result.client_event_id, result]))

  let accepted = 0
  let duplicate = 0
  let conflict = 0
  let retained = 0

  for (const event of events) {
    const result = byId.get(event.clientEventId)
    if (result?.result === 'ACCEPTED') {
      await queue.acknowledge(event.clientEventId)
      accepted += 1
    } else if (result?.result === 'DUPLICATE') {
      await queue.acknowledge(event.clientEventId)
      duplicate += 1
    } else {
      if (result?.result === 'CONFLICT') conflict += 1
      retained += 1
    }
  }

  return { sent: events.length, accepted, duplicate, conflict, retained }
}

/** Drains up to the 500-event cap in 100-event batches, stopping when stuck. */
export async function drainQueue(
  queue: KioskQueue,
  transport: Pick<KioskTransport, 'syncBatch'>,
  now = Date.now(),
): Promise<FlushSummary> {
  const total: FlushSummary = { sent: 0, accepted: 0, duplicate: 0, conflict: 0, retained: 0 }
  for (let batch = 0; batch < 5; batch += 1) {
    const summary = await flushQueue(queue, transport, now)
    total.sent += summary.sent
    total.accepted += summary.accepted
    total.duplicate += summary.duplicate
    total.conflict += summary.conflict
    total.retained = summary.retained
    if (summary.accepted + summary.duplicate === 0) break
  }
  return total
}
