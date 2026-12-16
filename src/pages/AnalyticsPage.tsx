import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowUpRight,
  BarChart3,
  Crosshair,
  Flame,
  Goal,
  Medal,
  Radar,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import {
  discipline,
  finishZones,
  goalDistribution,
  goalsByMatchday,
  leagueMetrics,
  teamOfTheWeek,
  teamXG,
} from '../data/analytics'
import { getPlayer } from '../data'
import { useFootballData } from '../context/FootballDataContext'
import { axisTickStyle, chartColors, chartTooltipStyle, gridStroke } from '../lib/chart'
import { cn, formatNumber } from '../lib/utils'
import { PageHeader } from '../components/ui/PageHeader'
import { StatTile } from '../components/ui/StatTile'
import { FadeIn } from '../components/ui/FadeIn'
import { SectionHeader } from '../components/ui/SectionHeader'
import { PlayerAvatar } from '../components/ui/PlayerAvatar'
import { TeamCrest } from '../components/ui/TeamCrest'
import { RatingRing } from '../components/ui/RatingRing'

export function AnalyticsPage() {
  const { t } = useTranslation()
  const { getTeam, matches, topScorers, totalGoals } = useFootballData()
  const avgGoals = leagueMetrics.reduce((sum, league) => sum + league.goalsPerMatch, 0) / leagueMetrics.length
  const avgXG = leagueMetrics.reduce((sum, league) => sum + league.xGPerMatch, 0) / leagueMetrics.length
  const avgCards = leagueMetrics.reduce((sum, league) => sum + league.cardsPerMatch, 0) / leagueMetrics.length
  const scorerData = topScorers.slice(0, 8).map((player) => ({
    name: player.shortName,
    goals: player.stats.goals,
    assists: player.stats.assists,
  }))
  const scatterData = teamXG.map((entry) => ({
    ...entry,
    name: getTeam(entry.teamId).shortName,
  }))
  const zoneMax = Math.max(...finishZones.map((zone) => zone.goals))

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('analytics.kicker')}
        title={t('analytics.title')}
        description={t('analytics.description')}
        actions={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-accent/20 bg-accent/[0.07] px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              {t('home.season')}
            </span>
            <Link
              to="/players"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
            >
              {t('analytics.playerData')}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </>
        }
      />

      <FadeIn>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile label={t('analytics.goalsTracked')} value={totalGoals()} hint={t('analytics.fixtures', { count: matches.length })} icon={Goal} tone="accent" />
          <StatTile label={t('analytics.goalsPerMatch')} value={avgGoals.toFixed(2)} hint={t('analytics.leagueAverage')} icon={TrendingUp} tone="accent" />
          <StatTile label={t('analytics.expectedGoals')} value={avgXG.toFixed(2)} hint={t('analytics.xgPerMatch')} icon={Target} tone="blue" />
          <StatTile label={t('analytics.cardsPerMatch')} value={avgCards.toFixed(1)} hint={t('analytics.allCompetitions')} icon={Flame} tone="amber" />
        </div>
      </FadeIn>

      <div className="grid gap-5 xl:grid-cols-3">
        <FadeIn delay={0.04} className="xl:col-span-2">
          <div className="card h-full p-4">
            <SectionHeader
              icon={TrendingUp}
              title={t('analytics.goalsByMatchday')}
              subtitle={t('analytics.goalsVsExpected')}
              action={{ label: t('nav.leagues'), to: '/leagues' }}
              className="mb-3"
            />
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={goalsByMatchday.map((entry, index) => ({ ...entry, matchday: t('analytics.matchday', { count: index + 1 }) }))} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                  <defs>
                    <linearGradient id="goalsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chartColors.accent} stopOpacity={0.32} />
                      <stop offset="100%" stopColor={chartColors.accent} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="xgFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={chartColors.blue} stopOpacity={0.16} />
                      <stop offset="100%" stopColor={chartColors.blue} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="matchday" tick={axisTickStyle} axisLine={false} tickLine={false} />
                  <YAxis tick={axisTickStyle} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={chartTooltipStyle} labelStyle={{ color: '#7c8d83' }} />
                  <Area type="monotone" dataKey="goals" name={t('common.goals')} stroke={chartColors.accent} strokeWidth={2.2} fill="url(#goalsFill)" />
                  <Area type="monotone" dataKey="xG" name={t('players.xg')} stroke={chartColors.blue} strokeWidth={1.6} fill="url(#xgFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="flex items-center gap-4 border-t border-white/[0.05] pt-3 text-[10px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-accent" /> {t('common.goals')}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-400" /> {t('analytics.expectedGoals')}
              </span>
              <span className="ml-auto">{t('analytics.peak')}</span>
            </div>
          </div>
        </FadeIn>

        <FadeIn delay={0.06}>
          <div className="card h-full p-4">
            <SectionHeader icon={Radar} title={t('analytics.goalSources')} subtitle={t('analytics.shareOfGoals')} className="mb-2" />
            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={goalDistribution.map((entry, index) => ({ ...entry, name: t(['analytics.openPlay', 'analytics.setPieces', 'analytics.counterAttacks', 'analytics.penalties'][index]) }))}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {goalDistribution.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} fillOpacity={0.88} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={chartTooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1 space-y-1.5">
              {goalDistribution.map((entry) => (
                <div key={entry.name} className="flex items-center gap-2 text-[11px]">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: entry.color }} />
                  <span className="flex-1 text-muted">{t(['analytics.openPlay', 'analytics.setPieces', 'analytics.counterAttacks', 'analytics.penalties'][goalDistribution.indexOf(entry)])}</span>
                  <span className="tabular font-semibold text-slate-200">{entry.value}%</span>
                </div>
              ))}
            </div>
          </div>
        </FadeIn>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <FadeIn delay={0.08}>
          <div className="card h-full p-4">
            <SectionHeader icon={BarChart3} title={t('analytics.goalsPerCompetition')} subtitle={t('analytics.byCompetition')} className="mb-3" />
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={leagueMetrics} layout="vertical" margin={{ top: 0, right: 20, bottom: 0, left: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis type="number" tick={axisTickStyle} axisLine={false} tickLine={false} domain={[0, 4]} />
                  <YAxis
                    type="category"
                    dataKey="short"
                    tick={axisTickStyle}
                    axisLine={false}
                    tickLine={false}
                    width={32}
                  />
                  <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
                  <Bar dataKey="goalsPerMatch" name={t('analytics.goalsPerMatch')} radius={[0, 4, 4, 0]} barSize={16}>
                    {leagueMetrics.map((entry, index) => (
                      <Cell key={entry.short} fill={index === 3 ? chartColors.accent : '#2f7d55'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex items-center justify-between border-t border-white/[0.05] pt-3 text-[10px] text-muted">
              <span>{t('analytics.bundesligaLeads')}</span>
              <span className="flex items-center gap-1 font-semibold text-accent">
                <Trophy className="h-3 w-3" /> {t('analytics.perMatch')}
              </span>
            </div>
          </div>
        </FadeIn>

        <FadeIn delay={0.1}>
          <div className="card h-full p-4">
            <SectionHeader icon={Crosshair} title={t('analytics.xgVsGoals')} subtitle={t('analytics.teamFinishing')} className="mb-3" />
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis
                    type="number"
                    dataKey="xG"
                    name={t('players.xg')}
                    tick={axisTickStyle}
                    axisLine={false}
                    tickLine={false}
                    domain={[18, 34]}
                  />
                  <YAxis
                    type="number"
                    dataKey="goals"
                    name={t('common.goals')}
                    tick={axisTickStyle}
                    axisLine={false}
                    tickLine={false}
                    domain={[24, 44]}
                  />
                  <ZAxis type="number" dataKey="shots" range={[60, 220]} />
                  <Tooltip contentStyle={chartTooltipStyle} cursor={{ strokeDasharray: '3 3', stroke: '#3ddc84' }} />
                  <Scatter name={t('common.clubs')} data={scatterData} fill={chartColors.accent} fillOpacity={0.72} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-white/[0.05] pt-3">
              {scatterData.slice(0, 4).map((team) => (
                <Link
                  key={team.teamId}
                  to={`/teams/${team.teamId}`}
                  className="group flex items-center gap-1.5 text-[10px] text-muted transition hover:text-accent"
                >
                  <TeamCrest team={getTeam(team.teamId)} size="xs" className="!h-4 !w-4 !rounded-[4px] !text-[5px]" />
                  <span className="truncate">{team.name}</span>
                  <span className="tabular ml-auto text-slate-300">{team.goals}</span>
                </Link>
              ))}
            </div>
          </div>
        </FadeIn>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
        <FadeIn delay={0.12}>
          <div className="card h-full p-4">
            <SectionHeader icon={Medal} title={t('analytics.teamOfWeek')} subtitle={t('analytics.topRated')} className="mb-2" />
            <div className="space-y-1">
              {teamOfTheWeek.map((entry, index) => {
                const player = getPlayer(entry.playerId)
                return (
                  <Link
                    key={entry.playerId}
                    to={`/players/${player.id}`}
                    className="group flex items-center gap-2.5 rounded-xl px-1.5 py-2 transition hover:bg-white/[0.035]"
                  >
                    <PlayerAvatar player={player} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-semibold text-slate-200 group-hover:text-white">
                        {player.shortName}
                      </span>
                      <span className="block truncate text-[9px] text-muted">
                        {getTeam(player.teamId).shortName} · {t(`analytics.weekLine${index + 1}`)}
                      </span>
                    </span>
                    <span className="tabular rounded-md bg-accent/10 px-1.5 py-0.5 text-[10px] font-extrabold text-accent">
                      {formatNumber(entry.rating, 1)}
                    </span>
                  </Link>
                )
              })}
            </div>
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
              <RatingRing rating={9.4} size={44} />
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">{t('analytics.playerOfWeek')}</p>
                <p className="mt-0.5 text-[12px] font-semibold text-white">Erling Haaland</p>
                <p className="text-[9px] text-muted">{t('analytics.weekLine1')}</p>
              </div>
            </div>
          </div>
        </FadeIn>

        <FadeIn delay={0.14}>
          <div className="card h-full p-4">
            <SectionHeader icon={Goal} title={t('analytics.topScorers')} subtitle={t('analytics.goalsAssists')} action={{ label: t('common.allPlayers'), to: '/players' }} className="mb-3" />
            <div className="h-[330px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={scorerData}
                  layout="vertical"
                  margin={{ top: 0, right: 16, bottom: 0, left: 12 }}
                  barCategoryGap={9}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis type="number" tick={axisTickStyle} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    tick={axisTickStyle}
                    axisLine={false}
                    tickLine={false}
                    width={86}
                  />
                  <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
                  <Bar dataKey="goals" name={t('common.goals')} stackId="a" fill={chartColors.accent} radius={[0, 0, 0, 0]} barSize={13} />
                  <Bar dataKey="assists" name={t('common.assists')} stackId="a" fill={chartColors.blue} radius={[0, 4, 4, 0]} barSize={13} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex items-center gap-4 border-t border-white/[0.05] pt-3 text-[10px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-accent" /> {t('common.goals')}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-400" /> {t('common.assists')}
              </span>
            </div>
          </div>
        </FadeIn>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <FadeIn delay={0.16}>
          <div className="card h-full p-4">
            <SectionHeader icon={Flame} title={t('analytics.discipline')} subtitle={t('analytics.cardsByCompetition')} className="mb-3" />
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={discipline} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="name" tick={{ ...axisTickStyle, fontSize: 9 }} axisLine={false} tickLine={false} />
                  <YAxis tick={axisTickStyle} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
                  <Bar dataKey="yellow" name={t('analytics.yellowCards')} fill={chartColors.amber} fillOpacity={0.85} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="red" name={t('analytics.redCards')} fill={chartColors.rose} fillOpacity={0.85} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex items-center gap-4 border-t border-white/[0.05] pt-3 text-[10px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber" /> {t('analytics.yellowCards')}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-danger" /> {t('analytics.redCards')}
              </span>
            </div>
          </div>
        </FadeIn>

        <FadeIn delay={0.18}>
          <div className="card h-full p-4">
            <SectionHeader icon={Target} title={t('analytics.finishZones')} subtitle={t('analytics.whereGoals')} className="mb-3" />
            <div className="space-y-4 pt-2">
              {finishZones.map((zone, index) => (
                <div key={zone.zone}>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-300">{t(['analytics.insideBox', 'analytics.outsideBox', 'analytics.sixYardBox', 'analytics.headers'][index])}</span>
                    <span className="tabular font-bold text-white">{zone.goals}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                    <span
                      className={cn(
                        'block h-full rounded-full',
                        index === 0 ? 'bg-accent' : index === 1 ? 'bg-sky-400' : index === 2 ? 'bg-violet-400' : 'bg-amber',
                      )}
                      style={{ width: `${(zone.goals / zoneMax) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
              <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                <Sparkles className="h-3 w-3 text-accent" />
                {t('analytics.insight')}
              </p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                {t('analytics.insightText', { count: Math.round((finishZones[0].goals / finishZones.reduce((sum, zone) => sum + zone.goals, 0)) * 100) })}
              </p>
            </div>
          </div>
        </FadeIn>
      </div>
    </div>
  )
}
