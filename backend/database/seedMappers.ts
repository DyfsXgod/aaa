/**
 * Pure seed-mapping helpers.
 *
 * Keeping these functions free of database access makes it possible to test
 * NULL/coverage handling (and match.stats === null) without a real PostgreSQL.
 */

export type SeedPlayerStatKey =
  | "apps"
  | "goals"
  | "assists"
  | "rating"
  | "minutes"
  | "yellowCards"
  | "redCards"
  | "xG";

export interface SeedPlayerStats {
  apps: number;
  goals: number;
  assists: number;
  rating: number;
  minutes: number;
  yellowCards: number;
  redCards: number;
  xG: number;
}

export interface SeedPlayer {
  id: string;
  teamId: string;
  name: string;
  shortName: string;
  position: "GK" | "DF" | "MF" | "FW";
  nationality: string;
  countryCode: string;
  age: number;
  height: number;
  foot?: "Left" | "Right";
  number: number;
  stats: SeedPlayerStats;
  statCoverage?: Partial<Record<SeedPlayerStatKey, boolean>>;
  dataSource?: "VERIFIED" | "DEMO";
  verifiedAt?: string;
  photoUrl?: string | null;
}

export interface SeedMatchStats {
  possession: [number, number];
  shots: [number, number];
  shotsOnTarget: [number, number];
  corners: [number, number];
  fouls: [number, number];
  offsides: [number, number];
  yellowCards: [number, number];
  redCards: [number, number];
  xG: [number, number];
}

export interface SeedMatch {
  id: string;
  stats: SeedMatchStats | null;
}

export interface PlayerSeasonStatsSeedRow {
  playerId: string;
  season: string;
  apps: number;
  goals: number;
  assists: number;
  rating: number | null;
  minutes: number;
  yellowCards: number;
  redCards: number;
  xg: number | null;
  xa: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  keyPasses: number | null;
  successfulDribbles: number | null;
  passesTotal: number | null;
  passesAccurate: number | null;
  passAccuracy: number | null;
  tackles: number | null;
  interceptions: number | null;
  blocks: number | null;
  duelsWon: number | null;
  foulsCommitted: number | null;
  foulsDrawn: number | null;
  offsides: number | null;
  penaltiesWon: number | null;
  penaltiesScored: number | null;
  penaltiesMissed: number | null;
  statCoverage: Record<string, boolean>;
  source: string | null;
  provider: string | null;
  verifiedAt: string | null;
  updatedAt: string;
}

export interface MatchStatsSeedRow {
  matchId: string;
  possessionHome: number;
  possessionAway: number;
  shotsHome: number;
  shotsAway: number;
  shotsOnTargetHome: number;
  shotsOnTargetAway: number;
  cornersHome: number;
  cornersAway: number;
  foulsHome: number;
  foulsAway: number;
  offsidesHome: number;
  offsidesAway: number;
  yellowCardsHome: number;
  yellowCardsAway: number;
  redCardsHome: number;
  redCardsAway: number;
  xgHome: number;
  xgAway: number;
}

export const LOCAL_PLAYER_SOURCE = "verified-local-dataset";
export const DEMO_PLAYER_SOURCE = "demo-dataset";

function isCovered(player: SeedPlayer, key: SeedPlayerStatKey): boolean {
  if (player.statCoverage && player.statCoverage[key] === false) return false;
  return Number.isFinite(player.stats[key]);
}

export function buildStatCoverage(player: SeedPlayer): Record<string, boolean> {
  return {
    apps: isCovered(player, "apps"),
    goals: isCovered(player, "goals"),
    assists: isCovered(player, "assists"),
    minutes: isCovered(player, "minutes"),
    rating: isCovered(player, "rating"),
    xG: isCovered(player, "xG"),
    yellowCards: isCovered(player, "yellowCards"),
    redCards: isCovered(player, "redCards"),
    xA: false,
    shots: false,
    shotsOnTarget: false,
    keyPasses: false,
    successfulDribbles: false,
    passesTotal: false,
    passesAccurate: false,
    passAccuracy: false,
    tackles: false,
    interceptions: false,
    blocks: false,
    duelsWon: false,
    foulsCommitted: false,
    foulsDrawn: false,
    offsides: false,
    penaltiesWon: false,
    penaltiesScored: false,
    penaltiesMissed: false,
  };
}

export function buildPlayerSeasonStatsRow(
  player: SeedPlayer,
  season: string,
  now: string = new Date().toISOString(),
): PlayerSeasonStatsSeedRow {
  const coverage = buildStatCoverage(player);
  return {
    playerId: player.id,
    season,
    apps: player.stats.apps,
    goals: player.stats.goals,
    assists: player.stats.assists,
    // Unconfirmed rating/xG are stored as NULL, never as a fake zero.
    rating: coverage.rating ? player.stats.rating : null,
    minutes: player.stats.minutes,
    yellowCards: player.stats.yellowCards,
    redCards: player.stats.redCards,
    xg: coverage.xG ? player.stats.xG : null,
    xa: null,
    shots: null,
    shotsOnTarget: null,
    keyPasses: null,
    successfulDribbles: null,
    passesTotal: null,
    passesAccurate: null,
    passAccuracy: null,
    tackles: null,
    interceptions: null,
    blocks: null,
    duelsWon: null,
    foulsCommitted: null,
    foulsDrawn: null,
    offsides: null,
    penaltiesWon: null,
    penaltiesScored: null,
    penaltiesMissed: null,
    statCoverage: coverage,
    source:
      player.dataSource === "VERIFIED"
        ? LOCAL_PLAYER_SOURCE
        : player.dataSource === "DEMO"
          ? DEMO_PLAYER_SOURCE
          : null,
    provider: null,
    verifiedAt: player.verifiedAt ?? null,
    updatedAt: now,
  };
}

/** Only matches with a real stats object produce a match_stats row. */
export function buildMatchStatsRows(matches: SeedMatch[]): MatchStatsSeedRow[] {
  const rows: MatchStatsSeedRow[] = [];
  for (const match of matches) {
    if (!match.stats) continue;
    const stats = match.stats;
    rows.push({
      matchId: match.id,
      possessionHome: stats.possession[0],
      possessionAway: stats.possession[1],
      shotsHome: stats.shots[0],
      shotsAway: stats.shots[1],
      shotsOnTargetHome: stats.shotsOnTarget[0],
      shotsOnTargetAway: stats.shotsOnTarget[1],
      cornersHome: stats.corners[0],
      cornersAway: stats.corners[1],
      foulsHome: stats.fouls[0],
      foulsAway: stats.fouls[1],
      offsidesHome: stats.offsides[0],
      offsidesAway: stats.offsides[1],
      yellowCardsHome: stats.yellowCards[0],
      yellowCardsAway: stats.yellowCards[1],
      redCardsHome: stats.redCards[0],
      redCardsAway: stats.redCards[1],
      xgHome: stats.xG[0],
      xgAway: stats.xG[1],
    });
  }
  return rows;
}
