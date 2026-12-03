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
  const isLive = match.status === 'live'
  const isHalf = match.status === 'halftime'

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-bold uppercase tracking-[0.12em]',
        isLive
          ? 'border-accent/25 bg-accent/10 text-accent'
          : isHalf
            ? 'border-amber/25 bg-amber/10 text-amber'
            : 'border-white/10 bg-white/5 text-slate-300',
        className,
      )}
    >
      {isLive && (
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-70" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
        </span>
      )}
      {!showLabel && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {showLabel &&
        (isLive
          ? `${match.minute ?? 0}'`
          : isHalf
            ? 'Half-time'
            : match.status === 'finished'
              ? 'Full-time'
              : match.time)}
    </span>
  )
}
