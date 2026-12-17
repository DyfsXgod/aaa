import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { getLeagues, getMatches, getStandings, getTeams } from '../api/football'
import { separateMatchesByProvider } from '../lib/matchSource'
import i18n from '../i18n'
import {
  leagues as demoLeagues,
  matches as demoMatches,
  standings as demoStandings,
  teams as demoTeams,
  players as demoPlayers,
  topScorers as demoTopScorers,
  getLeague as getDemoLeague,
  getTeam as getDemoTeam,
} from '../data'
import type { League, Match, Player, StandingRow, Team } from '../types'

export type FootballDataSource = 'demo' | 'api' | 'mixed'

export interface FootballDataContextValue {
  leagues: League[]
  teams: Team[]
  matches: Match[]
  demoMatches: Match[]
  standings: Record<string, StandingRow[]>
  players: Player[]
  loading: boolean
  error: string | null
  source: FootballDataSource
  errors: {
    leagues?: string
    teams?: string
    matches?: string
    standings?: string
  }
  getTeam: (id: string) => Team
  getLeague: (id: string) => League
  totalGoals: () => number
  topScorers: Player[]
  liveMatches: Match[]
  todayMatches: Match[]
  upcomingMatches: Match[]
  finishedMatches: Match[]
}

const FootballDataContext = createContext<FootballDataContextValue | null>(null)

function messageFromError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return i18n.t('errors.loadFailed')
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

function asRecord<T extends { id: string }>(items: T[]): Map<string, T> {
  return new Map(items.map((item) => [item.id, item]))
}

export function FootballDataProvider({ children }: { children: ReactNode }) {
  const [leagues, setLeagues] = useState<League[]>(demoLeagues)
  const [teams, setTeams] = useState<Team[]>(demoTeams)
  const [matches, setMatches] = useState<Match[]>(demoMatches)
  const [standings, setStandings] = useState<Record<string, StandingRow[]>>(demoStandings)
  const [players] = useState<Player[]>(demoPlayers)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [source, setSource] = useState<FootballDataSource>('demo')
  const [errors, setErrors] = useState<FootballDataContextValue['errors']>({})
  const requestIdRef = useRef(0)

  useEffect(() => {
    const controller = new AbortController()
    const requestId = ++requestIdRef.current

    async function load() {
      setLoading(true)
      setError(null)

      const nextErrors: FootballDataContextValue['errors'] = {}
      let leaguesData: League[] | null = null
      let teamsData: Team[] | null = null
      let matchesData: Match[] | null = null
      let standingsData: Record<string, StandingRow[]> | null = null
      let anySuccess = false
      let anyFailure = false

      const [leaguesResult, teamsResult, matchesResult] = await Promise.allSettled([
        getLeagues({ signal: controller.signal }),
        getTeams(undefined, { signal: controller.signal }),
        getMatches(undefined, { signal: controller.signal }),
      ])

      if (controller.signal.aborted || requestId !== requestIdRef.current) return

      if (leaguesResult.status === 'fulfilled') {
        leaguesData = leaguesResult.value
        anySuccess = true
      } else if (!isAbortError(leaguesResult.reason)) {
        nextErrors.leagues = messageFromError(leaguesResult.reason)
        anyFailure = true
      }

      if (teamsResult.status === 'fulfilled') {
        teamsData = teamsResult.value
        anySuccess = true
      } else if (!isAbortError(teamsResult.reason)) {
        nextErrors.teams = messageFromError(teamsResult.reason)
        anyFailure = true
      }

      if (matchesResult.status === 'fulfilled') {
        matchesData = matchesResult.value
        anySuccess = true
      } else if (!isAbortError(matchesResult.reason)) {
        nextErrors.matches = messageFromError(matchesResult.reason)
        anyFailure = true
      }

      const leagueIds = (leaguesData ?? demoLeagues).map((league) => league.id)
      const standingsResults = await Promise.allSettled(
        leagueIds.map(async (leagueId) => {
          const rows = await getStandings(
            { leagueId, season: '2026/27' },
            { signal: controller.signal },
          )
          return [leagueId, rows] as const
        }),
      )

      if (controller.signal.aborted || requestId !== requestIdRef.current) return

      const loadedStandings: Record<string, StandingRow[]> = {}
      let standingsSuccessCount = 0
      let standingsFailureCount = 0
      for (const result of standingsResults) {
        if (result.status === 'fulfilled') {
          const [leagueId, rows] = result.value
          loadedStandings[leagueId] = rows
          standingsSuccessCount += 1
        } else if (!isAbortError(result.reason)) {
          standingsFailureCount += 1
        }
      }

      if (standingsSuccessCount > 0) {
        standingsData = loadedStandings
        anySuccess = true
      }
      if (standingsFailureCount > 0) {
        nextErrors.standings =
          standingsSuccessCount > 0
            ? i18n.t('errors.standingsFailed')
            : messageFromError(
                (standingsResults.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined)?.reason,
              )
        anyFailure = true
      }

      if (controller.signal.aborted || requestId !== requestIdRef.current) return

      if (leaguesData) setLeagues(leaguesData)
      if (teamsData) setTeams(teamsData)
      if (matchesData) setMatches(matchesData)
      if (standingsData) {
        setStandings((prev) => ({
          ...(anyFailure ? prev : {}),
          ...(leaguesData ? {} : {}),
          ...standingsData,
        }))
      }

      const usedDemoFallback = !leaguesData || !teamsData || !matchesData || !standingsData
      if (!anySuccess) {
        setError(i18n.t('errors.liveUnavailable'))
        setSource('demo')
        // keep demo defaults already in state
        setLeagues(demoLeagues)
        setTeams(demoTeams)
        setMatches(demoMatches)
        setStandings(demoStandings)
      } else {
        setSource(usedDemoFallback ? 'mixed' : 'api')
        setError(anyFailure ? i18n.t('errors.livePartial') : null)
        if (!leaguesData) setLeagues(demoLeagues)
        if (!teamsData) setTeams(demoTeams)
        if (!matchesData) setMatches(demoMatches)
        if (!standingsData) setStandings(demoStandings)
      }

      setErrors(nextErrors)
      setLoading(false)
    }

    void load()

    return () => {
      controller.abort()
    }
  }, [])

  const value = useMemo<FootballDataContextValue>(() => {
    const teamById = asRecord(teams)
    const leagueById = asRecord(leagues)

    const getTeam = (id: string): Team => teamById.get(id) ?? teams[0] ?? getDemoTeam(id)
    const getLeague = (id: string): League => leagueById.get(id) ?? leagues[0] ?? getDemoLeague(id)
    // Demo fixtures (provider null) stay in the DB for lookup, but once real
    // provider matches exist they must not mix into lists or statistics.
    const { visible: visibleMatches, demo: demoOnlyMatches } = separateMatchesByProvider(matches)
    const liveMatches = visibleMatches.filter((match) => match.status === 'live' || match.status === 'halftime')
    const todayMatches = visibleMatches.filter((match) => match.dateLabel === 'Today')
    const upcomingMatches = visibleMatches.filter((match) => match.status === 'scheduled' && match.dateLabel !== 'Today')
    const finishedMatches = visibleMatches.filter((match) => match.status === 'finished')
    const totalGoals = () =>
      visibleMatches
        .filter((match) => match.status === 'finished' || match.status === 'live' || match.status === 'halftime')
        .reduce((total, match) => total + match.homeScore + match.awayScore, 0)

    const topScorers = [...players].sort((a, b) => b.stats.goals - a.stats.goals || b.stats.assists - a.stats.assists)

    return {
      leagues,
      teams,
      matches: visibleMatches,
      demoMatches: demoOnlyMatches,
      standings,
      players,
      loading,
      error,
      source,
      errors,
      getTeam,
      getLeague,
      totalGoals,
      topScorers: topScorers.length > 0 ? topScorers : demoTopScorers,
      liveMatches,
      todayMatches,
      upcomingMatches,
      finishedMatches,
    }
  }, [errors, error, leagues, loading, matches, players, source, standings, teams])

  return <FootballDataContext.Provider value={value}>{children}</FootballDataContext.Provider>
}

export function useFootballData() {
  const context = useContext(FootballDataContext)
  if (!context) throw new Error('useFootballData must be used inside FootballDataProvider')
  return context
}
