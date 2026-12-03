export const goalsByMatchday = [
  { matchday: 'MD 1', goals: 24, xG: 22.4 },
  { matchday: 'MD 2', goals: 29, xG: 26.1 },
  { matchday: 'MD 3', goals: 21, xG: 23.8 },
  { matchday: 'MD 4', goals: 33, xG: 29.5 },
  { matchday: 'MD 5', goals: 27, xG: 25.2 },
  { matchday: 'MD 6', goals: 31, xG: 30.4 },
  { matchday: 'MD 7', goals: 22, xG: 21.7 },
  { matchday: 'MD 8', goals: 35, xG: 31.9 },
  { matchday: 'MD 9', goals: 28, xG: 27.3 },
  { matchday: 'MD 10', goals: 30, xG: 28.8 },
  { matchday: 'MD 11', goals: 26, xG: 25.6 },
  { matchday: 'MD 12', goals: 34, xG: 32.2 },
]

export const leagueMetrics = [
  { name: 'Premier League', short: 'PL', goalsPerMatch: 3.12, cardsPerMatch: 4.1, shotsPerMatch: 26.4, xGPerMatch: 2.86 },
  { name: 'La Liga', short: 'LL', goalsPerMatch: 2.78, cardsPerMatch: 5.4, shotsPerMatch: 24.1, xGPerMatch: 2.62 },
  { name: 'Serie A', short: 'SA', goalsPerMatch: 2.64, cardsPerMatch: 5.1, shotsPerMatch: 25.2, xGPerMatch: 2.51 },
  { name: 'Bundesliga', short: 'BL', goalsPerMatch: 3.48, cardsPerMatch: 3.9, shotsPerMatch: 27.8, xGPerMatch: 3.11 },
  { name: 'Ligue 1', short: 'L1', goalsPerMatch: 2.91, cardsPerMatch: 4.6, shotsPerMatch: 25.6, xGPerMatch: 2.74 },
]

export const teamXG = [
  { teamId: 'bayern', xG: 32.4, goals: 41, shots: 218 },
  { teamId: 'real-madrid', xG: 29.8, goals: 38, shots: 204 },
  { teamId: 'man-city', xG: 28.9, goals: 36, shots: 212 },
  { teamId: 'arsenal', xG: 26.1, goals: 34, shots: 196 },
  { teamId: 'barcelona', xG: 27.7, goals: 36, shots: 201 },
  { teamId: 'inter', xG: 24.6, goals: 32, shots: 188 },
  { teamId: 'psg', xG: 25.9, goals: 38, shots: 194 },
  { teamId: 'liverpool', xG: 23.8, goals: 31, shots: 183 },
  { teamId: 'leverkusen', xG: 22.9, goals: 30, shots: 176 },
  { teamId: 'dortmund', xG: 21.4, goals: 28, shots: 171 },
]

export const goalDistribution = [
  { name: 'Open play', value: 58, color: '#3ddc84' },
  { name: 'Set pieces', value: 21, color: '#60a5fa' },
  { name: 'Counter-attacks', value: 12, color: '#a78bfa' },
  { name: 'Penalties', value: 9, color: '#fbbf24' },
]

export const finishZones = [
  { zone: 'Inside box', goals: 174 },
  { zone: 'Outside box', goals: 41 },
  { zone: 'Six-yard box', goals: 58 },
  { zone: 'Headers', goals: 37 },
]

export const discipline = [
  { name: 'Premier League', yellow: 61, red: 2 },
  { name: 'La Liga', yellow: 81, red: 4 },
  { name: 'Serie A', yellow: 77, red: 3 },
  { name: 'Bundesliga', yellow: 51, red: 1 },
  { name: 'Ligue 1', yellow: 64, red: 4 },
]

export const teamOfTheWeek = [
  { playerId: 'erling-haaland', rating: 9.4, line: '2 goals · 1 assist' },
  { playerId: 'harry-kane', rating: 9.1, line: '2 goals · 94% passing' },
  { playerId: 'kylian-mbappe', rating: 8.9, line: '1 goal · 5 chances created' },
  { playerId: 'bukayo-saka', rating: 8.8, line: '1 goal · 4 key passes' },
  { playerId: 'jude-bellingham', rating: 8.6, line: '1 goal · 88% passing' },
]
