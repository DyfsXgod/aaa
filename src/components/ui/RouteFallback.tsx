import { motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { easeOut } from '../../lib/motion'
import { cn } from '../../lib/utils'
import { Spinner } from '../motion/Spinner'

/**
 * Suspense fallback for lazy route chunks. In-app routes keep the shell
 * (Sidebar/TopBar/Footer) and only show this block in the central main area.
 * Auth routes use the full-page variant with the same dark FOOTLY styling.
 */
export function RouteFallback({ fullPage = false }: { fullPage?: boolean }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label={t('common.loading')}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduce ? 0 : 0.24, ease: easeOut }}
      className={cn(
        'relative isolate flex w-full flex-col items-center justify-center overflow-hidden px-4',
        fullPage
          ? 'min-h-screen bg-[#070B0F]'
          : 'min-h-[calc(100svh-160px)] rounded-2xl border border-white/[0.06] bg-[radial-gradient(circle_at_50%_0%,rgba(0,255,102,0.08),transparent_62%)]',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 -z-10',
          fullPage
            ? 'bg-[radial-gradient(circle_at_50%_18%,rgba(0,255,102,0.09),transparent_55%),radial-gradient(circle_at_84%_82%,rgba(34,211,238,0.07),transparent_55%)]'
            : 'premium-grid opacity-30',
        )}
      />
      <div className="flex w-full max-w-sm flex-col items-center gap-4">
        <span className="relative grid h-12 w-12 place-items-center rounded-2xl border border-accent/20 bg-accent/[0.06] shadow-[0_0_36px_-16px_rgba(0,255,102,0.55)]">
          <Spinner className="h-5 w-5" />
        </span>
        <div className="w-full space-y-2.5" aria-hidden="true">
          <div className="skeleton mx-auto h-3 w-24" />
          <div className="skeleton h-20 w-full rounded-2xl" />
          <div className="grid grid-cols-2 gap-2.5">
            <div className="skeleton h-14 rounded-xl" />
            <div className="skeleton h-14 rounded-xl" />
          </div>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted/85">
          {t('common.loading')}
        </span>
      </div>
    </motion.div>
  )
}
