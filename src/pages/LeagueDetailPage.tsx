import { useMemo } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ChevronRight,
  Goal,
  ListFilter,
  MapPin,
  Shield,
  Target,
  Trophy,
  Users,
} from 'lucide-react'
import { leagueTopScorers } from '../data/playerHighlights'
import { useFootballData } from '../context/FootballDataContext'
import { useFavorites } from '../context/FavoritesContext'
import { cn, formatMatchDateLabel, localizeCountry, localizeLeagueDescription, matchHasScore } from '../lib/utils'
import { FadeIn } from '../components/ui/FadeIn'
import { SectionHeader } from '../components/ui/SectionHeader'
import { StandingTable } from '../components/leagues/StandingTable'
import { ScorerRow } from '../components/players/ScorerRow'
import { MatchRow } from '../components/matches/MatchRow'
import { TeamCrest } from '../components/ui/TeamCrest'
import { FormPills } from '../components/ui/FormPills'
import { EmptyState } from '../components/ui/EmptyState'
import { AnimatedNumber } from '../components/ui/AnimatedNumber'
import { TabIndicator, TabPanel, useRovingTabs } from '../components/motion/AnimatedTabs'
import { FavoriteStar } from '../components/motion/FavoriteStar'
import { LazyChart } from '../components/charts/LazyChart'
import { LeagueGoalsByClubChart } from '../components/charts/lazy'

type Tab = 'overview' | 'standings' | 'fixtures' | 'stats'

const tabs: { id: Tab; icon: typeof Goal }[] = [
  { id: 'overview', icon: Trophy },
  { id: 'standings', icon: ListFilter },
  { id: 'fixtures', icon: CalendarDays },
  { id: 'stats', icon: BarChart3 },
]

const tabIds: Tab[] = ['overview', 'standings', 'fixtures', 'stats']

export function LeagueDetailPage() {
  const { t } = useTranslation()
  const { leagueId = 'premier-league' } = useParams()
  const navigate = useNavigate()
  const { getLeague, getTeam, matches, standings, teams: allTeams } = useFootballData()
  const league = getLeague(leagueId)
  const { isLeagueFavorite, toggleLeague } = useFavorites()
  const favorite = isLeagueFavorite(league.id)
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')
  const tab: Tab = tabs.some((item) => item.id === requestedTab) ? (requestedTab as Tab) : 'overview'
  const setTab = (next: Tab) => {
    setSearchParams(next === 'overview' ? {} : { tab: next }, { replace: true })
  }
  const handleTabKeyDown = useRovingTabs({
    tabs: tabIds,
    active: tab,
    onChange: setTab,
    idPrefix: 'league-tab',
  })

  const rows = standings[league.id] ?? []
  const leagueMatches = matches.filter((match) => match.leagueId === league.id)
  const teams = allTeams.filter((team) => team.leagueId === league.id)
  const scorers = leagueTopScorers[league.id] ?? []
  const playedMatches = leagueMatches.filter((match) => match.status !== 'scheduled')
  const goals = leagueMatches.reduce(
    (total, match) => total + (matchHasScore(match) ? match.homeScore + match.awayScore : 0),
    0,
  )
  const fixtures = leagueMatches
    .filter((match) => match.status !== 'finished')
    .sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff))
  const results = leagueMatches
    .filter((match) => match.status === 'finished')
    .sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff))

  const chartData = useMemo(
    () =>
      [...rows]
        .sort((a, b) => b.goalsFor - a.goalsFor)
        .map((row) => ({
          name: getTeam(row.teamId).code,
          goals: row.goalsFor,
          conceded: row.goalsAgainst,
          teamId: row.teamId,
        })),
    [rows, getTeam],
  )

  const fixtureGroups = Array.from(
    fixtures.reduce((map, match) => {
      const list = map.get(match.dateLabel) ?? []
      list.push(match)
      map.set(match.dateLabel, list)
      return map
    }, new Map<string, typeof fixtures>()),
  )

  return (
    <div className="space-y-8">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted transition hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {t('common.back')}
      </button>

      <section className="card relative overflow-hidden p-5 sm:p-7">
        <span
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{ background: `${league.accent}55` }}
        />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
                <MapPin className="h-3 w-3" />
                {localizeCountry(league.countryCode, league.country)}
              </span>
              <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
                {league.season}
              </span>
              <button
                type="button"
                onClick={() => toggleLeague(league.id)}
                aria-label={favorite ? t('favorites.remove') : t('favorites.add')}
                aria-pressed={favorite}
                className={cn(
                  'inline-flex h-7 w-7 items-center justify-center rounded-full border transition',
                  favorite
                    ? 'border-amber/30 bg-amber/10 text-amber'
                    : 'border-white/[0.07] bg-white/[0.03] text-muted hover:border-amber/25 hover:text-amber',
                )}
              >
                <FavoriteStar active={favorite} className="h-3.5 w-3.5" />
              </button>
            </div>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-4xl">
              {league.name}
            </h1>
            <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted">{localizeLeagueDescription(league.id, league.description)}</p>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
            {[
              { label: t('leagueDetail.clubs'), value: teams.length, icon: Users },
              { label: t('leagueDetail.matches'), value: playedMatches.length, icon: CalendarDays },
              { label: t('leagueDetail.goals'), value: goals, icon: Goal },
              { label: t('leagueDetail.avgPerMatch'), value: playedMatches.length ? goals / playedMatches.length : 0, decimals: 1, icon: Target },
            ].map((stat) => {
              const Icon = stat.icon
              return (
                <div
                  key={stat.label}
                  className="card-hover min-w-[110px] rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5"
                >
                  <div className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-[0.16em] text-muted">
                    <Icon className="h-3 w-3" />
                    {stat.label}
                  </div>
                  <div className="tabular mt-1 font-display text-xl font-extrabold text-white">
                    <AnimatedNumber value={stat.value} decimals={stat.decimals ?? 0} duration={0.95} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-3 border-b border-white/[0.05] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label={t('common.league')}
          onKeyDown={handleTabKeyDown}
          className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap"
        >
          {tabs.map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                id={`league-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`league-tabpanel-${item.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative inline-flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-[11px] font-semibold transition-colors duration-200 sm:py-2',
                  active
                    ? 'text-accent'
                    : 'text-muted hover:bg-white/[0.035] hover:text-slate-200',
                )}
              >
                {active && <TabIndicator layoutId="league-tab" className="rounded-lg" />}
                <Icon className="relative h-3.5 w-3.5" />
                <span className="relative">{t(`leagueDetail.${item.id}`)}</span>
              </button>
            )
          })}
        </div>
        <Link
          to="/analytics"
          className="inline-flex items-center gap-1.5 self-start text-[10px] font-bold uppercase tracking-[0.14em] text-muted transition hover:text-accent sm:self-auto"
        >
          {t('leagueDetail.leagueAnalytics')}
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <AnimatePresence mode="wait" initial={false}>
      {tab === 'overview' && (
        <TabPanel key="overview" id="league-tabpanel-overview" role="tabpanel" aria-labelledby="league-tab-overview">
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
            <div className="card overflow-hidden p-4">
              <SectionHeader
                icon={Trophy}
                title={t('leagueDetail.leagueTable')}
                subtitle={t('leagueDetail.currentStandings')}
                action={{ label: t('common.fullTable'), to: `/leagues/${league.id}?tab=standings` }}
                className="mb-2"
              />
              <button type="button" onClick={() => setTab('standings')} className="block w-full text-left">
                <StandingTable rows={rows} />
              </button>
            </div>

            <div className="card p-4">
              <SectionHeader
                icon={Goal}
                title={t('leagues.topScorers')}
                subtitle={league.shortName}
                action={{ label: t('common.players'), to: '/players' }}
                className="mb-2"
              />
              <div className="space-y-0.5">
                {scorers.slice(0, 6).map((player, index) => (
                  <ScorerRow key={player.id} player={player} rank={index + 1} metric="goals" />
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-5 lg:grid-cols-2">
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.05] px-4 py-3.5">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <CalendarDays className="h-4 w-4 text-accent" />
                  {t('leagueDetail.upcomingFixtures')}
                </h3>
                <button
                  type="button"
                  onClick={() => setTab('fixtures')}
                  className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
                >
                  {t('common.all')}
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
              <div className="space-y-0.5 p-2">
                {fixtures.slice(0, 4).map((match) => (
                  <MatchRow key={match.id} match={match} />
                ))}
                {fixtures.length === 0 && (
                  <p className="px-3 py-6 text-center text-xs text-muted">{t('leagueDetail.noUpcoming')}</p>
                )}
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.05] px-4 py-3.5">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <ListFilter className="h-4 w-4 text-accent" />
                  {t('leagueDetail.latestResults')}
                </h3>
                <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">{t('leagueDetail.fullTime')}</span>
              </div>
              <div className="space-y-0.5 p-2">
                {results.slice(0, 4).map((match) => (
                  <MatchRow key={match.id} match={match} />
                ))}
                {results.length === 0 && (
                  <p className="px-3 py-6 text-center text-xs text-muted">{t('leagueDetail.noResults')}</p>
                )}
              </div>
            </div>
          </div>
        </TabPanel>
      )}

      {tab === 'standings' && (
        <TabPanel key="standings" id="league-tabpanel-standings" role="tabpanel" aria-labelledby="league-tab-standings">
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.6fr)]">
            <div className="card overflow-hidden">
              <div className="border-b border-white/[0.05] px-4 py-4">
                <h2 className="font-display text-base font-bold text-white">{t('matchDetail.table', { league: league.name })}</h2>
                <p className="mt-0.5 text-[11px] text-muted">
                  {t('leagueDetail.tableSub', { season: league.season, count: rows.length })}
                </p>
              </div>
              <div className="p-3">
                <StandingTable rows={rows} highlightTop={4} />
              </div>
            </div>

            <div className="space-y-4">
              <div className="card p-4">
                <SectionHeader icon={Shield} title={t('leagueDetail.formGuide')} className="mb-2" />
                <div className="space-y-1.5">
                  {rows.map((row) => {
                    const team = getTeam(row.teamId)
                    return (
                      <Link
                        key={row.teamId}
                        to={`/teams/${team.id}`}
                        className="group flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition hover:bg-white/[0.035]"
                      >
                        <TeamCrest team={team} size="xs" />
                        <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-slate-300 group-hover:text-white">
                          {team.shortName}
                        </span>
                        <FormPills form={row.form} size="xs" />
                      </Link>
                    )
                  })}
                </div>
              </div>

              <div className="card p-4">
                <SectionHeader icon={Trophy} title={t('leagueDetail.competitionInfo')} className="mb-2" />
                <dl className="space-y-2 text-[11px]">
                  {[
                    { label: t('leagueDetail.country'), value: localizeCountry(league.countryCode, league.country) },
                    { label: t('common.season'), value: league.season },
                    { label: t('leagueDetail.clubs2'), value: t('leagueDetail.clubsTracked', { count: teams.length }) },
                    { label: t('leagueDetail.totalGoals'), value: goals },
                    { label: t('leagueDetail.matchesPlayed'), value: playedMatches.length },
                  ].map((item) => (
                    <div key={item.label} className="flex items-center justify-between gap-3">
                      <dt className="text-muted">{item.label}</dt>
                      <dd className="font-semibold text-slate-200">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </TabPanel>
      )}

      {tab === 'fixtures' && (
        <TabPanel key="fixtures" id="league-tabpanel-fixtures" role="tabpanel" aria-labelledby="league-tab-fixtures">
          {fixtureGroups.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title={t('leagueDetail.noFixtures')}
              description={t('leagueDetail.noFixturesText')}
            />
          ) : (
            <div className="grid gap-5 xl:grid-cols-2">
              {fixtureGroups.map(([dateLabel, dayMatches]) => (
                <div key={dateLabel} className="card overflow-hidden">
                  <div className="flex items-center justify-between border-b border-white/[0.05] px-4 py-3.5">
                    <h3 className="font-display text-sm font-bold text-white">{formatMatchDateLabel(dateLabel)}</h3>
                    <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
                      {t('matches.fixtures', { count: dayMatches.length })}
                    </span>
                  </div>
                  <div className="space-y-0.5 p-2">
                    {dayMatches.map((match) => (
                      <MatchRow key={match.id} match={match} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 card overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.05] px-4 py-3.5">
              <h3 className="font-display text-sm font-bold text-white">{t('leagueDetail.recentResults')}</h3>
              <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">{t('leagueDetail.fullTime')}</span>
            </div>
            <div className="grid gap-x-4 p-2 md:grid-cols-2">
              {results.map((match) => (
                <MatchRow key={match.id} match={match} />
              ))}
              {results.length === 0 && (
                <p className="px-3 py-6 text-center text-xs text-muted md:col-span-2">{t('leagueDetail.noResults')}</p>
              )}
            </div>
          </div>
        </TabPanel>
      )}

      {tab === 'stats' && (
        <TabPanel key="stats" id="league-tabpanel-stats" role="tabpanel" aria-labelledby="league-tab-stats">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: t('leagueDetail.goalsScored'), value: goals, hint: t('leagueDetail.allPlayed') },
              { label: t('leagueDetail.goalsPerMatch'), value: playedMatches.length ? goals / playedMatches.length : 0, decimals: 2, hint: t('leagueDetail.leagueAverage') },
              { label: t('leagueDetail.clubsTracked', { count: teams.length }), value: teams.length, hint: t('leagueDetail.inThisDemo') },
              { label: t('leagueDetail.topAttack'), value: chartData[0]?.name ?? '—', hint: t('matches.goals', { count: chartData[0]?.goals ?? 0 }) },
            ].map((stat) => (
              <div key={stat.label} className="card card-spotlight p-4">
                <div className="label">{stat.label}</div>
                <div className="tabular mt-1 font-display text-2xl font-extrabold text-white">
                  {typeof stat.value === 'number' ? (
                    <AnimatedNumber value={stat.value} decimals={stat.decimals ?? 0} duration={0.95} />
                  ) : (
                    stat.value
                  )}
                </div>
                <div className="mt-0.5 text-[10px] text-muted">{stat.hint}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
            <div className="card p-4">
              <SectionHeader icon={BarChart3} title={t('leagueDetail.goalsByClub')} subtitle={t('leagueDetail.scoredVsConceded')} className="mb-4" />
              <LazyChart className="h-[300px] w-full">
                <LeagueGoalsByClubChart data={chartData} />
              </LazyChart>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Goal} title={t('leagueDetail.leadingScorers')} subtitle={t('leagueDetail.goalsInLeague')} className="mb-2" />
              <div className="space-y-0.5">
                {scorers.slice(0, 7).map((player, index) => (
                  <ScorerRow key={player.id} player={player} rank={index + 1} metric="goals" />
                ))}
              </div>
            </div>
          </div>
        </TabPanel>
      )}
      </AnimatePresence>
    </div>
  )
}
