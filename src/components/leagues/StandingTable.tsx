import { Link } from 'react-router-dom'
import type { StandingRow } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { cn } from '../../lib/utils'
import { TeamCrest } from '../ui/TeamCrest'
import { FormPills } from '../ui/FormPills'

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
  const { getTeam } = useFootballData()
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-separate border-spacing-0 text-left">
        <thead>
          <tr className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
            <th className="w-9 px-2 py-2 font-semibold">#</th>
            <th className="px-2 py-2 font-semibold">Club</th>
            <th className="w-9 px-2 py-2 text-center font-semibold">P</th>
            {!compact && <th className="w-9 px-2 py-2 text-center font-semibold">W</th>}
            {!compact && <th className="w-9 px-2 py-2 text-center font-semibold">D</th>}
            {!compact && <th className="w-9 px-2 py-2 text-center font-semibold">L</th>}
            <th className="w-12 px-2 py-2 text-center font-semibold">GD</th>
            <th className="w-10 px-2 py-2 text-center font-semibold">Pts</th>
            {!compact && <th className="hidden px-2 py-2 text-center font-semibold md:table-cell">Form</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const team = getTeam(row.teamId)
            const gd = row.goalsFor - row.goalsAgainst
            return (
              <tr
                key={row.teamId}
                className={cn(
                  'group',
                  highlightTeamId === row.teamId && '[&>td]:bg-accent/[0.055]',
                )}
              >
                <td className="relative py-1.5 pl-2 pr-1">
                  <span
                    className={cn(
                      'absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full',
                      row.position <= highlightTop ? 'bg-accent' : 'bg-transparent',
                    )}
                  />
                  <span
                    className={cn(
                      'tabular grid h-5 w-5 place-items-center rounded-md text-[10px] font-bold',
                      row.position <= highlightTop
                        ? 'bg-accent/10 text-accent'
                        : 'text-muted group-hover:text-slate-300',
                    )}
                  >
                    {row.position}
                  </span>
                </td>
                <td className="px-2 py-1.5">
                  <Link to={`/teams/${team.id}`} className="flex items-center gap-2">
                    <TeamCrest team={team} size="xs" />
                    <span className="truncate text-[12px] font-semibold text-slate-200 transition group-hover:text-white">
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
                <td className="tabular px-2 py-1.5 text-center text-[12px] font-extrabold text-white">{row.points}</td>
                {!compact && (
                  <td className="hidden px-2 py-1.5 md:table-cell">
                    <div className="flex justify-center">
                      <FormPills form={row.form} size="xs" />
                    </div>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
