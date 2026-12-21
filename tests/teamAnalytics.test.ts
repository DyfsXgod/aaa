import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildTeamAnalytics,
  getMatchOrigin,
  hasValidMatchStats,
} from '../src/lib/teamAnalytics.ts'
import type { Match, MatchStats, Player, StandingRow, Team } from '../src/types.ts'

const emptyStats: MatchStats = {
  possession: [50, 50],
  shots: [0, 0],
  shotsOnTarget: [0, 0],
  corners: [0, 0],
  fouls: [0, 0],
  offsides: [0, 0],
  yellowCards: [0, 0],
  redCards: [0, 0],
  xG: [0, 0],
}

const validStats: MatchStats = {
  possession: [60, 40],
  shots: [14, 8],
  shotsOnTarget: [6, 3],
  corners: [5, 2],
  fouls: [9, 11],
  offsides: [2, 1],
  yellowCards: [1, 2],
  redCards: [0, 0],
  xG: [1.8, 0.9],
}

function makeMatch(overrides: Partial<Match> & Pick<Match, 'id' | 'homeTeamId' | 'awayTeamId'>): Match {
  return {
    leagueId: 'league-1',
    status: 'finished',
    dateLabel: 'Today',
    time: '12:00',
    kickoff: '2026-01-01T12:00:00Z',
    venue: 'Stadium',
    homeScore: 0,
    awayScore: 0,
    events: [],
    stats: emptyStats,
    provider: null,
    ...overrides,
  }
}

function makeTeam(overrides: Partial<Team> = {}): Team {
  return {
    id: 'team-a',
    name: 'Team A',
    shortName: 'A',
    code: 'TMA',
    leagueId: 'league-1',
    city: 'City',
    stadium: 'Stadium',
    founded: 1900,
    coach: 'Coach',
    colors: { primary: '#000000', secondary: '#111111', accent: '#ffffff' },
    form: ['W', 'D', 'L', 'W', 'D'],
    ...overrides,
  }
}

function makeStanding(overrides: Partial<StandingRow> = {}): StandingRow {
  return {
    teamId: 'team-a',
    position: 3,
    played: 14,
    won: 8,
    drawn: 3,
    lost: 3,
    goalsFor: 25,
    goalsAgainst: 15,
    points: 27,
    form: ['W', 'D', 'L', 'W', 'D'],
    ...overrides,
  }
}

function makePlayer(id: string, stats: Partial<Player['stats']>): Player {
  return {
    id,
    name: `Player ${id}`,
    shortName: `P${id}`,
    teamId: 'team-a',
    position: 'FW',
    nationality: 'England',
    countryCode: 'ENG',
    age: 24,
    height: 180,
    foot: 'Right',
    number: 9,
    stats: {
      apps: 10,
      goals: 0,
      assists: 0,
      rating: 7,
      minutes: 900,
      yellowCards: 0,
      redCards: 0,
      xG: 0,
      ...stats,
    },
  }
}

test('match origin is REAL only for a non-empty provider and stats validation rejects zero fallback', () => {
  assert.equal(getMatchOrigin(makeMatch({ id: 'm1', homeTeamId: 'a', awayTeamId: 'b', provider: 'api-football' })), 'REAL')
  assert.equal(getMatchOrigin(makeMatch({ id: 'm2', homeTeamId: 'a', awayTeamId: 'b', provider: 'pitchapi' })), 'REAL')
  assert.equal(getMatchOrigin(makeMatch({ id: 'm3', homeTeamId: 'a', awayTeamId: 'b', provider: null })), 'DEMO')
  assert.equal(getMatchOrigin(makeMatch({ id: 'm4', homeTeamId: 'a', awayTeamId: 'b', provider: '   ' })), 'DEMO')

  assert.equal(hasValidMatchStats(makeMatch({ id: 's1', homeTeamId: 'a', awayTeamId: 'b', stats: emptyStats })), false)
  assert.equal(hasValidMatchStats(makeMatch({ id: 's2', homeTeamId: 'a', awayTeamId: 'b', status: 'scheduled', stats: validStats })), false)
  assert.equal(hasValidMatchStats(makeMatch({ id: 's3', homeTeamId: 'a', awayTeamId: 'b', stats: validStats })), true)
})

test('season overview uses only finished matches with valid scores and handles home and away scores', () => {
  const team = makeTeam()
  const matches: Match[] = [
    makeMatch({ id: 'm1', homeTeamId: team.id, awayTeamId: 'b', homeScore: 2, awayScore: 1, kickoff: '2026-01-01T12:00:00Z' }),
    makeMatch({ id: 'm2', homeTeamId: 'b', awayTeamId: team.id, homeScore: 0, awayScore: 0, kickoff: '2026-01-08T12:00:00Z' }),
    makeMatch({ id: 'm3', homeTeamId: 'b', awayTeamId: team.id, homeScore: 3, awayScore: 1, kickoff: '2026-01-15T12:00:00Z' }),
    makeMatch({ id: 'm4', homeTeamId: team.id, awayTeamId: 'b', status: 'scheduled', homeScore: 5, awayScore: 0 }),
    makeMatch({ id: 'm5', homeTeamId: team.id, awayTeamId: 'b', status: 'live', homeScore: 1, awayScore: 0 }),
    makeMatch({ id: 'm6', homeTeamId: team.id, awayTeamId: 'b', status: 'halftime', homeScore: 0, awayScore: 0 }),
    makeMatch({ id: 'm7', homeTeamId: team.id, awayTeamId: 'b', homeScore: Number.NaN, awayScore: 1 }),
    makeMatch({ id: 'm8', homeTeamId: 'b', awayTeamId: 'b', homeScore: 1, awayScore: 0 }),
  ]

  const analytics = buildTeamAnalytics(team, matches, undefined, [])
  const season = analytics.seasonOverview
  assert.equal(season.source, 'DEMO_MATCHES')
  assert.equal(season.played.value, 3)
  assert.equal(season.won.value, 1)
  assert.equal(season.drawn.value, 1)
  assert.equal(season.lost.value, 1)
  assert.equal(season.points.value, 4)
  assert.equal(season.goalsFor.value, 3)
  assert.equal(season.goalsAgainst.value, 4)
  assert.equal(season.goalDifference.value, -1)
  assert.equal(season.goalsPerMatch.value, 1)
  assert.equal(season.played.provenance, 'DERIVED')
  assert.equal(season.played.origin, 'DEMO')
  assert.equal(season.position.provenance, 'UNAVAILABLE')
})

test('provider season derives from real finished matches and never falls back to stored demo standings', () => {
  const team = makeTeam()
  const standing = makeStanding({ played: 14, points: 27 })
  const matches: Match[] = [
    makeMatch({
      id: 'r1',
      homeTeamId: team.id,
      awayTeamId: 'b',
      homeScore: 2,
      awayScore: 0,
      provider: 'api-football',
    }),
    makeMatch({
      id: 'r2',
      homeTeamId: 'b',
      awayTeamId: team.id,
      homeScore: 1,
      awayScore: 1,
      provider: 'pitchapi',
    }),
  ]

  const analytics = buildTeamAnalytics(team, matches, standing, [])
  const season = analytics.seasonOverview
  assert.equal(season.source, 'REAL_MATCHES')
  assert.equal(season.played.value, 2)
  assert.equal(season.points.value, 4)
  assert.equal(season.played.provenance, 'DERIVED')
  assert.equal(season.played.origin, 'REAL')
  assert.equal(season.position.value, 3)
  assert.equal(season.position.provenance, 'DEMO')
  assert.equal(analytics.hasProviderMatches, true)
})

test('provider team without finished matches is UNAVAILABLE instead of showing demo standings or demo form', () => {
  const team = makeTeam({ form: ['W', 'W', 'W', 'W', 'W'] })
  const standing = makeStanding()
  const matches: Match[] = [
    makeMatch({
      id: 'r1',
      homeTeamId: team.id,
      awayTeamId: 'b',
      status: 'scheduled',
      provider: 'pitchapi',
    }),
  ]

  const analytics = buildTeamAnalytics(team, matches, standing, [])
  assert.equal(analytics.seasonOverview.source, 'UNAVAILABLE')
  assert.equal(analytics.seasonOverview.played.value, null)
  assert.equal(analytics.seasonOverview.played.provenance, 'UNAVAILABLE')
  assert.equal(analytics.form.source, 'UNAVAILABLE')
  assert.equal(analytics.form.storedForm.length, 0)
  assert.equal(analytics.form.provenance, 'UNAVAILABLE')
})

test('demo standings are explicitly DEMO and derived values inherit DEMO origin', () => {
  const team = makeTeam()
  const standing = makeStanding({ played: 14, goalsFor: 25, goalsAgainst: 15 })
  const analytics = buildTeamAnalytics(team, [], standing, [])
  const season = analytics.seasonOverview
  assert.equal(season.source, 'STORED_STANDINGS_DEMO')
  assert.equal(season.played.value, 14)
  assert.equal(season.played.provenance, 'DEMO')
  assert.equal(season.played.origin, 'DEMO')
  assert.equal(season.goalsPerMatch.value, 25 / 14)
  assert.equal(season.goalsPerMatch.provenance, 'DERIVED')
  assert.equal(season.goalsPerMatch.origin, 'DEMO')
  assert.equal(season.goalDifference.value, 10)
  assert.equal(season.goalDifference.provenance, 'DERIVED')
  assert.equal(season.goalDifference.origin, 'DEMO')
})

test('attack and defense exclude missing or zero-fallback stats and do not divide by zero', () => {
  const team = makeTeam()
  const missingStatsMatch = makeMatch({
    id: 'm1',
    homeTeamId: team.id,
    awayTeamId: 'b',
    homeScore: 1,
    awayScore: 0,
    stats: emptyStats,
  })
  const validMatch = makeMatch({
    id: 'm2',
    homeTeamId: team.id,
    awayTeamId: 'b',
    homeScore: 2,
    awayScore: 1,
    stats: validStats,
  })

  const analytics = buildTeamAnalytics(team, [missingStatsMatch, validMatch], undefined, [])
  assert.equal(analytics.attack.sampleSize, 1)
  assert.equal(analytics.attack.shots.value, 14)
  assert.equal(analytics.attack.shotsOnTarget.value, 6)
  assert.equal(analytics.attack.possession.value, 60)
  assert.equal(analytics.attack.corners.value, 5)
  assert.equal(analytics.attack.offsides.value, 2)
  assert.equal(analytics.attack.xG.value, 1.8)
  assert.equal(analytics.attack.passAccuracy.provenance, 'UNAVAILABLE')
  assert.equal(analytics.attack.passAccuracy.value, null)
  assert.equal(analytics.attack.shots.provenance, 'DERIVED')
  assert.equal(analytics.attack.shots.origin, 'DEMO')

  assert.equal(analytics.defense.cleanSheets.value, 1)
  assert.equal(analytics.defense.cleanSheets.sampleSize, 2)
  assert.equal(analytics.defense.goalsConceded.value, 0.5)
  assert.equal(analytics.defense.fouls.value, 9)
  assert.equal(analytics.defense.yellowCards.value, 1)
  assert.equal(analytics.defense.redCards.value, 0)
  assert.equal(analytics.defense.tackles.provenance, 'UNAVAILABLE')
  assert.equal(analytics.defense.interceptions.provenance, 'UNAVAILABLE')
  assert.equal(analytics.defense.duelsWon.provenance, 'UNAVAILABLE')

  const noStats = buildTeamAnalytics(team, [missingStatsMatch], undefined, [])
  assert.equal(noStats.attack.shots.value, null)
  assert.equal(noStats.attack.shots.provenance, 'UNAVAILABLE')
  assert.equal(noStats.attack.sampleSize, 0)
  assert.equal(noStats.defense.fouls.value, null)
  assert.equal(noStats.defense.cleanSheets.value, 1)
})

test('possession metric is excluded when the possession pair is zero and missing scores are ignored', () => {
  const team = makeTeam()
  const match = makeMatch({
    id: 'm1',
    homeTeamId: team.id,
    awayTeamId: 'b',
    homeScore: 1,
    awayScore: 0,
    stats: { ...validStats, possession: [0, 0] },
  })
  const analytics = buildTeamAnalytics(team, [match], undefined, [])
  assert.equal(analytics.attack.possession.value, null)
  assert.equal(analytics.attack.possession.provenance, 'UNAVAILABLE')
  assert.equal(analytics.attack.shots.value, 14)
})

test('home and away splits use the correct venue and return UNAVAILABLE when a venue has no finished matches', () => {
  const team = makeTeam()
  const matches: Match[] = [
    makeMatch({ id: 'm1', homeTeamId: team.id, awayTeamId: 'b', homeScore: 2, awayScore: 1 }),
    makeMatch({ id: 'm2', homeTeamId: team.id, awayTeamId: 'b', status: 'scheduled', homeScore: 4, awayScore: 0 }),
  ]
  const homeOnly = buildTeamAnalytics(team, matches, undefined, [])
  assert.equal(homeOnly.homeAway.home.available, true)
  assert.equal(homeOnly.homeAway.home.played, 1)
  assert.equal(homeOnly.homeAway.home.won, 1)
  assert.equal(homeOnly.homeAway.home.points, 3)
  assert.equal(homeOnly.homeAway.home.goalsFor, 2)
  assert.equal(homeOnly.homeAway.home.goalsAgainst, 1)
  assert.equal(homeOnly.homeAway.home.pointsPerMatch, 3)
  assert.equal(homeOnly.homeAway.home.provenance, 'DERIVED')
  assert.equal(homeOnly.homeAway.away.available, false)
  assert.equal(homeOnly.homeAway.away.played, null)
  assert.equal(homeOnly.homeAway.away.won, null)
  assert.equal(homeOnly.homeAway.away.pointsPerMatch, null)
  assert.equal(homeOnly.homeAway.away.provenance, 'UNAVAILABLE')

  const withAway = buildTeamAnalytics(
    team,
    [
      ...matches,
      makeMatch({ id: 'm3', homeTeamId: 'b', awayTeamId: team.id, homeScore: 1, awayScore: 0 }),
    ],
    undefined,
    [],
  )
  assert.equal(withAway.homeAway.away.available, true)
  assert.equal(withAway.homeAway.away.played, 1)
  assert.equal(withAway.homeAway.away.lost, 1)
  assert.equal(withAway.homeAway.away.points, 0)
  assert.equal(withAway.homeAway.away.goalsFor, 0)
  assert.equal(withAway.homeAway.away.goalsAgainst, 1)
})

test('team form sorts finished matches by kickoff, limits to five and labels stored form as DEMO', () => {
  const team = makeTeam()
  const matches: Match[] = Array.from({ length: 6 }, (_, index) =>
    makeMatch({
      id: `m${index + 1}`,
      homeTeamId: team.id,
      awayTeamId: 'b',
      homeScore: index % 3 === 0 ? 2 : 1,
      awayScore: 1,
      kickoff: `2026-01-${String(index + 1).padStart(2, '0')}T12:00:00Z`,
    }),
  )
  const analytics = buildTeamAnalytics(team, matches, undefined, [])
  assert.equal(analytics.form.source, 'MATCHES')
  assert.equal(analytics.form.sampleSize, 5)
  assert.equal(analytics.form.insufficientForFive, false)
  assert.deepEqual(
    analytics.form.matches.map((match) => match.matchId),
    ['m6', 'm5', 'm4', 'm3', 'm2'],
  )
  assert.equal(analytics.form.provenance, 'DERIVED')
  assert.equal(analytics.form.origin, 'DEMO')

  const twoMatches = buildTeamAnalytics(team, matches.slice(0, 2), undefined, [])
  assert.equal(twoMatches.form.sampleSize, 2)
  assert.equal(twoMatches.form.insufficientForFive, true)

  const stored = buildTeamAnalytics(team, [], undefined, [])
  assert.equal(stored.form.source, 'STORED_FORM')
  assert.equal(stored.form.provenance, 'DEMO')
  assert.equal(stored.form.origin, 'DEMO')
  assert.deepEqual(stored.form.storedForm, team.form)
})

test('squad analytics keeps DEMO provenance and derived contribution metrics handle zero minutes and zero goals', () => {
  const team = makeTeam()
  const players = [
    makePlayer('a', { goals: 4, assists: 2, minutes: 900, rating: 7.8 }),
    makePlayer('b', { goals: 1, assists: 0, minutes: 0, rating: 6.8 }),
  ]
  const analytics = buildTeamAnalytics(team, [], undefined, players)
  assert.equal(analytics.squad.provenance, 'DEMO')
  assert.equal(analytics.squad.origin, 'DEMO')
  assert.equal(analytics.squad.totalPlayers, 2)
  assert.equal(analytics.squad.totalGoals, 5)
  assert.equal(analytics.squad.totalAssists, 2)
  assert.equal(analytics.squad.totalMinutes, 900)
  assert.equal(analytics.squad.players[0].player.id, 'a')
  assert.equal(analytics.squad.players[0].goals.provenance, 'DEMO')
  assert.equal(analytics.squad.players[0].contribution.value, 6)
  assert.equal(analytics.squad.players[0].contribution.provenance, 'DERIVED')
  assert.equal(analytics.squad.players[0].contribution.origin, 'DEMO')
  assert.equal(analytics.squad.players[0].contributionPer90.value, 0.6)
  assert.equal(analytics.squad.players[0].goalShare.value, 0.8)
  assert.equal(analytics.squad.players[0].assistShare.value, 1)
  assert.equal(analytics.squad.players[1].contributionPer90.provenance, 'UNAVAILABLE')
  assert.equal(analytics.squad.players[1].contributionPer90.value, null)

  const noGoals = buildTeamAnalytics(
    team,
    [],
    undefined,
    [makePlayer('c', { goals: 0, assists: 0, minutes: 450, rating: 7 })],
  )
  assert.equal(noGoals.squad.totalGoals, 0)
  assert.equal(noGoals.squad.players[0].goalShare.provenance, 'UNAVAILABLE')
  assert.equal(noGoals.squad.players[0].assistShare.provenance, 'UNAVAILABLE')
  assert.equal(noGoals.squad.players[0].contributionPer90.value, 0)
})

test('mixed match origins produce DERIVED metrics with MIXED origin', () => {
  const team = makeTeam()
  const matches: Match[] = [
    makeMatch({ id: 'm1', homeTeamId: team.id, awayTeamId: 'b', stats: validStats, provider: null }),
    makeMatch({ id: 'm2', homeTeamId: team.id, awayTeamId: 'b', stats: validStats, provider: 'api-football' }),
  ]
  const analytics = buildTeamAnalytics(team, matches, undefined, [])
  assert.equal(analytics.attack.provenance, 'DERIVED')
  assert.equal(analytics.attack.origin, 'MIXED')
  assert.equal(analytics.attack.shots.sampleSize, 2)
  assert.equal(analytics.form.origin, 'MIXED')
})

test('verified standings and stored form keep REAL provenance instead of being labelled demo', () => {
  const team = makeTeam({ formSource: 'VERIFIED', form: ['W', 'D', 'W', 'W', 'L'] })
  const standing = makeStanding({
    teamId: team.id,
    position: 1,
    played: 16,
    won: 11,
    drawn: 4,
    lost: 1,
    goalsFor: 28,
    goalsAgainst: 14,
    points: 37,
    form: ['W', 'D', 'W', 'W', 'L'],
    source: 'VERIFIED',
    verifiedAt: '2026-12-21',
  })
  // A demo match exists in the feed, but a verified stored form must take precedence.
  const demoFinished = makeMatch({ id: 'demo-1', homeTeamId: team.id, awayTeamId: 'b', homeScore: 1, awayScore: 0 })
  const analytics = buildTeamAnalytics(team, [demoFinished], standing, [])
  assert.equal(analytics.seasonOverview.source, 'STORED_STANDINGS_VERIFIED')
  assert.equal(analytics.seasonOverview.played.provenance, 'REAL')
  assert.equal(analytics.seasonOverview.played.origin, 'REAL')
  assert.equal(analytics.seasonOverview.played.value, 16)
  assert.equal(analytics.seasonOverview.position.provenance, 'REAL')
  assert.equal(analytics.seasonOverview.goalDifference.provenance, 'DERIVED')
  assert.equal(analytics.seasonOverview.goalDifference.origin, 'REAL')
  assert.equal(analytics.seasonOverview.goalDifference.value, 14)
  assert.equal(analytics.seasonOverview.goalsPerMatch.provenance, 'DERIVED')
  assert.equal(analytics.seasonOverview.goalsPerMatch.origin, 'REAL')
  assert.equal(analytics.form.source, 'STORED_FORM')
  assert.equal(analytics.form.provenance, 'REAL')
  assert.equal(analytics.form.origin, 'REAL')
  assert.deepEqual(analytics.form.storedForm, ['W', 'D', 'W', 'W', 'L'])
})

test('verified squad analytics use REAL provenance and mark unconfirmed fields UNAVAILABLE', () => {
  const team = makeTeam()
  const playerA = makePlayer('a', { goals: 4, assists: 2, minutes: 0, rating: 0, xG: 0, apps: 15 })
  const playerB = makePlayer('b', { goals: 1, assists: 0, minutes: 0, rating: 0, xG: 0, apps: 14 })
  const coverage = {
    apps: true, goals: true, assists: true, minutes: false, rating: false, xG: false, yellowCards: false, redCards: false,
  }
  playerA.dataSource = 'VERIFIED'; playerA.statCoverage = coverage
  playerB.dataSource = 'VERIFIED'; playerB.statCoverage = coverage
  const analytics = buildTeamAnalytics(team, [], undefined, [playerA, playerB])
  const squad = analytics.squad
  assert.equal(squad.provenance, 'REAL')
  assert.equal(squad.origin, 'REAL')
  assert.equal(squad.totalPlayers, 2)
  assert.equal(squad.totalGoals, 5)
  assert.equal(squad.totalAssists, 2)
  assert.equal(squad.totalMinutes, null)
  assert.equal(squad.averageRating, null)
  assert.equal(squad.players[0].goals.provenance, 'REAL')
  assert.equal(squad.players[0].goals.origin, 'REAL')
  assert.equal(squad.players[0].contribution.provenance, 'DERIVED')
  assert.equal(squad.players[0].contribution.origin, 'REAL')
  assert.equal(squad.players[0].contribution.value, 6)
  assert.equal(squad.players[0].goalShare.provenance, 'DERIVED')
  assert.equal(squad.players[0].goalShare.origin, 'REAL')
  assert.equal(squad.players[0].rating.provenance, 'UNAVAILABLE')
  assert.equal(squad.players[0].rating.value, null)
  assert.equal(squad.players[0].minutes.provenance, 'UNAVAILABLE')
  assert.equal(squad.players[0].contributionPer90.provenance, 'UNAVAILABLE')
})
