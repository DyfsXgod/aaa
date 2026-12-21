import { useMemo } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Building2,
  ListOrdered,
  MapPin,
  Trophy,
  Users,
} from 'lucide-react'
import { useFootballData } from '../context/FootballDataContext'
import { useFavorites } from '../context/FavoritesContext'
import { playersForTeam } from '../data/playerCollections'
import { useLeaguePlayers } from '../lib/usePlayerData'
import { buildTeamAnalytics } from '../lib/teamAnalytics'
import { cn, localizeCountry } from '../lib/utils'
import { easeOut } from '../lib/motion'
import { CoachAvatar } from '../components/teams/CoachAvatar'
import { TeamDetailsTab } from '../components/teams/TeamDetailsTab'
import { TeamMatchesPanel } from '../components/teams/TeamMatchesPanel'
import { TeamSquadPanel, TeamStatisticsPanel } from '../components/teams/TeamAnalyticsPanel'
import { TeamStandingsTab } from '../components/teams/TeamStandingsTab'
import { CountryFlag } from '../components/ui/CountryFlag'
import { TeamCrest } from '../components/ui/TeamCrest'
import { DataError, DataLoading } from '../components/ui/DataState'
import { TabIndicator, TabPanel, useRovingTabs } from '../components/motion/AnimatedTabs'
import { FavoriteStar } from '../components/motion/FavoriteStar'

const positionOrder = { GK: 0, DF: 1, MF: 2, FW: 3 } as const

type TeamTab = 'standings' | 'statistics' | 'players' | 'details'

const tabIds: TeamTab[] = ['standings', 'statistics', 'players', 'details']

const tabIcons = {
  standings: ListOrdered,
  statistics: BarChart3,
  players: Users,
  details: Building2,
} as const

export function TeamDetailPage() {
  const { t } = useTranslation()
  const { teamId = 'arsenal' } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { getTeam, getLeague, matches, standings } = useFootballData()
  const reduce = useReducedMotion()

  const team = getTeam(teamId)
  const league = getLeague(team.leagueId)
  const country = localizeCountry(league.countryCode, league.country)
  const tabParam = searchParams.get('tab')
  const activeTab: TeamTab = tabIds.includes(tabParam as TeamTab)
    ? (tabParam as TeamTab)
    : 'standings'
  const needsSquad = activeTab !== 'standings'
  const {
    players: leaguePlayers,
    loading: squadLoading,
    error: squadError,
    retry: retrySquad,
  } = useLeaguePlayers(team.leagueId, needsSquad)
  const squad = useMemo(
    () =>
      playersForTeam(leaguePlayers, team.id).sort(
        (a, b) =>
          positionOrder[a.position] - positionOrder[b.position] ||
          b.stats.goals - a.stats.goals ||
          a.name.localeCompare(b.name),
      ),
    [leaguePlayers, team.id],
  )
  const standing = useMemo(
    () => (standings[team.leagueId] ?? []).find((row) => row.teamId === team.id),
    [standings, team.id, team.leagueId],
  )
  const teamMatches = useMemo(
    () => matches.filter((match) => match.homeTeamId === team.id || match.awayTeamId === team.id),
    [matches, team.id],
  )
  const analytics = useMemo(
    () =>
      needsSquad && !squadLoading && !squadError
        ? buildTeamAnalytics(team, matches, standing, squad)
        : null,
    [needsSquad, squadLoading, squadError, team, matches, standing, squad],
  )
  const { isTeamFavorite, toggleTeam } = useFavorites()
  const favorite = isTeamFavorite(team.id)

  function selectTab(next: TeamTab) {
    const nextParams = new URLSearchParams(searchParams)
    if (next === 'standings') nextParams.delete('tab')
    else nextParams.set('tab', next)
    setSearchParams(nextParams, { replace: true })
  }

  const handleTabKeyDown = useRovingTabs({
    tabs: tabIds,
    active: activeTab,
    onChange: selectTab,
    idPrefix: 'team-tab',
  })

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted transition hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {t('common.back')}
      </button>

      <motion.section
        initial={reduce ? false : { opacity: 0, y: 14, scale: 0.995 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: easeOut }}
        className="card card-spotlight relative overflow-hidden p-5 sm:p-7"
      >
        <span
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{ background: `${team.colors.primary}55` }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full blur-3xl"
          style={{ background: `${team.colors.primary}18` }}
        />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 flex-col items-start gap-4 sm:flex-row sm:items-start">
            <TeamCrest team={team} size="xl" glow />
            <div className="min-w-0">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                <h1 className="min-w-0 break-words font-display text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-4xl">
                  {team.name}
                </h1>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.035] px-2.5 py-1 text-[10px] font-semibold text-slate-200">
                  <CountryFlag code={league.countryCode} title={country} />
                  <span>{country}</span>
                </span>
              </div>

              <div className="mt-3 flex min-w-0 items-center gap-2.5">
                <CoachAvatar name={team.coach} photoUrl={team.coachPhotoUrl} size="md" />
                <div className="min-w-0">
                  <div className="text-[8px] font-bold uppercase tracking-[0.14em] text-muted">
                    {t('teamDetail.headCoach')}
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[13px] font-semibold text-slate-100">
                    <span className="truncate">{team.coach}</span>
                    {team.coachNationality && (
                      <span className="text-[10px] font-medium text-muted">
                        · {localizeCountry(team.coachCountryCode ?? '', team.coachNationality)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-muted">
                <Link
                  to={`/leagues/${league.id}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-slate-300 transition hover:text-accent"
                >
                  <Trophy className="h-3 w-3" />
                  {league.name}
                </Link>
                <span className="text-white/15">·</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {team.city}
                </span>
                <span className="text-white/15">·</span>
                <span className="inline-flex min-w-0 items-center gap-1">
                  <Building2 className="h-3 w-3 shrink-0" />
                  <span className="break-words">{team.stadium}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => toggleTeam(team.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[11px] font-bold transition',
                favorite
                  ? 'border-amber/30 bg-amber/10 text-amber'
                  : 'border-white/[0.08] bg-white/[0.04] text-slate-200 hover:border-amber/30 hover:text-amber',
              )}
            >
              <FavoriteStar active={favorite} className="h-4 w-4" />
              {favorite ? t('teamDetail.following') : t('teamDetail.follow')}
            </button>
            <Link
              to={`/leagues/${league.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2.5 text-[11px] font-semibold text-slate-200 transition hover:bg-white/[0.07]"
            >
              {t('teamDetail.leagueTable')}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </motion.section>

      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <div
            role="tablist"
            aria-label={t('teamDetail.tabs.ariaLabel')}
            onKeyDown={handleTabKeyDown}
            className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/[0.06] bg-panel/70 p-1.5 sm:grid-cols-4"
          >
            {tabIds.map((id) => {
              const Icon = tabIcons[id]
              const active = activeTab === id
              return (
                <button
                  key={id}
                  id={`team-tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`team-tabpanel-${id}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => selectTab(id)}
                  className={cn(
                    'relative inline-flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-[10px] font-semibold transition-colors duration-200 active:scale-[0.985] sm:px-3 sm:text-[11px]',
                    active ? 'text-accent' : 'text-muted hover:bg-white/[0.035] hover:text-slate-200',
                  )}
                >
                  {active && <TabIndicator layoutId="team-detail-tab-pill" />}
                  <Icon className="relative h-3.5 w-3.5 shrink-0" />
                  <span className="relative truncate">{t(`teamDetail.tabs.${id}`)}</span>
                </button>
              )
            })}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <TabPanel
              key={`${team.id}-${activeTab}`}
              id={`team-tabpanel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`team-tab-${activeTab}`}
              className="min-w-0"
            >
              {activeTab === 'standings' && (
                <TeamStandingsTab
                  team={team}
                  league={league}
                  standing={standing}
                  rows={standings[team.leagueId] ?? []}
                />
              )}
              {activeTab === 'statistics' && (
                squadLoading ? (
                  <DataLoading compact />
                ) : squadError ? (
                  <DataError compact onRetry={retrySquad} />
                ) : analytics ? (
                  <TeamStatisticsPanel analytics={analytics} />
                ) : null
              )}
              {activeTab === 'players' && (
                squadLoading ? (
                  <DataLoading compact />
                ) : squadError ? (
                  <DataError compact onRetry={retrySquad} />
                ) : analytics ? (
                  <TeamSquadPanel analytics={analytics} />
                ) : null
              )}
              {activeTab === 'details' && (
                squadLoading ? (
                  <DataLoading compact />
                ) : squadError ? (
                  <DataError compact onRetry={retrySquad} />
                ) : (
                  <TeamDetailsTab team={team} league={league} squad={squad} />
                )
              )}
            </TabPanel>
          </AnimatePresence>
        </div>

        <TeamMatchesPanel key={team.id} team={team} matches={teamMatches} />
      </div>
    </div>
  )
}
