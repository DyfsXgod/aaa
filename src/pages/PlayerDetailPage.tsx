import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Footprints,
  Goal,
  Medal,
  Ruler,
  Shield,
  Sparkles,
  Square,
  Star,
  Target,
  Timer,
  TrendingUp,
  UserRound,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { getPlayer, players, squadForTeam, topAssists, topRated, topScorers } from '../data'
import { useFootballData } from '../context/FootballDataContext'
import { axisTickStyle, chartTooltipStyle, gridStroke } from '../lib/chart'
import { cn, formatNumber, getPlayerAttributes, positionLabel } from '../lib/utils'
import { FadeIn } from '../components/ui/FadeIn'
import { PlayerAvatar } from '../components/ui/PlayerAvatar'
import { TeamCrest } from '../components/ui/TeamCrest'
import { RatingRing } from '../components/ui/RatingRing'
import { SectionHeader } from '../components/ui/SectionHeader'
import { ScorerRow } from '../components/players/ScorerRow'

const attributeLabels: Record<string, string> = {
  pace: 'Pace',
  shooting: 'Shooting',
  passing: 'Passing',
  dribbling: 'Dribbling',
  defending: 'Defending',
  physical: 'Physical',
}

export function PlayerDetailPage() {
  const { playerId = 'erling-haaland' } = useParams()
  const navigate = useNavigate()
  const { getTeam } = useFootballData()
  const player = getPlayer(playerId)
  const team = getTeam(player.teamId)
  const attributes = getPlayerAttributes(player)
  const attributeData = Object.entries(attributes).map(([key, value]) => ({
    attribute: attributeLabels[key],
    value,
  }))
  const outputData = [
    { name: 'Goals', value: player.stats.goals, color: '#3ddc84' },
    { name: 'Assists', value: player.stats.assists, color: '#60a5fa' },
    { name: 'xG', value: Number(player.stats.xG.toFixed(1)), color: '#fbbf24' },
  ]
  const goalsRank = topScorers.findIndex((item) => item.id === player.id) + 1
  const assistsRank = topAssists.findIndex((item) => item.id === player.id) + 1
  const ratingRank = topRated.findIndex((item) => item.id === player.id) + 1
  const teammates = squadForTeam(team.id).filter((item) => item.id !== player.id)
  const similar = [...players]
    .filter((item) => item.id !== player.id && item.position === player.position)
    .sort((a, b) => b.stats.rating - a.stats.rating)
    .slice(0, 4)
  const per90 = player.stats.minutes > 0 ? (player.stats.goals / (player.stats.minutes / 90)).toFixed(2) : '0.00'
  const involvement = player.stats.goals + player.stats.assists

  return (
    <div className="space-y-8">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted transition hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back
      </button>

      <section className="card relative overflow-hidden p-5 sm:p-7">
        <span
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{ background: `${team.colors.primary}55` }}
        />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <PlayerAvatar player={player} size="xl" className="ring-2 ring-white/15" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/teams/${team.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted transition hover:text-white"
                >
                  <TeamCrest team={team} size="xs" className="!h-3.5 !w-3.5 !rounded-[4px] !text-[5px]" />
                  {team.name}
                </Link>
                <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                  #{player.number} · {player.position}
                </span>
              </div>
              <h1 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-4xl">
                {player.name}
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                <span>{player.nationality}</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{positionLabel(player.position)}</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{player.age} years</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{player.height} cm</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{player.foot} foot</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <RatingRing rating={player.stats.rating} size={82} />
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-muted">Season rating</p>
              <p className="mt-1 font-display text-lg font-extrabold text-white">
                {player.stats.rating >= 8 ? 'Elite' : player.stats.rating >= 7.5 ? 'Excellent' : 'Solid'}
              </p>
              <p className="text-[10px] text-muted">
                {player.stats.apps} apps · {formatNumber(player.stats.minutes)} mins
              </p>
            </div>
          </div>
        </div>
      </section>

      <FadeIn>
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {[
            { label: 'Appearances', value: player.stats.apps, icon: CalendarDays },
            { label: 'Minutes', value: formatNumber(player.stats.minutes), icon: Timer },
            { label: 'Goals', value: player.stats.goals, icon: Goal },
            { label: 'Assists', value: player.stats.assists, icon: Sparkles },
            { label: 'Expected goals', value: player.stats.xG.toFixed(1), icon: Target },
            { label: 'Cards', value: `${player.stats.yellowCards}Y ${player.stats.redCards}R`, icon: Square },
          ].map((stat) => {
            const Icon = stat.icon
            return (
              <div key={stat.label} className="card p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">{stat.label}</span>
                  <Icon className="h-3 w-3 text-muted" />
                </div>
                <div className="tabular mt-1.5 font-display text-xl font-extrabold text-white">{stat.value}</div>
              </div>
            )
          })}
        </div>
      </FadeIn>

      <FadeIn delay={0.05}>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <div className="grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="card p-4">
                <SectionHeader icon={Target} title="Attribute profile" subtitle="Derived from demo season data" className="mb-2" />
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={attributeData} outerRadius="72%">
                      <PolarGrid stroke="rgba(255,255,255,.08)" />
                      <PolarAngleAxis dataKey="attribute" tick={{ fill: '#7c8d83', fontSize: 10 }} />
                      <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                      <Radar
                        name="Attribute"
                        dataKey="value"
                        stroke="#3ddc84"
                        fill="#3ddc84"
                        fillOpacity={0.18}
                        strokeWidth={2}
                      />
                      <Tooltip contentStyle={chartTooltipStyle} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="card p-4">
                <SectionHeader icon={TrendingUp} title="Season output" subtitle="Goals, assists and xG" className="mb-2" />
                <div className="h-[200px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={outputData} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="name" tick={axisTickStyle} axisLine={false} tickLine={false} />
                      <YAxis tick={axisTickStyle} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
                      <Bar dataKey="value" radius={[5, 5, 0, 0]}>
                        {outputData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} fillOpacity={0.85} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 border-t border-white/[0.05] pt-3">
                  {[
                    { label: 'Goals / 90', value: per90 },
                    { label: 'Involvement', value: involvement },
                    { label: 'xG diff', value: (player.stats.goals - player.stats.xG).toFixed(1) },
                  ].map((item) => (
                    <div key={item.label} className="text-center">
                      <div className="tabular text-sm font-extrabold text-white">{item.value}</div>
                      <div className="mt-0.5 text-[8px] font-semibold uppercase tracking-[0.12em] text-muted">{item.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Medal} title="Performance detail" subtitle="How the season breaks down" className="mb-4" />
              <div className="space-y-4">
                {[
                  { label: 'Goals', value: player.stats.goals, max: 18, color: 'bg-accent' },
                  { label: 'Assists', value: player.stats.assists, max: 12, color: 'bg-sky-400' },
                  { label: 'Expected goals', value: player.stats.xG, max: 16, color: 'bg-amber' },
                  { label: 'Minutes played', value: player.stats.minutes, max: 1400, color: 'bg-violet-400' },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-300">{item.label}</span>
                      <span className="tabular font-bold text-white">
                        {item.label === 'Minutes played' ? formatNumber(item.value) : item.value.toFixed(item.label === 'Expected goals' ? 1 : 0)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <span
                        className={cn('block h-full rounded-full', item.color)}
                        style={{ width: `${Math.min(100, Math.max(4, (item.value / item.max) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {teammates.length > 0 && (
              <div className="card overflow-hidden">
                <div className="flex items-center justify-between border-b border-white/[0.05] px-4 py-3.5">
                  <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                    <UserRound className="h-4 w-4 text-accent" />
                    Teammates
                  </h3>
                  <Link
                    to={`/teams/${team.id}`}
                    className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
                  >
                    Club profile
                    <ChevronRight className="h-3 w-3" />
                  </Link>
                </div>
                <div className="grid gap-2 p-3 sm:grid-cols-2">
                  {teammates.map((mate) => (
                    <Link
                      key={mate.id}
                      to={`/players/${mate.id}`}
                      className="group flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3 transition hover:border-accent/20"
                    >
                      <PlayerAvatar player={mate} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-semibold text-slate-200 group-hover:text-white">
                          {mate.name}
                        </span>
                        <span className="block text-[9px] text-muted">
                          {mate.position} · {mate.stats.goals}G {mate.stats.assists}A
                        </span>
                      </span>
                      <ArrowUpRight className="h-3 w-3 text-muted transition group-hover:text-accent" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <aside className="space-y-4">
            <div className="card p-4">
              <SectionHeader icon={UserRound} title="Player profile" className="mb-2" />
              <dl className="space-y-2 text-[11px]">
                {[
                  { label: 'Club', value: team.name },
                  { label: 'Position', value: positionLabel(player.position) },
                  { label: 'Nationality', value: player.nationality },
                  { label: 'Age', value: `${player.age}` },
                  { label: 'Height', value: `${player.height} cm` },
                  { label: 'Preferred foot', value: player.foot },
                  { label: 'Shirt number', value: `#${player.number}` },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3">
                    <dt className="shrink-0 text-muted">{item.label}</dt>
                    <dd className="truncate text-right font-semibold text-slate-200">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Star} title="League rankings" subtitle={team.leagueId.replace('-', ' ')} className="mb-2" />
              <div className="space-y-2">
                {[
                  { label: 'Goals', rank: goalsRank, icon: Goal },
                  { label: 'Assists', rank: assistsRank, icon: Sparkles },
                  { label: 'Rating', rank: ratingRank, icon: Star },
                ].map((item) => {
                  const Icon = item.icon
                  return (
                    <div key={item.label} className="flex items-center gap-2.5 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2">
                      <Icon className="h-3.5 w-3.5 text-accent" />
                      <span className="flex-1 text-[11px] font-medium text-slate-300">{item.label}</span>
                      <span className="tabular text-[11px] font-extrabold text-white">#{item.rank}</span>
                      <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-accent">
                        Top {Math.max(3, Math.round((item.rank / players.length) * 100))}%
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Shield} title="Impact snapshot" className="mb-2" />
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Involvement', value: involvement, icon: Target },
                  { label: 'Per 90', value: per90, icon: TrendingUp },
                  { label: 'Starts', value: player.stats.apps, icon: CalendarDays },
                  { label: 'Rating', value: player.stats.rating.toFixed(1), icon: Star },
                ].map((item) => {
                  const Icon = item.icon
                  return (
                    <div key={item.label} className="rounded-xl border border-white/[0.05] bg-white/[0.02] p-2.5">
                      <div className="flex items-center gap-1 text-[8px] font-bold uppercase tracking-[0.12em] text-muted">
                        <Icon className="h-2.5 w-2.5" />
                        {item.label}
                      </div>
                      <div className="tabular mt-1 font-display text-base font-extrabold text-white">{item.value}</div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Footprints} title="Similar players" className="mb-2" />
              <div className="space-y-0.5">
                {similar.map((item) => (
                  <ScorerRow key={item.id} player={item} metric="rating" />
                ))}
              </div>
            </div>

            <div className="card flex items-center justify-between gap-3 p-4">
              <div>
                <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
                  <Ruler className="h-3 w-3" />
                  Physical profile
                </p>
                <p className="mt-1 text-[11px] text-slate-300">
                  {player.height} cm · {player.foot} footed · {player.age} years
                </p>
              </div>
              <Link
                to={`/teams/${team.id}`}
                className="grid h-9 w-9 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-muted transition hover:border-accent/25 hover:text-accent"
                aria-label={`Open ${team.name}`}
              >
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </aside>
        </div>
      </FadeIn>
    </div>
  )
}
