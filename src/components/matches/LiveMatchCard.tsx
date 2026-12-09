import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import type { League, Match, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn } from '../../lib/utils'
import { progressForMatch } from '../../lib/utils'
import { TeamCrest } from '../ui/TeamCrest'
import { LeagueBadge } from '../ui/LeagueBadge'
import { LivePill } from '../ui/LivePill'

export function LiveMatchCard({
  match,
  featured = false,
  homeTeam,
  awayTeam,
  league: leagueProp,
}: {
  match: Match
  featured?: boolean
  homeTeam?: Team
  awayTeam?: Team
  league?: League
}) {
  const { getTeam, getLeague } = useFootballData()
  const home = homeTeam ?? getTeam(match.homeTeamId)
  const away = awayTeam ?? getTeam(match.awayTeamId)
  const league = leagueProp ?? getLeague(match.leagueId)
  const progress = progressForMatch(match)

  return (
    <Link
      to={`/matches/${match.id}`}
      className={cn(
        'card card-hover group relative flex flex-col overflow-hidden p-4',
        featured && 'ring-1 ring-accent/15',
      )}
      aria-label={`${home.name} vs ${away.name} live`}
    >

      <div className="relative flex items-center justify-between gap-2">
        <LeagueBadge league={league} />
        <LivePill match={match} />
      </div>

      <div className="relative mt-4 space-y-2">
        {[
          { team: home, score: match.homeScore, leading: match.homeScore > match.awayScore },
          { team: away, score: match.awayScore, leading: match.awayScore > match.homeScore },
        ].map(({ team, score, leading }) => (
          <div key={team.id} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <TeamCrest team={team} size="md" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-200">{team.shortName}</span>
                <span className="block text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {team.code}
                </span>
              </span>
            </span>
            <span
              className={cn(
                'tabular font-display text-[26px] font-extrabold leading-none tracking-tight',
                leading ? 'text-white' : 'text-slate-400',
              )}
            >
              {score}
            </span>
          </div>
        ))}
      </div>

      <div className="relative mt-4 border-t border-white/[0.05] pt-3">
        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
          <span>
            {match.stats.shots[0]} - {match.stats.shots[1]} shots
          </span>
          <span className="flex items-center gap-1 text-accent opacity-0 transition group-hover:opacity-100">
            Match centre
            <ArrowUpRight className="h-3 w-3" />
          </span>
          <span>
            xG {match.stats.xG[0].toFixed(1)} - {match.stats.xG[1].toFixed(1)}
          </span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
          <span
            className="block h-full rounded-full bg-gradient-to-r from-accentDim via-accent to-accentStrong transition-all duration-700"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </Link>
  )
}
