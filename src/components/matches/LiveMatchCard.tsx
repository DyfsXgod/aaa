import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import type { League, Match, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn, formatNumber, matchHasScore, progressForMatch } from '../../lib/utils'
import { hasValidMatchStats } from '../../lib/teamAnalytics'
import { TeamCrest } from '../ui/TeamCrest'
import { LeagueBadge } from '../ui/LeagueBadge'
import { LivePill } from '../ui/LivePill'
import { easeOut } from '../../lib/motion'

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
  const { t } = useTranslation()
  const { getTeam, getLeague } = useFootballData()
  const home = homeTeam ?? getTeam(match.homeTeamId)
  const away = awayTeam ?? getTeam(match.awayTeamId)
  const league = leagueProp ?? getLeague(match.leagueId)
  const progress = progressForMatch(match)
  const reduce = useReducedMotion()
  const isLive = match.status === 'live' || match.status === 'halftime'
  const hasScore = matchHasScore(match)
  const homeLeads = hasScore && match.homeScore > match.awayScore
  const awayLeads = hasScore && match.awayScore > match.homeScore
  const stats = hasValidMatchStats(match) ? match.stats : null
  const [flash, setFlash] = useState(false)
  const scoreKey = hasScore ? `${match.homeScore}-${match.awayScore}` : match.status
  const prevScore = useRef(scoreKey)
  useEffect(() => {
    if (prevScore.current !== scoreKey) {
      prevScore.current = scoreKey
      if (hasScore) {
        setFlash(true)
        const t = window.setTimeout(() => setFlash(false), 900)
        return () => window.clearTimeout(t)
      }
    }
  }, [hasScore, scoreKey])

  return (
    <Link
      to={`/matches/${match.id}`}
      className={cn(
        'card card-hover card-spotlight group relative flex h-full flex-col overflow-hidden p-4 sm:p-5',
        featured && 'ring-1 ring-accent/20',
        flash && !reduce && 'animate-[goal-flash_0.9s_ease-out]',
      )}
      aria-label={`${home.name} ${t('common.vs')} ${away.name} ${t('status.live')}`}
    >
      {isLive && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent opacity-80"
        />
      )}

      <div className="relative flex items-center justify-between gap-2">
        <LeagueBadge league={league} />
        <LivePill match={match} />
      </div>

      <div className="relative mt-4 space-y-2">
        {[
          { team: home, score: hasScore ? match.homeScore : '—', leading: homeLeads },
          { team: away, score: hasScore ? match.awayScore : '—', leading: awayLeads },
        ].map(({ team, score, leading }) => (
          <div key={team.id} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <TeamCrest team={team} size="md" className="transition-transform duration-300 group-hover:scale-[1.03]" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-100 transition-colors duration-300 group-hover:text-white">
                  {team.shortName}
                </span>
                <span className="block text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {team.code}
                </span>
              </span>
            </span>
            <motion.span
              key={`${team.id}-${score}`}
              initial={reduce ? false : { opacity: 0.6, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.28, ease: easeOut }}
              className={cn(
                'tabular font-display text-[26px] font-extrabold leading-none tracking-tight transition-colors duration-300',
                leading ? 'text-white group-hover:text-accent' : 'text-slate-400 group-hover:text-slate-200',
              )}
            >
              {score}
            </motion.span>
          </div>
        ))}
      </div>

      <div className="relative mt-4 border-t border-white/[0.05] pt-3">
        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
          {stats ? (
            <>
              <span>
                {stats.shots[0]} - {stats.shots[1]} {t('matchDetail.shots')}
              </span>
              <span className="hidden items-center gap-1 text-accent transition duration-300 sm:flex sm:opacity-0 sm:group-hover:opacity-100">
                {t('common.matchCentre')}
                <ArrowUpRight className="h-3 w-3 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </span>
              <span>
                {t('players.xg')} {formatNumber(stats.xG[0], 1)} - {formatNumber(stats.xG[1], 1)}
              </span>
            </>
          ) : (
            <>
              <span>
                {match.time} {match.timezone ?? 'UTC'}
              </span>
              <span className="hidden items-center gap-1 text-accent transition duration-300 sm:flex sm:opacity-0 sm:group-hover:opacity-100">
                {t('common.matchCentre')}
                <ArrowUpRight className="h-3 w-3 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </span>
              <span>{t('matchDetail.statsUnavailableShort')}</span>
            </>
          )}
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.055]">
          <motion.span
            className="block h-full rounded-full bg-gradient-to-r from-accentDim via-accent to-accentStrong"
            initial={reduce ? false : { width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.8, ease: easeOut }}
          />
        </div>
      </div>
    </Link>
  )
}
