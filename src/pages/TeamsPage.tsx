import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Search, SlidersHorizontal, Star, Users } from 'lucide-react'
import { useFootballData } from '../context/FootballDataContext'
import { PageHeader } from '../components/ui/PageHeader'
import { FilterChips } from '../components/ui/FilterChips'
import { FadeIn } from '../components/ui/FadeIn'
import { Reveal, StaggerGroup, StaggerItem } from '../components/ui/Reveal'
import { TeamCard } from '../components/teams/TeamCard'
import { EmptyState } from '../components/ui/EmptyState'

export function TeamsPage() {
  const [query, setQuery] = useState('')
  const [leagueFilter, setLeagueFilter] = useState('all')
  const { leagues, teams } = useFootballData()

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return teams.filter((team) => {
      const leagueOk = leagueFilter === 'all' || team.leagueId === leagueFilter
      const queryOk =
        !q ||
        `${team.name} ${team.shortName} ${team.city} ${team.stadium} ${team.coach} ${team.code}`
          .toLowerCase()
          .includes(q)
      return leagueOk && queryOk
    })
  }, [query, leagueFilter, teams])

  const leagueOptions = [
    { value: 'all', label: 'All leagues', count: teams.length },
    ...leagues.map((league) => ({
      value: league.id,
      label: league.code,
      count: teams.filter((team) => team.leagueId === league.id).length,
    })),
  ]

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Club directory"
        title="Teams"
        description="Thirty clubs across Europe’s top five leagues. Browse squads, form, stadiums and the stories behind the season."
        actions={
          <Link
            to="/favorites"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber/20 bg-amber/[0.06] px-3 py-2 text-[11px] font-semibold text-amber transition hover:bg-amber/10"
          >
            <Star className="h-3.5 w-3.5" />
            Your clubs
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        }
      />

      <FadeIn>
        <div className="card flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex h-10 w-full items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 lg:max-w-sm">
            <Search className="h-4 w-4 shrink-0 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search a club, city or coach…"
              className="w-full bg-transparent text-[12px] text-white outline-none placeholder:text-muted"
              aria-label="Search teams"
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
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
              <SlidersHorizontal className="h-3 w-3" />
              Filter
            </span>
            <FilterChips options={leagueOptions} value={leagueFilter} onChange={setLeagueFilter} />
          </div>
        </div>
      </FadeIn>

      <FadeIn delay={0.04}>
        <div className="flex items-center justify-between border-b border-white/[0.05] pb-3">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            <Users className="h-3.5 w-3.5 text-accent" />
            {filtered.length} {filtered.length === 1 ? 'club' : 'clubs'} shown
          </p>
          <p className="text-[10px] text-muted">
            {leagueFilter === 'all' ? 'All competitions' : leagues.find((league) => league.id === leagueFilter)?.name}
          </p>
        </div>
      </FadeIn>

      {filtered.length === 0 ? (
        <FadeIn>
          <EmptyState
            icon={Search}
            title="No clubs found"
            description="No team matches that search and league combination. Try a different spelling or reset the filters."
            action={{ label: 'Browse all teams', to: '/teams' }}
          />
        </FadeIn>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((team, index) => (
            <FadeIn key={team.id} delay={Math.min(index * 0.015, 0.24)}>
              <TeamCard team={team} />
            </FadeIn>
          ))}
        </div>
      )}
    </div>
  )
}
