import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CalendarDays, ChevronLeft, ChevronRight, List } from 'lucide-react'
import type { Match, Team } from '../../types'
import { easeOut, motionSpring } from '../../lib/motion'
import { useFootballData } from '../../context/FootballDataContext'
import {
  availableYears,
  buildMonthGrid,
  filterTeamMatches,
  getFirstDayOfWeek,
  groupMatchesByDate,
  matchDateKey,
  parseDateKey,
  pickDefaultMatchDate,
  pickFirstMatchDate,
  weekdayIndices,
  type CalendarDay,
  type TeamMatchFilter,
  type TeamMatchView,
} from '../../lib/teamMatches'
import { cn } from '../../lib/utils'
import { TeamMatchRow } from './TeamMatchRow'

function formatDateKey(
  dateKey: string,
  language: string,
  options: Intl.DateTimeFormatOptions,
): string {
  const parsed = parseDateKey(dateKey)
  if (!parsed) return dateKey
  return new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' }).format(
    new Date(Date.UTC(parsed.year, parsed.month, parsed.day)),
  )
}

function statusDotClass(status: Match['status']) {
  if (status === 'live' || status === 'halftime') return 'bg-accent'
  if (status === 'finished') return 'bg-slate-400'
  return 'bg-sky-400'
}

export function TeamMatchesPanel({ team, matches }: { team: Team; matches: Match[] }) {
  const { t, i18n } = useTranslation()
  const { getLeague } = useFootballData()
  const reduce = useReducedMotion()
  const language = i18n.language

  const competitions = useMemo(() => {
    const ids = [...new Set(matches.map((match) => match.leagueId))]
    return ids
      .map((id) => getLeague(id))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [getLeague, matches])

  const [initial] = useState(() => {
    const initialStatus: TeamMatchFilter = matches.some((match) => match.status !== 'finished')
      ? 'upcoming'
      : 'finished'
    const initialDate = pickDefaultMatchDate(matches)
    const parsed = initialDate ? parseDateKey(initialDate) : null
    const now = new Date()
    return {
      initialStatus,
      initialDate,
      year: parsed?.year ?? now.getFullYear(),
      month: parsed?.month ?? now.getMonth(),
    }
  })

  const [statusFilter, setStatusFilter] = useState<TeamMatchFilter>(initial.initialStatus)
  const [view, setView] = useState<TeamMatchView>('list')
  const [competition, setCompetition] = useState<string>('all')
  const [selectedDate, setSelectedDate] = useState<string | null>(initial.initialDate)
  const [viewYear, setViewYear] = useState(initial.year)
  const [viewMonth, setViewMonth] = useState(initial.month)

  const upcomingCount = useMemo(
    () => matches.filter((match) => match.status !== 'finished').length,
    [matches],
  )
  const finishedCount = useMemo(
    () => matches.filter((match) => match.status === 'finished').length,
    [matches],
  )

  const filtered = useMemo(
    () => filterTeamMatches(matches, statusFilter, competition === 'all' ? null : competition),
    [competition, matches, statusFilter],
  )
  const statusScoped = useMemo(
    () => filterTeamMatches(matches, statusFilter, null),
    [matches, statusFilter],
  )
  const byDate = useMemo(() => groupMatchesByDate(filtered), [filtered])

  const firstDay = useMemo(() => getFirstDayOfWeek(language), [language])
  const dayIndices = useMemo(() => weekdayIndices(firstDay), [firstDay])
  const monthGrid = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, firstDay),
    [firstDay, viewMonth, viewYear],
  )
  const weekdayLabels = useMemo(
    () =>
      dayIndices.map((jsDay) =>
        new Intl.DateTimeFormat(language, { weekday: 'short', timeZone: 'UTC' }).format(
          new Date(Date.UTC(2024, 0, 7 + jsDay)),
        ),
      ),
    [dayIndices, language],
  )
  const monthOptions = useMemo(
    () =>
      Array.from({ length: 12 }, (_, monthIndex) => ({
        value: monthIndex,
        label: new Intl.DateTimeFormat(language, { month: 'long', timeZone: 'UTC' }).format(
          new Date(Date.UTC(2024, monthIndex, 1)),
        ),
      })),
    [language],
  )
  const yearOptions = useMemo(() => {
    const years = new Set(availableYears(matches))
    years.add(viewYear)
    if (selectedDate) {
      const parsed = parseDateKey(selectedDate)
      if (parsed) years.add(parsed.year)
    }
    return [...years].sort((a, b) => a - b)
  }, [matches, selectedDate, viewYear])

  const emptyMessage =
    statusScoped.length === 0
      ? statusFilter === 'finished'
        ? t('teamDetail.matchesPanel.noFinished')
        : t('teamDetail.matchesPanel.noUpcoming')
      : t('teamDetail.matchesPanel.noMatches')

  const selectedMatches = selectedDate ? (byDate.get(selectedDate) ?? []) : []

  function applyScope(nextStatus: TeamMatchFilter, nextCompetition: string) {
    const nextFiltered = filterTeamMatches(
      matches,
      nextStatus,
      nextCompetition === 'all' ? null : nextCompetition,
    )
    setStatusFilter(nextStatus)
    setCompetition(nextCompetition)
    const selectedStillVisible = selectedDate
      ? nextFiltered.some((match) => matchDateKey(match.kickoff) === selectedDate)
      : false
    if (!selectedStillVisible) {
      const nextDate = pickFirstMatchDate(nextFiltered)
      if (nextDate) {
        setSelectedDate(nextDate)
        const parsed = parseDateKey(nextDate)
        if (parsed) {
          setViewYear(parsed.year)
          setViewMonth(parsed.month)
        }
      }
    }
  }

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(viewYear, viewMonth + delta, 1))
    setViewYear(next.getUTCFullYear())
    setViewMonth(next.getUTCMonth())
  }

  function selectDate(cell: CalendarDay) {
    setSelectedDate(cell.dateKey)
    if (!cell.inMonth) {
      const parsed = parseDateKey(cell.dateKey)
      if (parsed) {
        setViewYear(parsed.year)
        setViewMonth(parsed.month)
      }
    }
  }

  return (
    <aside className="min-w-0" aria-labelledby="team-matches-heading">
      <div className="card min-w-0 overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.05] px-4 py-3.5">
          <h2
            id="team-matches-heading"
            className="flex items-center gap-2 font-display text-sm font-bold text-white"
          >
            <CalendarDays className="h-4 w-4 text-accent" />
            {t('teamDetail.matchesPanel.title')}
          </h2>
          <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted">
            {team.code}
          </span>
        </div>

        <div className="space-y-2 border-b border-white/[0.05] px-3 py-3">
          <div
            role="group"
            aria-label={t('teamDetail.matchesPanel.statusAria')}
            className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.05] bg-white/[0.02] p-1"
          >
            <button
              type="button"
              aria-pressed={statusFilter === 'upcoming'}
              onClick={() => applyScope('upcoming', competition)}
              className={cn(
                'relative inline-flex min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-lg px-2 py-1.5 text-[10px] font-semibold transition-colors duration-200 active:scale-[0.98]',
                statusFilter === 'upcoming'
                  ? 'text-accent'
                  : 'text-muted hover:bg-white/[0.03] hover:text-slate-200',
              )}
            >
              {statusFilter === 'upcoming' && (
                <motion.span
                  layoutId="team-matches-status-pill"
                  aria-hidden="true"
                  className="border-orbit absolute inset-0 rounded-lg bg-accent/10 ring-1 ring-inset ring-accent/20"
                  transition={reduce ? { duration: 0 } : motionSpring.indicator}
                />
              )}
              <span className="relative truncate">{t('teamDetail.matchesPanel.upcoming')}</span>
              <span className="tabular relative rounded bg-white/[0.06] px-1 text-[9px]">{upcomingCount}</span>
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === 'finished'}
              onClick={() => applyScope('finished', competition)}
              className={cn(
                'relative inline-flex min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-lg px-2 py-1.5 text-[10px] font-semibold transition-colors duration-200 active:scale-[0.98]',
                statusFilter === 'finished'
                  ? 'text-accent'
                  : 'text-muted hover:bg-white/[0.03] hover:text-slate-200',
              )}
            >
              {statusFilter === 'finished' && (
                <motion.span
                  layoutId="team-matches-status-pill"
                  aria-hidden="true"
                  className="border-orbit absolute inset-0 rounded-lg bg-accent/10 ring-1 ring-inset ring-accent/20"
                  transition={reduce ? { duration: 0 } : motionSpring.indicator}
                />
              )}
              <span className="relative truncate">{t('teamDetail.matchesPanel.finished')}</span>
              <span className="tabular relative rounded bg-white/[0.06] px-1 text-[9px]">{finishedCount}</span>
            </button>
          </div>

          <div
            role="group"
            aria-label={t('teamDetail.matchesPanel.viewAria')}
            className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.05] bg-white/[0.02] p-1"
          >
            <button
              type="button"
              aria-pressed={view === 'list'}
              onClick={() => setView('list')}
              className={cn(
                'relative inline-flex min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-lg px-2 py-1.5 text-[10px] font-semibold transition-colors duration-200 active:scale-[0.98]',
                view === 'list'
                  ? 'text-accent'
                  : 'text-muted hover:bg-white/[0.03] hover:text-slate-200',
              )}
            >
              {view === 'list' && (
                <motion.span
                  layoutId="team-matches-view-pill"
                  aria-hidden="true"
                  className="border-orbit absolute inset-0 rounded-lg bg-accent/10 ring-1 ring-inset ring-accent/20"
                  transition={reduce ? { duration: 0 } : motionSpring.indicator}
                />
              )}
              <List className="relative h-3.5 w-3.5 shrink-0" />
              <span className="relative truncate">{t('teamDetail.matchesPanel.viewList')}</span>
            </button>
            <button
              type="button"
              aria-pressed={view === 'calendar'}
              onClick={() => setView('calendar')}
              className={cn(
                'relative inline-flex min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-lg px-2 py-1.5 text-[10px] font-semibold transition-colors duration-200 active:scale-[0.98]',
                view === 'calendar'
                  ? 'text-accent'
                  : 'text-muted hover:bg-white/[0.03] hover:text-slate-200',
              )}
            >
              {view === 'calendar' && (
                <motion.span
                  layoutId="team-matches-view-pill"
                  aria-hidden="true"
                  className="border-orbit absolute inset-0 rounded-lg bg-accent/10 ring-1 ring-inset ring-accent/20"
                  transition={reduce ? { duration: 0 } : motionSpring.indicator}
                />
              )}
              <CalendarDays className="relative h-3.5 w-3.5 shrink-0" />
              <span className="relative truncate">{t('teamDetail.matchesPanel.viewCalendar')}</span>
            </button>
          </div>

          {competitions.length > 1 && (
            <select
              value={competition}
              onChange={(event) => applyScope(statusFilter, event.target.value)}
              aria-label={t('teamDetail.matchesPanel.competitionFilter')}
              className="w-full rounded-xl border border-white/[0.06] bg-white/[0.03] px-2.5 py-2 text-[11px] font-semibold text-slate-200 outline-none transition focus:border-accent/40"
            >
              <option value="all" className="bg-panel text-slate-200">
                {t('teamDetail.matchesPanel.allCompetitions')}
              </option>
              {competitions.map((league) => (
                <option key={league.id} value={league.id} className="bg-panel text-slate-200">
                  {league.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={view}
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 1, transition: { duration: 0 } } : { opacity: 0, y: -4, transition: { duration: 0.12 } }}
            transition={{ duration: reduce ? 0 : 0.2, ease: easeOut }}
          >
        {view === 'list' ? (
          filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-[11px] text-muted">{emptyMessage}</p>
          ) : (
            <div className="space-y-3 p-2 sm:p-3">
              {[...byDate.entries()].map(([dateKey, dateMatches]) => (
                <div key={dateKey}>
                  <p className="px-1.5 pb-1 text-[9px] font-bold uppercase tracking-[0.14em] text-muted">
                    {formatDateKey(dateKey, language, {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                    })}
                  </p>
                  <div className="space-y-1">
                    {dateMatches.map((match) => (
                      <TeamMatchRow key={match.id} match={match} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="min-w-0 p-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label={t('teamDetail.matchesPanel.prevMonth')}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.06] bg-white/[0.03] text-slate-300 transition hover:border-accent/30 hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-1.5">
                <select
                  value={viewMonth}
                  onChange={(event) => setViewMonth(Number(event.target.value))}
                  aria-label={t('teamDetail.matchesPanel.month')}
                  className="min-w-0 max-w-full rounded-lg border border-white/[0.06] bg-white/[0.03] px-2 py-1.5 text-[11px] font-semibold capitalize text-slate-200 outline-none transition focus:border-accent/40"
                >
                  {monthOptions.map((option) => (
                    <option key={option.value} value={option.value} className="bg-panel text-slate-200">
                      {option.label}
                    </option>
                  ))}
                </select>
                <select
                  value={viewYear}
                  onChange={(event) => setViewYear(Number(event.target.value))}
                  aria-label={t('teamDetail.matchesPanel.year')}
                  className="rounded-lg border border-white/[0.06] bg-white/[0.03] px-2 py-1.5 text-[11px] font-semibold tabular text-slate-200 outline-none transition focus:border-accent/40"
                >
                  {yearOptions.map((year) => (
                    <option key={year} value={year} className="bg-panel text-slate-200">
                      {year}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label={t('teamDetail.matchesPanel.nextMonth')}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/[0.06] bg-white/[0.03] text-slate-300 transition hover:border-accent/30 hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div
              role="group"
              aria-label={t('teamDetail.matchesPanel.calendarAria')}
              className="mt-3 grid grid-cols-7 gap-1"
            >
              {weekdayLabels.map((label, index) => (
                <div
                  key={`${label}-${index}`}
                  className="py-1 text-center text-[8px] font-bold uppercase tracking-[0.08em] text-muted"
                >
                  {label}
                </div>
              ))}
              {monthGrid.map((cell) => {
                const cellMatches = byDate.get(cell.dateKey) ?? []
                const selected = selectedDate === cell.dateKey
                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => selectDate(cell)}
                    aria-pressed={selected}
                    aria-label={t('teamDetail.matchesPanel.selectDate', {
                      date: formatDateKey(cell.dateKey, language, {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      }),
                    })}
                    className={cn(
                      'relative flex h-9 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border text-[11px] font-semibold transition-colors',
                      selected
                        ? 'border-accent/40 bg-accent/10 text-white'
                        : cell.inMonth
                          ? 'border-transparent text-slate-300 hover:border-white/10 hover:bg-white/[0.04]'
                          : 'border-transparent text-muted/50 hover:bg-white/[0.02]',
                    )}
                  >
                    <span className="tabular leading-none">{cell.day}</span>
                    <span className="flex h-1.5 items-center justify-center gap-0.5">
                      {cellMatches.slice(0, 3).map((match) => (
                        <span
                          key={match.id}
                          className={cn('h-1 w-1 rounded-full', statusDotClass(match.status))}
                        />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9px] text-muted">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                {t('teamDetail.matchesPanel.legendLive')}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                {t('teamDetail.matchesPanel.legendScheduled')}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                {t('teamDetail.matchesPanel.legendFinished')}
              </span>
            </div>

            <div className="mt-3 border-t border-white/[0.05] pt-3">
              {selectedDate && (
                <p className="px-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                  {formatDateKey(selectedDate, language, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
              )}
              {selectedDate && selectedMatches.length > 0 ? (
                <div className="mt-2 space-y-1">
                  {selectedMatches.map((match) => (
                    <TeamMatchRow key={match.id} match={match} />
                  ))}
                </div>
              ) : (
                <p className="mt-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-3 py-3 text-[10px] text-muted">
                  {filtered.length === 0 ? emptyMessage : t('teamDetail.matchesPanel.noMatchesOnDate')}
                </p>
              )}
            </div>
          </div>
        )}
          </motion.div>
        </AnimatePresence>
      </div>
    </aside>
  )
}
