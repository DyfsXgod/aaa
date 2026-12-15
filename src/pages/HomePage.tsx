import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Flame,
  Goal,
  Radio,
  Star,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts'
import { goalsByMatchday } from '../data/analytics'
import { chartTooltipStyle } from '../lib/chart'
import { FadeIn } from '../components/ui/FadeIn'
import { Reveal, StaggerGroup, StaggerItem } from '../components/ui/Reveal'
import { SectionHeader } from '../components/ui/SectionHeader'
import { TeamCrest } from '../components/ui/TeamCrest'
import { LeagueBadge } from '../components/ui/LeagueBadge'
import { LivePill } from '../components/ui/LivePill'
import { LeagueCard } from '../components/leagues/LeagueCard'
import { LiveMatchCard } from '../components/matches/LiveMatchCard'
import { MatchRow } from '../components/matches/MatchRow'
import { MatchCard } from '../components/matches/MatchCard'
import { ScorerRow } from '../components/players/ScorerRow'
import { useFootballData } from '../context/FootballDataContext'
import { easeOut } from '../lib/motion'

function Hero() {
  const { liveMatches, todayMatches, leagues, players, getTeam, getLeague } = useFootballData()
  const featured = liveMatches[0] ?? todayMatches[0]
  if (!featured) {
    return null
  }
  const home = getTeam(featured.homeTeamId)
  const away = getTeam(featured.awayTeamId)
  const league = getLeague(featured.leagueId)

  return (
    <section className="relative overflow-hidden rounded-[26px] border border-white/[0.06] bg-panel p-5 shadow-card sm:p-7 lg:p-9">
      <div className="relative grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <div>
          <div className="inline-flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent/[0.08] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-accent">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              Matchday 16 · Live now
            </span>
            <span className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
              2026/27 season
            </span>
          </div>

          <h1 className="mt-4 font-display text-[34px] font-extrabold leading-[1.02] tracking-[-0.04em] text-white sm:text-5xl">
            Welcome to{' '}
            <span className="text-accent">FOOTLY</span>
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-400 sm:text-[15px]">
            Live scores, match centres, tables and deep performance analytics. The whole football world,
            sharpened into one focused interface.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <Link
              to="/live"
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-[12px] font-bold text-ink transition hover:bg-accentStrong"
            >
              <Radio className="h-4 w-4" />
              Explore live matches
            </Link>
            <Link
              to="/analytics"
              className="inline-flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.035] px-4 py-2.5 text-[12px] font-semibold text-slate-200 transition hover:border-white/20 hover:bg-white/[0.06]"
            >
              <BarChart3 className="h-4 w-4 text-accent" />
              Analytics hub
            </Link>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/[0.07] pt-5">
            {[
              { label: 'Live now', value: liveMatches.length },
              { label: 'Today’s games', value: todayMatches.length },
              { label: 'Competitions', value: leagues.length },
              { label: 'Players tracked', value: players.length },
            ].map((stat, index) => (
              <div key={stat.label} className="flex items-center gap-4">
                {index > 0 && <span className="hidden h-7 w-px bg-white/[0.07] sm:block" />}
                <div>
                  <div className="tabular font-display text-xl font-extrabold text-white">{stat.value}</div>
                  <div className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">
                    {stat.label}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <motion.div
          className="relative mx-auto w-full max-w-md lg:mx-0 lg:justify-self-end"
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-panelAlt p-4 shadow-card transition-shadow duration-500 hover:shadow-[0_24px_60px_-30px_rgba(61,220,132,0.35)] sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[9px] font-bold uppercase tracking-[0.2em] text-muted">Featured match</span>
              <LivePill match={featured} />
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <LeagueBadge league={league} />
              <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
                {featured.time} ? {featured.dateLabel}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <Link to={`/teams/${home.id}`} className="group flex flex-col items-center gap-2 text-center">
                <TeamCrest team={home} size="lg" glow className="transition group-hover:scale-105" />
                <span className="text-[11px] font-semibold leading-tight text-slate-200">{home.shortName}</span>
              </Link>
              <div className="flex flex-col items-center">
                <div className="tabular flex items-center gap-2 font-display text-[34px] font-extrabold leading-none tracking-tighter text-white">
                  <motion.span key={`fh-${featured.homeScore}`} initial={{ y: -8, opacity: 0.5, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>{featured.homeScore}</motion.span>
                  <span className="text-lg text-muted/60">:</span>
                  <motion.span key={`fa-${featured.awayScore}`} initial={{ y: -8, opacity: 0.5, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>{featured.awayScore}</motion.span>
                </div>
                <span className="mt-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-accent">
                  {featured.minute ?? 0}'
                </span>
              </div>
              <Link to={`/teams/${away.id}`} className="group flex flex-col items-center gap-2 text-center">
                <TeamCrest team={away} size="lg" glow className="transition group-hover:scale-105" />
                <span className="text-[11px] font-semibold leading-tight text-slate-200">{away.shortName}</span>
              </Link>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] p-2.5">
              {[
                { label: 'Possession', home: `${featured.stats.possession[0]}%`, away: `${featured.stats.possession[1]}%` },
                { label: 'Shots', home: featured.stats.shots[0], away: featured.stats.shots[1] },
                { label: 'xG', home: featured.stats.xG[0].toFixed(1), away: featured.stats.xG[1].toFixed(1) },
              ].map((item) => (
                <div key={item.label} className="text-center">
                  <div className="text-[8px] font-bold uppercase tracking-[0.14em] text-muted">{item.label}</div>
                  <div className="tabular mt-1 text-[11px] font-bold text-slate-200">
                    {item.home} <span className="text-muted/50">?</span> {item.away}
                  </div>
                </div>
              ))}
            </div>

            <Link
              to={`/matches/${featured.id}`}
              className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-accent py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-ink transition hover:bg-accentStrong active:scale-[0.99]"
            >
              Open match centre
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  )
}

function PopularLeaguesPanel() {
  const { leagues } = useFootballData()
  return (
    <div className="card p-4">
      <SectionHeader
        icon={Trophy}
        title="Popular leagues"
        action={{ label: 'All leagues', to: '/leagues' }}
        className="mb-2"
      />
      <div className="space-y-0.5">
        {leagues.map((league) => (
          <Link
            key={league.id}
            to={`/leagues/${league.id}`}
            className="group flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-white/[0.035]"
          >
            <span
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 font-display text-[9px] font-extrabold text-white"
              style={{ background: `linear-gradient(145deg, ${league.color}, ${league.secondary})` }}
            >
              {league.code}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold text-slate-200 group-hover:text-white">
                {league.name}
              </span>
              <span className="block text-[9px] uppercase tracking-[0.12em] text-muted">
                {league.country} · {league.season}
              </span>
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
          </Link>
        ))}
      </div>
    </div>
  )
}

function GoldenBootPanel() {
  const { topScorers, getTeam } = useFootballData()
  return (
    <div className="card p-4">
      <SectionHeader
        icon={Goal}
        title="Golden boot race"
        action={{ label: 'All players', to: '/players' }}
        className="mb-2"
      />
      <div className="space-y-0.5">
        {topScorers.slice(0, 5).map((player, index) => (
          <ScorerRow
            key={player.id}
            player={player}
            rank={index + 1}
            metric="goals"
            team={getTeam(player.teamId)}
          />
        ))}
      </div>
    </div>
  )
}

function WeekendPulsePanel() {
  const { totalGoals } = useFootballData()
  const data = goalsByMatchday.slice(-8)
  return (
    <div className="card overflow-hidden p-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
            <TrendingUp className="h-3 w-3 text-accent" />
            Matchday pulse
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold tracking-tight text-white">3.12</p>
          <p className="text-[10px] text-muted">goals per match this season</p>
        </div>
        <span className="rounded-md bg-accent/10 px-1.5 py-0.5 text-[9px] font-bold text-accent">+8.4%</span>
      </div>
      <div className="mt-3 h-[86px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="pulseFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3ddc84" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#3ddc84" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis dataKey="matchday" hide />
            <Tooltip contentStyle={chartTooltipStyle} labelStyle={{ color: '#7c8d83' }} />
            <Area
              type="monotone"
              dataKey="goals"
              stroke="#3ddc84"
              strokeWidth={2}
              fill="url(#pulseFill)"
              dot={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 border-t border-white/[0.05] pt-3">
        {[
          { label: 'Total goals', value: totalGoals() },
          { label: 'Avg xG', value: '2.9' },
          { label: 'Open play', value: '58%' },
        ].map((item) => (
          <div key={item.label} className="text-center">
            <div className="tabular text-[13px] font-extrabold text-white">{item.value}</div>
            <div className="mt-0.5 text-[8px] font-semibold uppercase tracking-[0.14em] text-muted">
              {item.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function HomePage() {
  const { liveMatches, todayMatches, upcomingMatches, finishedMatches, getTeam, getLeague, leagues, teams } = useFootballData()
  const groupedToday = Array.from(
    todayMatches.reduce((map, match) => {
      const list = map.get(match.leagueId) ?? []
      list.push(match)
      map.set(match.leagueId, list)
      return map
    }, new Map<string, typeof todayMatches>()),
  )

  return (
    <div className="space-y-8">
      <FadeIn>
        <Hero />
      </FadeIn>

      <FadeIn delay={0.06}>
        <SectionHeader
          icon={Radio}
          title="Live matches"
          subtitle={`${liveMatches.length} games in play right now`}
          action={{ label: 'Live centre', to: '/live' }}
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
          {liveMatches.map((match) => (
            <LiveMatchCard
              key={match.id}
              match={match}
              homeTeam={getTeam(match.homeTeamId)}
              awayTeam={getTeam(match.awayTeamId)}
              league={getLeague(match.leagueId)}
            />
          ))}
        </div>
      </FadeIn>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-8">
          <Reveal delay={0.04}>
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.05] px-4 py-4 sm:px-5">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.035] text-accent">
                    <CalendarDays className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-[17px] font-bold text-white">Today’s matches</h2>
                    <p className="text-xs text-muted">{todayMatches.length} fixtures across Europe</p>
                  </div>
                </div>
                <Link
                  to="/matches"
                  className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted transition hover:text-accent"
                >
                  Full schedule
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="divide-y divide-white/[0.04] px-2 py-2">
                {groupedToday.map(([leagueId, leagueMatches], groupIndex) => {
                  const league = getLeague(leagueId)
                  return (
                    <Reveal key={leagueId} delay={Math.min(groupIndex * 0.04, 0.2)} y={10} blur={3}>
                    <div className="py-2">
                      <div className="flex items-center justify-between px-2 pb-1.5">
                        <LeagueBadge league={league} />
                        <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
                          {leagueMatches.length} {leagueMatches.length === 1 ? 'match' : 'matches'}
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        {leagueMatches.map((match) => (
                          <MatchRow
                            key={match.id}
                            match={match}
                            homeTeam={getTeam(match.homeTeamId)}
                            awayTeam={getTeam(match.awayTeamId)}
                            league={league}
                          />
                        ))}
                      </div>
                    </div>
                    </Reveal>
                  )
                })}
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.06}>
            <SectionHeader
              icon={CalendarDays}
              title="Upcoming matches"
              subtitle="The next kick-offs on the calendar"
              action={{ label: 'View schedule', to: '/matches' }}
            />
            <StaggerGroup className="grid gap-3 md:grid-cols-3" stagger={0.07}>
              {upcomingMatches.slice(0, 3).map((match) => (
                <StaggerItem key={match.id}>
                  <MatchCard
                    match={match}
                    homeTeam={getTeam(match.homeTeamId)}
                    awayTeam={getTeam(match.awayTeamId)}
                    league={getLeague(match.leagueId)}
                  />
                </StaggerItem>
              ))}
            </StaggerGroup>
          </Reveal>

          <Reveal delay={0.08}>
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.05] px-4 py-4 sm:px-5">
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.035] text-accent">
                    <Target className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="font-display text-[17px] font-bold text-white">Latest results</h2>
                    <p className="text-xs text-muted">Full-time scores from today’s earlier games</p>
                  </div>
                </div>
                <Link
                  to="/matches"
                  className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted transition hover:text-accent"
                >
                  All results
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="grid gap-x-4 px-2 py-2 md:grid-cols-2">
                {finishedMatches.map((match) => (
                  <MatchRow
                    key={match.id}
                    match={match}
                    showLeague
                    homeTeam={getTeam(match.homeTeamId)}
                    awayTeam={getTeam(match.awayTeamId)}
                    league={getLeague(match.leagueId)}
                  />
                ))}
              </div>
            </div>
          </Reveal>
        </div>

        <aside className="space-y-4">
          <Reveal delay={0.08}><PopularLeaguesPanel /></Reveal>
          <Reveal delay={0.12}><GoldenBootPanel /></Reveal>
          <Reveal delay={0.16}><WeekendPulsePanel /></Reveal>
          <Reveal delay={0.2}>
            <div className="card relative overflow-hidden p-4">

              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-amber">
                <Flame className="h-3 w-3" />
                Pick of the week
              </p>
              <p className="mt-2 font-display text-sm font-bold text-white">El Clásico delivers again</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                Real Madrid and Barcelona trade blows at the Bernabéu — two goals, twelve shots and a
                midfield battle still in the balance.
              </p>
              <Link
                to="/matches/m-live-2"
                className="mt-3 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.14em] text-accent transition hover:text-white"
              >
                Follow live
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </Reveal>
        </aside>
      </div>

      <Reveal delay={0.08}>
        <SectionHeader
          icon={Star}
          title="League spotlights"
          subtitle="Jump into the competitions shaping the season"
          action={{ label: 'All leagues', to: '/leagues' }}
        />
        <StaggerGroup className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" stagger={0.06}>
          {leagues.map((league) => (
            <StaggerItem key={league.id}>
              <LeagueCard
                league={league}
                teamCount={teams.filter((team) => team.leagueId === league.id).length}
              />
            </StaggerItem>
          ))}
        </StaggerGroup>
      </Reveal>
    </div>
  )
}
