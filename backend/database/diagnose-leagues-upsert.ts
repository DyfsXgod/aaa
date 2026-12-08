import "dotenv/config";
import { performance } from "node:perf_hooks";
import { promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { closeDatabasePool, pool } from "../src/config/db";
import { config } from "../src/config/env";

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

async function main(): Promise<void> {
  logStage("Diagnostic script started (no data will be committed).");
  logStage(`DB config: DATABASE_URL ${config.databaseUrl ? "is set" : "is NOT set"}, SSL=${String(config.dbSsl)}, pool max=1, keepAlive=true.`);

  if (!config.databaseUrl) {
    throw new Error("DATABASE_URL is not configured. Set it in backend/.env before running diagnostics.");
  }

  const dataDir = await runTimed("Resolve frontend data dir", async () => resolveDataDir());
  logStage(`Data dir: ${dataDir}`);

  const leagues = await runTimed("Load leagues demo data", async () => {
    const leaguesMod = await importDataModule<{ leagues?: unknown }>(path.join(dataDir, "leagues.ts"));
    return asArray<League>(leaguesMod.leagues, "leagues");
  });
  logStage(`Leagues loaded: ${leagues.length} rows, ids=${leagues.map((l) => l.id).join(", ")}`);

  const columns = [
    "id",
    "name",
    "short_name",
    "code",
    "country",
    "country_code",
    "season",
    "color",
    "secondary",
    "accent",
    "description",
  ];
  const conflictColumns = ["id"];
  const conflictSet = new Set(conflictColumns);

  const values: unknown[] = [];
  const placeholders = leagues
    .map((league, rowIndex) => {
      const rowValues = [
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
      ];
      values.push(...rowValues);
      const offset = rowIndex * columns.length;
      return `(${columns.map((_, i) => `$${offset + i + 1}`).join(", ")})`;
    })
    .join(",\n");

  const updateAssignments = columns
    .filter((column) => !conflictSet.has(column))
    .map((column) => `${quoteIdentifier(column)} = EXCLUDED.${quoteIdentifier(column)}`)
    .join(", ");

  const sql = `
INSERT INTO ${quoteIdentifier("leagues")} (${columns.map(quoteIdentifier).join(", ")})
VALUES
${placeholders}
ON CONFLICT (${conflictColumns.map(quoteIdentifier).join(", ")}) DO UPDATE SET
${updateAssignments};
`.trim();

  logStage(`Generated SQL shape: columns=${columns.length}, rows=${leagues.length}, params=${values.length}, sqlLength=${sql.length}`);
  logStage(`SQL preview (no values): INSERT INTO "leagues" (${columns.length} cols) VALUES ${leagues.length} rows ... ON CONFLICT ("id") DO UPDATE SET ${columns.length - conflictColumns.length} cols`);

  const client = await runTimed("Connect pg client from pool", async () => pool.connect());
  let transactionStarted = false;
  let clientHadError = false;

  const onClientError = (error: Error): void => {
    clientHadError = true;
    console.error(`[diagnose][${new Date().toISOString()}] Client error event: ${error.message}`);
  };
  client.on("error", onClientError);

  try {
    await runTimed("SELECT 1", async () => {
      await client.query("SELECT 1 AS ok");
    });

    await runTimed("BEGIN", async () => {
      await client.query("BEGIN");
    });
    transactionStarted = true;

    await runTimed("UPSERT leagues (first batch, same as seed)", async () => {
      await client.query(sql, values);
    });

    logStage("UPSERT leagues completed inside transaction. Rolling back intentionally (no DB changes should persist).");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logStage(`Error during diagnostic sequence: ${message}`);
    throw error;
  } finally {
    if (transactionStarted) {
      await runTimed("ROLLBACK", async () => {
        await client.query("ROLLBACK");
      }).catch(() => {
        // rollback failure is logged by runTimed; connection may already be broken
      });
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
