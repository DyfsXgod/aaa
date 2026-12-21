import type { Player } from '../types'
import { teams } from './core'
import { players } from './players'
import {
  findPlayerOrFirst,
  playersForLeague,
  playersForTeam,
  sortTopAssists,
  sortTopRated,
  sortTopScorers,
} from './playerCollections'

export {
  coaches,
  coachById,
  finishedMatches,
  getCoach,
  getLeague,
  getMatch,
  getTeam,
  isHome,
  leagueById,
  leagueGoals,
  leagues,
  liveMatches,
  matchById,
  matchesForLeague,
  matchesForTeam,
  opponentOf,
  scheduledMatches,
  scoreFor,
  standingFor,
  standings,
  teamById,
  teams,
  teamsInLeague,
  todayMatches,
  totalGoals,
  upcomingMatches,
} from './core'

export { players }

export const playerById = new Map(players.map((player) => [player.id, player]))

export function getPlayer(id: string): Player {
  return playerById.get(id) ?? findPlayerOrFirst(players, id)
}

export function playersInLeague(leagueId: string) {
  return playersForLeague(players, leagueId, teams)
}

export function squadForTeam(teamId: string) {
  return playersForTeam(players, teamId)
}

export const topScorers = sortTopScorers(players)
export const topRated = sortTopRated(players)
export const topAssists = sortTopAssists(players)
