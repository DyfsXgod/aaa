import type { FormResult, Match, MatchStats, Player, StandingRow, Team } from '../types'
import {
  unavailableMetric as createUnavailableMetric,
  type DataOrigin,
  type DataProvenance,
  type MetricProvenance,
  type ProvenancedMetric,
} from './provenance.ts'

export type {
  DataOrigin,
  DataProvenance,
  MetricProvenance,
  ProvenancedMetric,
} from './provenance.ts'

export type MatchOrigin = 'REAL' | 'DEMO'

export type SeasonSource =
  | 'REAL_MATCHES'
  | 'STORED_STANDINGS_VERIFIED'
  | 'STORED_STANDINGS_DEMO'
  | 'DEMO_MATCHES'
  | 'UNAVAILABLE'

export interface SeasonOverview {
  source: SeasonSource
  played: ProvenancedMetric
  won: ProvenancedMetric
  drawn: ProvenancedMetric
  lost: ProvenancedMetric
  points: ProvenancedMetric
  goalsFor: ProvenancedMetric
  goalsAgainst: ProvenancedMetric
  goalDifference: ProvenancedMetric
  goalsPerMatch: ProvenancedMetric
  position: ProvenancedMetric
}

export interface AttackAnalytics extends MetricProvenance {
  shots: ProvenancedMetric
  shotsOnTarget: ProvenancedMetric
  possession: ProvenancedMetric
  corners: ProvenancedMetric
  offsides: ProvenancedMetric
  xG: ProvenancedMetric
  passAccuracy: ProvenancedMetric
}

export interface DefenseAnalytics extends MetricProvenance {
  cleanSheets: ProvenancedMetric
  goalsConceded: ProvenancedMetric
  fouls: ProvenancedMetric
  yellowCards: ProvenancedMetric
  redCards: ProvenancedMetric
  tackles: ProvenancedMetric
  interceptions: ProvenancedMetric
  duelsWon: ProvenancedMetric
}

export interface VenueSplit extends MetricProvenance {
  venue: 'home' | 'away'
  available: boolean
  played: number | null
  won: number | null
  drawn: number | null
  lost: number | null
  points: number | null
  goalsFor: number | null
  goalsAgainst: number | null
  pointsPerMatch: number | null
}

export interface FormMatchSummary {
  matchId: string
  kickoff: string
  opponentId: string
  venue: 'home' | 'away'
  result: FormResult
  goalsFor: number
  goalsAgainst: number
  origin: MatchOrigin
}

export interface TeamFormAnalytics extends MetricProvenance {
  source: 'MATCHES' | 'STORED_FORM' | 'UNAVAILABLE'
  matches: FormMatchSummary[]
  storedForm: FormResult[]
  insufficientForFive: boolean
}

export interface PlayerAnalytics extends MetricProvenance {
  player: Player
  goals: ProvenancedMetric
  assists: ProvenancedMetric
  minutes: ProvenancedMetric
  rating: ProvenancedMetric
  apps: ProvenancedMetric
  contribution: ProvenancedMetric
  contributionPer90: ProvenancedMetric
  goalShare: ProvenancedMetric
  assistShare: ProvenancedMetric
}

export interface SquadAnalytics extends MetricProvenance {
  players: PlayerAnalytics[]
  totalPlayers: number
  totalGoals: number | null
  totalAssists: number | null
  totalMinutes: number | null
  averageRating: number | null
}

export interface TeamAnalytics {
  teamId: string
  hasProviderMatches: boolean
  seasonOverview: SeasonOverview
  attack: AttackAnalytics
  defense: DefenseAnalytics
  homeAway: {
    home: VenueSplit
    away: VenueSplit
  }
  form: TeamFormAnalytics
  squad: SquadAnalytics
  positionTrend: MetricProvenance
}

interface ScoreRecord {
  played: number
  won: number
  drawn: number
  lost: number
  points: number
  goalsFor: number
  goalsAgainst: number
  goalDifference: number
  goalsPerMatch: number | null
}

function unavailableMetric(): ProvenancedMetric {
  return createUnavailableMetric('not_provided')
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

export function getMatchOrigin(match: Match): MatchOrigin {
  return typeof match.provider === 'string' && match.provider.trim().length > 0
    ? 'REAL'
    : 'DEMO'
}

export function isFinishedMatch(match: Match): boolean {
  return match.status === 'finished'
}

export function isValidScore(match: Match): match is Match & { homeScore: number; awayScore: number } {
  return (
    match.homeScore !== null &&
    match.awayScore !== null &&
    isFiniteNonNegative(match.homeScore) &&
    isFiniteNonNegative(match.awayScore)
  )
}

export function hasValidMatchStats(match: Match): match is Match & { stats: MatchStats } {
  if (match.status === 'scheduled' || !match.stats) return false
  const stats = match.stats
  const pairs = [
    stats.possession,
    stats.shots,
    stats.shotsOnTarget,
    stats.corners,
    stats.fouls,
    stats.offsides,
    stats.yellowCards,
    stats.redCards,
    stats.xG,
  ]
  if (
    !pairs.every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        isFiniteNonNegative(pair[0]) &&
        isFiniteNonNegative(pair[1]),
    )
  ) {
    return false
  }
  // The API mapper uses all-zeroes when a provider match has no match_stats row.
  // Treat that fallback as unavailable instead of real zero statistics.
  // Possession alone (for example the 50/50 placeholder in demo scheduled
  // matches) is not enough to prove that real match statistics exist.
  const evidencePairs = pairs.slice(1)
  return evidencePairs.some(([home, away]) => home > 0 || away > 0)
}

function matchSide(match: Match, teamId: string): 'home' | 'away' | null {
  if (match.homeTeamId === teamId && match.awayTeamId === teamId) return null
  if (match.homeTeamId === teamId) return 'home'
  if (match.awayTeamId === teamId) return 'away'
  return null
}

function teamScore(match: Match, teamId: string): { goalsFor: number; goalsAgainst: number } | null {
  const side = matchSide(match, teamId)
  if (!side || !isValidScore(match)) return null
  return side === 'home'
    ? { goalsFor: match.homeScore, goalsAgainst: match.awayScore }
    : { goalsFor: match.awayScore, goalsAgainst: match.homeScore }
}

function originForMatches(matches: Match[]): MetricProvenance {
  if (matches.length === 0) {
    return { provenance: 'UNAVAILABLE', origin: null, sampleSize: 0 }
  }
  const origins = new Set(matches.map(getMatchOrigin))
  const origin: DataOrigin =
    origins.size === 1 ? (origins.has('REAL') ? 'REAL' : 'DEMO') : 'MIXED'
  return { provenance: 'DERIVED', origin, sampleSize: matches.length }
}

function derivedMetric(
  value: number | null,
  matches: Match[],
  options: { includeTotal?: boolean; total?: number | null; derived?: boolean } = {},
): ProvenancedMetric {
  if (value === null || !Number.isFinite(value) || matches.length === 0) {
    return unavailableMetric()
  }
  const provenance = originForMatches(matches)
  return {
    value,
    ...(options.includeTotal ? { total: options.total ?? value } : {}),
    ...(options.derived ? { derived: true } : {}),
    status: provenance.provenance,
    provenance: provenance.provenance,
    origin: provenance.origin,
    source: 'team-matches',
    provider: null,
    verifiedAt: null,
    coverage: true,
    sampleSize: matches.length,
    unavailableReason: null,
  }
}

function demoMetric(
  value: number | null,
  sampleSize: number,
  options: { includeTotal?: boolean; total?: number | null; derived?: boolean } = {},
): ProvenancedMetric {
  if (value === null || !Number.isFinite(value)) return unavailableMetric()
  const provenance: DataProvenance = options.derived ? 'DERIVED' : 'DEMO'
  return {
    value,
    ...(options.includeTotal ? { total: options.total ?? value } : {}),
    ...(options.derived ? { derived: true } : {}),
    status: provenance,
    provenance,
    origin: 'DEMO',
    source: 'demo-dataset',
    provider: null,
    verifiedAt: null,
    coverage: true,
    sampleSize,
    unavailableReason: null,
  }
}

function deriveRecord(matches: Match[], teamId: string): ScoreRecord {
  let played = 0
  let won = 0
  let drawn = 0
  let lost = 0
  let goalsFor = 0
  let goalsAgainst = 0

  for (const match of matches) {
    if (!isFinishedMatch(match)) continue
    const score = teamScore(match, teamId)
    if (!score) continue
    played += 1
    goalsFor += score.goalsFor
    goalsAgainst += score.goalsAgainst
    if (score.goalsFor > score.goalsAgainst) won += 1
    else if (score.goalsFor < score.goalsAgainst) lost += 1
    else drawn += 1
  }

  return {
    played,
    won,
    drawn,
    lost,
    points: won * 3 + drawn,
    goalsFor,
    goalsAgainst,
    goalDifference: goalsFor - goalsAgainst,
    goalsPerMatch: played > 0 ? goalsFor / played : null,
  }
}

function seasonMetric(
  value: number | null,
  provenance: DataProvenance,
  origin: DataOrigin | null,
  sampleSize: number,
): ProvenancedMetric {
  if (value === null || !Number.isFinite(value)) return unavailableMetric()
  return {
    value,
    status: provenance,
    provenance,
    origin,
    source: 'team-matches',
    provider: null,
    verifiedAt: null,
    coverage: true,
    sampleSize,
    unavailableReason: null,
  }
}

function seasonFromRecord(record: ScoreRecord, source: SeasonSource, matches: Match[], teamId: string, position: ProvenancedMetric): SeasonOverview {
  const origin = originForMatches(matches)
  const metric = (value: number | null) => seasonMetric(value, 'DERIVED', origin.origin, origin.sampleSize)
  return {
    source,
    played: metric(record.played),
    won: metric(record.won),
    drawn: metric(record.drawn),
    lost: metric(record.lost),
    points: metric(record.points),
    goalsFor: metric(record.goalsFor),
    goalsAgainst: metric(record.goalsAgainst),
    goalDifference: metric(record.goalDifference),
    goalsPerMatch: record.goalsPerMatch === null ? unavailableMetric() : metric(record.goalsPerMatch),
    position,
  }
}

function unavailableSeason(position: ProvenancedMetric): SeasonOverview {
  const unavailable = unavailableMetric()
  return {
    source: 'UNAVAILABLE',
    played: unavailable,
    won: unavailable,
    drawn: unavailable,
    lost: unavailable,
    points: unavailable,
    goalsFor: unavailable,
    goalsAgainst: unavailable,
    goalDifference: unavailable,
    goalsPerMatch: unavailable,
    position,
  }
}

function deriveSeasonOverview(
  teamMatches: Match[],
  teamId: string,
  standing: StandingRow | undefined,
): SeasonOverview {
  const matchesForTeam = teamMatches.filter((match) => matchSide(match, teamId) !== null)
  const finished = matchesForTeam.filter((match) => isFinishedMatch(match) && teamScore(match, teamId) !== null)
  const realMatches = matchesForTeam.filter((match) => getMatchOrigin(match) === 'REAL')
  const position = standing
    ? demoMetric(standing.position, standing.played)
    : unavailableMetric()

  // A provider-backed team must never be presented with demo standings as its
  // season totals. If no provider match has finished yet, the section is
  // unavailable until a confirmed result exists.
  if (realMatches.length > 0) {
    const realFinished = finished.filter((match) => getMatchOrigin(match) === 'REAL')
    if (realFinished.length === 0) return unavailableSeason(position)
    return seasonFromRecord(deriveRecord(realFinished, teamId), 'REAL_MATCHES', realFinished, teamId, position)
  }

  if (standing) {
    const sampleSize = standing.played
    const verified = standing.source === 'VERIFIED'
    const storedProvenance: DataProvenance = verified ? 'REAL' : 'DEMO'
    const storedOrigin: DataOrigin = verified ? 'REAL' : 'DEMO'
    const storedMetric = (value: number | null) =>
      seasonMetric(value, storedProvenance, storedOrigin, sampleSize)
    const goalsPerMatch =
      standing.played > 0
        ? seasonMetric(standing.goalsFor / standing.played, 'DERIVED', storedOrigin, sampleSize)
        : unavailableMetric()
    return {
      source: verified ? 'STORED_STANDINGS_VERIFIED' : 'STORED_STANDINGS_DEMO',
      played: storedMetric(standing.played),
      won: storedMetric(standing.won),
      drawn: storedMetric(standing.drawn),
      lost: storedMetric(standing.lost),
      points: storedMetric(standing.points),
      goalsFor: storedMetric(standing.goalsFor),
      goalsAgainst: storedMetric(standing.goalsAgainst),
      goalDifference: seasonMetric(standing.goalsFor - standing.goalsAgainst, 'DERIVED', storedOrigin, sampleSize),
      goalsPerMatch,
      position: storedMetric(standing.position),
    }
  }

  if (finished.length > 0) {
    return seasonFromRecord(deriveRecord(finished, teamId), 'DEMO_MATCHES', finished, teamId, position)
  }

  return unavailableSeason(position)
}

function metricFromEntries(entries: Array<{ match: Match; value: number }>, options: { includeTotal?: boolean } = {}): ProvenancedMetric {
  if (entries.length === 0) return unavailableMetric()
  const total = entries.reduce((sum, entry) => sum + entry.value, 0)
  const average = total / entries.length
  return derivedMetric(average, entries.map((entry) => entry.match), {
    includeTotal: options.includeTotal,
    total,
  })
}

function entriesForStat(
  matches: Match[],
  teamId: string,
  getter: (stats: MatchStats, side: 'home' | 'away') => number,
  options: { requirePositivePair?: boolean } = {},
): Array<{ match: Match; value: number }> {
  const entries: Array<{ match: Match; value: number }> = []
  for (const match of matches) {
    const side = matchSide(match, teamId)
    if (!side || !match.stats) continue
    if (options.requirePositivePair) {
      const pair = match.stats.possession
      if (!Array.isArray(pair) || pair[0] + pair[1] <= 0) continue
    }
    const value = getter(match.stats, side)
    if (Number.isFinite(value) && value >= 0) entries.push({ match, value })
  }
  return entries
}

function deriveAttack(teamMatches: Match[], teamId: string): AttackAnalytics {
  const statsMatches = teamMatches.filter(
    (match) => isFinishedMatch(match) && hasValidMatchStats(match) && matchSide(match, teamId) !== null,
  )
  const sectionOrigin = originForMatches(statsMatches)
  const shots = metricFromEntries(entriesForStat(statsMatches, teamId, (stats, side) => stats.shots[side === 'home' ? 0 : 1]), { includeTotal: true })
  const shotsOnTarget = metricFromEntries(entriesForStat(statsMatches, teamId, (stats, side) => stats.shotsOnTarget[side === 'home' ? 0 : 1]), { includeTotal: true })
  const possession = metricFromEntries(
    entriesForStat(statsMatches, teamId, (stats, side) => stats.possession[side === 'home' ? 0 : 1], { requirePositivePair: true }),
  )
  const corners = metricFromEntries(entriesForStat(statsMatches, teamId, (stats, side) => stats.corners[side === 'home' ? 0 : 1]), { includeTotal: true })
  const offsides = metricFromEntries(entriesForStat(statsMatches, teamId, (stats, side) => stats.offsides[side === 'home' ? 0 : 1]), { includeTotal: true })
  const xG = metricFromEntries(entriesForStat(statsMatches, teamId, (stats, side) => stats.xG[side === 'home' ? 0 : 1]), { includeTotal: true })

  return {
    ...sectionOrigin,
    shots,
    shotsOnTarget,
    possession,
    corners,
    offsides,
    xG,
    passAccuracy: unavailableMetric(),
  }
}

function deriveDefense(teamMatches: Match[], teamId: string): DefenseAnalytics {
  const statsMatches = teamMatches.filter(
    (match) => isFinishedMatch(match) && hasValidMatchStats(match) && matchSide(match, teamId) !== null,
  )
  const finishedWithScores = teamMatches.filter(
    (match) => isFinishedMatch(match) && teamScore(match, teamId) !== null,
  )
  const sectionOrigin = originForMatches(statsMatches)

  const scoreEntries = finishedWithScores
    .map((match) => ({ match, score: teamScore(match, teamId) }))
    .filter((entry): entry is { match: Match; score: { goalsFor: number; goalsAgainst: number } } => entry.score !== null)
  const cleanEntries = scoreEntries.filter((entry) => entry.score.goalsAgainst === 0)
  const cleanOrigin = originForMatches(finishedWithScores)

  const cleanSheets =
    finishedWithScores.length > 0
      ? {
          value: cleanEntries.length,
          total: cleanEntries.length,
          status: cleanOrigin.provenance,
          provenance: cleanOrigin.provenance,
          origin: cleanOrigin.origin,
          source: 'team-matches',
          provider: null,
          verifiedAt: null,
          coverage: true,
          sampleSize: finishedWithScores.length,
          unavailableReason: null,
        }
      : unavailableMetric()

  const goalsConceded =
    scoreEntries.length > 0
      ? derivedMetric(
          scoreEntries.reduce((sum, entry) => sum + entry.score.goalsAgainst, 0) / scoreEntries.length,
          scoreEntries.map((entry) => entry.match),
          {
            includeTotal: true,
            total: scoreEntries.reduce((sum, entry) => sum + entry.score.goalsAgainst, 0),
          },
        )
      : unavailableMetric()

  const fouls = metricFromEntries(entriesForStat(statsMatches, teamId, (stats, side) => stats.fouls[side === 'home' ? 0 : 1]), { includeTotal: true })
  const yellowCards = metricFromEntries(entriesForStat(statsMatches, teamId, (stats, side) => stats.yellowCards[side === 'home' ? 0 : 1]), { includeTotal: true })
  const redCards = metricFromEntries(entriesForStat(statsMatches, teamId, (stats, side) => stats.redCards[side === 'home' ? 0 : 1]), { includeTotal: true })

  return {
    ...sectionOrigin,
    cleanSheets,
    goalsConceded,
    fouls,
    yellowCards,
    redCards,
    tackles: unavailableMetric(),
    interceptions: unavailableMetric(),
    duelsWon: unavailableMetric(),
  }
}

function deriveVenueSplit(teamMatches: Match[], teamId: string, venue: 'home' | 'away'): VenueSplit {
  const venueMatches = teamMatches.filter(
    (match) =>
      isFinishedMatch(match) &&
      teamScore(match, teamId) !== null &&
      matchSide(match, teamId) === venue,
  )
  if (venueMatches.length === 0) {
    return {
      venue,
      available: false,
      played: null,
      won: null,
      drawn: null,
      lost: null,
      points: null,
      goalsFor: null,
      goalsAgainst: null,
      pointsPerMatch: null,
      provenance: 'UNAVAILABLE',
      origin: null,
      sampleSize: 0,
    }
  }
  const record = deriveRecord(venueMatches, teamId)
  const origin = originForMatches(venueMatches)
  return {
    venue,
    available: true,
    played: record.played,
    won: record.won,
    drawn: record.drawn,
    lost: record.lost,
    points: record.points,
    goalsFor: record.goalsFor,
    goalsAgainst: record.goalsAgainst,
    pointsPerMatch: record.played > 0 ? record.points / record.played : null,
    provenance: origin.provenance,
    origin: origin.origin,
    sampleSize: venueMatches.length,
  }
}

function deriveTeamForm(team: Team, teamMatches: Match[]): TeamFormAnalytics {
  const finished = teamMatches
    .filter((match) => isFinishedMatch(match) && teamScore(match, team.id) !== null && matchSide(match, team.id) !== null)
    .sort((a, b) => {
      const timeA = Date.parse(a.kickoff)
      const timeB = Date.parse(b.kickoff)
      const safeA = Number.isFinite(timeA) ? timeA : 0
      const safeB = Number.isFinite(timeB) ? timeB : 0
      return safeB - safeA || b.id.localeCompare(a.id)
    })
  const realFinished = finished.filter((match) => getMatchOrigin(match) === 'REAL')
  // A verified stored form (from the real 2026/27 league table) must not be replaced
  // by demo match results; only confirmed provider matches take precedence over it.
  const formMatches = team.formSource === 'VERIFIED'
    ? realFinished
    : finished

  if (formMatches.length > 0) {
    const selected = formMatches.slice(0, 5)
    const matches: FormMatchSummary[] = selected.map((match) => {
      const score = teamScore(match, team.id)!
      const side = matchSide(match, team.id)!
      return {
        matchId: match.id,
        kickoff: match.kickoff,
        opponentId: side === 'home' ? match.awayTeamId : match.homeTeamId,
        venue: side,
        result: score.goalsFor > score.goalsAgainst ? 'W' : score.goalsFor < score.goalsAgainst ? 'L' : 'D',
        goalsFor: score.goalsFor,
        goalsAgainst: score.goalsAgainst,
        origin: getMatchOrigin(match),
      }
    })
    const origin = originForMatches(selected)
    return {
      source: 'MATCHES',
      matches,
      storedForm: [],
      insufficientForFive: matches.length < 5,
      provenance: origin.provenance,
      origin: origin.origin,
      sampleSize: matches.length,
    }
  }

  if (team.formSource === 'VERIFIED' && team.form.length > 0) {
    return {
      source: 'STORED_FORM',
      matches: [],
      storedForm: [...team.form],
      insufficientForFive: false,
      provenance: 'REAL',
      origin: 'REAL',
      sampleSize: team.form.length,
    }
  }

  if (teamMatches.some((match) => getMatchOrigin(match) === 'REAL')) {
    // Do not fall back to seeded demo form for a provider-backed team.
    return {
      source: 'UNAVAILABLE',
      matches: [],
      storedForm: [],
      insufficientForFive: true,
      provenance: 'UNAVAILABLE',
      origin: null,
      sampleSize: 0,
    }
  }

  if (team.form.length > 0) {
    return {
      source: 'STORED_FORM',
      matches: [],
      storedForm: [...team.form],
      insufficientForFive: false,
      provenance: 'DEMO',
      origin: 'DEMO',
      sampleSize: team.form.length,
    }
  }

  return {
    source: 'UNAVAILABLE',
    matches: [],
    storedForm: [],
    insufficientForFive: true,
    provenance: 'UNAVAILABLE',
    origin: null,
    sampleSize: 0,
  }
}

type StatKey = keyof Player['stats']

function playerHasStat(player: Player, key: StatKey): boolean {
  if (player.statCoverage && player.statCoverage[key] === false) return false
  return Number.isFinite(player.stats[key])
}

function storedPlayerMetric(
  player: Player,
  key: StatKey,
  options: { derived?: boolean; value?: number } = {},
): ProvenancedMetric {
  if (!playerHasStat(player, key) && options.value === undefined) return unavailableMetric()
  const value = options.value ?? player.stats[key]
  if (!Number.isFinite(value)) return unavailableMetric()
  const verified = player.dataSource === 'VERIFIED'
  const status: DataProvenance = options.derived ? 'DERIVED' : verified ? 'REAL' : 'DEMO'
  return {
    value,
    ...(options.derived ? { derived: true } : {}),
    status,
    provenance: status,
    origin: verified ? 'REAL' : 'DEMO',
    source: verified ? 'verified-local-dataset' : 'demo-dataset',
    provider: null,
    verifiedAt: player.verifiedAt ?? null,
    coverage: true,
    sampleSize: Math.max(0, player.stats.apps),
    unavailableReason: null,
  }
}

function deriveSquadAnalytics(squadPlayers: Player[]): SquadAnalytics {
  const sorted = [...squadPlayers].sort((a, b) => {
    const contributionA = (playerHasStat(a, 'goals') ? a.stats.goals : 0) + (playerHasStat(a, 'assists') ? a.stats.assists : 0)
    const contributionB = (playerHasStat(b, 'goals') ? b.stats.goals : 0) + (playerHasStat(b, 'assists') ? b.stats.assists : 0)
    return contributionB - contributionA || b.stats.rating - a.stats.rating
  })
  if (sorted.length === 0) {
    return {
      players: [],
      totalPlayers: 0,
      totalGoals: null,
      totalAssists: null,
      totalMinutes: null,
      averageRating: null,
      provenance: 'UNAVAILABLE',
      origin: null,
      sampleSize: 0,
    }
  }

  const sumCovered = (key: StatKey): number | null => {
    const covered = sorted.filter((player) => playerHasStat(player, key))
    if (covered.length === 0) return null
    return covered.reduce((sum, player) => sum + player.stats[key], 0)
  }
  const totalGoals = sumCovered('goals')
  const totalAssists = sumCovered('assists')
  const totalMinutes = sumCovered('minutes')
  const rated = sorted.filter((player) => playerHasStat(player, 'rating'))
  const averageRating =
    rated.length > 0 ? rated.reduce((sum, player) => sum + player.stats.rating, 0) / rated.length : null

  const players: PlayerAnalytics[] = sorted.map((player) => {
    const stats = player.stats
    const goals = storedPlayerMetric(player, 'goals')
    const assists = storedPlayerMetric(player, 'assists')
    const goalsCovered = playerHasStat(player, 'goals')
    const assistsCovered = playerHasStat(player, 'assists')
    const contributionValue = goalsCovered && assistsCovered ? stats.goals + stats.assists : null
    const contribution =
      contributionValue === null
        ? unavailableMetric()
        : {
            ...storedPlayerMetric(player, 'goals', { value: contributionValue, derived: true }),
            sampleSize: Math.max(0, stats.apps),
          }
    const minutesCovered = playerHasStat(player, 'minutes')
    const per90 =
      goalsCovered && assistsCovered && minutesCovered && stats.minutes > 0
        ? storedPlayerMetric(player, 'minutes', {
            value: contributionValue! / (stats.minutes / 90),
            derived: true,
          })
        : unavailableMetric()
    const goalShare =
      goalsCovered && totalGoals !== null && totalGoals > 0
        ? storedPlayerMetric(player, 'goals', { value: stats.goals / totalGoals, derived: true })
        : unavailableMetric()
    const assistShare =
      assistsCovered && totalAssists !== null && totalAssists > 0
        ? storedPlayerMetric(player, 'assists', { value: stats.assists / totalAssists, derived: true })
        : unavailableMetric()
    return {
      player,
      goals,
      assists,
      minutes: storedPlayerMetric(player, 'minutes'),
      rating: storedPlayerMetric(player, 'rating'),
      apps: storedPlayerMetric(player, 'apps'),
      contribution,
      contributionPer90: per90,
      goalShare,
      assistShare,
      provenance: player.dataSource === 'VERIFIED' ? 'REAL' : 'DEMO',
      origin: player.dataSource === 'VERIFIED' ? 'REAL' : 'DEMO',
      sampleSize: stats.apps,
    }
  })

  const verifiedCount = sorted.filter((player) => player.dataSource === 'VERIFIED').length
  const provenance: DataProvenance =
    verifiedCount === sorted.length ? 'REAL' : verifiedCount > 0 ? 'DERIVED' : 'DEMO'
  const origin: DataOrigin =
    verifiedCount === sorted.length ? 'REAL' : verifiedCount > 0 ? 'MIXED' : 'DEMO'

  return {
    players,
    totalPlayers: sorted.length,
    totalGoals,
    totalAssists,
    totalMinutes,
    averageRating,
    provenance,
    origin,
    sampleSize: sorted.length,
  }
}

export function buildTeamAnalytics(
  team: Team,
  allMatches: Match[],
  standing: StandingRow | undefined,
  squadPlayers: Player[],
): TeamAnalytics {
  const teamMatches = allMatches.filter((match) => matchSide(match, team.id) !== null)
  return {
    teamId: team.id,
    hasProviderMatches: teamMatches.some((match) => getMatchOrigin(match) === 'REAL'),
    seasonOverview: deriveSeasonOverview(teamMatches, team.id, standing),
    attack: deriveAttack(teamMatches, team.id),
    defense: deriveDefense(teamMatches, team.id),
    homeAway: {
      home: deriveVenueSplit(teamMatches, team.id, 'home'),
      away: deriveVenueSplit(teamMatches, team.id, 'away'),
    },
    form: deriveTeamForm(team, teamMatches),
    squad: deriveSquadAnalytics(squadPlayers),
    positionTrend: { provenance: 'UNAVAILABLE', origin: null, sampleSize: 0 },
  }
}
