export interface FavoritesSyncNoticeKeys {
  messageKey: string
  retryKey: string
}

/**
 * Controls the visible Favorites sync error banner. Guests have no backend
 * sync and never see it.
 */
export function getFavoritesSyncNotice(
  syncError: boolean,
  isGuest: boolean,
): FavoritesSyncNoticeKeys | null {
  if (isGuest || !syncError) return null
  return {
    messageKey: 'favorites.syncError',
    retryKey: 'favorites.retrySync',
  }
}
