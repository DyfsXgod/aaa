import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { MapPin } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'
import type { Match } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn, formatMatchDateLabel, statusLabel } from '../../lib/utils'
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
  const reduce = useReducedMotion()

  return (
    <section
      className={cn(
        'card relative overflow-hidden p-5 sm:p-7',
        live && 'border-accent/15 shadow-[0_24px_60px_-40px_rgba(61,220,132,0.45)]',
        className,
      )}
    >
      <h1 className="sr-only">
        {home.name} {t('common.vs')} {away.name} {t('common.matchCentre')}
      </h1>
      {live && <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent" />}
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <LeagueBadge league={league} showCountry />
          <span className="hidden text-[10px] font-semibold uppercase tracking-[0.14em] text-muted sm:inline">
            {formatMatchDateLabel(match.dateLabel)}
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
            <span className="block font-display text-sm font-bold text-white transition-colors duration-300 group-hover:text-accent sm:text-base">{home.name}</span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
              {t('common.home')}
            </span>
          </span>
        </Link>

        <div className="flex flex-col items-center gap-2">
          <div className="tabular flex items-center gap-3 font-display font-extrabold tracking-tighter text-white">
            <motion.span key={`h-${match.homeScore}`} initial={reduce ? false : { y: -8, opacity: 0.5 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.28, ease: easeOut }} className={cn('text-5xl sm:text-6xl', match.homeScore > match.awayScore && 'text-accent')}>
              {match.homeScore}
            </motion.span>
            <span className="text-2xl font-bold text-muted/60 sm:text-3xl">:</span>
            <motion.span key={`a-${match.awayScore}`} initial={reduce ? false : { y: -8, opacity: 0.5 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.28, ease: easeOut }} className={cn('text-5xl sm:text-6xl', match.awayScore > match.homeScore && 'text-accent')}>
              {match.awayScore}
            </motion.span>
          </div>
          {match.halftime && (
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
              {t('status.ht')} {match.halftime[0]} - {match.halftime[1]}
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
            <span className="block font-display text-sm font-bold text-white transition-colors duration-300 group-hover:text-accent sm:text-base">{away.name}</span>
            <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
              {t('common.away')}
            </span>
          </span>
        </Link>
      </div>
    </section>
  )
}
