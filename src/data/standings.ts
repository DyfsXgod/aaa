import type { FormResult, StandingRow } from '../types'

function row(
  teamId: string,
  position: number,
  played: number,
  won: number,
  drawn: number,
  lost: number,
  goalsFor: number,
  goalsAgainst: number,
  form: FormResult[],
): StandingRow {
  return {
    teamId,
    position,
    played,
    won,
    drawn,
    lost,
    goalsFor,
    goalsAgainst,
    points: won * 3 + drawn,
    form,
  }
}

export const standings: Record<string, StandingRow[]> = {
  'premier-league': [
    row('arsenal', 1, 15, 11, 3, 1, 34, 12, ['W', 'W', 'D', 'W', 'L']),
    row('man-city', 2, 15, 10, 3, 2, 36, 16, ['W', 'D', 'W', 'W', 'W']),
    row('liverpool', 3, 15, 9, 4, 2, 31, 15, ['W', 'W', 'L', 'W', 'D']),
    row('chelsea', 4, 15, 8, 4, 3, 28, 18, ['D', 'W', 'W', 'L', 'W']),
    row('newcastle', 5, 15, 7, 3, 5, 24, 21, ['W', 'L', 'D', 'W', 'L']),
    row('tottenham', 6, 15, 6, 4, 5, 22, 20, ['L', 'D', 'W', 'L', 'D']),
  ],
  'la-liga': [
    row('real-madrid', 1, 15, 12, 2, 1, 38, 13, ['W', 'W', 'W', 'D', 'W']),
    row('barcelona', 2, 15, 11, 2, 2, 36, 17, ['W', 'D', 'W', 'W', 'L']),
    row('atletico', 3, 15, 9, 4, 2, 27, 12, ['D', 'W', 'W', 'D', 'W']),
    row('athletic', 4, 15, 8, 3, 4, 24, 18, ['W', 'L', 'W', 'D', 'W']),
    row('real-sociedad', 5, 15, 6, 4, 5, 19, 17, ['L', 'D', 'W', 'L', 'W']),
    row('sevilla', 6, 15, 5, 4, 6, 18, 22, ['D', 'L', 'W', 'D', 'L']),
  ],
  'serie-a': [
    row('inter', 1, 15, 11, 3, 1, 32, 11, ['W', 'W', 'D', 'W', 'W']),
    row('napoli', 2, 15, 10, 3, 2, 28, 13, ['W', 'W', 'L', 'W', 'D']),
    row('ac-milan', 3, 15, 9, 3, 3, 27, 16, ['W', 'D', 'W', 'L', 'W']),
    row('juventus', 4, 15, 8, 5, 2, 24, 12, ['D', 'W', 'D', 'W', 'W']),
    row('roma', 5, 15, 7, 3, 5, 23, 19, ['L', 'W', 'W', 'D', 'W']),
    row('lazio', 6, 15, 6, 4, 5, 21, 20, ['W', 'L', 'D', 'W', 'L']),
  ],
  bundesliga: [
    row('bayern', 1, 13, 11, 1, 1, 41, 12, ['W', 'W', 'W', 'W', 'D']),
    row('leverkusen', 2, 13, 9, 3, 1, 30, 14, ['W', 'W', 'D', 'W', 'W']),
    row('dortmund', 3, 13, 8, 2, 3, 28, 19, ['W', 'D', 'L', 'W', 'W']),
    row('rb-leipzig', 4, 13, 7, 3, 3, 25, 17, ['L', 'W', 'W', 'D', 'W']),
    row('stuttgart', 5, 13, 6, 3, 4, 22, 19, ['W', 'W', 'L', 'W', 'D']),
    row('eintracht', 6, 13, 5, 3, 5, 20, 22, ['D', 'L', 'W', 'L', 'W']),
  ],
  'ligue-1': [
    row('psg', 1, 14, 12, 1, 1, 38, 10, ['W', 'W', 'W', 'D', 'W']),
    row('monaco', 2, 14, 9, 3, 2, 27, 15, ['W', 'W', 'D', 'W', 'L']),
    row('marseille', 3, 14, 8, 3, 3, 26, 18, ['W', 'D', 'L', 'W', 'W']),
    row('lille', 4, 14, 7, 4, 3, 22, 15, ['D', 'W', 'W', 'D', 'W']),
    row('lyon', 5, 14, 6, 3, 5, 21, 20, ['L', 'W', 'D', 'W', 'W']),
    row('nice', 6, 14, 5, 4, 5, 18, 19, ['W', 'L', 'D', 'L', 'W']),
  ],
  'champions-league': [
    row('real-madrid', 1, 6, 5, 0, 1, 14, 5, ['W', 'W', 'W', 'L', 'W']),
    row('bayern', 2, 6, 5, 0, 1, 15, 6, ['W', 'W', 'L', 'W', 'W']),
    row('arsenal', 3, 6, 4, 1, 1, 11, 4, ['W', 'D', 'W', 'W', 'L']),
    row('inter', 4, 6, 4, 0, 2, 10, 6, ['W', 'L', 'W', 'W', 'W']),
    row('psg', 5, 6, 3, 2, 1, 9, 5, ['D', 'W', 'W', 'D', 'W']),
    row('barcelona', 6, 6, 3, 1, 2, 10, 8, ['W', 'L', 'D', 'W', 'W']),
  ],
}
