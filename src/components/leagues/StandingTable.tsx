import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import type { StandingRow } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn } from '../../lib/utils'
import { TeamCrest } from '../ui/TeamCrest'
import { FormPills } from '../ui/FormPills'
import { easeOut } from '../../lib/motion'

export function StandingTable({
  rows,
  compact = false,
  highlightTop = 4,
  highlightTeamId,
}: {
  rows: StandingRow[]
  compact?: boolean
  highlightTop?: number
  highlightTeamId?: string
}) {
  const { t } = useTranslation()
  const { getTeam } = useFootballData()
  const reduce = useReducedMotion()
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-separate border-spacing-0 text-left">
        <thead>
          <tr className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
            <th className="w-9 px-2 py-2 font-semibold">{t('standing.pos')}</th>
            <th className="px-2 py-2 font-semibold">{t('standing.club')}</th>
            <th className="w-9 px-2 py-2 text-center font-semibold">{t('standing.p')}</th>
            {!compact && <th className="w-9 px-2 py-2 text-center font-semibold">{t('standing.w')}</th>}
            {!compact && <th className="w-9 px-2 py-2 text-center font-semibold">{t('standing.d')}</th>}
            {!compact && <th className="w-9 px-2 py-2 text-center font-semibold">{t('standing.l')}</th>}
            <th className="w-12 px-2 py-2 text-center font-semibold">{t('standing.gd')}</th>
            <th className="w-10 px-2 py-2 text-center font-semibold">{t('standing.pts')}</th>
            {!compact && <th className="hidden px-2 py-2 text-center font-semibold md:table-cell">{t('common.form')}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const team = getTeam(row.teamId)
            const gd = row.goalsFor - row.goalsAgainst
            const leader = row.position <= highlightTop
            return (
              <motion.tr
                key={row.teamId}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-24px' }}
                transition={{ duration: 0.28, delay: reduce ? 0 : Math.min(index * 0.02, 0.18), ease: easeOut }}
                className={cn(
                  'group transition-colors duration-200 hover:[&>td]:bg-white/[0.03]',
                  highlightTeamId === row.teamId && '[&>td]:bg-accent/[0.055]',
                )}
              >
                <td className="relative py-1.5 pl-2 pr-1">
                  <span
                    className={cn(
                      'absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full transition-all duration-300',
                      leader ? 'bg-accent opacity-100' : 'bg-white/10 opacity-0 group-hover:opacity-100',
                    )}
                  />
                  <span
                    className={cn(
                      'tabular grid h-5 w-5 place-items-center rounded-md text-[10px] font-bold transition-colors duration-200',
                      leader
                        ? 'bg-accent/10 text-accent'
                        : 'text-muted group-hover:bg-white/[0.04] group-hover:text-slate-300',
                    )}
                  >
                    {row.position}
                  </span>
                </td>
                <td className="px-2 py-1.5">
                  <Link to={`/teams/${team.id}`} className="flex items-center gap-2">
                    <TeamCrest team={team} size="xs" className="transition-transform duration-300 group-hover:scale-105" />
                    <span className="truncate text-[12px] font-semibold text-slate-200 transition-colors duration-200 group-hover:text-white">
                      {team.shortName}
                    </span>
                  </Link>
                </td>
                <td className="tabular px-2 py-1.5 text-center text-[11px] text-slate-400">{row.played}</td>
                {!compact && (
                  <td className="tabular px-2 py-1.5 text-center text-[11px] text-slate-400">{row.won}</td>
                )}
                {!compact && (
                  <td className="tabular px-2 py-1.5 text-center text-[11px] text-slate-400">{row.drawn}</td>
                )}
                {!compact && (
                  <td className="tabular px-2 py-1.5 text-center text-[11px] text-slate-400">{row.lost}</td>
                )}
                <td
                  className={cn(
                    'tabular px-2 py-1.5 text-center text-[11px] font-semibold',
                    gd > 0 ? 'text-accent/90' : gd < 0 ? 'text-danger/80' : 'text-muted',
                  )}
                >
                  {gd > 0 ? '+' : ''}
                  {gd}
                </td>
                <td className="tabular px-2 py-1.5 text-center text-[12px] font-extrabold text-white">
                  <span className={cn('inline-block transition-transform duration-200 group-hover:scale-[1.04]', leader && 'text-white')}>
                    {row.points}
                  </span>
                </td>
                {!compact && (
                  <td className="hidden px-2 py-1.5 md:table-cell">
                    <div className="flex justify-center">
                      <FormPills form={row.form} size="xs" />
                    </div>
                  </td>
                )}
              </motion.tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
