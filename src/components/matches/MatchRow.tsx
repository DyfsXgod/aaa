import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { MapPin, Star } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import type { League, Match, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn } from '../../lib/utils'
import { useFavorites } from '../../context/FavoritesContext'
import { TeamCrest } from '../ui/TeamCrest'
import { LivePill } from '../ui/LivePill'
import { easeOut } from '../../lib/motion'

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
  const { t } = useTranslation()
  const { getTeam, getLeague } = useFootballData()
  const home = homeTeam ?? getTeam(match.homeTeamId)
  const away = awayTeam ?? getTeam(match.awayTeamId)
  const league = leagueProp ?? getLeague(match.leagueId)
  const { isMatchFavorite, toggleMatch } = useFavorites()
  const favorite = isMatchFavorite(match.id)
  const live = match.status === 'live' || match.status === 'halftime'
  const homeLeads = match.homeScore > match.awayScore
  const awayLeads = match.awayScore > match.homeScore
  const reduce = useReducedMotion()
  const [flash, setFlash] = useState(false)
  const prevScore = useRef(`${match.homeScore}-${match.awayScore}`)
  useEffect(() => {
    const next = `${match.homeScore}-${match.awayScore}`
    if (prevScore.current !== next) {
      prevScore.current = next
      setFlash(true)
      const t = window.setTimeout(() => setFlash(false), 850)
      return () => window.clearTimeout(t)
    }
  }, [match.homeScore, match.awayScore])

  return (
    <div className={cn('group relative flex items-center gap-2 rounded-xl px-2 py-2 transition-all duration-300 hover:bg-white/[0.04] hover:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)] sm:gap-3 sm:px-3', flash && !reduce && 'animate-[goal-flash_0.85s_ease-out]')}>
      <div className="flex w-12 shrink-0 flex-col items-center gap-1">
        {live ? (
          <LivePill match={match} />
        ) : (
          <span
            className={cn(
              'tabular text-[11px] font-bold transition-colors duration-300',
              match.status === 'finished' ? 'text-muted' : 'text-slate-200 group-hover:text-white',
            )}
          >
            {match.status === 'finished' ? t('status.ft') : match.time}
          </span>
        )}
        {showLeague && <span className="text-[8px] font-semibold text-muted">{league.code}</span>}
      </div>

      <Link
        to={`/matches/${match.id}`}
        className="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4"
        aria-label={`${home.name} ${t('common.vs')} ${away.name}`}
      >
        <div className="flex min-w-0 items-center justify-end gap-2.5">
          <span className="hidden truncate text-[13px] font-semibold text-slate-300 transition-colors duration-300 group-hover:text-white sm:block">
            {home.name}
          </span>
          <span className="truncate text-xs font-semibold text-slate-300 transition-colors duration-300 group-hover:text-white sm:hidden">{home.code}</span>
          <TeamCrest team={home} size="sm" className="transition-transform duration-300 group-hover:scale-[1.04]" />
        </div>

        <motion.div
          key={`${match.id}-${match.homeScore}-${match.awayScore}`}
          initial={reduce ? false : { scale: 0.96, opacity: 0.75 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25, ease: easeOut }}
          className={cn(
            'tabular flex h-7 min-w-[52px] items-center justify-center gap-1.5 rounded-lg border px-2 font-display text-[13px] font-extrabold transition-all duration-300',
            live
              ? 'border-accent/20 bg-accent/10 text-white shadow-[0_0_0_1px_rgba(61,220,132,0.04)]'
              : match.status === 'finished'
                ? 'border-white/[0.06] bg-white/[0.03] text-slate-200 group-hover:border-white/10'
                : 'border-transparent text-muted group-hover:text-slate-200',
          )}
        >
          <span className={cn(homeLeads && 'text-accent')}>{match.homeScore}</span>
          <span className="text-muted/60">:</span>
          <span className={cn(awayLeads && 'text-accent')}>{match.awayScore}</span>
        </motion.div>

        <div className="flex min-w-0 items-center gap-2.5">
          <TeamCrest team={away} size="sm" className="transition-transform duration-300 group-hover:scale-[1.04]" />
          <span className="hidden truncate text-[13px] font-semibold text-slate-300 transition-colors duration-300 group-hover:text-white sm:block">
            {away.name}
          </span>
          <span className="truncate text-xs font-semibold text-slate-300 transition-colors duration-300 group-hover:text-white sm:hidden">{away.code}</span>
        </div>
      </Link>

      <span className="hidden w-32 shrink-0 items-center gap-1 truncate text-[10px] text-muted xl:flex">
        <MapPin className="h-3 w-3 shrink-0" />
        {match.venue}
      </span>

      <button
        type="button"
        onClick={() => toggleMatch(match.id)}
        aria-label={favorite ? t('favorites.remove') : t('favorites.add')}
        className={cn(
          'grid h-7 w-7 shrink-0 place-items-center rounded-lg transition-all duration-200 active:scale-90',
          favorite
            ? 'text-amber hover:bg-amber/10'
            : 'text-muted/50 opacity-0 hover:bg-white/5 hover:text-amber group-hover:opacity-100 focus-visible:opacity-100',
        )}
      >
        <motion.span animate={favorite && !reduce ? { scale: [1, 1.35, 1] } : { scale: 1 }} transition={{ duration: 0.28 }}>
          <Star className={cn('h-3.5 w-3.5 transition-transform duration-200', favorite && 'fill-current')} />
        </motion.span>
      </button>
    </div>
  )
}
