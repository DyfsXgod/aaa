import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CalendarX,
  Check,
  Clock3,
  Flag,
  Goal,
  MapPin,
  Share2,
  Shield,
  Trophy,
  Users,
} from 'lucide-react'
import { matchById } from '../data/core'
import { playersForTeam } from '../data/playerCollections'
import { hasPlayerGroup } from '../data/playersLoader'
import { useLeaguePlayers } from '../lib/usePlayerData'
import { useFootballData } from '../context/FootballDataContext'
import { cn, formatMatchDateLabel, formatNumber, playerStatValue, statusLabel } from '../lib/utils'
import { hasValidMatchStats } from '../lib/teamAnalytics'
import { useFavorites } from '../context/FavoritesContext'
import type { Player } from '../types'
import { EmptyState } from '../components/ui/EmptyState'
import { FadeIn } from '../components/ui/FadeIn'
import { DataError, DataLoading } from '../components/ui/DataState'
import { Scoreboard } from '../components/matches/Scoreboard'
import { MatchTimeline } from '../components/matches/MatchTimeline'
import { StatBar } from '../components/ui/StatBar'
import { SectionHeader } from '../components/ui/SectionHeader'
import { StandingTable } from '../components/leagues/StandingTable'
import { FormPills } from '../components/ui/FormPills'
import { PlayerAvatar } from '../components/ui/PlayerAvatar'
import { TeamCrest } from '../components/ui/TeamCrest'
import { LeagueBadge } from '../components/ui/LeagueBadge'
import { TabIndicator, TabPanel, useRovingTabs } from '../components/motion/AnimatedTabs'
import { FavoriteStar } from '../components/motion/FavoriteStar'

const matchTabIds = ['stats', 'timeline', 'players'] as const
type MatchTab = (typeof matchTabIds)[number]

export function MatchDetailPage() {
  const { t } = useTranslation()
  const { matchId = 'm-live-1' } = useParams()
  const navigate = useNavigate()
  const { getTeam, getLeague, matches, demoMatches, standings } = useFootballData()
  const { isMatchFavorite, toggleMatch } = useFavorites()
  const [copied, setCopied] = useState(false)
  const [activeTab, setActiveTab] = useState<MatchTab>('stats')
  const handleTabKeyDown = useRovingTabs({
    tabs: matchTabIds,
    active: activeTab,
    onChange: setActiveTab,
    idPrefix: 'match-tab',
  })

  const match =
    matches.find((item) => item.id === matchId) ??
    demoMatches.find((item) => item.id === matchId) ??
    matchById.get(matchId)
  const matchHomeTeam = match ? getTeam(match.homeTeamId) : null
  const matchAwayTeam = match ? getTeam(match.awayTeamId) : null
  const playersTabActive = activeTab === 'players' && Boolean(match)
  const homePlayersState = useLeaguePlayers(matchHomeTeam?.leagueId, playersTabActive)
  const awayPlayersState = useLeaguePlayers(matchAwayTeam?.leagueId, playersTabActive)

  if (!match) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t('common.back')}
          </button>
          <Link
            to="/matches"
            className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
          >
            <CalendarDays className="h-3 w-3" />
            {t('common.allMatches')}
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>

        <EmptyState
          icon={CalendarX}
          title={t('matchDetail.notFound')}
          description={t('matchDetail.notFoundText', { id: matchId })}
          action={{ label: t('common.allMatches'), to: '/matches' }}
        />
      </div>
    )
  }

  const home = matchHomeTeam ?? getTeam(match.homeTeamId)
  const away = matchAwayTeam ?? getTeam(match.awayTeamId)
  const league = getLeague(match.leagueId)
  const favorite = isMatchFavorite(match.id)
  const played = match.status === 'live' || match.status === 'halftime' || match.status === 'finished'
  const statsAvailable = hasValidMatchStats(match)
  const homeStanding = (standings[match.leagueId] ?? []).find((row) => row.teamId === home.id)
  const awayStanding = (standings[match.leagueId] ?? []).find((row) => row.teamId === away.id)
  const topKeyPlayers = (players: Player[], teamId: string) =>
    [...playersForTeam(players, teamId)]
      .sort((a, b) => (b.stats.goals + b.stats.assists) - (a.stats.goals + a.stats.assists) || b.stats.apps - a.stats.apps)
      .slice(0, 3)
  const homeGroupKnown = hasPlayerGroup(home.leagueId)
  const awayGroupKnown = hasPlayerGroup(away.leagueId)
  const playersLoading = playersTabActive && (
    homePlayersState.loading ||
    awayPlayersState.loading ||
    (homeGroupKnown && homePlayersState.players.length === 0 && !homePlayersState.error) ||
    (awayGroupKnown && awayPlayersState.players.length === 0 && !awayPlayersState.error)
  )
  const playersError = playersTabActive && (homePlayersState.error || awayPlayersState.error)
  const retryPlayers = () => {
    homePlayersState.retry()
    awayPlayersState.retry()
  }
  const homeSquad = playersLoading || playersError ? [] : topKeyPlayers(homePlayersState.players, home.id)
  const awaySquad = playersLoading || playersError ? [] : topKeyPlayers(awayPlayersState.players, away.id)
  const tabs = [
    { id: 'stats' as const, label: t('matchDetail.matchStats'), icon: Shield },
    { id: 'timeline' as const, label: t(played ? 'matchDetail.keyEvents' : 'matchDetail.matchPreview'), icon: Goal },
    { id: 'players' as const, label: t('matchDetail.keyPlayers'), icon: Users },
  ]

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {t('common.back')}
        </button>
        <div className="flex min-w-0 items-center gap-2">
          <Link
            to={`/leagues/${league.id}`}
            className="inline-flex min-w-0 items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
          >
            <Trophy className="h-3 w-3" />
            {league.name}
            <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      <Scoreboard
        match={match}
        actions={
          <>
            <button
              type="button"
              onClick={() => toggleMatch(match.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] transition',
                favorite
                  ? 'border-amber/25 bg-amber/10 text-amber'
                  : 'border-white/10 bg-white/[0.04] text-muted hover:text-amber',
              )}
            >
              <FavoriteStar active={favorite} className="h-3 w-3" />
              {favorite ? t('common.saved') : t('common.save')}
            </button>
            <button
              type="button"
              onClick={share}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-white"
            >
              {copied ? <Check className="h-3 w-3 text-accent" /> : <Share2 className="h-3 w-3" />}
              {copied ? t('common.copied') : t('common.share')}
            </button>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label={t('common.matchCentre')}
            onKeyDown={handleTabKeyDown}
            className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-white/[0.06] bg-panel/70 p-1.5"
          >
            {tabs.map((item) => {
              const Icon = item.icon
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  id={`match-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`match-tabpanel-${item.id}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setActiveTab(item.id)}
                  className={cn(
                    'relative inline-flex min-w-0 flex-1 basis-[calc(50%-0.375rem)] items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-[10px] font-semibold transition-colors duration-200 active:scale-[0.985] sm:basis-auto sm:px-3 sm:text-[11px]',
                    active ? 'text-accent' : 'text-muted hover:bg-white/[0.035] hover:text-slate-200',
                  )}
                >
                  {active && <TabIndicator layoutId="match-tab-pill" />}
                  <Icon className="relative h-3.5 w-3.5 shrink-0" />
                  <span className="relative truncate" title={item.label}>{item.label}</span>
                </button>
              )
            })}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <TabPanel
              key={activeTab}
              id={`match-tabpanel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`match-tab-${activeTab}`}
              className="space-y-4"
            >
          {activeTab === 'stats' && (
            played ? (
            statsAvailable ? (
            <FadeIn>
              <div className="card card-spotlight p-4 sm:p-5">
                <SectionHeader icon={Shield} title={t('matchDetail.matchStats')} subtitle={t('matchDetail.teamComparison')} className="mb-4" />
                <div className="space-y-4">
                  <StatBar label={t('matchDetail.possession')} home={match.stats.possession[0]} away={match.stats.possession[1]} suffix="%" />
                  <StatBar label={t('matchDetail.shots')} home={match.stats.shots[0]} away={match.stats.shots[1]} />
                  <StatBar label={t('matchDetail.shotsOnTarget')} home={match.stats.shotsOnTarget[0]} away={match.stats.shotsOnTarget[1]} />
                  <StatBar label={t('matchDetail.expectedGoals')} home={match.stats.xG[0]} away={match.stats.xG[1]} decimals={1} />
                  <StatBar label={t('matchDetail.corners')} home={match.stats.corners[0]} away={match.stats.corners[1]} />
                  <StatBar label={t('matchDetail.fouls')} home={match.stats.fouls[0]} away={match.stats.fouls[1]} />
                  <StatBar label={t('matchDetail.offsides')} home={match.stats.offsides[0]} away={match.stats.offsides[1]} />
                  <StatBar label={t('matchDetail.yellowCards')} home={match.stats.yellowCards[0]} away={match.stats.yellowCards[1]} />
                </div>
              </div>
            </FadeIn>
            ) : (
            <FadeIn>
              <div className="card card-spotlight p-4 sm:p-5">
                <SectionHeader icon={Shield} title={t('matchDetail.matchStats')} subtitle={t('matchDetail.teamComparison')} className="mb-4" />
                <p className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-xs text-muted">
                  {t('matchDetail.statsUnavailable')}
                </p>
              </div>
            </FadeIn>
            )
            ) : (
            <FadeIn>
              <div className="card card-spotlight p-4 sm:p-5">
                <SectionHeader icon={Shield} title={t('matchDetail.seasonComparison')} subtitle={t('matchDetail.seasonComparisonSub')} className="mb-4" />
                <div className="space-y-4">
                  <StatBar label={t('matchDetail.played')} home={homeStanding?.played ?? 0} away={awayStanding?.played ?? 0} />
                  <StatBar label={t('matchDetail.points')} home={homeStanding?.points ?? 0} away={awayStanding?.points ?? 0} />
                  <StatBar label={t('matchDetail.goalsFor')} home={homeStanding?.goalsFor ?? 0} away={awayStanding?.goalsFor ?? 0} />
                  <StatBar label={t('matchDetail.goalsAgainst')} home={homeStanding?.goalsAgainst ?? 0} away={awayStanding?.goalsAgainst ?? 0} />
                  <StatBar label={t('matchDetail.wins')} home={homeStanding?.won ?? 0} away={awayStanding?.won ?? 0} />
                </div>
                <div className="mt-5 grid gap-3 border-t border-white/[0.05] pt-4 sm:grid-cols-2">
                  {[home, away].map((team) => (
                    <div key={team.id} className="flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
                      <TeamCrest team={team} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-slate-200">{team.name}</p>
                        <p className="mt-0.5 text-[9px] text-muted">{team.coach}</p>
                      </div>
                      <FormPills form={team.form} size="xs" />
                    </div>
                  ))}
                </div>
              </div>
            </FadeIn>
          ))}

          {activeTab === 'timeline' && (
          <FadeIn delay={0.05}>
            <div className="card card-spotlight p-4 sm:p-5">
              <SectionHeader
                icon={Goal}
                title={t(played ? 'matchDetail.keyEvents' : 'matchDetail.matchPreview')}
                subtitle={t(played ? 'matchDetail.eventsSub' : 'matchDetail.previewSub')}
                className="mb-4"
              />
              {played ? (
                <MatchTimeline match={match} />
              ) : (
                <div className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6">
                  <p className="text-[12px] leading-relaxed text-slate-300">
                    {t('matchDetail.previewText', {
                      home: home.name,
                      away: away.name,
                      venue: match.venue,
                      homeWins: home.form.filter((result) => result === 'W').length,
                      awayWins: away.form.filter((result) => result === 'W').length,
                      time: `${match.time} ${match.timezone ?? 'UTC'}`,
                    })}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Link
                      to={`/teams/${home.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
                    >
                      <TeamCrest team={home} size="xs" />
                      {t('matchDetail.form', { team: home.shortName })}
                    </Link>
                    <Link
                      to={`/teams/${away.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
                    >
                      <TeamCrest team={away} size="xs" />
                      {t('matchDetail.form', { team: away.shortName })}
                    </Link>
                    <Link
                      to={`/leagues/${league.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
                    >
                      <LeagueBadge league={league} />
                      {t('matchDetail.table', { league: league.code })}
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </FadeIn>
          )}

          {activeTab === 'players' && (
            playersLoading ? (
              <DataLoading compact />
            ) : playersError ? (
              <DataError compact onRetry={retryPlayers} />
            ) : (
          <FadeIn delay={0.08}>
            <div className="card card-spotlight overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] px-4 py-3.5">
                <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Users className="h-4 w-4 shrink-0 text-accent" />
                  {t('matchDetail.keyPlayers')}
                </h3>
                <Link
                  to="/players"
                  className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
                >
                  {t('common.playerDatabase')}
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="grid gap-3 p-3 sm:grid-cols-2">
                {[
                  { team: home, players: homeSquad },
                  { team: away, players: awaySquad },
                ].map(({ team, players }) => (
                  <div key={team.id} className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
                    <Link
                      to={`/teams/${team.id}`}
                      className="mb-2 flex items-center gap-2 border-b border-white/[0.05] pb-2"
                    >
                      <TeamCrest team={team} size="xs" />
                      <span className="flex-1 truncate text-[11px] font-semibold text-slate-200">{team.name}</span>
                      <ArrowUpRight className="h-3 w-3 text-muted" />
                    </Link>
                    <div className="space-y-1">
                      {players.map((player) => (
                        <Link
                          key={player.id}
                          to={`/players/${player.id}`}
                          className="group flex items-center gap-2 rounded-lg px-1 py-1 transition hover:bg-white/[0.03]"
                        >
                          <PlayerAvatar player={player} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[11px] font-medium text-slate-300 group-hover:text-white">
                              {player.shortName}
                            </span>
                            <span className="block text-[8px] text-muted">
                              {t(`position.${player.position}`)} · {playerStatValue(player, 'goals') ?? '—'} {t('players.goals')} · {playerStatValue(player, 'assists') ?? '—'} {t('players.assists')}
                            </span>
                          </span>
                          <span className="tabular text-[11px] font-bold text-accent">
                            {playerStatValue(player, 'rating') === null ? '—' : formatNumber(playerStatValue(player, 'rating') as number, 1)}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </FadeIn>
            )
          )}
            </TabPanel>
          </AnimatePresence>
        </div>

        <aside className="space-y-4">
          <div className="card p-4">
            <SectionHeader icon={CalendarDays} title={t('matchDetail.info')} className="mb-2" />
            <dl className="space-y-2 text-[11px]">
              {[
                { label: t('matchDetail.competition'), value: league.name },
                {
                  label: t('matchDetail.round'),
                  value: match.round != null ? `#${match.round}` : '—',
                },
                {
                  label: t('matchDetail.kickoff'),
                  value: `${formatMatchDateLabel(match.dateLabel)} · ${match.time} ${match.timezone ?? 'UTC'}`,
                },
                { label: t('matchDetail.status'), value: statusLabel(match) },
                { label: t('matchDetail.venue'), value: match.venue },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-3">
                  <dt className="shrink-0 text-muted">{item.label}</dt>
                  <dd className="truncate text-right font-semibold text-slate-200">{item.value}</dd>
                </div>
              ))}
            </dl>
            {match.sourceUrls && match.sourceUrls.length > 0 && (
              <div className="mt-3 border-t border-white/[0.05] pt-3">
                <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                  {t('matchDetail.sources')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {match.sourceUrls.map((url) => {
                    const host = (() => {
                      try {
                        return new URL(url).hostname
                      } catch {
                        return url
                      }
                    })()
                    const label = host.includes('espn')
                      ? 'ESPN'
                      : host.includes('turingstats')
                        ? 'TuringStats'
                        : host.includes('openligadb')
                          ? 'OpenLigaDB'
                          : host
                    return (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[10px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
                      >
                        {label}
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                    )
                  })}
                </div>
                {match.verifiedAt && (
                  <p className="mt-2 text-[9px] text-muted">
                    {t('matchDetail.verified')}: {match.verifiedAt}
                  </p>
                )}
              </div>
            )}
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] p-2.5">
              <Clock3 className="h-3.5 w-3.5 text-accent" />
              <span className="text-[10px] text-muted">
                {played ? match.minute ? t('matchDetail.clock', { minute: match.minute }) : t('status.fullTime') : t('matchDetail.awaiting')}
              </span>
            </div>
          </div>

          <div className="card p-4">
            <SectionHeader icon={Flag} title={t('matchDetail.formGuide')} subtitle={t('matchDetail.lastFive')} className="mb-2" />
            <div className="space-y-3">
              {[home, away].map((team) => (
                <div key={team.id} className="flex items-center gap-2.5 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-2">
                  <TeamCrest team={team} size="xs" />
                  <Link to={`/teams/${team.id}`} className="min-w-0 flex-1 truncate text-[11px] font-medium text-slate-300 hover:text-white">
                    {team.shortName}
                  </Link>
                  <FormPills form={team.form} size="xs" />
                </div>
              ))}
            </div>
          </div>

          <div className="card p-4">
            <SectionHeader
              icon={Trophy}
              title={t('matchDetail.leagueTable')}
              subtitle={league.code}
              action={{ label: t('common.full'), to: `/leagues/${league.id}?tab=standings` }}
              className="mb-2"
            />
            <StandingTable
              rows={(standings[league.id] ?? []).slice(0, 6)}
              compact
              highlightTeamId={home.id}
            />
            <div className="mt-2 flex justify-end">
              <span className="text-[9px] text-muted">{t('matchDetail.homeHighlighted')}</span>
            </div>
          </div>

          <div className="card p-4">
            <SectionHeader icon={MapPin} title={t('matchDetail.travelling')} className="mb-2" />
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">{t('common.home')}</span>
                <span className="font-semibold text-slate-200">{home.city}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">{t('common.away')}</span>
                <span className="font-semibold text-slate-200">{away.city}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">{t('matchDetail.stadium')}</span>
                <span className="max-w-[180px] truncate text-right font-semibold text-slate-200">{match.venue}</span>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <TeamCrest team={home} size="sm" />
              <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">{t('common.vs')}</span>
              <TeamCrest team={away} size="sm" />
              <Link
                to={`/teams/${away.id}`}
                className="ml-auto text-[10px] font-semibold text-muted transition hover:text-accent"
              >
                {t('matchDetail.clubPages')}
              </Link>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
