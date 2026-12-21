import type { ProvenancedMetric } from './lib/provenance'

export type FormResult = 'W' | 'D' | 'L'
export type Position = 'GK' | 'DF' | 'MF' | 'FW'
export type MatchStatus = 'live' | 'halftime' | 'scheduled' | 'finished'
export type MatchEventType = 'goal' | 'yellow' | 'red' | 'sub' | 'chance' | 'var' | 'whistle'

export interface League {
  id: string
  name: string
  shortName: string
  code: string
  country: string
  countryCode: string
  season: string
  color: string
  secondary: string
  accent: string
  description: string
  verifiedAt?: string
  sourceUrl?: string
}

export type DataSourceKind = 'VERIFIED' | 'DEMO'

export interface Team {
  id: string
  name: string
  shortName: string
  code: string
  leagueId: string
  country?: string
  countryCode?: string
  city: string
  stadium: string
  founded: number
  capacity?: number | null
  coach: string
  colors: {
    primary: string
    secondary: string
    accent: string
  }
  form: FormResult[]
  logoUrl?: string | null
  description?: string | null
  /** Optional future fields; absent in the current demo dataset. */
  coachId?: string | null
  coachPhotoUrl?: string | null
  coachNationality?: string | null
  coachCountryCode?: string | null
  dataSource?: DataSourceKind
  formSource?: DataSourceKind
  verifiedAt?: string
  sourceUrls?: string[]
}

export interface Coach {
  id: string
  name: string
  teamId: string
  nationality: string | null
  countryCode: string | null
  photoUrl: string | null
  verifiedAt: string
  sourceUrls: string[]
}

export interface PlayerStats {
  apps: number
  goals: number
  assists: number
  rating: number
  minutes: number
  yellowCards: number
  redCards: number
  xG: number
}

export interface Player {
  id: string
  name: string
  shortName: string
  teamId: string
  position: Position
  nationality: string
  countryCode: string
  age: number
  height: number
  foot?: 'Left' | 'Right'
  number: number
  stats: PlayerStats
  /** Per-field confirmation flags; missing fields are shown as unavailable instead of zero. */
  statCoverage?: Partial<Record<keyof PlayerStats, boolean>>
  dataSource?: DataSourceKind
  verifiedAt?: string
  photoUrl?: string | null
}

export interface MatchEvent {
  id: string
  minute: number
  type: MatchEventType
  teamId: string
  player: string
  detail?: string
}

export interface MatchStats {
  possession: [number, number]
  shots: [number, number]
  shotsOnTarget: [number, number]
  corners: [number, number]
  fouls: [number, number]
  offsides: [number, number]
  yellowCards: [number, number]
  redCards: [number, number]
  xG: [number, number]
}

export interface Match {
  id: string
  leagueId: string
  homeTeamId: string
  awayTeamId: string
  status: MatchStatus
  minute?: number
  dateLabel: string
  time: string
  kickoff: string
  venue: string
  homeScore: number | null
  awayScore: number | null
  halftime?: [number, number]
  events: MatchEvent[]
  stats: MatchStats | null
  featured?: boolean
  provider?: string | null
  season?: string
  round?: number | null
  /** IANA timezone for `time`/`kickoff`; verified match rows use UTC. */
  timezone?: string
  verifiedAt?: string
  sourceUrls?: string[]
}

export interface StandingRow {
  teamId: string
  position: number
  played: number
  won: number
  drawn: number
  lost: number
  goalsFor: number
  goalsAgainst: number
  points: number
  form: FormResult[]
  source?: DataSourceKind
  verifiedAt?: string
  sourceUrl?: string
}

export interface PlayerAttributes {
  pace: number
  shooting: number
  passing: number
  dribbling: number
  defending: number
  physical: number
}

/** Player detail returned by GET /api/players/:id. */
export interface PlayerTeamInfo {
  id: string
  name: string
  shortName: string
  code: string
  leagueId: string
  logoUrl: string | null
}

export interface PlayerDetailDto {
  id: string
  name: string
  shortName: string
  teamId: string
  team: PlayerTeamInfo
  position: Position
  nationality: string | null
  countryCode: string | null
  age: number | null
  heightCm: number | null
  foot: string | null
  number: number | null
  photoUrl: string | null
  provider: string | null
  externalId: string | null
}

export interface PlayerSeasonStatMetrics {
  appearances: ProvenancedMetric
  minutes: ProvenancedMetric
  goals: ProvenancedMetric
  assists: ProvenancedMetric
  yellowCards: ProvenancedMetric
  redCards: ProvenancedMetric
  rating: ProvenancedMetric
  xG: ProvenancedMetric
  xA: ProvenancedMetric
  shots: ProvenancedMetric
  shotsOnTarget: ProvenancedMetric
  keyPasses: ProvenancedMetric
  successfulDribbles: ProvenancedMetric
  passesTotal: ProvenancedMetric
  passesAccurate: ProvenancedMetric
  passAccuracy: ProvenancedMetric
  tackles: ProvenancedMetric
  interceptions: ProvenancedMetric
  blocks: ProvenancedMetric
  duelsWon: ProvenancedMetric
  foulsCommitted: ProvenancedMetric
  foulsDrawn: ProvenancedMetric
  offsides: ProvenancedMetric
  penaltiesWon: ProvenancedMetric
  penaltiesScored: ProvenancedMetric
  penaltiesMissed: ProvenancedMetric
}

export type PlayerStatMetricKey = keyof PlayerSeasonStatMetrics

/** Season statistics returned by GET /api/players/:id/stats?season=... */
export interface PlayerSeasonStatsDto {
  playerId: string
  season: string
  hasStats: boolean
  status: 'VERIFIED' | 'REAL' | 'DERIVED' | 'DEMO' | 'UNAVAILABLE'
  source: string | null
  provider: string | null
  verifiedAt: string | null
  updatedAt: string | null
  metrics: PlayerSeasonStatMetrics
}
