import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Crown,
  Goal,
  Medal,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Target,
} from 'lucide-react'
import { players, topAssists, topRated, topScorers } from '../data'
import { useFootballData } from '../context/FootballDataContext'
import type { Player, PlayerStats } from '../types'
import { cn, positionShort } from '../lib/utils'
import { PageHeader } from '../components/ui/PageHeader'
import { FilterChips } from '../components/ui/FilterChips'
import { FadeIn } from '../components/ui/FadeIn'
import { Reveal, StaggerGroup, StaggerItem } from '../components/ui/Reveal'
import { PlayerAvatar } from '../components/ui/PlayerAvatar'
import { TeamCrest } from '../components/ui/TeamCrest'
import { EmptyState } from '../components/ui/EmptyState'

type SortKey = 'goals' | 'assists' | 'rating' | 'apps'

const positionOptions = [
  { value: 'all', label: 'All positions' },
  { value: 'GK', label: 'GK' },
  { value: 'DF', label: 'DF' },
  { value: 'MF', label: 'MF' },
  { value: 'FW', label: 'FW' },
]

function metric(player: Player, key: SortKey) {
  return key === 'rating' ? player.stats.rating : player.stats[key as keyof PlayerStats]
}

const spotlightCards = [
  {
    label: 'Top scorer',
    player: topScorers[0],
    value: topScorers[0].stats.goals,
    unit: 'goals',
    icon: Goal,
    tone: 'text-accent',
    to: (player: Player) => `/players/${player.id}`,
  },
  {
    label: 'Playmaker',
    player: topAssists[0],
    value: topAssists[0].stats.assists,
    unit: 'assists',
    icon: Sparkles,
    tone: 'text-sky-400',
    to: (player: Player) => `/players/${player.id}`,
  },
  {
    label: 'Highest rated',
    player: topRated[0],
    value: topRated[0].stats.rating.toFixed(1),
    unit: 'rating',
    icon: Star,
    tone: 'text-amber',
    to: (player: Player) => `/players/${player.id}`,
  },
]

export function PlayersPage() {
  const { getTeam, leagues } = useFootballData()
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState('all')
  const [leagueFilter, setLeagueFilter] = useState('all')
  const [sortKey, setSortKey] = useState<SortKey>('goals')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return players.filter((player) => {
      const team = getTeam(player.teamId)
      const leagueOk = leagueFilter === 'all' || team.leagueId === leagueFilter
      const positionOk = position === 'all' || player.position === position
      const queryOk =
        !q ||
        `${player.name} ${player.shortName} ${team.name} ${player.nationality} ${player.position}`
          .toLowerCase()
          .includes(q)
      return leagueOk && positionOk && queryOk
    })
  }, [query, position, leagueFilter, getTeam])

  const sorted = useMemo(() => {
    const list = [...filtered]
    list.sort((a, b) => {
      const diff = metric(a, sortKey) - metric(b, sortKey)
      return sortDir === 'asc' ? diff : -diff
    })
    return list
  }, [filtered, sortKey, sortDir])

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) setSortDir((current) => (current === 'desc' ? 'asc' : 'desc'))
    else {
      setSortKey(key)
      setSortDir('desc')
    }
  }

  const leagueOptions = [
    { value: 'all', label: 'All leagues' },
    ...leagues.map((league) => ({ value: league.id, label: league.code })),
  ]

  const sortButton = (key: SortKey, label: string) => (
    <button
      type="button"
      onClick={() => toggleSort(key)}
      className={cn(
        'inline-flex items-center gap-0.5 transition hover:text-slate-200',
        sortKey === key && 'text-accent',
      )}
    >
      {label}
      {sortKey === key &&
        (sortDir === 'desc' ? <ArrowDown className="h-2.5 w-2.5" /> : <ArrowUp className="h-2.5 w-2.5" />)}
    </button>
  )

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Player database"
        title="Players"
        description="Goals, assists and ratings from across Europe. Sort the leaderboard, compare positions and open a full player profile."
        actions={
          <Link
            to="/analytics"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-300 transition hover:border-accent/25 hover:text-accent"
          >
            <BarChart3 className="h-3.5 w-3.5 text-accent" />
            Analytics hub
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      <FadeIn>
        <div className="grid gap-3 md:grid-cols-3">
          {spotlightCards.map((card) => {
            const Icon = card.icon
            return (
              <Link
                key={card.label}
                to={card.to(card.player)}
                className="card card-hover group relative overflow-hidden p-4"
              >

                <div className="relative flex items-center justify-between">
                  <span className={cn('flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em]', card.tone)}>
                    <Icon className="h-3 w-3" />
                    {card.label}
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
                </div>
                <div className="relative mt-4 flex items-center gap-3">
                  <PlayerAvatar player={card.player} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm font-bold text-white">{card.player.name}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
                      <TeamCrest
                        team={getTeam(card.player.teamId)}
                        size="xs"
                        className="!h-3.5 !w-3.5 !rounded-[4px] !text-[5px]"
                      />
                      {getTeam(card.player.teamId).shortName} · {positionShort(card.player.position)}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="tabular font-display text-2xl font-extrabold text-white">{card.value}</div>
                    <div className="text-[8px] font-semibold uppercase tracking-[0.14em] text-muted">{card.unit}</div>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      </FadeIn>

      <FadeIn delay={0.04}>
        <div className="card space-y-3 p-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex h-10 w-full items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 lg:max-w-sm">
              <Search className="h-4 w-4 shrink-0 text-muted" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search a player, club or nation…"
                className="w-full bg-transparent text-[12px] text-white outline-none placeholder:text-muted"
                aria-label="Search players"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-[9px] font-bold uppercase tracking-[0.1em] text-muted transition hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
                <SlidersHorizontal className="h-3 w-3" />
                Position
              </span>
              <FilterChips options={positionOptions} value={position} onChange={setPosition} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.05] pt-3">
            <span className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted">League</span>
            <FilterChips options={leagueOptions} value={leagueFilter} onChange={setLeagueFilter} />
          </div>
        </div>
      </FadeIn>

      <FadeIn delay={0.06}>
        <div className="flex items-center justify-between border-b border-white/[0.05] pb-3">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            <Medal className="h-3.5 w-3.5 text-accent" />
            {sorted.length} players shown
          </p>
          <p className="flex items-center gap-1.5 text-[10px] text-muted">
            <Crown className="h-3 w-3 text-amber" />
            Sorted by {sortKey}
          </p>
        </div>
      </FadeIn>

      {sorted.length === 0 ? (
        <FadeIn>
          <EmptyState
            icon={Search}
            title="No players found"
            description="No player matches those filters. Try another name, position or league."
          >
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setPosition('all')
                setLeagueFilter('all')
              }}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-accent/30 hover:text-accent"
            >
              Reset filters
            </button>
          </EmptyState>
        </FadeIn>
      ) : (
        <FadeIn delay={0.08}>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left">
                <thead>
                  <tr className="border-b border-white/[0.05] text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                    <th className="w-12 px-4 py-3 font-semibold">#</th>
                    <th className="px-3 py-3 font-semibold">Player</th>
                    <th className="px-3 py-3 font-semibold">Club</th>
                    <th className="w-12 px-3 py-3 text-center font-semibold">Pos</th>
                    <th className="w-12 px-3 py-3 text-center font-semibold">{sortButton('apps', 'Apps')}</th>
                    <th className="w-12 px-3 py-3 text-center font-semibold">{sortButton('goals', 'Goals')}</th>
                    <th className="w-14 px-3 py-3 text-center font-semibold">{sortButton('assists', 'Assists')}</th>
                    <th className="w-14 px-3 py-3 text-center font-semibold">xG</th>
                    <th className="w-16 px-3 py-3 text-center font-semibold">{sortButton('rating', 'Rating')}</th>
                    <th className="w-10 px-3 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((player, index) => {
                    const team = getTeam(player.teamId)
                    return (
                      <tr key={player.id} className="group transition-colors hover:bg-white/[0.025]">
                        <td className="px-4 py-2.5">
                          <span
                            className={cn(
                              'tabular text-[11px] font-bold',
                              index < 3 ? 'text-accent' : 'text-muted',
                            )}
                          >
                            {index + 1}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <Link to={`/players/${player.id}`} className="flex items-center gap-2.5">
                            <PlayerAvatar player={player} size="sm" />
                            <span className="min-w-0">
                              <span className="block truncate text-[12px] font-semibold text-slate-200 group-hover:text-white">
                                {player.name}
                              </span>
                              <span className="block text-[9px] text-muted">
                                {player.nationality} · #{player.number}
                              </span>
                            </span>
                          </Link>
                        </td>
                        <td className="px-3 py-2.5">
                          <Link to={`/teams/${team.id}`} className="flex items-center gap-1.5">
                            <TeamCrest team={team} size="xs" />
                            <span className="truncate text-[11px] font-medium text-slate-400 transition hover:text-white">
                              {team.shortName}
                            </span>
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[9px] font-bold text-muted">
                            {player.position}
                          </span>
                        </td>
                        <td className="tabular px-3 py-2.5 text-center text-[11px] text-slate-400">
                          {player.stats.apps}
                        </td>
                        <td className="tabular px-3 py-2.5 text-center text-[12px] font-bold text-slate-200">
                          {player.stats.goals}
                        </td>
                        <td className="tabular px-3 py-2.5 text-center text-[12px] font-bold text-slate-200">
                          {player.stats.assists}
                        </td>
                        <td className="tabular px-3 py-2.5 text-center text-[11px] text-slate-400">
                          {player.stats.xG.toFixed(1)}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span
                            className={cn(
                              'tabular inline-grid h-6 min-w-8 place-items-center rounded-md px-1 text-[11px] font-extrabold',
                              player.stats.rating >= 8
                                ? 'bg-accent/10 text-accent'
                                : player.stats.rating >= 7
                                  ? 'bg-amber/10 text-amber'
                                  : 'bg-white/[0.05] text-slate-300',
                            )}
                          >
                            {player.stats.rating.toFixed(1)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <Link
                            to={`/players/${player.id}`}
                            className="grid h-6 w-6 place-items-center rounded-md text-muted transition hover:bg-white/5 hover:text-accent"
                            aria-label={`Open ${player.name}`}
                          >
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] px-4 py-3 text-[10px] text-muted">
              <span>Showing {sorted.length} of {players.length} tracked players</span>
              <span className="flex items-center gap-1.5">
                <Target className="h-3 w-3 text-accent" />
                Demo dataset · 2026/27 season
              </span>
            </div>
          </div>
        </FadeIn>
      )}

      <FadeIn delay={0.1}>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: 'Average rating', value: (players.reduce((sum, p) => sum + p.stats.rating, 0) / players.length).toFixed(2), hint: 'across tracked players', icon: Star, tone: 'text-amber bg-amber/10 border-amber/15' },
            { label: 'Total goals', value: players.reduce((sum, p) => sum + p.stats.goals, 0), hint: 'this season', icon: Goal, tone: 'text-accent bg-accent/10 border-accent/15' },
            { label: 'Total assists', value: players.reduce((sum, p) => sum + p.stats.assists, 0), hint: 'this season', icon: Sparkles, tone: 'text-sky-400 bg-sky-400/10 border-sky-400/15' },
          ].map((stat) => {
            const Icon = stat.icon
            return (
              <div key={stat.label} className="card flex items-center justify-between gap-3 p-4">
                <div>
                  <div className="label">{stat.label}</div>
                  <div className="tabular mt-1 font-display text-2xl font-extrabold text-white">{stat.value}</div>
                  <div className="mt-0.5 text-[10px] text-muted">{stat.hint}</div>
                </div>
                <span className={cn('grid h-11 w-11 place-items-center rounded-xl border', stat.tone)}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
            )
          })}
        </div>
      </FadeIn>
    </div>
  )
}
