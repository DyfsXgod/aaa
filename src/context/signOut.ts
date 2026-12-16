export type SignOutScope = 'global' | 'local' | 'others'

export interface SignOutClient {
  auth: {
    signOut(options?: { scope?: SignOutScope }): Promise<{ error?: unknown } | undefined>
  }
}

export const DEFAULT_SIGN_OUT_TIMEOUT_MS = 4_000

export interface SignOutOptions {
  timeoutMs?: number
  /** True when a newer session appeared while sign-out was in progress. */
  preserveNewerSession?: () => boolean
}

export interface SignOutOutcome {
  /** True only when the global Supabase sign-out succeeded (server revoked). */
  serverRevoked: boolean
  /** True when the local session was cleared, was already absent, or a newer session is kept. */
  localCleared: boolean
  /** True when the global sign-out attempt hit the timeout. */
  timedOut: boolean
  /** True when cleanup was skipped because a newer session is now active. */
  preservedNewerSession: boolean
}

type TimedResult<T> =
  | { type: 'value'; value: T }
  | { type: 'error'; error: unknown }
  | { type: 'timeout' }

async function runWithTimeout<T>(
  factory: () => Promise<T>,
  timeoutMs: number,
): Promise<TimedResult<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const work = (async (): Promise<TimedResult<T>> => {
    try {
      return { type: 'value', value: await factory() }
    } catch (error) {
      return { type: 'error', error }
    }
  })()
  const timeout = new Promise<TimedResult<T>>((resolve) => {
    timer = setTimeout(() => resolve({ type: 'timeout' }), Math.max(1, timeoutMs))
  })
  try {
    return await Promise.race([work, timeout])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/** True when the current account session is no longer the one being signed out. */
export function hasNewerSession(
  initialUserId: string | null,
  currentUserId: string | null,
): boolean {
  if (currentUserId === null) return false
  if (initialUserId === null) return true
  return currentUserId !== initialUserId
}

/**
 * Sign out globally and always clear local state, even when the network call
 * fails, rejects or hangs. The global attempt is bounded by `timeoutMs`; a
 * local-scope fallback is checked for its returned `{ error }` as well.
 * `clearLocalState` is called exactly once unless a newer session appeared.
 */
export async function signOutWithFallback(
  client: SignOutClient | null,
  clearLocalState: () => void,
  options: SignOutOptions = {},
): Promise<SignOutOutcome> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_SIGN_OUT_TIMEOUT_MS
  const preserveNewerSession = () => options.preserveNewerSession?.() === true

  let serverRevoked = false
  let localCleared = false
  let timedOut = false
  let preservedNewerSession = false

  try {
    if (!client) {
      localCleared = true
    } else {
      const globalResult = await runWithTimeout(() => client.auth.signOut(), timeoutMs)

      if (globalResult.type === 'value' && !globalResult.value?.error) {
        serverRevoked = true
        localCleared = true
      } else {
        if (globalResult.type === 'timeout') timedOut = true

        if (preserveNewerSession()) {
          preservedNewerSession = true
          localCleared = true
        } else {
          const localResult = await runWithTimeout(
            () => client.auth.signOut({ scope: 'local' }),
            timeoutMs,
          )
          if (localResult.type === 'value' && !localResult.value?.error) {
            localCleared = true
          } else {
            localCleared = false
            if (localResult.type === 'timeout') timedOut = true
          }
        }
      }
    }
  } finally {
    if (preserveNewerSession()) {
      preservedNewerSession = true
      // Never clear React/local state that now belongs to a newer session.
      if (!serverRevoked) localCleared = true
    } else if (!preservedNewerSession) {
      clearLocalState()
    }
  }

  return { serverRevoked, localCleared, timedOut, preservedNewerSession }
}
