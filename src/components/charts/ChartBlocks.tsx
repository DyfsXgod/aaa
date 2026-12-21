import { useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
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
import type { FormResult } from '../../types'
import { axisTickStyle, chartColors, chartTooltipStyle, gridStroke } from '../../lib/chart'

export type MatchdayChartPoint = {
  matchday: number
  matchdayLabel: string
  goals: number
  xG: number
}

export function GoalsByMatchdayChart({ data }: { data: MatchdayChartPoint[] }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 14, bottom: 0, left: -18 }}>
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
        <XAxis
          dataKey="matchday"
          tick={axisTickStyle}
          axisLine={false}
          tickLine={false}
          tickFormatter={(value) => String(value)}
        />
        <YAxis tick={axisTickStyle} axisLine={false} tickLine={false} />
        <Tooltip
          contentStyle={chartTooltipStyle}
          labelStyle={{ color: '#7c8d83' }}
          labelFormatter={(value, payload) => {
            const label = payload?.[0]?.payload?.matchdayLabel
            return typeof label === 'string' ? label : String(value)
          }}
        />
        <Area type="monotone" dataKey="goals" name={t('common.goals')} stroke={chartColors.accent} strokeWidth={2.2} fill="url(#goalsFill)" isAnimationActive={!reduce} animationDuration={900} />
        <Area type="monotone" dataKey="xG" name={t('players.xg')} stroke={chartColors.blue} strokeWidth={1.6} fill="url(#xgFill)" isAnimationActive={!reduce} animationDuration={900} animationBegin={120} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export type GoalSourceChartPoint = {
  name: string
  value: number
  color: string
}

export function GoalSourcesChart({ data }: { data: GoalSourceChartPoint[] }) {
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius={52}
          outerRadius={78}
          paddingAngle={3}
          stroke="none"
          isAnimationActive={!reduce}
          animationDuration={900}
        >
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.color} fillOpacity={0.88} />
          ))}
        </Pie>
        <Tooltip contentStyle={chartTooltipStyle} />
      </PieChart>
    </ResponsiveContainer>
  )
}

export type CompetitionChartPoint = {
  short: string
  goalsPerMatch: number
}

export function GoalsPerCompetitionChart({ data }: { data: CompetitionChartPoint[] }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 20, bottom: 0, left: 6 }}>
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
        <Bar dataKey="goalsPerMatch" name={t('analytics.goalsPerMatch')} radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={!reduce} animationDuration={900}>
          {data.map((entry, index) => (
            <Cell key={entry.short} fill={index === 3 ? chartColors.accent : '#2f7d55'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export type ScatterChartPoint = {
  teamId: string
  name: string
  xG: number
  goals: number
  shots: number
}

export function XgVsGoalsChart({ data }: { data: ScatterChartPoint[] }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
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
        <Scatter name={t('common.clubs')} data={data} fill={chartColors.accent} fillOpacity={0.72} isAnimationActive={!reduce} animationDuration={900} />
      </ScatterChart>
    </ResponsiveContainer>
  )
}

export type TopScorerChartPoint = {
  name: string
  goals: number
  assists: number
}

export function TopScorersChart({ data }: { data: TopScorerChartPoint[] }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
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
        <Bar dataKey="goals" name={t('common.goals')} stackId="a" fill={chartColors.accent} radius={[0, 0, 0, 0]} barSize={13} isAnimationActive={!reduce} animationDuration={900} />
        <Bar dataKey="assists" name={t('common.assists')} stackId="a" fill={chartColors.blue} radius={[0, 4, 4, 0]} barSize={13} isAnimationActive={!reduce} animationDuration={900} animationBegin={120} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export type DisciplineChartPoint = {
  name: string
  yellow: number
  red: number
}

export function DisciplineChart({ data }: { data: DisciplineChartPoint[] }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
        <XAxis dataKey="name" tick={{ ...axisTickStyle, fontSize: 9 }} axisLine={false} tickLine={false} />
        <YAxis tick={axisTickStyle} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
        <Bar dataKey="yellow" name={t('analytics.yellowCards')} fill={chartColors.amber} fillOpacity={0.85} radius={[4, 4, 0, 0]} isAnimationActive={!reduce} animationDuration={900} />
        <Bar dataKey="red" name={t('analytics.redCards')} fill={chartColors.rose} fillOpacity={0.85} radius={[4, 4, 0, 0]} isAnimationActive={!reduce} animationDuration={900} animationBegin={120} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export type ClubGoalsChartPoint = {
  teamId: string
  name: string
  goals: number
  conceded: number
}

export function LeagueGoalsByClubChart({ data }: { data: ClubGoalsChartPoint[] }) {
  const { t } = useTranslation()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
        <XAxis dataKey="name" tick={axisTickStyle} axisLine={false} tickLine={false} />
        <YAxis tick={axisTickStyle} axisLine={false} tickLine={false} />
        <Tooltip
          contentStyle={chartTooltipStyle}
          labelStyle={{ color: '#7c8d83' }}
          cursor={{ fill: 'rgba(255,255,255,.03)' }}
        />
        <Bar dataKey="goals" name={t('leagueDetail.goals2')} radius={[4, 4, 0, 0]}>
          {data.map((entry) => (
            <Cell key={entry.teamId} fill={entry.teamId === data[0]?.teamId ? '#3ddc84' : '#2f7d55'} />
          ))}
        </Bar>
        <Bar dataKey="conceded" name={t('leagueDetail.conceded')} fill="rgba(255,255,255,.12)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export type PlayerOutputChartPoint = {
  name: string
  value: number
  color: string
}

export function PlayerSeasonOutputChart({ data }: { data: PlayerOutputChartPoint[] }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
        <XAxis dataKey="name" tick={axisTickStyle} axisLine={false} tickLine={false} />
        <YAxis tick={axisTickStyle} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
        <Bar dataKey="value" name={t('playerDetail.seasonOutput')} radius={[5, 5, 0, 0]} isAnimationActive={!reduce} animationDuration={900}>
          {data.map((entry) => (
            <Cell key={entry.name} fill={entry.color} fillOpacity={0.85} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export type TeamMetricChartPoint = {
  key: string
  name: string
  value: number
}

export function TeamAttackChart({ data }: { data: TeamMetricChartPoint[] }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 14, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="attackShots" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#00c853" stopOpacity={0.55} />
            <stop offset="100%" stopColor="#00ff66" />
          </linearGradient>
          <linearGradient id="attackOther" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#2f8fff" stopOpacity={0.45} />
            <stop offset="100%" stopColor="#63b3ff" />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={gridStroke} horizontal={false} vertical />
        <XAxis type="number" tick={{ ...axisTickStyle, fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis
          type="category"
          dataKey="name"
          width={92}
          tick={{ ...axisTickStyle, fontSize: 10 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
        <Bar
          dataKey="value"
          name={t('teamDetail.teamAnalytics.metrics.perMatch')}
          radius={[0, 6, 6, 0]}
          barSize={12}
          background={{ fill: 'rgba(255,255,255,0.035)', radius: 6 }}
          isAnimationActive={!reduce}
          animationDuration={800}
        >
          {data.map((entry) => (
            <Cell key={entry.key} fill={entry.key === 'shots' ? 'url(#attackShots)' : 'url(#attackOther)'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function TeamDefenseChart({ data }: { data: TeamMetricChartPoint[] }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 14, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="defenseWarm" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.45} />
            <stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>
          <linearGradient id="defenseRose" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fb7185" stopOpacity={0.45} />
            <stop offset="100%" stopColor="#fb7185" />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={gridStroke} horizontal={false} vertical />
        <XAxis type="number" tick={{ ...axisTickStyle, fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis
          type="category"
          dataKey="name"
          width={92}
          tick={{ ...axisTickStyle, fontSize: 10 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
        <Bar
          dataKey="value"
          name={t('teamDetail.teamAnalytics.metrics.perMatch')}
          radius={[0, 6, 6, 0]}
          barSize={12}
          background={{ fill: 'rgba(255,255,255,0.035)', radius: 6 }}
          isAnimationActive={!reduce}
          animationDuration={800}
        >
          {data.map((entry) => (
            <Cell key={entry.key} fill={entry.key === 'redCards' ? 'url(#defenseRose)' : 'url(#defenseWarm)'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export type TeamFormChartPoint = {
  game: string
  points: number
  result: FormResult
}

export function TeamFormChart({ data }: { data: TeamFormChartPoint[] }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -22 }}>
        <defs>
          <linearGradient id="formArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#00ff66" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#00ff66" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={gridStroke} vertical={false} />
        <XAxis dataKey="game" tick={{ ...axisTickStyle, fontSize: 9 }} axisLine={false} tickLine={false} />
        <YAxis domain={[0, 3]} ticks={[0, 1, 3]} tick={{ ...axisTickStyle, fontSize: 9 }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={chartTooltipStyle} cursor={{ stroke: 'rgba(255,255,255,0.08)' }} />
        <Area
          type="monotone"
          dataKey="points"
          name={t('teamDetail.points')}
          stroke="#00e05a"
          strokeWidth={2.5}
          fill="url(#formArea)"
          isAnimationActive={!reduce}
          animationDuration={800}
          dot={(props) => {
            const { cx, cy, payload, index } = props as { cx?: number; cy?: number; payload?: { result?: FormResult }; index?: number }
            const color = payload?.result === 'W' ? '#00ff66' : payload?.result === 'D' ? '#fbbf24' : '#fb7185'
            if (cx === undefined || cy === undefined) return <g key={`dot-${index}`} />
            return <circle key={`dot-${index}`} cx={cx} cy={cy} r={4} fill="#0b100d" stroke={color} strokeWidth={2.2} />
          }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export type TeamContributorChartPoint = {
  name: string
  goals: number
  assists: number
}

export function TeamContributorsChart({ data }: { data: TeamContributorChartPoint[] }) {
  const { t } = useTranslation()
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="contribGoals" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#00c853" stopOpacity={0.55} />
            <stop offset="100%" stopColor="#00ff66" />
          </linearGradient>
          <linearGradient id="contribAssists" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#2f8fff" stopOpacity={0.45} />
            <stop offset="100%" stopColor="#63b3ff" />
          </linearGradient>
        </defs>
        <CartesianGrid stroke={gridStroke} horizontal={false} vertical />
        <XAxis type="number" allowDecimals={false} tick={{ ...axisTickStyle, fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis
          type="category"
          dataKey="name"
          width={90}
          tick={{ ...axisTickStyle, fontSize: 10 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
        <Bar dataKey="goals" name={t('teamDetail.teamAnalytics.metrics.totalGoals')} stackId="contribution" fill="url(#contribGoals)" barSize={14} isAnimationActive={!reduce} animationDuration={800} />
        <Bar dataKey="assists" name={t('common.assists')} stackId="contribution" fill="url(#contribAssists)" radius={[0, 6, 6, 0]} isAnimationActive={!reduce} animationDuration={800} />
      </BarChart>
    </ResponsiveContainer>
  )
}
