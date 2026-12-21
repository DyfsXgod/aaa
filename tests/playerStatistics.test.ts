import assert from 'node:assert/strict'
import test from 'node:test'
import {
  availableMetric,
  hasMetricValue,
  per90Metric,
  unavailableMetric,
} from '../src/lib/provenance.ts'
import {
  PLAYER_STAT_METRIC_KEYS,
  emptyPlayerMetrics,
  goalContributionsMetric,
  goalContributionsPer90Metric,
  goalsPer90Metric,
  mergePlayerMetrics,
  metricsFromVerifiedPlayer,
  resolvePlayerStatSections,
  xgDifferenceMetric,
} from '../src/lib/playerStats.ts'
import type { Player, PlayerSeasonStatMetrics } from '../src/types.ts'
import { players } from '../src/data/players.ts'

function makePlayer(overrides: Partial<Player> = {}, stats: Partial<Player['stats']> = {}, coverage: Partial<Record<keyof Player['stats'], boolean>> = {}): Player {
  return {
    id: 'test-player',
    name: 'Test Player',
    shortName: 'Test',
    teamId: 'team-a',
    position: 'FW',
    nationality: 'England',
    countryCode: 'ENG',
    age: 24,
    height: 180,
    number: 9,
    stats: {
      apps: 10,
      goals: 3,
      assists: 2,
      rating: 0,
      minutes: 900,
      yellowCards: 1,
      redCards: 0,
      xG: 0,
      ...stats,
    },
    statCoverage: {
      apps: true,
      goals: true,
      assists: true,
      rating: false,
      minutes: true,
      yellowCards: true,
      redCards: true,
      xG: false,
      ...coverage,
    },
    dataSource: 'VERIFIED',
    verifiedAt: '2026-12-21',
    ...overrides,
  }
}

test('unavailable provenance always uses null and never zero', () => {
  const metric = unavailableMetric('not_covered')
  assert.equal(metric.value, null)
  assert.equal(metric.status, 'UNAVAILABLE')
  assert.equal(metric.provenance, 'UNAVAILABLE')
  assert.equal(metric.coverage, false)
  assert.equal(metric.unavailableReason, 'not_covered')
  assert.equal(hasMetricValue(metric), false)
})

test('availableMetric rejects non-finite values and keeps REAL / VERIFIED values', () => {
  const verified = availableMetric(0, { status: 'VERIFIED', source: 'verified-local-dataset' })
  assert.equal(verified.value, 0)
  assert.equal(verified.status, 'VERIFIED')
  assert.equal(verified.coverage, true)
  assert.equal(hasMetricValue(verified), true)

  const invalid = availableMetric(Number.NaN, { status: 'REAL' })
  assert.equal(invalid.value, null)
  assert.equal(invalid.status, 'UNAVAILABLE')
})

test('per90 requires an available metric and positive minutes', () => {
  const goals = availableMetric(3, { status: 'VERIFIED', source: 'verified-local-dataset' })
  const result = per90Metric(goals, 900)
  assert.equal(result.status, 'DERIVED')
  assert.ok(result.value !== null && Math.abs(result.value - 0.3) < 1e-9)
  assert.equal(result.derived, true)

  assert.equal(per90Metric(goals, 0).value, null)
  assert.equal(per90Metric(goals, 0).unavailableReason, 'minutes_zero')
  assert.equal(per90Metric(goals, null).value, null)
  assert.equal(per90Metric(goals, null).unavailableReason, 'minutes_unavailable')

  const unavailable = unavailableMetric('not_covered')
  const fromMissing = per90Metric(unavailable, 900)
  assert.equal(fromMissing.value, null)
  assert.equal(fromMissing.status, 'UNAVAILABLE')
  assert.equal(fromMissing.unavailableReason, 'not_covered')
})

test('metricsFromVerifiedPlayer maps covered fields and never turns missing rating/xG into zero', () => {
  const metrics = metricsFromVerifiedPlayer(makePlayer())
  assert.equal(metrics.appearances.value, 10)
  assert.equal(metrics.appearances.status, 'VERIFIED')
  assert.equal(metrics.goals.value, 3)
  assert.equal(metrics.goals.status, 'VERIFIED')
  assert.equal(metrics.rating.value, null)
  assert.equal(metrics.rating.status, 'UNAVAILABLE')
  assert.equal(metrics.rating.unavailableReason, 'not_covered')
  assert.equal(metrics.xG.value, null)
  assert.equal(metrics.xG.status, 'UNAVAILABLE')
  assert.equal(metrics.shots.value, null)
  assert.equal(metrics.shots.unavailableReason, 'not_provided')
})

test('verified player with a confirmed zero goal tally keeps zero as an available value', () => {
  const metrics = metricsFromVerifiedPlayer(
    makePlayer({}, { goals: 0, assists: 0, minutes: 0 }),
  )
  assert.equal(metrics.goals.value, 0)
  assert.equal(metrics.goals.status, 'VERIFIED')
  assert.equal(metrics.goals.coverage, true)
  assert.equal(goalContributionsMetric(metrics).value, 0)
  assert.equal(goalsPer90Metric(metrics).value, null)
  assert.equal(goalsPer90Metric(metrics).unavailableReason, 'minutes_zero')
  assert.equal(goalContributionsPer90Metric(metrics).unavailableReason, 'minutes_zero')
})

test('player without covered stats exposes only UNAVAILABLE metrics', () => {
  const metrics = metricsFromVerifiedPlayer(
    makePlayer(
      {},
      { apps: 0, goals: 0, assists: 0, minutes: 0, yellowCards: 0, redCards: 0 },
      {
        apps: false,
        goals: false,
        assists: false,
        minutes: false,
        yellowCards: false,
        redCards: false,
        rating: false,
        xG: false,
      },
    ),
  )
  for (const key of PLAYER_STAT_METRIC_KEYS) {
    assert.equal(metrics[key].value, null, `${key} should be null`)
    assert.equal(metrics[key].status, 'UNAVAILABLE', `${key} should be unavailable`)
  }
  assert.equal(metrics.goals.unavailableReason, 'not_covered')
  assert.equal(metrics.shots.unavailableReason, 'not_provided')
})

test('verified local snapshot never turns uncovered rating or xG into a confirmed zero', () => {
  let checked = 0
  for (const player of players) {
    const metrics = metricsFromVerifiedPlayer(player)
    if (player.statCoverage?.rating === false) {
      assert.equal(metrics.rating.value, null, `${player.id} rating should be null`)
      assert.equal(metrics.rating.status, 'UNAVAILABLE')
    }
    if (player.statCoverage?.xG === false) {
      assert.equal(metrics.xG.value, null, `${player.id} xG should be null`)
      assert.equal(metrics.xG.status, 'UNAVAILABLE')
    }
    assert.equal(metrics.shots.value, null, `${player.id} shots should be unavailable`)
    checked += 1
  }
  assert.equal(checked, 3005)
})

test('emptyPlayerMetrics returns null for every field', () => {
  const metrics = emptyPlayerMetrics('no_season_stats')
  for (const key of PLAYER_STAT_METRIC_KEYS) {
    assert.equal(metrics[key].value, null)
    assert.equal(metrics[key].status, 'UNAVAILABLE')
    assert.equal(metrics[key].unavailableReason, 'no_season_stats')
  }
})

test('backend enrichment fills new metrics without losing local verified data', () => {
  const local = metricsFromVerifiedPlayer(makePlayer())
  const backend = emptyPlayerMetrics('not_provided')
  backend.goals = availableMetric(3, { status: 'REAL', provider: 'api-football', source: 'api' })
  backend.shots = availableMetric(12, { status: 'REAL', provider: 'api-football', source: 'api' })
  backend.keyPasses = availableMetric(7, { status: 'REAL', provider: 'api-football', source: 'api' })

  const merged = mergePlayerMetrics(backend, local)
  assert.equal(merged.goals.value, 3)
  assert.equal(merged.goals.status, 'REAL')
  assert.equal(merged.shots.value, 12)
  assert.equal(merged.keyPasses.value, 7)
  // Backend did not provide these: local verified snapshot must be preserved.
  assert.equal(merged.assists.value, 2)
  assert.equal(merged.assists.status, 'VERIFIED')
  assert.equal(merged.appearances.value, 10)
  assert.equal(merged.xG.value, null)
})

test('local fallback is used for every metric when backend is unavailable', () => {
  const local = metricsFromVerifiedPlayer(makePlayer())
  const merged = mergePlayerMetrics(null, local)
  assert.equal(merged.goals.status, 'VERIFIED')
  assert.equal(merged.goals.value, 3)
  assert.equal(merged.rating.value, null)
  assert.equal(merged.shots.value, null)
})

test('xgDifferenceMetric is derived only when both goals and xG exist', () => {
  const local = metricsFromVerifiedPlayer(makePlayer())
  const missing = xgDifferenceMetric(local)
  assert.equal(missing.value, null)
  assert.equal(missing.status, 'UNAVAILABLE')

  const withXg: PlayerSeasonStatMetrics = {
    ...local,
    xG: availableMetric(2.2, { status: 'REAL', source: 'api', provider: 'api-football' }),
  }
  const diff = xgDifferenceMetric(withXg)
  assert.equal(diff.status, 'DERIVED')
  assert.ok(diff.value !== null && Math.abs(diff.value - 0.8) < 1e-9)
})

test('stat sections cover the requested groups and apply Total / Per 90', () => {
  const metrics = metricsFromVerifiedPlayer(makePlayer())
  const totalSections = resolvePlayerStatSections(metrics, 'total')
  assert.deepEqual(
    totalSections.map((section) => section.id),
    ['overview', 'attacking', 'passing', 'defending', 'discipline'],
  )
  const overview = totalSections.find((section) => section.id === 'overview')
  assert.ok(overview)
  const overviewIds = overview.rows.map((row) => row.id)
  assert.deepEqual(overviewIds, [
    'appearances',
    'minutes',
    'goals',
    'assists',
    'goalContributions',
    'goalsPer90',
    'assistsPer90',
    'goalContributionsPer90',
  ])
  const goalsRow = overview.rows.find((row) => row.id === 'goals')
  assert.equal(goalsRow?.metric.value, 3)
  assert.equal(goalsRow?.metric.status, 'VERIFIED')

  const per90Sections = resolvePlayerStatSections(metrics, 'per90')
  const per90Overview = per90Sections.find((section) => section.id === 'overview')
  const per90Goals = per90Overview?.rows.find((row) => row.id === 'goals')
  assert.equal(per90Goals?.metric.status, 'DERIVED')
  assert.ok(
    typeof per90Goals?.metric.value === 'number' &&
      Math.abs(per90Goals.metric.value - 0.3) < 1e-9,
  )
  assert.equal(per90Goals?.displayDecimals, 2)

  const passing = per90Sections.find((section) => section.id === 'passing')
  const accuracy = passing?.rows.find((row) => row.id === 'passAccuracy')
  assert.equal(accuracy?.metric.value, null)
  assert.equal(accuracy?.metric.status, 'UNAVAILABLE')
})

test('per90 sections never fabricate values when minutes are zero', () => {
  const metrics = metricsFromVerifiedPlayer(makePlayer({}, { minutes: 0 }))
  const sections = resolvePlayerStatSections(metrics, 'per90')
  for (const section of sections) {
    for (const row of section.rows) {
      if (row.metric.status === 'UNAVAILABLE' && ['goals', 'assists'].includes(row.id)) {
        assert.equal(row.metric.value, null)
      }
    }
  }
  const goals = sections[0].rows.find((row) => row.id === 'goals')
  assert.equal(goals?.metric.value, null)
  assert.equal(goals?.metric.unavailableReason, 'minutes_zero')
})
