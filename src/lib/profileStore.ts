import type { RemoteProfile } from './profileData'

export type ProfileLoadFailureReason = 'session' | 'load'

export type ProfileSnapshot =
  | { status: 'idle'; profile: null }
  | { status: 'loading'; profile: null }
  | { status: 'ready'; profile: RemoteProfile }
  | {
      status: 'error'
      profile: null
      reason: ProfileLoadFailureReason
    }

export type ProfileLoader = (userId: string) => Promise<RemoteProfile>

type Listener = () => void

export class ProfileLoadError extends Error {
  reason: ProfileLoadFailureReason

  constructor(reason: ProfileLoadFailureReason, message?: string) {
    super(message ?? `profile load failed (${reason})`)
    this.name = 'ProfileLoadError'
    this.reason = reason
  }
}

const IDLE_SNAPSHOT: ProfileSnapshot = { status: 'idle', profile: null }
const LOADING_SNAPSHOT: ProfileSnapshot = { status: 'loading', profile: null }

export interface ProfileUpdateDetail {
  userId: string
  username: string | null
  avatarUrl: string | null
}

/**
 * In-memory profile cache shared by the header, sidebar and account page.
 * It deduplicates the initial GET /api/me request, keeps the resolved profile
 * stable across navigation, and keys every entry by user id so a previous
 * account can never appear for the next one. Nothing is persisted to storage.
 */
export function createProfileStore() {
  let entries = new Map<string, ProfileSnapshot>()
  let inflight = new Map<string, Promise<RemoteProfile | null>>()
  let revisions = new Map<string, number>()
  let generation = 0
  const listeners = new Set<Listener>()

  const emit = () => {
    for (const listener of [...listeners]) listener()
  }

  const subscribe = (listener: Listener) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  const getSnapshot = (userId: string | null): ProfileSnapshot => {
    if (!userId) return IDLE_SNAPSHOT
    return entries.get(userId) ?? LOADING_SNAPSHOT
  }

  const normalize = (userId: string, profile: RemoteProfile): RemoteProfile => ({
    ...profile,
    userId,
  })

  const ensureProfile = (
    userId: string,
    loader: ProfileLoader,
  ): Promise<RemoteProfile | null> => {
    if (!userId) return Promise.resolve(null)

    const existing = entries.get(userId)
    if (existing?.status === 'ready') return Promise.resolve(existing.profile)
    if (existing?.status === 'error') return Promise.resolve(null)

    const pending = inflight.get(userId)
    if (pending) return pending

    const startGeneration = generation
    const startRevision = revisions.get(userId) ?? 0
    entries.set(userId, LOADING_SNAPSHOT)
    emit()

    let promise: Promise<RemoteProfile | null>
    promise = Promise.resolve()
      .then(() => loader(userId))
      .then(
        (profile) => {
          if (startGeneration !== generation) return null
          if ((revisions.get(userId) ?? 0) !== startRevision) {
            const latest = entries.get(userId)
            return latest?.status === 'ready' ? latest.profile : null
          }
          const normalized = normalize(userId, profile)
          entries.set(userId, { status: 'ready', profile: normalized })
          emit()
          return normalized
        },
        (error: unknown) => {
          if (startGeneration !== generation) return null
          if ((revisions.get(userId) ?? 0) !== startRevision) {
            const latest = entries.get(userId)
            return latest?.status === 'ready' ? latest.profile : null
          }
          const reason: ProfileLoadFailureReason =
            error instanceof ProfileLoadError ? error.reason : 'load'
          entries.set(userId, { status: 'error', profile: null, reason })
          emit()
          return null
        },
      )
      .finally(() => {
        if (inflight.get(userId) === promise) inflight.delete(userId)
      })

    inflight.set(userId, promise)
    return promise
  }

  const primeProfile = (userId: string, profile: RemoteProfile) => {
    if (!userId) return
    revisions.set(userId, (revisions.get(userId) ?? 0) + 1)
    entries.set(userId, {
      status: 'ready',
      profile: normalize(userId, profile),
    })
    emit()
  }

  const applyProfileUpdate = (update: ProfileUpdateDetail) => {
    if (!update.userId) return
    const existing = entries.get(update.userId)
    const language =
      existing?.status === 'ready' ? existing.profile.language : null

    if (
      existing?.status === 'ready' &&
      existing.profile.username === update.username &&
      existing.profile.avatarUrl === update.avatarUrl
    ) {
      return
    }

    revisions.set(update.userId, (revisions.get(update.userId) ?? 0) + 1)
    entries.set(update.userId, {
      status: 'ready',
      profile: {
        userId: update.userId,
        username: update.username,
        avatarUrl: update.avatarUrl,
        language,
      },
    })
    emit()
  }

  const clear = () => {
    generation += 1
    entries = new Map()
    inflight = new Map()
    revisions = new Map()
    emit()
  }

  return {
    subscribe,
    getSnapshot,
    ensureProfile,
    primeProfile,
    applyProfileUpdate,
    clear,
  }
}

export const profileStore = createProfileStore()
