import { useCallback, useEffect, useState } from 'react'
import type { Player } from '../types'
import {
  getLoadedAllPlayers,
  getLoadedLeaguePlayers,
  hasPlayerGroup,
  loadAllPlayers,
  loadLeaguePlayers,
} from '../data/playersLoader'

export interface PlayerDataState {
  players: Player[]
  loading: boolean
  error: boolean
  retry: () => void
}

function initialAllPlayers(enabled: boolean): Omit<PlayerDataState, 'retry'> {
  if (!enabled) return { players: [], loading: false, error: false }
  const cached = getLoadedAllPlayers()
  if (cached) return { players: cached, loading: false, error: false }
  return { players: [], loading: true, error: false }
}

export function useAllPlayers(enabled = true): PlayerDataState {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState(() => initialAllPlayers(enabled))

  useEffect(() => {
    if (!enabled) {
      setState({ players: [], loading: false, error: false })
      return
    }
    const cached = getLoadedAllPlayers()
    if (cached) {
      setState({ players: cached, loading: false, error: false })
      return
    }
    let cancelled = false
    setState((current) => ({ players: current.players, loading: true, error: false }))
    loadAllPlayers()
      .then((players) => {
        if (!cancelled) setState({ players, loading: false, error: false })
      })
      .catch(() => {
        if (!cancelled) setState({ players: [], loading: false, error: true })
      })
    return () => {
      cancelled = true
    }
  }, [enabled, attempt])

  const retry = useCallback(() => setAttempt((value) => value + 1), [])
  return { ...state, retry }
}

function initialLeaguePlayers(
  leagueId: string | null | undefined,
  enabled: boolean,
): Omit<PlayerDataState, 'retry'> {
  if (!enabled) return { players: [], loading: false, error: false }
  const cached = getLoadedLeaguePlayers(leagueId)
  if (cached) return { players: cached, loading: false, error: false }
  if (!hasPlayerGroup(leagueId)) return { players: [], loading: false, error: false }
  return { players: [], loading: true, error: false }
}

export function useLeaguePlayers(
  leagueId: string | null | undefined,
  enabled = true,
): PlayerDataState {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState(() => initialLeaguePlayers(leagueId, enabled))

  useEffect(() => {
    if (!enabled) {
      setState({ players: [], loading: false, error: false })
      return
    }
    const cached = getLoadedLeaguePlayers(leagueId)
    if (cached) {
      setState({ players: cached, loading: false, error: false })
      return
    }
    if (!hasPlayerGroup(leagueId)) {
      setState({ players: [], loading: false, error: false })
      return
    }
    let cancelled = false
    setState((current) => ({ players: current.players, loading: true, error: false }))
    loadLeaguePlayers(leagueId)
      .then((players) => {
        if (!cancelled) setState({ players, loading: false, error: false })
      })
      .catch(() => {
        if (!cancelled) setState({ players: [], loading: false, error: true })
      })
    return () => {
      cancelled = true
    }
  }, [leagueId, enabled, attempt])

  const retry = useCallback(() => setAttempt((value) => value + 1), [])
  return { ...state, retry }
}
