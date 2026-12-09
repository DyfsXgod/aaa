import { Link } from 'react-router-dom'
import { ArrowUpRight, Clock3, MapPin } from 'lucide-react'
import type { League, Match, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { TeamCrest } from '../ui/TeamCrest'
import { LeagueBadge } from '../ui/LeagueBadge'

export function MatchCard({
  match,
  homeTeam,
  awayTeam,
  league: leagueProp,
}: {
  match: Match
  homeTeam?: Team
  awayTeam?: Team
  league?: League
}) {
  const { getTeam, getLeague } = useFootballData()
  const home = homeTeam ?? getTeam(match.homeTeamId)
  const away = awayTeam ?? getTeam(match.awayTeamId)
  const league = leagueProp ?? getLeague(match.leagueId)

  return (
    <Link
      to={`/matches/${match.id}`}
      className="card card-hover group flex flex-col overflow-hidden p-4"
      aria-label={`${home.name} vs ${away.name}`}
    >
      <div className="flex items-center justify-between gap-2">
        <LeagueBadge league={league} />
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
          <Clock3 className="h-3 w-3" />
          {match.time}
        </span>
      </div>

      <div className="mt-4 space-y-2.5">
        {[home, away].map((team) => (
          <div key={team.id} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <TeamCrest team={team} size="md" />
              <span className="truncate text-sm font-semibold text-slate-200">{team.name}</span>
            </span>
            <span className="h-px w-5 shrink-0 bg-white/10" />
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.05] pt-3">
        <span className="flex min-w-0 items-center gap-1 truncate text-[10px] text-muted">
          <MapPin className="h-3 w-3 shrink-0" />
          {match.venue}
        </span>
        <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted transition group-hover:text-accent">
          {match.dateLabel}
          <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  )
}
