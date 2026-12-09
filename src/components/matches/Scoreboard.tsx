import { Link } from 'react-router-dom'
import { MapPin } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Match } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn, statusLabel } from '../../lib/utils'
import { TeamCrest } from '../ui/TeamCrest'
import { LeagueBadge } from '../ui/LeagueBadge'
import { LivePill } from '../ui/LivePill'

export function Scoreboard({
  match,
  actions,
  className,
}: {
  match: Match
  actions?: ReactNode
  className?: string
}) {
  const { getTeam, getLeague } = useFootballData()
  const home = getTeam(match.homeTeamId)
  const away = getTeam(match.awayTeamId)
  const league = getLeague(match.leagueId)
  const live = match.status === 'live' || match.status === 'halftime'

  return (
    <section
      className={cn(
        'card relative overflow-hidden p-5 sm:p-7',
        live && 'border-accent/15',
        className,
      )}
    >
      <h1 className="sr-only">
        {home.name} vs {away.name} match centre
      </h1>
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <LeagueBadge league={league} showCountry />
          <span className="hidden text-[10px] font-semibold uppercase tracking-[0.14em] text-muted sm:inline">
            {match.dateLabel}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {live ? (
            <LivePill match={match} />
          ) : (
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-300">
              {statusLabel(match)}
            </span>
          )}
          {actions}
        </div>
      </div>

      <div className="relative mt-7 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-8">
        <Link to={`/teams/${home.id}`} className="group flex flex-col items-center gap-3 text-center">
          <TeamCrest team={home} size="xl" glow className="transition-transform duration-300 group-hover:scale-105" />
          <span>
            <span className="block font-display text-sm font-bold text-white sm:text-base">{home.name}</span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
              Home
            </span>
          </span>
        </Link>

        <div className="flex flex-col items-center gap-2">
          <div className="tabular flex items-center gap-3 font-display font-extrabold tracking-tighter text-white">
            <span className={cn('text-5xl sm:text-6xl', match.homeScore > match.awayScore && 'text-accent')}>
              {match.homeScore}
            </span>
            <span className="text-2xl font-bold text-muted/60 sm:text-3xl">:</span>
            <span className={cn('text-5xl sm:text-6xl', match.awayScore > match.homeScore && 'text-accent')}>
              {match.awayScore}
            </span>
          </div>
          {match.halftime && (
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              HT {match.halftime[0]} - {match.halftime[1]}
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-[10px] text-muted">
            <MapPin className="h-3 w-3" />
            {match.venue}
          </span>
        </div>

        <Link to={`/teams/${away.id}`} className="group flex flex-col items-center gap-3 text-center">
          <TeamCrest team={away} size="xl" glow className="transition-transform duration-300 group-hover:scale-105" />
          <span>
            <span className="block font-display text-sm font-bold text-white sm:text-base">{away.name}</span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
              Away
            </span>
          </span>
        </Link>
      </div>
    </section>
  )
}
