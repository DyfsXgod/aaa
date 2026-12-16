import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, Clock3, Filter, MapPin, Radio, Star } from 'lucide-react'
import { useFootballData } from '../context/FootballDataContext'
import { cn, formatMatchDateLabel, localizeCountry } from '../lib/utils'
import { PageHeader } from '../components/ui/PageHeader'
import { FilterChips } from '../components/ui/FilterChips'
import { EmptyState } from '../components/ui/EmptyState'
import { FadeIn } from '../components/ui/FadeIn'
import { LeagueBadge } from '../components/ui/LeagueBadge'
import { MatchRow } from '../components/matches/MatchRow'

const statusOptions = [
  { value: 'all', key: 'matches.allMatches' },
  { value: 'live', key: 'matches.live' },
  { value: 'scheduled', key: 'matches.scheduled' },
  { value: 'finished', key: 'matches.results' },
]

export function MatchesPage() {
  const { t, i18n } = useTranslation()
  const { getLeague, leagues, matches } = useFootballData()
  const dates = useMemo(() => {
    const order: string[] = []
    matches.forEach((match) => {
      if (!order.includes(match.dateLabel)) order.push(match.dateLabel)
    })
    return order
  }, [matches])

  const [date, setDate] = useState('Today')
  const [status, setStatus] = useState('all')
  const [leagueId, setLeagueId] = useState('all')

  const dateMatches = matches.filter((match) => match.dateLabel === date)
  const filtered = dateMatches.filter((match) => {
    const statusOk =
      status === 'all' ||
      (status === 'live'
        ? match.status === 'live' || match.status === 'halftime'
        : match.status === status)
    const leagueOk = leagueId === 'all' || match.leagueId === leagueId
    return statusOk && leagueOk
  })

  const grouped = Array.from(
    filtered.reduce((map, match) => {
      const list = map.get(match.leagueId) ?? []
      list.push(match)
      map.set(match.leagueId, list)
      return map
    }, new Map<string, typeof matches>()),
  )

  const leagueOptions = [
    { value: 'all', label: t('common.allLeagues'), count: dateMatches.length },
    ...leagues
      .filter((league) => dateMatches.some((match) => match.leagueId === league.id))
      .map((league) => ({
        value: league.id,
        label: league.code,
        count: dateMatches.filter((match) => match.leagueId === league.id).length,
      })),
  ]

  const totalGoals = filtered
    .filter((match) => match.status !== 'scheduled')
    .reduce((total, match) => total + match.homeScore + match.awayScore, 0)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t('matches.kicker')}
        title={t('matches.title')}
        description={t('matches.description')}
        actions={
          <>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-300">
              <MapPin className="h-3.5 w-3.5 text-muted" />
              {t('matches.demoTz')}
            </span>
            <Link
              to="/favorites"
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber/20 bg-amber/[0.06] px-3 py-2 text-[11px] font-semibold text-amber transition hover:bg-amber/10"
            >
              <Star className="h-3.5 w-3.5" />
              {t('matches.following')}
            </Link>
          </>
        }
      />

      <FadeIn>
        <div className="card p-2">
          <div className="no-scrollbar flex items-stretch gap-1.5 overflow-x-auto">
            {dates.map((label) => {
              const dayMatches = matches.filter((match) => match.dateLabel === label)
              const liveCount = dayMatches.filter(
                (match) => match.status === 'live' || match.status === 'halftime',
              ).length
              const active = date === label
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setDate(label)}
                  className={cn(
                    'group relative min-w-[120px] flex-1 rounded-xl border px-3.5 py-3 text-left transition',
                    active
                      ? 'border-accent/25 bg-accent/[0.08]'
                      : 'border-transparent hover:border-white/[0.06] hover:bg-white/[0.03]',
                  )}
                >
                  <span
                    className={cn(
                      'flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[0.16em]',
                      active ? 'text-accent' : 'text-muted',
                    )}
                  >
                    <CalendarDays className="h-3 w-3" />
                    {formatMatchDateLabel(label)}
                  </span>
                  <span className="mt-1.5 flex items-baseline justify-between gap-2">
                    <span
                      className={cn(
                        'text-[13px] font-bold',
                        active ? 'text-white' : 'text-slate-300 group-hover:text-white',
                      )}
                    >
                      {t('matches.fixtures', { count: dayMatches.length })}
                    </span>
                    {liveCount > 0 && (
                      <span className="flex items-center gap-1 text-[9px] font-bold text-accent">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
                        {liveCount}
                      </span>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </FadeIn>

      <FadeIn delay={0.05}>
        <div className="flex flex-col gap-4 border-b border-white/[0.05] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
              <Filter className="h-3.5 w-3.5" />
              {t('common.filter')}
            </div>
              <FilterChips options={statusOptions.map((option) => ({ value: option.value, label: t(option.key) }))} value={status} onChange={setStatus} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <FilterChips options={leagueOptions.map((option) => ({ ...option, label: option.value === 'all' ? t('common.allLeagues') : option.label }))} value={leagueId} onChange={setLeagueId} />
            <span className="hidden h-5 w-px bg-white/[0.07] xl:block" />
            <span className="hidden items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted xl:flex">
              <Clock3 className="h-3 w-3" />
              {t('matches.shown', { count: filtered.length, goals: totalGoals })}
            </span>
          </div>
        </div>
      </FadeIn>

      {filtered.length === 0 ? (
        <FadeIn delay={0.08}>
          <EmptyState
            icon={CalendarDays}
            title={t('matches.empty')}
            description={t('matches.emptyText')}
          >
            <button
              type="button"
              onClick={() => {
                setStatus('all')
                setLeagueId('all')
              }}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-accent/30 hover:text-accent"
            >
              {t('common.reset')}
            </button>
          </EmptyState>
        </FadeIn>
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          {grouped.map(([groupLeagueId, groupMatches], index) => {
            const league = getLeague(groupLeagueId)
            const goals = groupMatches
              .filter((match) => match.status !== 'scheduled')
              .reduce((total, match) => total + match.homeScore + match.awayScore, 0)
            return (
              <FadeIn key={groupLeagueId} delay={0.06 + index * 0.03}>
                <div className="card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span
                        className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 font-display text-[10px] font-extrabold text-white"
                        style={{ background: `linear-gradient(145deg, ${league.color}, ${league.secondary})` }}
                      >
                        {league.code}
                      </span>
                      <div>
                        <Link
                          to={`/leagues/${league.id}`}
                          className="font-display text-[14px] font-bold text-white transition hover:text-accent"
                        >
                          {league.name}
                        </Link>
                        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
                          {localizeCountry(league.countryCode, league.country)} · {league.season}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[9px] font-semibold uppercase tracking-[0.12em] text-muted">
                        {t('matches.goals', { count: goals })}
                      </span>
                      <Link
                        to={`/leagues/${league.id}`}
                        className="grid h-7 w-7 place-items-center rounded-lg text-muted transition hover:bg-white/5 hover:text-accent"
                        aria-label={t('common.openLeague') + ' ' + league.name}
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                  <div className="space-y-0.5 px-2 py-2">
                    {groupMatches.map((match) => (
                      <MatchRow key={match.id} match={match} />
                    ))}
                  </div>
                </div>
              </FadeIn>
            )
          })}
        </div>
      )}

      <FadeIn delay={0.12}>
        <div className="card relative overflow-hidden p-5">
          <div className="relative flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                <Radio className="h-4 w-4" />
              </span>
              <div>
                <p className="font-display text-sm font-bold text-white">{t('matches.preferLive')}</p>
                <p className="mt-1 max-w-lg text-[11px] leading-relaxed text-muted">
                  {t('matches.preferLiveText')}
                </p>
              </div>
            </div>
            <Link
              to="/live"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-[11px] font-bold text-ink transition hover:bg-accentStrong"
            >
              {t('matches.openLiveCentre')}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </FadeIn>
    </div>
  )
}
