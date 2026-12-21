import type { PoolClient } from "pg";
import { queryOne, queryOneReadOnly, queryRows, queryRowsReadOnly } from "../db/query";
import { withTransaction } from "../db/transaction";
import {
  buildSyncBatches,
  runSyncBatches,
  type SyncBatch,
  type SyncBatchExecutor,
  type SyncBatchVerification,
} from "./syncBatchRunner";
import {
  verifySyncTrackingSchema,
  type SyncRunStore,
} from "./syncRunService";
import type {
  ApiFootballClient,
  ApiFootballEnvelope,
  ApiFootballFixture,
  ApiFootballFixtureEvent,
  ApiFootballFixtureStatistics,
} from "../providers/apiFootball";
import {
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
  slugify,
} from "../providers/apiFootball";

export const FOOTBALL_PROVIDER = "api-football";

/**
 * API-Football league ids for the six competitions FOOTLY already shows.
 * DB ids are stable FOOTLY slugs and are always used for routes.
 */
export const API_FOOTBALL_LEAGUES: Record<string, number> = {
  "premier-league": 39,
  "la-liga": 140,
  "serie-a": 135,
  bundesliga: 78,
  "ligue-1": 61,
  "champions-league": 2,
};

/** Short aliases for demo rows whose names differ from the provider spelling. */
const TEAM_NAME_ALIASES: Record<string, string> = {
  parissaintgermain: "psg",
  parissaintgermainfc: "psg",
  parissaintgermainfootballclub: "psg",
  bayernmunich: "bayern",
  bayernmunchen: "bayern",
  borussiadortmund: "dortmund",
  bayerleverkusen: "leverkusen",
  eintrachtfrankfurt: "eintracht",
  vfbstuttgart: "stuttgart",
  intermilan: "inter",
  internazionale: "inter",
  acmilan: "ac-milan",
  athleticclub: "athletic",
  athleticbilbao: "athletic",
  atleticomadrid: "atletico",
  realsociedad: "real-sociedad",
  sevillafc: "sevilla",
  manchestercity: "man-city",
  mancity: "man-city",
  tottenhamhotspur: "tottenham",
  newcastleunited: "newcastle",
  asmonaco: "monaco",
  olympiquelyonnais: "lyon",
  olympiquemarseille: "marseille",
  olympiquedemarseille: "marseille",
  lilleosc: "lille",
  losc: "lille",
  ogcnice: "nice",
  sscnapoli: "napoli",
  asroma: "roma",
  sslazio: "lazio",
  juventusfc: "juventus",
};

const DEFAULT_COLORS = {
  color: "#1f2937",
  secondary: "#111827",
  accent: "#22c55e",
};

interface LeagueDbRow {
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
  provider: string | null;
  external_id: string | null;
}

interface TeamDbRow {
  id: string;
  name: string;
  short_name: string;
  code: string;
  league_id: string;
  external_id: string | null;
  provider: string | null;
  logo_url: string | null;
}

interface MatchDbRow {
  id: string;
  external_id: string | null;
  provider: string | null;
  league_id: string;
  home_team_id: string;
  away_team_id: string;
  kickoff_at: Date | string;
  featured: boolean;
}

interface LeagueRef {
  dbId: string;
  apiId: number;
  name: string;
  color: string;
  secondary: string;
  accent: string;
}

export interface SyncOptions {
  seasonStartYear?: number;
  leagueIds?: string[];
  from?: string;
  to?: string;
  maxFixtures?: number;
  maxRequests?: number;
  dryRun?: boolean;
  includeStats?: boolean;
  includeEvents?: boolean;
  /** Number of fixtures written in one transaction (default 25, max 50). */
  batchSize?: number;
  /** Resume a specific sync run/checkpoint. */
  resumeRunId?: string;
  /** Resume the latest incomplete run matching this import. */
  resume?: boolean;
  /** Internal/testing switch; production imports always use sync tracking. */
  syncTracking?: boolean;
  /** Optional store injection for isolated tests. */
  runStore?: SyncRunStore;
}

export interface SyncCounts {
  inserted: number;
  updated: number;
  skipped: number;
}

export interface SyncReport {
  provider: typeof FOOTBALL_PROVIDER;
  season: string;
  dryRun: boolean;
  range: { from: string; to: string };
  leagues: SyncCounts;
  teams: SyncCounts;
  matches: SyncCounts;
  stats: SyncCounts;
  events: SyncCounts;
  requests: {
    /** HTTP attempts (including retries) made by this sync run. */
    used: number;
    /** Hard per-run cap supplied through --max-requests. */
    limit: number;
    /** True when the run stopped early because the hard request cap was hit. */
    limitReached: boolean;
    /** True when any rate/budget limit stopped further API requests. */
    stopped: boolean;
    dailyLimit: number;
    remainingFromHeaders: number | null;
  };
  warnings: string[];
  skippedFixtures: Array<{ fixtureId: number; reason: string }>;
  runId?: string;
  resumed?: boolean;
  skippedBatches?: number;
}

interface TeamMaps {
  byExternal: Map<string, string>;
  byId: Set<string>;
  byName: Map<string, string>;
  byCode: Map<string, string>;
  codesByLeague: Map<string, Set<string>>;
}

interface PreparedFixture {
  fixture: ApiFootballFixture;
  /** Internal id chosen before the write; replaced by the persisted id. */
  matchId: string;
  /** True when an existing demo/API row should be updated instead of inserted. */
  isUpdate: boolean;
  homeTeamId: string;
  awayTeamId: string;
  leagueId: string;
  homeExternalId: string;
  awayExternalId: string;
}

/**
 * Kickoff drift that is still treated as the same fixture. Wider differences
 * are accepted only when exactly one demo match exists for the same teams and
 * league inside the loaded window; anything ambiguous is skipped instead of
 * creating a second row.
 */
const PAIR_MATCH_TOLERANCE_MS = 3 * 60 * 60 * 1_000;


function externalKey(externalId: string | null): string | null {
  return externalId ? `${FOOTBALL_PROVIDER}:${externalId}` : null;
}

function pairKey(leagueId: string, homeTeamId: string, awayTeamId: string): string {
  return `${leagueId}|${homeTeamId}|${awayTeamId}`;
}

/**
 * Chooses a demo match only when the pairing is unambiguous:
 * - same home/away teams and same league;
 * - one candidate in the loaded window is always treated as the same fixture
 *   (covers kickoff reschedules);
 * - with several candidates, exactly one must be within the kickoff tolerance.
 * Anything else is skipped and reported, never guessed.
 */
function selectPairMatch(
  candidates: MatchDbRow[] | undefined,
  kickoffMs: number,
): { match?: MatchDbRow; reason?: string } {
  if (!candidates || candidates.length === 0) return {};

  const scored = candidates
    .map((row) => ({ row, deltaMs: Math.abs(new Date(row.kickoff_at).getTime() - kickoffMs) }))
    .filter((item) => Number.isFinite(item.deltaMs))
    .sort((a, b) => a.deltaMs - b.deltaMs);

  if (scored.length === 0) return {};
  if (scored.length === 1) return { match: scored[0].row };

  const withinTolerance = scored.filter((item) => item.deltaMs <= PAIR_MATCH_TOLERANCE_MS);
  if (withinTolerance.length === 1) return { match: withinTolerance[0].row };

  return {
    reason: `ambiguous demo match: ${scored.length} candidates for the same teams and league`,
  };
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function isRateLimitError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string" &&
    (error as { code: string }).code.startsWith("RATE_LIMIT")
  );
}

function isOptionalLeagueError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  const code = (error as { code?: unknown }).code;
  return code === "API_PLAN" || code === "NOT_FOUND";
}

function isFatalApiError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) return false;
  const code = (error as { code?: unknown }).code;
  return code === "API_AUTH" || code === "API_ACCESS" || code === "CONFIG_MISSING_KEY";
}

function isRunLimitError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "RATE_LIMIT_RUN"
  );
}

function stopApiRequests(report: SyncReport, reason: string, hardLimit = false): void {
  if (hardLimit) report.requests.limitReached = true;
  if (!report.requests.stopped) {
    report.requests.stopped = true;
    report.warnings.push(reason);
  }
}

/**
 * Returns false (and records a single warning) once the run budget is spent.
 * All API calls in the sync flow must check this before touching the client.
 */
function hasRequestBudget(
  client: ApiFootballClient,
  report: SyncReport,
  maxRequests: number,
): boolean {
  if (report.requests.stopped) return false;
  if (client.usage.runRequestsUsed >= maxRequests) {
    stopApiRequests(
      report,
      `Request limit (${maxRequests}) reached; stopped further API-Football requests`,
      true,
    );
    return false;
  }
  return true;
}

function normalizeCode(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase();
}

function uniqueTeamId(base: string, apiId: number, taken: Set<string>): string {
  const slug = base || `team-${apiId}`;
  if (!taken.has(slug)) return slug;
  const candidate = `${slug}-${apiId}`;
  if (!taken.has(candidate)) return candidate;
  let index = 2;
  while (taken.has(`${candidate}-${index}`)) index += 1;
  return `${candidate}-${index}`;
}

function normalizeHalftime(
  halftimeHome: number | null,
  halftimeAway: number | null,
  homeScore: number | null,
  awayScore: number | null,
): { home: number | null; away: number | null } {
  if (halftimeHome === null && halftimeAway === null) return { home: null, away: null };
  if (halftimeHome === null || halftimeAway === null) return { home: null, away: null };
  if (halftimeHome < 0 || halftimeAway < 0) return { home: null, away: null };
  if (homeScore !== null && halftimeHome > homeScore) return { home: null, away: null };
  if (awayScore !== null && halftimeAway > awayScore) return { home: null, away: null };
  return { home: halftimeHome, away: halftimeAway };
}

function uniqueTeamCode(leagueId: string, base: string, maps: TeamMaps): string {
  const codes = maps.codesByLeague.get(leagueId) ?? new Set<string>();
  const normalizedBase = (base || "TBD").toUpperCase().slice(0, 8);
  if (!codes.has(normalizedBase)) {
    codes.add(normalizedBase);
    maps.codesByLeague.set(leagueId, codes);
    return normalizedBase;
  }

  let index = 2;
  while (codes.has(`${normalizedBase}${index}`)) index += 1;
  const code = `${normalizedBase}${index}`;
  codes.add(code);
  maps.codesByLeague.set(leagueId, codes);
  return code;
}

function buildFixtureMatchWrite(item: PreparedFixture): MatchWrite {
  const { fixture } = item;
  const kickoff = new Date(fixture.fixture.date);
  const status = mapFixtureStatus(fixture.fixture.status.short);
  const minute =
    status === "live" || status === "halftime" ? mapFixtureMinute(fixture.fixture.status.elapsed) : null;
  const halftime = normalizeHalftime(
    fixture.score.halftime.home,
    fixture.score.halftime.away,
    fixture.goals.home,
    fixture.goals.away,
  );

  return {
    id: item.matchId,
    leagueId: item.leagueId,
    homeTeamId: item.homeTeamId,
    awayTeamId: item.awayTeamId,
    status,
    minute,
    dateLabel: formatDateLabel(kickoff),
    timeLabel: formatTimeLabel(kickoff),
    kickoffAt: kickoff.toISOString(),
    venue: fixture.fixture.venue.name ?? "",
    homeScore: fixture.goals.home,
    awayScore: fixture.goals.away,
    halftimeHome: halftime.home,
    halftimeAway: halftime.away,
    externalId: String(fixture.fixture.id),
  };
}

interface FixtureVerificationRow {
  external_id: string | null;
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
}

function sameNullableNumber(actual: unknown, expected: number | null): boolean {
  if (expected === null) return actual === null || actual === undefined;
  return Number(actual) === expected;
}

function sameInstant(actual: Date | string, expectedIso: string): boolean {
  return new Date(actual).getTime() === new Date(expectedIso).getTime();
}

async function verifyFixturesPersisted(items: PreparedFixture[]): Promise<SyncBatchVerification> {
  const externalIds = items.map((item) => String(item.fixture.fixture.id));
  const rows = await queryRowsReadOnly<FixtureVerificationRow>(
    `SELECT external_id, league_id, home_team_id, away_team_id, status, minute,
            date_label, time_label, kickoff_at, venue, home_score, away_score,
            halftime_home_score, halftime_away_score
     FROM matches
     WHERE provider = $1 AND external_id = ANY($2::text[])`,
    [FOOTBALL_PROVIDER, externalIds],
  );
  const byExternalId = new Map(rows.map((row) => [String(row.external_id), row]));

  for (const item of items) {
    const expected = buildFixtureMatchWrite(item);
    const row = byExternalId.get(expected.externalId);
    if (!row) return "not_persisted";
    const matches =
      row.league_id === expected.leagueId &&
      row.home_team_id === expected.homeTeamId &&
      row.away_team_id === expected.awayTeamId &&
      row.status === expected.status &&
      sameNullableNumber(row.minute, expected.minute) &&
      row.date_label === expected.dateLabel &&
      row.time_label === expected.timeLabel &&
      sameInstant(row.kickoff_at, expected.kickoffAt) &&
      row.venue === expected.venue &&
      sameNullableNumber(row.home_score, expected.homeScore) &&
      sameNullableNumber(row.away_score, expected.awayScore) &&
      sameNullableNumber(row.halftime_home_score, expected.halftimeHome) &&
      sameNullableNumber(row.halftime_away_score, expected.halftimeAway);
    if (!matches) return "not_persisted";
  }

  return "persisted";
}

function statKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "_");
}

function readStat(map: Map<string, number | null>, ...keys: string[]): number | null {
  for (const key of keys) {
    const value = map.get(key);
    if (value !== undefined) return value;
  }
  return null;
}

function nullableInteger(value: number | null): number | null {
  return value === null ? null : Math.max(0, Math.round(value));
}

function clampShotsOnTarget(onTarget: number | null, shots: number | null): number | null {
  if (onTarget === null) return null;
  return shots === null ? onTarget : Math.min(onTarget, shots);
}

const REQUIRED_INDEXES = [
  "ux_leagues_provider_external_id",
  "ux_teams_provider_external_id",
  "ux_players_provider_external_id",
  "ux_matches_provider_external_id",
];

async function assertApiFootballSchema(): Promise<void> {
  const columns = await queryRowsReadOnly<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND (
         (table_name IN ('leagues', 'teams', 'players', 'matches') AND column_name IN ('provider', 'external_id'))
         OR (table_name = 'teams' AND column_name = 'logo_url')
       )`,
  );

  const expected = [
    "leagues.provider",
    "leagues.external_id",
    "teams.provider",
    "teams.external_id",
    "teams.logo_url",
    "players.provider",
    "players.external_id",
    "matches.provider",
    "matches.external_id",
  ];
  const present = new Set(columns.map((row) => `${row.table_name}.${row.column_name}`));
  const missingColumns = expected.filter((name) => !present.has(name));

  const indexes = await queryRowsReadOnly<{ indexname: string }>(
    `SELECT indexname FROM pg_indexes
     WHERE schemaname = 'public' AND indexname = ANY($1::text[])`,
    [REQUIRED_INDEXES],
  );
  const presentIndexes = new Set(indexes.map((row) => row.indexname));
  const missingIndexes = REQUIRED_INDEXES.filter((name) => !presentIndexes.has(name));

  if (missingColumns.length > 0 || missingIndexes.length > 0) {
    const details = [...missingColumns, ...missingIndexes].join(", ");
    throw new Error(
      `API-Football schema is not applied (${details}). Run the migration first: ` +
        "npm run db:apply -- database/migrations/20261214_add_external_ids_and_nullable_api_fields.sql --yes",
    );
  }
}

/**
 * Idempotent, manual-only sync. The server never calls this on boot and no
 * route invokes it; the CLI in src/cli is the only entry point.
 */
export async function syncFootballData(client: ApiFootballClient, options: SyncOptions = {}): Promise<SyncReport> {
  await assertApiFootballSchema();

  const seasonStartYear = options.seasonStartYear ?? currentSeasonStartYear();
  const season = seasonLabelFromStartYear(seasonStartYear);
  const today = new Date();
  const from = options.from ?? toIsoDate(addDays(today, -3));
  const to = options.to ?? toIsoDate(addDays(today, 10));
  const dryRun = options.dryRun ?? false;
  const maxFixtures = options.maxFixtures ?? 200;
  const maxRequests = options.maxRequests ?? 40;
  const batchSize = options.batchSize ?? 25;
  if (!Number.isFinite(maxRequests) || maxRequests <= 0) {
    throw new Error("maxRequests must be a positive integer");
  }
  if (!Number.isFinite(maxFixtures) || maxFixtures <= 0) {
    throw new Error("maxFixtures must be a positive integer");
  }
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 50) {
    throw new Error("batchSize must be an integer between 1 and 50");
  }
  const syncTracking = options.syncTracking !== false;
  const resumeRunId = options.resumeRunId;
  const resume = options.resume === true;
  if (!dryRun && syncTracking) {
    await verifySyncTrackingSchema();
  }
  const requestedLeagues = options.leagueIds?.length ? new Set(options.leagueIds) : null;
  client.beginRequestRun(maxRequests);

  const report: SyncReport = {
    provider: FOOTBALL_PROVIDER,
    season,
    dryRun,
    range: { from, to },
    leagues: { inserted: 0, updated: 0, skipped: 0 },
    teams: { inserted: 0, updated: 0, skipped: 0 },
    matches: { inserted: 0, updated: 0, skipped: 0 },
    stats: { inserted: 0, updated: 0, skipped: 0 },
    events: { inserted: 0, updated: 0, skipped: 0 },
    requests: {
      used: 0,
      limit: maxRequests,
      limitReached: false,
      stopped: false,
      dailyLimit: 0,
      remainingFromHeaders: null,
    },
    warnings: [],
    skippedFixtures: [],
  };

  const leagueRows = await queryRowsReadOnly<LeagueDbRow>(
    `SELECT id, name, short_name, code, country, country_code, season, color, secondary, accent, description,
            provider, external_id
     FROM leagues
     ORDER BY id`,
  );
  const leagueRefs = await ensureLeagues(
    client,
    leagueRows,
    seasonStartYear,
    requestedLeagues,
    maxRequests,
    dryRun,
    report,
  );
  const teams = await ensureTeams(
    client,
    leagueRows,
    leagueRefs,
    seasonStartYear,
    requestedLeagues,
    maxRequests,
    dryRun,
    report,
  );
  const fixtures = await ensureFixtures(
    client,
    leagueRefs,
    teams,
    seasonStartYear,
    from,
    to,
    maxFixtures,
    maxRequests,
    dryRun,
    report,
    {
      batchSize,
      resumeRunId,
      resume,
      syncTracking,
      runStore: options.runStore,
      leagueId: options.leagueIds?.length === 1 ? options.leagueIds[0] : null,
    },
  );

  if (fixtures.length > 0 && (options.includeStats || options.includeEvents)) {
    await syncMatchDetails(
      client,
      fixtures.map((item) => ({
        fixtureId: item.fixture.fixture.id,
        matchId: item.matchId,
        homeTeamId: item.homeTeamId,
        awayTeamId: item.awayTeamId,
        homeExternalId: item.homeExternalId,
        awayExternalId: item.awayExternalId,
      })),
      {
        includeStats: options.includeStats === true,
        includeEvents: options.includeEvents === true,
        maxRequests,
        dryRun,
      },
      report,
    );
  }

  report.requests = {
    used: client.usage.runRequestsUsed,
    limit: maxRequests,
    limitReached: report.requests.limitReached,
    stopped: report.requests.stopped,
    dailyLimit: client.usage.dailyLimit,
    remainingFromHeaders: client.usage.remainingFromHeaders,
  };

  return report;
}

async function ensureLeagues(
  client: ApiFootballClient,
  rows: LeagueDbRow[],
  seasonStartYear: number,
  requestedLeagues: Set<string> | null,
  maxRequests: number,
  dryRun: boolean,
  report: SyncReport,
): Promise<Map<string, LeagueRef>> {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const refs = new Map<string, LeagueRef>();

  for (const [dbId, apiId] of Object.entries(API_FOOTBALL_LEAGUES)) {
    if (requestedLeagues && !requestedLeagues.has(dbId)) continue;
    if (!hasRequestBudget(client, report, maxRequests)) break;

    let entry;
    try {
      const response = await client.getLeagues({ id: apiId, season: seasonStartYear });
      entry = response.response.find((item) => item.league.id === apiId) ?? response.response[0];
    } catch (error) {
      if (isRunLimitError(error)) {
        stopApiRequests(
          report,
          `Request limit (${maxRequests}) reached; stopped further API-Football requests`,
          true,
        );
        break;
      }
      if (isRateLimitError(error)) {
        stopApiRequests(report, `League ${dbId}: API-Football rate limit reached; stopped further requests`);
        break;
      }
      if (isOptionalLeagueError(error)) {
        report.leagues.skipped += 1;
        report.warnings.push(`League ${dbId}: not available on the current API plan`);
        continue;
      }
      throw error;
    }

    if (!entry) {
      report.leagues.skipped += 1;
      report.warnings.push(`League ${dbId}: API-Football returned no league for season ${seasonStartYear}`);
      continue;
    }

    const existing = byId.get(dbId);
    const name = existing?.name ?? entry.league.name;
    const colors = {
      color: existing?.color ?? DEFAULT_COLORS.color,
      secondary: existing?.secondary ?? DEFAULT_COLORS.secondary,
      accent: existing?.accent ?? DEFAULT_COLORS.accent,
    };

    if (existing) {
      if (!dryRun) {
        await queryOne(
          `UPDATE leagues
           SET provider = $1, external_id = $2
           WHERE id = $3
           RETURNING id`,
          [FOOTBALL_PROVIDER, String(apiId), dbId],
        );
      }
      report.leagues.updated += 1;
    } else {
      const code = (entry.league.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 3) || "LG").toUpperCase();
      const countryCode = (entry.country.code ?? entry.country.name.slice(0, 3)).toUpperCase().slice(0, 3);

      if (!dryRun) {
        await queryOne(
          `INSERT INTO leagues
             (id, name, short_name, code, country, country_code, season, color, secondary, accent, description, provider, external_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           ON CONFLICT (provider, external_id) DO UPDATE
             SET name = EXCLUDED.name
           RETURNING id`,
          [
            dbId,
            entry.league.name,
            entry.league.name,
            code,
            entry.country.name,
            countryCode,
            seasonLabelFromStartYear(seasonStartYear),
            colors.color,
            colors.secondary,
            colors.accent,
            "",
            FOOTBALL_PROVIDER,
            String(apiId),
          ],
        );
      }
      report.leagues.inserted += 1;
      byId.set(dbId, {
        id: dbId,
        name,
        short_name: name,
        code,
        country: entry.country.name,
        country_code: countryCode,
        season: seasonLabelFromStartYear(seasonStartYear),
        color: colors.color,
        secondary: colors.secondary,
        accent: colors.accent,
        description: "",
        provider: FOOTBALL_PROVIDER,
        external_id: String(apiId),
      });
    }

    refs.set(String(apiId), { dbId, apiId, name, ...colors });
  }

  return refs;
}

async function ensureTeams(
  client: ApiFootballClient,
  leagueRows: LeagueDbRow[],
  leagueRefs: Map<string, LeagueRef>,
  seasonStartYear: number,
  requestedLeagues: Set<string> | null,
  maxRequests: number,
  dryRun: boolean,
  report: SyncReport,
): Promise<TeamMaps> {
  const rows = await queryRowsReadOnly<TeamDbRow>(
    `SELECT id, name, short_name, code, league_id, external_id, provider, logo_url
     FROM teams
     ORDER BY id`,
  );

  const maps: TeamMaps = {
    byExternal: new Map(),
    byId: new Set(),
    byName: new Map(),
    byCode: new Map(),
    codesByLeague: new Map(),
  };

  for (const row of rows) {
    maps.byId.add(row.id);
    maps.byName.set(normalizeName(row.name), row.id);
    maps.byName.set(normalizeName(row.short_name), row.id);

    const key = externalKey(row.external_id);
    if (key && row.provider === FOOTBALL_PROVIDER) maps.byExternal.set(key, row.id);

    const code = normalizeCode(row.code);
    if (code) {
      maps.byCode.set(`${row.league_id}:${code}`, row.id);
      const codes = maps.codesByLeague.get(row.league_id) ?? new Set<string>();
      codes.add(code);
      maps.codesByLeague.set(row.league_id, codes);
    }
  }

  const leagueByDbId = new Map(leagueRows.map((row) => [row.id, row]));

  for (const ref of leagueRefs.values()) {
    if (requestedLeagues && !requestedLeagues.has(ref.dbId)) continue;
    if (!hasRequestBudget(client, report, maxRequests)) break;

    let entries;
    try {
      const response = await client.getTeams({ league: ref.apiId, season: seasonStartYear });
      entries = response.response;
    } catch (error) {
      if (isRunLimitError(error)) {
        stopApiRequests(
          report,
          `Request limit (${maxRequests}) reached; stopped further API-Football requests`,
          true,
        );
        break;
      }
      if (isRateLimitError(error)) {
        stopApiRequests(report, `Teams ${ref.dbId}: API-Football rate limit reached; stopped further requests`);
        break;
      }
      if (isOptionalLeagueError(error)) {
        report.warnings.push(`Teams ${ref.dbId}: not available on the current API plan`);
        continue;
      }
      throw error;
    }

    const leagueRow = leagueByDbId.get(ref.dbId);

    for (const entry of entries) {
      if (entry.team.national) {
        report.teams.skipped += 1;
        continue;
      }

      const externalId = String(entry.team.id);
      const key = externalKey(externalId)!;
      const normalized = normalizeName(entry.team.name);
      const code = normalizeCode(entry.team.code);
      const existingId =
        maps.byExternal.get(key) ??
        (code ? maps.byCode.get(`${ref.dbId}:${code}`) : undefined) ??
        maps.byName.get(normalized) ??
        TEAM_NAME_ALIASES[normalized];

      if (existingId && maps.byId.has(existingId)) {
        if (!dryRun) {
          await queryOne(
            `UPDATE teams
             SET provider = $1,
                 external_id = $2,
                 logo_url = CASE WHEN logo_url IS NULL THEN $4 ELSE logo_url END
             WHERE id = $3
             RETURNING id`,
            [FOOTBALL_PROVIDER, externalId, existingId, entry.team.logo],
          );
          await queryRows<{ team_id: string }>(
            `INSERT INTO team_leagues (team_id, league_id)
             VALUES ($1, $2)
             ON CONFLICT (team_id, league_id) DO NOTHING
             RETURNING team_id`,
            [existingId, ref.dbId],
          );
        }
        maps.byExternal.set(key, existingId);
        report.teams.updated += 1;
        continue;
      }

      const id = uniqueTeamId(slugify(entry.team.name), entry.team.id, maps.byId);
      const teamCode = uniqueTeamCode(ref.dbId, code || slugify(entry.team.name).slice(0, 3), maps);
      const founded =
        typeof entry.team.founded === "number" && entry.team.founded >= 1850 && entry.team.founded <= 2100
          ? entry.team.founded
          : null;

      let persistedId = id;

      if (!dryRun) {
        const inserted = await queryOne<{ id: string }>(
          `INSERT INTO teams
             (id, name, short_name, code, league_id, city, stadium, founded, coach, logo_url,
              primary_color, secondary_color, accent_color, form, provider, external_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
           ON CONFLICT (provider, external_id) DO UPDATE
             SET name = EXCLUDED.name
           RETURNING id`,
          [
            id,
            entry.team.name,
            entry.team.name,
            teamCode,
            ref.dbId,
            entry.venue?.city ?? "",
            entry.venue?.name ?? "",
            founded,
            "",
            entry.team.logo,
            leagueRow?.color ?? ref.color,
            leagueRow?.secondary ?? ref.secondary,
            leagueRow?.accent ?? ref.accent,
            [],
            FOOTBALL_PROVIDER,
            externalId,
          ],
        );
        if (inserted?.id) persistedId = inserted.id;
        await queryRows<{ team_id: string }>(
          `INSERT INTO team_leagues (team_id, league_id)
           VALUES ($1, $2)
           ON CONFLICT (team_id, league_id) DO NOTHING
           RETURNING team_id`,
          [persistedId, ref.dbId],
        );
      }

      maps.byId.add(persistedId);
      maps.byName.set(normalized, persistedId);
      maps.byExternal.set(key, persistedId);
      report.teams.inserted += 1;
    }
  }

  return maps;
}

async function ensureFixtures(
  client: ApiFootballClient,
  leagueRefs: Map<string, LeagueRef>,
  teams: TeamMaps,
  seasonStartYear: number,
  from: string,
  to: string,
  maxFixtures: number,
  maxRequests: number,
  dryRun: boolean,
  report: SyncReport,
  execution: {
    batchSize: number;
    resumeRunId?: string;
    resume: boolean;
    syncTracking: boolean;
    runStore?: SyncRunStore;
    leagueId: string | null;
  },
): Promise<PreparedFixture[]> {
  const existingMatches = await queryRowsReadOnly<MatchDbRow>(
    `SELECT id, external_id, provider, league_id, home_team_id, away_team_id, kickoff_at, featured
     FROM matches
     WHERE kickoff_at >= $1::timestamptz - interval '2 days'
       AND kickoff_at <= $2::timestamptz + interval '2 days'`,
    [`${from}T00:00:00Z`, `${to}T23:59:59Z`],
  );

  const matchByExternal = new Map<string, MatchDbRow>();
  const matchByPair = new Map<string, MatchDbRow[]>();

  for (const row of existingMatches) {
    const key = externalKey(row.external_id);
    if (key && row.provider === FOOTBALL_PROVIDER) {
      matchByExternal.set(key, row);
      continue;
    }
    // Never pair against a row that already belongs to a provider fixture.
    if (row.external_id) continue;
    const rowPairKey = pairKey(row.league_id, row.home_team_id, row.away_team_id);
    const bucket = matchByPair.get(rowPairKey);
    if (bucket) bucket.push(row);
    else matchByPair.set(rowPairKey, [row]);
  }

  const prepared: PreparedFixture[] = [];
  const seenFixtures = new Set<number>();
  const fixtureLimitMessage = `Match limit (${maxFixtures}) reached; remaining fixtures were not imported`;
  const noteFixtureLimit = (): void => {
    if (!report.warnings.includes(fixtureLimitMessage)) report.warnings.push(fixtureLimitMessage);
  };

  outer: for (const ref of leagueRefs.values()) {
    if (!hasRequestBudget(client, report, maxRequests)) break;
    let page = 1;
    let totalPages = 1;

    do {
      if (prepared.length >= maxFixtures) {
        noteFixtureLimit();
        break outer;
      }
      if (!hasRequestBudget(client, report, maxRequests)) break outer;

      let response;
      try {
        response = await client.getFixtures({
          league: ref.apiId,
          season: seasonStartYear,
          from,
          to,
          timezone: "UTC",
          page,
        });
      } catch (error) {
        if (isRunLimitError(error)) {
          stopApiRequests(
            report,
            `Request limit (${maxRequests}) reached; stopped further API-Football requests`,
            true,
          );
          break outer;
        }
        if (isRateLimitError(error)) {
          stopApiRequests(report, `Matches ${ref.dbId}: API-Football rate limit reached; stopped further requests`);
          break outer;
        }
        if (isOptionalLeagueError(error)) {
          report.warnings.push(`Matches ${ref.dbId}: not available on the current API plan`);
          break;
        }
        throw error;
      }

      totalPages = response.paging?.total ?? 1;

      for (const fixture of response.response) {
        if (seenFixtures.has(fixture.fixture.id)) continue;
        if (prepared.length >= maxFixtures) {
          noteFixtureLimit();
          break outer;
        }

        const leagueRef = leagueRefs.get(String(fixture.league.id));
        if (!leagueRef) continue;

        const homeTeamId = teams.byExternal.get(`${FOOTBALL_PROVIDER}:${fixture.teams.home.id}`);
        const awayTeamId = teams.byExternal.get(`${FOOTBALL_PROVIDER}:${fixture.teams.away.id}`);

        if (!homeTeamId || !awayTeamId) {
          report.matches.skipped += 1;
          report.skippedFixtures.push({
            fixtureId: fixture.fixture.id,
            reason: !homeTeamId ? "home team is not synced" : "away team is not synced",
          });
          continue;
        }

        const kickoff = new Date(fixture.fixture.date);
        if (Number.isNaN(kickoff.getTime())) {
          report.matches.skipped += 1;
          report.skippedFixtures.push({ fixtureId: fixture.fixture.id, reason: "invalid kickoff date" });
          continue;
        }

        const externalMatch = matchByExternal.get(`${FOOTBALL_PROVIDER}:${fixture.fixture.id}`);
        const pair = externalMatch
          ? {}
          : selectPairMatch(
              matchByPair.get(pairKey(leagueRef.dbId, homeTeamId, awayTeamId)),
              kickoff.getTime(),
            );

        if (pair.reason) {
          report.matches.skipped += 1;
          report.skippedFixtures.push({ fixtureId: fixture.fixture.id, reason: pair.reason });
          continue;
        }

        const matched = externalMatch ?? pair.match;
        prepared.push({
          fixture,
          matchId: matched?.id ?? `api-${fixture.fixture.id}`,
          isUpdate: Boolean(matched),
          homeTeamId,
          awayTeamId,
          leagueId: leagueRef.dbId,
          homeExternalId: String(fixture.teams.home.id),
          awayExternalId: String(fixture.teams.away.id),
        });
        seenFixtures.add(fixture.fixture.id);
      }

      page += 1;
    } while (page <= totalPages);
  }

  if (prepared.length === 0) {
    if (report.skippedFixtures.length > 0) {
      report.warnings.push(
        `${report.skippedFixtures.length} fixture(s) were skipped; run the teams sync first or check provider data`,
      );
    }
    if (!dryRun && execution.syncTracking) {
      const emptyRun = await runSyncBatches({
        provider: FOOTBALL_PROVIDER,
        syncType: "fixtures",
        season: seasonLabelFromStartYear(seasonStartYear),
        leagueId: execution.leagueId,
        batches: [] as Array<SyncBatch<PreparedFixture>>,
        executor: {
          execute: async () => ({}),
          verify: async () => "unknown" as const,
        },
        store: execution.runStore,
        runId: execution.resumeRunId,
        resume: execution.resume,
      });
      report.runId = emptyRun.run.id;
      report.resumed = Boolean(execution.resumeRunId || execution.resume);
      report.skippedBatches = 0;
    }
    return prepared;
  }

  // A fixture may already be linked by external id but sit outside the kickoff
  // window. Resolve those links before reporting/writing so a repeat import
  // updates the original internal id instead of attempting a second row.
  const fixtureExternalIds = prepared.map((item) => String(item.fixture.fixture.id));
  const linkedRows = await queryRowsReadOnly<MatchDbRow>(
    `SELECT id, external_id, provider, league_id, home_team_id, away_team_id, kickoff_at, featured
     FROM matches
     WHERE provider = $1 AND external_id = ANY($2::text[])`,
    [FOOTBALL_PROVIDER, fixtureExternalIds],
  );
  const linkedById = new Map(linkedRows.map((row) => [String(row.external_id), row]));
  for (const item of prepared) {
    const linked = linkedById.get(String(item.fixture.fixture.id));
    if (!linked) continue;
    item.matchId = linked.id;
    item.isUpdate = true;
    matchByExternal.set(`${FOOTBALL_PROVIDER}:${linked.external_id}`, linked);
  }

  if (dryRun) {
    for (const item of prepared) {
      if (item.isUpdate) report.matches.updated += 1;
      else report.matches.inserted += 1;
    }
    report.warnings.push("Dry run: no database rows were written");
  } else {
    const preparedByExternalId = new Map(
      prepared.map((item) => [String(item.fixture.fixture.id), item]),
    );
    const applyBatchResult = (result: unknown) => {
      if (!result || typeof result !== "object") return;
      const summary = result as {
        inserted?: unknown;
        updated?: unknown;
        matchIds?: Record<string, unknown>;
      };
      const inserted = Number(summary.inserted);
      const updated = Number(summary.updated);
      if (Number.isFinite(inserted) && inserted > 0) report.matches.inserted += inserted;
      if (Number.isFinite(updated) && updated > 0) report.matches.updated += updated;
      if (summary.matchIds && typeof summary.matchIds === "object") {
        for (const [externalId, id] of Object.entries(summary.matchIds)) {
          const item = preparedByExternalId.get(externalId);
          if (item && typeof id === "string") item.matchId = id;
        }
      }
    };

    const executor: SyncBatchExecutor<PreparedFixture> = {
      execute: async (batch, db) => {
        let inserted = 0;
        let updated = 0;
        const matchIds: Record<string, string> = {};
        for (const item of batch.items) {
          const write = buildFixtureMatchWrite(item);
          const result = await upsertMatch(db, write);
          if (result.inserted) inserted += 1;
          else updated += 1;
          matchIds[write.externalId] = result.id;
        }
        return {
          succeeded: batch.items.length,
          result: { inserted, updated, matchIds },
        };
      },
      verify: async (batch) => verifyFixturesPersisted(batch.items),
    };

    const batches = buildSyncBatches({
      items: prepared,
      batchSize: execution.batchSize,
      entityType: "fixtures",
      entityId: (item) => String(item.fixture.fixture.id),
      leagueId: execution.leagueId,
    });

    if (execution.syncTracking) {
      const runResult = await runSyncBatches({
        provider: FOOTBALL_PROVIDER,
        syncType: "fixtures",
        season: seasonLabelFromStartYear(seasonStartYear),
        leagueId: execution.leagueId,
        batches,
        executor,
        store: execution.runStore,
        runId: execution.resumeRunId,
        resume: execution.resume,
      });
      for (const summary of runResult.summaries) {
        applyBatchResult(summary.result);
      }
      report.runId = runResult.run.id;
      report.resumed = Boolean(execution.resumeRunId || execution.resume);
      report.skippedBatches = runResult.skippedBatches;
    } else {
      // Legacy path for isolated mock scripts without sync tracking tables.
      for (const batch of batches) {
        const outcome = await withTransaction(async (db) => executor.execute(batch, db));
        applyBatchResult(outcome.result);
      }
    }
  }

  if (report.skippedFixtures.length > 0) {
    report.warnings.push(
      `${report.skippedFixtures.length} fixture(s) were skipped; run the teams sync first or check provider data`,
    );
  }

  return prepared;
}

interface MatchWrite {
  id: string;
  leagueId: string;
  homeTeamId: string;
  awayTeamId: string;
  status: ReturnType<typeof mapFixtureStatus>;
  minute: number | null;
  dateLabel: string;
  timeLabel: string;
  kickoffAt: string;
  venue: string;
  homeScore: number | null;
  awayScore: number | null;
  halftimeHome: number | null;
  halftimeAway: number | null;
  externalId: string;
}

interface UpsertMatchResult {
  id: string;
  inserted: boolean;
}

const MATCH_UPDATE_SET = `league_id = $2,
       home_team_id = $3,
       away_team_id = $4,
       status = $5,
       minute = $6,
       date_label = $7,
       time_label = $8,
       kickoff_at = $9,
       venue = $10,
       home_score = $11,
       away_score = $12,
       halftime_home_score = $13,
       halftime_away_score = $14,
       provider = $15,
       external_id = $16`;

function matchWriteValues(match: MatchWrite, id: string = match.id): unknown[] {
  return [
    id,
    match.leagueId,
    match.homeTeamId,
    match.awayTeamId,
    match.status,
    match.minute,
    match.dateLabel,
    match.timeLabel,
    match.kickoffAt,
    match.venue,
    match.homeScore,
    match.awayScore,
    match.halftimeHome,
    match.halftimeAway,
    FOOTBALL_PROVIDER,
    match.externalId,
  ];
}

/**
 * Idempotent match write. The provider link is checked before the primary key
 * so a demo row keeps its internal id, while a row found outside the kickoff
 * window is still updated through (provider, external_id). The final INSERT
 * keeps an ON CONFLICT clause as a race-safety net for repeated/parallel runs.
 */
async function upsertMatch(db: PoolClient, match: MatchWrite): Promise<UpsertMatchResult> {
  const existingExternal = await db.query<{ id: string }>(
    `SELECT id FROM matches WHERE provider = $1 AND external_id = $2 FOR UPDATE`,
    [FOOTBALL_PROVIDER, match.externalId],
  );
  if (existingExternal.rows[0]) {
    const id = existingExternal.rows[0].id;
    await db.query(`UPDATE matches SET ${MATCH_UPDATE_SET} WHERE id = $1`, matchWriteValues(match, id));
    return { id, inserted: false };
  }

  const existingById = await db.query<{ external_id: string | null }>(
    `SELECT external_id FROM matches WHERE id = $1 FOR UPDATE`,
    [match.id],
  );
  if (existingById.rows[0]) {
    if (existingById.rows[0].external_id) {
      throw new Error(
        `Cannot import fixture ${match.externalId}: internal match id "${match.id}" is already linked ` +
          `to external id "${existingById.rows[0].external_id}"`,
      );
    }
    await db.query(`UPDATE matches SET ${MATCH_UPDATE_SET} WHERE id = $1`, matchWriteValues(match));
    return { id: match.id, inserted: false };
  }

  const inserted = await db.query<{ id: string }>(
    `INSERT INTO matches
       (id, league_id, home_team_id, away_team_id, status, minute, date_label, time_label, kickoff_at,
        venue, home_score, away_score, halftime_home_score, halftime_away_score, featured, provider, external_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, FALSE, $15, $16)
     ON CONFLICT (provider, external_id) DO UPDATE SET
       ${MATCH_UPDATE_SET.replace(/\n\s+/g, "\n       ")}
     RETURNING id`,
    matchWriteValues(match),
  );

  const id = inserted.rows[0]?.id;
  if (!id) {
    throw new Error(`Failed to persist fixture ${match.externalId}`);
  }
  return { id, inserted: id === match.id };
}

export interface MatchDetailsOptions {
  includeStats: boolean;
  includeEvents: boolean;
  maxRequests: number;
  dryRun: boolean;
}

/**
 * Fetches optional per-fixture details (statistics and timeline events).
 * Kept separate from the fixture upsert so a normal sync uses only a few
 * requests; details require an explicit opt-in.
 */
export async function syncMatchDetails(
  client: ApiFootballClient,
  fixtures: Array<{
    fixtureId: number;
    matchId: string;
    homeTeamId: string;
    awayTeamId: string;
    homeExternalId: string;
    awayExternalId: string;
  }>,
  options: MatchDetailsOptions,
  report: SyncReport,
): Promise<void> {
  for (const item of fixtures) {
    if (options.includeStats) {
      if (!hasRequestBudget(client, report, options.maxRequests)) return;

      let statsResponse: ApiFootballEnvelope<ApiFootballFixtureStatistics> | null = null;
      try {
        statsResponse = await client.getFixtureStatistics(item.fixtureId);
      } catch (error) {
        if (isFatalApiError(error)) throw error;
        if (isRunLimitError(error)) {
          stopApiRequests(
            report,
            `Request limit (${options.maxRequests}) reached; stopped further API-Football requests`,
            true,
          );
          return;
        }
        if (isRateLimitError(error)) {
          stopApiRequests(report, "Statistics: API-Football rate limit reached; stopped further requests");
          return;
        }
        report.stats.skipped += 1;
        report.warnings.push(`Statistics for fixture ${item.fixtureId} were not available`);
      }

      if (statsResponse) {
        const home = statsResponse.response.find((entry) => String(entry.team.id) === item.homeExternalId);
        const away = statsResponse.response.find((entry) => String(entry.team.id) === item.awayExternalId);

        if (home && away) {
          const row = buildStatsRow(home.statistics, away.statistics);
          if (!options.dryRun) {
            try {
              await upsertMatchStats(item.matchId, row);
            } catch (error) {
              throw new Error(
                `Database error while writing statistics for fixture ${item.fixtureId}: ` +
                  `${error instanceof Error ? error.message : String(error)}`,
                { cause: error },
              );
            }
          }
          report.stats.inserted += 1;
        } else {
          report.stats.skipped += 1;
        }
      }
    }

    if (options.includeEvents) {
      if (!hasRequestBudget(client, report, options.maxRequests)) return;

      let eventsResponse: ApiFootballEnvelope<ApiFootballFixtureEvent> | null = null;
      try {
        eventsResponse = await client.getFixtureEvents(item.fixtureId);
      } catch (error) {
        if (isFatalApiError(error)) throw error;
        if (isRunLimitError(error)) {
          stopApiRequests(
            report,
            `Request limit (${options.maxRequests}) reached; stopped further API-Football requests`,
            true,
          );
          return;
        }
        if (isRateLimitError(error)) {
          stopApiRequests(report, "Events: API-Football rate limit reached; stopped further requests");
          return;
        }
        report.events.skipped += 1;
        report.warnings.push(`Events for fixture ${item.fixtureId} were not available`);
      }

      if (eventsResponse) {
        const teamIdByExternal = new Map([
          [item.homeExternalId, item.homeTeamId],
          [item.awayExternalId, item.awayTeamId],
        ]);
        const rows = buildEventRows(item.matchId, eventsResponse.response, teamIdByExternal);
        if (!options.dryRun) {
          try {
            await replaceApiEvents(item.matchId, rows);
          } catch (error) {
            throw new Error(
              `Database error while writing events for fixture ${item.fixtureId}: ` +
                `${error instanceof Error ? error.message : String(error)}`,
              { cause: error },
            );
          }
        }
        report.events.inserted += rows.length;
      }
    }
  }
}

interface MatchStatsWrite {
  possessionHome: number | null;
  possessionAway: number | null;
  shotsHome: number | null;
  shotsAway: number | null;
  shotsOnTargetHome: number | null;
  shotsOnTargetAway: number | null;
  cornersHome: number | null;
  cornersAway: number | null;
  foulsHome: number | null;
  foulsAway: number | null;
  offsidesHome: number | null;
  offsidesAway: number | null;
  yellowCardsHome: number | null;
  yellowCardsAway: number | null;
  redCardsHome: number | null;
  redCardsAway: number | null;
  xgHome: number | null;
  xgAway: number | null;
}

function buildStatsRow(
  homeStatistics: Array<{ type: string; value: string | number | null }>,
  awayStatistics: Array<{ type: string; value: string | number | null }>,
): MatchStatsWrite {
  const home = new Map<string, number | null>();
  const away = new Map<string, number | null>();

  for (const item of homeStatistics) home.set(statKey(item.type), parseStatValue(item.value));
  for (const item of awayStatistics) away.set(statKey(item.type), parseStatValue(item.value));

  let possessionHome = nullableInteger(readStat(home, "ball_possession", "possession"));
  let possessionAway = nullableInteger(readStat(away, "ball_possession", "possession"));

  if (possessionHome === null || possessionAway === null || (possessionHome === 0 && possessionAway === 0)) {
    possessionHome = null;
    possessionAway = null;
  } else {
    possessionHome = Math.max(0, Math.min(100, possessionHome));
    possessionAway = 100 - possessionHome;
  }

  const shotsHome = nullableInteger(readStat(home, "total_shots", "shots"));
  const shotsAway = nullableInteger(readStat(away, "total_shots", "shots"));
  const shotsOnTargetHome = clampShotsOnTarget(
    nullableInteger(readStat(home, "shots_on_goal", "shots_on_target")),
    shotsHome,
  );
  const shotsOnTargetAway = clampShotsOnTarget(
    nullableInteger(readStat(away, "shots_on_goal", "shots_on_target")),
    shotsAway,
  );

  const xgHome = roundTo(readStat(home, "expected_goals", "xg"), 2);
  const xgAway = roundTo(readStat(away, "expected_goals", "xg"), 2);

  return {
    possessionHome,
    possessionAway,
    shotsHome,
    shotsAway,
    shotsOnTargetHome,
    shotsOnTargetAway,
    cornersHome: nullableInteger(readStat(home, "corner_kicks", "corners")),
    cornersAway: nullableInteger(readStat(away, "corner_kicks", "corners")),
    foulsHome: nullableInteger(readStat(home, "fouls")),
    foulsAway: nullableInteger(readStat(away, "fouls")),
    offsidesHome: nullableInteger(readStat(home, "offsides")),
    offsidesAway: nullableInteger(readStat(away, "offsides")),
    yellowCardsHome: nullableInteger(readStat(home, "yellow_cards")),
    yellowCardsAway: nullableInteger(readStat(away, "yellow_cards")),
    redCardsHome: nullableInteger(readStat(home, "red_cards")),
    redCardsAway: nullableInteger(readStat(away, "red_cards")),
    xgHome: xgHome === null ? null : Math.min(99.99, Math.max(0, xgHome)),
    xgAway: xgAway === null ? null : Math.min(99.99, Math.max(0, xgAway)),
  };
}

async function upsertMatchStats(matchId: string, row: MatchStatsWrite): Promise<void> {
  await queryOne(
    `INSERT INTO match_stats
       (match_id, possession_home, possession_away, shots_home, shots_away, shots_on_target_home,
        shots_on_target_away, corners_home, corners_away, fouls_home, fouls_away, offsides_home,
        offsides_away, yellow_cards_home, yellow_cards_away, red_cards_home, red_cards_away, xg_home, xg_away)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
     ON CONFLICT (match_id) DO UPDATE SET
       possession_home = EXCLUDED.possession_home,
       possession_away = EXCLUDED.possession_away,
       shots_home = EXCLUDED.shots_home,
       shots_away = EXCLUDED.shots_away,
       shots_on_target_home = EXCLUDED.shots_on_target_home,
       shots_on_target_away = EXCLUDED.shots_on_target_away,
       corners_home = EXCLUDED.corners_home,
       corners_away = EXCLUDED.corners_away,
       fouls_home = EXCLUDED.fouls_home,
       fouls_away = EXCLUDED.fouls_away,
       offsides_home = EXCLUDED.offsides_home,
       offsides_away = EXCLUDED.offsides_away,
       yellow_cards_home = EXCLUDED.yellow_cards_home,
       yellow_cards_away = EXCLUDED.yellow_cards_away,
       red_cards_home = EXCLUDED.red_cards_home,
       red_cards_away = EXCLUDED.red_cards_away,
       xg_home = EXCLUDED.xg_home,
       xg_away = EXCLUDED.xg_away
     RETURNING match_id`,
    [
      matchId,
      row.possessionHome,
      row.possessionAway,
      row.shotsHome,
      row.shotsAway,
      row.shotsOnTargetHome,
      row.shotsOnTargetAway,
      row.cornersHome,
      row.cornersAway,
      row.foulsHome,
      row.foulsAway,
      row.offsidesHome,
      row.offsidesAway,
      row.yellowCardsHome,
      row.yellowCardsAway,
      row.redCardsHome,
      row.redCardsAway,
      row.xgHome,
      row.xgAway,
    ],
  );
}

interface EventWrite {
  id: string;
  minute: number;
  type: string;
  teamId: string;
  player: string;
  detail: string | null;
  sortOrder: number;
}

function buildEventRows(
  matchId: string,
  events: Array<{
    time: { elapsed: number | null; extra: number | null };
    team: { id: number };
    player: { name: string | null };
    type: string;
    detail: string;
    comments: string | null;
  }>,
  teamIdByExternal: Map<string, string>,
): EventWrite[] {
  const rows: EventWrite[] = [];

  events.forEach((event, index) => {
    const type = mapEventType(event.type, event.detail);
    if (!type) return;

    const teamId = teamIdByExternal.get(String(event.team.id));
    if (!teamId) return;

    const detailParts = [event.detail, event.comments].filter(
      (part): part is string => typeof part === "string" && part.trim().length > 0,
    );

    rows.push({
      // The api- prefix makes provider events distinguishable from demo events
      // and lets replaceApiEvents clean them up safely.
      id: `api-${matchId}-event-${index}`,
      minute: Math.max(0, Math.min(130, event.time.elapsed ?? 0)),
      type,
      teamId,
      player: event.player.name?.trim() || "Unknown",
      detail: detailParts.length > 0 ? detailParts.join(" - ") : null,
      sortOrder: index,
    });
  });

  return rows;
}

async function replaceApiEvents(matchId: string, rows: EventWrite[]): Promise<void> {
  await withTransaction(async (db) => {
    await db.query(`DELETE FROM match_events WHERE match_id = $1 AND id LIKE 'api-%'`, [matchId]);

    for (const row of rows) {
      await db.query(
        `INSERT INTO match_events (id, match_id, minute, type, team_id, player_name, detail, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET
           minute = EXCLUDED.minute,
           type = EXCLUDED.type,
           team_id = EXCLUDED.team_id,
           player_name = EXCLUDED.player_name,
           detail = EXCLUDED.detail,
           sort_order = EXCLUDED.sort_order`,
        [row.id, matchId, row.minute, row.type, row.teamId, row.player, row.detail, row.sortOrder],
      );
    }
  });
}
