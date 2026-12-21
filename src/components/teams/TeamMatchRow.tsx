import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Match } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn, matchHasScore } from '../../lib/utils'
import { TeamCrest } from '../ui/TeamCrest'

function StatusChip({ match }: { match: Match }) {
  const { t } = useTranslation()
  if (match.status === 'live') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-accent/25 bg-accent/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.08em] text-accent">
        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
        <span className="tabular">
          {t('status.live')} {match.minute ?? 0}'
        </span>
      </span>
    )
  }
  if (match.status === 'halftime') {
    return (
      <span
        title={t('status.halfTime')}
        className="inline-flex items-center rounded-full border border-amber/25 bg-amber/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.08em] text-amber"
      >
        {t('status.ht')}
      </span>
    )
  }
  if (match.status === 'finished') {
    return (
      <span
        title={t('status.fullTime')}
        className="inline-flex items-center rounded-full border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.08em] text-muted"
      >
        {t('status.ft')}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded-full border border-sky-400/20 bg-sky-400/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.08em] text-sky-300">
      {t('status.scheduled')}
    </span>
  )
}

/**
 * Compact match row designed for the narrow team match column. Unlike the
 * shared MatchRow it keeps team names visible and never relies on viewport
 * breakpoints that would squeeze content inside a 320–360px column.
 */
export function TeamMatchRow({ match }: { match: Match }) {
  const { t } = useTranslation()
  const { getTeam, getLeague } = useFootballData()
  const home = getTeam(match.homeTeamId)
  const away = getTeam(match.awayTeamId)
  const league = getLeague(match.leagueId)
  const live = match.status === 'live' || match.status === 'halftime'
  const hasScore = matchHasScore(match)
  const homeLeads = hasScore && match.homeScore > match.awayScore
  const awayLeads = hasScore && match.awayScore > match.homeScore
  const scheduled = match.status === 'scheduled'

  return (
    <Link
      to={`/matches/${match.id}`}
      aria-label={`${home.name} ${t('common.vs')} ${away.name}`}
      className="group block min-w-0 rounded-xl border border-white/[0.05] bg-white/[0.02] p-2.5 transition-colors duration-200 hover:border-white/[0.1] hover:bg-white/[0.04]"
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <StatusChip match={match} />
          <span className="truncate text-[8px] font-bold uppercase tracking-[0.1em] text-muted">
            {league.code}
          </span>
        </span>
        <span className="hidden max-w-[48%] shrink-0 truncate text-[9px] text-muted sm:inline-block">
          {match.venue}
        </span>
      </div>

      <div className="mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <TeamCrest team={home} size="sm" className="!h-6 !w-6 !text-[7px]" />
          <span className="min-w-0 truncate text-[11px] font-semibold text-slate-200 transition-colors group-hover:text-white">
            {home.shortName}
          </span>
        </span>

        <span
          className={cn(
            'tabular flex h-7 min-w-[46px] items-center justify-center gap-0.5 rounded-lg border px-2 font-display text-[12px] font-extrabold transition-colors',
            live
              ? 'border-accent/20 bg-accent/10 text-white'
              : match.status === 'finished'
                ? 'border-white/[0.06] bg-white/[0.03] text-slate-200'
                : 'border-white/[0.05] bg-white/[0.02] text-slate-300',
          )}
        >
          {scheduled || !hasScore ? (
            <span className="tabular text-[11px] font-bold">{scheduled ? match.time : '—'}</span>
          ) : (
            <>
              <span className={cn(homeLeads && 'text-accent')}>{match.homeScore}</span>
              <span className="text-muted/60">:</span>
              <span className={cn(awayLeads && 'text-accent')}>{match.awayScore}</span>
            </>
          )}
        </span>

        <span className="flex min-w-0 items-center justify-end gap-1.5">
          <span className="min-w-0 truncate text-right text-[11px] font-semibold text-slate-200 transition-colors group-hover:text-white">
            {away.shortName}
          </span>
          <TeamCrest team={away} size="sm" className="!h-6 !w-6 !text-[7px]" />
        </span>
      </div>
    </Link>
  )
}
