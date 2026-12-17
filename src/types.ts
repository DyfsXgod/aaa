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
}

export interface Team {
  id: string
  name: string
  shortName: string
  code: string
  leagueId: string
  city: string
  stadium: string
  founded: number
  coach: string
  colors: {
    primary: string
    secondary: string
    accent: string
  }
  form: FormResult[]
  logoUrl?: string | null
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
  foot: 'Left' | 'Right'
  number: number
  stats: PlayerStats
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
  homeScore: number
  awayScore: number
  halftime?: [number, number]
  events: MatchEvent[]
  stats: MatchStats
  featured?: boolean
  provider?: string | null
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
}

export interface PlayerAttributes {
  pace: number
  shooting: number
  passing: number
  dribbling: number
  defending: number
  physical: number
}
