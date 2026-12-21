import type { PoolClient } from "pg";
import { pool } from "../config/db";
import { queryRows, queryRowsReadOnly, type QueryExecutor } from "../db/query";
import { withTransaction } from "../db/transaction";
import { PitchApiClient } from "../providers/pitchApi/client";
import type { PitchApiLeague, PitchApiMatch } from "../providers/pitchApi/types";
import {
  buildSyncBatches,
  runSyncBatches,
  type SyncBatchExecutor,
  type SyncBatchVerification,
} from "./syncBatchRunner";
import { verifySyncTrackingSchema, type SyncRunStore } from "./syncRunService";

type DbLeague = {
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
};

type DbTeam = { id: string; name: string; external_id: string | null; provider: string | null };

const TARGET_LEAGUES = [
  {
    id: "premier-league",
    aliases: ["premier league", "english premier league"],
    countryCode: "ENG",
  },
  {
    id: "la-liga",
    aliases: ["la liga", "laliga", "spanish la liga"],
    countryCode: "ESP",
  },
  {
    id: "serie-a",
    aliases: ["serie a", "italian serie a"],
    countryCode: "ITA",
  },
  {
    id: "bundesliga",
    aliases: ["bundesliga", "german bundesliga"],
    countryCode: "GER",
  },
  {
    id: "ligue-1",
    aliases: ["ligue 1", "ligue one", "french ligue 1"],
    countryCode: "FRA",
  },
  {
    id: "champions-league",
    aliases: ["uefa champions league", "champions league"],
    countryCode: "INT-2",
  },
] as const;

const PROVIDER = "pitchapi";

/**
 * Explicit PitchAPI team id -> FOOTLY internal team id overrides.
 *
 * Some clubs are named differently in PitchAPI ("Inter" vs "Inter Milan",
 * "Bayern München" vs "Bayern Munich", ...), so the normalized-name fallback
 * would create a duplicate `pitch-*` team and orphan the existing FOOTLY id.
 * These ids are matched before the name fallback and keep the internal ids
 * stable for matches, favorites and team pages.
 */
export const PITCHAPI_TEAM_OVERRIDES: Readonly<Record<string, string>> = Object.freeze({
  t_3CPHHF: "inter",
  t_1DYf1D: "ac-milan",
  t_0RhqmW: "roma",
  t_1cpjqO: "bayern",
  t_2s2eyG: "marseille",
  t_13gLEF: "monaco",
  t_0tnX1I: "lille",
  t_0xMlRV: "lyon",
  t_0QUJ2Y: "nice",
});

function normalize(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function seasonForDb(season: string): string {
  const match = season.match(/^(\d{4})\/(\d{4})$/);
  return match ? `${match[1]}/${match[2].slice(2)}` : season;
}

function slug(value: string): string {
  return normalize(value).replace(/\s+/g, "-") || "team";
}

function teamCode(value: string): string {
  const words = normalize(value).split(" ").filter(Boolean);
  const code = words.length > 1 ? words.map((word) => word[0]).join("") : (words[0] ?? "tm").slice(0, 3);
  return code.toUpperCase().slice(0, 5) || "TM";
}

function safeScore(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function mapStatus(status: string): "live" | "halftime" | "finished" | "scheduled" {
  const value = status.toLowerCase().replace(/[\s-]+/g, "_");
  if (["finished", "ft", "full_time", "after_extra_time", "after_penalties"].includes(value)) return "finished";
  if (["halftime", "half_time", "ht", "break"].includes(value)) return "halftime";
  if (["live", "in_progress", "inprogress", "1h", "2h", "extra_time"].includes(value)) return "live";
  if (["not_started", "notstarted", "scheduled", "ns", "tbd"].includes(value)) return "scheduled";
  return "scheduled";
}

function dateLabel(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime())
    ? date
    : new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(parsed);
}

function timeLabel(kickoff: Date): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(kickoff);
}

export interface LeagueTarget {
  id: string;
  aliases: readonly string[];
  countryCode: string;
}

export function matchLeague(
  catalog: PitchApiLeague[],
  target: LeagueTarget,
): PitchApiLeague | undefined {
  const aliases = new Set(target.aliases.map(normalize));

  const candidates = catalog.filter((league) =>
    aliases.has(normalize(league.name)),
  );

  const scoped = candidates.filter(
    (league) =>
      String(league.country_code ?? "").toUpperCase() === target.countryCode,
  );

  if (scoped.length > 1) {
    const matches = scoped
      .map((league) => `${league.id} ("${league.name}", ${String(league.country_code ?? "?")})`)
      .join(", ");
    throw new Error(
      `PitchAPI catalogue has multiple leagues matching FOOTLY league "${target.id}" (${target.countryCode}): ${matches}. ` +
        "Refusing to pick the first match; add an explicit league mapping.",
    );
  }

  return scoped[0];
}


/**
 * Existing FOOTLY logos (e.g. Supabase Storage / football-data URLs) must not
 * be replaced by PitchAPI CDN URLs. A logo is only filled when it is missing.
 */
const LOGO_FILL_SQL = (param: number) =>
  `logo_url = CASE WHEN logo_url IS NULL OR btrim(logo_url) = '' THEN NULLIF($${param}, '') ELSE logo_url END`;

export async function ensureTeam(
  db: PoolClient,
  leagueId: string,
  providerTeamId: string,
  name: string,
  imageUrl?: string | null,
): Promise<string> {
  const linkTeamToLeague = async (teamId: string) => {
    await db.query(
      `INSERT INTO team_leagues (team_id, league_id)
       VALUES ($1, $2)
       ON CONFLICT (team_id, league_id) DO NOTHING`,
      [teamId, leagueId],
    );
  };

  const linkExistingTeam = async (existing: DbTeam) => {
    if (existing.provider && existing.provider !== PROVIDER) {
      throw new Error(
        `Team "${name}" is already linked to provider "${existing.provider}"`,
      );
    }

    if (existing.external_id && existing.external_id !== providerTeamId) {
      throw new Error(
        `Team "${name}" is already linked to another external ID`,
      );
    }

    await db.query(
      `UPDATE teams
       SET provider = $1,
           external_id = $2,
           ${LOGO_FILL_SQL(3)}
       WHERE id = $4`,
      [PROVIDER, providerTeamId, imageUrl ?? "", existing.id],
    );

    await linkTeamToLeague(existing.id);
  };

  const byExternal = await db.query<DbTeam>(
    `SELECT id, name, external_id, provider
     FROM teams
     WHERE provider = $1 AND external_id = $2
     LIMIT 1 FOR UPDATE`,
    [PROVIDER, providerTeamId],
  );

  if (byExternal.rows[0]) {
    const teamId = byExternal.rows[0].id;

    await db.query(
      `UPDATE teams
       SET ${LOGO_FILL_SQL(1)}
       WHERE id = $2`,
      [imageUrl ?? "", teamId],
    );

    await linkTeamToLeague(teamId);
    return teamId;
  }

  // Explicit PitchAPI id -> FOOTLY internal id mapping runs before any name
  // match, so clubs whose names differ between providers keep their internal
  // FOOTLY id instead of being duplicated as `pitch-*`.
  const overrideTeamId = PITCHAPI_TEAM_OVERRIDES[providerTeamId];
  if (overrideTeamId) {
    const override = await db.query<DbTeam>(
      `SELECT id, name, external_id, provider
       FROM teams
       WHERE id = $1
       LIMIT 1 FOR UPDATE`,
      [overrideTeamId],
    );

    if (!override.rows[0]) {
      throw new Error(
        `FOOTLY team "${overrideTeamId}" mapped from PitchAPI team "${name}" (${providerTeamId}) was not found`,
      );
    }

    await linkExistingTeam(override.rows[0]);
    return override.rows[0].id;
  }

  const byName = await db.query<DbTeam>(
  `SELECT t.id, t.name, t.external_id, t.provider
   FROM teams t
   LEFT JOIN team_leagues tl
     ON tl.team_id = t.id
     AND tl.league_id = $1
   WHERE lower(regexp_replace(t.name, '[^a-zA-Z0-9]+', '', 'g')) =
         lower(regexp_replace($2, '[^a-zA-Z0-9]+', '', 'g'))
   ORDER BY CASE
     WHEN t.league_id = $1 OR tl.team_id IS NOT NULL THEN 0
     ELSE 1
   END
   LIMIT 1
   FOR UPDATE OF t`,
  [leagueId, name],
);


  if (byName.rows[0]) {
    await linkExistingTeam(byName.rows[0]);
    return byName.rows[0].id;
  }

  const baseId = `pitch-${slug(name)}`;
  let id = baseId;
  let suffix = 2;

  while ((await db.query(
    `SELECT 1 FROM teams WHERE id = $1`,
    [id],
  )).rowCount) {
    id = `${baseId}-${suffix++}`;
  }

  const baseCode = teamCode(name);
  let code = baseCode;
  let codeSuffix = 2;

  while ((await db.query(
    `SELECT 1 FROM teams WHERE league_id = $1 AND code = $2`,
    [leagueId, code],
  )).rowCount) {
    code = `${baseCode.slice(0, 3)}${codeSuffix++}`;
  }

  await db.query(
    `INSERT INTO teams
      (id, name, short_name, code, league_id, city, stadium, founded, coach, logo_url,
       primary_color, secondary_color, accent_color, form, provider, external_id)
     VALUES ($1, $2, $2, $3, $4, '', '', NULL, '', $5, '#263449', '#111827', '#38bdf8',
       ARRAY[]::text[], $6, $7)`,
    [id, name, code, leagueId, imageUrl ?? null, PROVIDER, providerTeamId],
  );

  await linkTeamToLeague(id);
  return id;
}

export interface PitchMatchWriteValues {
  externalId: string;
  leagueId: string;
  homeTeamId: string;
  awayTeamId: string;
  status: ReturnType<typeof mapStatus>;
  homeScore: number | null;
  awayScore: number | null;
  kickoffAt: string;
  dateLabel: string;
  timeLabel: string;
  provider: typeof PROVIDER;
}

/**
 * Single source of truth for the match fields written by writeMatch and
 * compared by verifyPitchApiMatchesPersisted.
 */
export function buildPitchMatchWriteValues(
  leagueId: string,
  match: PitchApiMatch,
  homeTeamId: string,
  awayTeamId: string,
): PitchMatchWriteValues {
  const kickoff = new Date(match.time_utc || `${match.date}T00:00:00Z`);
  if (Number.isNaN(kickoff.getTime())) {
    throw new Error(`Invalid kickoff date for PitchAPI match ${match.id}`);
  }

  return {
    externalId: match.id,
    leagueId,
    homeTeamId,
    awayTeamId,
    status: mapStatus(match.status),
    homeScore: safeScore(match.score_home),
    awayScore: safeScore(match.score_away),
    kickoffAt: kickoff.toISOString(),
    dateLabel: dateLabel(match.date),
    timeLabel: timeLabel(kickoff),
    provider: PROVIDER,
  };
}

export async function writeMatch(
  db: PoolClient,
  leagueId: string,
  match: PitchApiMatch,
  homeTeamId: string,
  awayTeamId: string,
): Promise<"inserted" | "updated"> {
  const expected = buildPitchMatchWriteValues(leagueId, match, homeTeamId, awayTeamId);
  const values = [
    expected.leagueId,
    expected.homeTeamId,
    expected.awayTeamId,
    expected.status,
    expected.dateLabel,
    expected.timeLabel,
    expected.kickoffAt,
    expected.homeScore,
    expected.awayScore,
    expected.provider,
    expected.externalId,
  ];

  const existing = await db.query<{ id: string }>(
    `SELECT id FROM matches WHERE provider = $1 AND external_id = $2 LIMIT 1 FOR UPDATE`,
    [PROVIDER, match.id],
  );
  if (existing.rows[0]) {
    await db.query(
      `UPDATE matches SET league_id=$1, home_team_id=$2, away_team_id=$3, status=$4,
       date_label=$5, time_label=$6, kickoff_at=$7, home_score=$8, away_score=$9,
       provider=$10, external_id=$11 WHERE id=$12`,
      [...values, existing.rows[0].id],
    );
    return "updated";
  }

  const baseId = `pitch-${slug(match.id)}`;
  let id = baseId;
  let suffix = 2;
  while ((await db.query(`SELECT 1 FROM matches WHERE id = $1`, [id])).rowCount) {
    id = `${baseId}-${suffix++}`;
  }

  await db.query(
    `INSERT INTO matches
      (id, league_id, home_team_id, away_team_id, status, minute, date_label, time_label,
       kickoff_at, venue, home_score, away_score, halftime_home_score, halftime_away_score,
       featured, provider, external_id)
     VALUES ($1,$2,$3,$4,$5,NULL,$6,$7,$8,'',$9,$10,NULL,NULL,FALSE,$11,$12)`,
    [id, ...values],
  );
  return "inserted";
}

interface PitchMatchVerificationRow {
  external_id: string | null;
  provider: string | null;
  league_id: string | null;
  home_team_id: string | null;
  away_team_id: string | null;
  status: string;
  home_score: number | string | null;
  away_score: number | string | null;
  kickoff_at: Date | string;
  date_label: string;
  time_label: string;
}

interface PitchTeamVerificationRow {
  id: string;
  provider: string | null;
  external_id: string | null;
}

function sameNullableNumber(actual: unknown, expected: number | null): boolean {
  if (expected === null) return actual === null || actual === undefined;
  return Number(actual) === expected;
}

function sameInstant(actual: unknown, expectedIso: string): boolean {
  return new Date(actual as string | Date).getTime() === new Date(expectedIso).getTime();
}

function isCompatibleTeamLink(row: PitchTeamVerificationRow, providerTeamId: string): boolean {
  if (row.provider && row.provider !== PROVIDER) return false;
  if (row.external_id && row.external_id !== providerTeamId) return false;
  return true;
}

/**
 * Resolves the team id that ensureTeam would select, without creating,
 * updating or locking any team. Uses single-attempt read queries so an unknown
 * read outcome cannot be turned into a confirmed match state.
 */
async function resolvePitchTeamIdReadOnly(
  leagueId: string,
  team: PitchApiMatch["home_team"],
  executor?: QueryExecutor,
): Promise<string | null> {
  const byExternal = await queryRows<PitchTeamVerificationRow>(
    `SELECT id, provider, external_id
     FROM teams
     WHERE provider = $1 AND external_id = $2
     LIMIT 1`,
    [PROVIDER, team.id],
    executor,
  );
  if (byExternal[0]) return byExternal[0].id;

  const overrideTeamId = PITCHAPI_TEAM_OVERRIDES[team.id];
  if (overrideTeamId) {
    const override = await queryRows<PitchTeamVerificationRow>(
      `SELECT id, provider, external_id
       FROM teams
       WHERE id = $1
       LIMIT 1`,
      [overrideTeamId],
      executor,
    );
    const row = override[0];
    if (!row || !isCompatibleTeamLink(row, team.id)) return null;
    return row.id;
  }

  const byName = await queryRows<PitchTeamVerificationRow>(
    `SELECT t.id, t.provider, t.external_id
     FROM teams t
     LEFT JOIN team_leagues tl
       ON tl.team_id = t.id
       AND tl.league_id = $1
     WHERE lower(regexp_replace(t.name, '[^a-zA-Z0-9]+', '', 'g')) =
           lower(regexp_replace($2, '[^a-zA-Z0-9]+', '', 'g'))
     ORDER BY CASE
       WHEN t.league_id = $1 OR tl.team_id IS NOT NULL THEN 0
       ELSE 1
     END
     LIMIT 1`,
    [leagueId, team.name],
    executor,
  );
  const row = byName[0];
  if (!row || !isCompatibleTeamLink(row, team.id)) return null;
  return row.id;
}

export async function verifyPitchApiMatchesPersisted(
  items: PitchApiMatch[],
  leagueId: string,
  executor?: QueryExecutor,
): Promise<SyncBatchVerification> {
  const externalIds = items.map((match) => String(match.id));
  const rows = await queryRowsReadOnly<PitchMatchVerificationRow>(
    `SELECT external_id, provider, league_id, home_team_id, away_team_id,
            status, home_score, away_score, kickoff_at, date_label, time_label
     FROM matches
     WHERE provider = $1 AND external_id = ANY($2::text[])`,
    [PROVIDER, externalIds],
    executor,
  );
  const byExternalId = new Map(rows.map((row) => [String(row.external_id), row]));

  for (const match of items) {
    const row = byExternalId.get(String(match.id));
    if (!row) return "not_persisted";

    const homeTeamId = await resolvePitchTeamIdReadOnly(leagueId, match.home_team, executor);
    if (!homeTeamId) return "not_persisted";
    const awayTeamId = await resolvePitchTeamIdReadOnly(leagueId, match.away_team, executor);
    if (!awayTeamId) return "not_persisted";

    let expected: PitchMatchWriteValues;
    try {
      expected = buildPitchMatchWriteValues(leagueId, match, homeTeamId, awayTeamId);
    } catch {
      return "not_persisted";
    }

    const matches =
      row.external_id !== null &&
      String(row.external_id) === expected.externalId &&
      row.provider === expected.provider &&
      row.league_id === expected.leagueId &&
      row.home_team_id === expected.homeTeamId &&
      row.away_team_id === expected.awayTeamId &&
      row.status === expected.status &&
      sameNullableNumber(row.home_score, expected.homeScore) &&
      sameNullableNumber(row.away_score, expected.awayScore) &&
      sameInstant(row.kickoff_at, expected.kickoffAt) &&
      row.date_label === expected.dateLabel &&
      row.time_label === expected.timeLabel;
    if (!matches) return "not_persisted";
  }
  return "persisted";
}

export interface PitchApiSyncOptions {
  season: string;
  apply: boolean;
  maxMatches?: number;
  selectedLeagues?: string[];
  /** Number of matches written in one transaction (default 25, max 50). */
  batchSize?: number;
  resumeRunId?: string;
  resume?: boolean;
  syncTracking?: boolean;
  runStore?: SyncRunStore;
}

export interface PitchApiSyncReport {
  mode: "DRY RUN" | "APPLY";
  season: string;
  leagues: Array<{ id: string; name: string; externalId: string; matches: number; inserted: number; updated: number }>;
  totalMatches: number;
  totalInserted: number;
  totalUpdated: number;
  warnings: string[];
  runIds?: string[];
  resumed?: boolean;
  skippedBatches?: number;
}

export async function syncPitchApiData(
  client: PitchApiClient,
  options: PitchApiSyncOptions,
): Promise<PitchApiSyncReport> {
  const report: PitchApiSyncReport = {
    mode: options.apply ? "APPLY" : "DRY RUN",
    season: options.season,
    leagues: [],
    totalMatches: 0,
    totalInserted: 0,
    totalUpdated: 0,
    warnings: [],
  };

  const batchSize = options.batchSize ?? 25;
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 50) {
    throw new Error("batchSize must be an integer between 1 and 50");
  }
  const syncTracking = options.syncTracking !== false;
  if (options.apply && syncTracking) {
    await verifySyncTrackingSchema();
  }

  const catalog = await client.getLeagues();
  if (catalog.length === 0) {
    throw new Error("PitchAPI /leagues returned no readable league records. Check the API response format.");
  }

  const targets = options.selectedLeagues?.length
    ? TARGET_LEAGUES.filter((item) => options.selectedLeagues!.includes(item.id))
    : [...TARGET_LEAGUES];

  if (targets.length === 0) {
    throw new Error("No recognized leagues selected. Use one of: " + TARGET_LEAGUES.map((item) => item.id).join(", "));
  }

  const leaguePlans: Array<{
    targetId: string;
    catalogLeague: PitchApiLeague;
    dbLeague: DbLeague;
    teamCount: string;
    matches: PitchApiMatch[];
  }> = [];

const dbResult = await pool.query<DbLeague & { team_count: string }>(
  `SELECT
     l.id, l.name, l.short_name, l.code, l.country, l.country_code,
     l.season, l.color, l.secondary, l.accent, l.description,
     l.provider, l.external_id,
     COUNT(DISTINCT t.id)::text AS team_count
   FROM leagues l
   LEFT JOIN teams t
     ON t.league_id = l.id
     OR EXISTS (
       SELECT 1
       FROM team_leagues tl
       WHERE tl.team_id = t.id
         AND tl.league_id = l.id
     )
   WHERE l.id = ANY($1::text[])
   GROUP BY l.id`,
  [targets.map((target) => target.id)],
);

const dbLeagues = new Map(
  dbResult.rows.map((row) => [row.id, row]),
);

  for (const target of targets) {
    const catalogLeague = matchLeague(catalog, target);
    if (!catalogLeague) {
      report.warnings.push(`PitchAPI catalogue does not contain a matching league for ${target.id}`);
      continue;
    }

    const dbLeague = dbLeagues.get(target.id);

if (!dbLeague) {
  report.warnings.push(
    `Database league "${target.id}" was not found; no records imported for it`,
  );
  continue;
}

const matchesResponse = await client.getLeagueMatches(
  catalogLeague.id,
  options.season,
);

leaguePlans.push({
  targetId: target.id,
  catalogLeague,
  dbLeague,
  teamCount: dbLeague.team_count,
  matches: matchesResponse.matches,
});
}

const selected = leaguePlans.map((plan) => ({
  ...plan,
  matches:
    typeof options.maxMatches === "number"
      ? plan.matches.slice(0, options.maxMatches)
      : plan.matches,
}));

if (options.apply && options.resumeRunId && selected.length > 1) {
  throw new Error("resumeRunId requires selecting a single league for PitchAPI sync");
}

for (const plan of selected) {
  const counts = { inserted: 0, updated: 0 };

  if (!options.apply) {
    report.leagues.push({
      id: plan.targetId,
      name: plan.dbLeague.name,
      externalId: plan.catalogLeague.id,
      matches: plan.matches.length,
      inserted: 0,
      updated: 0,
    });

    report.totalMatches += plan.matches.length;

    report.warnings.push(
      `${plan.targetId}: currently ${plan.teamCount} teams in FOOTLY; dry-run does not write data`,
    );

    continue;
  }

  // League metadata is an independent, idempotent step. Match batches below
  // commit separately so a failure never leaves a whole league in one long
  // Transaction Pooler transaction.
  await withTransaction(async (db) => {
    const existingLeagueExternal = await db.query<{ id: string; provider: string | null }>(
      `SELECT id, provider FROM leagues WHERE external_id = $1 AND provider = $2 LIMIT 1`,
      [plan.catalogLeague.id, PROVIDER],
    );
    if (existingLeagueExternal.rows[0] && existingLeagueExternal.rows[0].id !== plan.targetId) {
      throw new Error(`PitchAPI league ${plan.catalogLeague.id} is already linked to ${existingLeagueExternal.rows[0].id}`);
    }
    if (plan.dbLeague.provider && plan.dbLeague.provider !== PROVIDER) {
      throw new Error(`League ${plan.targetId} is already linked to provider "${plan.dbLeague.provider}"`);
    }
    await db.query(
      `UPDATE leagues SET provider=$1, external_id=$2, season=$3 WHERE id=$4`,
      [PROVIDER, plan.catalogLeague.id, seasonForDb(options.season), plan.targetId],
    );
  });

  const applyBatchResult = (result: unknown) => {
    if (!result || typeof result !== "object") return;
    const summary = result as { inserted?: unknown; updated?: unknown };
    const inserted = Number(summary.inserted);
    const updated = Number(summary.updated);
    if (Number.isFinite(inserted) && inserted > 0) counts.inserted += inserted;
    if (Number.isFinite(updated) && updated > 0) counts.updated += updated;
  };

  const executor: SyncBatchExecutor<PitchApiMatch> = {
    execute: async (batch, db) => {
      let inserted = 0;
      let updated = 0;
      for (const match of batch.items) {
        const homeId = await ensureTeam(
          db,
          plan.targetId,
          match.home_team.id,
          match.home_team.name,
          match.home_team.image_url,
        );
        const awayId = await ensureTeam(
          db,
          plan.targetId,
          match.away_team.id,
          match.away_team.name,
          match.away_team.image_url,
        );
        const outcome = await writeMatch(db, plan.targetId, match, homeId, awayId);
        if (outcome === "inserted") inserted += 1;
        else updated += 1;
      }
      return { succeeded: batch.items.length, result: { inserted, updated } };
    },
    verify: async (batch) => verifyPitchApiMatchesPersisted(batch.items, plan.targetId),
  };

  const batches = buildSyncBatches({
    items: plan.matches,
    batchSize,
    entityType: "matches",
    entityId: (match) => String(match.id),
    leagueId: plan.targetId,
  });

  if (syncTracking) {
    const runResult = await runSyncBatches({
      provider: PROVIDER,
      syncType: "matches",
      season: seasonForDb(options.season),
      leagueId: plan.targetId,
      batches,
      executor,
      store: options.runStore,
      runId: options.resumeRunId,
      resume: options.resume,
    });
    report.runIds = [...(report.runIds ?? []), runResult.run.id];
    report.resumed = Boolean(options.resumeRunId || options.resume);
    report.skippedBatches = (report.skippedBatches ?? 0) + runResult.skippedBatches;
    for (const summary of runResult.summaries) {
      applyBatchResult(summary.result);
    }
  } else {
    for (const batch of batches) {
      const outcome = await withTransaction(async (db) => executor.execute(batch, db));
      applyBatchResult(outcome.result);
    }
  }

  report.leagues.push({
    id: plan.targetId,
    name: plan.dbLeague.name,
    externalId: plan.catalogLeague.id,
    matches: plan.matches.length,
    inserted: counts.inserted,
    updated: counts.updated,
  });
  report.totalMatches += plan.matches.length;
  report.totalInserted += counts.inserted;
  report.totalUpdated += counts.updated;
}

return report;
}
