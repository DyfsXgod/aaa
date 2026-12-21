import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { MapPin } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Match } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn, formatMatchDateLabel, matchHasScore, statusLabel } from '../../lib/utils'
import { TeamCrest } from '../ui/TeamCrest'
import { LeagueBadge } from '../ui/LeagueBadge'
import { LivePill } from '../ui/LivePill'
import { easeOut } from '../../lib/motion'

export function Scoreboard({
  match,
  actions,
  className,
}: {
  match: Match
  actions?: ReactNode
  className?: string
}) {
  const { t } = useTranslation()
  const { getTeam, getLeague } = useFootballData()
  const home = getTeam(match.homeTeamId)
  const away = getTeam(match.awayTeamId)
  const league = getLeague(match.leagueId)
  const live = match.status === 'live' || match.status === 'halftime'
  const finished = match.status === 'finished'
  const scheduled = !live && !finished
  const hasScore = matchHasScore(match)
  const homeLeads = hasScore && match.homeScore > match.awayScore
  const awayLeads = hasScore && match.awayScore > match.homeScore
  const reduce = useReducedMotion()
  const [flash, setFlash] = useState(false)
  const scoreKey = hasScore ? `${match.homeScore}-${match.awayScore}` : match.status
  const prevScore = useRef(scoreKey)

  useEffect(() => {
    if (prevScore.current !== scoreKey) {
      prevScore.current = scoreKey
      if (hasScore) {
        setFlash(true)
        const timeout = window.setTimeout(() => setFlash(false), 950)
        return () => window.clearTimeout(timeout)
      }
    }
  }, [hasScore, scoreKey])

  return (
    <section
      className={cn(
        'card card-spotlight relative overflow-hidden p-5 transition-shadow duration-500 sm:p-7',
        live && 'border-accent/20 shadow-[0_24px_60px_-40px_rgba(61,220,132,0.5)]',
        finished && 'border-white/[0.08]',
        scheduled && 'border-white/[0.06]',
        flash && !reduce && 'animate-[goal-flash_0.95s_ease-out]',
        className,
      )}
    >
      <h1 className="sr-only">
        {home.name} {t('common.vs')} {away.name} {t('common.matchCentre')}
      </h1>
      {live && (
        <>
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
          <span aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-accent/[0.07] blur-3xl" />
        </>
      )}
      {scheduled && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent" />
      )}
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <LeagueBadge league={league} showCountry />
          <span className="hidden text-[10px] font-semibold uppercase tracking-[0.14em] text-muted sm:inline">
            {formatMatchDateLabel(match.dateLabel)}
          </span>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {live ? (
            <LivePill match={match} />
          ) : (
            <span
              className={cn(
                'rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em]',
                finished
                  ? 'border-white/10 bg-white/[0.04] text-slate-300'
                  : 'border-accent/15 bg-accent/[0.05] text-slate-200',
              )}
            >
              {statusLabel(match)}
            </span>
          )}
          {actions}
        </div>
      </div>

      <div className="relative mt-7 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-8">
        <Link to={`/teams/${home.id}`} className="group flex min-w-0 flex-col items-center gap-3 text-center">
          <TeamCrest team={home} size="xl" glow className="!h-16 !w-16 !text-base transition-transform duration-300 group-hover:scale-105 sm:!h-20 sm:!w-20 sm:!text-lg" />
          <span className="min-w-0 max-w-full">
            <span className="block break-words font-display text-xs font-bold leading-tight text-white transition-colors duration-300 group-hover:text-accent sm:text-sm md:text-base">{home.name}</span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
              {t('common.home')}
            </span>
          </span>
        </Link>

        <div className="flex min-w-0 flex-col items-center gap-2">
          <div
            className={cn(
              'tabular flex items-center gap-2 font-display font-extrabold tracking-tighter text-white sm:gap-3',
              flash && !reduce && 'animate-[score-pop_0.55s_ease-out]',
            )}
          >
            {hasScore ? (
              <>
                <motion.span
                  key={`h-${match.homeScore}`}
                  initial={reduce ? false : { y: -10, opacity: 0.45, scale: 0.9 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  transition={{ duration: 0.32, ease: easeOut }}
                  className={cn('inline-block text-4xl sm:text-6xl', homeLeads && 'text-accent')}
                >
                  {match.homeScore}
                </motion.span>
                <span className="text-xl font-bold text-muted/60 sm:text-3xl">:</span>
                <motion.span
                  key={`a-${match.awayScore}`}
                  initial={reduce ? false : { y: -10, opacity: 0.45, scale: 0.9 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  transition={{ duration: 0.32, ease: easeOut }}
                  className={cn('inline-block text-4xl sm:text-6xl', awayLeads && 'text-accent')}
                >
                  {match.awayScore}
                </motion.span>
              </>
            ) : (
              <span className="flex flex-col items-center text-center">
                <span className="text-3xl sm:text-5xl">
                  {scheduled ? match.time : '—'}
                </span>
                {scheduled && (
                  <span className="mt-1 text-[9px] font-bold uppercase tracking-[0.16em] text-muted sm:text-[10px]">
                    {match.timezone ?? 'UTC'}
                  </span>
                )}
              </span>
            )}
          </div>
          {match.halftime && (
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t('status.ht')} {match.halftime[0]} - {match.halftime[1]}
            </span>
          )}
          <span className="flex max-w-full flex-wrap items-center justify-center gap-1 text-center text-[10px] text-muted">
            <MapPin className="h-3 w-3 shrink-0" />
            {match.venue}
          </span>
        </div>

        <Link to={`/teams/${away.id}`} className="group flex min-w-0 flex-col items-center gap-3 text-center">
          <TeamCrest team={away} size="xl" glow className="!h-16 !w-16 !text-base transition-transform duration-300 group-hover:scale-105 sm:!h-20 sm:!w-20 sm:!text-lg" />
          <span className="min-w-0 max-w-full">
            <span className="block break-words font-display text-xs font-bold leading-tight text-white transition-colors duration-300 group-hover:text-accent sm:text-sm md:text-base">{away.name}</span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
              {t('common.away')}
            </span>
          </span>
        </Link>
      </div>
    </section>
  )
}
