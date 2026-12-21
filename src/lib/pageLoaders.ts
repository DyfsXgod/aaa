import { teamById } from '../data/core'
import { loadLeaguePlayers, loadAllPlayers } from '../data/playersLoader'

export const pageModuleLoaders = {
  auth: () => import('../pages/AuthPage'),
  account: () => import('../pages/AccountPage'),
  analytics: () => import('../pages/AnalyticsPage'),
  leagueDetail: () => import('../pages/LeagueDetailPage'),
  playerDetail: () => import('../pages/PlayerDetailPage'),
  teamDetail: () => import('../pages/TeamDetailPage'),
  matchDetail: () => import('../pages/MatchDetailPage'),
  players: () => import('../pages/PlayersPage'),
  teams: () => import('../pages/TeamsPage'),
  matches: () => import('../pages/MatchesPage'),
  live: () => import('../pages/LivePage'),
  favorites: () => import('../pages/FavoritesPage'),
  leagues: () => import('../pages/LeaguesPage'),
}

export function loadPlayersRoute() {
  return pageModuleLoaders.players().then((module) => {
    void loadAllPlayers().catch(() => [])
    return { default: module.PlayersPage }
  })
}

export function loadPlayerDetailRoute() {
  // The profile page resolves the player via /api/players/:id or the small
  // id->league index and loads only one league group; never preload all 3005.
  return pageModuleLoaders.playerDetail().then((module) => ({
    default: module.PlayerDetailPage,
  }))
}

export function loadTeamDetailRoute() {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : ''
  const match = /^\/teams\/([^/]+)/.exec(pathname)
  const teamId = match ? decodeURIComponent(match[1]) : ''
  const leagueId = teamId ? teamById.get(teamId)?.leagueId : undefined
  const tab =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('tab')
      : null
  const needsSquad = tab === 'statistics' || tab === 'players' || tab === 'details'
  return pageModuleLoaders.teamDetail().then((module) => {
    if (needsSquad && leagueId) void loadLeaguePlayers(leagueId).catch(() => [])
    return { default: module.TeamDetailPage }
  })
}

function canPrefetch(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  if (navigator.onLine === false) return false
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string }
    }
  ).connection
  if (connection?.saveData) return false
  if (connection?.effectiveType === 'slow-2g' || connection?.effectiveType === '2g') return false
  return true
}

/** Loads only the matching route chunk on hover/focus; never preloads all pages. */
export function prefetchRoute(path: string) {
  if (!canPrefetch()) return
  const pathname = path.split('?')[0].split('#')[0]
  let loader: (() => Promise<unknown>) | undefined
  if (pathname === '/teams') loader = pageModuleLoaders.teams
  else if (pathname === '/players') loader = pageModuleLoaders.players
  else if (pathname === '/matches') loader = pageModuleLoaders.matches
  else if (pathname === '/leagues') loader = pageModuleLoaders.leagues
  else if (pathname === '/analytics') loader = pageModuleLoaders.analytics
  else if (pathname === '/live') loader = pageModuleLoaders.live
  else if (pathname === '/favorites') loader = pageModuleLoaders.favorites
  else if (pathname === '/account') loader = pageModuleLoaders.account
  else if (pathname === '/login' || pathname === '/signup' || pathname === '/account/reset') {
    loader = pageModuleLoaders.auth
  } else if (pathname.startsWith('/teams/')) loader = pageModuleLoaders.teamDetail
  else if (pathname.startsWith('/players/')) loader = pageModuleLoaders.playerDetail
  else if (pathname.startsWith('/matches/')) loader = pageModuleLoaders.matchDetail
  else if (pathname.startsWith('/leagues/')) loader = pageModuleLoaders.leagueDetail
  if (!loader) return
  void loader().catch(() => undefined)
}
