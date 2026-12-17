import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { LogIn, Star, UserPlus, X } from 'lucide-react'

export function FavoriteAuthPrompt({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    const previousOverflow = document.body.style.overflow
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-center justify-center px-4 py-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.18 }}
        >
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-black/75 backdrop-blur-sm"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="favorite-auth-title"
            initial={reduce ? false : { opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: reduce ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/[0.09] bg-panel p-6 shadow-[0_32px_100px_-24px_rgba(0,0,0,.95)] sm:p-8"
          >
            <span className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-accent/10 blur-3xl" />
            <div className="relative flex items-start justify-between gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
                <Star className="h-5 w-5" />
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-white active:scale-95"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <h2 id="favorite-auth-title" className="relative mt-5 font-display text-2xl font-extrabold tracking-tight text-white">
              {t('favorites.authPromptTitle')}
            </h2>
            <p className="relative mt-2 text-sm leading-relaxed text-muted">
              {t('favorites.authPromptText')}
            </p>

            <div className="relative mt-6 grid gap-2.5 sm:grid-cols-2">
              <Link
                to="/signup"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-ink transition hover:bg-accentStrong active:scale-[0.98]"
              >
                <UserPlus className="h-4 w-4" />
                {t('auth.signUp')}
              </Link>
              <Link
                to="/login"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-accent/30 hover:text-accent active:scale-[0.98]"
              >
                <LogIn className="h-4 w-4" />
                {t('auth.signIn')}
              </Link>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
