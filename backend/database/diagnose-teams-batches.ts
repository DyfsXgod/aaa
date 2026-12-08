import "dotenv/config";
import { performance } from "node:perf_hooks";
import { promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { closeDatabasePool, pool } from "../src/config/db";
import { config } from "../src/config/env";

type FormResult = "W" | "D" | "L";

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
  colors: { primary: string; secondary: string; accent: string };
  form: FormResult[];
}

interface SeedData { leagues: League[]; teams: Team[]; }
interface SqlBatch { sql: string; values: unknown[]; rowCount: number; paramCount: number; }

function asArray<T>(value: unknown, name: string): T[] {
  if (!Array.isArray(value)) throw new Error(`Expected "${name}" to be an array.`);
  return value as T[];
}
async function importDataModule<T>(filePath: string): Promise<T> {
  await fs.access(filePath);
  return (await import(pathToFileURL(filePath).href)) as T;
}
async function resolveDataDir(): Promise<string> {
  const candidates = [
    path.resolve(process.cwd(), "../src/data"),
    path.resolve(process.cwd(), "src/data"),
    path.resolve(__dirname, "../../src/data"),
    path.resolve(__dirname, "../../../src/data"),
  ];
  for (const candidate of candidates) {
    try { const stat = await fs.stat(candidate); if (stat.isDirectory()) return candidate; } catch { /* next */ }
  }
  throw new Error(`Frontend demo data directory not found. Tried:\n${candidates.map((candidate) => `- ${candidate}`).join("\n")}`);
}
function quoteIdentifier(identifier: string): string { return `"${identifier.replace(/"/g, '""')}"`; }
function log(message: string): void { console.log(`[diagnose][${new Date().toISOString()}] ${message}`); }
async function runTimed<T>(label: string, fn: () => Promise<T>): Promise<{ result: T; durationMs: number }> {
  const start = performance.now();
  log(`${label} START`);
  try {
    const result = await fn();
    const durationMs = Math.round(performance.now() - start);
    log(`${label} OK (${durationMs} ms)`);
    return { result, durationMs };
  } catch (error) {
    const durationMs = Math.round(performance.now() - start);
    const message = error instanceof Error ? error.message : String(error);
    log(`${label} FAILED (${durationMs} ms): ${message}`);
    throw error;
  }
}
function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (chunkSize <= 0) throw new Error("chunkSize must be greater than 0");
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += chunkSize) chunks.push(items.slice(index, index + chunkSize));
  return chunks;
}
function buildUpsertBatches<T>(params: { table: string; columns: string[]; conflictColumns: string[]; rows: T[]; toValues: (row: T) => unknown[]; }): SqlBatch[] {
  const { table, columns, conflictColumns, rows, toValues } = params;
  if (rows.length === 0) return [];
  const maxParamsPerQuery = 60000; // same as seed.ts
  const chunkSize = Math.max(1, Math.floor(maxParamsPerQuery / columns.length));
  const chunks = chunkArray(rows, chunkSize);
  const quotedColumns = columns.map(quoteIdentifier).join(", ");
  const conflict = conflictColumns.map(quoteIdentifier).join(", ");
  const updateAssignments = columns
    .filter((column) => !conflictColumns.includes(column))
    .map((column) => `${quoteIdentifier(column)} = EXCLUDED.${quoteIdentifier(column)}`)
    .join(",\n          ");
  return chunks.map((chunk) => {
    const values: unknown[] = [];
    const placeholders = chunk.map((row, rowIndex) => {
      const rowValues = toValues(row);
      if (rowValues.length !== columns.length) throw new Error(`Column/value count mismatch for ${table} (expected ${columns.length}, got ${rowValues.length}).`);
      const offset = rowIndex * columns.length;
      values.push(...rowValues);
      const rowPlaceholders = columns.map((_, columnIndex) => `$${offset + columnIndex + 1}`);
      return `(${rowPlaceholders.join(", ")})`;
    }).join(",\n        ");
    const sql = `
      INSERT INTO ${quoteIdentifier(table)} (${quotedColumns})
      VALUES
        ${placeholders}
      ON CONFLICT (${conflict}) DO UPDATE SET
          ${updateAssignments}
    `;
    return { sql, values, rowCount: chunk.length, paramCount: values.length };
  });
}
async function loadSeedData(): Promise<SeedData> {
  const dataDir = await resolveDataDir();
  log(`Data dir: ${dataDir}`);
  const leaguesMod = await importDataModule<{ leagues?: unknown }>(path.join(dataDir, "leagues.ts"));
  const teamsMod = await importDataModule<{ teams?: unknown }>(path.join(dataDir, "teams.ts"));
  return { leagues: asArray<League>(leaguesMod.leagues, "leagues"), teams: asArray<Team>(teamsMod.teams, "teams") };
}
function buildLeaguesBatches(leagues: League[]): SqlBatch[] {
  // Exact same columns/mapping as backend/database/seed.ts
  return buildUpsertBatches({
    table: "leagues",
    columns: ["id", "name", "short_name", "code", "country", "country_code", "season", "color", "secondary", "accent", "description"],
    conflictColumns: ["id"],
    rows: leagues,
    toValues: (league) => [league.id, league.name, league.shortName, league.code, league.country, league.countryCode, league.season, league.color, league.secondary, league.accent, league.description],
  });
}
function buildTeamsBatches(teams: Team[]): SqlBatch[] {
  // Exact same columns/mapping as backend/database/seed.ts
  return buildUpsertBatches({
    table: "teams",
    columns: ["id","league_id","name","short_name","code","city","stadium","founded","coach","primary_color","secondary_color","accent_color","form"],
    conflictColumns: ["id"],
    rows: teams,
    toValues: (team) => [team.id, team.leagueId, team.name, team.shortName, team.code, team.city, team.stadium, team.founded, team.coach, team.colors.primary, team.colors.secondary, team.colors.accent, team.form],
  });
}
function getPgBackendPid(client: import("pg").PoolClient): string {
  const pid = (client as unknown as { processID?: number | string }).processID;
  return pid === undefined || pid === null || pid === "" ? "unknown" : String(pid);
}

async function runTrial(params: { trialIndex: number; totalTrials: number; batchSize: number; leagues: League[]; teamsBatch: Team[]; }): Promise<{ ok: boolean; durationMs: number; errorMessage?: string; pgBackendPid?: string }> {
  const { trialIndex, totalTrials, batchSize, leagues, teamsBatch } = params;
  const trialLabel = `Trial ${trialIndex}/${totalTrials} (teams batch size=${batchSize})`;
  const startedAt = Date.now();
  log(`=== ${trialLabel} START ===`);
  log(`${trialLabel} config: rows=${teamsBatch.length}, teamIds=${teamsBatch.map((t) => t.id).join(",")}`);

  const leagueBatches = buildLeaguesBatches(leagues);
  const teamBatches = buildTeamsBatches(teamsBatch);
  const leaguesParams = leagueBatches.reduce((sum, b) => sum + b.paramCount, 0);
  const teamsParams = teamBatches.reduce((sum, b) => sum + b.paramCount, 0);
  const teamsSqlLength = teamBatches.reduce((sum, b) => sum + b.sql.length, 0);
  log(`${trialLabel} SQL shape: leaguesBatches=${leagueBatches.length}, leaguesRows=${leagues.length}, leaguesParams=${leaguesParams}; teamsBatches=${teamBatches.length}, teamsRows=${teamsBatch.length}, teamsParams=${teamsParams}, teamsSqlLength=${teamsSqlLength}`);

  let client: import("pg").PoolClient | null = null;
  let transactionStarted = false;
  let clientHadError = false;
  let pgBackendPid = "unknown";
  const onClientError = (error: Error): void => {
    clientHadError = true;
    console.error(`[diagnose][${new Date().toISOString()}] ${trialLabel} client error event (pg backend PID=${pgBackendPid}): ${error.message}`);
  };

  try {
    client = (await runTimed(`${trialLabel} CONNECT`, async () => pool.connect())).result;
    pgBackendPid = getPgBackendPid(client);
    log(`${trialLabel} connected (pg backend PID=${pgBackendPid})`);
    client.on("error", onClientError);

    await runTimed(`${trialLabel} BEGIN`, async () => { await client!.query("BEGIN"); });
    transactionStarted = true;

    for (const [index, batch] of leagueBatches.entries()) {
      await runTimed(`${trialLabel} UPSERT leagues batch ${index + 1}/${leagueBatches.length} (${batch.rowCount} rows, ${batch.paramCount} params)`, async () => {
        await client!.query(batch.sql, batch.values);
      });
    }
    for (const [index, batch] of teamBatches.entries()) {
      await runTimed(`${trialLabel} UPSERT teams batch ${index + 1}/${teamBatches.length} (${batch.rowCount} rows, ${batch.paramCount} params)`, async () => {
        await client!.query(batch.sql, batch.values);
      });
    }

    log(`${trialLabel} UPSERT teams completed. Rolling back intentionally (no DB changes should persist).`);
    await runTimed(`${trialLabel} ROLLBACK`, async () => { await client!.query("ROLLBACK"); });
    transactionStarted = false;

    const durationMs = Date.now() - startedAt;
    log(`=== ${trialLabel} RESULT: OK (${durationMs} ms total, pg backend PID=${pgBackendPid}) ===`);
    return { ok: true, durationMs, pgBackendPid };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log(`${trialLabel} ERROR (pg backend PID=${pgBackendPid}): ${message}`);
    if (transactionStarted && client && !clientHadError) {
      try { await runTimed(`${trialLabel} ROLLBACK (after error)`, async () => { await client!.query("ROLLBACK"); }); } catch { /* logged by runTimed */ }
    } else if (transactionStarted && clientHadError) {
      log(`${trialLabel} ROLLBACK skipped (connection is not usable after client error).`);
    }
    const durationMs = Date.now() - startedAt;
    log(`=== ${trialLabel} RESULT: FAILED (${durationMs} ms total, pg backend PID=${pgBackendPid}) ===`);
    return { ok: false, durationMs, errorMessage: message, pgBackendPid };
  } finally {
    if (client) {
      client.removeListener("error", onClientError);
      // Always destroy the physical connection for diagnostics so the next trial
      // cannot reuse the same backend PID (even after a successful ROLLBACK).
      client.release(true);
      log(`${trialLabel} client released (pg backend PID=${pgBackendPid}, discarded=true, forcedDestroy=true).`);
    } else {
      log(`${trialLabel} no client to release.`);
    }
  }
}

async function main(): Promise<void> {
  log("Diagnostic script started (teams batch size trials; no data will be committed).");
  log(`DB config: DATABASE_URL ${config.databaseUrl ? "is set" : "is NOT set"}, SSL=${String(config.dbSsl)}, pool max=1, keepAlive=true.`);

  if (!config.databaseUrl) throw new Error("DATABASE_URL is not configured. Set it in backend/.env before running diagnostics.");

  const data = await loadSeedData();
  log(`Loaded demo rows: leagues=${data.leagues.length}, teams=${data.teams.length}`);
  const leaguesById = new Set(data.leagues.map((league) => league.id));
  for (const team of data.teams) {
    if (!leaguesById.has(team.leagueId)) throw new Error(`Team "${team.id}" references missing league "${team.leagueId}".`);
  }
  log("Reference check passed (every team.leagueId exists in leagues).");

  const requestedBatchSizes = [1, 5, 10, 15];
  const results: Array<{ batchSize: number; ok: boolean; durationMs: number; errorMessage?: string; pgBackendPid?: string }> = [];

  for (const [index, batchSize] of requestedBatchSizes.entries()) {
    const teamsBatch = data.teams.slice(0, batchSize);
    if (teamsBatch.length !== batchSize) log(`Requested batch size ${batchSize} but only ${teamsBatch.length} team rows available; running available rows.`);
    const result = await runTrial({ trialIndex: index + 1, totalTrials: requestedBatchSizes.length, batchSize, leagues: data.leagues, teamsBatch });
    results.push({ batchSize, ...result });
    if (!result.ok) log(`Trial for batch size ${batchSize} failed; continuing with next trial on a new connection.`);
  }

  log("=== SUMMARY ===");
  for (const result of results) {
    log(`Batch ${result.batchSize}: ${result.ok ? "OK" : "FAILED"} (${result.durationMs} ms, pg backend PID=${result.pgBackendPid ?? "unknown"})${result.errorMessage ? ` - ${result.errorMessage}` : ""}`);
  }
  const uniquePids = new Set(results.map((r) => r.pgBackendPid).filter((pid): pid is string => Boolean(pid) && pid !== "unknown"));
  log(`Observed PostgreSQL backend PIDs: ${[...uniquePids].join(", ") || "none"} (unique count=${uniquePids.size})`);

  const failed = results.filter((r) => !r.ok);
  if (failed.length > 0) throw new Error(`One or more trials failed (${failed.map((r) => r.batchSize).join(", ")}).`);
  log("All trials completed successfully.");
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[diagnose] FAILED: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabasePool().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[diagnose] Failed to close pool cleanly: ${message}`);
      process.exitCode = 1;
    });
  });
