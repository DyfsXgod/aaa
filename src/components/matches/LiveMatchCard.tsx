import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import type { League, Match, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn, formatNumber } from '../../lib/utils'
import { progressForMatch } from '../../lib/utils'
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
  const [flash, setFlash] = useState(false)
  const prevScore = useRef(`${match.homeScore}-${match.awayScore}`)
  useEffect(() => {
    const next = `${match.homeScore}-${match.awayScore}`
    if (prevScore.current !== next) {
      prevScore.current = next
      setFlash(true)
      const t = window.setTimeout(() => setFlash(false), 900)
      return () => window.clearTimeout(t)
    }
  }, [match.homeScore, match.awayScore])

  return (
    <Link
      to={`/matches/${match.id}`}
      className={cn(
        'card card-hover group relative flex flex-col overflow-hidden p-4 transition-shadow duration-500',
        featured && 'ring-1 ring-accent/15',
        isLive && 'hover:shadow-[0_18px_44px_-28px_rgba(61,220,132,0.35)]',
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
          { team: home, score: match.homeScore, leading: match.homeScore > match.awayScore },
          { team: away, score: match.awayScore, leading: match.awayScore > match.homeScore },
        ].map(({ team, score, leading }) => (
          <div key={team.id} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <TeamCrest team={team} size="md" className="transition-transform duration-300 group-hover:scale-[1.03]" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-slate-200 transition-colors duration-300 group-hover:text-white">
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
          <span>
            {match.stats.shots[0]} - {match.stats.shots[1]} {t('matchDetail.shots')}
          </span>
          <span className="flex items-center gap-1 text-accent opacity-0 transition duration-300 group-hover:opacity-100">
            {t('common.matchCentre')}
            <ArrowUpRight className="h-3 w-3 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </span>
          <span>
            {t('players.xg')} {formatNumber(match.stats.xG[0], 1)} - {formatNumber(match.stats.xG[1], 1)}
          </span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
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
