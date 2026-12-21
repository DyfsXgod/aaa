import { motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { Match } from '../../types'
import { cn } from '../../lib/utils'

export function LivePill({
  match,
  className,
  showLabel = true,
}: {
  match: Match
  className?: string
  showLabel?: boolean
}) {
  const { t } = useTranslation()
  const isLive = match.status === 'live'
  const isHalf = match.status === 'halftime'
  const reduce = useReducedMotion()

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em] transition-colors duration-300',
        isLive
          ? 'border-accent/25 bg-accent/10 text-accent shadow-[0_0_18px_-10px_rgba(0,255,102,0.85)]'
          : isHalf
            ? 'border-amber/25 bg-amber/10 text-amber'
            : 'border-white/[0.08] bg-white/[0.035] text-slate-300',
        className,
      )}
    >
      {isLive && (
        <span className="relative flex h-1.5 w-1.5">
          {!reduce && (
            <motion.span
              className="absolute inline-flex h-full w-full rounded-full bg-accent"
              animate={{ scale: [1, 1.9, 1], opacity: [0.65, 0, 0.65] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
        </span>
      )}
      {!isLive && !isHalf && showLabel && match.status !== 'finished' && (
        <span className="h-1 w-1 rounded-full bg-current/70" />
      )}
      {showLabel && (
        <>
          {isLive && <span className="sr-only">{t('status.live')} </span>}
          <span className="tabular">
            {isLive ? `${match.minute ?? 0}'` : isHalf ? t('status.halfTime') : match.status === 'finished' ? t('status.fullTime') : match.time}
          </span>
        </>
      )}
    </span>
  )
}
