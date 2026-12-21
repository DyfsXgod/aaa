import "dotenv/config";
import { promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { closeDatabasePool, pool } from "../src/config/db";
import { config } from "../src/config/env";
import { CommitOutcomeUnknownError, isConnectionError } from "../src/db/transaction";
import { isRetryableSeedError } from "./seedRetry";
import {
  buildMatchStatsRows,
  buildPlayerSeasonStatsRow,
  type SeedMatchStats,
  type SeedPlayer,
} from "./seedMappers";

type FormResult = "W" | "D" | "L";
type Position = "GK" | "DF" | "MF" | "FW";
type MatchStatus = "live" | "halftime" | "scheduled" | "finished";
type MatchEventType = "goal" | "yellow" | "red" | "sub" | "chance" | "var" | "whistle";

interface League {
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

interface Team {
  id: string;
  name: string;
  shortName: string;
  code: string;
  leagueId: string;
  city: string;
  stadium: string;
  founded: number;
  coach: string;
  colors: {
    primary: string;
    secondary: string;
    accent: string;
  };
  form: FormResult[];
}

interface MatchEvent {
  id: string;
  minute: number;
  type: MatchEventType;
  teamId: string;
  player: string;
  detail?: string;
}

interface Match {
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
  homeScore: number | null;
  awayScore: number | null;
  halftime?: [number, number];
  events: MatchEvent[];
  stats: SeedMatchStats | null;
  featured?: boolean;
}

interface StandingRow {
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

type StandingsByLeague = Record<string, StandingRow[]>;

interface SeedData {
  leagues: League[];
  teams: Team[];
  players: SeedPlayer[];
  matches: Match[];
  standings: StandingsByLeague;
}

interface StandingSeedRow {
  leagueId: string;
  season: string;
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

interface MatchEventSeedRow {
  id: string;
  matchId: string;
  minute: number;
  type: MatchEventType;
  teamId: string;
  playerName: string;
  detail: string | null;
  sortOrder: number;
}

const MAX_SEED_ATTEMPTS = 3;
const RETRY_DELAY_MS = 2000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

function asArray<T>(value: unknown, name: string): T[] {
  if (!Array.isArray(value)) {
    throw new Error(`Expected "${name}" to be an array.`);
  }
  return value as T[];
}

function asRecord<T>(value: unknown, name: string): T {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Expected "${name}" to be an object.`);
  }
  return value as T;
}

async function importDataModule<T>(filePath: string): Promise<T> {
  await fs.access(filePath);
  const mod = (await import(pathToFileURL(filePath).href)) as T;
  return mod;
}

async function resolveDataDir(): Promise<string> {
  const candidates = [
    path.resolve(process.cwd(), "../src/data"), // when running from backend/
    path.resolve(process.cwd(), "src/data"), // when running from repo root
    path.resolve(__dirname, "../../src/data"), // source: backend/database
    path.resolve(__dirname, "../../../src/data"), // compiled: backend/dist/database
  ];

  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(candidate);
      if (stat.isDirectory()) return candidate;
    } catch {
      // try next candidate
    }
  }

  throw new Error(
    `Frontend demo data directory not found. Tried:\n${candidates.map((candidate) => `- ${candidate}`).join("\n")}`,
  );
}

async function loadSeedData(): Promise<SeedData> {
  const dataDir = await resolveDataDir();

  const leaguesMod = await importDataModule<{ leagues?: unknown }>(path.join(dataDir, "leagues.ts"));
  const teamsMod = await importDataModule<{ teams?: unknown }>(path.join(dataDir, "teams.ts"));
  const playersMod = await importDataModule<{ players?: unknown }>(path.join(dataDir, "players.ts"));
  const matchesMod = await importDataModule<{ matches?: unknown }>(path.join(dataDir, "matches.ts"));
  const standingsMod = await importDataModule<{ standings?: unknown }>(path.join(dataDir, "standings.ts"));

  const leagues = asArray<League>(leaguesMod.leagues, "leagues");
  const teams = asArray<Team>(teamsMod.teams, "teams");
  const players = asArray<SeedPlayer>(playersMod.players, "players");
  const matches = asArray<Match>(matchesMod.matches, "matches");
  const standings = asRecord<StandingsByLeague>(standingsMod.standings, "standings");

  return { leagues, teams, players, matches, standings };
}

function getSeasonForTeam(teamId: string, teamsById: Map<string, Team>, leaguesById: Map<string, League>): string {
  const team = teamsById.get(teamId);
  if (!team) throw new Error(`Cannot resolve team "${teamId}" for season lookup.`);
  const league = leaguesById.get(team.leagueId);
  if (!league) throw new Error(`Cannot resolve league "${team.leagueId}" for team "${teamId}".`);
  return league.season;
}

function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (chunkSize <= 0) throw new Error("chunkSize must be greater than 0");
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += chunkSize) {
    chunks.push(items.slice(index, index + chunkSize));
  }
  return chunks;
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

async function upsertRowsInBatches<T>(params: {
  client: import("pg").PoolClient;
  label: string;
  table: string;
  columns: string[];
  conflictColumns: string[];
  rows: T[];
  toValues: (row: T) => unknown[];
}): Promise<number> {
  const { client, label, table, columns, conflictColumns, rows, toValues } = params;

  console.log(`[db] ${label}: start (${rows.length} rows)`);

  if (rows.length === 0) {
    console.log(`[db] ${label}: no rows, skipped`);
    return 0;
  }

  const maxParamsPerQuery = 60000; // Safe margin under PostgreSQL's 65535 bind parameter limit.
  const chunkSize = Math.max(1, Math.floor(maxParamsPerQuery / columns.length));
  const chunks = chunkArray(rows, chunkSize);
  const quotedColumns = columns.map(quoteIdentifier).join(", ");
  const conflict = conflictColumns.map(quoteIdentifier).join(", ");
  const updateAssignments = columns
    .filter((column) => !conflictColumns.includes(column))
    .map((column) => `${quoteIdentifier(column)} = EXCLUDED.${quoteIdentifier(column)}`)
    .join(",\n          ");

  let processed = 0;

  for (const [chunkIndex, chunk] of chunks.entries()) {
    const values: unknown[] = [];
    const placeholders = chunk
      .map((row, rowIndex) => {
        const rowValues = toValues(row);
        if (rowValues.length !== columns.length) {
          throw new Error(
            `[db] ${label}: column/value count mismatch (expected ${columns.length}, got ${rowValues.length}).`,
          );
        }
        const offset = rowIndex * columns.length;
        values.push(...rowValues);
        const rowPlaceholders = columns.map((_, columnIndex) => `$${offset + columnIndex + 1}`);
        return `(${rowPlaceholders.join(", ")})`;
      })
      .join(",\n        ");

    const sql = `
      INSERT INTO ${quoteIdentifier(table)} (${quotedColumns})
      VALUES
        ${placeholders}
      ON CONFLICT (${conflict}) DO UPDATE SET
          ${updateAssignments}
    `;

    await client.query(sql, values);
    processed += chunk.length;
    console.log(`[db] ${label}: batch ${chunkIndex + 1}/${chunks.length} (${processed}/${rows.length} rows)`);
  }

  console.log(`[db] ${label}: done (${processed} rows)`);
  return chunks.length;
}

async function runSeedAttempt(data: SeedData, attempt: number, maxAttempts: number): Promise<void> {
  const leaguesById = new Map(data.leagues.map((league) => [league.id, league]));
  const teamsById = new Map(data.teams.map((team) => [team.id, team]));

  const matchEvents: MatchEventSeedRow[] = data.matches.flatMap((match) =>
    match.events.map((event, index) => ({
      id: event.id,
      matchId: match.id,
      minute: event.minute,
      type: event.type,
      teamId: event.teamId,
      playerName: event.player,
      detail: event.detail ?? null,
      sortOrder: index,
    })),
  );

  const standingsRows: StandingSeedRow[] = Object.entries(data.standings).flatMap(([leagueId, rows]) => {
    const league = leaguesById.get(leagueId);
    if (!league) {
      throw new Error(`Cannot resolve league "${leagueId}" for standings.`);
    }
    return rows.map((row) => ({
      leagueId,
      season: league.season,
      teamId: row.teamId,
      position: row.position,
      played: row.played,
      won: row.won,
      drawn: row.drawn,
      lost: row.lost,
      goalsFor: row.goalsFor,
      goalsAgainst: row.goalsAgainst,
      points: row.points,
      form: row.form,
    }));
  });

  console.log(`[db] Seed attempt ${attempt}/${maxAttempts}: connecting to database...`);
  const client = await pool.connect();
  let transactionStarted = false;
  let clientHadError = false;
  let clientError: Error | undefined;
  let commitAttempted = false;
  let releaseError: Error | undefined;
  let sqlStatementsExecuted = 0;

  const onClientError = (error: Error): void => {
    clientHadError = true;
    if (!clientError) clientError = error;
    console.error(`[db] Seed client connection error (attempt ${attempt}/${maxAttempts}): ${error.message}`);
  };

  client.on("error", onClientError);

  try {
    console.log(`[db] Seed attempt ${attempt}/${maxAttempts}: BEGIN transaction`);
    await client.query("BEGIN");
    transactionStarted = true;
    sqlStatementsExecuted += 1;

    sqlStatementsExecuted += await upsertRowsInBatches({
      client,
      label: "Leagues",
      table: "leagues",
      columns: ["id", "name", "short_name", "code", "country", "country_code", "season", "color", "secondary", "accent", "description"],
      conflictColumns: ["id"],
      rows: data.leagues,
      toValues: (league) => [
        league.id,
        league.name,
        league.shortName,
        league.code,
        league.country,
        league.countryCode,
        league.season,
        league.color,
        league.secondary,
        league.accent,
        league.description,
      ],
    });

    sqlStatementsExecuted += await upsertRowsInBatches({
      client,
      label: "Teams",
      table: "teams",
      columns: [
        "id",
        "league_id",
        "name",
        "short_name",
        "code",
        "city",
        "stadium",
        "founded",
        "coach",
        "primary_color",
        "secondary_color",
        "accent_color",
        "form",
      ],
      conflictColumns: ["id"],
      rows: data.teams,
      toValues: (team) => [
        team.id,
        team.leagueId,
        team.name,
        team.shortName,
        team.code,
        team.city,
        team.stadium,
        team.founded,
        team.coach,
        team.colors.primary,
        team.colors.secondary,
        team.colors.accent,
        team.form,
      ],
    });

    sqlStatementsExecuted += await upsertRowsInBatches({
      client,
      label: "Players",
      table: "players",
      columns: [
        "id",
        "team_id",
        "name",
        "short_name",
        "position",
        "nationality",
        "country_code",
        "age",
        "height_cm",
        "foot",
        "shirt_number",
        "photo_url",
      ],
      conflictColumns: ["id"],
      rows: data.players,
      toValues: (player) => [
        player.id,
        player.teamId,
        player.name,
        player.shortName,
        player.position,
        player.nationality,
        player.countryCode,
        player.age,
        player.height,
        player.foot ?? null,
        player.number,
        player.photoUrl ?? null,
      ],
    });

    const playerSeasonStatsRows = data.players.map((player) =>
      buildPlayerSeasonStatsRow(player, getSeasonForTeam(player.teamId, teamsById, leaguesById)),
    );

    sqlStatementsExecuted += await upsertRowsInBatches({
      client,
      label: "Player season stats",
      table: "player_season_stats",
      columns: [
        "player_id",
        "season",
        "apps",
        "goals",
        "assists",
        "rating",
        "minutes",
        "yellow_cards",
        "red_cards",
        "xg",
        "xa",
        "shots",
        "shots_on_target",
        "key_passes",
        "successful_dribbles",
        "passes_total",
        "passes_accurate",
        "pass_accuracy",
        "tackles",
        "interceptions",
        "blocks",
        "duels_won",
        "fouls_committed",
        "fouls_drawn",
        "offsides",
        "penalties_won",
        "penalties_scored",
        "penalties_missed",
        "stat_coverage",
        "source",
        "provider",
        "verified_at",
        "updated_at",
      ],
      conflictColumns: ["player_id", "season"],
      rows: playerSeasonStatsRows,
      toValues: (row) => [
        row.playerId,
        row.season,
        row.apps,
        row.goals,
        row.assists,
        row.rating,
        row.minutes,
        row.yellowCards,
        row.redCards,
        row.xg,
        row.xa,
        row.shots,
        row.shotsOnTarget,
        row.keyPasses,
        row.successfulDribbles,
        row.passesTotal,
        row.passesAccurate,
        row.passAccuracy,
        row.tackles,
        row.interceptions,
        row.blocks,
        row.duelsWon,
        row.foulsCommitted,
        row.foulsDrawn,
        row.offsides,
        row.penaltiesWon,
        row.penaltiesScored,
        row.penaltiesMissed,
        JSON.stringify(row.statCoverage),
        row.source,
        row.provider,
        row.verifiedAt,
        row.updatedAt,
      ],
    });

    sqlStatementsExecuted += await upsertRowsInBatches({
      client,
      label: "Matches",
      table: "matches",
      columns: [
        "id",
        "league_id",
        "home_team_id",
        "away_team_id",
        "status",
        "minute",
        "date_label",
        "time_label",
        "kickoff_at",
        "venue",
        "home_score",
        "away_score",
        "halftime_home_score",
        "halftime_away_score",
        "featured",
      ],
      conflictColumns: ["id"],
      rows: data.matches,
      toValues: (match) => [
        match.id,
        match.leagueId,
        match.homeTeamId,
        match.awayTeamId,
        match.status,
        match.minute ?? null,
        match.dateLabel,
        match.time,
        match.kickoff,
        match.venue,
        match.homeScore,
        match.awayScore,
        match.halftime?.[0] ?? null,
        match.halftime?.[1] ?? null,
        match.featured ?? false,
      ],
    });

    sqlStatementsExecuted += await upsertRowsInBatches({
      client,
      label: "Match events",
      table: "match_events",
      columns: ["id", "match_id", "minute", "type", "team_id", "player_name", "detail", "sort_order"],
      conflictColumns: ["id"],
      rows: matchEvents,
      toValues: (event) => [
        event.id,
        event.matchId,
        event.minute,
        event.type,
        event.teamId,
        event.playerName,
        event.detail,
        event.sortOrder,
      ],
    });

    const matchStatsRows = buildMatchStatsRows(data.matches);
    if (matchStatsRows.length > 0) {
      sqlStatementsExecuted += await upsertRowsInBatches({
        client,
        label: "Match stats",
        table: "match_stats",
        columns: [
          "match_id",
          "possession_home",
          "possession_away",
          "shots_home",
          "shots_away",
          "shots_on_target_home",
          "shots_on_target_away",
          "corners_home",
          "corners_away",
          "fouls_home",
          "fouls_away",
          "offsides_home",
          "offsides_away",
          "yellow_cards_home",
          "yellow_cards_away",
          "red_cards_home",
          "red_cards_away",
          "xg_home",
          "xg_away",
        ],
        conflictColumns: ["match_id"],
        rows: matchStatsRows,
        toValues: (row) => [
          row.matchId,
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
      });
    } else {
      console.log("[db] Match stats: no matches with statistics, skipped");
    }

    // Two-pass upsert avoids UNIQUE(league_id, season, position) conflicts when positions change between runs.
    sqlStatementsExecuted += await upsertRowsInBatches({
      client,
      label: "Standings (pass 1/2: temporary positions)",
      table: "standings",
      columns: [
        "league_id",
        "season",
        "team_id",
        "position",
        "played",
        "won",
        "drawn",
        "lost",
        "goals_for",
        "goals_against",
        "points",
        "form",
      ],
      conflictColumns: ["league_id", "season", "team_id"],
      rows: standingsRows,
      toValues: (row) => [
        row.leagueId,
        row.season,
        row.teamId,
        row.position + 1000,
        row.played,
        row.won,
        row.drawn,
        row.lost,
        row.goalsFor,
        row.goalsAgainst,
        row.points,
        row.form,
      ],
    });

    sqlStatementsExecuted += await upsertRowsInBatches({
      client,
      label: "Standings (pass 2/2: final positions)",
      table: "standings",
      columns: [
        "league_id",
        "season",
        "team_id",
        "position",
        "played",
        "won",
        "drawn",
        "lost",
        "goals_for",
        "goals_against",
        "points",
        "form",
      ],
      conflictColumns: ["league_id", "season", "team_id"],
      rows: standingsRows,
      toValues: (row) => [
        row.leagueId,
        row.season,
        row.teamId,
        row.position,
        row.played,
        row.won,
        row.drawn,
        row.lost,
        row.goalsFor,
        row.goalsAgainst,
        row.points,
        row.form,
      ],
    });

    console.log(`[db] Seed attempt ${attempt}/${maxAttempts}: COMMIT transaction`);
    commitAttempted = true;
    await client.query("COMMIT");
    transactionStarted = false;
    commitAttempted = false;
    sqlStatementsExecuted += 1;

    console.log(`[db] Seed attempt ${attempt}/${maxAttempts}: completed successfully (transaction committed).`);
    console.log(`[db] SQL statements executed (including BEGIN/COMMIT): ${sqlStatementsExecuted}`);
    console.log(`[db] Leagues processed: ${data.leagues.length}`);
    console.log(`[db] Teams processed: ${data.teams.length}`);
    console.log(`[db] Players processed: ${data.players.length}`);
    console.log(`[db] Player season stats processed: ${playerSeasonStatsRows.length}`);
    console.log(`[db] Matches processed: ${data.matches.length}`);
    console.log(`[db] Match events processed: ${matchEvents.length}`);
    console.log(`[db] Match statistics processed: ${matchStatsRows.length}`);
    console.log(`[db] Standings rows processed: ${standingsRows.length} (two-pass upsert)`);
  } catch (error) {
    const errorObject = error instanceof Error ? error : new Error(String(error));

    if (commitAttempted && (clientHadError || isConnectionError(errorObject))) {
      // COMMIT may or may not have been confirmed by PostgreSQL. Do not issue
      // ROLLBACK and never let the seed retry loop replay this transaction.
      releaseError = clientError ?? errorObject;
      throw new CommitOutcomeUnknownError(releaseError);
    }

    if (transactionStarted && !clientHadError) {
      console.log(`[db] Seed attempt ${attempt}/${maxAttempts}: ROLLBACK transaction (after error)`);
      await client.query("ROLLBACK").catch((rollbackError: unknown) => {
        const message = rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
        console.error(`[db] Rollback failed (attempt ${attempt}/${maxAttempts}):`, message);
      });
    } else if (transactionStarted && clientHadError) {
      console.log(`[db] Seed attempt ${attempt}/${maxAttempts}: ROLLBACK skipped (connection is not usable).`);
    }
    if (clientHadError || isConnectionError(errorObject)) {
      releaseError = clientError ?? errorObject;
    }
    throw error;
  } finally {
    client.removeListener("error", onClientError);
    client.release(releaseError ?? clientHadError);
    console.log(`[db] Seed attempt ${attempt}/${maxAttempts}: database client released (discarded=${Boolean(releaseError ?? clientHadError)}).`);
  }
}

async function seed(): Promise<void> {
  if (!config.databaseUrl) {
    throw new Error("DATABASE_URL is not configured. Set it in backend/.env before running the seed.");
  }

  console.log("[db] Seed: loading frontend demo data...");
  const data = await loadSeedData();
  console.log(
    `[db] Seed: demo data loaded (leagues=${data.leagues.length}, teams=${data.teams.length}, players=${data.players.length}, matches=${data.matches.length}, standingsLeagues=${Object.keys(data.standings).length})`,
  );

  const leaguesById = new Map(data.leagues.map((league) => [league.id, league]));
  const teamsById = new Map(data.teams.map((team) => [team.id, team]));

  console.log("[db] Seed: validating demo data references...");
  // Basic integrity checks against source demo data before touching the DB.
  for (const team of data.teams) {
    if (!leaguesById.has(team.leagueId)) {
      throw new Error(`Team "${team.id}" references missing league "${team.leagueId}".`);
    }
  }
  for (const player of data.players) {
    if (!teamsById.has(player.teamId)) {
      throw new Error(`Player "${player.id}" references missing team "${player.teamId}".`);
    }
  }
  for (const match of data.matches) {
    if (!leaguesById.has(match.leagueId)) {
      throw new Error(`Match "${match.id}" references missing league "${match.leagueId}".`);
    }
    if (!teamsById.has(match.homeTeamId) || !teamsById.has(match.awayTeamId)) {
      throw new Error(`Match "${match.id}" references missing team(s).`);
    }
    for (const event of match.events) {
      if (!teamsById.has(event.teamId)) {
        throw new Error(`Match event "${event.id}" references missing team "${event.teamId}".`);
      }
    }
  }
  for (const [leagueId, rows] of Object.entries(data.standings)) {
    if (!leaguesById.has(leagueId)) {
      throw new Error(`Standings reference missing league "${leagueId}".`);
    }
    for (const row of rows) {
      if (!teamsById.has(row.teamId)) {
        throw new Error(`Standing row references missing team "${row.teamId}" in league "${leagueId}".`);
      }
    }
  }
  console.log("[db] Seed: validation passed.");

  for (let attempt = 1; attempt <= MAX_SEED_ATTEMPTS; attempt += 1) {
    try {
      await runSeedAttempt(data, attempt, MAX_SEED_ATTEMPTS);
      console.log(`[db] Seed: finished successfully on attempt ${attempt}/${MAX_SEED_ATTEMPTS}.`);
      return;
    } catch (error) {
      if (error instanceof CommitOutcomeUnknownError) {
        console.error(
          `[db] Seed attempt ${attempt}/${MAX_SEED_ATTEMPTS}: COMMIT outcome is unknown; automatic retry is disabled ` +
            "to avoid replaying a transaction that may already be committed.",
        );
        throw error;
      }

      const message = error instanceof Error ? error.message : String(error);
      const code = getErrorCode(error);
      const retryable = isRetryableSeedError(error);
      const hasNextAttempt = attempt < MAX_SEED_ATTEMPTS;

      if (retryable && hasNextAttempt) {
        console.warn(
          `[db] Seed attempt ${attempt}/${MAX_SEED_ATTEMPTS} failed with transient network error (${code ?? "unknown"}): ${message}`,
        );
        console.warn(`[db] Seed: retrying whole transaction in ${RETRY_DELAY_MS / 1000} seconds...`);
        await sleep(RETRY_DELAY_MS);
        continue;
      }

      if (retryable) {
        console.error(
          `[db] Seed attempt ${attempt}/${MAX_SEED_ATTEMPTS} failed with transient network error (${code ?? "unknown"}): ${message}`,
        );
        console.error(`[db] Seed: no retries left (max ${MAX_SEED_ATTEMPTS} attempts).`);
      } else {
        console.error(`[db] Seed attempt ${attempt}/${MAX_SEED_ATTEMPTS} failed with non-retryable error: ${message}`);
      }

      throw error;
    }
  }
}

seed()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[db] Seed failed:", message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabasePool().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[db] Failed to close database pool cleanly:", message);
      process.exitCode = 1;
    });
  });
