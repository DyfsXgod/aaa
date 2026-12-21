import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion, type Variants } from 'framer-motion'
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Clock3,
  Flame,
  Goal,
  MapPin,
  Radio,
  Star,
  Target,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from 'lucide-react'
import { formatMatchDateLabel, formatNumber, localizeCountry, matchHasScore } from '../lib/utils'
import { hasValidMatchStats } from '../lib/teamAnalytics'
import { AnimatedNumber } from '../components/ui/AnimatedNumber'
import { Magnetic } from '../components/ui/Magnetic'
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

const heroStatVariants: Variants = {
  hidden: { opacity: 0, y: 12, scale: 0.98 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.34, ease: easeOut } },
}

function HeroStat({
  label,
  value,
  barClassName,
}: {
  label: string
  value: number
  barClassName: string
}) {
  return (
    <motion.div
      variants={heroStatVariants}
      className="group relative overflow-hidden rounded-xl border border-white/[0.065] bg-black/20 px-3.5 py-3 transition-colors duration-200 hover:border-white/[0.12] hover:bg-white/[0.035]"
    >
      <span aria-hidden="true" className={`mb-2 block h-0.5 w-5 rounded-full ${barClassName}`} />
      <div className="tabular kpi-value text-[22px] leading-none sm:text-2xl">
        <AnimatedNumber value={value} duration={0.95} />
      </div>
      <div
        className="mt-1.5 text-[8.5px] font-bold uppercase leading-[1.3] tracking-[0.12em] text-muted"
      >
        {label}
      </div>
    </motion.div>
  )
}

function PanelIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/15 bg-[linear-gradient(145deg,rgba(0,255,102,0.1),rgba(34,211,238,0.035))] text-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
      <Icon className="h-[18px] w-[18px]" />
    </span>
  )
}

function Hero() {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  const { liveMatches, todayMatches, upcomingMatches, finishedMatches, leagues, playerCount, getTeam, getLeague } = useFootballData()
  const featured = liveMatches[0] ?? todayMatches[0] ?? upcomingMatches[0] ?? finishedMatches[0]
  if (!featured) {
    return null
  }
  const home = getTeam(featured.homeTeamId)
  const away = getTeam(featured.awayTeamId)
  const league = getLeague(featured.leagueId)
  const hasScore = matchHasScore(featured)
  const stats = hasValidMatchStats(featured) ? featured.stats : null
  const live = featured.status === 'live' || featured.status === 'halftime'
  const finished = featured.status === 'finished'
  const container: Variants = reduce ? {} : { hidden: {}, show: { transition: { staggerChildren: 0.065, delayChildren: 0.04 } } }
  const item: Variants = reduce
    ? {}
    : {
        hidden: { opacity: 0, y: 14 },
        show: { opacity: 1, y: 0, transition: { duration: 0.42, ease: easeOut } },
      }

  return (
    <motion.section
      initial={reduce ? false : 'hidden'}
      animate={reduce ? undefined : 'show'}
      variants={container}
      className="relative overflow-hidden rounded-[26px] border border-white/[0.075] bg-[linear-gradient(135deg,#0C1720_0%,#0A1219_46%,#070C11_100%)] shadow-card sm:rounded-[32px]"
    >
      <span aria-hidden="true" className="premium-grid pointer-events-none absolute inset-0 opacity-65" />
      <span
        aria-hidden="true"
        className="ambient-orb ambient-orb--green ambient-orb--drift-a -right-24 -top-28 h-[420px] w-[420px]"
      />
      <span
        aria-hidden="true"
        className="ambient-orb ambient-orb--cyan -bottom-32 left-[22%] h-[360px] w-[360px]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-[2px] w-1/2 bg-gradient-to-r from-accent/80 via-cyan/40 to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-[42%] hidden w-px bg-gradient-to-b from-transparent via-white/[0.045] to-transparent xl:block"
      />

      <div className="relative grid gap-10 p-5 sm:p-7 lg:p-9 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] xl:items-center xl:gap-10 xl:p-9 2xl:p-12">
        <div className="min-w-0">
          <motion.div variants={item} className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/[0.08] px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-accent">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-70" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
              {t('home.kicker')}
            </span>
            <span className="glow-cyan rounded-full border border-cyan/15 bg-cyan/[0.04] px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-slate-300">
              {t('home.season')}
            </span>
          </motion.div>

          <motion.h1
            variants={item}
            className="mt-5 max-w-[720px] text-balance font-display text-[36px] font-extrabold leading-[0.98] tracking-[-0.045em] text-white sm:text-5xl lg:text-[56px] xl:text-[62px]"
          >
            <span className="block text-white/95">{t('home.welcome')}</span>
            <span className="text-gradient-signal text-sheen mt-1 block">FOOTLY</span>
          </motion.h1>
          <motion.p variants={item} className="mt-5 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-[15px]">
            {t('home.hero')}
          </motion.p>

          <motion.div variants={item} className="mt-7 flex flex-wrap items-center gap-2.5">
            <Magnetic>
              <Link to="/live" className="btn btn-primary btn-lg group">
                <Radio className="h-4 w-4" />
                {t('home.exploreLive')}
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            </Magnetic>
            <Magnetic>
              <Link to="/analytics" className="btn btn-secondary btn-lg group">
                <BarChart3 className="h-4 w-4 text-cyan transition-transform duration-200 group-hover:scale-110" />
                {t('common.analyticsHub')}
                <ArrowUpRight className="h-3.5 w-3.5 text-muted transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-cyan" />
              </Link>
            </Magnetic>
          </motion.div>

          <motion.div
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.055 } } }}
            className="mt-8 grid grid-cols-2 gap-2.5 border-t border-white/[0.07] pt-6 sm:grid-cols-4"
          >
            <HeroStat label={t('home.liveNow')} value={liveMatches.length} barClassName="bg-accent shadow-[0_0_8px_rgba(0,255,102,0.65)]" />
            <HeroStat label={t('home.todayGames')} value={todayMatches.length} barClassName="bg-cyan" />
            <HeroStat label={t('home.competitions')} value={leagues.length} barClassName="bg-slate-300" />
            <HeroStat label={t('home.playersTracked')} value={playerCount} barClassName="bg-cyan/70" />
          </motion.div>
        </div>

        <motion.div
          variants={item}
          className="relative mx-auto w-full max-w-[460px] xl:mx-0 xl:justify-self-end"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-4 rounded-[32px] bg-[radial-gradient(circle_at_72%_0%,rgba(0,255,102,0.14),transparent_58%),radial-gradient(circle_at_8%_100%,rgba(34,211,238,0.1),transparent_58%)] opacity-80"
          />
          <div className="surface-elevated card-spotlight glow-green relative overflow-hidden rounded-[22px] border-white/[0.1] p-4 sm:p-5">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-cyan/35"
            />
            <span
              aria-hidden="true"
              className="ambient-orb ambient-orb--green -right-16 -top-16 h-44 w-44 opacity-80"
            />

            <div className="relative flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.2em] text-slate-300">
                <span className="h-1.5 w-6 rounded-full bg-gradient-to-r from-accent to-cyan" />
                {t('home.featuredMatch')}
              </span>
              <LivePill match={featured} />
            </div>

            <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2">
              <LeagueBadge league={league} />
              <span className="inline-flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">
                <Clock3 className="h-3 w-3 text-cyan/70" />
                {featured.time} · {formatMatchDateLabel(featured.dateLabel)}
              </span>
            </div>

            <div className="relative mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
              <Link to={`/teams/${home.id}`} className="group flex min-w-0 flex-col items-center gap-2.5 text-center">
                <span className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 scale-125 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.08),transparent_68%)] transition-colors duration-300 group-hover:bg-[radial-gradient(circle,rgba(0,255,102,0.17),transparent_68%)]"
                  />
                  <TeamCrest
                    team={home}
                    size="lg"
                    glow
                    className="relative transition-transform duration-300 group-hover:scale-105 sm:!h-16 sm:!w-16"
                  />
                </span>
                <span className="w-full truncate text-[11px] font-semibold leading-tight text-slate-200 transition-colors group-hover:text-white sm:text-xs">
                  {home.shortName}
                </span>
              </Link>

              <div className="flex min-w-[78px] flex-col items-center">
                {hasScore ? (
                  <div className="tabular flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-black/25 px-3 py-2 font-display text-[32px] font-extrabold leading-none tracking-tighter text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.045)] sm:text-[36px]">
                    <motion.span
                      key={`fh-${featured.homeScore}`}
                      initial={{ y: -8, opacity: 0.5, scale: 0.96 }}
                      animate={{ y: 0, opacity: 1, scale: 1 }}
                      transition={{ duration: 0.28, ease: easeOut }}
                    >
                      {featured.homeScore}
                    </motion.span>
                    <span className="text-lg text-muted/55">:</span>
                    <motion.span
                      key={`fa-${featured.awayScore}`}
                      initial={{ y: -8, opacity: 0.5, scale: 0.96 }}
                      animate={{ y: 0, opacity: 1, scale: 1 }}
                      transition={{ duration: 0.28, ease: easeOut }}
                    >
                      {featured.awayScore}
                    </motion.span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1">
                    <div className="tabular rounded-xl border border-cyan/15 bg-cyan/[0.045] px-2.5 py-2 font-display text-[24px] font-extrabold leading-none tracking-tight text-white sm:text-[26px]">
                      {featured.time}
                    </div>
                    <span className="text-[8px] font-bold uppercase tracking-[0.12em] text-muted">
                      {t('status.scheduled')}
                    </span>
                  </div>
                )}
                <span className="mt-2 inline-flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-accent">
                  {live
                    ? `${featured.minute ?? 0}'`
                    : finished
                      ? t('status.fullTime')
                      : (featured.timezone ?? 'UTC')}
                </span>
              </div>

              <Link to={`/teams/${away.id}`} className="group flex min-w-0 flex-col items-center gap-2.5 text-center">
                <span className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 scale-125 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.08),transparent_68%)] transition-colors duration-300 group-hover:bg-[radial-gradient(circle,rgba(34,211,238,0.17),transparent_68%)]"
                  />
                  <TeamCrest
                    team={away}
                    size="lg"
                    glow
                    className="relative transition-transform duration-300 group-hover:scale-105 sm:!h-16 sm:!w-16"
                  />
                </span>
                <span className="w-full truncate text-[11px] font-semibold leading-tight text-slate-200 transition-colors group-hover:text-white sm:text-xs">
                  {away.shortName}
                </span>
              </Link>
            </div>

            <div className="relative mt-5 grid grid-cols-3 divide-x divide-white/[0.055] rounded-xl border border-white/[0.065] bg-black/20 py-2.5">
              {stats ? [{
                label: t('home.possession'), home: `${stats.possession[0]}%`, away: `${stats.possession[1]}%`,
              }, {
                label: t('home.shots'), home: stats.shots[0], away: stats.shots[1],
              }, {
                label: t('players.xg'), home: formatNumber(stats.xG[0], 1), away: formatNumber(stats.xG[1], 1),
              }].map((item) => (
                <div key={item.label} className="px-1.5 text-center">
                  <div className="text-[8px] font-bold uppercase tracking-[0.14em] text-muted">{item.label}</div>
                  <div className="tabular mt-1 text-[11px] font-bold text-slate-100">
                    {item.home} <span className="text-muted/50">–</span> {item.away}
                  </div>
                </div>
              )) : [{
                label: t('matchDetail.kickoff'), value: featured.time,
              }, {
                label: t('matchDetail.timezone'), value: featured.timezone ?? 'UTC',
              }, {
                label: t('matchDetail.round'), value: featured.round != null ? `#${featured.round}` : '—',
              }].map((item) => (
                <div key={item.label} className="px-1.5 text-center">
                  <div className="text-[8px] font-bold uppercase tracking-[0.14em] text-muted">{item.label}</div>
                  <div className="tabular mt-1 text-[11px] font-bold text-slate-100">{item.value}</div>
                </div>
              ))}
            </div>
            {!stats && (
              <p className="relative mt-2.5 text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
                {t('matchDetail.statsUnavailableShort')}
              </p>
            )}

            <p className="relative mt-3 flex items-center justify-center gap-1.5 truncate text-[9px] text-muted">
              <MapPin className="h-3 w-3 shrink-0 text-cyan/55" />
              {featured.venue}
            </p>

            <Magnetic className="relative mt-4 w-full">
              <Link
                to={`/matches/${featured.id}`}
                className="btn btn-primary relative w-full"
              >
                {t('common.openMatch')}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Magnetic>
          </div>
        </motion.div>
      </div>
    </motion.section>
  )
}

function PopularLeaguesPanel() {
  const { t } = useTranslation()
  const { leagues } = useFootballData()
  return (
    <div className="card hairline-top p-4 sm:p-5">
      <SectionHeader
        icon={Trophy}
        title={t('home.popularLeagues')}
        action={{ label: t('common.allLeagues'), to: '/leagues' }}
        className="mb-3"
      />
      <div className="space-y-1">
        {leagues.map((league) => (
          <Link
            key={league.id}
            to={`/leagues/${league.id}`}
            className="group flex items-center gap-3 rounded-xl border border-transparent px-2 py-2 transition-all duration-200 hover:border-white/[0.06] hover:bg-white/[0.035]"
          >
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border font-display text-[9px] font-extrabold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
              style={{
                borderColor: `${league.accent}33`,
                background: `linear-gradient(145deg, ${league.accent}22, ${league.secondary}16)`,
              }}
            >
              {league.code}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-semibold text-slate-200 transition-colors group-hover:text-white">
                {league.name}
              </span>
              <span className="mt-0.5 block truncate text-[9px] uppercase tracking-[0.12em] text-muted">
                {localizeCountry(league.countryCode, league.country)} · {league.season}
              </span>
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted transition-all duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
          </Link>
        ))}
      </div>
    </div>
  )
}

function GoldenBootPanel() {
  const { t } = useTranslation()
  const { topScorers, getTeam } = useFootballData()
  return (
    <div className="card hairline-top p-4 sm:p-5">
      <SectionHeader
        icon={Goal}
        title={t('home.goldenBoot')}
        action={{ label: t('common.allPlayers'), to: '/players' }}
        className="mb-3"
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

function SeasonPulsePanel() {
  const { t } = useTranslation()
  const { totalGoals, finishedMatches, matches } = useFootballData()
  const goals = totalGoals()
  const scoredMatches = finishedMatches.filter(matchHasScore)
  const goalsPerMatch = scoredMatches.length > 0 ? goals / scoredMatches.length : null
  const scheduledCount = matches.filter((match) => match.status === 'scheduled').length
  return (
    <div className="surface-elevated hairline-top overflow-hidden p-5">
      <span
        aria-hidden="true"
        className="ambient-orb ambient-orb--green -right-14 -top-14 h-44 w-44 opacity-70"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
            <TrendingUp className="h-3.5 w-3.5 text-accent" />
            {t('home.matchdayPulse')}
          </p>
          <p className="mt-3 tabular font-display text-[44px] font-extrabold leading-none tracking-[-0.055em] text-white">
            {goalsPerMatch === null ? '—' : <AnimatedNumber value={goalsPerMatch} decimals={2} duration={1.0} />}
          </p>
          <p className="mt-2 max-w-[190px] text-[10px] leading-relaxed text-muted">
            {t('home.goalsPerMatch')}
          </p>
        </div>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-cyan/20 bg-cyan/[0.07] text-cyan shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          <TrendingUp className="h-5 w-5" />
        </span>
      </div>
      <div className="relative mt-5 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-4">
        {[{
          label: t('home.totalGoals'), value: goals,
        }, {
          label: t('leagueDetail.matchesPlayed'), value: scoredMatches.length,
        }, {
          label: t('matches.scheduled'), value: scheduledCount,
        }].map((item) => (
          <div key={item.label} className="rounded-xl border border-white/[0.055] bg-black/20 px-1.5 py-2.5 text-center">
            <div className="tabular font-display text-[15px] font-extrabold leading-none text-white">
              <AnimatedNumber value={item.value} duration={0.95} />
            </div>
            <div className="mt-1.5 text-[7px] font-bold uppercase leading-[1.35] tracking-[0.08em] text-muted">
              {item.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function SpotlightPick() {
  const { t } = useTranslation()
  const { liveMatches, upcomingMatches, finishedMatches, getTeam, getLeague } = useFootballData()
  const pick = liveMatches[0] ?? upcomingMatches[0] ?? finishedMatches[0]
  if (!pick) return null
  const pickHome = getTeam(pick.homeTeamId)
  const pickAway = getTeam(pick.awayTeamId)
  const league = getLeague(pick.leagueId)
  return (
    <Reveal delay={0.2}>
      <div className="surface-elevated hairline-top relative overflow-hidden p-5">
        <span
          aria-hidden="true"
          className="ambient-orb ambient-orb--gold -right-14 -top-14 h-40 w-40 opacity-70"
        />
        <div className="relative flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-amber">
            <Flame className="h-3.5 w-3.5" />
            {t('home.pickOfWeek')}
          </p>
          <LeagueBadge league={league} />
        </div>

        <div className="relative mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <TeamCrest team={pickHome} size="md" className="!h-9 !w-9" />
            <span className="truncate text-[12px] font-semibold text-slate-100">{pickHome.shortName}</span>
          </div>
          <span className="rounded-md border border-white/[0.07] bg-black/20 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-muted">
            {t('common.vs')}
          </span>
          <div className="flex min-w-0 items-center justify-end gap-2">
            <span className="truncate text-right text-[12px] font-semibold text-slate-100">{pickAway.shortName}</span>
            <TeamCrest team={pickAway} size="md" className="!h-9 !w-9" />
          </div>
        </div>

        <div className="relative mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="h-3 w-3 text-cyan/60" />
            {formatMatchDateLabel(pick.dateLabel)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock3 className="h-3 w-3 text-cyan/60" />
            {pick.time} {pick.timezone ?? 'UTC'}
          </span>
        </div>
        <p className="relative mt-1.5 flex items-center gap-1.5 truncate text-[10px] text-muted">
          <MapPin className="h-3 w-3 shrink-0 text-cyan/55" />
          {pick.venue}
        </p>

        <Link
          to={`/matches/${pick.id}`}
          className="btn btn-secondary btn-sm relative mt-4 w-full justify-between"
        >
          {t('common.openMatch')}
          <ArrowUpRight className="h-3.5 w-3.5 text-cyan" />
        </Link>
      </div>
    </Reveal>
  )
}

export function HomePage() {
  const { t } = useTranslation()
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
    <div className="space-y-8 sm:space-y-9">
      <Hero />

      <Reveal delay={0.04}>
        <SectionHeader
          icon={Radio}
          title={t('home.liveMatches')}
          subtitle={t('home.gamesInPlay', { count: liveMatches.length })}
          action={{ label: t('common.liveCentre'), to: '/live' }}
        />
        {liveMatches.length > 0 ? (
          <StaggerGroup className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5" stagger={0.055}>
            {liveMatches.map((match) => (
              <StaggerItem key={match.id} className="h-full">
                <LiveMatchCard
                  match={match}
                  homeTeam={getTeam(match.homeTeamId)}
                  awayTeam={getTeam(match.awayTeamId)}
                  league={getLeague(match.leagueId)}
                />
              </StaggerItem>
            ))}
          </StaggerGroup>
        ) : (
          <div className="surface-quiet relative overflow-hidden px-4 py-4 sm:px-5">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-accent/70 via-cyan/40 to-transparent"
            />
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/[0.07] text-accent">
                  <Radio className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-white">{t('live.noLive')}</p>
                  <p className="mt-1 max-w-2xl text-[11px] leading-relaxed text-muted">{t('live.noLiveText')}</p>
                </div>
              </div>
              <Link to="/live" className="btn btn-secondary btn-sm shrink-0 self-start sm:self-auto">
                {t('common.liveCentre')}
                <ArrowUpRight className="h-3.5 w-3.5 text-cyan" />
              </Link>
            </div>
          </div>
        )}
      </Reveal>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-7">
        <div className="min-w-0 space-y-8 sm:space-y-9">
          <Reveal delay={0.05}>
            <div className="card hairline-top overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.055] px-4 py-4 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <PanelIcon icon={CalendarDays} />
                  <div className="min-w-0">
                    <h2 className="font-display text-[17px] font-extrabold tracking-[-0.02em] text-white sm:text-[18px]">
                      {t('home.todaysMatches')}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-muted">{t('home.fixturesAcross', { count: todayMatches.length })}</p>
                  </div>
                </div>
                <Link
                  to="/matches"
                  className="group flex shrink-0 items-center gap-1 rounded-lg border border-transparent px-2 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted transition-all duration-200 hover:border-white/[0.08] hover:bg-white/[0.035] hover:text-accent"
                >
                  {t('common.fullSchedule')}
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              </div>

              {groupedToday.length === 0 ? (
                <div className="p-4 sm:p-5">
                  <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/[0.09] bg-black/15 px-4 py-8 text-center">
                    <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.03] text-muted">
                      <CalendarDays className="h-[18px] w-[18px]" />
                    </span>
                    <p className="text-xs text-muted">{t('home.noToday')}</p>
                    <Link to="/matches" className="btn btn-secondary btn-sm">
                      {t('common.fullSchedule')}
                      <ArrowUpRight className="h-3.5 w-3.5 text-cyan" />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.045] px-2 py-2 sm:px-3">
                  {groupedToday.map(([leagueId, leagueMatches], groupIndex) => {
                    const league = getLeague(leagueId)
                    return (
                      <Reveal key={leagueId} delay={Math.min(groupIndex * 0.04, 0.2)} y={10} blur={0}>
                        <div className="py-2.5">
                          <div className="flex items-center justify-between gap-2 px-2 pb-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="h-4 w-[2px] shrink-0 rounded-full"
                                style={{ background: league.accent }}
                              />
                              <LeagueBadge league={league} />
                            </div>
                            <span className="shrink-0 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                              {t(leagueMatches.length === 1 ? 'home.match' : 'home.matches', { count: leagueMatches.length })}
                            </span>
                          </div>
                          <StaggerGroup className="space-y-0.5" stagger={0.03}>
                            {leagueMatches.map((match) => (
                              <StaggerItem key={match.id}>
                                <MatchRow
                                  match={match}
                                  homeTeam={getTeam(match.homeTeamId)}
                                  awayTeam={getTeam(match.awayTeamId)}
                                  league={league}
                                />
                              </StaggerItem>
                            ))}
                          </StaggerGroup>
                        </div>
                      </Reveal>
                    )
                  })}
                </div>
              )}
            </div>
          </Reveal>

          <Reveal delay={0.07}>
            <SectionHeader
              icon={CalendarDays}
              title={t('home.upcoming')}
              subtitle={t('home.upcomingSub')}
              action={{ label: t('home.viewSchedule'), to: '/matches' }}
            />
            {upcomingMatches.length > 0 ? (
              <StaggerGroup className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" stagger={0.06}>
                {upcomingMatches.slice(0, 3).map((match) => (
                  <StaggerItem key={match.id} className="h-full">
                    <MatchCard
                      match={match}
                      homeTeam={getTeam(match.homeTeamId)}
                      awayTeam={getTeam(match.awayTeamId)}
                      league={getLeague(match.leagueId)}
                    />
                  </StaggerItem>
                ))}
              </StaggerGroup>
            ) : (
              <div className="surface-quiet px-4 py-6 text-center text-xs text-muted">{t('matches.empty')}</div>
            )}
          </Reveal>

          <Reveal delay={0.09}>
            <div className="card hairline-top overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.055] px-4 py-4 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <PanelIcon icon={Target} />
                  <div className="min-w-0">
                    <h2 className="font-display text-[17px] font-extrabold tracking-[-0.02em] text-white sm:text-[18px]">
                      {t('home.latestResults')}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-muted">{t('home.latestSub')}</p>
                  </div>
                </div>
                <Link
                  to="/matches"
                  className="group flex shrink-0 items-center gap-1 rounded-lg border border-transparent px-2 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted transition-all duration-200 hover:border-white/[0.08] hover:bg-white/[0.035] hover:text-accent"
                >
                  {t('home.allResults')}
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              </div>
              {finishedMatches.length > 0 ? (
                <StaggerGroup className="grid gap-x-4 px-2 py-2 md:grid-cols-2" stagger={0.03}>
                  {finishedMatches.slice(0, 8).map((match) => (
                    <StaggerItem key={match.id}>
                      <MatchRow
                        match={match}
                        showLeague
                        homeTeam={getTeam(match.homeTeamId)}
                        awayTeam={getTeam(match.awayTeamId)}
                        league={getLeague(match.leagueId)}
                      />
                    </StaggerItem>
                  ))}
                </StaggerGroup>
              ) : (
                <p className="px-4 py-6 text-center text-xs text-muted">{t('matches.empty')}</p>
              )}
            </div>
          </Reveal>
        </div>

        <aside className="min-w-0 space-y-4">
          <Reveal delay={0.07}><SeasonPulsePanel /></Reveal>
          <Reveal delay={0.11}><PopularLeaguesPanel /></Reveal>
          <Reveal delay={0.15}><GoldenBootPanel /></Reveal>
          <SpotlightPick />
        </aside>
      </div>

      <Reveal delay={0.09}>
        <SectionHeader
          icon={Star}
          title={t('home.leagueSpotlights')}
          subtitle={t('home.leagueSpotlightsSub')}
          action={{ label: t('common.allLeagues'), to: '/leagues' }}
        />
        <StaggerGroup className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" stagger={0.055}>
          {leagues.map((league) => (
            <StaggerItem key={league.id} className="h-full">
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
