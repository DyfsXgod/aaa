import type { Player, PlayerSeasonStatMetrics, PlayerStatMetricKey } from '../types'
import {
  availableMetric,
  hasMetricValue,
  metricValue,
  per90Metric,
  unavailableMetric,
  type ProvenancedMetric,
  type UnavailableReason,
} from './provenance.ts'

export const LOCAL_PLAYER_SOURCE = 'verified-local-dataset'

export type PlayerDisplayMode = 'total' | 'per90'
export type PlayerStatsSectionId = 'overview' | 'attacking' | 'passing' | 'defending' | 'discipline'

export const PLAYER_STAT_METRIC_KEYS: PlayerStatMetricKey[] = [
  'appearances',
  'minutes',
  'goals',
  'assists',
  'yellowCards',
  'redCards',
  'rating',
  'xG',
  'xA',
  'shots',
  'shotsOnTarget',
  'keyPasses',
  'successfulDribbles',
  'passesTotal',
  'passesAccurate',
  'passAccuracy',
  'tackles',
  'interceptions',
  'blocks',
  'duelsWon',
  'foulsCommitted',
  'foulsDrawn',
  'offsides',
  'penaltiesWon',
  'penaltiesScored',
  'penaltiesMissed',
]

const BASE_METRIC_TO_STAT: Array<[PlayerStatMetricKey, keyof Player['stats']]> = [
  ['appearances', 'apps'],
  ['minutes', 'minutes'],
  ['goals', 'goals'],
  ['assists', 'assists'],
  ['yellowCards', 'yellowCards'],
  ['redCards', 'redCards'],
  ['rating', 'rating'],
  ['xG', 'xG'],
]

export function emptyPlayerMetrics(
  reason: UnavailableReason = 'not_provided',
  metadata: Partial<Pick<ProvenancedMetric, 'source' | 'provider' | 'verifiedAt' | 'sampleSize'>> = {},
): PlayerSeasonStatMetrics {
  const entries = PLAYER_STAT_METRIC_KEYS.map((key) => [
    key,
    unavailableMetric(reason, metadata),
  ])
  return Object.fromEntries(entries) as unknown as PlayerSeasonStatMetrics
}

function localStatAvailable(player: Player, key: keyof Player['stats']): boolean {
  if (player.statCoverage && player.statCoverage[key] === false) return false
  return Number.isFinite(player.stats[key])
}

/**
 * Converts the local verified snapshot (including explicit statCoverage flags)
 * into the common ProvenancedMetric contract. Uncovered fields never become 0.
 */
export function metricsFromVerifiedPlayer(player: Player): PlayerSeasonStatMetrics {
  const verifiedAt = player.verifiedAt ?? null
  const appsAvailable = localStatAvailable(player, 'apps')
  const sampleSize = appsAvailable ? player.stats.apps : 0
  const baseMeta = {
    source: LOCAL_PLAYER_SOURCE,
    provider: null,
    verifiedAt,
    sampleSize,
  }
  const metrics = emptyPlayerMetrics('not_provided', baseMeta)

  for (const [metricKey, statKey] of BASE_METRIC_TO_STAT) {
    const explicitUncovered = player.statCoverage?.[statKey] === false
    if (explicitUncovered) {
      metrics[metricKey] = unavailableMetric('not_covered', baseMeta)
      continue
    }
    const value = player.stats[statKey]
    if (!Number.isFinite(value)) {
      metrics[metricKey] = unavailableMetric('not_provided', baseMeta)
      continue
    }
    metrics[metricKey] = availableMetric(value, {
      status: 'VERIFIED',
      ...baseMeta,
      origin: 'REAL',
    })
  }

  return metrics
}

/**
 * Backend enrichment wins only when it actually has a value. Local verified
 * fields are preserved as fallback for every metric the backend marks
 * unavailable; local zeros with explicit coverage remain real zeros.
 */
export function mergePlayerMetrics(
  backend: PlayerSeasonStatMetrics | null | undefined,
  local: PlayerSeasonStatMetrics | null | undefined,
): PlayerSeasonStatMetrics {
  const merged = emptyPlayerMetrics('not_provided')
  for (const key of PLAYER_STAT_METRIC_KEYS) {
    const backendMetric = backend?.[key]
    const localMetric = local?.[key]
    if (hasMetricValue(backendMetric)) merged[key] = backendMetric
    else if (hasMetricValue(localMetric)) merged[key] = localMetric
    else merged[key] = backendMetric ?? localMetric ?? unavailableMetric('not_provided')
  }
  return merged
}

function derivedStatus(metric: ProvenancedMetric): 'DERIVED' {
  return 'DERIVED'
}

function unavailableFromMetrics(first: ProvenancedMetric, second: ProvenancedMetric): ProvenancedMetric {
  return unavailableMetric(first.unavailableReason ?? second.unavailableReason ?? 'source_unavailable', {
    source: first.source ?? second.source,
    provider: first.provider ?? second.provider,
    verifiedAt: first.verifiedAt ?? second.verifiedAt,
    sampleSize: Math.max(first.sampleSize, second.sampleSize),
  })
}

export function goalContributionsMetric(metrics: PlayerSeasonStatMetrics): ProvenancedMetric {
  const goals = metrics.goals
  const assists = metrics.assists
  if (!hasMetricValue(goals) || !hasMetricValue(assists)) {
    return unavailableFromMetrics(goals, assists)
  }
  return availableMetric(goals.value + assists.value, {
    status: derivedStatus(goals),
    source: goals.source ?? assists.source,
    provider: goals.provider ?? assists.provider,
    verifiedAt: goals.verifiedAt ?? assists.verifiedAt,
    sampleSize: Math.max(goals.sampleSize, assists.sampleSize),
    origin: goals.status === 'DEMO' || assists.status === 'DEMO' ? 'DEMO' : 'REAL',
    derived: true,
  })
}

export function goalsPer90Metric(metrics: PlayerSeasonStatMetrics): ProvenancedMetric {
  return per90Metric(metrics.goals, metricValue(metrics.minutes))
}

export function assistsPer90Metric(metrics: PlayerSeasonStatMetrics): ProvenancedMetric {
  return per90Metric(metrics.assists, metricValue(metrics.minutes))
}

export function goalContributionsPer90Metric(metrics: PlayerSeasonStatMetrics): ProvenancedMetric {
  return per90Metric(goalContributionsMetric(metrics), metricValue(metrics.minutes))
}

export function xgDifferenceMetric(metrics: PlayerSeasonStatMetrics): ProvenancedMetric {
  const goals = metrics.goals
  const xg = metrics.xG
  if (!hasMetricValue(goals) || !hasMetricValue(xg)) {
    return unavailableFromMetrics(goals, xg)
  }
  return availableMetric(goals.value - xg.value, {
    status: derivedStatus(goals),
    source: goals.source ?? xg.source,
    provider: goals.provider ?? xg.provider,
    verifiedAt: goals.verifiedAt ?? xg.verifiedAt,
    sampleSize: Math.max(goals.sampleSize, xg.sampleSize),
    origin: goals.status === 'DEMO' || xg.status === 'DEMO' ? 'DEMO' : 'REAL',
    derived: true,
  })
}

export interface PlayerStatRowDefinition {
  id: string
  labelKey: string
  decimals: number
  per90Decimals?: number
  suffix?: string
  per90Eligible?: boolean
  metric: (metrics: PlayerSeasonStatMetrics) => ProvenancedMetric
}

export interface PlayerStatSectionDefinition {
  id: PlayerStatsSectionId
  titleKey: string
  rows: PlayerStatRowDefinition[]
}

const countingRow = (
  id: string,
  labelKey: string,
  metric: (metrics: PlayerSeasonStatMetrics) => ProvenancedMetric,
  decimals = 0,
  per90Eligible = true,
): PlayerStatRowDefinition => ({
  id,
  labelKey,
  decimals,
  per90Decimals: 2,
  per90Eligible,
  metric,
})

export const PLAYER_STAT_SECTIONS: PlayerStatSectionDefinition[] = [
  {
    id: 'overview',
    titleKey: 'playerDetail.sections.overview',
    rows: [
      countingRow('appearances', 'playerDetail.metrics.appearances', (m) => m.appearances, 0, false),
      countingRow('minutes', 'playerDetail.metrics.minutes', (m) => m.minutes, 0, false),
      countingRow('goals', 'playerDetail.metrics.goals', (m) => m.goals),
      countingRow('assists', 'playerDetail.metrics.assists', (m) => m.assists),
      countingRow('goalContributions', 'playerDetail.metrics.goalContributions', goalContributionsMetric),
      countingRow('goalsPer90', 'playerDetail.metrics.goalsPer90', goalsPer90Metric, 2, false),
      countingRow('assistsPer90', 'playerDetail.metrics.assistsPer90', assistsPer90Metric, 2, false),
      countingRow(
        'goalContributionsPer90',
        'playerDetail.metrics.goalContributionsPer90',
        goalContributionsPer90Metric,
        2,
        false,
      ),
    ],
  },
  {
    id: 'attacking',
    titleKey: 'playerDetail.sections.attacking',
    rows: [
      countingRow('attackingGoals', 'playerDetail.metrics.goals', (m) => m.goals),
      countingRow('attackingAssists', 'playerDetail.metrics.assists', (m) => m.assists),
      countingRow('shots', 'playerDetail.metrics.shots', (m) => m.shots),
      countingRow('shotsOnTarget', 'playerDetail.metrics.shotsOnTarget', (m) => m.shotsOnTarget),
      countingRow('xG', 'playerDetail.metrics.expectedGoals', (m) => m.xG, 2),
      countingRow('xA', 'playerDetail.metrics.expectedAssists', (m) => m.xA, 2),
      countingRow('keyPasses', 'playerDetail.metrics.keyPasses', (m) => m.keyPasses),
      countingRow(
        'successfulDribbles',
        'playerDetail.metrics.successfulDribbles',
        (m) => m.successfulDribbles,
      ),
    ],
  },
  {
    id: 'passing',
    titleKey: 'playerDetail.sections.passing',
    rows: [
      countingRow('passesTotal', 'playerDetail.metrics.passesTotal', (m) => m.passesTotal),
      countingRow('passesAccurate', 'playerDetail.metrics.passesAccurate', (m) => m.passesAccurate),
      {
        id: 'passAccuracy',
        labelKey: 'playerDetail.metrics.passAccuracy',
        decimals: 1,
        suffix: '%',
        per90Eligible: false,
        metric: (m) => m.passAccuracy,
      },
    ],
  },
  {
    id: 'defending',
    titleKey: 'playerDetail.sections.defending',
    rows: [
      countingRow('tackles', 'playerDetail.metrics.tackles', (m) => m.tackles),
      countingRow('interceptions', 'playerDetail.metrics.interceptions', (m) => m.interceptions),
      countingRow('blocks', 'playerDetail.metrics.blocks', (m) => m.blocks),
      countingRow('duelsWon', 'playerDetail.metrics.duelsWon', (m) => m.duelsWon),
    ],
  },
  {
    id: 'discipline',
    titleKey: 'playerDetail.sections.discipline',
    rows: [
      countingRow('yellowCards', 'playerDetail.metrics.yellowCards', (m) => m.yellowCards),
      countingRow('redCards', 'playerDetail.metrics.redCards', (m) => m.redCards),
      countingRow('foulsCommitted', 'playerDetail.metrics.foulsCommitted', (m) => m.foulsCommitted),
      countingRow('foulsDrawn', 'playerDetail.metrics.foulsDrawn', (m) => m.foulsDrawn),
      countingRow('offsides', 'playerDetail.metrics.offsides', (m) => m.offsides),
      countingRow('penaltiesWon', 'playerDetail.metrics.penaltiesWon', (m) => m.penaltiesWon),
      countingRow(
        'penaltiesScored',
        'playerDetail.metrics.penaltiesScored',
        (m) => m.penaltiesScored,
      ),
      countingRow(
        'penaltiesMissed',
        'playerDetail.metrics.penaltiesMissed',
        (m) => m.penaltiesMissed,
      ),
    ],
  },
]

export interface ResolvedPlayerStatRow extends Omit<PlayerStatRowDefinition, 'metric'> {
  metric: ProvenancedMetric
  displayDecimals: number
}

export interface ResolvedPlayerStatSection {
  id: PlayerStatsSectionId
  titleKey: string
  rows: ResolvedPlayerStatRow[]
}

export function resolvePlayerStatSections(
  metrics: PlayerSeasonStatMetrics,
  mode: PlayerDisplayMode,
): ResolvedPlayerStatSection[] {
  const minutes = metricValue(metrics.minutes)
  return PLAYER_STAT_SECTIONS.map((section) => ({
    id: section.id,
    titleKey: section.titleKey,
    rows: section.rows.map((row) => {
      const base = row.metric(metrics)
      const metric =
        mode === 'per90' && row.per90Eligible ? per90Metric(base, minutes) : base
      return {
        ...row,
        metric,
        displayDecimals:
          mode === 'per90' && row.per90Eligible ? (row.per90Decimals ?? 2) : row.decimals,
      }
    }),
  }))
}

export function unavailableReasonTranslationKey(reason: string | null | undefined): string {
  switch (reason) {
    case 'not_covered':
      return 'playerDetail.unavailableReasons.notCovered'
    case 'no_season_stats':
      return 'playerDetail.unavailableReasons.noSeasonStats'
    case 'minutes_unavailable':
      return 'playerDetail.unavailableReasons.minutesUnavailable'
    case 'minutes_zero':
      return 'playerDetail.unavailableReasons.minutesZero'
    case 'source_unavailable':
      return 'playerDetail.unavailableReasons.sourceUnavailable'
    case 'not_provided':
    default:
      return 'playerDetail.unavailableReasons.notProvided'
  }
}

/** Maps the backend player DTO onto the local Player model for reusable UI. */
export function playerFromApi(
  dto: {
    id: string
    name: string
    shortName: string
    teamId: string
    position: Player['position']
    nationality: string | null
    countryCode: string | null
    age: number | null
    heightCm: number | null
    foot: string | null
    number: number | null
    photoUrl: string | null
  },
  fallback?: Player,
): Player {
  const foot =
    dto.foot === 'Left' || dto.foot === 'Right'
      ? dto.foot
      : fallback?.foot
  return {
    id: dto.id,
    name: dto.name || fallback?.name || dto.id,
    shortName: dto.shortName || fallback?.shortName || dto.name || dto.id,
    teamId: dto.teamId || fallback?.teamId || '',
    position: dto.position || fallback?.position || 'MF',
    nationality: dto.nationality ?? fallback?.nationality ?? '',
    countryCode: dto.countryCode ?? fallback?.countryCode ?? '',
    age: dto.age ?? fallback?.age ?? 0,
    height: dto.heightCm ?? fallback?.height ?? 0,
    ...(foot ? { foot } : {}),
    number: dto.number ?? fallback?.number ?? 0,
    stats: fallback?.stats ?? {
      apps: 0,
      goals: 0,
      assists: 0,
      rating: 0,
      minutes: 0,
      yellowCards: 0,
      redCards: 0,
      xG: 0,
    },
    ...(fallback?.statCoverage ? { statCoverage: fallback.statCoverage } : {}),
    ...(fallback?.dataSource ? { dataSource: fallback.dataSource } : {}),
    ...(fallback?.verifiedAt ? { verifiedAt: fallback.verifiedAt } : {}),
    photoUrl: dto.photoUrl ?? fallback?.photoUrl ?? null,
  }
}
