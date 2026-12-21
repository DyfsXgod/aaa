import type { Match, Player } from '../types'

export type TeamMatchFilter = 'upcoming' | 'finished'
export type TeamMatchView = 'list' | 'calendar'

export interface CalendarDay {
  dateKey: string
  day: number
  inMonth: boolean
}

function pad2(value: number) {
  return String(value).padStart(2, '0')
}

function parsedTime(match: Match): number | null {
  const value = Date.parse(match.kickoff)
  return Number.isFinite(value) ? value : null
}

/**
 * Sorts matches chronologically by kickoff. Matches with an invalid kickoff
 * are kept but pushed to the end so they never claim a fake calendar date.
 */
export function sortTeamMatches(matches: Match[], direction: 'asc' | 'desc' = 'asc'): Match[] {
  return [...matches].sort((a, b) => {
    const timeA = parsedTime(a)
    const timeB = parsedTime(b)
    if (timeA !== null && timeB !== null) {
      if (timeA !== timeB) return direction === 'asc' ? timeA - timeB : timeB - timeA
    } else if (timeA !== null) {
      return -1
    } else if (timeB !== null) {
      return 1
    }
    return a.id.localeCompare(b.id)
  })
}

/**
 * Upcoming = everything that is not finished (scheduled, live, half-time),
 * sorted soonest first. Finished matches are sorted most recent first.
 */
export function filterTeamMatches(
  matches: Match[],
  filter: TeamMatchFilter,
  leagueId: string | null = null,
): Match[] {
  const scoped = matches.filter((match) => {
    if (leagueId && match.leagueId !== leagueId) return false
    return filter === 'finished' ? match.status === 'finished' : match.status !== 'finished'
  })
  return sortTeamMatches(scoped, filter === 'finished' ? 'desc' : 'asc')
}

export function matchDateKey(kickoff: string): string | null {
  const timestamp = Date.parse(kickoff)
  if (!Number.isFinite(timestamp)) return null
  const date = new Date(timestamp)
  return dateKeyFromParts(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

export function dateKeyFromParts(year: number, monthIndex: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(monthIndex + 1)}-${pad2(day)}`
}

/** UTC calendar date key, matching the UTC kick-off timezone used by match data. */
export function utcDateKey(date: Date = new Date()): string {
  return dateKeyFromParts(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

export function parseDateKey(key: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  if (month < 0 || month > 11 || day < 1 || day > 31) return null
  const probe = new Date(Date.UTC(year, month, day))
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month ||
    probe.getUTCDate() !== day
  ) {
    return null
  }
  return { year, month, day }
}

export function groupMatchesByDate(matches: Match[]): Map<string, Match[]> {
  const groups = new Map<string, Match[]>()
  for (const match of matches) {
    const key = matchDateKey(match.kickoff)
    if (!key) continue
    const existing = groups.get(key)
    if (existing) existing.push(match)
    else groups.set(key, [match])
  }
  return groups
}

/**
 * firstDay follows Intl weekInfo: 1 = Monday … 7 = Sunday.
 * Falls back to Monday for locales without weekInfo support.
 */
export function getFirstDayOfWeek(language: string): number {
  try {
    const locale = new Intl.Locale(language) as Intl.Locale & {
      weekInfo?: { firstDay?: number }
    }
    const firstDay = locale.weekInfo?.firstDay
    if (typeof firstDay === 'number' && firstDay >= 1 && firstDay <= 7) return firstDay
  } catch {
    // Ignore unsupported locale tags and use the ISO fallback.
  }
  return 1
}

/** Returns JavaScript weekday indices (0 = Sunday … 6 = Saturday) in display order. */
export function weekdayIndices(firstDay: number): number[] {
  const start = ((firstDay % 7) + 7) % 7
  return Array.from({ length: 7 }, (_, index) => (start + index) % 7)
}

/**
 * Builds a stable 6-week (42 cell) month grid using UTC dates so the
 * weekday alignment does not drift with the viewer's timezone.
 */
export function buildMonthGrid(year: number, monthIndex: number, firstDay = 1): CalendarDay[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1))
  const startIndex = ((firstDay % 7) + 7) % 7
  const offset = (firstOfMonth.getUTCDay() - startIndex + 7) % 7
  const gridStart = Date.UTC(year, monthIndex, 1 - offset)
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart + index * 86_400_000)
    const cellYear = date.getUTCFullYear()
    const cellMonth = date.getUTCMonth()
    const day = date.getUTCDate()
    return {
      dateKey: dateKeyFromParts(cellYear, cellMonth, day),
      day,
      inMonth: cellYear === year && cellMonth === monthIndex,
    }
  })
}

export function availableYears(matches: Match[]): number[] {
  const years = new Set<number>()
  for (const match of matches) {
    const timestamp = Date.parse(match.kickoff)
    if (!Number.isFinite(timestamp)) continue
    years.add(new Date(timestamp).getUTCFullYear())
  }
  return [...years].sort((a, b) => a - b)
}

/** Earliest live/upcoming match date, otherwise the latest finished match date. */
export function pickDefaultMatchDate(matches: Match[]): string | null {
  const upcoming = sortTeamMatches(
    matches.filter((match) => match.status !== 'finished'),
    'asc',
  )
  for (const match of upcoming) {
    const key = matchDateKey(match.kickoff)
    if (key) return key
  }
  const finished = sortTeamMatches(
    matches.filter((match) => match.status === 'finished'),
    'desc',
  )
  for (const match of finished) {
    const key = matchDateKey(match.kickoff)
    if (key) return key
  }
  return null
}

export function pickFirstMatchDate(matches: Match[]): string | null {
  for (const match of matches) {
    const key = matchDateKey(match.kickoff)
    if (key) return key
  }
  return null
}

export function calculateAverageSquadAge(players: Player[]): number | null {
  const ages = players
    .map((player) => player.age)
    .filter((age) => Number.isFinite(age) && age > 0)
  if (ages.length === 0) return null
  return ages.reduce((sum, age) => sum + age, 0) / ages.length
}
