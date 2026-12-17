import assert from 'node:assert/strict'
import test from 'node:test'
import { separateMatchesByProvider } from '../src/lib/matchSource.ts'
import type { Match } from '../src/types.ts'

function match(id: string, provider?: string | null): Match {
  return {
    id,
    leagueId: 'premier-league',
    homeTeamId: 'home',
    awayTeamId: 'away',
    status: 'scheduled',
    dateLabel: 'Today',
    time: '17:30',
    kickoff: '2026-12-17T17:30:00Z',
    venue: 'Stadium',
    homeScore: 0,
    awayScore: 0,
    events: [],
    stats: {
      possession: [0, 0],
      shots: [0, 0],
      shotsOnTarget: [0, 0],
      corners: [0, 0],
      fouls: [0, 0],
      offsides: [0, 0],
      yellowCards: [0, 0],
      redCards: [0, 0],
      xG: [0, 0],
    },
    provider,
  }
}

test('demo fixtures stay visible while no real provider matches exist', () => {
  const matches = [match('m-demo-1', null), match('m-demo-2', undefined)]
  const { visible, demo } = separateMatchesByProvider(matches)

  assert.deepEqual(visible.map((item) => item.id), ['m-demo-1', 'm-demo-2'])
  assert.deepEqual(demo.map((item) => item.id), ['m-demo-1', 'm-demo-2'])
})

test('demo fixtures are excluded from visible matches once real matches exist', () => {
  const matches = [
    match('m-demo-1', null),
    match('pitch-real-1', 'pitchapi'),
    match('m-demo-2', undefined),
    match('pitch-real-2', 'pitchapi'),
  ]
  const { visible, demo } = separateMatchesByProvider(matches)

  assert.deepEqual(visible.map((item) => item.id), ['pitch-real-1', 'pitch-real-2'])
  assert.deepEqual(demo.map((item) => item.id), ['m-demo-1', 'm-demo-2'])
})

test('real matches alone produce no demo bucket', () => {
  const matches = [match('pitch-real-1', 'pitchapi')]
  const { visible, demo } = separateMatchesByProvider(matches)

  assert.deepEqual(visible.map((item) => item.id), ['pitch-real-1'])
  assert.deepEqual(demo, [])
})
