import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { useFavorites } from '../../context/FavoritesContext'
import { getFavoritesSyncNotice } from '../../lib/favoritesSyncNotice'

export function FavoritesSyncNotice() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { syncError, refreshFavorites } = useFavorites()
  const notice = getFavoritesSyncNotice(syncError, !user)
  if (!notice) return null

  return (
    <div
      role="alert"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber/25 bg-amber/[0.08] px-4 py-3 text-xs text-amber"
    >
      <span className="flex min-w-0 items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="leading-relaxed">{t(notice.messageKey)}</span>
      </span>
      <button
        type="button"
        onClick={refreshFavorites}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber/25 bg-amber/10 px-3 py-1.5 text-[11px] font-semibold text-amber transition hover:bg-amber/15 active:scale-[0.98]"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        {t(notice.retryKey)}
      </button>
    </div>
  )
}
