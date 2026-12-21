export { ApiFootballClient, FootballApiError } from "./client";
export type { ApiFootballClientOptions, ApiFootballUsage } from "./client";
export type {
  ApiFootballEnvelope,
  ApiFootballFixture,
  ApiFootballFixtureEvent,
  ApiFootballFixtureStatistics,
  ApiFootballLeagueEntry,
  ApiFootballTeamEntry,
} from "./types";
export {
  currentSeasonStartYear,
  formatDateLabel,
  formatTimeLabel,
  mapEventType,
  mapFixtureMinute,
  mapFixtureStatus,
  normalizeName,
  parseStatValue,
  roundTo,
  seasonLabelFromStartYear,
  seasonStartYearFromLabel,
  slugify,
} from "./mapping";
export type { InternalMatchEventType, InternalMatchStatus } from "./mapping";
