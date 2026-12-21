import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Star,
  Trash2,
  Trophy,
  UserRound,
  Users,
} from 'lucide-react'
import { useFootballData } from '../context/FootballDataContext'
import { useFavorites } from '../context/FavoritesContext'
import { useAuth } from '../context/AuthContext'
import { useAllPlayers } from '../lib/usePlayerData'
import { PageHeader } from '../components/ui/PageHeader'
import { SectionHeader } from '../components/ui/SectionHeader'
import { FadeIn } from '../components/ui/FadeIn'
import { EmptyState } from '../components/ui/EmptyState'
import { DataError, DataLoading } from '../components/ui/DataState'
import { TeamCard } from '../components/teams/TeamCard'
import { LeagueCard } from '../components/leagues/LeagueCard'
import { PlayerAvatar } from '../components/ui/PlayerAvatar'
import { MatchRow } from '../components/matches/MatchRow'

export function FavoritesPage() {
  const { user } = useAuth()
  return user ? <AuthenticatedFavoritesPage /> : <FavoritesGuestPage />
}

function FavoritesGuestPage() {
  const { t } = useTranslation()
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('nav.yourSpace')}
        title={t('favorites.title')}
        description={t('favorites.description')}
      />
      <FadeIn>
        <div className="card relative overflow-hidden px-6 py-12 text-center sm:px-10 sm:py-16">
          <span className="pointer-events-none absolute left-1/2 top-0 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/10 blur-3xl" />
          <div className="relative mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
            <Star className="h-6 w-6" />
          </div>
          <h2 className="relative mx-auto mt-5 max-w-lg font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            {t('favorites.guestEmptyTitle')}
          </h2>
          <p className="relative mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted">
            {t('favorites.guestEmptyText')}
          </p>
          <div className="relative mt-7 flex flex-col justify-center gap-2.5 sm:flex-row">
            <Link
              to="/signup"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-bold text-ink transition hover:bg-accentStrong active:scale-[0.98]"
            >
              {t('auth.signUp')}
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] px-5 py-3 text-sm font-semibold text-slate-200 transition hover:border-accent/30 hover:text-accent active:scale-[0.98]"
            >
              {t('auth.signIn')}
            </Link>
          </div>
        </div>
      </FadeIn>
    </div>
  )
}

function AuthenticatedFavoritesPage() {
  const { t } = useTranslation()
  const { teamIds, matchIds, playerIds, leagueIds, favoriteCount, clearAll, togglePlayer } = useFavorites()
  const { teams, matches, leagues, getTeam } = useFootballData()
  const {
    players,
    loading: playersLoading,
    error: playersError,
    retry: retryPlayers,
  } = useAllPlayers(playerIds.length > 0)
  const favoriteTeams = teamIds.filter((id) => teams.some((team) => team.id === id)).map(getTeam)
  const favoriteMatches = matchIds.flatMap((id) => matches.filter((match) => match.id === id))
  const favoriteLeagues = leagues.filter((league) => leagueIds.includes(league.id))
  const favoritePlayers = players.filter((player) => playerIds.includes(player.id))
  const liveCount = favoriteMatches.filter(
    (match) => match.status === 'live' || match.status === 'halftime',
  ).length

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('nav.yourSpace')}
        title={t('favorites.title')}
        description={t('favorites.description')}
        actions={
          <>
            <Link
              to="/teams"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
            >
              <Users className="h-3.5 w-3.5" />
              {t('favorites.browseClubs')}
            </Link>
            {favoriteCount > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-danger/20 bg-danger/[0.06] px-3 py-2 text-[11px] font-semibold text-danger transition hover:bg-danger/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t('favorites.clearAll')}
              </button>
            )}
          </>
        }
      />

      <FadeIn>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: t('favorites.followedClubs'), value: favoriteTeams.length, icon: Users },
            { label: t('favorites.savedMatches'), value: favoriteMatches.length, icon: CalendarDays },
            { label: t('favorites.liveNow'), value: liveCount, icon: Star },
          ].map((stat) => {
            const Icon = stat.icon
            return (
              <div key={stat.label} className="card flex items-center gap-3 p-4">
                <span className="grid h-10 w-10 place-items-center rounded-xl border border-accent/15 bg-accent/10 text-accent">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <div className="label">{stat.label}</div>
                  <div className="tabular mt-0.5 font-display text-xl font-extrabold text-white">{stat.value}</div>
                </div>
              </div>
            )
          })}
        </div>
      </FadeIn>

      <FadeIn delay={0.04}>
        <SectionHeader
          icon={Users}
          title={t('favorites.followedClubs')}
          subtitle={t('favorites.followedClubsSub')}
          action={{ label: t('favorites.addClub'), to: '/teams' }}
        />
        {favoriteTeams.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {favoriteTeams.map((team) => (
              <TeamCard key={team.id} team={team} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Users}
            title={t('favorites.noClubs')}
            description={t('favorites.noClubsText')}
            action={{ label: t('favorites.exploreTeams'), to: '/teams' }}
          />
        )}
      </FadeIn>

      <FadeIn delay={0.06}>
        <SectionHeader
          icon={Trophy}
          title={t('favorites.followedLeagues')}
          subtitle={t('favorites.followedLeaguesSub')}
          action={{ label: t('favorites.exploreLeagues'), to: '/leagues' }}
        />
        {favoriteLeagues.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {favoriteLeagues.map((league) => (
              <LeagueCard key={league.id} league={league} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Trophy}
            title={t('favorites.noLeagues')}
            description={t('favorites.noLeaguesText')}
            action={{ label: t('favorites.exploreLeagues'), to: '/leagues' }}
          />
        )}
      </FadeIn>

      <FadeIn delay={0.07}>
        <SectionHeader
          icon={UserRound}
          title={t('favorites.savedPlayers')}
          subtitle={t('favorites.playersSub')}
          action={{ label: t('favorites.explorePlayers'), to: '/players' }}
        />
        {playerIds.length > 0 && playersLoading ? (
          <DataLoading compact />
        ) : playerIds.length > 0 && playersError ? (
          <DataError compact onRetry={retryPlayers} />
        ) : favoritePlayers.length > 0 ? (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {favoritePlayers.map((player) => (
              <div key={player.id} className="card flex items-center gap-3 p-3">
                <Link to={`/players/${player.id}`} className="group flex min-w-0 flex-1 items-center gap-3">
                  <PlayerAvatar player={player} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-semibold text-slate-200 group-hover:text-white">
                      {player.name}
                    </span>
                    <span className="block break-words text-[10px] leading-snug text-muted">
                      {getTeam(player.teamId).name} · {player.stats.goals} {t('players.goals')} · {player.stats.assists}{' '}
                      {t('players.assists')}
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => togglePlayer(player.id)}
                  aria-label={t('favorites.remove')}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-amber/30 bg-amber/10 text-amber transition hover:bg-amber/15"
                >
                  <Star className="h-3.5 w-3.5 fill-current" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={UserRound}
            title={t('favorites.noPlayers')}
            description={t('favorites.noPlayersText')}
            action={{ label: t('favorites.explorePlayers'), to: '/players' }}
          />
        )}
      </FadeIn>

      <FadeIn delay={0.08}>
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.05] px-4 py-4">
            <SectionHeader
              icon={CalendarDays}
              title={t('favorites.savedMatches')}
              subtitle={t('favorites.savedMatchesSub', { count: favoriteMatches.length })}
              className="mb-0"
            />
            <Link
              to="/matches"
              className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted transition hover:text-accent"
            >
              {t('common.allMatches')}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {favoriteMatches.length > 0 ? (
            <div className="grid gap-x-4 p-2 md:grid-cols-2">
              {favoriteMatches.map((match) => (
                <MatchRow key={match.id} match={match} showLeague />
              ))}
            </div>
          ) : (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-semibold text-white">{t('favorites.noMatches')}</p>
              <p className="mt-1 text-xs text-muted">{t('favorites.noMatchesText')}</p>
              <Link
                to="/matches"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-ink transition hover:bg-accentStrong"
              >
                {t('favorites.browseMatches')}
              </Link>
            </div>
          )}
        </div>
      </FadeIn>

      <FadeIn delay={0.12}>
        <SectionHeader icon={Star} title={t('favorites.keepExploring')} subtitle={t('favorites.keepExploringSub')} />
        <div className="grid gap-3 md:grid-cols-3">
          {[
            {
              to: '/leagues',
              label: t('favorites.competitions'),
              description: t('favorites.competitionsSub'),
              icon: Trophy,
            },
            {
              to: '/players',
              label: t('favorites.playerDatabase'),
              description: t('favorites.playerDatabaseSub'),
              icon: UserRound,
            },
            {
              to: '/analytics',
              label: t('favorites.analyticsHub'),
              description: t('favorites.analyticsHubSub'),
              icon: BarChart3,
            },
          ].map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                className="card card-hover group flex items-center gap-3 p-4"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-accent">
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-semibold text-slate-200 group-hover:text-white">
                    {item.label}
                  </span>
                  <span className="block break-words text-[10px] leading-snug text-muted">{item.description}</span>
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
              </Link>
            )
          })}
        </div>
      </FadeIn>
    </div>
  )
}
