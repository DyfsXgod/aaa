import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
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
import { useFavorites } from '../context/FavoritesContext'
import { axisTickStyle, chartTooltipStyle, gridStroke } from '../lib/chart'
import { cn, formatNumber, getPlayerAttributes, localizeCountry, positionLabel } from '../lib/utils'
import { FadeIn } from '../components/ui/FadeIn'
import { PlayerAvatar } from '../components/ui/PlayerAvatar'
import { TeamCrest } from '../components/ui/TeamCrest'
import { RatingRing } from '../components/ui/RatingRing'
import { SectionHeader } from '../components/ui/SectionHeader'
import { ScorerRow } from '../components/players/ScorerRow'

export function PlayerDetailPage() {
  const { t } = useTranslation()
  const { playerId = 'erling-haaland' } = useParams()
  const navigate = useNavigate()
  const { getTeam, getLeague } = useFootballData()
  const { isPlayerFavorite, togglePlayer } = useFavorites()
  const player = getPlayer(playerId)
  const favorite = isPlayerFavorite(player.id)
  const team = getTeam(player.teamId)
  const attributes = getPlayerAttributes(player)
  const attributeData = Object.entries(attributes).map(([key, value]) => ({
    attribute: t(`playerDetail.${key}`),
    value,
  }))
  const outputData = [
    { name: t('playerDetail.goals'), value: player.stats.goals, color: '#3ddc84' },
    { name: t('playerDetail.assists'), value: player.stats.assists, color: '#60a5fa' },
    { name: t('players.xg'), value: Number(player.stats.xG.toFixed(1)), color: '#fbbf24' },
  ]
  const goalsRank = topScorers.findIndex((item) => item.id === player.id) + 1
  const assistsRank = topAssists.findIndex((item) => item.id === player.id) + 1
  const ratingRank = topRated.findIndex((item) => item.id === player.id) + 1
  const teammates = squadForTeam(team.id).filter((item) => item.id !== player.id)
  const similar = [...players]
    .filter((item) => item.id !== player.id && item.position === player.position)
    .sort((a, b) => b.stats.rating - a.stats.rating)
    .slice(0, 4)
  const per90 = formatNumber(player.stats.minutes > 0 ? player.stats.goals / (player.stats.minutes / 90) : 0, 2)
  const involvement = player.stats.goals + player.stats.assists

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
                  #{player.number} · {t(`position.${player.position}`)}
                </span>
              </div>
              <h1 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-4xl">
                {player.name}
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                <span>{localizeCountry(player.countryCode, player.nationality)}</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{positionLabel(player.position)}</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{t('playerDetail.age')}: {player.age}</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{t('playerDetail.heightValue', { height: player.height })}</span>
                <span className="h-1 w-1 rounded-full bg-white/20" />
                <span>{t('playerDetail.footLabel', { foot: t(`playerDetail.${player.foot.toLowerCase()}`) })}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <RatingRing rating={player.stats.rating} size={82} />
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-muted">{t('playerDetail.seasonRating')}</p>
              <p className="mt-1 font-display text-lg font-extrabold text-white">
                {t(player.stats.rating >= 8 ? 'playerDetail.elite' : player.stats.rating >= 7.5 ? 'playerDetail.excellent' : 'playerDetail.solid')}
              </p>
              <p className="text-[10px] text-muted">
                {t('playerDetail.appsMins', { apps: player.stats.apps, mins: formatNumber(player.stats.minutes) })}
              </p>
            </div>
            <button
              type="button"
              onClick={() => togglePlayer(player.id)}
              aria-label={favorite ? t('favorites.remove') : t('favorites.add')}
              aria-pressed={favorite}
              className={cn(
                'grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition',
                favorite
                  ? 'border-amber/30 bg-amber/10 text-amber'
                  : 'border-white/[0.08] bg-white/[0.03] text-muted hover:border-amber/25 hover:text-amber',
              )}
            >
              <Star className={cn('h-4 w-4', favorite && 'fill-current')} />
            </button>
          </div>
        </div>
      </section>

      <FadeIn>
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {[
            { label: t('playerDetail.appearances'), value: player.stats.apps, icon: CalendarDays },
            { label: t('playerDetail.minutes'), value: formatNumber(player.stats.minutes), icon: Timer },
            { label: t('playerDetail.goals'), value: player.stats.goals, icon: Goal },
            { label: t('playerDetail.assists'), value: player.stats.assists, icon: Sparkles },
            { label: t('playerDetail.expectedGoals'), value: formatNumber(player.stats.xG, 1), icon: Target },
            { label: t('playerDetail.cards'), value: t('playerDetail.cardsValue', { y: player.stats.yellowCards, r: player.stats.redCards }), icon: Square },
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
                <SectionHeader icon={Target} title={t('playerDetail.attributeProfile')} subtitle={t('playerDetail.attributeSub')} className="mb-2" />
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={attributeData} outerRadius="72%">
                      <PolarGrid stroke="rgba(255,255,255,.08)" />
                      <PolarAngleAxis dataKey="attribute" tick={{ fill: '#7c8d83', fontSize: 10 }} />
                      <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                      <Radar
                        name={t('playerDetail.attributeProfile')}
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
                <SectionHeader icon={TrendingUp} title={t('playerDetail.seasonOutput')} subtitle={t('playerDetail.seasonOutputSub')} className="mb-2" />
                <div className="h-[200px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={outputData} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="name" tick={axisTickStyle} axisLine={false} tickLine={false} />
                      <YAxis tick={axisTickStyle} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={chartTooltipStyle} cursor={{ fill: 'rgba(255,255,255,.03)' }} />
                      <Bar dataKey="value" name={t('playerDetail.seasonOutput')} radius={[5, 5, 0, 0]}>
                        {outputData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} fillOpacity={0.85} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 border-t border-white/[0.05] pt-3">
                  {[
                    { label: t('playerDetail.goalsPer90'), value: per90 },
                    { label: t('playerDetail.involvement'), value: involvement },
                    { label: t('playerDetail.xgDiff'), value: formatNumber(player.stats.goals - player.stats.xG, 1) },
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
              <SectionHeader icon={Medal} title={t('playerDetail.performanceDetail')} subtitle={t('playerDetail.performanceSub')} className="mb-4" />
              <div className="space-y-4">
                {[
                  { label: t('playerDetail.goals'), value: player.stats.goals, max: 18, color: 'bg-accent', digits: 0 },
                  { label: t('playerDetail.assists'), value: player.stats.assists, max: 12, color: 'bg-sky-400', digits: 0 },
                  { label: t('playerDetail.expectedGoals'), value: player.stats.xG, max: 16, color: 'bg-amber', digits: 1 },
                  { label: t('playerDetail.minutesPlayed'), value: player.stats.minutes, max: 1400, color: 'bg-violet-400', digits: 0 },
                ].map((item) => (
                  <div key={item.label}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-300">{item.label}</span>
                      <span className="tabular font-bold text-white">
                        {formatNumber(item.value, item.digits)}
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
                    {t('playerDetail.teammates')}
                  </h3>
                  <Link
                    to={`/teams/${team.id}`}
                    className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
                  >
                    {t('playerDetail.clubProfile')}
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
                          {t(`position.${mate.position}`)} · {mate.stats.goals} {t('players.goals')} · {mate.stats.assists} {t('players.assists')}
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
              <SectionHeader icon={UserRound} title={t('playerDetail.playerProfile')} className="mb-2" />
              <dl className="space-y-2 text-[11px]">
                {[
                  { label: t('playerDetail.club'), value: team.name },
                  { label: t('playerDetail.position'), value: positionLabel(player.position) },
                  { label: t('playerDetail.nationality'), value: localizeCountry(player.countryCode, player.nationality) },
                  { label: t('playerDetail.age'), value: `${player.age}` },
                  { label: t('playerDetail.height'), value: t('playerDetail.heightValue', { height: player.height }) },
                  { label: t('playerDetail.preferredFoot'), value: t(`playerDetail.${player.foot.toLowerCase()}`) },
                  { label: t('playerDetail.shirtNumber'), value: `#${player.number}` },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3">
                    <dt className="shrink-0 text-muted">{item.label}</dt>
                    <dd className="truncate text-right font-semibold text-slate-200">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Star} title={t('playerDetail.leagueRankings')} subtitle={getLeague(team.leagueId).name} className="mb-2" />
              <div className="space-y-2">
                {[
                  { label: t('playerDetail.goals'), rank: goalsRank, icon: Goal },
                  { label: t('playerDetail.assists'), rank: assistsRank, icon: Sparkles },
                  { label: t('playerDetail.rating'), rank: ratingRank, icon: Star },
                ].map((item) => {
                  const Icon = item.icon
                  return (
                    <div key={item.label} className="flex items-center gap-2.5 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-2">
                      <Icon className="h-3.5 w-3.5 text-accent" />
                      <span className="flex-1 text-[11px] font-medium text-slate-300">{item.label}</span>
                      <span className="tabular text-[11px] font-extrabold text-white">#{item.rank}</span>
                      <span className="rounded bg-accent/10 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-accent">
                        {t('playerDetail.topPercent', { count: Math.max(3, Math.round((item.rank / players.length) * 100)) })}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Shield} title={t('playerDetail.impactSnapshot')} className="mb-2" />
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: t('playerDetail.involvement'), value: involvement, icon: Target },
                  { label: t('playerDetail.per90'), value: per90, icon: TrendingUp },
                  { label: t('playerDetail.starts'), value: player.stats.apps, icon: CalendarDays },
                  { label: t('playerDetail.rating'), value: formatNumber(player.stats.rating, 1), icon: Star },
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
              <SectionHeader icon={Footprints} title={t('playerDetail.similarPlayers')} className="mb-2" />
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
                  {t('playerDetail.physicalProfile')}
                </p>
                <p className="mt-1 text-[11px] text-slate-300">
                  {t('playerDetail.physicalValue', { height: player.height, foot: t(`playerDetail.${player.foot.toLowerCase()}`), age: player.age })}
                </p>
              </div>
              <Link
                to={`/teams/${team.id}`}
                className="grid h-9 w-9 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-muted transition hover:border-accent/25 hover:text-accent"
                aria-label={t('playerDetail.clubProfile') + ': ' + team.name}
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
