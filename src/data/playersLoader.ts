import type { Player } from '../types'

/**
 * Lazy player data groups. Each league chunk is loaded once and cached; full
 * player data is composed from the already-cached league chunks so the same
 * players never ship in more than one chunk.
 */
export const PLAYER_LEAGUE_IDS = [
  'premier-league',
  'la-liga',
  'serie-a',
  'bundesliga',
  'ligue-1',
] as const

export type PlayerLeagueId = (typeof PLAYER_LEAGUE_IDS)[number]

const leagueLoaders: Record<PlayerLeagueId, () => Promise<Player[]>> = {
  'premier-league': () =>
    import('./playerGroups/premier-league').then((module) => module.premierLeaguePlayers),
  'la-liga': () => import('./playerGroups/la-liga').then((module) => module.laLigaPlayers),
  'serie-a': () => import('./playerGroups/serie-a').then((module) => module.serieAPlayers),
  bundesliga: () => import('./playerGroups/bundesliga').then((module) => module.bundesligaPlayers),
  'ligue-1': () => import('./playerGroups/ligue-1').then((module) => module.ligue1Players),
}

const leagueCache = new Map<string, Player[]>()
const leagueInflight = new Map<string, Promise<Player[]>>()
let allPlayersCache: Player[] | null = null
let allPlayersInflight: Promise<Player[]> | null = null

export function hasPlayerGroup(leagueId: string | null | undefined): leagueId is PlayerLeagueId {
  return Boolean(leagueId && leagueId in leagueLoaders)
}

export function getLoadedLeaguePlayers(leagueId: string | null | undefined): Player[] | null {
  if (!hasPlayerGroup(leagueId)) return []
  return leagueCache.get(leagueId) ?? null
}

export function loadLeaguePlayers(leagueId: string | null | undefined): Promise<Player[]> {
  if (!hasPlayerGroup(leagueId)) return Promise.resolve([])
  const cached = leagueCache.get(leagueId)
  if (cached) return Promise.resolve(cached)
  const pending = leagueInflight.get(leagueId)
  if (pending) return pending
  const request = leagueLoaders[leagueId]()
    .then((list) => {
      leagueCache.set(leagueId, list)
      return list
    })
    .catch((error: unknown) => {
      leagueInflight.delete(leagueId)
      throw error
    })
    .finally(() => {
      leagueInflight.delete(leagueId)
    })
  leagueInflight.set(leagueId, request)
  return request
}

export function getLoadedAllPlayers(): Player[] | null {
  return allPlayersCache
}

export function loadAllPlayers(): Promise<Player[]> {
  if (allPlayersCache) return Promise.resolve(allPlayersCache)
  if (allPlayersInflight) return allPlayersInflight
  const request = Promise.all(PLAYER_LEAGUE_IDS.map((leagueId) => loadLeaguePlayers(leagueId)))
    .then((groups) => {
      const list = groups.flat()
      allPlayersCache = list
      return list
    })
    .catch((error: unknown) => {
      allPlayersInflight = null
      throw error
    })
    .finally(() => {
      allPlayersInflight = null
    })
  allPlayersInflight = request
  return request
}

/**
 * Resolve one player through the lightweight id->league index and load only
 * that player's league chunk. Falls back to null when the id is not part of
 * the verified local dataset.
 */
export async function loadLocalPlayerById(
  playerId: string,
): Promise<{ player: Player; leagueId: PlayerLeagueId; leaguePlayers: Player[] } | null> {
  const { playerLeagueIndex } = await import('./playerIndex')
  const leagueId = playerLeagueIndex[playerId]
  if (!leagueId) return null
  const leaguePlayers = await loadLeaguePlayers(leagueId)
  const player = leaguePlayers.find((item) => item.id === playerId)
  if (!player) return null
  return { player, leagueId, leaguePlayers }
}

export async function loadLocalLeaguePlayersById(
  playerId: string,
): Promise<Player[] | null> {
  const resolved = await loadLocalPlayerById(playerId)
  return resolved?.leaguePlayers ?? null
}
