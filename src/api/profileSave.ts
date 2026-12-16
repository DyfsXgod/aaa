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

/**
 * Saves only the profile fields owned by this form. Language is intentionally
 * excluded: it is written exclusively through LanguageSyncController, so a
 * delayed profile save cannot overwrite a newer language selection.
 */
export async function saveProfileForUser(
  api: ProfileSaveApi,
  request: { userId: string; accessToken: string; payload: ProfileSavePayload },
  isCurrentUser: (userId: string) => boolean,
): Promise<ProfileSaveOutcome> {
  if (!request.userId || !request.accessToken || !isCurrentUser(request.userId)) {
    return { status: 'stale' }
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
    return {
      status: 'applied',
      username: profile.username ?? null,
      avatarUrl: profile.avatarUrl ?? null,
    }
  } catch (error) {
    if (!isCurrentUser(request.userId)) return { status: 'stale' }
    return { status: 'error', error }
  }
}
