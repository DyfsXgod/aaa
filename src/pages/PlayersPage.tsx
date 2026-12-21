import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Crown,
  Goal,
  Medal,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Target,
} from 'lucide-react'
import { sortTopAssists, sortTopRated, sortTopScorers } from '../data/playerCollections'
import { useFootballData } from '../context/FootballDataContext'
import { useAllPlayers } from '../lib/usePlayerData'
import { useMediaQuery } from '../lib/useMediaQuery'
import type { Player, PlayerStats } from '../types'
import { cn, formatNumber, hasPlayerStat, localizeCountry, playerStatValue, positionShort } from '../lib/utils'
import { PageHeader } from '../components/ui/PageHeader'
import { FilterChips } from '../components/ui/FilterChips'
import { FadeIn } from '../components/ui/FadeIn'
import { Reveal, StaggerGroup, StaggerItem } from '../components/ui/Reveal'
import { PlayerAvatar } from '../components/ui/PlayerAvatar'
import { TeamCrest } from '../components/ui/TeamCrest'
import { EmptyState } from '../components/ui/EmptyState'
import { AnimatedNumber } from '../components/ui/AnimatedNumber'
import { RouteFallback } from '../components/ui/RouteFallback'
import { DataError } from '../components/ui/DataState'

type SortKey = 'goals' | 'assists' | 'rating' | 'apps'

const positionOptions = [
  { value: 'all', label: 'players.allPositions' },
  { value: 'GK', label: 'position.GK' },
  { value: 'DF', label: 'position.DF' },
  { value: 'MF', label: 'position.MF' },
  { value: 'FW', label: 'position.FW' },
]

function metric(player: Player, key: SortKey): number | null {
  return playerStatValue(player, key)
}

function buildSpotlightCards(players: Player[]) {
  const topScorers = sortTopScorers(players)
  const topAssists = sortTopAssists(players)
  const topRated = sortTopRated(players)
  return [
    {
      label: 'players.topScorer',
      player: topScorers[0],
      value: playerStatValue(topScorers[0], 'goals') ?? 0,
      unit: 'players.goals',
      icon: Goal,
      tone: 'text-accent',
      to: (player: Player) => `/players/${player.id}`,
    },
    {
      label: 'players.playmaker',
      player: topAssists[0],
      value: playerStatValue(topAssists[0], 'assists') ?? 0,
      unit: 'players.assists',
      icon: Sparkles,
      tone: 'text-sky-400',
      to: (player: Player) => `/players/${player.id}`,
    },
    ...(topRated[0]
      ? [{
          label: 'players.highestRated',
          player: topRated[0],
          value: topRated[0].stats.rating,
          unit: 'players.rating',
          icon: Star,
          tone: 'text-amber',
          to: (player: Player) => `/players/${player.id}`,
        }]
      : []),
  ].filter((card) => Boolean(card.player))
}

export function PlayersPage() {
  const { players, loading, error, retry } = useAllPlayers()
  if (loading) return <RouteFallback />
  if (error) return <DataError onRetry={retry} />
  return <PlayersContent players={players} />
}

function PlayersContent({ players }: { players: Player[] }) {
  const { t } = useTranslation()
  const { getTeam, leagues } = useFootballData()
  const compact = useMediaQuery('(max-width: 1023px)')
  const pageSize = compact ? 25 : 120
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState('all')
  const [leagueFilter, setLeagueFilter] = useState('all')
  const [sortKey, setSortKey] = useState<SortKey>('goals')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')
  const [visibleLimit, setVisibleLimit] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches ? 25 : 120,
  )
  const spotlightCards = useMemo(() => buildSpotlightCards(players), [players])

  useEffect(() => {
    setVisibleLimit(pageSize)
  }, [compact, pageSize, query, position, leagueFilter])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return players.filter((player) => {
      const team = getTeam(player.teamId)
      const leagueOk = leagueFilter === 'all' || team.leagueId === leagueFilter
      const positionOk = position === 'all' || player.position === position
      const queryOk =
        !q ||
        `${player.name} ${player.shortName} ${team.name} ${player.nationality} ${player.position}`
          .toLowerCase()
          .includes(q)
      return leagueOk && positionOk && queryOk
    })
  }, [query, position, leagueFilter, getTeam, players])

  const sorted = useMemo(() => {
    const list = [...filtered]
    list.sort((a, b) => {
      const av = metric(a, sortKey)
      const bv = metric(b, sortKey)
      if (av === null && bv === null) return 0
      if (av === null) return 1
      if (bv === null) return -1
      return sortDir === 'asc' ? av - bv : bv - av
    })
    return list
  }, [filtered, sortKey, sortDir])

  const visiblePlayers = sorted.slice(0, visibleLimit)
  const coveredRatings = players.filter((player) => hasPlayerStat(player, 'rating'))
  const averageRating =
    coveredRatings.length > 0
      ? coveredRatings.reduce((sum, player) => sum + player.stats.rating, 0) / coveredRatings.length
      : null
  const totalGoals = players.reduce((sum, player) => sum + (playerStatValue(player, 'goals') ?? 0), 0)
  const totalAssists = players.reduce((sum, player) => sum + (playerStatValue(player, 'assists') ?? 0), 0)

  const toggleSort = (key: SortKey) => {
    setVisibleLimit(pageSize)
    if (key === sortKey) setSortDir((current) => (current === 'desc' ? 'asc' : 'desc'))
    else {
      setSortKey(key)
      setSortDir('desc')
    }
  }

  const leagueOptions = [
    { value: 'all', label: t('common.allLeagues') },
    ...leagues.map((league) => ({ value: league.id, label: league.code })),
  ]

  const sortButton = (key: SortKey, label: string) => (
    <button
      type="button"
      onClick={() => toggleSort(key)}
      className={cn(
        'inline-flex items-center gap-0.5 transition hover:text-slate-200',
        sortKey === key && 'text-accent',
      )}
    >
      {label}
      {sortKey === key &&
        (sortDir === 'desc' ? <ArrowDown className="h-2.5 w-2.5" /> : <ArrowUp className="h-2.5 w-2.5" />)}
    </button>
  )

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('players.kicker')}
        title={t('players.title')}
        description={t('players.description')}
        actions={
          <Link
            to="/analytics"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
          >
            <BarChart3 className="h-3.5 w-3.5 text-accent" />
            {t('common.analyticsHub')}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      <FadeIn>
        <div className="grid gap-3 md:grid-cols-3">
          {spotlightCards.map((card) => {
            const Icon = card.icon
            return (
              <Link
                key={card.label}
                to={card.to(card.player)}
                className="card card-hover card-spotlight group relative overflow-hidden p-4"
              >

                <div className="relative flex items-center justify-between">
                  <span className={cn('flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em]', card.tone)}>
                    <Icon className="h-3 w-3" />
                    {t(card.label)}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
                </div>
                <div className="relative mt-4 flex items-center gap-3">
                  <PlayerAvatar player={card.player} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm font-bold text-white">{card.player.name}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
                      <TeamCrest
                        team={getTeam(card.player.teamId)}
                        size="xs"
                        className="!h-3.5 !w-3.5 !rounded-[4px] !text-[5px]"
                      />
                      {getTeam(card.player.teamId).shortName} · {positionShort(card.player.position)}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="tabular font-display text-2xl font-extrabold text-white">{formatNumber(card.value, card.label === 'players.highestRated' ? 1 : 0)}</div>
                    <div className="text-[8px] font-semibold uppercase tracking-[0.14em] text-muted">{t(card.unit)}</div>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      </FadeIn>

      <FadeIn delay={0.04}>
        <div className="card space-y-3 p-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="group flex h-10 w-full items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 transition-[border-color,box-shadow,background-color] duration-200 focus-within:border-accent/40 focus-within:bg-ink/70 focus-within:shadow-[0_0_0_3px_rgba(0,255,102,0.07),0_0_26px_-18px_rgba(0,255,102,0.55)] lg:max-w-sm">
              <Search className="h-4 w-4 shrink-0 text-muted transition-colors duration-200 group-focus-within:text-accent" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('players.searchPlaceholder')}
                className="w-full bg-transparent text-[12px] text-white outline-none placeholder:text-muted"
                aria-label={t('players.searchAria')}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-[9px] font-bold uppercase tracking-[0.1em] text-muted transition hover:text-white"
                >
                  {t('common.clear')}
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
                <SlidersHorizontal className="h-3 w-3" />
                {t('players.position')}
              </span>
              <FilterChips options={positionOptions.map((option) => ({ value: option.value, label: option.value === 'all' ? t('players.allPositions') : t(`position.${option.value}`) }))} value={position} onChange={setPosition} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.05] pt-3">
            <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">{t('players.league')}</span>
            <FilterChips options={leagueOptions} value={leagueFilter} onChange={setLeagueFilter} />
          </div>
        </div>
      </FadeIn>

      <FadeIn delay={0.06}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] pb-3">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            <Medal className="h-3.5 w-3.5 shrink-0 text-accent" />
            {t('players.shown', { count: sorted.length })}
          </p>
          <p className="flex items-center gap-1.5 text-[10px] text-muted">
            <Crown className="h-3 w-3 shrink-0 text-amber" />
            {t('players.sortedBy', { key: t(`players.${sortKey}`) })}
          </p>
        </div>
      </FadeIn>

      {sorted.length === 0 ? (
        <FadeIn>
          <EmptyState
            icon={Search}
            title={t('players.empty')}
            description={t('players.emptyText')}
          >
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setPosition('all')
                setLeagueFilter('all')
              }}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-accent/30 hover:text-accent"
            >
              {t('common.reset')}
            </button>
          </EmptyState>
        </FadeIn>
      ) : (
        <FadeIn delay={0.08}>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left">
                <thead>
                  <tr className="border-b border-white/[0.05] text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                    <th className="w-12 px-4 py-3 font-semibold">{t('players.rank')}</th>
                    <th className="px-3 py-3 font-semibold">{t('players.player')}</th>
                    <th className="px-3 py-3 font-semibold">{t('players.club')}</th>
                    <th className="w-12 px-3 py-3 text-center font-semibold">{t('players.pos')}</th>
                    <th className="w-12 px-3 py-3 text-center font-semibold">{sortButton('apps', t('players.apps'))}</th>
                    <th className="w-12 px-3 py-3 text-center font-semibold">{sortButton('goals', t('players.goals'))}</th>
                    <th className="w-14 px-3 py-3 text-center font-semibold">{sortButton('assists', t('players.assists'))}</th>
                    <th className="w-14 px-3 py-3 text-center font-semibold">{t('players.xg')}</th>
                    <th className="w-16 px-3 py-3 text-center font-semibold">{sortButton('rating', t('players.rating'))}</th>
                    <th className="w-10 px-3 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {visiblePlayers.map((player, index) => {
                    const team = getTeam(player.teamId)
                    const appsValue = playerStatValue(player, 'apps')
                    const goalsValue = playerStatValue(player, 'goals')
                    const assistsValue = playerStatValue(player, 'assists')
                    const xgValue = playerStatValue(player, 'xG')
                    const ratingValue = playerStatValue(player, 'rating')
                    return (
                      <tr key={player.id} className="group transition-colors hover:bg-white/[0.03]">
                        <td className="px-4 py-2.5">
                          <span
                            className={cn(
                              'tabular text-[11px] font-bold',
                              index < 3 ? 'text-accent' : 'text-muted',
                            )}
                          >
                            {index + 1}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <Link to={`/players/${player.id}`} className="flex items-center gap-2.5">
                            <PlayerAvatar player={player} size="sm" className="transition-transform duration-200 group-hover:scale-105" />
                            <span className="min-w-0">
                              <span className="block truncate text-[12px] font-semibold text-slate-200 group-hover:text-white">
                                {player.name}
                              </span>
                              <span className="block text-[9px] text-muted">
                                {localizeCountry(player.countryCode, player.nationality)}{player.number > 0 ? ` · #${player.number}` : ''}
                              </span>
                            </span>
                          </Link>
                        </td>
                        <td className="px-3 py-2.5">
                          <Link to={`/teams/${team.id}`} className="flex items-center gap-1.5">
                            <TeamCrest team={team} size="xs" />
                            <span className="truncate text-[11px] font-medium text-slate-400 transition hover:text-white">
                              {team.shortName}
                            </span>
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[9px] font-bold text-muted">
                            {t(`position.${player.position}`)}
                          </span>
                        </td>
                        <td className="tabular px-3 py-2.5 text-center text-[11px] text-slate-400">
                          {appsValue ?? '—'}
                        </td>
                        <td className="tabular px-3 py-2.5 text-center text-[12px] font-bold text-slate-200">
                          {goalsValue ?? '—'}
                        </td>
                        <td className="tabular px-3 py-2.5 text-center text-[12px] font-bold text-slate-200">
                          {assistsValue ?? '—'}
                        </td>
                        <td className="tabular px-3 py-2.5 text-center text-[11px] text-slate-400">
                          {xgValue === null ? '—' : formatNumber(xgValue, 1)}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={cn(
                              'tabular inline-grid h-6 min-w-8 place-items-center rounded-md px-1 text-[11px] font-extrabold',
                              ratingValue === null
                                ? 'bg-white/[0.04] text-muted'
                                : ratingValue >= 8
                                  ? 'bg-accent/10 text-accent'
                                  : ratingValue >= 7
                                    ? 'bg-amber/10 text-amber'
                                    : 'bg-white/[0.05] text-slate-300',
                            )}
                          >
                            {ratingValue === null ? '—' : formatNumber(ratingValue, 1)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <Link
                            to={`/players/${player.id}`}
                            className="group/arrow grid h-6 w-6 place-items-center rounded-md text-muted transition hover:bg-white/5 hover:text-accent"
                            aria-label={`${t('playerDetail.playerProfile')}: ${player.name}`}
                          >
                            <ArrowUpRight className="h-3 w-3 transition-transform duration-200 group-hover/arrow:-translate-y-0.5 group-hover/arrow:translate-x-0.5" />
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] px-4 py-3 text-[10px] text-muted">
              <span>{t('players.showing', { count: visiblePlayers.length, total: players.length })}</span>
              <span className="flex items-center gap-1.5">
                <Target className="h-3 w-3 text-accent" />
                {t('players.demoDataset')}
              </span>
            </div>
            {visiblePlayers.length < sorted.length && (
              <div className="flex justify-center border-t border-white/[0.05] px-4 py-3">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((limit) => limit + (compact ? 25 : 180))}
                  className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 py-2 text-[11px] font-semibold text-slate-200 transition hover:border-accent/30 hover:text-accent"
                >
                  {t('players.loadMore')}
                </button>
              </div>
            )}
          </div>
        </FadeIn>
      )}

      <FadeIn delay={0.1}>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: t('players.averageRating'), value: averageRating, decimals: 2, hint: t('players.acrossPlayers'), icon: Star, tone: 'text-amber bg-amber/10 border-amber/15' },
            { label: t('players.totalGoals'), value: totalGoals, hint: t('players.thisSeason'), icon: Goal, tone: 'text-accent bg-accent/10 border-accent/15' },
            { label: t('players.totalAssists'), value: totalAssists, hint: t('players.thisSeason'), icon: Sparkles, tone: 'text-sky-400 bg-sky-400/10 border-sky-400/15' },
          ].map((stat) => {
            const Icon = stat.icon
            return (
              <div key={stat.label} className="card card-spotlight flex items-center justify-between gap-3 p-4">
                <div>
                  <div className="label">{stat.label}</div>
                  <div className="tabular mt-1 font-display text-2xl font-extrabold text-white">
                    {stat.value === null ? (
                      '—'
                    ) : (
                      <AnimatedNumber value={stat.value} decimals={stat.decimals ?? 0} duration={0.95} />
                    )}
                  </div>
                  <div className="mt-0.5 text-[10px] text-muted">{stat.hint}</div>
                </div>
                <span className={cn('grid h-11 w-11 place-items-center rounded-xl border', stat.tone)}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
            )
          })}
        </div>
      </FadeIn>
    </div>
  )
}
