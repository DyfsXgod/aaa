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
  colors: {
    primary: string;
    secondary: string;
    accent: string;
  };
  form: FormResult[];
}

interface SeedData {
  leagues: League[];
  teams: Team[];
}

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
    try {
      const stat = await fs.stat(candidate);
      if (stat.isDirectory()) return candidate;
    } catch {
      // try next
    }
  }
  throw new Error(`Frontend demo data directory not found. Tried:\n${candidates.map((c) => `- ${c}`).join("\n")}`);
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function logStage(message: string): void {
  console.log(`[diagnose][${new Date().toISOString()}] ${message}`);
}

async function runTimed<T>(label: string, fn: () => Promise<T>): Promise<T> {
  const start = performance.now();
  logStage(`${label}...`);
  try {
    const result = await fn();
    const ms = Math.round(performance.now() - start);
    logStage(`${label} OK (${ms} ms)`);
    return result;
  } catch (error) {
    const ms = Math.round(performance.now() - start);
    const message = error instanceof Error ? error.message : String(error);
    logStage(`${label} FAILED (${ms} ms): ${message}`);
    throw error;
  }
}

function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (chunkSize <= 0) throw new Error("chunkSize must be greater than 0");
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += chunkSize) {
    chunks.push(items.slice(index, index + chunkSize));
  }
  return chunks;
}

type SqlBatch = { sql: string; values: unknown[]; rowCount: number; paramCount: number };

function buildUpsertBatches<T>(params: {
  table: string;
  columns: string[];
  conflictColumns: string[];
  rows: T[];
  toValues: (row: T) => unknown[];
}): SqlBatch[] {
  const { table, columns, conflictColumns, rows, toValues } = params;
  if (rows.length === 0) return [];

  // Same safe margin as seed.ts to keep SQL shape identical.
  const maxParamsPerQuery = 60000;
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
    const placeholders = chunk
      .map((row, rowIndex) => {
        const rowValues = toValues(row);
        if (rowValues.length !== columns.length) {
          throw new Error(
            `Column/value count mismatch for ${table} (expected ${columns.length}, got ${rowValues.length}).`,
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

    return { sql, values, rowCount: chunk.length, paramCount: values.length };
  });
}

async function loadSeedData(): Promise<SeedData> {
  const dataDir = await resolveDataDir();
  logStage(`Data dir: ${dataDir}`);

  const leaguesMod = await runTimed("Load leagues demo data", async () =>
    importDataModule<{ leagues?: unknown }>(path.join(dataDir, "leagues.ts")),
  );
  const teamsMod = await runTimed("Load teams demo data", async () =>
    importDataModule<{ teams?: unknown }>(path.join(dataDir, "teams.ts")),
  );

  const leagues = asArray<League>(leaguesMod.leagues, "leagues");
  const teams = asArray<Team>(teamsMod.teams, "teams");
  return { leagues, teams };
}

async function main(): Promise<void> {
  logStage("Diagnostic script started (no data will be committed).");
  logStage(
    `DB config: DATABASE_URL ${config.databaseUrl ? "is set" : "is NOT set"}, SSL=${String(config.dbSsl)}, pool max=1, keepAlive=true.`,
  );

  if (!config.databaseUrl) {
    throw new Error("DATABASE_URL is not configured. Set it in backend/.env before running diagnostics.");
  }

  const data = await loadSeedData();
  logStage(`Loaded demo rows: leagues=${data.leagues.length}, teams=${data.teams.length}`);

  const leaguesById = new Set(data.leagues.map((league) => league.id));
  for (const team of data.teams) {
    if (!leaguesById.has(team.leagueId)) {
      throw new Error(`Team "${team.id}" references missing league "${team.leagueId}".`);
    }
  }
  logStage("Reference check passed (every team.leagueId exists in leagues).");

  // Exact same column lists/mappers as backend/database/seed.ts
  const leagueBatches = buildUpsertBatches({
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

  const teamBatches = buildUpsertBatches({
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

  logStage(
    `Prepared SQL batches: leagues=${leagueBatches.length} (rows=${data.leagues.length}, params=${leagueBatches[0]?.paramCount ?? 0}), teams=${teamBatches.length} (rows=${data.teams.length}, params=${teamBatches[0]?.paramCount ?? 0})`,
  );
  for (const [index, batch] of leagueBatches.entries()) {
    logStage(`Leagues batch ${index + 1}/${leagueBatches.length} shape: rows=${batch.rowCount}, params=${batch.paramCount}, sqlLength=${batch.sql.length}`);
  }
  for (const [index, batch] of teamBatches.entries()) {
    logStage(`Teams batch ${index + 1}/${teamBatches.length} shape: rows=${batch.rowCount}, params=${batch.paramCount}, sqlLength=${batch.sql.length}`);
  }

  const client = await runTimed("Connect pg client from pool", async () => pool.connect());
  let transactionStarted = false;
  let clientHadError = false;

  const onClientError = (error: Error): void => {
    clientHadError = true;
    console.error(`[diagnose][${new Date().toISOString()}] Client error event: ${error.message}`);
  };
  client.on("error", onClientError);

  try {
    await runTimed("BEGIN", async () => {
      await client.query("BEGIN");
    });
    transactionStarted = true;

    for (const [index, batch] of leagueBatches.entries()) {
      await runTimed(`UPSERT leagues batch ${index + 1}/${leagueBatches.length} (${batch.rowCount} rows, ${batch.paramCount} params)`, async () => {
        await client.query(batch.sql, batch.values);
      });
    }

    for (const [index, batch] of teamBatches.entries()) {
      await runTimed(`UPSERT teams batch ${index + 1}/${teamBatches.length} (${batch.rowCount} rows, ${batch.paramCount} params)`, async () => {
        await client.query(batch.sql, batch.values);
      });
    }

    logStage("UPSERT teams completed inside transaction. Rolling back intentionally (no DB changes should persist).");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logStage(`Error during diagnostic sequence: ${message}`);
    throw error;
  } finally {
    if (transactionStarted && !clientHadError) {
      await runTimed("ROLLBACK", async () => {
        await client.query("ROLLBACK");
      }).catch(() => {
        // rollback failure is logged by runTimed; connection may already be broken
      });
    } else if (transactionStarted && clientHadError) {
      logStage("ROLLBACK skipped (connection is not usable after client error).");
    } else {
      logStage("ROLLBACK skipped (transaction was not started).");
    }

    client.removeListener("error", onClientError);
    client.release(clientHadError);
    logStage(`Client released (discarded=${clientHadError}).`);
  }

  logStage("Diagnostic finished.");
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
