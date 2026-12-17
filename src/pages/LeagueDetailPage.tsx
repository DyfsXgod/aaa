import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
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
  Star,
  Target,
  Trophy,
  Users,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { playersInLeague } from '../data'
import { useFootballData } from '../context/FootballDataContext'
import { useFavorites } from '../context/FavoritesContext'
import { axisTickStyle, chartTooltipStyle, gridStroke } from '../lib/chart'
import { cn, formatMatchDateLabel, formatNumber, localizeCountry, localizeLeagueDescription } from '../lib/utils'
import { FadeIn } from '../components/ui/FadeIn'
import { SectionHeader } from '../components/ui/SectionHeader'
import { StandingTable } from '../components/leagues/StandingTable'
import { ScorerRow } from '../components/players/ScorerRow'
import { MatchRow } from '../components/matches/MatchRow'
import { TeamCrest } from '../components/ui/TeamCrest'
import { FormPills } from '../components/ui/FormPills'
import { EmptyState } from '../components/ui/EmptyState'

type Tab = 'overview' | 'standings' | 'fixtures' | 'stats'

const tabs: { id: Tab; icon: typeof Goal }[] = [
  { id: 'overview', icon: Trophy },
  { id: 'standings', icon: ListFilter },
  { id: 'fixtures', icon: CalendarDays },
  { id: 'stats', icon: BarChart3 },
]

export function LeagueDetailPage() {
  const { t } = useTranslation()
  const { leagueId = 'premier-league' } = useParams()
  const navigate = useNavigate()
  const { getLeague, getTeam, matches, standings, teams: allTeams } = useFootballData()
  const league = getLeague(leagueId)
  const { isLeagueFavorite, toggleLeague } = useFavorites()
  const favorite = isLeagueFavorite(league.id)
  const [tab, setTab] = useState<Tab>('overview')
  const reduce = useReducedMotion()

  const rows = standings[league.id] ?? []
  const leagueMatches = matches.filter((match) => match.leagueId === league.id)
  const teams = allTeams.filter((team) => team.leagueId === league.id)
  const scorers = [...playersInLeague(league.id)].sort((a, b) => b.stats.goals - a.stats.goals)
  const playedMatches = leagueMatches.filter((match) => match.status !== 'scheduled')
  const goals = leagueMatches
    .filter((match) => match.status !== 'scheduled')
    .reduce((total, match) => total + match.homeScore + match.awayScore, 0)
  const fixtures = leagueMatches.filter((match) => match.status !== 'finished')
  const results = leagueMatches.filter((match) => match.status === 'finished')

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
                <Star className={cn('h-3.5 w-3.5', favorite && 'fill-current')} />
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
              { label: t('leagueDetail.avgPerMatch'), value: formatNumber(playedMatches.length ? goals / playedMatches.length : 0, 1), icon: Target },
            ].map((stat) => {
              const Icon = stat.icon
              return (
                <div
                  key={stat.label}
                  className="min-w-[110px] rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5"
                >
                  <div className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-[0.16em] text-muted">
                    <Icon className="h-3 w-3" />
                    {stat.label}
                  </div>
                  <div className="tabular mt-1 font-display text-xl font-extrabold text-white">{stat.value}</div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-3 border-b border-white/[0.05] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="no-scrollbar flex gap-1 overflow-x-auto">
          {tabs.map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-[11px] font-semibold transition-colors duration-200',
                  active
                    ? 'text-accent'
                    : 'text-muted hover:bg-white/[0.035] hover:text-slate-200',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="league-tab"
                    className="absolute inset-0 rounded-lg bg-accent/10 ring-1 ring-inset ring-accent/20"
                    transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 38 }}
                  />
                )}
                <Icon className="relative h-3.5 w-3.5" />
                <span className="relative">{t(`leagueDetail.${item.id}`)}</span>
              </button>
            )
          })}
        </div>
        <Link
          to="/analytics"
          className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted transition hover:text-accent"
        >
          {t('leagueDetail.leagueAnalytics')}
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <AnimatePresence mode="wait" initial={false}>
      {tab === 'overview' && (
        <motion.div key="overview" initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 1 } : { opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
            <div className="card overflow-hidden p-4">
              <SectionHeader
                icon={Trophy}
                title={t('leagueDetail.leagueTable')}
                subtitle={t('leagueDetail.currentStandings')}
                action={{ label: t('common.fullTable'), to: `/leagues/${league.id}` }}
                className="mb-2"
              />
              <button type="button" onClick={() => setTab('standings')} className="block w-full text-left">
                <StandingTable rows={rows.slice(0, 6)} />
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
        </motion.div>
      )}

      {tab === 'standings' && (
        <motion.div key="standings" initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 1 } : { opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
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
        </motion.div>
      )}

      {tab === 'fixtures' && (
        <motion.div key="fixtures" initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 1 } : { opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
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
            </div>
          </div>
        </motion.div>
      )}

      {tab === 'stats' && (
        <motion.div key="stats" initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 1 } : { opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: t('leagueDetail.goalsScored'), value: goals, hint: t('leagueDetail.allPlayed') },
              { label: t('leagueDetail.goalsPerMatch'), value: formatNumber(playedMatches.length ? goals / playedMatches.length : 0, 2), hint: t('leagueDetail.leagueAverage') },
              { label: t('leagueDetail.clubsTracked', { count: teams.length }), value: teams.length, hint: t('leagueDetail.inThisDemo') },
              { label: t('leagueDetail.topAttack'), value: chartData[0]?.name ?? '—', hint: t('matches.goals', { count: chartData[0]?.goals ?? 0 }) },
            ].map((stat) => (
              <div key={stat.label} className="card p-4">
                <div className="label">{stat.label}</div>
                <div className="tabular mt-1 font-display text-2xl font-extrabold text-white">{stat.value}</div>
                <div className="mt-0.5 text-[10px] text-muted">{stat.hint}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
            <div className="card p-4">
              <SectionHeader icon={BarChart3} title={t('leagueDetail.goalsByClub')} subtitle={t('leagueDetail.scoredVsConceded')} className="mb-4" />
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis dataKey="name" tick={axisTickStyle} axisLine={false} tickLine={false} />
                    <YAxis tick={axisTickStyle} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      labelStyle={{ color: '#7c8d83' }}
                      cursor={{ fill: 'rgba(255,255,255,.03)' }}
                    />
                    <Bar dataKey="goals" name={t('leagueDetail.goals2')} radius={[4, 4, 0, 0]}>
                      {chartData.map((entry) => (
                        <Cell key={entry.teamId} fill={entry.teamId === chartData[0]?.teamId ? '#3ddc84' : '#2f7d55'} />
                      ))}
                    </Bar>
                    <Bar dataKey="conceded" name={t('leagueDetail.conceded')} fill="rgba(255,255,255,.12)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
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
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  )
}
