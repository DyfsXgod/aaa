import type { PlayerDetailDto, PlayerSeasonStatsDto } from '../types'
import { apiGet } from './client'

function buildQuery(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value)
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}

export function getPlayer(id: string, init?: RequestInit): Promise<PlayerDetailDto> {
  return apiGet<PlayerDetailDto>(`/api/players/${encodeURIComponent(id)}`, init)
}

export function getPlayerStats(
  id: string,
  season = '2026/27',
  init?: RequestInit,
): Promise<PlayerSeasonStatsDto> {
  return apiGet<PlayerSeasonStatsDto>(
    `/api/players/${encodeURIComponent(id)}/stats${buildQuery({ season })}`,
    init,
  )
}
