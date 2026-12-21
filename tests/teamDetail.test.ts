import assert from 'node:assert/strict'
import test from 'node:test'
import {
  availableYears,
  buildMonthGrid,
  calculateAverageSquadAge,
  dateKeyFromParts,
  filterTeamMatches,
  getFirstDayOfWeek,
  groupMatchesByDate,
  matchDateKey,
  parseDateKey,
  pickDefaultMatchDate,
  pickFirstMatchDate,
  sortTeamMatches,
  weekdayIndices,
} from '../src/lib/teamMatches.ts'
import type { Match, MatchStats, Player } from '../src/types.ts'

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

function makeMatch(overrides: Partial<Match> & Pick<Match, 'id'>): Match {
  return {
    leagueId: 'league-a',
    homeTeamId: 'team-a',
    awayTeamId: 'team-b',
    status: 'scheduled',
    dateLabel: 'Today',
    time: '12:00',
    kickoff: '2026-12-04T12:00:00Z',
    venue: 'Stadium',
    homeScore: 0,
    awayScore: 0,
    events: [],
    stats: emptyStats,
    provider: null,
    ...overrides,
  }
}

function makePlayer(age: number): Player {
  return {
    id: `p-${age}`,
    name: 'Player',
    shortName: 'P',
    teamId: 'team-a',
    position: 'MF',
    nationality: 'England',
    countryCode: 'ENG',
    age,
    height: 180,
    foot: 'Right',
    number: 8,
    stats: {
      apps: 10,
      goals: 1,
      assists: 1,
      rating: 7,
      minutes: 900,
      yellowCards: 0,
      redCards: 0,
      xG: 1,
    },
  }
}

test('upcoming includes scheduled, live and half-time matches sorted soonest first', () => {
  const matches = [
    makeMatch({ id: 'finished', status: 'finished', kickoff: '2026-12-03T12:00:00Z' }),
    makeMatch({ id: 'later', status: 'scheduled', kickoff: '2026-12-08T21:00:00Z' }),
    makeMatch({ id: 'half', status: 'halftime', kickoff: '2026-12-04T18:45:00Z' }),
    makeMatch({ id: 'live', status: 'live', kickoff: '2026-12-04T17:30:00Z' }),
    makeMatch({ id: 'tomorrow', status: 'scheduled', kickoff: '2026-12-05T17:30:00Z' }),
  ]
  assert.deepEqual(
    filterTeamMatches(matches, 'upcoming').map((match) => match.id),
    ['live', 'half', 'tomorrow', 'later'],
  )
  assert.deepEqual(
    filterTeamMatches(matches, 'finished').map((match) => match.id),
    ['finished'],
  )
})

test('finished matches are sorted most recent first and competition filter narrows results', () => {
  const matches = [
    makeMatch({ id: 'f1', status: 'finished', kickoff: '2026-12-01T12:00:00Z' }),
    makeMatch({ id: 'f2', status: 'finished', kickoff: '2026-12-04T12:00:00Z', leagueId: 'cup' }),
    makeMatch({ id: 'f3', status: 'finished', kickoff: '2026-12-03T12:00:00Z' }),
    makeMatch({ id: 's1', status: 'scheduled', kickoff: '2026-12-05T12:00:00Z', leagueId: 'cup' }),
  ]
  assert.deepEqual(
    filterTeamMatches(matches, 'finished').map((match) => match.id),
    ['f2', 'f3', 'f1'],
  )
  assert.deepEqual(
    filterTeamMatches(matches, 'finished', 'cup').map((match) => match.id),
    ['f2'],
  )
  assert.deepEqual(
    filterTeamMatches(matches, 'upcoming', 'cup').map((match) => match.id),
    ['s1'],
  )
})

test('matches with invalid kickoff stay in the list but are pushed to the end', () => {
  const matches = [
    makeMatch({ id: 'bad', kickoff: 'not-a-date' }),
    makeMatch({ id: 'b', kickoff: '2026-12-05T12:00:00Z' }),
    makeMatch({ id: 'a', kickoff: '2026-12-04T12:00:00Z' }),
  ]
  assert.deepEqual(
    sortTeamMatches(matches, 'asc').map((match) => match.id),
    ['a', 'b', 'bad'],
  )
  assert.deepEqual(
    sortTeamMatches(matches, 'desc').map((match) => match.id),
    ['b', 'a', 'bad'],
  )
})

test('date keys and grouping use UTC dates and ignore invalid kickoffs', () => {
  assert.equal(matchDateKey('2026-12-04T23:30:00Z'), '2026-12-04')
  assert.equal(matchDateKey('2026-12-05T00:30:00+02:00'), '2026-12-04')
  assert.equal(matchDateKey('invalid'), null)
  assert.equal(dateKeyFromParts(2026, 0, 5), '2026-01-05')

  const matches = [
    makeMatch({ id: 'm1', kickoff: '2026-12-04T17:30:00Z' }),
    makeMatch({ id: 'm2', kickoff: '2026-12-04T20:00:00Z' }),
    makeMatch({ id: 'bad', kickoff: 'invalid' }),
    makeMatch({ id: 'm3', kickoff: '2026-12-08T21:00:00Z' }),
  ]
  const grouped = groupMatchesByDate(matches)
  assert.deepEqual([...grouped.keys()], ['2026-12-04', '2026-12-08'])
  assert.deepEqual(grouped.get('2026-12-04')?.map((match) => match.id), ['m1', 'm2'])
  assert.deepEqual(grouped.get('2026-12-08')?.map((match) => match.id), ['m3'])
})

test('month grid aligns weekdays correctly for Monday-first and Sunday-first locales', () => {
  // 1 December 2026 is a Tuesday.
  const mondayGrid = buildMonthGrid(2026, 11, 1)
  assert.equal(mondayGrid.length, 42)
  assert.equal(mondayGrid[0].dateKey, '2026-11-30')
  assert.equal(mondayGrid[0].day, 30)
  assert.equal(mondayGrid[0].inMonth, false)
  assert.equal(mondayGrid[1].dateKey, '2026-12-01')
  assert.equal(mondayGrid[1].inMonth, true)
  assert.equal(mondayGrid[4].dateKey, '2026-12-04')
  assert.equal(mondayGrid[31].dateKey, '2026-12-31')
  assert.equal(mondayGrid[32].dateKey, '2027-01-01')
  assert.equal(mondayGrid[32].inMonth, false)
  assert.equal(mondayGrid[41].dateKey, '2027-01-10')

  const sundayGrid = buildMonthGrid(2026, 11, 7)
  assert.equal(sundayGrid[0].dateKey, '2026-11-29')
  assert.equal(sundayGrid[0].inMonth, false)
  assert.equal(sundayGrid[2].dateKey, '2026-12-01')
  assert.equal(sundayGrid[2].inMonth, true)

  // February 2027 starts on a Monday, so no leading days are needed for Monday-first.
  const februaryGrid = buildMonthGrid(2027, 1, 1)
  assert.equal(februaryGrid[0].dateKey, '2027-02-01')
  assert.equal(februaryGrid[0].inMonth, true)
  assert.equal(februaryGrid[27].dateKey, '2027-02-28')
  assert.equal(februaryGrid[28].inMonth, false)
})

test('weekday ordering and first-day lookup fall back safely', () => {
  assert.deepEqual(weekdayIndices(1), [1, 2, 3, 4, 5, 6, 0])
  assert.deepEqual(weekdayIndices(7), [0, 1, 2, 3, 4, 5, 6])
  const firstDay = getFirstDayOfWeek('en-GB')
  assert.ok(firstDay >= 1 && firstDay <= 7)
  assert.equal(getFirstDayOfWeek('not a locale'), 1)
  assert.equal(getFirstDayOfWeek(''), 1)
})

test('date key parsing rejects impossible calendar dates', () => {
  assert.deepEqual(parseDateKey('2026-12-04'), { year: 2026, month: 11, day: 4 })
  assert.equal(parseDateKey('2026-02-30'), null)
  assert.equal(parseDateKey('2026-13-01'), null)
  assert.equal(parseDateKey('04-12-2026'), null)
})

test('default selected date prefers the next upcoming match and falls back to the latest finished match', () => {
  const withUpcoming = [
    makeMatch({ id: 'f', status: 'finished', kickoff: '2026-12-03T12:00:00Z' }),
    makeMatch({ id: 'u2', status: 'scheduled', kickoff: '2026-12-08T21:00:00Z' }),
    makeMatch({ id: 'u1', status: 'live', kickoff: '2026-12-04T17:30:00Z' }),
  ]
  assert.equal(pickDefaultMatchDate(withUpcoming), '2026-12-04')
  assert.equal(pickFirstMatchDate(filterTeamMatches(withUpcoming, 'upcoming')), '2026-12-04')

  const finishedOnly = [
    makeMatch({ id: 'f1', status: 'finished', kickoff: '2026-12-03T12:00:00Z' }),
    makeMatch({ id: 'f2', status: 'finished', kickoff: '2026-12-04T15:00:00Z' }),
  ]
  assert.equal(pickDefaultMatchDate(finishedOnly), '2026-12-04')
  assert.equal(pickFirstMatchDate(filterTeamMatches(finishedOnly, 'finished')), '2026-12-04')

  assert.equal(pickDefaultMatchDate([makeMatch({ id: 'bad', kickoff: 'invalid' })]), null)
  assert.equal(pickDefaultMatchDate([]), null)
  assert.equal(pickFirstMatchDate([makeMatch({ id: 'bad', kickoff: 'invalid' })]), null)
})

test('available years are unique, UTC-based and sorted', () => {
  const matches = [
    makeMatch({ id: 'a', kickoff: '2027-01-01T00:30:00Z' }),
    makeMatch({ id: 'b', kickoff: '2026-12-31T23:30:00Z' }),
    makeMatch({ id: 'c', kickoff: '2026-12-04T12:00:00Z' }),
    makeMatch({ id: 'bad', kickoff: 'invalid' }),
  ]
  assert.deepEqual(availableYears(matches), [2026, 2027])
  assert.deepEqual(availableYears([]), [])
})

test('average squad age uses valid positive ages and returns null without squad data', () => {
  assert.equal(calculateAverageSquadAge([]), null)
  assert.equal(calculateAverageSquadAge([makePlayer(24), makePlayer(26)]), 25)
  assert.equal(calculateAverageSquadAge([makePlayer(20), makePlayer(Number.NaN)]), 20)
  assert.equal(calculateAverageSquadAge([makePlayer(0)]), null)
})
