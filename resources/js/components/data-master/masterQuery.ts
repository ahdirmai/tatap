export const MASTER_QUERY_KEYS = [
  'view',
  'q',
  'page',
  'per',
  'sort',
  'dir',
  'rombel',
  'status',
  'consent',
  'enrollment',
  'detail',
  'review',
  'ids',
] as const

export type MasterQueryState = {
  page: number
  per: 50 | 100
  view?: string
  q?: string
  sort?: string
  dir?: 'asc' | 'desc'
  rombel?: string
  status?: string
  consent?: string
  enrollment?: string
  detail?: string
  review?: string
  ids?: string
}

const RESETS_PAGE = new Set([
  'view',
  'q',
  'sort',
  'dir',
  'rombel',
  'status',
  'consent',
  'enrollment',
])

export function parseMasterSearch(search: string): {
  state: MasterQueryState
  removed: string[]
} {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const removed: string[] = []
  const state: MasterQueryState = { page: 1, per: 50 }
  const writable = state as Record<string, unknown>

  for (const [key, raw] of params) {
    if (!(MASTER_QUERY_KEYS as readonly string[]).includes(key)) {
      removed.push(key)
      continue
    }

    const value = raw.trim()
    if (!value) continue

    if (key === 'page') {
      const page = Number(value)
      if (Number.isInteger(page) && page > 0) state.page = page
    } else if (key === 'per') {
      if (value === '50' || value === '100') state.per = Number(value) as 50 | 100
    } else if (key === 'dir') {
      if (value === 'asc' || value === 'desc') state.dir = value
    } else {
      writable[key] = value
    }
  }

  return { state, removed }
}

export function toMasterSearch(state: MasterQueryState): string {
  const params = new URLSearchParams()

  for (const key of MASTER_QUERY_KEYS) {
    if (key === 'page') {
      if (state.page !== 1) params.set('page', String(state.page))
      continue
    }
    if (key === 'per') {
      if (state.per !== 50) params.set('per', String(state.per))
      continue
    }
    const value = state[key as keyof MasterQueryState]
    if (typeof value === 'string' && value) params.set(key, value)
  }

  return params.toString()
}

export function applyMasterChange(
  state: MasterQueryState,
  patch: Partial<MasterQueryState>,
): MasterQueryState {
  const next: MasterQueryState = { ...state }
  const writable = next as Record<string, unknown>
  let resetsPage = false

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) delete writable[key]
    else writable[key] = value
    if (RESETS_PAGE.has(key)) resetsPage = true
  }

  if (resetsPage) next.page = 1
  return next
}
