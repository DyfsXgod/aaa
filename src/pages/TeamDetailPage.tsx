import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  Building2,
  CalendarDays,
  ChevronRight,
  Goal,
  MapPin,
  Shield,
  Star,
  Trophy,
  UserRound,
  Users,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts'
import { squadForTeam } from '../data'
import { useFootballData } from '../context/FootballDataContext'
import { chartTooltipStyle } from '../lib/chart'
import { cn, formatMatchDateLabel, formatNumber } from '../lib/utils'
import { useFavorites } from '../context/FavoritesContext'
import { FadeIn } from '../components/ui/FadeIn'
import { TeamCrest } from '../components/ui/TeamCrest'
import { PlayerAvatar } from '../components/ui/PlayerAvatar'
import { FormPills } from '../components/ui/FormPills'
import { RatingRing } from '../components/ui/RatingRing'
import { SectionHeader } from '../components/ui/SectionHeader'
import { StandingTable } from '../components/leagues/StandingTable'
import { MatchRow } from '../components/matches/MatchRow'

const positionOrder = { GK: 0, DF: 1, MF: 2, FW: 3 } as const

export function TeamDetailPage() {
  const { t } = useTranslation()
  const { teamId = 'arsenal' } = useParams()
  const navigate = useNavigate()
  const { getTeam, getLeague, matches, standings } = useFootballData()
  const team = getTeam(teamId)
  const league = getLeague(team.leagueId)
  const squad = [...squadForTeam(team.id)].sort(
    (a, b) => positionOrder[a.position] - positionOrder[b.position] || b.stats.goals - a.stats.goals,
  )
  const standing = (standings[team.leagueId] ?? []).find((row) => row.teamId === team.id)
  const teamMatches = matches.filter(
    (match) => match.homeTeamId === team.id || match.awayTeamId === team.id,
  )
  const upcoming = teamMatches.filter((match) => match.status !== 'finished')
  const nextMatch = upcoming[0]
  const nextOpponent = nextMatch
    ? getTeam(nextMatch.homeTeamId === team.id ? nextMatch.awayTeamId : nextMatch.homeTeamId)
    : team
  const { isTeamFavorite, toggleTeam } = useFavorites()
  const favorite = isTeamFavorite(team.id)
  const topPlayer = [...squad].sort((a, b) => b.stats.rating - a.stats.rating)[0]
  const formData = useMemo(
    () =>
      team.form.map((result, index) => ({
        game: `#${index + 1}`,
        points: result === 'W' ? 3 : result === 'D' ? 1 : 0,
        result,
      })),
    [team.form],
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
          style={{ background: `${team.colors.primary}55` }}
        />

        <div className="relative flex flex-col gap-7 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <TeamCrest team={team} size="xl" glow />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/leagues/${league.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted transition hover:text-white"
                >
                  <Trophy className="h-3 w-3" />
                  {league.name}
                </Link>
                <span className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                  {t('teamDetail.established', { year: team.founded })}
                </span>
              </div>
              <h1 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-4xl">
                {team.name}
              </h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {team.city}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3 w-3" />
                  {team.stadium}
                </span>
                <span className="inline-flex items-center gap-1">
                  <UserRound className="h-3 w-3" />
                  {team.coach}
                </span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => toggleTeam(team.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[11px] font-bold transition',
                favorite
                  ? 'border-amber/30 bg-amber/10 text-amber'
                  : 'border-white/[0.08] bg-white/[0.04] text-slate-200 hover:border-amber/30 hover:text-amber',
              )}
            >
              <Star className={cn('h-4 w-4', favorite && 'fill-current')} />
              {favorite ? t('teamDetail.following') : t('teamDetail.follow')}
            </button>
            <Link
              to={`/leagues/${league.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3.5 py-2.5 text-[11px] font-semibold text-slate-200 transition hover:bg-white/[0.07]"
            >
              {t('teamDetail.leagueTable')}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="relative mt-7 grid grid-cols-2 gap-2 border-t border-white/[0.06] pt-5 sm:grid-cols-5">
          {[
            { label: t('teamDetail.position'), value: standing ? `#${standing.position}` : '—' },
            { label: t('teamDetail.points'), value: standing?.points ?? '—' },
            { label: t('teamDetail.goalsFor'), value: standing?.goalsFor ?? '—' },
            { label: t('teamDetail.goalsAgainst'), value: standing?.goalsAgainst ?? '—' },
            { label: t('teamDetail.playersTracked'), value: squad.length },
          ].map((stat) => (
            <div key={stat.label}>
              <div className="text-[8px] font-bold uppercase tracking-[0.16em] text-muted">{stat.label}</div>
              <div className="tabular mt-1 font-display text-lg font-extrabold text-white">{stat.value}</div>
            </div>
          ))}
        </div>
      </section>

      <FadeIn>
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] px-4 py-3.5">
                <h2 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <Users className="h-4 w-4 text-accent" />
                  {t('teamDetail.keyPlayers')}
                </h2>
                <Link
                  to="/players"
                  className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
                >
                  {t('common.playerDatabase')}
                  <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="grid gap-2 p-3 sm:grid-cols-2">
                {squad.map((player) => (
                  <Link
                    key={player.id}
                    to={`/players/${player.id}`}
                    className="group flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3 transition hover:border-accent/20 hover:bg-white/[0.04]"
                  >
                    <PlayerAvatar player={player} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-semibold text-slate-200 group-hover:text-white">
                          {player.name}
                        </span>
                        <span className="rounded bg-white/[0.06] px-1 text-[8px] font-bold text-muted">
                          {t(`position.${player.position}`)}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[9px] text-muted">
                        #{player.number} · {t('matches.goals', { count: player.stats.goals })} · {player.stats.assists} {t('common.assists')}
                      </span>
                    </span>
                    <span className="tabular shrink-0 font-display text-sm font-extrabold text-accent">
                      {formatNumber(player.stats.rating, 1)}
                    </span>
                  </Link>
                ))}
                {squad.length === 0 && (
                  <p className="col-span-2 px-3 py-8 text-center text-xs text-muted">
                    {t('teamDetail.noPlayers')}
                  </p>
                )}
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/[0.05] px-4 py-3.5">
                <h2 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                  <CalendarDays className="h-4 w-4 text-accent" />
                  {t('teamDetail.fixturesResults')}
                </h2>
                <Link
                  to="/matches"
                  className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
                >
                  {t('common.schedule')}
                  <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="space-y-0.5 p-2">
                {teamMatches.map((match) => (
                  <MatchRow key={match.id} match={match} showLeague />
                ))}
              </div>
            </div>
          </div>

          <aside className="space-y-4">
            {nextMatch && (
              <div className="card relative overflow-hidden p-4">

                <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-accent">
                  <CalendarDays className="h-3 w-3" />
                  {t('teamDetail.nextMatch')}
                </p>
                <p className="mt-1.5 text-[10px] text-muted">
                  {formatMatchDateLabel(nextMatch.dateLabel)} · {nextMatch.time} · {nextMatch.venue}
                </p>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <Link to={`/teams/${team.id}`} className="flex min-w-0 items-center gap-2">
                    <TeamCrest team={team} size="sm" />
                    <span className="truncate text-[12px] font-semibold text-slate-200">{team.shortName}</span>
                  </Link>
                  <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">{t('common.vs')}</span>
                  <Link
                    to={`/teams/${nextOpponent.id}`}
                    className="flex min-w-0 items-center gap-2"
                  >
                    <span className="truncate text-[12px] font-semibold text-slate-200">
                      {nextOpponent.shortName}
                    </span>
                    <TeamCrest team={nextOpponent} size="sm" />
                  </Link>
                </div>
                <Link
                  to={`/matches/${nextMatch.id}`}
                  className="mt-3 flex items-center justify-center gap-1.5 rounded-lg bg-accent py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-ink transition hover:bg-accentStrong"
                >
                  {t('common.matchCentre')}
                  <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
            )}

            <div className="card p-4">
              <SectionHeader icon={Shield} title={t('teamDetail.leaguePosition')} className="mb-2" />
              <StandingTable
                rows={(standings[team.leagueId] ?? []).slice(0, 6)}
                compact
                highlightTeamId={team.id}
              />
              <Link
                to={`/leagues/${league.id}`}
                className="mt-3 flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
              >
                {t('common.fullTable')}
                <ChevronRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Award} title={t('teamDetail.recentForm')} className="mb-3" />
              <div className="flex items-center justify-between">
                <FormPills form={team.form} />
                <span className="text-[10px] text-muted">
                  {t('teamDetail.formSummary', { w: team.form.filter((result) => result === 'W').length, d: team.form.filter((result) => result === 'D').length, l: team.form.filter((result) => result === 'L').length })}
                </span>
              </div>
              <div className="mt-3 h-[78px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={formData} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                    <XAxis dataKey="game" tick={{ fill: '#7c8d83', fontSize: 9 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      cursor={{ fill: 'rgba(255,255,255,.03)' }}
                    />
                    <Bar dataKey="points" name={t('teamDetail.points')} radius={[3, 3, 0, 0]}>
                      {formData.map((entry, index) => (
                        <Cell
                          key={index}
                          fill={entry.result === 'W' ? '#3ddc84' : entry.result === 'D' ? '#fbbf24' : '#fb7185'}
                          fillOpacity={0.85}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card p-4">
              <SectionHeader icon={Building2} title={t('teamDetail.profile')} className="mb-2" />
              <dl className="space-y-2 text-[11px]">
                {[
                  { label: t('teamDetail.stadium'), value: team.stadium },
                  { label: t('teamDetail.city'), value: team.city },
                  { label: t('teamDetail.founded'), value: team.founded },
                  { label: t('teamDetail.headCoach'), value: team.coach },
                  { label: t('teamDetail.league'), value: league.name },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-3">
                    <dt className="shrink-0 text-muted">{item.label}</dt>
                    <dd className="truncate text-right font-semibold text-slate-200">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {topPlayer && (
              <div className="card relative overflow-hidden p-4">

                <p className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
                  <Goal className="h-3 w-3 text-accent" />
                  {t('teamDetail.playerToWatch')}
                </p>
                <div className="mt-3 flex items-center gap-3">
                  <PlayerAvatar player={topPlayer} size="lg" />
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/players/${topPlayer.id}`}
                      className="truncate font-display text-sm font-bold text-white transition hover:text-accent"
                    >
                      {topPlayer.name}
                    </Link>
                    <p className="mt-0.5 text-[10px] text-muted">
                      {t('matches.goals', { count: topPlayer.stats.goals })} · {topPlayer.stats.assists} {t('common.assists')}
                    </p>
                  </div>
                  <RatingRing rating={topPlayer.stats.rating} size={46} />
                </div>
              </div>
            )}
          </aside>
        </div>
      </FadeIn>
    </div>
  )
}
