import type { League, Match, StandingRow, Team } from '../types'

export function isVerifiedMatch(match: Match): boolean {
  return typeof match.provider === 'string' && match.provider.trim().length > 0
}

/**
 * Verified local matches take precedence over the old remote API snapshot.
 * The deployed API still returns 22 seeded demo fixtures (provider: null); they
 * must never replace or mix with the verified 2026/27 match set once real local
 * matches are present. API-only provider-backed matches are preserved.
 */
export function resolveMatches(
  apiMatches: Match[] | null | undefined,
  localMatches: Match[],
): Match[] {
  const verifiedLocal = localMatches.filter(isVerifiedMatch)
  if (verifiedLocal.length === 0) return apiMatches ?? localMatches

  const localById = new Map(verifiedLocal.map((match) => [match.id, match]))
  const merged: Match[] = []
  const seen = new Set<string>()

  for (const apiMatch of apiMatches ?? []) {
    if (!isVerifiedMatch(apiMatch)) continue
    const resolved = localById.get(apiMatch.id) ?? apiMatch
    if (seen.has(resolved.id)) continue
    seen.add(resolved.id)
    merged.push(resolved)
  }
  for (const match of verifiedLocal) {
    if (seen.has(match.id)) continue
    seen.add(match.id)
    merged.push(match)
  }
  return merged
}

/**
 * Local top-five standings are a verified 2026/27 snapshot. The deployed API
 * can still contain the older seeded demo tables (six clubs per league), so
 * verified local tables must not be replaced by incomplete API responses.
 */
export function isVerifiedStandings(rows: StandingRow[] | null | undefined): boolean {
  return Array.isArray(rows) && rows.length > 0 && rows.every((row) => row.source === 'VERIFIED')
}

export function mergeLeaguesWithVerified(
  apiLeagues: League[] | null | undefined,
  localLeagues: League[],
): League[] {
  if (!apiLeagues || apiLeagues.length === 0) return localLeagues
  const localById = new Map(localLeagues.map((league) => [league.id, league]))
  const merged = apiLeagues.map((league) => localById.get(league.id) ?? league)
  const seen = new Set(merged.map((league) => league.id))
  for (const league of localLeagues) {
    if (!seen.has(league.id)) merged.push(league)
  }
  return merged
}

export function mergeTeamsWithVerified(
  apiTeams: Team[] | null | undefined,
  localTeams: Team[],
): Team[] {
  if (!apiTeams || apiTeams.length === 0) return localTeams
  const verifiedById = new Map(
    localTeams
      .filter((team) => team.dataSource === 'VERIFIED')
      .map((team) => [team.id, team]),
  )
  const merged = apiTeams.map((team) => verifiedById.get(team.id) ?? team)
  const seen = new Set(merged.map((team) => team.id))
  for (const team of localTeams) {
    if (team.dataSource === 'VERIFIED' && !seen.has(team.id)) merged.push(team)
  }
  return merged
}

export function resolveStandings(
  apiStandings: Record<string, StandingRow[]> | null | undefined,
  localStandings: Record<string, StandingRow[]>,
): Record<string, StandingRow[]> {
  const resolved: Record<string, StandingRow[]> = {}
  const leagueIds = new Set([
    ...Object.keys(localStandings),
    ...Object.keys(apiStandings ?? {}),
  ])
  for (const leagueId of leagueIds) {
    const localRows = localStandings[leagueId]
    const apiRows = apiStandings?.[leagueId]
    if (isVerifiedStandings(localRows)) {
      resolved[leagueId] = localRows as StandingRow[]
    } else if (apiRows && apiRows.length > 0) {
      resolved[leagueId] = apiRows
    } else if (localRows) {
      resolved[leagueId] = localRows
    }
  }
  return resolved
}
