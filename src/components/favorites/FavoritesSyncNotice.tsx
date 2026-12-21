import { AlertTriangle, RefreshCw } from 'lucide-react'
import { motion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { useFavorites } from '../../context/FavoritesContext'
import { getFavoritesSyncNotice } from '../../lib/favoritesSyncNotice'
import { easeOut } from '../../lib/motion'

export function FavoritesSyncNotice() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { syncError, refreshFavorites } = useFavorites()
  const notice = getFavoritesSyncNotice(syncError, !user)
  if (!notice) return null

  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: -8, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.24, ease: easeOut }}
      className="notification-surface relative mb-4 flex flex-wrap items-center justify-between gap-3 border-amber/25 bg-amber/[0.08] text-amber shadow-[0_18px_44px_-26px_rgba(251,191,36,0.35)]"
    >
      <span className="flex min-w-0 items-center gap-2">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="leading-relaxed">{t(notice.messageKey)}</span>
      </span>
      <button
        type="button"
        onClick={refreshFavorites}
        className="group inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber/25 bg-amber/10 px-3 py-1.5 text-[11px] font-semibold text-amber transition hover:bg-amber/15 active:scale-[0.98]"
      >
        <RefreshCw className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-180" />
        {t(notice.retryKey)}
      </button>
    </motion.div>
  )
}
