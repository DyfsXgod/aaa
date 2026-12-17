import type { Match } from '../types'

export interface MatchBuckets {
  /** Matches shown in lists and statistics. */
  visible: Match[]
  /** Demo fixtures kept for direct lookup (e.g. /matches/:id). */
  demo: Match[]
}

/**
 * Splits provider matches from demo fixtures (provider is null/undefined).
 *
 * Once real provider matches exist, demo fixtures must not mix into the
 * season lists or statistics. Before the first real import, demo fixtures
 * remain visible so the app is not empty.
 */
export function separateMatchesByProvider(matches: Match[]): MatchBuckets {
  const real = matches.filter((match) => Boolean(match.provider))
  const demo = matches.filter((match) => !match.provider)
  return { visible: real.length > 0 ? real : matches, demo }
}
