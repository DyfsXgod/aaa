import { Link } from 'react-router-dom'
import { MapPin, Star } from 'lucide-react'
import type { League, Match, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn } from '../../lib/utils'
import { useFavorites } from '../../context/FavoritesContext'
import { TeamCrest } from '../ui/TeamCrest'
import { LivePill } from '../ui/LivePill'

export function MatchRow({
  match,
  showLeague = false,
  homeTeam,
  awayTeam,
  league: leagueProp,
}: {
  match: Match
  showLeague?: boolean
  homeTeam?: Team
  awayTeam?: Team
  league?: League
}) {
  const { getTeam, getLeague } = useFootballData()
  const home = homeTeam ?? getTeam(match.homeTeamId)
  const away = awayTeam ?? getTeam(match.awayTeamId)
  const league = leagueProp ?? getLeague(match.leagueId)
  const { isMatchFavorite, toggleMatch } = useFavorites()
  const favorite = isMatchFavorite(match.id)
  const live = match.status === 'live' || match.status === 'halftime'
  const homeLeads = match.homeScore > match.awayScore
  const awayLeads = match.awayScore > match.homeScore

  return (
    <div className="group relative flex items-center gap-2 rounded-xl px-2 py-2 transition-colors hover:bg-white/[0.035] sm:gap-3 sm:px-3">
      <div className="flex w-12 shrink-0 flex-col items-center gap-1">
        {live ? (
          <LivePill match={match} />
        ) : (
          <span
            className={cn(
              'tabular text-[11px] font-bold',
              match.status === 'finished' ? 'text-muted' : 'text-slate-200',
            )}
          >
            {match.status === 'finished' ? 'FT' : match.time}
          </span>
        )}
        {showLeague && <span className="text-[8px] font-semibold text-muted">{league.code}</span>}
      </div>

      <Link
        to={`/matches/${match.id}`}
        className="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4"
        aria-label={`${home.name} vs ${away.name}`}
      >
        <div className="flex min-w-0 items-center justify-end gap-2.5">
          <span className="hidden truncate text-[13px] font-semibold text-slate-300 transition group-hover:text-white sm:block">
            {home.name}
          </span>
          <span className="truncate text-xs font-semibold text-slate-300 sm:hidden">{home.code}</span>
          <TeamCrest team={home} size="sm" />
        </div>

        <div
          className={cn(
            'tabular flex h-7 min-w-[52px] items-center justify-center gap-1.5 rounded-lg border px-2 font-display text-[13px] font-extrabold',
            live
              ? 'border-accent/20 bg-accent/10 text-white'
              : match.status === 'finished'
                ? 'border-white/[0.06] bg-white/[0.03] text-slate-200'
                : 'border-transparent text-muted',
          )}
        >
          <span className={cn(homeLeads && 'text-accent')}>{match.homeScore}</span>
          <span className="text-muted/60">:</span>
          <span className={cn(awayLeads && 'text-accent')}>{match.awayScore}</span>
        </div>

        <div className="flex min-w-0 items-center gap-2.5">
          <TeamCrest team={away} size="sm" />
          <span className="hidden truncate text-[13px] font-semibold text-slate-300 transition group-hover:text-white sm:block">
            {away.name}
          </span>
          <span className="truncate text-xs font-semibold text-slate-300 sm:hidden">{away.code}</span>
        </div>
      </Link>

      <span className="hidden w-32 shrink-0 items-center gap-1 truncate text-[10px] text-muted xl:flex">
        <MapPin className="h-3 w-3 shrink-0" />
        {match.venue}
      </span>

      <button
        type="button"
        onClick={() => toggleMatch(match.id)}
        aria-label={favorite ? 'Remove match from favorites' : 'Add match to favorites'}
        className={cn(
          'grid h-7 w-7 shrink-0 place-items-center rounded-lg transition',
          favorite
            ? 'text-amber hover:bg-amber/10'
            : 'text-muted/50 opacity-0 hover:bg-white/5 hover:text-amber group-hover:opacity-100 focus-visible:opacity-100',
        )}
      >
        <Star className={cn('h-3.5 w-3.5', favorite && 'fill-current')} />
      </button>
    </div>
  )
}
