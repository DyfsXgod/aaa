export interface ProfileSavePayload {
  username: string | null
  avatarUrl: string | null
}

export interface ProfileSaveResponse {
  username: string | null
  avatarUrl: string | null
}

export interface ProfileSaveApi {
  updateProfile(
    payload: ProfileSavePayload,
    options: { accessToken: string },
  ): Promise<ProfileSaveResponse>
}

export type ProfileSaveOutcome =
  | { status: 'applied'; username: string | null; avatarUrl: string | null }
  | { status: 'stale' }
  | { status: 'error'; error: unknown }
  | {
      /** Profile PATCH failed after metadata changed and compensation also failed. */
      status: 'inconsistent'
      error: unknown
    }
  | {
      status: 'metadata-error'
      /** Present when the profile PATCH succeeded but metadata sync failed. */
      applied?: { username: string | null; avatarUrl: string | null }
    }

export interface ProfileSaveHooks {
  /**
   * Synchronizes auth metadata and returns true only when Supabase accepted it.
   * For clearing username it is called before PATCH (and with the previous
   * username for compensation if PATCH fails). Every write must still verify
   * expectedUserId in its production implementation.
   */
  syncUsernameMetadata?: (
    username: string | null,
    expectedUserId: string,
  ) => Promise<boolean>
}

/**
 * Saves only the profile fields owned by this form. Language is intentionally
 * excluded: it is written exclusively through LanguageSyncController, so a
 * delayed profile save cannot overwrite a newer language selection.
 */
export async function saveProfileForUser(
  api: ProfileSaveApi,
  request: {
    userId: string
    accessToken: string
    payload: ProfileSavePayload
    /** Server profile username before this save, used to compensate metadata clear. */
    previousUsername?: string | null
  },
  isCurrentUser: (userId: string) => boolean,
  hooks: ProfileSaveHooks = {},
): Promise<ProfileSaveOutcome> {
  if (!request.userId || !request.accessToken || !isCurrentUser(request.userId)) {
    return { status: 'stale' }
  }

  const syncMetadata = hooks.syncUsernameMetadata
  let clearedMetadata = false
  if (request.payload.username === null && syncMetadata) {
    const cleared = await syncMetadata(null, request.userId)
    if (!isCurrentUser(request.userId)) return { status: 'stale' }
    if (!cleared) return { status: 'metadata-error' }
    clearedMetadata = true
  }

  try {
    const profile = await api.updateProfile(
      {
        username: request.payload.username,
        avatarUrl: request.payload.avatarUrl,
      },
      { accessToken: request.accessToken },
    )
    if (!isCurrentUser(request.userId)) return { status: 'stale' }
    const applied = {
      username: profile.username ?? null,
      avatarUrl: profile.avatarUrl ?? null,
    }
    if (applied.username !== null && syncMetadata) {
      const synced = await syncMetadata(applied.username, request.userId)
      if (!isCurrentUser(request.userId)) return { status: 'stale' }
      if (!synced) return { status: 'metadata-error', applied }
    }
    return { status: 'applied', ...applied }
  } catch (error) {
    if (!isCurrentUser(request.userId)) return { status: 'stale' }

    if (clearedMetadata && syncMetadata) {
      const previous = request.previousUsername
      const hadPreviousUsername =
        typeof previous === 'string' && previous.trim().length > 0
      if (hadPreviousUsername) {
        let restored = false
        try {
          restored = await syncMetadata(previous, request.userId)
        } catch {
          restored = false
        }
        // Compensation itself verifies expectedUserId; a switch to B must be
        // reported as stale and never apply A's old metadata to B.
        if (!isCurrentUser(request.userId)) return { status: 'stale' }
        if (restored) return { status: 'error', error }
        return { status: 'inconsistent', error }
      }
      // Without knowing the previous server username we cannot prove metadata
      // and profile are consistent after the failed PATCH.
      if (previous === null) return { status: 'error', error }
      return { status: 'inconsistent', error }
    }

    return { status: 'error', error }
  }
}
