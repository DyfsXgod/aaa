import type { Match, Team } from '../types'
import { matchDateKey, utcDateKey } from '../lib/teamMatches'
import { coaches } from './coaches'
import { leagues } from './leagues'
import { matches } from './matches'
import { standings } from './standings'
import { teams } from './teams'

export { coaches, leagues, matches, standings, teams }

export const teamById = new Map(teams.map((team) => [team.id, team]))
export const leagueById = new Map(leagues.map((league) => [league.id, league]))
export const matchById = new Map(matches.map((match) => [match.id, match]))
export const coachById = new Map(coaches.map((coach) => [coach.id, coach]))

export function getCoach(id: string) {
  return coachById.get(id) ?? null
}

export function getTeam(id: string): Team {
  return teamById.get(id) ?? teams[0]
}

export function getLeague(id: string) {
  return leagueById.get(id) ?? leagues[0]
}

export function getMatch(id: string): Match {
  return matchById.get(id) ?? matches[0]
}

export function teamsInLeague(leagueId: string) {
  return teams.filter((team) => team.leagueId === leagueId)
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

const todayKey = utcDateKey()

export const todayMatches = matches.filter((match) => matchDateKey(match.kickoff) === todayKey)

export const upcomingMatches = scheduledMatches.filter((match) => {
  const key = matchDateKey(match.kickoff)
  return key !== null && key > todayKey
})

export function leagueGoals(leagueId: string) {
  return matchesForLeague(leagueId)
    .filter(
      (match) =>
        match.status !== 'scheduled' &&
        match.homeScore !== null &&
        match.awayScore !== null,
    )
    .reduce((total, match) => total + (match.homeScore ?? 0) + (match.awayScore ?? 0), 0)
}

export function standingFor(leagueId: string, teamId: string) {
  return (standings[leagueId] ?? []).find((row) => row.teamId === teamId)
}

export function totalGoals() {
  return matches
    .filter(
      (match) =>
        (match.status === 'finished' || match.status === 'live' || match.status === 'halftime') &&
        match.homeScore !== null &&
        match.awayScore !== null,
    )
    .reduce((total, match) => total + (match.homeScore ?? 0) + (match.awayScore ?? 0), 0)
}
