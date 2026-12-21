
import { AppError } from "../middleware/error";
import { toIsoString, toNullableNumber, toNumber, toStringArray } from "../utils/http";
import {
  availableMetric,
  unavailableMetric,
  type DataProvenance,
  type ProvenancedMetric,
} from "./provenance";

export type FormResult = "W" | "D" | "L";
export type MatchStatus = "live" | "halftime" | "scheduled" | "finished";
export type MatchEventType = "goal" | "yellow" | "red" | "sub" | "chance" | "var" | "whistle";

export interface LeagueDto {
  id: string;
  name: string;
  shortName: string;
  code: string;
  country: string;
  countryCode: string;
  season: string;
  color: string;
  secondary: string;
  accent: string;
  description: string;
}

export interface TeamDto {
  id: string;
  name: string;
  shortName: string;
  code: string;
  leagueId: string;
  city: string;
  stadium: string;
  founded: number;
  coach: string;
  logoUrl: string | null;
  colors: { primary: string; secondary: string; accent: string };
  form: FormResult[];
}

export interface StandingRowDto {
  teamId: string;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  form: FormResult[];
}

export interface MatchEventDto {
  id: string;
  minute: number;
  type: MatchEventType;
  teamId: string;
  player: string;
  detail?: string;
}

export interface MatchStatsDto {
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

export interface MatchDto {
  id: string;
  leagueId: string;
  homeTeamId: string;
  awayTeamId: string;
  status: MatchStatus;
  minute?: number;
  dateLabel: string;
  time: string;
  kickoff: string;
  venue: string;
  homeScore: number;
  awayScore: number;
  halftime?: [number, number];
  events: MatchEventDto[];
  stats: MatchStatsDto;
  featured?: boolean;
  provider: string | null;
}

export interface LeagueRow {
  id: string;
  name: string;
  short_name: string;
  code: string;
  country: string;
  country_code: string;
  season: string;
  color: string;
  secondary: string;
  accent: string;
  description: string;
}

export interface TeamRow {
  id: string;
  name: string;
  short_name: string;
  code: string;
  league_id: string;
  city: string;
  stadium: string;
  founded: number | string | null;
  coach: string;
  logo_url: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  form: unknown;
}

export interface StandingRowDb {
  team_id: string;
  position: number | string;
  played: number | string;
  won: number | string;
  drawn: number | string;
  lost: number | string;
  goals_for: number | string;
  goals_against: number | string;
  points: number | string;
  form: unknown;
}

export interface MatchRowDb {
  id: string;
  league_id: string;
  home_team_id: string;
  away_team_id: string;
  status: string;
  minute: number | string | null;
  date_label: string;
  time_label: string;
  kickoff_at: Date | string;
  venue: string;
  home_score: number | string | null;
  away_score: number | string | null;
  halftime_home_score: number | string | null;
  halftime_away_score: number | string | null;
  featured: boolean;
  provider: string | null;
}

export interface MatchEventRowDb {
  id: string;
  minute: number | string;
  type: string;
  team_id: string;
  player_name: string;
  detail: string | null;
  sort_order?: number | string;
}

export interface MatchStatsRowDb {
  match_id: string;
  possession_home: number | string | null;
  possession_away: number | string | null;
  shots_home: number | string | null;
  shots_away: number | string | null;
  shots_on_target_home: number | string | null;
  shots_on_target_away: number | string | null;
  corners_home: number | string | null;
  corners_away: number | string | null;
  fouls_home: number | string | null;
  fouls_away: number | string | null;
  offsides_home: number | string | null;
  offsides_away: number | string | null;
  yellow_cards_home: number | string | null;
  yellow_cards_away: number | string | null;
  red_cards_home: number | string | null;
  red_cards_away: number | string | null;
  xg_home: number | string | null;
  xg_away: number | string | null;
}

export interface PlayerTeamDto {
  id: string;
  name: string;
  shortName: string;
  code: string;
  leagueId: string;
  logoUrl: string | null;
}

export interface PlayerDto {
  id: string;
  name: string;
  shortName: string;
  teamId: string;
  team: PlayerTeamDto;
  position: string;
  nationality: string | null;
  countryCode: string | null;
  age: number | null;
  heightCm: number | null;
  foot: string | null;
  number: number | null;
  photoUrl: string | null;
  provider: string | null;
  externalId: string | null;
}

export interface PlayerSeasonStatMetricsDto {
  appearances: ProvenancedMetric;
  minutes: ProvenancedMetric;
  goals: ProvenancedMetric;
  assists: ProvenancedMetric;
  yellowCards: ProvenancedMetric;
  redCards: ProvenancedMetric;
  rating: ProvenancedMetric;
  xG: ProvenancedMetric;
  xA: ProvenancedMetric;
  shots: ProvenancedMetric;
  shotsOnTarget: ProvenancedMetric;
  keyPasses: ProvenancedMetric;
  successfulDribbles: ProvenancedMetric;
  passesTotal: ProvenancedMetric;
  passesAccurate: ProvenancedMetric;
  passAccuracy: ProvenancedMetric;
  tackles: ProvenancedMetric;
  interceptions: ProvenancedMetric;
  blocks: ProvenancedMetric;
  duelsWon: ProvenancedMetric;
  foulsCommitted: ProvenancedMetric;
  foulsDrawn: ProvenancedMetric;
  offsides: ProvenancedMetric;
  penaltiesWon: ProvenancedMetric;
  penaltiesScored: ProvenancedMetric;
  penaltiesMissed: ProvenancedMetric;
}

export interface PlayerSeasonStatsDto {
  playerId: string;
  season: string;
  hasStats: boolean;
  status: DataProvenance;
  source: string | null;
  provider: string | null;
  verifiedAt: string | null;
  updatedAt: string | null;
  metrics: PlayerSeasonStatMetricsDto;
}

export interface PlayerRowDb {
  id: string;
  name: string;
  short_name: string;
  team_id: string;
  team_name: string;
  team_short_name: string;
  team_code: string;
  team_league_id: string;
  team_logo_url: string | null;
  position: string;
  nationality: string | null;
  country_code: string | null;
  age: number | string | null;
  height_cm: number | string | null;
  foot: string | null;
  shirt_number: number | string | null;
  photo_url: string | null;
  provider: string | null;
  external_id: string | null;
}

export interface PlayerSeasonStatsRowDb {
  player_id: string;
  season: string;
  apps: number | string | null;
  goals: number | string | null;
  assists: number | string | null;
  rating: number | string | null;
  minutes: number | string | null;
  yellow_cards: number | string | null;
  red_cards: number | string | null;
  xg: number | string | null;
  xa: number | string | null;
  shots: number | string | null;
  shots_on_target: number | string | null;
  key_passes: number | string | null;
  successful_dribbles: number | string | null;
  passes_total: number | string | null;
  passes_accurate: number | string | null;
  pass_accuracy: number | string | null;
  tackles: number | string | null;
  interceptions: number | string | null;
  blocks: number | string | null;
  duels_won: number | string | null;
  fouls_committed: number | string | null;
  fouls_drawn: number | string | null;
  offsides: number | string | null;
  penalties_won: number | string | null;
  penalties_scored: number | string | null;
  penalties_missed: number | string | null;
  stat_coverage: unknown;
  source: string | null;
  provider: string | null;
  verified_at: Date | string | null;
  updated_at: Date | string | null;
}

const PLAYER_POSITIONS = new Set(["GK", "DF", "MF", "FW"]);
const MATCH_STATUSES = new Set<MatchStatus>(["live", "halftime", "scheduled", "finished"]);
const MATCH_EVENT_TYPES = new Set<MatchEventType>(["goal", "yellow", "red", "sub", "chance", "var", "whistle"]);
const FORM_RESULTS = new Set<FormResult>(["W", "D", "L"]);

export function assertValidSeason(season: string): string {
  if (!/^\d{4}\/\d{2}$/.test(season)) {
    throw new AppError("Invalid season format. Expected YYYY/YY.", { statusCode: 400, expose: true });
  }
  return season;
}

export function assertValidMatchStatus(status: string): MatchStatus {
  if (!MATCH_STATUSES.has(status as MatchStatus)) {
    throw new AppError("Invalid status filter.", {
      statusCode: 400,
      expose: true,
      details: { allowed: Array.from(MATCH_STATUSES) },
    });
  }
  return status as MatchStatus;
}

function asFormArray(value: unknown, field: string): FormResult[] {
  const values = toStringArray(value, field);
  for (const item of values) {
    if (!FORM_RESULTS.has(item as FormResult)) {
      throw new Error(`Invalid form value for ${field}: ${item}`);
    }
  }
  return values as FormResult[];
}

function asMatchStatus(value: string): MatchStatus {
  if (!MATCH_STATUSES.has(value as MatchStatus)) {
    throw new Error(`Invalid match status: ${value}`);
  }
  return value as MatchStatus;
}

function asMatchEventType(value: string): MatchEventType {
  if (!MATCH_EVENT_TYPES.has(value as MatchEventType)) {
    throw new Error(`Invalid match event type: ${value}`);
  }
  return value as MatchEventType;
}

export function mapLeagueRow(row: LeagueRow): LeagueDto {
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    code: row.code,
    country: row.country,
    countryCode: row.country_code,
    season: row.season,
    color: row.color,
    secondary: row.secondary,
    accent: row.accent,
    description: row.description,
  };
}

export function mapTeamRow(row: TeamRow): TeamDto {
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    code: row.code,
    leagueId: row.league_id,
    city: row.city,
    stadium: row.stadium,
    founded: toNullableNumber(row.founded, "teams.founded") ?? 0,
    coach: row.coach,
    logoUrl: row.logo_url,
    colors: {
      primary: row.primary_color,
      secondary: row.secondary_color,
      accent: row.accent_color,
    },
    form: asFormArray(row.form, "teams.form"),
  };
}

export function mapStandingRow(row: StandingRowDb): StandingRowDto {
  return {
    teamId: row.team_id,
    position: toNumber(row.position, "standings.position"),
    played: toNumber(row.played, "standings.played"),
    won: toNumber(row.won, "standings.won"),
    drawn: toNumber(row.drawn, "standings.drawn"),
    lost: toNumber(row.lost, "standings.lost"),
    goalsFor: toNumber(row.goals_for, "standings.goals_for"),
    goalsAgainst: toNumber(row.goals_against, "standings.goals_against"),
    points: toNumber(row.points, "standings.points"),
    form: asFormArray(row.form, "standings.form"),
  };
}

export function mapMatchEventRow(row: MatchEventRowDb): MatchEventDto {
  return {
    id: row.id,
    minute: toNumber(row.minute, "match_events.minute"),
    type: asMatchEventType(row.type),
    teamId: row.team_id,
    player: row.player_name,
    ...(row.detail ? { detail: row.detail } : {}),
  };
}

function pair(home: unknown, away: unknown, field: string): [number, number] {
  return [
    toNullableNumber(home, `${field}_home`) ?? 0,
    toNullableNumber(away, `${field}_away`) ?? 0,
  ];
}

/**
 * API-Football does not publish statistics for every fixture. The public JSON
 * contract keeps a full stats object, so a missing row is represented as
 * zeroes instead of failing the whole match list.
 */
export function emptyMatchStats(): MatchStatsDto {
  return {
    possession: [0, 0],
    shots: [0, 0],
    shotsOnTarget: [0, 0],
    corners: [0, 0],
    fouls: [0, 0],
    offsides: [0, 0],
    yellowCards: [0, 0],
    redCards: [0, 0],
    xG: [0, 0],
  };
}

export function mapMatchStatsRow(row: MatchStatsRowDb): MatchStatsDto {
  return {
    possession: pair(row.possession_home, row.possession_away, "match_stats.possession"),
    shots: pair(row.shots_home, row.shots_away, "match_stats.shots"),
    shotsOnTarget: pair(row.shots_on_target_home, row.shots_on_target_away, "match_stats.shots_on_target"),
    corners: pair(row.corners_home, row.corners_away, "match_stats.corners"),
    fouls: pair(row.fouls_home, row.fouls_away, "match_stats.fouls"),
    offsides: pair(row.offsides_home, row.offsides_away, "match_stats.offsides"),
    yellowCards: pair(row.yellow_cards_home, row.yellow_cards_away, "match_stats.yellow_cards"),
    redCards: pair(row.red_cards_home, row.red_cards_away, "match_stats.red_cards"),
    xG: pair(row.xg_home, row.xg_away, "match_stats.xg"),
  };
}

export function mapMatchRow(row: MatchRowDb, events: MatchEventDto[], stats: MatchStatsDto | null): MatchDto {
  const halftimeHome = toNullableNumber(row.halftime_home_score, "matches.halftime_home_score");
  const halftimeAway = toNullableNumber(row.halftime_away_score, "matches.halftime_away_score");
  const minute = toNullableNumber(row.minute, "matches.minute");

  const halftime =
    halftimeHome === null || halftimeAway === null ? undefined : ([halftimeHome, halftimeAway] as [number, number]);

  return {
    id: row.id,
    leagueId: row.league_id,
    homeTeamId: row.home_team_id,
    awayTeamId: row.away_team_id,
    status: asMatchStatus(row.status),
    ...(minute !== null ? { minute } : {}),
    dateLabel: row.date_label,
    time: row.time_label,
    kickoff: toIsoString(row.kickoff_at),
    venue: row.venue,
    homeScore: toNullableNumber(row.home_score, "matches.home_score") ?? 0,
    awayScore: toNullableNumber(row.away_score, "matches.away_score") ?? 0,
    ...(halftime ? { halftime } : {}),
    events,
    stats: stats ?? emptyMatchStats(),
    ...(row.featured ? { featured: true } : {}),
    provider: row.provider ?? null,
  };
}

function nullableNumber(value: unknown, field: string): number | null {
  return toNullableNumber(value, field);
}

function nullableIso(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  try {
    return toIsoString(value);
  } catch {
    return null;
  }
}

function parseStatCoverage(value: unknown): Record<string, boolean> | null {
  if (!value) return null;
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const coverage: Record<string, boolean> = {};
  for (const [key, flag] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof flag === "boolean") coverage[key] = flag;
  }
  return coverage;
}

function statsStatus(
  source: string | null,
  provider: string | null,
): Exclude<DataProvenance, "UNAVAILABLE"> {
  if (source === "demo-dataset") return "DEMO";
  if (provider && provider.trim() && provider !== "footly-local") return "REAL";
  return "VERIFIED";
}

export function mapPlayerRow(row: PlayerRowDb): PlayerDto {
  if (!PLAYER_POSITIONS.has(row.position)) {
    throw new Error(`Invalid player position: ${row.position}`);
  }
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    teamId: row.team_id,
    team: {
      id: row.team_id,
      name: row.team_name,
      shortName: row.team_short_name,
      code: row.team_code,
      leagueId: row.team_league_id,
      logoUrl: row.team_logo_url,
    },
    position: row.position,
    nationality: row.nationality,
    countryCode: row.country_code,
    age: nullableNumber(row.age, "players.age"),
    heightCm: nullableNumber(row.height_cm, "players.height_cm"),
    foot: row.foot,
    number: nullableNumber(row.shirt_number, "players.shirt_number"),
    photoUrl: row.photo_url,
    provider: row.provider,
    externalId: row.external_id,
  };
}

export function mapPlayerSeasonStatsRow(
  row: PlayerSeasonStatsRowDb,
  season: string,
): PlayerSeasonStatsDto {
  const coverage = parseStatCoverage(row.stat_coverage);
  const status = statsStatus(row.source, row.provider);
  const verifiedAt = nullableIso(row.verified_at);
  const updatedAt = nullableIso(row.updated_at);
  const apps = nullableNumber(row.apps, "player_season_stats.apps");
  const appsAvailable = apps !== null && coverage?.apps !== false;
  const sampleSize = appsAvailable ? apps : 0;

  const metric = (key: string, value: number | null): ProvenancedMetric => {
    const meta = {
      source: row.source,
      provider: row.provider,
      verifiedAt,
      sampleSize,
    };
    const coverageFlag = coverage ? coverage[key] : undefined;
    if (coverageFlag === false) return unavailableMetric("not_covered", meta);
    if (value === null) return unavailableMetric("not_provided", meta);
    // Legacy seeded rows stored 0 for rating/xG even when they were not covered.
    // Without explicit coverage metadata, 0 for those fields is not trusted.
    if ((key === "rating" || key === "xG") && value === 0 && coverageFlag !== true) {
      return unavailableMetric("not_covered", meta);
    }
    return availableMetric(value, { status, ...meta });
  };

  return {
    playerId: row.player_id,
    season,
    hasStats: true,
    status,
    source: row.source,
    provider: row.provider,
    verifiedAt,
    updatedAt,
    metrics: {
      appearances: metric("apps", apps),
      minutes: metric("minutes", nullableNumber(row.minutes, "player_season_stats.minutes")),
      goals: metric("goals", nullableNumber(row.goals, "player_season_stats.goals")),
      assists: metric("assists", nullableNumber(row.assists, "player_season_stats.assists")),
      yellowCards: metric(
        "yellowCards",
        nullableNumber(row.yellow_cards, "player_season_stats.yellow_cards"),
      ),
      redCards: metric("redCards", nullableNumber(row.red_cards, "player_season_stats.red_cards")),
      rating: metric("rating", nullableNumber(row.rating, "player_season_stats.rating")),
      xG: metric("xG", nullableNumber(row.xg, "player_season_stats.xg")),
      xA: metric("xA", nullableNumber(row.xa, "player_season_stats.xa")),
      shots: metric("shots", nullableNumber(row.shots, "player_season_stats.shots")),
      shotsOnTarget: metric(
        "shotsOnTarget",
        nullableNumber(row.shots_on_target, "player_season_stats.shots_on_target"),
      ),
      keyPasses: metric(
        "keyPasses",
        nullableNumber(row.key_passes, "player_season_stats.key_passes"),
      ),
      successfulDribbles: metric(
        "successfulDribbles",
        nullableNumber(row.successful_dribbles, "player_season_stats.successful_dribbles"),
      ),
      passesTotal: metric(
        "passesTotal",
        nullableNumber(row.passes_total, "player_season_stats.passes_total"),
      ),
      passesAccurate: metric(
        "passesAccurate",
        nullableNumber(row.passes_accurate, "player_season_stats.passes_accurate"),
      ),
      passAccuracy: metric(
        "passAccuracy",
        nullableNumber(row.pass_accuracy, "player_season_stats.pass_accuracy"),
      ),
      tackles: metric("tackles", nullableNumber(row.tackles, "player_season_stats.tackles")),
      interceptions: metric(
        "interceptions",
        nullableNumber(row.interceptions, "player_season_stats.interceptions"),
      ),
      blocks: metric("blocks", nullableNumber(row.blocks, "player_season_stats.blocks")),
      duelsWon: metric("duelsWon", nullableNumber(row.duels_won, "player_season_stats.duels_won")),
      foulsCommitted: metric(
        "foulsCommitted",
        nullableNumber(row.fouls_committed, "player_season_stats.fouls_committed"),
      ),
      foulsDrawn: metric(
        "foulsDrawn",
        nullableNumber(row.fouls_drawn, "player_season_stats.fouls_drawn"),
      ),
      offsides: metric("offsides", nullableNumber(row.offsides, "player_season_stats.offsides")),
      penaltiesWon: metric(
        "penaltiesWon",
        nullableNumber(row.penalties_won, "player_season_stats.penalties_won"),
      ),
      penaltiesScored: metric(
        "penaltiesScored",
        nullableNumber(row.penalties_scored, "player_season_stats.penalties_scored"),
      ),
      penaltiesMissed: metric(
        "penaltiesMissed",
        nullableNumber(row.penalties_missed, "player_season_stats.penalties_missed"),
      ),
    },
  };
}

export function emptyPlayerSeasonStatsDto(
  playerId: string,
  season: string,
  reason: string = "no_season_stats",
): PlayerSeasonStatsDto {
  const unavailable = () => unavailableMetric(reason);
  return {
    playerId,
    season,
    hasStats: false,
    status: "UNAVAILABLE",
    source: null,
    provider: null,
    verifiedAt: null,
    updatedAt: null,
    metrics: {
      appearances: unavailable(),
      minutes: unavailable(),
      goals: unavailable(),
      assists: unavailable(),
      yellowCards: unavailable(),
      redCards: unavailable(),
      rating: unavailable(),
      xG: unavailable(),
      xA: unavailable(),
      shots: unavailable(),
      shotsOnTarget: unavailable(),
      keyPasses: unavailable(),
      successfulDribbles: unavailable(),
      passesTotal: unavailable(),
      passesAccurate: unavailable(),
      passAccuracy: unavailable(),
      tackles: unavailable(),
      interceptions: unavailable(),
      blocks: unavailable(),
      duelsWon: unavailable(),
      foulsCommitted: unavailable(),
      foulsDrawn: unavailable(),
      offsides: unavailable(),
      penaltiesWon: unavailable(),
      penaltiesScored: unavailable(),
      penaltiesMissed: unavailable(),
    },
  };
}
