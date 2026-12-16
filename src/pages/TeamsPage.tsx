import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowUpRight, Search, SlidersHorizontal, Star, Users } from 'lucide-react'
import { useFootballData } from '../context/FootballDataContext'
import { PageHeader } from '../components/ui/PageHeader'
import { FilterChips } from '../components/ui/FilterChips'
import { FadeIn } from '../components/ui/FadeIn'
import { Reveal, StaggerGroup, StaggerItem } from '../components/ui/Reveal'
import { TeamCard } from '../components/teams/TeamCard'
import { EmptyState } from '../components/ui/EmptyState'

export function TeamsPage() {
  const { t } = useTranslation()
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
    { value: 'all', label: t('common.allLeagues'), count: teams.length },
    ...leagues.map((league) => ({
      value: league.id,
      label: league.code,
      count: teams.filter((team) => team.leagueId === league.id).length,
    })),
  ]

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('teams.kicker')}
        title={t('teams.title')}
        description={t('teams.description')}
        actions={
          <Link
            to="/favorites"
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber/20 bg-amber/[0.06] px-3 py-2 text-[11px] font-semibold text-amber transition hover:bg-amber/10"
          >
            <Star className="h-3.5 w-3.5" />
            {t('teams.yourClubs')}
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
              placeholder={t('teams.searchPlaceholder')}
              className="w-full bg-transparent text-[12px] text-white outline-none placeholder:text-muted"
              aria-label={t('teams.searchAria')}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-[9px] font-bold uppercase tracking-[0.1em] text-muted transition hover:text-white"
              >
                {t('common.clear')}
              </button>
            )}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em] text-muted">
              <SlidersHorizontal className="h-3 w-3" />
              {t('common.filter')}
            </span>
            <FilterChips options={leagueOptions} value={leagueFilter} onChange={setLeagueFilter} />
          </div>
        </div>
      </FadeIn>

      <FadeIn delay={0.04}>
        <div className="flex items-center justify-between border-b border-white/[0.05] pb-3">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
            <Users className="h-3.5 w-3.5 text-accent" />
            {t('teams.shown', { count: filtered.length })}
          </p>
          <p className="text-[10px] text-muted">
            {leagueFilter === 'all' ? t('common.allCompetitions') : leagues.find((league) => league.id === leagueFilter)?.name}
          </p>
        </div>
      </FadeIn>

      {filtered.length === 0 ? (
        <FadeIn>
          <EmptyState
            icon={Search}
            title={t('teams.empty')}
            description={t('teams.emptyText')}
            action={{ label: t('common.allTeams'), to: '/teams' }}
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
