import type { PoolClient } from "pg";
import { pool } from "../config/db";
import { withTransaction } from "../db/transaction";
import { PitchApiClient } from "../providers/pitchApi/client";
import type { PitchApiLeague, PitchApiMatch } from "../providers/pitchApi/types";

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

export async function writeMatch(
  db: PoolClient,
  leagueId: string,
  match: PitchApiMatch,
  homeTeamId: string,
  awayTeamId: string,
): Promise<"inserted" | "updated"> {
  const kickoff = new Date(match.time_utc || `${match.date}T00:00:00Z`);
  if (Number.isNaN(kickoff.getTime())) {
    throw new Error(`Invalid kickoff date for PitchAPI match ${match.id}`);
  }

  const status = mapStatus(match.status);
  const values = [
    leagueId,
    homeTeamId,
    awayTeamId,
    status,
    dateLabel(match.date),
    timeLabel(kickoff),
    kickoff.toISOString(),
    safeScore(match.score_home),
    safeScore(match.score_away),
    PROVIDER,
    match.id,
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

export interface PitchApiSyncOptions {
  season: string;
  apply: boolean;
  maxMatches?: number;
  selectedLeagues?: string[];
}

export interface PitchApiSyncReport {
  mode: "DRY RUN" | "APPLY";
  season: string;
  leagues: Array<{ id: string; name: string; externalId: string; matches: number; inserted: number; updated: number }>;
  totalMatches: number;
  totalInserted: number;
  totalUpdated: number;
  warnings: string[];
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

      for (const match of plan.matches) {
        const homeId = await ensureTeam(db, plan.targetId, match.home_team.id, match.home_team.name, match.home_team.image_url);
        const awayId = await ensureTeam(db, plan.targetId, match.away_team.id, match.away_team.name, match.away_team.image_url);
        const outcome = await writeMatch(db, plan.targetId, match, homeId, awayId);
        counts[outcome] += 1;
      }
    });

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
