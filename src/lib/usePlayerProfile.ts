import { useCallback, useEffect, useState } from 'react'
import { getPlayer, getPlayerStats } from '../api/players'
import { hasPlayerGroup, loadLeaguePlayers, loadLocalPlayerById } from '../data/playersLoader'
import type { Player, PlayerSeasonStatMetrics, PlayerSeasonStatsDto } from '../types'
import {
  emptyPlayerMetrics,
  mergePlayerMetrics,
  metricsFromVerifiedPlayer,
  playerFromApi,
} from './playerStats'

export interface PlayerProfileState {
  player: Player | null
  leaguePlayers: Player[]
  metrics: PlayerSeasonStatMetrics
  stats: PlayerSeasonStatsDto | null
  loading: boolean
  error: boolean
  backendAvailable: boolean
  retry: () => void
}

interface InternalPlayerProfileState extends Omit<PlayerProfileState, 'retry'> {
  requestedPlayerId: string
}

function initialState(playerId: string): InternalPlayerProfileState {
  return {
    requestedPlayerId: playerId,
    player: null,
    leaguePlayers: [],
    metrics: emptyPlayerMetrics('not_provided'),
    stats: null,
    loading: true,
    error: false,
    backendAvailable: false,
  }
}

export function usePlayerProfile(
  playerId: string,
  season = '2026/27',
): PlayerProfileState {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState(() => initialState(playerId))

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 6000)

    setState((current) => ({
      ...current,
      requestedPlayerId: playerId,
      loading: true,
      error: false,
    }))

    async function load() {
      const [backendResult, localResult] = await Promise.all([
        Promise.allSettled([
          getPlayer(playerId, { signal: controller.signal }),
          getPlayerStats(playerId, season, { signal: controller.signal }),
        ]),
        loadLocalPlayerById(playerId).catch(() => null),
      ])
      window.clearTimeout(timeout)
      if (cancelled) return

      const backendPlayer =
        backendResult[0].status === 'fulfilled' ? backendResult[0].value : null
      const backendStats =
        backendResult[1].status === 'fulfilled' ? backendResult[1].value : null
      const local = localResult
      const backendAvailable = Boolean(backendPlayer || backendStats)

      let player: Player | null = null
      if (backendPlayer) {
        player = playerFromApi(backendPlayer, local?.player)
      } else if (local) {
        player = local.player
      }

      if (!player) {
        setState({
          requestedPlayerId: playerId,
          player: null,
          leaguePlayers: [],
          metrics: emptyPlayerMetrics('no_season_stats'),
          stats: backendStats,
          loading: false,
          error: true,
          backendAvailable,
        })
        return
      }

      let leaguePlayers = local?.leaguePlayers ?? []
      if (leaguePlayers.length === 0 && backendPlayer && hasPlayerGroup(backendPlayer.team.leagueId)) {
        leaguePlayers = await loadLeaguePlayers(backendPlayer.team.leagueId).catch(() => [])
        if (cancelled) return
      }

      const localMetrics = local ? metricsFromVerifiedPlayer(local.player) : null
      let metrics = mergePlayerMetrics(backendStats?.metrics, localMetrics)
      if (!backendStats && !localMetrics) {
        metrics = emptyPlayerMetrics('no_season_stats')
      }

      setState({
        requestedPlayerId: playerId,
        player,
        leaguePlayers,
        metrics,
        stats: backendStats,
        loading: false,
        error: false,
        backendAvailable,
      })
    }

    void load().catch(() => {
      window.clearTimeout(timeout)
      if (!cancelled) {
        setState((current) => ({
          ...current,
          requestedPlayerId: playerId,
          loading: false,
          error: current.player === null,
        }))
      }
    })

    return () => {
      cancelled = true
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [attempt, playerId, season])

  const retry = useCallback(() => setAttempt((value) => value + 1), [])
  const { requestedPlayerId, ...publicState } = state
  return {
    ...publicState,
    loading: requestedPlayerId !== playerId || state.loading,
    retry,
  }
}
