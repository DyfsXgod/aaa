import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { cn } from '../../lib/utils'

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { t } = useTranslation()
  return (
    <Link to="/" className={cn('group flex items-center gap-3', className)} aria-label={t('logo.home')}>
      <span className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[13px] bg-gradient-to-br from-accent via-[#2fd47a] to-[#169b56] transition-transform duration-300 group-hover:scale-105">
        <span className="absolute inset-x-1.5 top-1 h-px bg-white/50" />
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-ink" fill="none" aria-hidden="true">
          <path d="M7 19V5h10v3.6h-6.2v2.6h5.4v3.5h-5.4V19H7Z" fill="currentColor" />
          <circle cx="17.4" cy="17.4" r="1.6" fill="currentColor" />
        </svg>
        <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-white/90 ring-2 ring-ink" />
      </span>
      {!compact && (
        <span className="leading-none">
          <span className="block font-display text-[19px] font-extrabold tracking-[0.14em] text-white">
            FOOTLY
          </span>
          <span className="mt-1.5 block text-[8.5px] font-semibold uppercase tracking-[0.3em] text-muted">
            {t('logo.tagline')}
          </span>
        </span>
      )}
    </Link>
  )
}
