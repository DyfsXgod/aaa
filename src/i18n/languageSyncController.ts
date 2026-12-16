import type { LanguageCode } from './index'

export type LanguageSyncStatus = 'idle' | 'syncing' | 'synced' | 'error'
export type LanguageSyncResult = 'ok' | 'error' | 'stale' | 'skipped'

export interface LanguageSyncSnapshot {
  /** The account this state belongs to. `null` means no signed-in user. */
  userId: string | null
  status: LanguageSyncStatus
  language: LanguageCode | null
}

export interface LanguageSyncRequestOptions {
  signal?: AbortSignal
  timeoutMs?: number
}

export interface LanguageSyncApi {
  updateProfile(
    update: { language: LanguageCode },
    accessToken: string,
    options?: LanguageSyncRequestOptions,
  ): Promise<unknown>
  /** Refresh the access token only if the current session still belongs to `expectedUserId`. */
  refreshAccessToken(expectedUserId: string): Promise<string | null>
}

export interface LanguageSyncControllerOptions {
  api: LanguageSyncApi
  /** Bounds a single queued sync (including a 401 refresh/retry) so the queue never hangs. */
  requestTimeoutMs?: number
}

export const DEFAULT_LANGUAGE_SYNC_TIMEOUT_MS = 15_000

const IDLE_SNAPSHOT: LanguageSyncSnapshot = {
  userId: null,
  status: 'idle',
  language: null,
}

function errorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object' || !('status' in error)) return undefined
  const status = (error as { status?: unknown }).status
  return typeof status === 'number' ? status : undefined
}

/**
 * Serialises language updates and keeps a single sync state shared by every
 * component that calls `useLanguageSync`.
 *
 * The controller is deliberately framework-agnostic so the queue and the
 * account-isolation rules can be tested without React.
 */
export class LanguageSyncController {
  readonly api: LanguageSyncApi
  readonly listeners = new Set<() => void>()
  readonly requestTimeoutMs: number

  snapshot: LanguageSyncSnapshot = IDLE_SNAPSHOT
  identity: string | null = null
  generation = 0
  latestRequestId = 0
  chain: Promise<void> = Promise.resolve()
  activeAbortController: AbortController | null = null

  constructor(options: LanguageSyncControllerOptions) {
    this.api = options.api
    this.requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_LANGUAGE_SYNC_TIMEOUT_MS
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): LanguageSyncSnapshot => this.snapshot

  /**
   * Switch the active account. Queued work for the previous account is
   * invalidated immediately; in-flight work is aborted and ignored when it
   * completes.
   */
  setIdentity(userId: string | null): void {
    if (userId === this.identity) return

    this.activeAbortController?.abort()
    this.activeAbortController = null
    this.identity = userId
    this.generation += 1
    this.latestRequestId += 1
    this.chain = Promise.resolve()
    this.commit({ userId, status: 'idle', language: null })
  }

  /** Clear a visible error without touching an in-flight request. */
  resetError(): void {
    if (this.snapshot.status !== 'error') return
    this.commit({ ...this.snapshot, status: 'idle', language: null })
  }

  /**
   * Queue a language update for the expected account. The access token is
   * captured by the caller when the language is selected; it is never read
   * again inside the queued task, so a delayed request can only ever be sent
   * with the token of the account that requested it.
   */
  async sync(
    language: LanguageCode,
    expectedUserId: string,
    accessToken: string | null,
  ): Promise<LanguageSyncResult> {
    const userId = this.identity
    if (userId === null) return 'skipped'
    // A stale handler from a previous account must not even enter the queue.
    if (expectedUserId !== userId) return 'stale'

    const requestId = ++this.latestRequestId
    const generation = this.generation

    // A newer selection supersedes the previous in-flight request for this user.
    this.activeAbortController?.abort()
    this.activeAbortController = null

    if (!accessToken) {
      this.commit({ userId, status: 'error', language })
      return 'error'
    }

    // Newer selections supersede older ones even before they reach the API.
    this.commit({ userId, status: 'syncing', language })

    const isStale = () =>
      generation !== this.generation ||
      userId !== this.identity ||
      requestId !== this.latestRequestId

    const task = async (): Promise<LanguageSyncResult> => {
      if (isStale()) return 'stale'

      const abortController = new AbortController()
      this.activeAbortController = abortController
      let timedOut = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const timeoutMs = Math.max(1, this.requestTimeoutMs)

      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true
          abortController.abort()
          reject(new Error('Language sync timed out'))
        }, timeoutMs)
      })

      const work = (async () => {
        try {
          await this.api.updateProfile({ language }, accessToken, {
            signal: abortController.signal,
            timeoutMs,
          })
        } catch (error) {
          // Retry at most once, only for 401 and only while the same request
          // and account are still current.
          if (errorStatus(error) !== 401 || isStale() || timedOut) throw error
          let refreshedToken: string | null = null
          try {
            refreshedToken = await this.api.refreshAccessToken(userId)
          } catch {
            refreshedToken = null
          }
          if (!refreshedToken || isStale() || timedOut) throw error
          await this.api.updateProfile({ language }, refreshedToken, {
            signal: abortController.signal,
            timeoutMs,
          })
        }
      })()
      // Prevent an unhandled rejection if the work settles after the timeout.
      void work.catch(() => undefined)

      try {
        await Promise.race([work, timeoutPromise])
      } catch {
        if (isStale()) return 'stale'
        this.commit({ userId, status: 'error', language })
        return 'error'
      } finally {
        if (timer !== undefined) clearTimeout(timer)
        if (this.activeAbortController === abortController) {
          this.activeAbortController = null
        }
      }

      if (isStale()) return 'stale'
      this.commit({ userId, status: 'synced', language })
      return 'ok'
    }

    const run = this.chain.then(task, task)
    // Keep the queue usable even if a task unexpectedly rejects.
    this.chain = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  commit(snapshot: LanguageSyncSnapshot): void {
    this.snapshot = snapshot
    for (const listener of [...this.listeners]) listener()
  }
}
