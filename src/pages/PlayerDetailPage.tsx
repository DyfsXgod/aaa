import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Footprints,
  Goal,
  Medal,
  Ruler,
  Shield,
  Sparkles,
  Square,
  Star,
  Target,
  Timer,
  TrendingUp,
  UserRound,
} from 'lucide-react'
import {
  playersForTeam,
  sortTopAssists,
  sortTopRated,
  sortTopScorers,
} from '../data/playerCollections'
import { useFootballData } from '../context/FootballDataContext'
import { useFavorites } from '../context/FavoritesContext'
import { usePlayerProfile } from '../lib/usePlayerProfile'
import type { Player, PlayerSeasonStatMetrics, PlayerSeasonStatsDto } from '../types'
import { cn, formatNumber, localizeCountry, playerStatValue, positionLabel } from '../lib/utils'
import { hasMetricValue, metricValue } from '../lib/provenance'
import {
  goalContributionsMetric,
  goalsPer90Metric,
  xgDifferenceMetric,
} from '../lib/playerStats'
import { FadeIn } from '../components/ui/FadeIn'
import { AnimatedNumber } from '../components/ui/AnimatedNumber'
import { StaggerGroup, StaggerItem } from '../components/ui/Reveal'
import { FavoriteStar } from '../components/motion/FavoriteStar'
import { easeOut } from '../lib/motion'
import { PlayerAvatar } from '../components/ui/PlayerAvatar'
import { TeamCrest } from '../components/ui/TeamCrest'
import { RatingRing } from '../components/ui/RatingRing'
import { SectionHeader } from '../components/ui/SectionHeader'
import { ScorerRow } from '../components/players/ScorerRow'
import { PlayerStatisticsPanel } from '../components/players/PlayerStatisticsPanel'
import { LazyChart } from '../components/charts/LazyChart'
import { PlayerSeasonOutputChart } from '../components/charts/lazy'
import { RouteFallback } from '../components/ui/RouteFallback'
import { DataError } from '../components/ui/DataState'

const DEFAULT_SEASON = '2026/27'

export function PlayerDetailPage() {
  const { playerId = 'erling-haaland' } = useParams()
  const { player, leaguePlayers, metrics, stats, loading, error, retry } = usePlayerProfile(
    playerId,
    DEFAULT_SEASON,
  )
  if (loading) return <RouteFallback />
  if (error || !player) return <DataError onRetry={retry} />
  return (
    <PlayerDetailContent
      player={player}
      leaguePlayers={leaguePlayers}
      metrics={metrics}
      stats={stats}
    />
  )
}

function PlayerDetailContent({
  player,
  leaguePlayers,
  metrics,
  stats,
}: {
  player: Player
  leaguePlayers: Player[]
  metrics: PlayerSeasonStatMetrics
  stats: PlayerSeasonStatsDto | null
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { getTeam, getLeague } = useFootballData()
  const { isPlayerFavorite, togglePlayer } = useFavorites()
  const reduce = useReducedMotion()
  const { topScorers, topAssists, topRated, teammates, similar } = useMemo(() => {
    const topScorers = sortTopScorers(leaguePlayers)
    const topAssists = sortTopAssists(leaguePlayers)
    const topRated = sortTopRated(leaguePlayers)
    return {
      topScorers,
      topAssists,
      topRated,
      teammates: playersForTeam(leaguePlayers, player.teamId).filter((item) => item.id !== player.id),
      similar: [...leaguePlayers]
        .filter((item) => item.id !== player.id && item.position === player.position)
        .sort(
          (a, b) =>
            (playerStatValue(b, 'goals') ?? 0) - (playerStatValue(a, 'goals') ?? 0) ||
            (playerStatValue(b, 'assists') ?? 0) - (playerStatValue(a, 'assists') ?? 0),
        )
        .slice(0, 4),
    }
  }, [leaguePlayers, player.id, player.position, player.teamId])
  const favorite = isPlayerFavorite(player.id)
  const team = getTeam(player.teamId)
  const rating = metricValue(metrics.rating)
  const minutes = metricValue(metrics.minutes)
  const apps = metricValue(metrics.appearances)
  const goals = metricValue(metrics.goals)
  const assists = metricValue(metrics.assists)
  const xg = metricValue(metrics.xG)
  const yellow = metricValue(metrics.yellowCards)
  const red = metricValue(metrics.redCards)
  const cardsValue =
    yellow !== null || red !== null
      ? t('playerDetail.cardsValue', { y: yellow ?? '—', r: red ?? '—' })
      : '—'
  const outputData = [
    ...(goals !== null ? [{ name: t('playerDetail.goals'), value: goals, color: '#3ddc84' }] : []),
    ...(assists !== null ? [{ name: t('playerDetail.assists'), value: assists, color: '#60a5fa' }] : []),
    ...(xg !== null ? [{ name: t('players.xg'), value: Number(xg.toFixed(1)), color: '#fbbf24' }] : []),
  ]
  const goalsRank = topScorers.findIndex((item) => item.id === player.id) + 1
  const assistsRank = topAssists.findIndex((item) => item.id === player.id) + 1
  const ratingRank = topRated.findIndex((item) => item.id === player.id) + 1
  const per90MetricResult = goalsPer90Metric(metrics)
  const per90 = hasMetricValue(per90MetricResult)
    ? formatNumber(per90MetricResult.value, 2)
    : '—'
  const involvementMetric = goalContributionsMetric(metrics)
  const involvement = hasMetricValue(involvementMetric)
    ? formatNumber(involvementMetric.value, 0)
    : '—'
  const xgDiffMetric = xgDifferenceMetric(metrics)
  const xgDiff = hasMetricValue(xgDiffMetric) ? formatNumber(xgDiffMetric.value, 1) : '—'
  const footLabel = player.foot ? t(`playerDetail.${player.foot.toLowerCase()}`) : null

  return (
    <div className="space-y-8">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted transition hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {t('common.back')}
      </button>

      <motion.section
        initial={reduce ? false : { opacity: 0, y: 14, scale: 0.995 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: easeOut }}
        className="card card-spotlight relative overflow-hidden p-5 sm:p-7"
      >
        <span
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{ background: `${team.colors.primary}55` }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full blur-3xl"
          style={{ background: `${team.colors.primary}18` }}
        />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <PlayerAvatar player={player} size="xl" className="ring-2 ring-white/15" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/teams/${team.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted transition hover:text-white"
                >
                  <TeamCrest team={team} size="xs" className="!h-3.5 !w-3.5 !rounded-[4px] !text-[5px]" />
                  {team.name}
                </Link>
                <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                  {player.number > 0 ? `#${player.number} · ` : ''}{t(`position.${player.position}`)}
                </span>
              </div>
              <h1 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-4xl">
                {player.name}
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                <span>{localizeCountry(player.countryCode, player.nationality)}</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{positionLabel(player.position)}</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{t('playerDetail.age')}: {player.age > 0 ? player.age : '—'}</span>
                {player.height > 0 && (
                  <>
                    <span className="h-1 w-1 rounded-full bg-white/20" />
                    <span>{t('playerDetail.heightValue', { height: player.height })}</span>
                  </>
                )}
                {footLabel && (
                  <>
                    <span className="h-1 w-1 rounded-full bg-white/20" />
                    <span>{t('playerDetail.footLabel', { foot: footLabel })}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {rating !== null ? <RatingRing rating={rating} size={82} /> : (
              <span className="grid h-[82px] w-[82px] place-items-center rounded-full border border-white/[0.08] bg-white/[0.03] font-display text-lg font-extrabold text-muted">
                —
              </span>
            )}
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-muted">{t('playerDetail.seasonRating')}</p>
              <p className="mt-1 font-display text-lg font-extrabold text-white">
                {rating === null
                  ? t('teamDetail.teamAnalytics.notEnoughData')
                  : t(rating >= 8 ? 'playerDetail.elite' : rating >= 7.5 ? 'playerDetail.excellent' : 'playerDetail.solid')}
              </p>
              <p className="text-[10px] text-muted">
                {minutes !== null && apps !== null
                  ? t('playerDetail.appsMins', { apps, mins: formatNumber(minutes) })
                  : apps !== null
                    ? `${apps} ${t('players.apps')}`
                    : minutes !== null
                      ? `${formatNumber(minutes)} ${t('playerDetail.minutes')}`
                      : '—'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => togglePlayer(player.id)}
              aria-label={favorite ? t('favorites.remove') : t('favorites.add')}
              aria-pressed={favorite}
              className={cn(
                'grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition',
                favorite
                  ? 'border-amber/30 bg-amber/10 text-amber'
                  : 'border-white/[0.08] bg-white/[0.03] text-muted hover:border-amber/25 hover:text-amber',
              )}
            >
              <FavoriteStar active={favorite} className="h-4 w-4" />
            </button>
          </div>
        </div>
      </motion.section>

      <StaggerGroup className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6" stagger={0.045}>
        {[
          { label: t('playerDetail.appearances'), value: apps, decimals: 0, icon: CalendarDays },
          { label: t('playerDetail.minutes'), value: minutes, decimals: 0, icon: Timer },
          { label: t('playerDetail.goals'), value: goals, decimals: 0, icon: Goal },
          { label: t('playerDetail.assists'), value: assists, decimals: 0, icon: Sparkles },
          { label: t('playerDetail.expectedGoals'), value: xg, decimals: 1, icon: Target },
          { label: t('playerDetail.cards'), value: cardsValue, decimals: 0, icon: Square },
        ].map((stat) => {
          const Icon = stat.icon
          return (
            <StaggerItem key={stat.label} className="h-full">
              <div className="card card-hover card-spotlight group h-full p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">{stat.label}</span>
                  <Icon className="h-3 w-3 text-muted transition-colors duration-300 group-hover:text-accent" />
                </div>
                <div className="tabular mt-1.5 font-display text-xl font-extrabold text-white">
                  {stat.value === null ? (
                    '—'
                  ) : typeof stat.value === 'number' ? (
                    <AnimatedNumber value={stat.value} decimals={stat.decimals} duration={0.95} />
                  ) : (
                    stat.value
                  )}
                </div>
              </div>
            </StaggerItem>
          )
        })}
      </StaggerGroup>

      <PlayerStatisticsPanel metrics={metrics} season={stats?.season ?? DEFAULT_SEASON} stats={stats} />

      <FadeIn delay={0.05}>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="card card-spotlight p-4">
                <SectionHeader icon={Target} title={t('playerDetail.attributeProfile')} subtitle={t('playerDetail.attributeSub')} className="mb-2" />
                <p className="rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-8 text-center text-[11px] leading-relaxed text-muted">
                  {t('playerDetail.attributeUnavailable')}
                </p>
              </div>

              <div className="card card-spotlight p-4">
                <SectionHeader icon={TrendingUp} title={t('playerDetail.seasonOutput')} subtitle={t('playerDetail.seasonOutputSub')} className="mb-2" />
                {outputData.length > 0 ? (
                  <motion.div
                    key={`output-${player.id}`}
                    initial={reduce ? false : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, ease: easeOut }}
                    className="h-[200px] w-full"
                  >
                    <LazyChart className="h-full w-full">
                      <PlayerSeasonOutputChart data={outputData} />
                    </LazyChart>
                  </motion.div>
                ) : (
                  <p className="rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-12 text-center text-[11px] text-muted">
                    {t('playerDetail.statsUnavailable')}
                  </p>
                )}
                <div className="mt-2 grid grid-cols-3 gap-2 border-t border-white/[0.05] pt-3">
                  {[
                    { label: t('playerDetail.goalsPer90'), value: per90 },
                    { label: t('playerDetail.involvement'), value: involvement },
                    { label: t('playerDetail.xgDiff'), value: xgDiff },
                  ].map((item) => (
                    <div key={item.label} className="text-center">
                      <div className="tabular text-sm font-extrabold text-white">{item.value}</div>
                      <div className="mt-0.5 text-[8px] font-semibold uppercase tracking-[0.12em] text-muted">{item.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Medal} title={t('playerDetail.performanceDetail')} subtitle={t('playerDetail.performanceSub')} className="mb-4" />
              <div className="space-y-4">
                {[
                  { label: t('playerDetail.goals'), value: goals, max: 18, color: 'bg-accent', digits: 0 },
                  { label: t('playerDetail.assists'), value: assists, max: 12, color: 'bg-sky-400', digits: 0 },
                  { label: t('playerDetail.expectedGoals'), value: xg, max: 16, color: 'bg-amber', digits: 1 },
                  { label: t('playerDetail.minutesPlayed'), value: minutes, max: 1400, color: 'bg-violet-400', digits: 0 },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-300">{item.label}</span>
                      <span className="tabular font-bold text-white">
                        {item.value === null ? '—' : formatNumber(item.value, item.digits)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      {item.value !== null && (
                        <motion.span
                          className={cn('block h-full rounded-full', item.color)}
                          initial={reduce ? false : { width: 0 }}
                          animate={{ width: `${Math.min(100, Math.max(4, (item.value / item.max) * 100))}%` }}
                          transition={{ duration: 0.8, ease: easeOut, delay: 0.05 }}
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {teammates.length > 0 && (
              <div className="card overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] px-4 py-3.5">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                    <UserRound className="h-4 w-4 shrink-0 text-accent" />
                    {t('playerDetail.teammates')}
                  </h3>
                  <Link
                    to={`/teams/${team.id}`}
                    className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
                  >
                    {t('playerDetail.clubProfile')}
                    <ChevronRight className="h-3 w-3" />
                  </Link>
                </div>
                <StaggerGroup className="grid gap-2 p-3 sm:grid-cols-2" stagger={0.04}>
                  {teammates.map((mate) => (
                    <StaggerItem key={mate.id} className="h-full">
                      <Link
                        to={`/players/${mate.id}`}
                        className="group flex h-full items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3 transition-[transform,border-color,background-color] duration-300 hover:-translate-y-0.5 hover:border-accent/20 hover:bg-white/[0.035]"
                      >
                        <PlayerAvatar player={mate} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] font-semibold text-slate-200 group-hover:text-white">
                            {mate.name}
                          </span>
                          <span className="block text-[9px] text-muted">
                            {t(`position.${mate.position}`)} · {playerStatValue(mate, 'goals') ?? '—'} {t('players.goals')} · {playerStatValue(mate, 'assists') ?? '—'} {t('players.assists')}
                          </span>
                        </span>
                        <ArrowUpRight className="h-3 w-3 text-muted transition group-hover:text-accent" />
                      </Link>
                    </StaggerItem>
                  ))}
                </StaggerGroup>
              </div>
            )}
          </div>

          <aside className="space-y-4">
            <div className="card p-4">
              <SectionHeader icon={UserRound} title={t('playerDetail.playerProfile')} className="mb-2" />
              <dl className="space-y-2 text-[11px]">
                {[
                  { label: t('playerDetail.club'), value: team.name },
                  { label: t('playerDetail.position'), value: positionLabel(player.position) },
                  { label: t('playerDetail.nationality'), value: localizeCountry(player.countryCode, player.nationality) },
                  { label: t('playerDetail.age'), value: player.age > 0 ? `${player.age}` : '—' },
                  { label: t('playerDetail.height'), value: player.height > 0 ? t('playerDetail.heightValue', { height: player.height }) : '—' },
                  { label: t('playerDetail.preferredFoot'), value: footLabel ?? '—' },
                  { label: t('playerDetail.shirtNumber'), value: player.number > 0 ? `#${player.number}` : '—' },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3">
                    <dt className="shrink-0 text-muted">{item.label}</dt>
                    <dd className="truncate text-right font-semibold text-slate-200">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Star} title={t('playerDetail.leagueRankings')} subtitle={getLeague(team.leagueId).name} className="mb-2" />
              <div className="space-y-2">
                {[
                  { label: t('playerDetail.goals'), rank: goals !== null ? goalsRank : 0, icon: Goal },
                  { label: t('playerDetail.assists'), rank: assists !== null ? assistsRank : 0, icon: Sparkles },
                  { label: t('playerDetail.rating'), rank: rating !== null ? ratingRank : 0, icon: Star },
                ].map((item) => {
                  const Icon = item.icon
                  return (
                    <div key={item.label} className="flex items-center gap-2.5 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2">
                      <Icon className="h-3.5 w-3.5 text-accent" />
                      <span className="flex-1 text-[11px] font-medium text-slate-300">{item.label}</span>
                      <span className="tabular text-[11px] font-extrabold text-white">{item.rank > 0 ? `#${item.rank}` : '—'}</span>
                      {item.rank > 0 && (
                        <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-accent">
                          {t('playerDetail.topPercent', { count: Math.max(3, Math.round((item.rank / Math.max(1, leaguePlayers.length)) * 100)) })}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Shield} title={t('playerDetail.impactSnapshot')} className="mb-2" />
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: t('playerDetail.involvement'), value: involvement, icon: Target },
                  { label: t('playerDetail.per90'), value: per90, icon: TrendingUp },
                  { label: t('playerDetail.starts'), value: apps ?? '—', icon: CalendarDays },
                  { label: t('playerDetail.rating'), value: rating === null ? '—' : formatNumber(rating, 1), icon: Star },
                ].map((item) => {
                  const Icon = item.icon
                  return (
                    <div key={item.label} className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-2.5">
                      <div className="flex items-center gap-1 text-[8px] font-bold uppercase tracking-[0.12em] text-muted">
                        <Icon className="h-2.5 w-2.5" />
                        {item.label}
                      </div>
                      <div className="tabular mt-1 font-display text-base font-extrabold text-white">{item.value}</div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="card card-spotlight p-4">
              <SectionHeader icon={Footprints} title={t('playerDetail.similarPlayers')} className="mb-2" />
              <StaggerGroup className="space-y-0.5" stagger={0.04}>
                {similar.map((item) => (
                  <StaggerItem key={item.id}>
                    <ScorerRow player={item} metric="goals" />
                  </StaggerItem>
                ))}
              </StaggerGroup>
            </div>

            <div className="card flex items-center justify-between gap-3 p-4">
              <div>
                <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
                  <Ruler className="h-3 w-3" />
                  {t('playerDetail.physicalProfile')}
                </p>
                <p className="mt-1 text-[11px] text-slate-300">
                  {[
                    player.height > 0 ? t('playerDetail.heightValue', { height: player.height }) : null,
                    footLabel ? t('playerDetail.footLabel', { foot: footLabel }) : null,
                    player.age > 0 ? `${t('playerDetail.age')}: ${player.age}` : null,
                  ].filter(Boolean).join(' · ')}
                </p>
              </div>
              <Link
                to={`/teams/${team.id}`}
                className="grid h-9 w-9 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-muted transition hover:border-accent/25 hover:text-accent"
                aria-label={t('playerDetail.clubProfile') + ': ' + team.name}
              >
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </aside>
        </div>
      </FadeIn>
    </div>
  )
}
