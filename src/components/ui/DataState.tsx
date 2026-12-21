import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '../../lib/utils'
import { Spinner } from '../motion/Spinner'

export function DataLoading({
  compact = false,
  className,
}: {
  compact?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t('common.loading')}
      className={cn(
        'flex w-full flex-col items-center justify-center gap-3 rounded-2xl border border-white/[0.06] bg-[radial-gradient(circle_at_50%_0%,rgba(0,255,102,0.06),transparent_62%)] px-4',
        compact ? 'min-h-[200px]' : 'min-h-[42vh]',
        className,
      )}
    >
      <span className="relative grid h-11 w-11 place-items-center rounded-2xl border border-accent/20 bg-accent/[0.06] shadow-[0_0_36px_-16px_rgba(0,255,102,0.55)]">
        <Spinner className="h-5 w-5" />
      </span>
      <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted/85">
        {t('common.loading')}
      </span>
    </div>
  )
}

export function DataError({
  onRetry,
  compact = false,
  fullPage = false,
  className,
}: {
  onRetry?: () => void
  compact?: boolean
  fullPage?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div
      role="alert"
      className={cn(
        'relative isolate flex w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-amber/20 bg-[radial-gradient(circle_at_50%_0%,rgba(251,191,36,0.08),transparent_62%)] px-4 text-center',
        fullPage ? 'min-h-screen rounded-none' : compact ? 'min-h-[200px]' : 'min-h-[56vh]',
        className,
      )}
    >
      <span className="grid h-12 w-12 place-items-center rounded-2xl border border-amber/25 bg-amber/[0.08] text-amber">
        <AlertTriangle className="h-5 w-5" />
      </span>
      <p className="mt-4 max-w-sm text-sm font-semibold text-slate-100">
        {t('errors.loadFailed')}
      </p>
      <button
        type="button"
        onClick={() => (onRetry ? onRetry() : window.location.reload())}
        className="mt-4 inline-flex items-center gap-2 rounded-xl border border-accent/25 bg-accent/10 px-4 py-2.5 text-xs font-bold text-accent transition hover:bg-accent/15 active:scale-[0.98]"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        {t('common.retry')}
      </button>
    </div>
  )
}
