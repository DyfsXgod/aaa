import assert from 'node:assert/strict'
import test from 'node:test'
import { leagues as localLeagues } from '../src/data/leagues.ts'
import { standings as localStandings } from '../src/data/standings.ts'
import { teams as localTeams } from '../src/data/teams.ts'
import {
  isVerifiedStandings,
  mergeLeaguesWithVerified,
  mergeTeamsWithVerified,
  resolveStandings,
} from '../src/lib/verifiedData.ts'
import type { League, StandingRow, Team } from '../src/types.ts'

const TOP_FIVE: Record<string, number> = {
  'premier-league': 20,
  'la-liga': 20,
  'serie-a': 20,
  bundesliga: 18,
  'ligue-1': 18,
}

test('verified local standings win over older 6-row API snapshots for every top-five league', () => {
  const apiStandings: Record<string, StandingRow[]> = {}
  for (const [leagueId, expected] of Object.entries(TOP_FIVE)) {
    const rows = localStandings[leagueId]
    assert.equal(rows.length, expected)
    assert.equal(isVerifiedStandings(rows), true, `${leagueId} local snapshot verified`)
    apiStandings[leagueId] = rows.slice(0, 6).map((row) => ({ ...row, source: undefined, verifiedAt: undefined, sourceUrl: undefined }))
  }
  apiStandings['champions-league'] = localStandings['champions-league'].slice(0, 6).map((row) => ({
    ...row,
    source: undefined,
    verifiedAt: undefined,
    sourceUrl: undefined,
  }))

  const resolved = resolveStandings(apiStandings, localStandings)
  for (const [leagueId, expected] of Object.entries(TOP_FIVE)) {
    assert.equal(resolved[leagueId].length, expected, `${leagueId} resolved rows`)
    assert.deepEqual(resolved[leagueId], localStandings[leagueId])
    assert.ok(resolved[leagueId].every((row) => row.source === 'VERIFIED'))
  }
  // Non-verified competitions (Champions League demo) can still use the API response.
  assert.equal(resolved['champions-league'].length, 6)
  assert.equal(resolved['champions-league'][0].source, undefined)
})

test('standings fall back to local data when API standings are missing or empty', () => {
  const resolved = resolveStandings({ 'premier-league': [] }, localStandings)
  for (const [leagueId, expected] of Object.entries(TOP_FIVE)) {
    assert.equal(resolved[leagueId].length, expected)
  }
  const offline = resolveStandings(null, localStandings)
  for (const [leagueId, expected] of Object.entries(TOP_FIVE)) {
    assert.equal(offline[leagueId].length, expected)
  }
})

test('verified local clubs and league metadata override incomplete API records', () => {
  const apiTeams: Team[] = localTeams.slice(0, 30).map((team) => ({
    ...team,
    name: `${team.name} (seed)`,
    coach: 'Old API coach',
    dataSource: undefined,
    form: team.form.slice(0, 3),
  }))
  const mergedTeams = mergeTeamsWithVerified(apiTeams, localTeams)
  assert.equal(mergedTeams.length, 96)
  assert.equal(new Set(mergedTeams.map((team) => team.id)).size, 96)
  for (const team of mergedTeams) {
    assert.equal(team.dataSource, 'VERIFIED')
    assert.ok(!team.name.endsWith('(seed)'))
    assert.notEqual(team.coach, 'Old API coach')
  }

  const apiLeagues: League[] = localLeagues.slice(0, 6).map((league) => ({
    ...league,
    description: 'old api description',
    verifiedAt: undefined,
    sourceUrl: undefined,
  }))
  const mergedLeagues = mergeLeaguesWithVerified(apiLeagues, localLeagues)
  assert.equal(mergedLeagues.length, 6)
  for (const league of mergedLeagues) {
    assert.notEqual(league.description, 'old api description')
  }
})
