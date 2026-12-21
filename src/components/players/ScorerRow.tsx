import { Link } from 'react-router-dom'
import type { Player, Team } from '../../types'
import { useFootballData } from '../../context/FootballDataContext'
import { PlayerAvatar } from '../ui/PlayerAvatar'
import { TeamCrest } from '../ui/TeamCrest'
import { cn, formatNumber, playerStatValue } from '../../lib/utils'

export function ScorerRow({
  player,
  rank,
  metric = 'goals',
  showTeam = true,
  team: teamProp,
}: {
  player: Player
  rank?: number
  metric?: 'goals' | 'assists' | 'rating'
  showTeam?: boolean
  team?: Team
}) {
  const { getTeam } = useFootballData()
  const team = teamProp ?? getTeam(player.teamId)
  const rawMetric = playerStatValue(player, metric)
  const metricValue =
    rawMetric === null
      ? '—'
      : metric === 'rating'
        ? formatNumber(rawMetric, 1)
        : rawMetric

  return (
    <Link
      to={`/players/${player.id}`}
      className="group flex items-center gap-2.5 rounded-xl px-2 py-2 transition-colors duration-200 hover:bg-white/[0.04]"
    >
      {typeof rank === 'number' && (
        <span
          className={cn(
            'tabular grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[9px] font-extrabold transition-colors',
            rank <= 3
              ? 'border-accent/20 bg-accent/[0.08] text-accent'
              : 'border-white/[0.06] bg-white/[0.025] text-muted',
          )}
        >
          {rank}
        </span>
      )}
      <PlayerAvatar player={player} size="sm" team={team} className="transition-transform duration-200 group-hover:scale-105" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-semibold text-slate-200 transition group-hover:text-white">
          {player.shortName}
        </span>
        {showTeam && (
          <span className="flex items-center gap-1 text-[9px] text-muted">
            <TeamCrest team={team} size="xs" className="!h-3.5 !w-3.5 !rounded-[4px] !text-[5px]" />
            <span className="truncate">{team.shortName}</span>
          </span>
        )}
      </span>
      <span className="tabular shrink-0 font-display text-sm font-extrabold text-white transition-colors group-hover:text-accent">{metricValue}</span>
    </Link>
  )
}
