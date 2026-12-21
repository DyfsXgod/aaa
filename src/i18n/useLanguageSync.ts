import { useCallback, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { changeLanguageSmooth, persistLanguage, type LanguageCode } from './index'
import { languageSyncController } from './languageSyncStore'

export function useLanguageSync() {
  const { i18n } = useTranslation()
  const { user, session } = useAuth()
  const snapshot = useSyncExternalStore(
    languageSyncController.subscribe,
    languageSyncController.getSnapshot,
    languageSyncController.getSnapshot,
  )
  const userId = user?.id ?? null
  const sessionBelongsToUser = Boolean(
    userId && session && session.user?.id === userId && session.access_token,
  )
  const accessToken = sessionBelongsToUser ? session!.access_token : null

  const changeLanguage = useCallback(
    async (code: LanguageCode): Promise<boolean> => {
      persistLanguage(code)

      // Fire-and-forget the local switch so its promise is always observed,
      // but start the server sync synchronously to preserve selection order.
      try {
        const localChange = changeLanguageSmooth(i18n, code)
        void Promise.resolve(localChange).catch((error) => {
          console.error('[i18n] failed to change language', error)
        })
      } catch (error) {
        console.error('[i18n] failed to change language', error)
      }

      if (!userId) return true

      try {
        // Capture this account's token and userId together; the queued task
        // never looks up the current session again, and the controller rejects
        // the request if its expected user no longer matches the active one.
        const result = await languageSyncController.sync(code, userId, accessToken)
        return result !== 'error'
      } catch (error) {
        console.error('[i18n] failed to sync language', error)
        return false
      }
    },
    [i18n, session, userId, accessToken],
  )

  const resetSyncError = useCallback(() => {
    languageSyncController.resetError()
  }, [])

  const syncStatus = snapshot.userId === userId ? snapshot.status : 'idle'

  return {
    changeLanguage,
    syncError: syncStatus === 'error',
    syncStatus,
    resetSyncError,
  }
}
