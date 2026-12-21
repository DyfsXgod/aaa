import assert from 'node:assert/strict'
import test from 'node:test'
import { leagues } from '../src/data/leagues.ts'
import { matches } from '../src/data/matches.ts'
import { teams } from '../src/data/teams.ts'
import { resolveMatches } from '../src/lib/verifiedData.ts'
import type { Match } from '../src/types.ts'

const WINDOW_START = Date.parse('2026-12-07T00:00:00.000Z')
const WINDOW_END = Date.parse('2027-01-04T23:59:59.999Z')
const FINISHED_END = Date.parse('2026-12-21T23:59:59.999Z')

const expectedCounts: Record<string, { finished: number; scheduled: number }> = {
  'premier-league': { finished: 19, scheduled: 31 },
  'la-liga': { finished: 21, scheduled: 11 },
  'serie-a': { finished: 22, scheduled: 10 },
  bundesliga: { finished: 18, scheduled: 0 },
  'ligue-1': { finished: 9, scheduled: 9 },
}

function utcLabel(kickoff: string) {
  const date = new Date(kickoff)
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${days[date.getUTCDay()]} ${String(date.getUTCDate()).padStart(2, '0')} ${months[date.getUTCMonth()]}`
}

function apiMatch(id: string, provider: string | null): Match {
  return {
    id,
    leagueId: 'premier-league',
    homeTeamId: 'arsenal',
    awayTeamId: 'chelsea',
    status: 'scheduled',
    dateLabel: 'Today',
    time: '17:30',
    kickoff: '2026-12-21T17:30:00.000Z',
    venue: 'Emirates Stadium',
    homeScore: null,
    awayScore: null,
    events: [],
    stats: null,
    provider,
  }
}

test('verified match dataset covers the full window with expected per-league buckets', () => {
  assert.equal(matches.length, 150)
  const leagueIds = new Set(leagues.map((league) => league.id))
  const teamIds = new Set(teams.map((team) => team.id))

  const counts: Record<string, { finished: number; scheduled: number }> = {}
  for (const match of matches) {
    counts[match.leagueId] ??= { finished: 0, scheduled: 0 }
    assert.ok(match.status === 'finished' || match.status === 'scheduled', `${match.id} status`)
    counts[match.leagueId][match.status] += 1

    assert.ok(leagueIds.has(match.leagueId), `${match.id} league ${match.leagueId}`)
    assert.ok(teamIds.has(match.homeTeamId), `${match.id} home ${match.homeTeamId}`)
    assert.ok(teamIds.has(match.awayTeamId), `${match.id} away ${match.awayTeamId}`)
    assert.notEqual(match.homeTeamId, match.awayTeamId, `${match.id} distinct clubs`)
    const home = teams.find((team) => team.id === match.homeTeamId)
    const away = teams.find((team) => team.id === match.awayTeamId)
    assert.equal(home?.leagueId, match.leagueId, `${match.id} home league`)
    assert.equal(away?.leagueId, match.leagueId, `${match.id} away league`)

    const kickoff = Date.parse(match.kickoff)
    assert.ok(Number.isFinite(kickoff), `${match.id} kickoff parseable`)
    assert.ok(kickoff >= WINDOW_START && kickoff <= WINDOW_END, `${match.id} within window`)
    assert.equal(match.dateLabel, utcLabel(match.kickoff), `${match.id} UTC date label`)
    assert.equal(match.time, match.kickoff.slice(11, 16), `${match.id} UTC time label`)

    assert.equal(match.season, '2026/27', `${match.id} season`)
    assert.equal(match.timezone, 'UTC', `${match.id} timezone`)
    assert.equal(match.provider, 'espn', `${match.id} provider`)
    assert.equal(match.verifiedAt, '2026-12-21', `${match.id} verifiedAt`)
    assert.ok(Array.isArray(match.sourceUrls) && match.sourceUrls.length >= 2, `${match.id} sources`)
    assert.ok(match.sourceUrls?.every((url) => url.startsWith('https://')), `${match.id} https sources`)
    assert.ok(match.sourceUrls?.some((url) => url.includes('espn.com/soccer/match')), `${match.id} ESPN source`)
    assert.ok(match.venue.length > 0, `${match.id} venue`)
    assert.deepEqual(match.events, [], `${match.id} no invented events`)
    assert.equal(match.stats, null, `${match.id} no invented stats`)

    if (match.leagueId === 'bundesliga') {
      assert.ok(Number.isInteger(match.round) && (match.round as number) > 0, `${match.id} confirmed round`)
    } else {
      assert.equal(match.round, null, `${match.id} unconfirmed round omitted`)
    }

    if (match.status === 'finished') {
      assert.ok(kickoff <= FINISHED_END, `${match.id} finished in window`)
      assert.ok(Number.isInteger(match.homeScore) && (match.homeScore as number) >= 0, `${match.id} home score`)
      assert.ok(Number.isInteger(match.awayScore) && (match.awayScore as number) >= 0, `${match.id} away score`)
    } else {
      assert.ok(kickoff > FINISHED_END - 24 * 60 * 60 * 1000, `${match.id} scheduled late in window`)
      assert.equal(match.homeScore, null, `${match.id} future home score is null`)
      assert.equal(match.awayScore, null, `${match.id} future away score is null`)
    }
  }

  assert.deepEqual(counts, expectedCounts)
  assert.equal(new Set(matches.map((match) => match.id)).size, matches.length)
  assert.equal(
    new Set(matches.map((match) => `${match.leagueId}:${match.homeTeamId}:${match.awayTeamId}`)).size,
    matches.length,
  )
})

test('Bundesliga has no invented upcoming fixtures during its winter break', () => {
  const bundesligaScheduled = matches.filter(
    (match) => match.leagueId === 'bundesliga' && match.status === 'scheduled',
  )
  assert.equal(bundesligaScheduled.length, 0)
  const bundesligaRounds = new Set(
    matches.filter((match) => match.leagueId === 'bundesliga').map((match) => match.round),
  )
  assert.deepEqual([...bundesligaRounds].sort(), [13, 14])
})

test('resolveMatches drops old API demo fixtures and keeps verified local matches', () => {
  const apiMatches = [
    apiMatch('m-demo-1', null),
    apiMatch('m-demo-2', null),
    apiMatch('api-only-1', 'provider-x'),
    apiMatch(matches[0].id, 'provider-x'),
  ]
  const resolved = resolveMatches(apiMatches, matches)

  assert.equal(resolved.length, matches.length + 1)
  assert.ok(!resolved.some((match) => match.id === 'm-demo-1' || match.id === 'm-demo-2'))
  assert.deepEqual(
    resolved.find((match) => match.id === matches[0].id),
    matches[0],
    'local verified match wins on ID collision',
  )
  assert.ok(resolved.some((match) => match.id === 'api-only-1'))
  assert.equal(new Set(resolved.map((match) => match.id)).size, resolved.length)
  assert.equal(resolved.filter((match) => !match.provider).length, 0)
})

test('resolveMatches falls back to API or local matches when no verified local set exists', () => {
  const apiOnly = [apiMatch('m-demo-1', null)]
  assert.deepEqual(resolveMatches(apiOnly, []), apiOnly)
  assert.deepEqual(resolveMatches(null, apiOnly), apiOnly)
  assert.deepEqual(resolveMatches(null, matches), matches)
})
