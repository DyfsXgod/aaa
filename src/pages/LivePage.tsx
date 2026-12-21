import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  Clock3,
  Goal,
  Radio,
  Square,
  Target,
} from 'lucide-react'
import { cn, matchHasScore } from '../lib/utils'
import { hasValidMatchStats } from '../lib/teamAnalytics'
import { useFootballData } from '../context/FootballDataContext'
import { useFavorites } from '../context/FavoritesContext'
import { PageHeader } from '../components/ui/PageHeader'
import { EmptyState } from '../components/ui/EmptyState'
import { StatTile } from '../components/ui/StatTile'
import { StatBar } from '../components/ui/StatBar'
import { FilterChips } from '../components/ui/FilterChips'
import { FadeIn } from '../components/ui/FadeIn'
import { Reveal, StaggerGroup, StaggerItem } from '../components/ui/Reveal'
import { SectionHeader } from '../components/ui/SectionHeader'
import { LeagueBadge } from '../components/ui/LeagueBadge'
import { TeamCrest } from '../components/ui/TeamCrest'
import { LiveMatchCard } from '../components/matches/LiveMatchCard'
import { Scoreboard } from '../components/matches/Scoreboard'
import { MatchTimeline } from '../components/matches/MatchTimeline'
import { StandingTable } from '../components/leagues/StandingTable'
import { FavoriteStar } from '../components/motion/FavoriteStar'

export function LivePage() {
  const { t } = useTranslation()
  const [leagueFilter, setLeagueFilter] = useState('all')
  const { getLeague, getTeam, leagues, liveMatches, standings, todayMatches } = useFootballData()
  const { isMatchFavorite, toggleMatch } = useFavorites()

  const filtered = leagueFilter === 'all' ? liveMatches : liveMatches.filter((m) => m.leagueId === leagueFilter)
  const spotlight = filtered[0] ?? liveMatches[0]
  const scheduledToday = todayMatches.filter((match) => match.status === 'scheduled')
  const favorite = spotlight ? isMatchFavorite(spotlight.id) : false

  const liveGoals = liveMatches.reduce(
    (total, match) =>
      total + (matchHasScore(match) ? match.homeScore + match.awayScore : 0),
    0,
  )
  const statsMatches = liveMatches.filter(hasValidMatchStats)
  const liveXG = statsMatches.reduce(
    (total, match) => total + match.stats.xG[0] + match.stats.xG[1],
    0,
  )
  const redCards = statsMatches.reduce(
    (total, match) => total + match.stats.redCards[0] + match.stats.redCards[1],
    0,
  )
  const spotlightStats = spotlight && hasValidMatchStats(spotlight) ? spotlight.stats : null

  const leagueOptions = [
    { value: 'all', label: t('common.allCompetitions'), count: liveMatches.length },
    ...leagues
      .filter((league) => liveMatches.some((match) => match.leagueId === league.id))
      .map((league) => ({
        value: league.id,
        label: league.code,
        count: liveMatches.filter((match) => match.leagueId === league.id).length,
      })),
  ]

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('live.kicker')}
        title={t('live.title')}
        description={t('live.description')}
        actions={
          <>
            <span className="inline-flex items-center gap-2 rounded-xl border border-accent/20 bg-accent/[0.07] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              {t('live.demoFeed')}
            </span>
            <Link
              to="/matches"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-300 transition hover:border-white/15 hover:text-white"
            >
              {t('common.fullSchedule')}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </>
        }
      />

      <Reveal>
        <StaggerGroup className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" stagger={0.06}>
          <StaggerItem><StatTile label={t('live.matchesLive')} value={liveMatches.length} hint={t('live.acrossEurope')} icon={Radio} tone="accent" /></StaggerItem>
          <StaggerItem><StatTile label={t('live.goalsInPlay')} value={liveGoals} hint={t('live.andCounting')} icon={Goal} tone="accent" /></StaggerItem>
          <StaggerItem><StatTile label={t('live.combinedXg')} value={statsMatches.length > 0 ? liveXG.toFixed(1) : '—'} hint={t('live.expectedGoals')} icon={Target} tone="blue" /></StaggerItem>
          <StaggerItem><StatTile label={t('live.redCards')} value={redCards} hint={t('live.thisEvening')} icon={Square} tone="rose" /></StaggerItem>
        </StaggerGroup>
      </Reveal>

      <FadeIn delay={0.05}>
        <div className="flex flex-col gap-3 border-b border-white/[0.05] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <FilterChips options={leagueOptions} value={leagueFilter} onChange={setLeagueFilter} />
          <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            <Clock3 className="h-3 w-3" />
            {t('live.updatedJustNow')}
          </span>
        </div>
      </FadeIn>

      <Reveal delay={0.08}>
        {filtered.length === 0 ? (
          <EmptyState
            icon={Radio}
            title={t('live.noLive')}
            description={t('live.noLiveText')}
            action={{ label: t('common.fullSchedule'), to: '/matches' }}
          />
        ) : (
          <StaggerGroup className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" stagger={0.05}>
            {filtered.map((match) => (
              <StaggerItem key={match.id}>
                <LiveMatchCard match={match} featured={match.id === spotlight?.id} />
              </StaggerItem>
            ))}
          </StaggerGroup>
        )}
      </Reveal>

      {spotlight && (
        <FadeIn delay={0.12}>
          <SectionHeader
            icon={Activity}
            title={t('live.spotlight')}
            subtitle={`${getTeam(spotlight.homeTeamId).name} ${t('common.vs')} ${getTeam(spotlight.awayTeamId).name}`}
            action={{ label: t('common.openFullMatch'), to: `/matches/${spotlight.id}` }}
          />
          <Scoreboard
            match={spotlight}
            actions={
              <button
                type="button"
                onClick={() => toggleMatch(spotlight.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] transition',
                  favorite
                    ? 'border-amber/25 bg-amber/10 text-amber'
                    : 'border-white/10 bg-white/[0.04] text-muted hover:text-amber',
                )}
              >
                <FavoriteStar active={favorite} className="h-3 w-3" />
                {favorite ? t('common.saved') : t('live.saveMatch')}
              </button>
            }
          />

          <div className="mt-4 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="card p-4 sm:p-5">
              <h3 className="mb-4 font-display text-sm font-bold text-white">{t('live.keyEvents')}</h3>
              <MatchTimeline match={spotlight} limit={6} />
            </div>
            <div className="card p-4 sm:p-5">
              <h3 className="mb-4 font-display text-sm font-bold text-white">{t('live.matchStats')}</h3>
              {spotlightStats ? (
                <div className="space-y-4">
                  <StatBar label={t('matchDetail.possession')} home={spotlightStats.possession[0]} away={spotlightStats.possession[1]} suffix="%" />
                  <StatBar label={t('matchDetail.shots')} home={spotlightStats.shots[0]} away={spotlightStats.shots[1]} />
                  <StatBar label={t('matchDetail.shotsOnTarget')} home={spotlightStats.shotsOnTarget[0]} away={spotlightStats.shotsOnTarget[1]} />
                  <StatBar label={t('matchDetail.expectedGoals')} home={spotlightStats.xG[0]} away={spotlightStats.xG[1]} decimals={1} />
                  <StatBar label={t('matchDetail.corners')} home={spotlightStats.corners[0]} away={spotlightStats.corners[1]} />
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-xs text-muted">
                  {t('matchDetail.statsUnavailable')}
                </p>
              )}
              <Link
                to={`/matches/${spotlight.id}`}
                className="mt-5 flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] py-2.5 text-[11px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
              >
                {t('live.fullStats')}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </FadeIn>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <FadeIn delay={0.14}>
          <div className="card h-full p-4">
            <SectionHeader
              icon={CalendarDays}
              title={t('live.onDeck')}
              action={{ label: t('common.schedule'), to: '/matches' }}
              className="mb-2"
            />
            <div className="flex flex-col gap-2">
              {scheduledToday.length === 0 && (
                <p className="px-3 py-6 text-center text-xs text-muted">{t('live.noDeck')}</p>
              )}
              {scheduledToday.map((match) => {
                const league = getLeague(match.leagueId)
                const home = getTeam(match.homeTeamId)
                const away = getTeam(match.awayTeamId)
                return (
                  <Link
                    key={match.id}
                    to={`/matches/${match.id}`}
                    aria-label={`${home.name} ${t('common.vs')} ${away.name}`}
                    className="group grid h-[66px] min-w-0 max-w-full grid-cols-[5.75rem_minmax(0,1fr)] items-center gap-2 overflow-hidden rounded-xl border border-white/[0.07] bg-[linear-gradient(145deg,rgba(255,255,255,0.04),rgba(255,255,255,0.012))] px-2.5 transition-[border-color,background-color] duration-200 hover:border-accent/25 hover:bg-white/[0.045] sm:h-[70px] sm:grid-cols-[7.75rem_minmax(0,1fr)] sm:gap-3 sm:px-3.5"
                  >
                    <div className="grid h-full min-w-0 grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-1 border-r border-white/[0.06] pr-1.5 sm:grid-cols-[2.5rem_minmax(0,1fr)] sm:gap-1.5 sm:pr-3">
                      <span className="tabular text-right text-[12px] font-extrabold leading-none text-white sm:text-[13px]">
                        {match.time}
                      </span>
                      <span className="flex min-w-0 flex-col items-start justify-center gap-0.5 leading-none">
                        <span className="text-[8px] font-bold uppercase tracking-[0.08em] text-slate-300">
                          {league.code}
                        </span>
                        <span
                          title={t('status.scheduled')}
                          className="w-full truncate whitespace-nowrap text-[7px] font-semibold uppercase tracking-[0.04em] text-muted"
                        >
                          {t('status.scheduled')}
                        </span>
                      </span>
                    </div>

                    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_2.75rem_minmax(0,1fr)] items-center gap-1.5 sm:grid-cols-[minmax(0,1fr)_3.25rem_minmax(0,1fr)] sm:gap-2">
                      <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
                        <TeamCrest
                          team={home}
                          size="xs"
                          className="transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                        <span
                          title={home.name}
                          className="min-w-0 truncate text-[11px] font-semibold text-slate-300 transition-colors duration-200 group-hover:text-white sm:text-[12px]"
                        >
                          {home.shortName}
                        </span>
                      </div>

                      <span className="flex h-7 w-full min-w-0 items-center justify-center whitespace-nowrap rounded-lg border border-white/[0.07] bg-black/25 px-1 text-[8px] font-bold tracking-[0.02em] text-muted sm:text-[10px] sm:tracking-[0.04em]">
                        VS
                      </span>

                      <div className="flex min-w-0 items-center justify-start gap-1.5 sm:gap-2">
                        <span
                          title={away.name}
                          className="min-w-0 truncate text-[11px] font-semibold text-slate-300 transition-colors duration-200 group-hover:text-white sm:text-[12px]"
                        >
                          {away.shortName}
                        </span>
                        <TeamCrest
                          team={away}
                          size="xs"
                          className="transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        </FadeIn>

        <FadeIn delay={0.16}>
          <div className="card h-full p-4">
            <SectionHeader
              icon={Radio}
              title={t('live.liveTable')}
              subtitle={getLeague('premier-league').name}
              action={{ label: t('common.fullTable'), to: '/leagues/premier-league?tab=standings' }}
              className="mb-2"
            />
            <StandingTable rows={(standings['premier-league'] ?? []).slice(0, 5)} compact />
            <Link
              to="/leagues/premier-league"
              className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] py-2.5 text-[11px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
            >
              <LeagueBadge league={getLeague('premier-league')} />
              {t('common.openCompetition')}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </FadeIn>
      </div>
    </div>
  )
}
