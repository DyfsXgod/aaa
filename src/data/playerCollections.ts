import type { Player, Team } from '../types'

/** Shared pure player collection helpers used by tests and lazy data consumers. */
export function sortTopScorers(players: Player[]): Player[] {
  return [...players].sort(
    (a, b) => b.stats.goals - a.stats.goals || b.stats.assists - a.stats.assists,
  )
}

export function sortTopAssists(players: Player[]): Player[] {
  return [...players].sort(
    (a, b) => b.stats.assists - a.stats.assists || b.stats.goals - a.stats.goals,
  )
}

export function sortTopRated(players: Player[]): Player[] {
  return [...players]
    .filter(
      (player) =>
        player.stats.minutes > 700 &&
        player.stats.rating > 0 &&
        (!player.statCoverage || player.statCoverage.rating !== false),
    )
    .sort((a, b) => b.stats.rating - a.stats.rating)
}

export function findPlayerOrFirst(players: Player[], id: string): Player {
  return players.find((player) => player.id === id) ?? players[0]
}

export function playersForTeam(players: Player[], teamId: string): Player[] {
  return players.filter((player) => player.teamId === teamId)
}

export function playersForLeague(players: Player[], leagueId: string, teams: Team[]): Player[] {
  const ids = new Set(teams.filter((team) => team.leagueId === leagueId).map((team) => team.id))
  return players.filter((player) => ids.has(player.teamId))
}
