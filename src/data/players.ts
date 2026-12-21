import type { Player } from '../types'
import { premierLeaguePlayers } from './playerGroups/premier-league.ts'
import { laLigaPlayers } from './playerGroups/la-liga.ts'
import { serieAPlayers } from './playerGroups/serie-a.ts'
import { bundesligaPlayers } from './playerGroups/bundesliga.ts'
import { ligue1Players } from './playerGroups/ligue-1.ts'

// Aggregated verified 2026/27 player dataset. App code loads league groups
// lazily through src/data/playersLoader.ts; this aggregator is kept for tests
// and synchronous tooling.
export const players: Player[] = [
  ...premierLeaguePlayers,
  ...laLigaPlayers,
  ...serieAPlayers,
  ...bundesligaPlayers,
  ...ligue1Players,
]
