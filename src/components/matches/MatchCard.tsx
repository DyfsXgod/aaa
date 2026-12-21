import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Clock3, MapPin } from 'lucide-react'
import type { League, Match, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { formatMatchDateLabel } from '../../lib/utils'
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
      className="card card-hover card-spotlight group relative flex h-full flex-col overflow-hidden p-4 sm:p-5"
      aria-label={`${home.name} ${t('common.vs')} ${away.name}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent transition-all duration-300 group-hover:via-accent/55"
      />
      <div className="flex items-center justify-between gap-2">
        <LeagueBadge league={league} />
        <span className="inline-flex items-center gap-1 rounded-full border border-cyan/15 bg-cyan/[0.045] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-200 transition-colors duration-300 group-hover:border-cyan/30">
          <Clock3 className="h-3 w-3 text-cyan/80" />
          {match.time}
        </span>
      </div>

      <div className="mt-5 space-y-3">
        {[home, away].map((team) => (
          <div key={team.id} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <TeamCrest team={team} size="md" className="transition-transform duration-300 group-hover:scale-[1.04]" />
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold text-slate-100 transition-colors duration-300 group-hover:text-white">
                  {team.name}
                </span>
                <span className="mt-0.5 block text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {team.code}
                </span>
              </span>
            </span>
            <span className="h-px w-5 shrink-0 bg-white/10 transition-all duration-300 group-hover:w-8 group-hover:bg-accent/45" />
          </div>
        ))}
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[0.055] pt-3.5">
        <span className="flex min-w-0 items-center gap-1.5 truncate text-[10px] text-muted">
          <MapPin className="h-3 w-3 shrink-0 text-cyan/60" />
          {match.venue}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition-colors duration-300 group-hover:text-accent">
          {formatMatchDateLabel(match.dateLabel)}
          <ArrowUpRight className="h-3 w-3 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  )
}
