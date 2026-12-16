import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Clock3, MapPin } from 'lucide-react'
import type { League, Match, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn, formatMatchDateLabel } from '../../lib/utils'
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
  const { t } = useTranslation()
  const { getTeam, getLeague } = useFootballData()
  const home = homeTeam ?? getTeam(match.homeTeamId)
  const away = awayTeam ?? getTeam(match.awayTeamId)
  const league = leagueProp ?? getLeague(match.leagueId)

  return (
    <Link
      to={`/matches/${match.id}`}
      className="card card-hover group relative flex flex-col overflow-hidden p-4"
      aria-label={`${home.name} ${t('common.vs')} ${away.name}`}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/0 to-transparent transition-opacity duration-300 group-hover:via-accent/50" />
      <div className="flex items-center justify-between gap-2">
        <LeagueBadge league={league} />
        <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.06] bg-white/[0.02] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted transition-colors duration-300 group-hover:border-accent/15 group-hover:text-slate-300">
          <Clock3 className="h-3 w-3 text-accent/70" />
          {match.time}
        </span>
      </div>

      <div className="mt-4 space-y-2.5">
        {[home, away].map((team) => (
          <div key={team.id} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <TeamCrest team={team} size="md" className="transition-transform duration-300 group-hover:scale-[1.03]" />
              <span className="truncate text-sm font-semibold text-slate-200 transition-colors duration-300 group-hover:text-white">{team.name}</span>
            </span>
            <span className={cn('h-px w-5 shrink-0 bg-white/10 transition-all duration-300 group-hover:w-7 group-hover:bg-accent/40')} />
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.05] pt-3">
        <span className="flex min-w-0 items-center gap-1 truncate text-[10px] text-muted">
          <MapPin className="h-3 w-3 shrink-0" />
          {match.venue}
        </span>
        <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted transition-colors duration-300 group-hover:text-accent">
          {formatMatchDateLabel(match.dateLabel)}
          <ArrowUpRight className="h-3 w-3 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  )
}
