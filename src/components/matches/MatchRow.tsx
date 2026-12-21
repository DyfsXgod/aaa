import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { MapPin } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import type { League, Match, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn, matchHasScore } from '../../lib/utils'
import { useFavorites } from '../../context/FavoritesContext'
import { TeamCrest } from '../ui/TeamCrest'
import { LivePill } from '../ui/LivePill'
import { easeOut } from '../../lib/motion'
import { FavoriteStar } from '../motion/FavoriteStar'
import { Tooltip } from '../motion/Tooltip'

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
        const t = window.setTimeout(() => setFlash(false), 850)
        return () => window.clearTimeout(t)
      }
    }
  }, [hasScore, scoreKey])

  return (
    <div className={cn('group relative flex items-center gap-1 rounded-xl border border-transparent px-1.5 py-2 transition-all duration-200 hover:border-white/[0.055] hover:bg-white/[0.035] sm:gap-3 sm:px-3', flash && !reduce && 'animate-[goal-flash_0.85s_ease-out]')}>
      <div className="flex w-10 shrink-0 flex-col items-center gap-1 sm:w-12">
        {live ? (
          <LivePill match={match} className="!gap-1 !px-1 !text-[9px] sm:!gap-1.5 sm:!px-2 sm:!text-[10px]" />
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
        {showLeague && <span className="text-[8px] font-bold uppercase tracking-[0.1em] text-muted/80">{league.code}</span>}
      </div>

      <Link
        to={`/matches/${match.id}`}
        className="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-1.5 sm:gap-4"
        aria-label={`${home.name} ${t('common.vs')} ${away.name}`}
      >
        <div className="flex min-w-0 items-center justify-end gap-1 sm:gap-2.5">
          <span className="hidden truncate text-[13px] font-semibold text-slate-200 transition-colors duration-200 group-hover:text-white sm:block">
            {home.name}
          </span>
          <span className="min-w-0 truncate text-[10px] font-semibold text-slate-200 transition-colors duration-200 group-hover:text-white sm:hidden sm:text-xs">{home.code}</span>
          <TeamCrest team={home} size="sm" className="!h-6 !w-6 !text-[7px] transition-transform duration-300 group-hover:scale-[1.04] sm:!h-8 sm:!w-8 sm:!text-[9px]" />
        </div>

        <motion.div
          key={`${match.id}-${scoreKey}`}
          initial={reduce ? false : { scale: 0.96, opacity: 0.75 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25, ease: easeOut }}
          className={cn(
            'tabular flex h-7 min-w-[42px] items-center justify-center gap-1 rounded-lg border px-1.5 font-display text-[13px] font-extrabold transition-all duration-300 sm:min-w-[52px] sm:gap-1.5 sm:px-2',
            live
              ? 'border-accent/25 bg-accent/[0.09] text-white shadow-[0_0_18px_-12px_rgba(0,255,102,0.9)]'
              : match.status === 'finished'
                ? 'border-white/[0.075] bg-black/25 text-slate-100 group-hover:border-white/[0.14]'
                : 'border-white/[0.055] bg-white/[0.025] text-muted group-hover:border-cyan/20 group-hover:text-slate-200',
          )}
        >
          {hasScore ? (
            <>
              <span className={cn(homeLeads && 'text-accent')}>{match.homeScore}</span>
              <span className="text-muted/60">:</span>
              <span className={cn(awayLeads && 'text-accent')}>{match.awayScore}</span>
            </>
          ) : (
            <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">
              {match.status === 'scheduled' ? t('common.vs') : '—'}
            </span>
          )}
        </motion.div>

        <div className="flex min-w-0 items-center gap-1 sm:gap-2.5">
          <TeamCrest team={away} size="sm" className="!h-6 !w-6 !text-[7px] transition-transform duration-300 group-hover:scale-[1.04] sm:!h-8 sm:!w-8 sm:!text-[9px]" />
          <span className="hidden truncate text-[13px] font-semibold text-slate-200 transition-colors duration-200 group-hover:text-white sm:block">
            {away.name}
          </span>
          <span className="min-w-0 truncate text-[10px] font-semibold text-slate-200 transition-colors duration-200 group-hover:text-white sm:hidden sm:text-xs">{away.code}</span>
        </div>
      </Link>

      <span className="hidden w-32 shrink-0 items-center gap-1.5 truncate text-[10px] text-muted xl:flex">
        <MapPin className="h-3 w-3 shrink-0 text-cyan/55" />
        {match.venue}
      </span>

      <Tooltip label={favorite ? t('favorites.remove') : t('favorites.add')}>
        <button
          type="button"
          onClick={() => toggleMatch(match.id)}
          aria-label={favorite ? t('favorites.remove') : t('favorites.add')}
          className={cn(
            'grid h-7 w-7 shrink-0 place-items-center rounded-lg transition-all duration-200 active:scale-90',
            favorite
              ? 'text-amber opacity-100 hover:bg-amber/10'
              : 'text-muted/60 opacity-100 hover:bg-white/5 hover:text-amber sm:text-muted/50 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100',
          )}
        >
          <FavoriteStar active={favorite} className="h-3.5 w-3.5" />
        </button>
      </Tooltip>
    </div>
  )
}
