export interface RefreshableSession {
  access_token: string
  user: { id: string }
}

export interface RefreshableAuthClient {
  auth: {
    getSession(): Promise<{ data: { session: RefreshableSession | null } }>
    refreshSession(): Promise<{
      data: { session: RefreshableSession | null }
      error?: unknown
    }>
  }
}

/**
 * Read the current access token only when the active Supabase session belongs
 * to the expected account. If the user switched during the async lookup, return
 * null instead of handing another account's token to the caller.
 */
export async function getAccessTokenForUser(
  client: RefreshableAuthClient | null,
  expectedUserId: string,
): Promise<string | null> {
  if (!client || !expectedUserId) return null
  try {
    const { data } = await client.auth.getSession()
    const session = data.session
    if (!session?.access_token || session.user?.id !== expectedUserId) return null
    return session.access_token
  } catch {
    return null
  }
}

export const DEFAULT_TOKEN_REFRESH_TIMEOUT_MS = 10_000

/**
 * Refresh an access token only for the account that requested it.
 *
 * The current session is checked before and after refreshing: a refresh for a
 * newly signed-in account is never handed back for the previous account, and a
 * refresh is not started at all when the active session belongs to someone else.
 * A hung refreshSession is bounded by timeoutMs and reports failure (null).
 */
export async function refreshAccessTokenForUser(
  client: RefreshableAuthClient | null,
  expectedUserId: string,
  timeoutMs = DEFAULT_TOKEN_REFRESH_TIMEOUT_MS,
): Promise<string | null> {
  if (!client || !expectedUserId) return null

  const effectiveTimeoutMs =
    Number.isFinite(timeoutMs) && timeoutMs > 0
      ? timeoutMs
      : DEFAULT_TOKEN_REFRESH_TIMEOUT_MS
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeoutPromise = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), effectiveTimeoutMs)
  })

  try {
    const sessionOutcome = await Promise.race([
      client.auth
        .getSession()
        .then((result) => ({
          kind: 'session' as const,
          session: result.data.session ?? null,
        }))
        .catch(() => ({ kind: 'error' as const })),
      timeoutPromise.then(() => ({ kind: 'timeout' as const })),
    ])
    if (sessionOutcome.kind !== 'session') return null
    if (sessionOutcome.session?.user?.id !== expectedUserId) return null

    type RefreshOutcome =
      | {
          kind: 'result'
          session: RefreshableSession | null
          error?: unknown
        }
      | { kind: 'error'; error: unknown }
      | 'timeout'
    const refreshPromise: Promise<RefreshOutcome> = client.auth
      .refreshSession()
      .then((result) => ({
        kind: 'result' as const,
        session: result.data?.session ?? null,
        error: result.error,
      }))
      .catch((error) => ({ kind: 'error' as const, error }))
    const outcome = await Promise.race([refreshPromise, timeoutPromise])
    if (outcome === 'timeout' || outcome.kind !== 'result') return null
    if (outcome.error) return null
    const session = outcome.session
    if (!session?.access_token || session.user?.id !== expectedUserId) return null
    return session.access_token
  } catch {
    return null
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}
