import type { Match, Player, Team } from '../types'
import { leagues } from './leagues'
import { matches } from './matches'
import { players } from './players'
import { standings } from './standings'
import { teams } from './teams'

export { leagues, matches, players, standings, teams }

export const teamById = new Map(teams.map((team) => [team.id, team]))
export const leagueById = new Map(leagues.map((league) => [league.id, league]))
export const playerById = new Map(players.map((player) => [player.id, player]))
export const matchById = new Map(matches.map((match) => [match.id, match]))

export function getTeam(id: string): Team {
  return teamById.get(id) ?? teams[0]
}

export function getLeague(id: string) {
  return leagueById.get(id) ?? leagues[0]
}

export function getPlayer(id: string): Player {
  return playerById.get(id) ?? players[0]
}

export function getMatch(id: string): Match {
  return matchById.get(id) ?? matches[0]
}

export function teamsInLeague(leagueId: string) {
  return teams.filter((team) => team.leagueId === leagueId)
}

export function playersInLeague(leagueId: string) {
  const ids = new Set(teamsInLeague(leagueId).map((team) => team.id))
  return players.filter((player) => ids.has(player.teamId))
}

export function squadForTeam(teamId: string) {
  return players.filter((player) => player.teamId === teamId)
}

export function matchesForLeague(leagueId: string) {
  return matches.filter((match) => match.leagueId === leagueId)
}

export function matchesForTeam(teamId: string) {
  return matches.filter((match) => match.homeTeamId === teamId || match.awayTeamId === teamId)
}

export function opponentOf(match: Match, teamId: string) {
  return getTeam(match.homeTeamId === teamId ? match.awayTeamId : match.homeTeamId)
}

export function isHome(match: Match, teamId: string) {
  return match.homeTeamId === teamId
}

export function scoreFor(match: Match, teamId: string) {
  return isHome(match, teamId) ? match.homeScore : match.awayScore
}

export const liveMatches = matches.filter(
  (match) => match.status === 'live' || match.status === 'halftime',
)

export const scheduledMatches = matches.filter((match) => match.status === 'scheduled')

export const finishedMatches = matches.filter((match) => match.status === 'finished')

export const todayMatches = matches.filter((match) => match.dateLabel === 'Today')

export const upcomingMatches = scheduledMatches.filter((match) => match.dateLabel !== 'Today')

export const topScorers = [...players].sort(
  (a, b) => b.stats.goals - a.stats.goals || b.stats.assists - a.stats.assists,
)

export const topRated = [...players]
  .filter((player) => player.stats.minutes > 700)
  .sort((a, b) => b.stats.rating - a.stats.rating)

export const topAssists = [...players].sort(
  (a, b) => b.stats.assists - a.stats.assists || b.stats.goals - a.stats.goals,
)

export function leagueGoals(leagueId: string) {
  return matchesForLeague(leagueId)
    .filter((match) => match.status !== 'scheduled')
    .reduce((total, match) => total + match.homeScore + match.awayScore, 0)
}

export function standingFor(leagueId: string, teamId: string) {
  return (standings[leagueId] ?? []).find((row) => row.teamId === teamId)
}

export function totalGoals() {
  return matches
    .filter((match) => match.status === 'finished' || match.status === 'live' || match.status === 'halftime')
    .reduce((total, match) => total + match.homeScore + match.awayScore, 0)
}
