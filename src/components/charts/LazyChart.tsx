import { Suspense, useRef, type CSSProperties, type ReactNode } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { easeOut } from '../../lib/motion'
import { cn } from '../../lib/utils'
import { Spinner } from '../motion/Spinner'

export function ChartFallback({ className }: { className?: string }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <motion.div
      role="status"
      aria-label={t('common.loading')}
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduce ? 0 : 0.22, ease: easeOut }}
      className={cn(
        'relative flex h-full min-h-[96px] w-full items-center justify-center overflow-hidden rounded-xl border border-white/[0.045] bg-[radial-gradient(circle_at_50%_0%,rgba(0,255,102,0.06),transparent_62%)]',
        className,
      )}
    >
      <span aria-hidden="true" className="premium-grid pointer-events-none absolute inset-0 opacity-25" />
      <span className="relative grid h-9 w-9 place-items-center rounded-xl border border-accent/15 bg-accent/[0.05]">
        <Spinner className="h-4 w-4" />
      </span>
      <span className="sr-only">{t('common.loading')}</span>
    </motion.div>
  )
}

/**
 * Keeps the chart's fixed height while the block is offscreen, then mounts the
 * lazy Recharts chart only when it enters the viewport. This both defers the
 * chart chunk request and starts Recharts animations only for visible charts.
 */
export function LazyChart({
  children,
  className,
  style,
  fallbackClassName,
}: {
  children: ReactNode
  className?: string
  style?: CSSProperties
  fallbackClassName?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true, amount: 0.1 })

  return (
    <div ref={ref} className={cn('relative min-w-0', className)} style={style}>
      {inView ? (
        <Suspense fallback={<ChartFallback className={fallbackClassName} />}>{children}</Suspense>
      ) : (
        <ChartFallback className={fallbackClassName} />
      )}
    </div>
  )
}
