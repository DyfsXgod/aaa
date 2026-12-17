
import { AppError } from "../middleware/error";
import { toIsoString, toNullableNumber, toNumber, toStringArray } from "../utils/http";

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
  possession_home: number | string;
  possession_away: number | string;
  shots_home: number | string;
  shots_away: number | string;
  shots_on_target_home: number | string;
  shots_on_target_away: number | string;
  corners_home: number | string;
  corners_away: number | string;
  fouls_home: number | string;
  fouls_away: number | string;
  offsides_home: number | string;
  offsides_away: number | string;
  yellow_cards_home: number | string;
  yellow_cards_away: number | string;
  red_cards_home: number | string;
  red_cards_away: number | string;
  xg_home: number | string;
  xg_away: number | string;
}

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
  return [toNumber(home, `${field}_home`), toNumber(away, `${field}_away`)];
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
