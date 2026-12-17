export interface SessionSnapshot {
  access_token: string
  user: { id: string }
}

export interface SessionAccessClient {
  auth: {
    getSession(): Promise<{
      data: { session: SessionSnapshot | null }
      error?: unknown
    }>
  }
}

/**
 * Reads the current Supabase session immediately before an authenticated
 * request and returns its access token only when it still belongs to the
 * expected user. Expired/missing sessions return null, never another user's
 * token.
 */
export async function getFreshAccessTokenForUser(
  client: SessionAccessClient | null | undefined,
  expectedUserId: string | null | undefined,
): Promise<string | null> {
  if (!client || !expectedUserId) return null
  try {
    const result = await client.auth.getSession()
    if (result.error) return null
    const session = result.data?.session ?? null
    const token = session?.access_token?.trim()
    if (!token || session?.user?.id !== expectedUserId) return null
    return token
  } catch {
    return null
  }
}

export type FreshProfileResult<T> =
  | { ok: true; profile: T; accessToken: string }
  | { ok: false; reason: 'session' | 'load' }

/**
 * Loads a profile using a fresh access token resolved at request time. This
 * avoids relying on a stale React session snapshot and distinguishes a missing
 * session from other profile-loading failures.
 */
export async function fetchProfileWithFreshSession<T>(
  client: SessionAccessClient | null | undefined,
  expectedUserId: string | null | undefined,
  fetchProfile: (options: { accessToken: string }) => Promise<T>,
): Promise<FreshProfileResult<T>> {
  const accessToken = await getFreshAccessTokenForUser(client, expectedUserId)
  if (!accessToken) return { ok: false, reason: 'session' }
  try {
    const profile = await fetchProfile({ accessToken })
    return { ok: true, profile, accessToken }
  } catch {
    return { ok: false, reason: 'load' }
  }
}
