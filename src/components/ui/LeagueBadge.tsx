import type { League } from '../../types'
import { cn, localizeCountry } from '../../lib/utils'

export function LeagueBadge({
  league,
  showCountry = false,
  className,
}: {
  league: League
  showCountry?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.035] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-300',
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: league.accent }} />
      {league.shortName}
      {showCountry && <span className="text-muted">· {localizeCountry(league.countryCode, league.country)}</span>}
    </span>
  )
}
