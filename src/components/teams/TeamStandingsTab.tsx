import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Table2, Trophy } from 'lucide-react'
import type { League, StandingRow, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn, formatNumber } from '../../lib/utils'
import { FadeIn } from '../ui/FadeIn'
import { FormPills } from '../ui/FormPills'
import { TeamCrest } from '../ui/TeamCrest'

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
      <div className="break-words text-[9px] font-bold uppercase leading-tight tracking-[0.12em] text-muted">
        {label}
      </div>
      <div className="tabular mt-1.5 font-display text-lg font-extrabold text-white">{value}</div>
    </div>
  )
}

export function TeamStandingsTab({
  team,
  league,
  standing,
  rows,
}: {
  team: Team
  league: League
  standing: StandingRow | undefined
  rows: StandingRow[]
}) {
  const { t } = useTranslation()
  const { getTeam } = useFootballData()
  const goalDifference = standing ? standing.goalsFor - standing.goalsAgainst : null
  const formSummary = standing
    ? t('teamDetail.formSummary', {
        w: standing.form.filter((result) => result === 'W').length,
        d: standing.form.filter((result) => result === 'D').length,
        l: standing.form.filter((result) => result === 'L').length,
      })
    : null

  return (
    <div className="space-y-4">
      {standing ? (
        <FadeIn>
          <div className="card card-spotlight min-w-0 p-4 sm:p-5">
            <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.07] bg-white/[0.035] text-accent">
                  <Trophy className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-[15px] font-bold tracking-tight text-white">
                    {t('teamDetail.standings.title')}
                  </h2>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                    {league.name} · {league.season}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-4 border-b border-white/[0.05] pb-4">
              <div>
                <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                  {t('teamDetail.position')}
                </div>
                <div className="tabular mt-1 font-display text-3xl font-extrabold tracking-tight text-white">
                  #{standing.position}
                </div>
              </div>
              <div>
                <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                  {t('teamDetail.points')}
                </div>
                <div className="tabular mt-1 font-display text-3xl font-extrabold tracking-tight text-accent">
                  {standing.points}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                  {t('teamDetail.recentForm')}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <FormPills form={standing.form} />
                  <span className="text-[10px] text-muted">{formSummary}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <SummaryTile label={t('teamDetail.teamAnalytics.metrics.played')} value={formatNumber(standing.played)} />
              <SummaryTile label={t('teamDetail.teamAnalytics.metrics.won')} value={formatNumber(standing.won)} />
              <SummaryTile label={t('teamDetail.teamAnalytics.metrics.drawn')} value={formatNumber(standing.drawn)} />
              <SummaryTile label={t('teamDetail.teamAnalytics.metrics.lost')} value={formatNumber(standing.lost)} />
              <SummaryTile label={t('teamDetail.goalsFor')} value={formatNumber(standing.goalsFor)} />
              <SummaryTile label={t('teamDetail.goalsAgainst')} value={formatNumber(standing.goalsAgainst)} />
              <SummaryTile
                label={t('teamDetail.teamAnalytics.metrics.goalDifference')}
                value={
                  goalDifference === null
                    ? '—'
                    : `${goalDifference > 0 ? '+' : ''}${formatNumber(goalDifference)}`
                }
              />
            </div>

            <p className="mt-3 text-[10px] leading-relaxed text-muted">
              {t('teamDetail.standings.seasonNote', { season: league.season })}
            </p>
          </div>
        </FadeIn>
      ) : (
        <FadeIn>
          <div className="card min-w-0 p-4 sm:p-5">
            <h2 className="font-display text-[15px] font-bold text-white">
              {t('teamDetail.standings.title')}
            </h2>
            <p className="mt-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-4 text-[11px] text-muted">
              {t('teamDetail.standings.noStanding')}
            </p>
          </div>
        </FadeIn>
      )}

      <FadeIn delay={0.04}>
        <div className="card min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] px-4 py-3.5">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold text-white">
                <Table2 className="h-4 w-4 text-accent" />
                {t('teamDetail.standings.tableTitle')}
              </h3>
              <p className="mt-0.5 text-[10px] text-muted">
                {league.name} · {league.season}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/leagues/${league.id}`}
                className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted transition hover:text-accent"
              >
                {t('common.openLeague')}
                <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </div>

          {rows.length === 0 ? (
            <p className="px-4 py-8 text-center text-[11px] text-muted">
              {t('teamDetail.standings.noTable')}
            </p>
          ) : (
            <div className="min-w-0 px-1 py-1 sm:px-2">
              <table className="w-full border-separate border-spacing-0 text-left">
                <thead>
                  <tr className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">
                    <th className="w-8 px-1.5 py-2 font-semibold sm:px-2">{t('standing.pos')}</th>
                    <th className="px-1.5 py-2 font-semibold sm:px-2">{t('standing.club')}</th>
                    <th className="w-8 px-1 py-2 text-center font-semibold">{t('standing.p')}</th>
                    <th className="hidden w-8 px-1 py-2 text-center font-semibold sm:table-cell">{t('standing.w')}</th>
                    <th className="hidden w-8 px-1 py-2 text-center font-semibold sm:table-cell">{t('standing.d')}</th>
                    <th className="hidden w-8 px-1 py-2 text-center font-semibold sm:table-cell">{t('standing.l')}</th>
                    <th className="w-10 px-1 py-2 text-center font-semibold">{t('standing.gd')}</th>
                    <th className="w-9 px-1 py-2 text-center font-semibold">{t('standing.pts')}</th>
                    <th className="hidden w-[104px] px-2 py-2 text-center font-semibold md:table-cell">
                      {t('common.form')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const rowTeam = getTeam(row.teamId)
                    const gd = row.goalsFor - row.goalsAgainst
                    const leader = row.position <= 4
                    const current = row.teamId === team.id
                    return (
                      <tr
                        key={row.teamId}
                        className={cn(
                          'group transition-colors duration-200 hover:[&>td]:bg-white/[0.03]',
                          current && '[&>td]:bg-accent/[0.055]',
                        )}
                      >
                        <td className="py-1.5 pl-1.5 pr-1 sm:pl-2">
                          <span
                            className={cn(
                              'tabular grid h-5 w-5 place-items-center rounded-md text-[10px] font-bold',
                              leader ? 'bg-accent/10 text-accent' : 'text-muted',
                            )}
                          >
                            {row.position}
                          </span>
                        </td>
                        <td className="px-1.5 py-1.5 sm:px-2">
                          <Link to={`/teams/${rowTeam.id}`} className="flex min-w-0 items-center gap-2">
                            <TeamCrest team={rowTeam} size="xs" />
                            <span
                              className={cn(
                                'truncate text-[11px] font-semibold transition-colors duration-200 group-hover:text-white sm:text-[12px]',
                                current ? 'text-white' : 'text-slate-300',
                              )}
                            >
                              {rowTeam.shortName}
                            </span>
                          </Link>
                        </td>
                        <td className="tabular px-1 py-1.5 text-center text-[11px] text-slate-400">
                          {row.played}
                        </td>
                        <td className="tabular hidden px-1 py-1.5 text-center text-[11px] text-slate-400 sm:table-cell">
                          {row.won}
                        </td>
                        <td className="tabular hidden px-1 py-1.5 text-center text-[11px] text-slate-400 sm:table-cell">
                          {row.drawn}
                        </td>
                        <td className="tabular hidden px-1 py-1.5 text-center text-[11px] text-slate-400 sm:table-cell">
                          {row.lost}
                        </td>
                        <td
                          className={cn(
                            'tabular px-1 py-1.5 text-center text-[11px] font-semibold',
                            gd > 0 ? 'text-accent/90' : gd < 0 ? 'text-danger/80' : 'text-muted',
                          )}
                        >
                          {gd > 0 ? '+' : ''}
                          {gd}
                        </td>
                        <td className="tabular px-1 py-1.5 text-center text-[12px] font-extrabold text-white">
                          {row.points}
                        </td>
                        <td className="hidden px-2 py-1.5 md:table-cell">
                          <div className="flex justify-center">
                            <FormPills form={row.form} size="xs" />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </FadeIn>
    </div>
  )
}
