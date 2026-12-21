import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  BarChart3,
  CalendarRange,
  ChevronRight,
  Crosshair,
  Goal,
  Home,
  Plane,
  ShieldCheck,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { FormResult, PlayerStats } from '../../types'
import type {
  PlayerAnalytics,
  ProvenancedMetric,
  SquadAnalytics,
  TeamAnalytics,
  VenueSplit,
} from '../../lib/teamAnalytics'
import { useFootballData } from '../../context/FootballDataContext'
import { formatDate, formatNumber, hasPlayerStat, localizeCountry, playerStatValue } from '../../lib/utils'
import { CountryFlag } from '../ui/CountryFlag'
import { AnimatedNumber } from '../ui/AnimatedNumber'
import { FadeIn } from '../ui/FadeIn'
import { FormPills } from '../ui/FormPills'
import { PlayerAvatar } from '../ui/PlayerAvatar'
import { StaggerGroup, StaggerItem } from '../ui/Reveal'
import { LazyChart } from '../charts/LazyChart'
import {
  TeamAttackChart,
  TeamContributorsChart,
  TeamDefenseChart,
  TeamFormChart,
} from '../charts/lazy'

const SURFACE = 'card-spotlight min-w-0 overflow-hidden rounded-2xl border border-white/[0.055] bg-gradient-to-b from-white/[0.04] via-white/[0.014] to-transparent p-4 shadow-[0_28px_80px_-52px_rgba(0,0,0,0.95)] sm:p-5'
const TILE = 'flex min-w-0 flex-col rounded-2xl border border-white/[0.05] bg-gradient-to-b from-white/[0.05] to-white/[0.01] p-3 transition-colors duration-300 hover:border-white/[0.1]'

function hasValue(metric: ProvenancedMetric): boolean {
  return metric.provenance !== 'UNAVAILABLE' && metric.value !== null && Number.isFinite(metric.value)
}

function metricNumber(metric: ProvenancedMetric, decimals = 0): string {
  if (!hasValue(metric)) return '—'
  return formatNumber(metric.value as number, decimals)
}

function playerNumber(value: number | null, decimals = 0): string {
  return value === null || !Number.isFinite(value) ? '—' : formatNumber(value, decimals)
}

function AnalyticsCardHeader({
  icon: Icon,
  title,
  subtitle,
  aside,
}: {
  icon: LucideIcon
  title: string
  subtitle?: string
  aside?: string
}) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-accent/15 bg-gradient-to-br from-accent/[0.14] to-accent/[0.03] text-accent">
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-bold tracking-tight text-white">{title}</h3>
          {subtitle && <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{subtitle}</p>}
        </div>
      </div>
      {aside && <span className="shrink-0 text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">{aside}</span>}
    </div>
  )
}

function MetricRow({
  label,
  metric,
  decimals = 1,
  suffix = '',
  unavailableHint,
  perMatch = false,
}: {
  label: string
  metric: ProvenancedMetric
  decimals?: number
  suffix?: string
  unavailableHint?: string
  perMatch?: boolean
}) {
  const { t } = useTranslation()
  const ok = hasValue(metric)
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 border-b border-white/[0.04] py-2.5 last:border-0">
      <div className="min-w-0">
        <div className="break-words text-[11px] font-medium leading-tight text-slate-300">{label}</div>
        <div className="mt-1 text-[9px] leading-snug text-muted">
          {ok ? (
            <>
              {metric.sampleSize > 0 ? `n=${metric.sampleSize}` : ''}
              {ok && perMatch ? `${metric.sampleSize > 0 ? ' · ' : ''}${t('teamDetail.teamAnalytics.metrics.perMatch')}` : ''}
            </>
          ) : (
            unavailableHint ?? t('teamDetail.teamAnalytics.notEnoughData')
          )}
        </div>
      </div>
      <div className="shrink-0 text-right">
        {ok ? (
          <span className="tabular font-display text-[15px] font-extrabold text-white">
            {formatNumber(metric.value as number, decimals)}
            <span className="text-[10px] font-semibold text-muted">{suffix}</span>
          </span>
        ) : (
          <span className="text-[13px] font-semibold text-muted/70">—</span>
        )}
      </div>
    </div>
  )
}

function SeasonTile({
  label,
  metric,
  prefix = '',
  suffix = '',
  decimals = 0,
}: {
  label: string
  metric: ProvenancedMetric
  prefix?: string
  suffix?: string
  decimals?: number
}) {
  const ok = hasValue(metric)
  return (
    <div className={TILE}>
      <div className="min-w-0 break-words text-[9px] font-bold uppercase leading-tight tracking-[0.12em] text-muted">
        {label}
      </div>
      <div className="tabular mt-1.5 font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
        {ok ? (
          <AnimatedNumber
            value={metric.value as number}
            decimals={decimals}
            prefix={prefix}
            suffix={suffix}
            duration={0.95}
          />
        ) : (
          '—'
        )}
      </div>
      <div className="mt-1.5 text-[9px] text-muted">
        {ok ? (metric.sampleSize > 0 ? `n=${metric.sampleSize}` : '\u00a0') : '—'}
      </div>
    </div>
  )
}

function VenueCard({
  split,
  label,
  icon: Icon,
}: {
  split: VenueSplit
  label: string
  icon: LucideIcon
}) {
  const { t } = useTranslation()
  const total = split.played ?? 0
  const segments = [
    { key: 'W', value: split.won ?? 0, color: 'bg-accent' },
    { key: 'D', value: split.drawn ?? 0, color: 'bg-amber' },
    { key: 'L', value: split.lost ?? 0, color: 'bg-rose-400/80' },
  ]
  return (
    <div className="min-w-0 rounded-2xl border border-white/[0.05] bg-gradient-to-b from-white/[0.045] to-white/[0.01] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[11px] font-bold text-slate-200">
          <span className="grid h-7 w-7 place-items-center rounded-lg border border-accent/15 bg-accent/[0.07] text-accent">
            <Icon className="h-3.5 w-3.5" />
          </span>
          {label}
        </span>
        {split.available && (
          <span className="tabular text-right font-display text-lg font-extrabold text-accent">
            {split.pointsPerMatch === null ? '—' : formatNumber(split.pointsPerMatch, 2)}
            <span className="ml-1 text-[8px] font-bold uppercase tracking-[0.1em] text-muted">
              {t('teamDetail.teamAnalytics.metrics.pointsPerMatch')}
            </span>
          </span>
        )}
      </div>

      {!split.available ? (
        <p className="mt-3 text-[10px] leading-relaxed text-muted">
          {t('teamDetail.teamAnalytics.noFinishedMatches')}
        </p>
      ) : (
        <>
          <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-white/[0.05]">
            {segments.map((segment) => (
              <span
                key={segment.key}
                className={segment.color}
                style={{ width: `${total > 0 ? (segment.value / total) * 100 : 0}%` }}
              />
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 divide-x divide-white/[0.05] text-center">
            {[
              { label: t('standing.w'), value: split.won, color: 'text-accent' },
              { label: t('standing.d'), value: split.drawn, color: 'text-amber' },
              { label: t('standing.l'), value: split.lost, color: 'text-rose-300' },
            ].map((item) => (
              <div key={item.label} className="px-1">
                <div className="text-[8px] font-bold uppercase tracking-[0.12em] text-muted">{item.label}</div>
                <div className={`tabular mt-0.5 font-display text-base font-extrabold ${item.color}`}>
                  {item.value ?? '—'}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[0.04] pt-2.5 text-[10px]">
            <span className="text-muted">
              {t('teamDetail.goalsFor')}{' '}
              <b className="tabular text-slate-200">{split.goalsFor ?? '—'}</b>
            </span>
            <span className="text-muted">
              {t('teamDetail.goalsAgainst')}{' '}
              <b className="tabular text-slate-200">{split.goalsAgainst ?? '—'}</b>
            </span>
            <span className="ml-auto text-[9px] text-muted">
              {t('teamDetail.teamAnalytics.basedOn', { count: split.sampleSize })}
            </span>
          </div>
        </>
      )}
    </div>
  )
}

function ShareBar({ label, metric }: { label: string; metric: ProvenancedMetric }) {
  const ok = hasValue(metric)
  const percent = ok ? Math.min(100, Math.max(0, (metric.value as number) * 100)) : 0
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-[9px]">
        <span className="min-w-0 truncate text-muted">{label}</span>
        <span className="tabular shrink-0 font-semibold text-slate-300">
          {ok ? `${formatNumber(percent, 0)}%` : '—'}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-accent/60 to-accent transition-[width] duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}

function SquadPlayerCard({ entry }: { entry: PlayerAnalytics }) {
  const { t } = useTranslation()
  const { player } = entry
  const stats = player.stats
  const rating = playerStatValue(player, 'rating')
  const minutes = playerStatValue(player, 'minutes')
  const xg = playerStatValue(player, 'xG')
  const yellow = playerStatValue(player, 'yellowCards')
  const red = playerStatValue(player, 'redCards')
  const cards = yellow !== null || red !== null
    ? t('playerDetail.cardsValue', { y: yellow ?? '—', r: red ?? '—' })
    : '—'

  const tiles = [
    { label: t('players.apps'), value: playerNumber(playerStatValue(player, 'apps'), 0) },
    { label: t('teamDetail.teamAnalytics.metrics.totalGoals'), value: playerNumber(playerStatValue(player, 'goals'), 0) },
    { label: t('common.assists'), value: playerNumber(playerStatValue(player, 'assists'), 0) },
    { label: t('teamDetail.teamAnalytics.metrics.totalMinutes'), value: playerNumber(minutes, 0) },
    { label: t('players.xg'), value: playerNumber(xg, 2) },
    { label: t('playerDetail.cards'), value: cards },
  ]

  return (
    <StaggerItem className="h-full">
      <div className="flex h-full min-w-0 flex-col rounded-2xl border border-white/[0.055] bg-gradient-to-b from-white/[0.04] to-white/[0.012] p-3.5 transition-[border-color,transform,background-color] duration-300 hover:-translate-y-0.5 hover:border-white/[0.12] hover:bg-white/[0.02]">
        <div className="flex min-w-0 items-start gap-3">
          <PlayerAvatar player={player} size="lg" />
          <div className="min-w-0 flex-1">
            <Link
              to={`/players/${player.id}`}
              className="block break-words text-[13px] font-semibold leading-tight text-slate-100 transition hover:text-accent"
            >
              {player.name}
            </Link>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[9px] text-muted">
              <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-bold text-slate-300">
                {t(`position.${player.position}`)}
              </span>
              {player.number > 0 && <span className="tabular font-semibold text-slate-300">#{player.number}</span>}
              <span className="inline-flex items-center gap-1">
                <CountryFlag code={player.countryCode} />
                {localizeCountry(player.countryCode, player.nationality)}
              </span>
              {player.age > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{t('teamDetail.squad.ageYears', { age: player.age })}</span>
                </>
              )}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className={`tabular font-display text-base font-extrabold ${rating === null ? 'text-muted/70' : 'text-accent'}`}>
              {playerNumber(rating, 1)}
            </div>
            <div className="text-[8px] font-bold uppercase tracking-[0.1em] text-muted">
              {t('players.rating')}
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
          {tiles.map((item) => (
            <div key={item.label} className="min-w-0 rounded-xl bg-white/[0.025] px-1.5 py-2 ring-1 ring-inset ring-white/[0.04]">
              <div className="truncate text-[8px] font-bold uppercase tracking-[0.08em] text-muted">{item.label}</div>
              <div className="tabular mt-0.5 truncate font-display text-xs font-extrabold text-white">{item.value}</div>
            </div>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <div className="min-w-0 rounded-xl bg-white/[0.025] p-2.5 ring-1 ring-inset ring-white/[0.04]">
            <div className="text-[8px] font-bold uppercase tracking-[0.08em] text-muted">
              {t('teamDetail.teamAnalytics.metrics.contribution')}
            </div>
            <div className="tabular mt-1 font-display text-sm font-extrabold text-white">
              {metricNumber(entry.contribution, 0)}
            </div>
          </div>
          <div className="min-w-0 rounded-xl bg-white/[0.025] p-2.5 ring-1 ring-inset ring-white/[0.04]">
            <div className="text-[8px] font-bold uppercase tracking-[0.08em] text-muted">
              {t('teamDetail.teamAnalytics.metrics.per90')}
            </div>
            <div className="tabular mt-1 font-display text-sm font-extrabold text-white">
              {metricNumber(entry.contributionPer90, 2)}
            </div>
          </div>
        </div>

        <div className="mt-3 space-y-2">
          <ShareBar label={t('teamDetail.teamAnalytics.metrics.goalShare')} metric={entry.goalShare} />
          <ShareBar label={t('teamDetail.teamAnalytics.metrics.assistShare')} metric={entry.assistShare} />
        </div>

        <div className="mt-auto flex justify-end border-t border-white/[0.05] pt-2.5">
          <Link
            to={`/players/${player.id}`}
            aria-label={`${t('teamDetail.squad.profile')}: ${player.name}`}
            className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.1em] text-accent transition hover:text-white"
          >
            {t('teamDetail.squad.profile')}
            <ChevronRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </StaggerItem>
  )
}

export function TeamStatisticsPanel({ analytics }: { analytics: TeamAnalytics }) {
  const { t } = useTranslation()
  const { getTeam } = useFootballData()
  const { seasonOverview: season, attack, defense, homeAway, form } = analytics

  const seasonNote =
    season.source === 'REAL_MATCHES'
      ? t('teamDetail.teamAnalytics.derivedMatchesNote')
      : season.source === 'STORED_STANDINGS_VERIFIED'
        ? t('teamDetail.teamAnalytics.storedStandingsVerifiedNote')
        : season.source === 'DEMO_MATCHES'
          ? t('teamDetail.teamAnalytics.demoMatchesNote')
          : season.source === 'STORED_STANDINGS_DEMO'
            ? t('teamDetail.teamAnalytics.storedStandingsNote')
            : t('teamDetail.teamAnalytics.noFinishedMatches')

  const seasonSample =
    season.source === 'STORED_STANDINGS_VERIFIED' || season.source === 'STORED_STANDINGS_DEMO'
      ? season.played.value !== null
        ? t('teamDetail.teamAnalytics.basedOn', { count: season.played.value })
        : null
      : season.played.sampleSize > 0
        ? t('teamDetail.teamAnalytics.sampleMatches', { count: season.played.sampleSize })
        : null

  const seasonTiles: Array<{
    label: string
    metric: ProvenancedMetric
    prefix?: string
    decimals?: number
  }> = [
    { label: t('teamDetail.teamAnalytics.metrics.played'), metric: season.played },
    { label: t('teamDetail.teamAnalytics.metrics.won'), metric: season.won },
    { label: t('teamDetail.teamAnalytics.metrics.drawn'), metric: season.drawn },
    { label: t('teamDetail.teamAnalytics.metrics.lost'), metric: season.lost },
    { label: t('teamDetail.points'), metric: season.points },
    { label: t('teamDetail.goalsFor'), metric: season.goalsFor },
    { label: t('teamDetail.goalsAgainst'), metric: season.goalsAgainst },
    { label: t('teamDetail.teamAnalytics.metrics.goalDifference'), metric: season.goalDifference },
    { label: t('teamDetail.teamAnalytics.metrics.goalsPerMatch'), metric: season.goalsPerMatch, decimals: 2 },
    { label: t('teamDetail.teamAnalytics.metrics.currentPosition'), metric: season.position, prefix: '#' },
  ]

  const goalsFor = hasValue(season.goalsFor) ? (season.goalsFor.value as number) : null
  const goalsAgainst = hasValue(season.goalsAgainst) ? (season.goalsAgainst.value as number) : null
  const goalsTotal = (goalsFor ?? 0) + (goalsAgainst ?? 0)

  const attackChartData = useMemo(() => {
    const entries: Array<{ key: string; name: string; value: number }> = []
    const add = (key: string, name: string, metric: ProvenancedMetric) => {
      if (hasValue(metric)) entries.push({ key, name, value: metric.value as number })
    }
    add('shots', t('teamDetail.teamAnalytics.metrics.shots'), attack.shots)
    add('shotsOnTarget', t('teamDetail.teamAnalytics.metrics.shotsOnTarget'), attack.shotsOnTarget)
    add('corners', t('teamDetail.teamAnalytics.metrics.corners'), attack.corners)
    add('offsides', t('teamDetail.teamAnalytics.metrics.offsides'), attack.offsides)
    return entries
  }, [attack, t])

  const defenseChartData = useMemo(() => {
    const entries: Array<{ key: string; name: string; value: number }> = []
    const add = (key: string, name: string, metric: ProvenancedMetric) => {
      if (hasValue(metric)) entries.push({ key, name, value: metric.value as number })
    }
    add('fouls', t('teamDetail.teamAnalytics.metrics.fouls'), defense.fouls)
    add('yellowCards', t('teamDetail.teamAnalytics.metrics.yellowCards'), defense.yellowCards)
    add('redCards', t('teamDetail.teamAnalytics.metrics.redCards'), defense.redCards)
    return entries
  }, [defense, t])

  const formResults: FormResult[] = useMemo(() => {
    if (form.source === 'MATCHES') return [...form.matches].reverse().map((match) => match.result)
    if (form.source === 'STORED_FORM') return form.storedForm
    return []
  }, [form])

  const formChartData = useMemo(
    () =>
      formResults.map((result, index) => ({
        game: `#${index + 1}`,
        points: result === 'W' ? 3 : result === 'D' ? 1 : 0,
        result,
      })),
    [formResults],
  )

  const formNote =
    form.source === 'MATCHES'
      ? t('teamDetail.teamAnalytics.sampleMatches', { count: form.sampleSize })
      : form.source === 'STORED_FORM'
        ? form.origin === 'REAL'
          ? t('teamDetail.teamAnalytics.storedFormVerifiedNote')
          : t('teamDetail.teamAnalytics.storedFormNote')
        : t('teamDetail.teamAnalytics.noFinishedMatches')

  const homeVenue = homeAway.home
  const awayVenue = homeAway.away

  return (
    <section className="space-y-4" aria-labelledby="team-analytics-heading">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-accent/20 bg-gradient-to-br from-accent/[0.16] to-accent/[0.03] text-accent">
          <BarChart3 className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 id="team-analytics-heading" className="font-display text-xl font-extrabold tracking-tight text-white">
            {t('teamDetail.teamAnalytics.title')}
          </h2>
          <p className="mt-0.5 text-[11px] text-muted">{t('teamDetail.teamAnalytics.subtitle')}</p>
        </div>
      </div>

      <FadeIn>
        <div className={SURFACE}>
          <AnalyticsCardHeader
            icon={TrendingUp}
            title={t('teamDetail.teamAnalytics.seasonOverview')}
            subtitle={seasonNote}
            aside={seasonSample ?? undefined}
          />
          <StaggerGroup className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" stagger={0.025}>
            {seasonTiles.map((tile) => (
              <StaggerItem key={tile.label} className="min-w-0">
                <SeasonTile
                  label={tile.label}
                  metric={tile.metric}
                  prefix={tile.prefix}
                  decimals={tile.decimals}
                />
              </StaggerItem>
            ))}
          </StaggerGroup>

          {goalsFor !== null && goalsAgainst !== null && goalsTotal > 0 && (
            <div className="mt-4 rounded-2xl border border-white/[0.05] bg-white/[0.02] p-3.5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                  {t('teamDetail.teamAnalytics.goalsComparison')}
                </span>
                <span className="tabular text-[10px] text-muted">
                  <b className="text-accent">{formatNumber(goalsFor, 0)}</b>
                  <span className="mx-1.5 text-white/25">/</span>
                  <b className="text-rose-300">{formatNumber(goalsAgainst, 0)}</b>
                </span>
              </div>
              <div className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-white/[0.05]">
                <span className="bg-gradient-to-r from-accent/70 to-accent" style={{ width: `${(goalsFor / goalsTotal) * 100}%` }} />
                <span className="bg-gradient-to-r from-rose-400/70 to-rose-400/40" style={{ width: `${(goalsAgainst / goalsTotal) * 100}%` }} />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[9px] text-muted">
                <span>{t('teamDetail.goalsFor')}</span>
                <span>{t('teamDetail.goalsAgainst')}</span>
              </div>
            </div>
          )}
        </div>
      </FadeIn>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <FadeIn delay={0.04}>
          <div className={`${SURFACE} h-full`}>
            <AnalyticsCardHeader
              icon={Crosshair}
              title={t('teamDetail.teamAnalytics.attack')}
              subtitle={
                attack.sampleSize > 0
                  ? t('teamDetail.teamAnalytics.sampleMatchesWithStats', { count: attack.sampleSize })
                  : t('teamDetail.teamAnalytics.noValidStats')
              }
            />
            {attackChartData.length > 0 ? (
              <LazyChart
                className="mt-4 w-full min-w-0"
                style={{ height: Math.max(126, attackChartData.length * 32 + 18) }}
              >
                <TeamAttackChart data={attackChartData} />
              </LazyChart>
            ) : (
              <p className="mt-4 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-4 text-[11px] text-muted">
                {t('teamDetail.teamAnalytics.noValidStats')}
              </p>
            )}
            <div className="mt-3 grid gap-x-5 sm:grid-cols-2">
              <MetricRow label={t('teamDetail.teamAnalytics.metrics.shots')} metric={attack.shots} decimals={1} perMatch />
              <MetricRow label={t('teamDetail.teamAnalytics.metrics.shotsOnTarget')} metric={attack.shotsOnTarget} decimals={1} perMatch />
              <MetricRow label={t('teamDetail.teamAnalytics.metrics.possession')} metric={attack.possession} decimals={0} suffix="%" perMatch />
              <MetricRow label={t('players.xg')} metric={attack.xG} decimals={2} perMatch />
              <MetricRow label={t('teamDetail.teamAnalytics.metrics.corners')} metric={attack.corners} decimals={1} perMatch />
              <MetricRow label={t('teamDetail.teamAnalytics.metrics.offsides')} metric={attack.offsides} decimals={1} perMatch />
              <MetricRow
                label={t('teamDetail.teamAnalytics.metrics.passAccuracy')}
                metric={attack.passAccuracy}
                decimals={0}
                suffix="%"
                unavailableHint={t('teamDetail.teamAnalytics.unavailableNotProvided')}
              />
            </div>
          </div>
        </FadeIn>

        <FadeIn delay={0.08}>
          <div className={`${SURFACE} h-full`}>
            <AnalyticsCardHeader
              icon={ShieldCheck}
              title={t('teamDetail.teamAnalytics.defense')}
              subtitle={
                defense.sampleSize > 0
                  ? t('teamDetail.teamAnalytics.sampleMatchesWithStats', { count: defense.sampleSize })
                  : t('teamDetail.teamAnalytics.noValidStats')
              }
            />
            {defenseChartData.length > 0 ? (
              <LazyChart
                className="mt-4 w-full min-w-0"
                style={{ height: Math.max(116, defenseChartData.length * 32 + 18) }}
              >
                <TeamDefenseChart data={defenseChartData} />
              </LazyChart>
            ) : (
              <p className="mt-4 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-4 text-[11px] text-muted">
                {t('teamDetail.teamAnalytics.noValidStats')}
              </p>
            )}
            <div className="mt-3 grid gap-x-5 sm:grid-cols-2">
              <MetricRow label={t('teamDetail.teamAnalytics.metrics.cleanSheets')} metric={defense.cleanSheets} decimals={0} />
              <MetricRow label={t('teamDetail.teamAnalytics.metrics.goalsConceded')} metric={defense.goalsConceded} decimals={2} perMatch />
              <MetricRow label={t('teamDetail.teamAnalytics.metrics.fouls')} metric={defense.fouls} decimals={1} perMatch />
              <MetricRow label={t('teamDetail.teamAnalytics.metrics.yellowCards')} metric={defense.yellowCards} decimals={1} perMatch />
              <MetricRow label={t('teamDetail.teamAnalytics.metrics.redCards')} metric={defense.redCards} decimals={2} perMatch />
              <MetricRow
                label={t('teamDetail.teamAnalytics.metrics.tackles')}
                metric={defense.tackles}
                unavailableHint={t('teamDetail.teamAnalytics.unavailableNotProvided')}
              />
              <MetricRow
                label={t('teamDetail.teamAnalytics.metrics.interceptions')}
                metric={defense.interceptions}
                unavailableHint={t('teamDetail.teamAnalytics.unavailableNotProvided')}
              />
              <MetricRow
                label={t('teamDetail.teamAnalytics.metrics.duelsWon')}
                metric={defense.duelsWon}
                unavailableHint={t('teamDetail.teamAnalytics.unavailableNotProvided')}
              />
            </div>
          </div>
        </FadeIn>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <FadeIn delay={0.1}>
          <div className={`${SURFACE} h-full`}>
            <AnalyticsCardHeader
              icon={Home}
              title={t('teamDetail.teamAnalytics.homeAway')}
              subtitle={
                homeVenue.available || awayVenue.available
                  ? t('teamDetail.teamAnalytics.basedOn', { count: homeVenue.sampleSize + awayVenue.sampleSize })
                  : t('teamDetail.teamAnalytics.noFinishedMatches')
              }
            />
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <VenueCard split={homeVenue} label={t('teamDetail.teamAnalytics.metrics.home')} icon={Home} />
              <VenueCard split={awayVenue} label={t('teamDetail.teamAnalytics.metrics.away')} icon={Plane} />
            </div>
          </div>
        </FadeIn>

        <FadeIn delay={0.12}>
          <div className={`${SURFACE} h-full`}>
            <AnalyticsCardHeader
              icon={CalendarRange}
              title={t('teamDetail.teamAnalytics.teamForm')}
              subtitle={formNote}
            />
            {formChartData.length > 0 ? (
              <>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <FormPills form={formResults} />
                  <span className="text-[10px] text-muted">
                    {t('teamDetail.formSummary', {
                      w: formResults.filter((result) => result === 'W').length,
                      d: formResults.filter((result) => result === 'D').length,
                      l: formResults.filter((result) => result === 'L').length,
                    })}
                  </span>
                </div>
                <LazyChart className="mt-3 h-[118px] w-full min-w-0">
                  <TeamFormChart data={formChartData} />
                </LazyChart>
                {form.source === 'MATCHES' && form.matches.length > 0 && (
                  <div className="mt-3 space-y-1">
                    <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                      {t('teamDetail.teamAnalytics.lastMatches')}
                    </p>
                    {form.matches.map((match) => {
                      const opponent = getTeam(match.opponentId)
                      return (
                        <div
                          key={match.matchId}
                          className="flex min-w-0 items-center justify-between gap-2 border-b border-white/[0.04] py-1.5 last:border-0"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <FormPills form={[match.result]} size="xs" />
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-semibold text-slate-200">{opponent.shortName}</div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[9px] text-muted">
                                <span>{match.venue === 'home' ? t('teamDetail.teamAnalytics.metrics.home') : t('teamDetail.teamAnalytics.metrics.away')}</span>
                                <span>·</span>
                                <span>{formatDate(match.kickoff, { day: 'numeric', month: 'short' })}</span>
                              </div>
                            </div>
                          </div>
                          <span className="tabular shrink-0 font-display text-sm font-extrabold text-white">
                            {match.goalsFor}–{match.goalsAgainst}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
                {(form.source === 'STORED_FORM' && form.origin !== 'REAL') && (
                  <p className="mt-2 rounded-lg border border-amber/15 bg-amber/[0.05] px-2.5 py-2 text-[10px] leading-relaxed text-amber/90">
                    {t('teamDetail.teamAnalytics.storedFormNote')}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-4 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-4 text-[11px] text-muted">
                {t('teamDetail.teamAnalytics.noFinishedMatches')}
              </p>
            )}

            <div className="mt-4 flex items-start justify-between gap-3 border-t border-white/[0.05] pt-3.5">
              <div className="min-w-0">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                  <Activity className="h-3.5 w-3.5 text-muted" />
                  {t('teamDetail.teamAnalytics.positionTrend')}
                </span>
                <p className="mt-1 text-[10px] leading-relaxed text-muted">
                  {t('teamDetail.teamAnalytics.positionTrendUnavailable')}
                </p>
              </div>
              {hasValue(season.position) && (
                <div className="shrink-0 text-right">
                  <div className="text-[8px] font-bold uppercase tracking-[0.12em] text-muted">
                    {t('teamDetail.teamAnalytics.metrics.currentPosition')}
                  </div>
                  <div className="tabular font-display text-lg font-extrabold text-white">
                    #{formatNumber(season.position.value as number)}
                  </div>
                </div>
              )}
            </div>
          </div>
        </FadeIn>
      </div>
    </section>
  )
}

export function TeamSquadPanel({ analytics }: { analytics: TeamAnalytics }) {
  const { t } = useTranslation()
  const { squad } = analytics

  const contributorData = useMemo(
    () =>
      squad.players
        .filter((entry) => hasValue(entry.contribution) && (entry.contribution.value ?? 0) > 0)
        .slice(0, 5)
        .map((entry) => ({
          name: entry.player.shortName,
          goals: playerStatValue(entry.player, 'goals') ?? 0,
          assists: playerStatValue(entry.player, 'assists') ?? 0,
        })),
    [squad.players],
  )

  const covered = squad.players.filter(
    (entry) => hasPlayerStat(entry.player, 'goals') && hasPlayerStat(entry.player, 'assists'),
  ).length

  const summaryTiles = [
    { label: t('teamDetail.teamAnalytics.metrics.totalPlayers'), value: squad.totalPlayers, decimals: 0 },
    { label: t('teamDetail.teamAnalytics.metrics.totalGoals'), value: squad.totalGoals, decimals: 0 },
    { label: t('teamDetail.teamAnalytics.metrics.totalAssists'), value: squad.totalAssists, decimals: 0 },
    { label: t('teamDetail.teamAnalytics.metrics.totalMinutes'), value: squad.totalMinutes, decimals: 0 },
    { label: t('teamDetail.teamAnalytics.metrics.averageRating'), value: squad.averageRating, decimals: 2 },
  ]

  return (
    <section className="space-y-4" aria-labelledby="team-squad-heading">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-accent/20 bg-gradient-to-br from-accent/[0.16] to-accent/[0.03] text-accent">
          <Users className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 id="team-squad-heading" className="font-display text-xl font-extrabold tracking-tight text-white">
            {t('teamDetail.squad.title')}
          </h2>
          <p className="mt-0.5 text-[11px] text-muted">{t('teamDetail.teamAnalytics.squadVerifiedNote')}</p>
        </div>
      </div>

      <FadeIn>
        <div className={SURFACE}>
          {squad.players.length === 0 ? (
            <p className="rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-8 text-center text-[11px] text-muted">
              {t('teamDetail.noPlayers')}
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {summaryTiles.map((item) => (
                  <div key={item.label} className={TILE}>
                    <div className="min-w-0 break-words text-[9px] font-bold uppercase leading-tight tracking-[0.12em] text-muted">
                      {item.label}
                    </div>
                    <div className="tabular mt-1.5 font-display text-xl font-extrabold text-white">
                      {item.value === null ? (
                        '—'
                      ) : (
                        <AnimatedNumber value={item.value} decimals={item.decimals} duration={0.95} />
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {covered < squad.players.length && (
                <p className="mt-2.5 text-[10px] text-muted">
                  {t('teamDetail.teamAnalytics.statsCoverageNote', { covered, total: squad.players.length })}
                </p>
              )}

              {contributorData.length > 0 && (
                <div className="mt-4 min-w-0 rounded-2xl border border-white/[0.05] bg-white/[0.02] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
                      <Goal className="h-3.5 w-3.5 text-accent" />
                      {t('teamDetail.teamAnalytics.topContributors')}
                    </span>
                    <span className="text-[9px] text-muted">
                      {t('teamDetail.teamAnalytics.derivedFromDemo')}
                    </span>
                  </div>
                  <LazyChart className="mt-3 h-[172px] w-full min-w-0">
                    <TeamContributorsChart data={contributorData} />
                  </LazyChart>
                </div>
              )}

              <div className="mt-4">
                <h3 className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                  {t('teamDetail.squad.listTitle')}
                </h3>
                <StaggerGroup className="mt-2 grid min-w-0 gap-2.5 md:grid-cols-2" stagger={0.025}>
                  {squad.players.map((entry) => (
                    <SquadPlayerCard key={entry.player.id} entry={entry} />
                  ))}
                </StaggerGroup>
              </div>
            </>
          )}
        </div>
      </FadeIn>
    </section>
  )
}
