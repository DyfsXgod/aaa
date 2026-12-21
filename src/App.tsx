import { lazy, Suspense } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import { RouteFallback } from './components/ui/RouteFallback'
import { RouteErrorBoundary } from './components/ui/RouteErrorBoundary'
import {
  loadPlayerDetailRoute,
  loadPlayersRoute,
  loadTeamDetailRoute,
  pageModuleLoaders,
} from './lib/pageLoaders'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'

const AuthPage = lazy(() => pageModuleLoaders.auth().then((m) => ({ default: m.AuthPage })))
const AccountPage = lazy(() => pageModuleLoaders.account().then((m) => ({ default: m.AccountPage })))
const AnalyticsPage = lazy(() => pageModuleLoaders.analytics().then((m) => ({ default: m.AnalyticsPage })))
const LeagueDetailPage = lazy(() => pageModuleLoaders.leagueDetail().then((m) => ({ default: m.LeagueDetailPage })))
const PlayerDetailPage = lazy(loadPlayerDetailRoute)
const TeamDetailPage = lazy(loadTeamDetailRoute)
const MatchDetailPage = lazy(() => pageModuleLoaders.matchDetail().then((m) => ({ default: m.MatchDetailPage })))
const PlayersPage = lazy(loadPlayersRoute)
const TeamsPage = lazy(() => pageModuleLoaders.teams().then((m) => ({ default: m.TeamsPage })))
const MatchesPage = lazy(() => pageModuleLoaders.matches().then((m) => ({ default: m.MatchesPage })))
const LivePage = lazy(() => pageModuleLoaders.live().then((m) => ({ default: m.LivePage })))
const FavoritesPage = lazy(() => pageModuleLoaders.favorites().then((m) => ({ default: m.FavoritesPage })))
const LeaguesPage = lazy(() => pageModuleLoaders.leagues().then((m) => ({ default: m.LeaguesPage })))

export default function App() {
  const location = useLocation()
  return (
    <RouteErrorBoundary fullPage resetKey={location.pathname}>
      <Suspense fallback={<RouteFallback fullPage />}>
        <Routes>
          <Route path="login" element={<AuthPage mode="signin" />} />
          <Route path="signup" element={<AuthPage mode="signup" />} />
          <Route path="account/reset" element={<AuthPage mode="reset" />} />
          <Route element={<AppLayout />}>
            <Route index element={<HomePage />} />
            <Route path="live" element={<LivePage />} />
            <Route path="matches" element={<MatchesPage />} />
            <Route path="matches/:matchId" element={<MatchDetailPage />} />
            <Route path="leagues" element={<LeaguesPage />} />
            <Route path="leagues/:leagueId" element={<LeagueDetailPage />} />
            <Route path="teams" element={<TeamsPage />} />
            <Route path="teams/:teamId" element={<TeamDetailPage />} />
            <Route path="players" element={<PlayersPage />} />
            <Route path="players/:playerId" element={<PlayerDetailPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="favorites" element={<FavoritesPage />} />
            <Route path="account" element={<AccountPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
    </RouteErrorBoundary>
  )
}
