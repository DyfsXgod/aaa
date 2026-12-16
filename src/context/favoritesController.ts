export type FavoriteType = 'team' | 'player' | 'league' | 'match'

export interface RemoteFavorite {
  type: FavoriteType
  id: string
}

export interface FavoritesState {
  teamIds: string[]
  matchIds: string[]
  playerIds: string[]
  leagueIds: string[]
}

export interface FavoritesApi {
  fetchFavorites(): Promise<RemoteFavorite[]>
  mergeFavorites(items: RemoteFavorite[]): Promise<RemoteFavorite[]>
  addFavorite(type: FavoriteType, id: string): Promise<RemoteFavorite[]>
  removeFavorite(type: FavoriteType, id: string): Promise<RemoteFavorite[]>
  replaceFavorites(items: RemoteFavorite[]): Promise<RemoteFavorite[]>
}

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface FavoritesSnapshot {
  identity: string | null
  state: FavoritesState
}

export interface FavoritesControllerOptions {
  api: FavoritesApi
  storage?: KeyValueStorage | null
}

/** Guest favorites (the pre-auth local store). Never holds another account's data. */
export const GUEST_STORAGE_KEY = 'footly.favorites.v1'
/** Per-account cache, isolated by Supabase user id. */
export const USER_STORAGE_PREFIX = 'footly.favorites.user.'
/** Legacy marker from earlier builds where GUEST_STORAGE_KEY held account data. */
export const LEGACY_OWNER_KEY = 'footly.favorites.owner'

const TYPE_KEYS: Record<FavoriteType, keyof FavoritesState> = {
  team: 'teamIds',
  match: 'matchIds',
  player: 'playerIds',
  league: 'leagueIds',
}

const DEFAULT_GUEST_STATE: FavoritesState = {
  teamIds: ['arsenal', 'real-madrid', 'psg'],
  matchIds: ['m-live-1', 'm-live-4'],
  playerIds: [],
  leagueIds: [],
}

export function createEmptyState(): FavoritesState {
  return { teamIds: [], matchIds: [], playerIds: [], leagueIds: [] }
}

function createDefaultGuestState(): FavoritesState {
  return {
    teamIds: [...DEFAULT_GUEST_STATE.teamIds],
    matchIds: [...DEFAULT_GUEST_STATE.matchIds],
    playerIds: [],
    leagueIds: [],
  }
}

interface SetAction {
  kind: 'set'
  seq: number
  key: keyof FavoritesState
  id: string
  present: boolean
}

interface ClearAction {
  kind: 'clear'
  seq: number
}

type LocalAction = SetAction | ClearAction

function isFavoriteType(value: unknown): value is FavoriteType {
  return value === 'team' || value === 'player' || value === 'league' || value === 'match'
}

function toRemoteItems(state: FavoritesState): RemoteFavorite[] {
  return [
    ...state.teamIds.map((id) => ({ type: 'team', id }) as const),
    ...state.matchIds.map((id) => ({ type: 'match', id }) as const),
    ...state.playerIds.map((id) => ({ type: 'player', id }) as const),
    ...state.leagueIds.map((id) => ({ type: 'league', id }) as const),
  ]
}

function fromRemoteItems(items: RemoteFavorite[]): FavoritesState {
  const next = createEmptyState()
  for (const item of items) {
    if (!item || !isFavoriteType(item.type) || typeof item.id !== 'string') continue
    const key = TYPE_KEYS[item.type]
    if (!next[key].includes(item.id)) next[key].push(item.id)
  }
  return next
}

function unionFavorites(remote: RemoteFavorite[], local: FavoritesState): RemoteFavorite[] {
  const map = new Map<string, RemoteFavorite>()
  for (const item of remote) map.set(`${item.type}:${item.id}`, item)
  for (const item of toRemoteItems(local)) map.set(`${item.type}:${item.id}`, item)
  return [...map.values()]
}

function hasAnyFavorites(state: FavoritesState): boolean {
  return (
    state.teamIds.length > 0 ||
    state.matchIds.length > 0 ||
    state.playerIds.length > 0 ||
    state.leagueIds.length > 0
  )
}

function parseStoredState(raw: string | null): FavoritesState | null {
  if (raw === null) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const record = parsed as Partial<FavoritesState>
    const strings = (value: unknown) =>
      Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
    return {
      teamIds: Array.isArray(record.teamIds) ? strings(record.teamIds) : [],
      matchIds: Array.isArray(record.matchIds) ? strings(record.matchIds) : [],
      playerIds: strings(record.playerIds),
      leagueIds: strings(record.leagueIds),
    }
  } catch {
    return null
  }
}

function applyLocalAction(state: FavoritesState, action: LocalAction): FavoritesState {
  if (action.kind === 'clear') return createEmptyState()

  const list = state[action.key]
  const exists = list.includes(action.id)
  if (action.present && !exists) {
    return { ...state, [action.key]: [...list, action.id] }
  }
  if (!action.present && exists) {
    return { ...state, [action.key]: list.filter((item) => item !== action.id) }
  }
  return state
}

export class FavoritesController {
  api: FavoritesApi
  storage: KeyValueStorage | null

  identity: string | null = null
  state: FavoritesState
  snapshot: FavoritesSnapshot

  listeners = new Set<() => void>()
  generation = 0
  pending = 0
  actionSeq = 0
  actions: LocalAction[] = []
  chain: Promise<void> = Promise.resolve()
  synced = false

  previewValid = false
  previewIdentity: string | null = null
  previewStateValue: FavoritesState | null = null

  constructor(options: FavoritesControllerOptions) {
    this.api = options.api
    this.storage = options.storage ?? null
    this.migrateLegacyOwnership()
    this.state = this.readGuestState()
    this.snapshot = { identity: null, state: this.state }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): FavoritesSnapshot => this.snapshot

  /**
   * State that should be rendered for an identity that has not been activated
   * by the layout effect yet. Prevents flashing the previous account's cache.
   */
  previewState(identity: string | null): FavoritesState {
    if (identity === this.identity) return this.state
    if (this.previewValid && this.previewIdentity === identity && this.previewStateValue) {
      return this.previewStateValue
    }
    const state = this.readInitialState(identity)
    this.previewIdentity = identity
    this.previewStateValue = state
    this.previewValid = true
    return state
  }

  setIdentity(identity: string | null): void {
    if (identity === this.identity) return

    this.identity = identity
    this.generation += 1
    this.pending = 0
    this.chain = Promise.resolve()
    this.actionSeq = 0
    this.actions = []
    this.synced = false

    const nextState =
      this.previewValid && this.previewIdentity === identity && this.previewStateValue
        ? this.previewStateValue
        : this.readInitialState(identity)
    this.previewValid = false
    this.previewStateValue = null
    this.commitState(nextState, false)

    if (identity !== null) this.enqueueInitialSync()
  }

  toggle(type: FavoriteType, id: string): void {
    const key = TYPE_KEYS[type]
    const previous = this.state
    const exists = previous[key].includes(id)
    const nextState: FavoritesState = {
      ...previous,
      [key]: exists ? previous[key].filter((item) => item !== id) : [...previous[key], id],
    }

    this.recordAction({ kind: 'set', seq: 0, key, id, present: !exists })
    this.commitState(nextState, true)

    if (this.identity !== null) {
      const api = this.api
      if (exists) {
        this.enqueue(async () => {
          await api.removeFavorite(type, id)
        })
      } else {
        this.enqueue(async () => {
          await api.addFavorite(type, id)
        })
      }
    }
  }

  clearAll(): void {
    this.recordAction({ kind: 'clear', seq: 0 })
    this.commitState(createEmptyState(), true)

    if (this.identity !== null) {
      const api = this.api
      this.enqueue(async () => {
        await api.replaceFavorites([])
      })
    }
  }

  /**
   * Cross-device refresh; skipped while mutations are queued.
   * If the initial sync failed, a focus event safely retries it (at most one
   * attempt is queued/in-flight at a time via `pending`).
   */
  refreshFromServer(): void {
    if (this.identity === null || this.pending > 0) return
    if (!this.synced) {
      this.enqueueInitialSync()
      return
    }
    const refreshSeq = this.actionSeq
    const api = this.api
    this.enqueue(async (gen) => {
      if (gen !== this.generation) return
      const remote = await api.fetchFavorites()
      if (gen !== this.generation) return
      const next = this.replayAfter(remote, refreshSeq)
      this.commitState(next, true)
      this.pruneActions(refreshSeq)
    })
  }

  /** Resolves when the currently queued work has finished. */
  whenIdle(): Promise<void> {
    return this.chain
  }

  recordAction(action: LocalAction): void {
    this.actionSeq += 1
    action.seq = this.actionSeq
    this.actions.push(action)
  }

  enqueue(task: (gen: number) => Promise<void>): void {
    const gen = this.generation
    this.pending += 1
    const run = async (): Promise<void> => {
      if (gen !== this.generation) return
      try {
        await task(gen)
      } catch {
        // Network/API failures keep the optimistic local state; the queue continues.
      } finally {
        if (gen === this.generation) {
          this.pending = Math.max(0, this.pending - 1)
        }
      }
    }
    this.chain = this.chain.then(run, run)
  }

  enqueueInitialSync(): void {
    const syncSeq = this.actionSeq
    const api = this.api
    this.enqueue(async (gen) => {
      if (gen !== this.generation) return
      // Only actually saved guest favorites are real; the built-in demo state
      // must never be merged into an account.
      const guestSnapshot = this.readStoredGuestState()
      const remote = await api.fetchFavorites()
      if (gen !== this.generation) return

      let baseline = remote
      let adoptedGuest = false
      if (guestSnapshot && hasAnyFavorites(guestSnapshot)) {
        const merged = unionFavorites(remote, guestSnapshot)
        const result = await api.mergeFavorites(merged)
        if (gen !== this.generation) return
        baseline = result
        adoptedGuest = true
      }

      const next = this.replayAfter(baseline, syncSeq)
      this.synced = true
      this.commitState(next, true)
      this.pruneActions(syncSeq)
      if (adoptedGuest) {
        this.writeGuestFavorites(createEmptyState())
      }
    })
  }

  /** Drop actions already accounted for by a snapshot taken at `checkpoint`. */
  pruneActions(checkpoint: number): void {
    if (this.actions.length === 0) return
    const kept = this.actions.filter((action) => action.seq > checkpoint)
    if (kept.length !== this.actions.length) this.actions = kept
  }

  replayAfter(remote: RemoteFavorite[], afterSeq: number): FavoritesState {
    let next = fromRemoteItems(remote)
    for (const action of this.actions) {
      if (action.seq > afterSeq) next = applyLocalAction(next, action)
    }
    return next
  }

  commitState(next: FavoritesState, persist: boolean): void {
    this.state = next
    this.snapshot = { identity: this.identity, state: next }
    if (persist) this.persistState(this.identity, next)
    for (const listener of [...this.listeners]) listener()
  }

  migrateLegacyOwnership(): void {
    if (!this.storage) return
    try {
      const owner = this.storage.getItem(LEGACY_OWNER_KEY)
      if (!owner) return
      const userKey = USER_STORAGE_PREFIX + owner
      const legacyRaw = this.storage.getItem(GUEST_STORAGE_KEY)
      if (legacyRaw !== null && this.storage.getItem(userKey) === null) {
        this.storage.setItem(userKey, legacyRaw)
      }
      this.storage.removeItem(GUEST_STORAGE_KEY)
      this.storage.removeItem(LEGACY_OWNER_KEY)
    } catch {
      // storage unavailable
    }
  }

  /** Guest favorites actually saved in localStorage, or null if none exist. */
  readStoredGuestState(): FavoritesState | null {
    if (!this.storage) return null
    try {
      return parseStoredState(this.storage.getItem(GUEST_STORAGE_KEY))
    } catch {
      return null
    }
  }

  /** Display state for guests; falls back to the built-in demo set. */
  readGuestState(): FavoritesState {
    return this.readStoredGuestState() ?? createDefaultGuestState()
  }

  readUserState(userId: string): FavoritesState | null {
    if (!this.storage) return null
    try {
      return parseStoredState(this.storage.getItem(USER_STORAGE_PREFIX + userId))
    } catch {
      return null
    }
  }

  readInitialState(identity: string | null): FavoritesState {
    if (identity === null) return this.readGuestState()
    const cached = this.readUserState(identity)
    if (cached) return cached
    // Only real saved guest favorites may be previewed for an account; the
    // built-in demo favorites are never treated as account data.
    const guest = this.readStoredGuestState()
    if (guest && hasAnyFavorites(guest)) return guest
    return createEmptyState()
  }

  persistState(identity: string | null, state: FavoritesState): void {
    if (!this.storage) return
    try {
      const key = identity === null ? GUEST_STORAGE_KEY : USER_STORAGE_PREFIX + identity
      this.storage.setItem(key, JSON.stringify(state))
    } catch {
      // storage unavailable
    }
  }

  writeGuestFavorites(state: FavoritesState): void {
    if (!this.storage) return
    try {
      this.storage.setItem(GUEST_STORAGE_KEY, JSON.stringify(state))
    } catch {
      // storage unavailable
    }
  }
}
