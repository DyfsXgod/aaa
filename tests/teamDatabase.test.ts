import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync } from 'node:fs'
import { teams } from '../src/data/teams.ts'
import { players } from '../src/data/players.ts'
import { coaches } from '../src/data/coaches.ts'
import { standings } from '../src/data/standings.ts'
import { leagues } from '../src/data/leagues.ts'
import { matches } from '../src/data/matches.ts'

const TOP_FIVE = ['premier-league', 'la-liga', 'serie-a', 'bundesliga', 'ligue-1']
const EXPECTED_TEAM_COUNTS: Record<string, number> = {
  'premier-league': 20,
  'la-liga': 20,
  'serie-a': 20,
  bundesliga: 18,
  'ligue-1': 18,
}
const PUBLIC_ROOT = new URL('../public/', import.meta.url)

test('top-five database contains 96 unique clubs, all linked to valid leagues', () => {
  assert.equal(teams.length, 96)
  assert.equal(new Set(teams.map((team) => team.id)).size, teams.length)
  assert.equal(new Set(teams.map((team) => team.name)).size, teams.length)
  const leagueIds = new Set(leagues.map((league) => league.id))
  for (const team of teams) {
    assert.ok(leagueIds.has(team.leagueId), `${team.id} has unknown league`)
    assert.ok(team.name.length > 0 && team.city.length > 0 && team.stadium.length > 0)
    assert.equal(team.dataSource, 'VERIFIED')
    assert.equal(team.formSource, 'VERIFIED')
    assert.ok(team.capacity !== null && team.capacity !== undefined && team.capacity > 0, `${team.id} capacity`)
    assert.ok(team.founded > 1800, `${team.id} founded`)
    assert.ok(team.coach.length > 0, `${team.id} coach`)
    assert.equal(team.form.length, 5, `${team.id} form length`)
    for (const result of team.form) assert.ok(['W', 'D', 'L'].includes(result))
    assert.ok(team.logoUrl?.startsWith('/images/teams/'), `${team.id} local logo`)
    assert.ok(existsSync(new URL(`.${team.logoUrl}`, PUBLIC_ROOT)), `${team.id} logo file exists`)
  }
})

test('every top-five league has a complete verified 2026/27 table matching its clubs', () => {
  for (const [leagueId, expectedCount] of Object.entries(EXPECTED_TEAM_COUNTS)) {
    const leagueTeams = teams.filter((team) => team.leagueId === leagueId)
    const rows = standings[leagueId] ?? []
    assert.equal(leagueTeams.length, expectedCount, `${leagueId} clubs`)
    assert.equal(rows.length, expectedCount, `${leagueId} standings rows`)
    assert.deepEqual(
      rows.map((row) => row.position),
      Array.from({ length: expectedCount }, (_, index) => index + 1),
      `${leagueId} positions`,
    )
    assert.equal(new Set(rows.map((row) => row.teamId)).size, expectedCount, `${leagueId} unique clubs in table`)
    const leagueTeamIds = new Set(leagueTeams.map((team) => team.id))
    for (const row of rows) {
      assert.ok(leagueTeamIds.has(row.teamId), `${leagueId} table club ${row.teamId} belongs to league`)
      assert.equal(row.source, 'VERIFIED')
      assert.equal(row.verifiedAt, '2026-12-21')
      assert.equal(row.played, row.won + row.drawn + row.lost, `${row.teamId} played = W+D+L`)
      assert.equal(row.points, row.won * 3 + row.drawn, `${row.teamId} points = 3W+D`)
      assert.equal(row.form.length, 5, `${row.teamId} form length`)
    }
    const league = leagues.find((item) => item.id === leagueId)
    assert.ok(league, `${leagueId} metadata exists`)
    assert.equal(league.season, '2026/27')
    assert.equal(league.verifiedAt, '2026-12-21')
    for (let index = 1; index < rows.length; index += 1) {
      const above = rows[index - 1]
      const current = rows[index]
      const aboveGd = above.goalsFor - above.goalsAgainst
      const currentGd = current.goalsFor - current.goalsAgainst
      assert.ok(
        current.points < above.points || (current.points === above.points && currentGd <= aboveGd),
        `${leagueId} order broken between ${above.position} and ${current.position}`,
      )
    }
  }
  assert.ok((standings['champions-league'] ?? []).length > 0, 'existing Champions League rows remain available')
})

test('squads are populated for every club with unique ids and valid team links', () => {
  assert.ok(players.length >= 2900, `expected a large expanded database, got ${players.length}`)
  assert.equal(new Set(players.map((player) => player.id)).size, players.length)
  const teamIds = new Set(teams.map((team) => team.id))
  const namesByTeam = new Set<string>()
  const counts = new Map<string, number>()
  for (const player of players) {
    assert.ok(teamIds.has(player.teamId), `${player.id} has valid team`)
    assert.ok(['GK', 'DF', 'MF', 'FW'].includes(player.position), `${player.id} position`)
    assert.equal(player.dataSource, 'VERIFIED')
    assert.equal(player.verifiedAt, '2026-12-21')
    assert.ok(player.name.length > 0)
    assert.ok(player.age === 0 || (player.age >= 15 && player.age <= 45), `${player.id} age ${player.age}`)
    const key = `${player.teamId}|${player.name.toLowerCase()}`
    assert.equal(namesByTeam.has(key), false, `duplicate player name in club: ${key}`)
    namesByTeam.add(key)
    counts.set(player.teamId, (counts.get(player.teamId) ?? 0) + 1)
    if (player.photoUrl) {
      assert.ok(player.photoUrl.startsWith('/images/players/'))
      assert.ok(existsSync(new URL(`.${player.photoUrl}`, PUBLIC_ROOT)), `${player.id} photo exists`)
    }
  }
  for (const team of teams) {
    assert.ok((counts.get(team.id) ?? 0) >= 20, `${team.name} should have a full squad`)
  }
  const withStats = players.filter((player) => player.statCoverage?.goals && player.statCoverage?.assists)
  const withPhotos = players.filter((player) => Boolean(player.photoUrl))
  assert.ok(withStats.length >= 2600, `stats coverage ${withStats.length}`)
  assert.ok(withPhotos.length >= 2300, `photo coverage ${withPhotos.length}`)
  // Fields that the API-Football league tables do not provide must be flagged unavailable,
  // never silently presented as real zeroes.
  assert.ok(players.every((player) => !player.statCoverage?.rating && !player.statCoverage?.xG))
})

test('coaches are linked one-to-one with clubs and local photos exist when provided', () => {
  assert.equal(coaches.length, 96)
  const coachIds = new Set(coaches.map((coach) => coach.id))
  assert.equal(coachIds.size, coaches.length)
  const teamIds = new Set(teams.map((team) => team.id))
  const coachByTeam = new Map(coaches.map((coach) => [coach.teamId, coach]))
  for (const team of teams) {
    const coach = coachByTeam.get(team.id)
    assert.ok(coach, `${team.id} has a coach record`)
    assert.equal(team.coachId, coach.id)
    assert.equal(team.coach, coach.name)
    assert.equal(coach.verifiedAt, '2026-12-21')
    assert.ok(team.coachNationality, `${team.id} coach nationality`)
    if (team.coachPhotoUrl) {
      assert.ok(team.coachPhotoUrl.startsWith('/images/coaches/'))
      assert.ok(existsSync(new URL(`.${team.coachPhotoUrl}`, PUBLIC_ROOT)), `${team.id} coach photo exists`)
    }
  }
  assert.ok(coaches.filter((coach) => coach.photoUrl).length >= 75)
  for (const coach of coaches) assert.ok(teamIds.has(coach.teamId))
  assert.ok(coaches.filter((coach) => coach.nationality).length === coaches.length)
})

test('existing demo fixtures still reference valid clubs after the database expansion', () => {
  const teamIds = new Set(teams.map((team) => team.id))
  for (const match of matches) {
    assert.ok(teamIds.has(match.homeTeamId), `${match.id} home team exists`)
    assert.ok(teamIds.has(match.awayTeamId), `${match.id} away team exists`)
  }
})
