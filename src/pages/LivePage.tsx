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
  Star,
  Target,
} from 'lucide-react'
import { cn } from '../lib/utils'
import { useFootballData } from '../context/FootballDataContext'
import { useFavorites } from '../context/FavoritesContext'
import { PageHeader } from '../components/ui/PageHeader'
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

export function LivePage() {
  const { t } = useTranslation()
  const [leagueFilter, setLeagueFilter] = useState('all')
  const { getLeague, getTeam, leagues, liveMatches, standings, todayMatches } = useFootballData()
  const { isMatchFavorite, toggleMatch } = useFavorites()

  const filtered = leagueFilter === 'all' ? liveMatches : liveMatches.filter((m) => m.leagueId === leagueFilter)
  const spotlight = filtered[0] ?? liveMatches[0]
  const scheduledToday = todayMatches.filter((match) => match.status === 'scheduled')
  const favorite = spotlight ? isMatchFavorite(spotlight.id) : false

  const liveGoals = liveMatches.reduce((total, match) => total + match.homeScore + match.awayScore, 0)
  const liveXG = liveMatches.reduce((total, match) => total + match.stats.xG[0] + match.stats.xG[1], 0)
  const redCards = liveMatches.reduce((total, match) => total + match.stats.redCards[0] + match.stats.redCards[1], 0)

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
          <StaggerItem><StatTile label={t('live.combinedXg')} value={liveXG.toFixed(1)} hint={t('live.expectedGoals')} icon={Target} tone="blue" /></StaggerItem>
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
        <StaggerGroup className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" stagger={0.05}>
          {filtered.map((match) => (
            <StaggerItem key={match.id}>
              <LiveMatchCard match={match} featured={match.id === spotlight?.id} />
            </StaggerItem>
          ))}
        </StaggerGroup>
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
                <Star className={cn('h-3 w-3', favorite && 'fill-current')} />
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
              <div className="space-y-4">
                <StatBar label={t('matchDetail.possession')} home={spotlight.stats.possession[0]} away={spotlight.stats.possession[1]} suffix="%" />
                <StatBar label={t('matchDetail.shots')} home={spotlight.stats.shots[0]} away={spotlight.stats.shots[1]} />
                <StatBar label={t('matchDetail.shotsOnTarget')} home={spotlight.stats.shotsOnTarget[0]} away={spotlight.stats.shotsOnTarget[1]} />
                <StatBar label={t('matchDetail.expectedGoals')} home={spotlight.stats.xG[0]} away={spotlight.stats.xG[1]} decimals={1} />
                <StatBar label={t('matchDetail.corners')} home={spotlight.stats.corners[0]} away={spotlight.stats.corners[1]} />
              </div>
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
            <div className="space-y-1">
              {scheduledToday.map((match) => {
                const league = getLeague(match.leagueId)
                const home = getTeam(match.homeTeamId)
                const away = getTeam(match.awayTeamId)
                return (
                  <Link
                    key={match.id}
                    to={`/matches/${match.id}`}
                    className="group flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-white/[0.035]"
                  >
                    <span className="tabular w-10 shrink-0 text-[11px] font-bold text-slate-200">{match.time}</span>
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <TeamCrest team={home} size="xs" />
                      <span className="truncate text-[12px] font-medium text-slate-300">{home.shortName}</span>
                      <span className="text-[9px] text-muted">{t('common.vs')}</span>
                      <span className="truncate text-[12px] font-medium text-slate-300">{away.shortName}</span>
                      <TeamCrest team={away} size="xs" />
                    </span>
                    <span className="hidden shrink-0 text-[9px] font-bold uppercase tracking-[0.1em] text-muted sm:block">
                      {league.code}
                    </span>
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
              action={{ label: t('common.fullTable'), to: '/leagues/premier-league' }}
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
