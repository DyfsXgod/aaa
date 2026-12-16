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
 * Refresh an access token only for the account that requested it.
 *
 * The current session is checked before and after refreshing: a refresh for a
 * newly signed-in account is never handed back for the previous account, and a
 * refresh is not started at all when the active session belongs to someone else.
 */
export async function refreshAccessTokenForUser(
  client: RefreshableAuthClient | null,
  expectedUserId: string,
): Promise<string | null> {
  if (!client || !expectedUserId) return null

  let currentUserId: string | undefined
  try {
    const { data } = await client.auth.getSession()
    currentUserId = data.session?.user?.id
  } catch {
    return null
  }
  if (currentUserId !== expectedUserId) return null

  try {
    const { data, error } = await client.auth.refreshSession()
    if (error) return null
    const session = data?.session
    if (!session?.access_token || session.user?.id !== expectedUserId) return null
    return session.access_token
  } catch {
    return null
  }
}
