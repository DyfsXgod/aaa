export type FavoriteGuestAuthAction = 'allow' | 'prompt' | 'unavailable'

/**
 * Resolves what a favorite action should do for the current auth state.
 * Guests can only be prompted when Supabase Auth is configured; otherwise the
 * action is unavailable and the UI should show auth.configuredOff instead of
 * links to unusable sign-in/sign-up pages.
 */
export function resolveFavoriteGuestAuthAction(
  isAuthenticated: boolean,
  configured: boolean,
): FavoriteGuestAuthAction {
  if (isAuthenticated) return 'allow'
  return configured ? 'prompt' : 'unavailable'
}
