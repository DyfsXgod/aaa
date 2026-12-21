import { updateProfile } from '../api/me'
import { refreshAccessTokenForUser } from '../api/tokenRefresh'
import { getSupabaseSync } from '../lib/supabase'
import { LanguageSyncController } from './languageSyncController'

/**
 * One controller for the whole app. Both `LanguageSwitcher` and `AccountPage`
 * read the same snapshot, so an error raised by one component is visible to
 * the other and is reset when the signed-in account changes.
 */
export const languageSyncController = new LanguageSyncController({
  api: {
    updateProfile: (update, accessToken, options) =>
      updateProfile(update, { accessToken, ...options }),
    refreshAccessToken: (expectedUserId) =>
      refreshAccessTokenForUser(getSupabaseSync(), expectedUserId),
  },
})
