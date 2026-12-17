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

export interface FavoritesRequestContext {
  /** Account that scheduled this operation. Never read from the live session. */
  identity: string
  /** Token captured for that exact account before the request is sent. */
  accessToken: string | null
}

export type FavoritesAccessTokenResolver = (
  identity: string,
) => Promise<string | null> | string | null

export interface FavoritesApi {
  fetchFavorites(context?: FavoritesRequestContext): Promise<RemoteFavorite[]>
  mergeFavorites(
    items: RemoteFavorite[],
    context?: FavoritesRequestContext,
  ): Promise<RemoteFavorite[]>
  addFavorite(
    type: FavoriteType,
    id: string,
    context?: FavoritesRequestContext,
  ): Promise<RemoteFavorite[]>
  removeFavorite(
    type: FavoriteType,
    id: string,
    context?: FavoritesRequestContext,
  ): Promise<RemoteFavorite[]>
  replaceFavorites(
    items: RemoteFavorite[],
    context?: FavoritesRequestContext,
  ): Promise<RemoteFavorite[]>
}

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface FavoritesSnapshot {
  identity: string | null
  state: FavoritesState
  syncError: boolean
}

export interface FavoritesControllerOptions {
  api: FavoritesApi
  storage?: KeyValueStorage | null
  /** Resolves a token bound to the expected identity; null aborts the operation. */
  resolveAccessToken?: FavoritesAccessTokenResolver
  /** Refreshes a token only for the expected identity after an HTTP 401. */
  refreshAccessToken?: FavoritesAccessTokenResolver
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

export function createEmptyState(): FavoritesState {
  return { teamIds: [], matchIds: [], playerIds: [], leagueIds: [] }
}

function cloneState(state: FavoritesState): FavoritesState {
  return {
    teamIds: [...state.teamIds],
    matchIds: [...state.matchIds],
    playerIds: [...state.playerIds],
    leagueIds: [...state.leagueIds],
  }
}

function isUnauthorizedError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      (error as { status?: unknown }).status === 401,
  )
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

function replayActions(baseState: FavoritesState, actions: LocalAction[]): FavoritesState {
  let next = cloneState(baseState)
  for (const action of actions) next = applyLocalAction(next, action)
  return next
}

export class FavoritesController {
  api: FavoritesApi
  storage: KeyValueStorage | null
  resolveAccessToken: FavoritesAccessTokenResolver | null
  refreshAccessToken: FavoritesAccessTokenResolver | null

  identity: string | null = null
  state: FavoritesState
  baseState: FavoritesState
  snapshot: FavoritesSnapshot
  syncError = false
  private failedMutationKeys = new Set<string>()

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
    this.resolveAccessToken = options.resolveAccessToken ?? null
    this.refreshAccessToken = options.refreshAccessToken ?? null
    this.state = createEmptyState()
    this.baseState = createEmptyState()
    this.snapshot = { identity: null, state: this.state, syncError: false }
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
    this.syncError = false
    this.failedMutationKeys.clear()

    const nextState =
      this.previewValid && this.previewIdentity === identity && this.previewStateValue
        ? this.previewStateValue
        : this.readInitialState(identity)
    this.previewValid = false
    this.previewStateValue = null
    this.baseState = cloneState(nextState)
    this.commitState(nextState, false)

    if (identity !== null) this.enqueueInitialSync()
  }

  toggle(type: FavoriteType, id: string): void {
    // Guests cannot modify favorites; the UI opens an auth prompt instead.
    if (this.identity === null) return
    const key = TYPE_KEYS[type]
    const previous = this.state
    const exists = previous[key].includes(id)
    const nextState: FavoritesState = {
      ...previous,
      [key]: exists ? previous[key].filter((item) => item !== id) : [...previous[key], id],
    }

    const action: SetAction = { kind: 'set', seq: 0, key, id, present: !exists }
    this.recordAction(action)
    this.commitState(nextState, true)

    const api = this.api
    if (exists) {
      this.enqueueMutation(action, (context) => api.removeFavorite(type, id, context))
    } else {
      this.enqueueMutation(action, (context) => api.addFavorite(type, id, context))
    }
  }

  clearAll(): void {
    if (this.identity === null) return
    const action: ClearAction = { kind: 'clear', seq: 0 }
    this.recordAction(action)
    this.commitState(createEmptyState(), true)

    const api = this.api
    this.enqueueMutation(action, (context) => api.replaceFavorites([], context))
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
    this.enqueue(async (gen, identity) => {
      try {
        const outcome = await this.authorizedRequest(gen, identity, (context) =>
          api.fetchFavorites(context),
        )
        if (!outcome.ok) {
          this.markSyncFailure(gen, identity)
          return
        }
        if (gen !== this.generation || identity !== this.identity) return
        const remote = outcome.value
        const remoteState = fromRemoteItems(remote)
        const next = this.replayAfter(remote, refreshSeq)
        this.baseState = remoteState
        this.synced = true
        this.syncError = false
        this.failedMutationKeys.clear()
        this.commitState(next, true)
        this.pruneActions(refreshSeq)
      } catch {
        this.markSyncFailure(gen, identity)
      }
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

  /**
   * Capture and validate the request context right before sending. The identity
   * is the one that scheduled the operation, and the token resolver is bound to
   * that identity. If the active account changes while the token is resolving,
   * the operation is dropped instead of running as the new user.
   */
  async authorizeRequest(
    gen: number,
    identity: string | null,
  ): Promise<FavoritesRequestContext | null> {
    if (identity === null) return null
    if (gen !== this.generation || identity !== this.identity) return null

    let accessToken: string | null = null
    if (this.resolveAccessToken) {
      try {
        accessToken = await this.resolveAccessToken(identity)
      } catch {
        return null
      }
      if (!accessToken) return null
    }

    // Re-check after the asynchronous token lookup; account switch or sign-out
    // must invalidate this operation before it reaches the API.
    if (gen !== this.generation || identity !== this.identity) return null
    return { identity, accessToken }
  }

  /**
   * Performs one authorized operation and retries at most once after a 401.
   * Refresh is bound to the operation's identity and re-checked against the
   * current generation/identity before the single retry.
   */
  async authorizedRequest<T>(
    gen: number,
    identity: string | null,
    call: (context: FavoritesRequestContext) => Promise<T>,
  ): Promise<{ ok: true; value: T } | { ok: false; aborted: boolean }> {
    const context = await this.authorizeRequest(gen, identity)
    if (!context) return { ok: false, aborted: true }

    try {
      return { ok: true, value: await call(context) }
    } catch (error) {
      if (!isUnauthorizedError(error)) throw error
      if (gen !== this.generation || context.identity !== this.identity) {
        return { ok: false, aborted: true }
      }
      if (!this.refreshAccessToken) throw error

      let refreshedToken: string | null = null
      try {
        refreshedToken = await this.refreshAccessToken(context.identity)
      } catch {
        refreshedToken = null
      }
      if (!refreshedToken) throw error
      if (gen !== this.generation || context.identity !== this.identity) {
        return { ok: false, aborted: true }
      }

      // Retry exactly once; a second 401 propagates to the caller.
      return {
        ok: true,
        value: await call({
          identity: context.identity,
          accessToken: refreshedToken,
        }),
      }
    }
  }

  private markSyncFailure(gen: number, identity: string | null): void {
    if (gen !== this.generation || identity !== this.identity) return
    this.synced = false
    this.syncError = true
    this.publishSnapshot()
  }

  private mutationKey(action: LocalAction): string {
    return action.kind === 'clear'
      ? 'clear'
      : `${action.kind}:${action.key}:${action.id}:${action.present}`
  }

  private failMutation(action: LocalAction, gen: number, identity: string | null): void {
    if (gen !== this.generation || identity !== this.identity) return
    this.syncError = true
    this.failedMutationKeys.add(this.mutationKey(action))
    const index = this.actions.indexOf(action)
    if (index === -1) {
      this.publishSnapshot()
      return
    }
    this.actions.splice(index, 1)
    const next = replayActions(this.baseState, this.actions)
    this.commitState(next, true)
  }

  private succeedMutation(action: LocalAction, gen: number, identity: string | null): void {
    if (gen !== this.generation || identity !== this.identity) return
    this.failedMutationKeys.delete(this.mutationKey(action))
    // Only clear the error after the corresponding failed operation is retried
    // successfully, no other failures remain, the server state is synced and
    // this is the last queued operation.
    if (
      this.synced &&
      this.pending <= 1 &&
      this.failedMutationKeys.size === 0 &&
      this.syncError
    ) {
      this.syncError = false
      this.publishSnapshot()
    }
  }

  private enqueueMutation(
    action: LocalAction,
    call: (context: FavoritesRequestContext) => Promise<unknown>,
  ): void {
    this.enqueue(async (gen, identity) => {
      try {
        const outcome = await this.authorizedRequest(gen, identity, call)
        if (!outcome.ok) {
          this.failMutation(action, gen, identity)
          return
        }
        this.succeedMutation(action, gen, identity)
      } catch {
        this.failMutation(action, gen, identity)
      }
    })
  }

  enqueue(task: (gen: number, identity: string | null) => Promise<void>): void {
    const gen = this.generation
    const identity = this.identity
    this.pending += 1
    const run = async (): Promise<void> => {
      if (gen !== this.generation) return
      try {
        await task(gen, identity)
      } catch {
        // Individual tasks handle their own failure/rollback; keep the queue alive.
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
    this.enqueue(async (gen, identity) => {
      try {
        const outcome = await this.authorizedRequest(gen, identity, (context) =>
          api.fetchFavorites(context),
        )
        if (!outcome.ok) {
          this.markSyncFailure(gen, identity)
          return
        }
        if (gen !== this.generation || identity !== this.identity) return
        // Account favorites come exclusively from the authenticated backend.
        const remote = outcome.value
        const remoteState = fromRemoteItems(remote)
        const next = this.replayAfter(remote, syncSeq)
        this.baseState = remoteState
        this.synced = true
        this.syncError = false
        this.failedMutationKeys.clear()
        this.commitState(next, true)
        this.pruneActions(syncSeq)
      } catch {
        this.markSyncFailure(gen, identity)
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

  private publishSnapshot(): void {
    this.snapshot = {
      identity: this.identity,
      state: this.state,
      syncError: this.syncError,
    }
    for (const listener of [...this.listeners]) listener()
  }

  commitState(next: FavoritesState, persist: boolean): void {
    this.state = next
    if (persist) this.persistState(this.identity, next)
    this.publishSnapshot()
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
    // Guest favorites are always empty and account data never falls back to
    // browser-global guest storage.
    if (identity === null) return createEmptyState()
    return this.readUserState(identity) ?? createEmptyState()
  }

  persistState(identity: string | null, state: FavoritesState): void {
    if (!this.storage || identity === null) return
    try {
      this.storage.setItem(USER_STORAGE_PREFIX + identity, JSON.stringify(state))
    } catch {
      // storage unavailable
    }
  }
}
