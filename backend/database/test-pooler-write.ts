import "dotenv/config";
import { performance } from "node:perf_hooks";
import { Client } from "pg";

function readEnv(name: string): string | undefined {
  const value = process.env[name];
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseBoolean(value: string | undefined): boolean | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  throw new Error(`Invalid boolean value for DB_SSL: "${value}"`);
}

function isLocalDatabaseHost(databaseUrl: string): boolean {
  try {
    const host = new URL(databaseUrl).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

function maskConnectionTarget(databaseUrl: string): string {
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname || "unknown-host";
    const port = parsed.port || "5432";
    const dbName = parsed.pathname.replace(/^\//, "") || "unknown-db";
    return `${host}:${port}/${dbName}`;
  } catch {
    return "invalid connection string format (details hidden)";
  }
}

function log(message: string): void {
  console.log(`[pooler-write-test][${new Date().toISOString()}] ${message}`);
}

async function runTimed(label: string, fn: () => Promise<void>): Promise<void> {
  const start = performance.now();
  log(`${label} START`);
  try {
    await fn();
    const durationMs = Math.round(performance.now() - start);
    log(`${label} OK (${durationMs} ms)`);
  } catch (error) {
    const durationMs = Math.round(performance.now() - start);
    const message = error instanceof Error ? error.message : String(error);
    log(`${label} FAILED (${durationMs} ms): ${message}`);
    throw error;
  }
}

async function main(): Promise<void> {
  const databaseUrl = readEnv("DATABASE_URL");
  const sslOverride = parseBoolean(readEnv("DB_SSL"));

  log("Starting pooler write-safety diagnostic (read-only effect; all writes rolled back).");

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured. Set it in backend/.env for this test.");
  }

  const useSsl = sslOverride ?? !isLocalDatabaseHost(databaseUrl);
  log(`Target (safe): ${maskConnectionTarget(databaseUrl)}`);
  log(`SSL enabled: ${String(useSsl)} (DB_SSL override: ${sslOverride === undefined ? "not set" : String(sslOverride)})`);
  log("connectionTimeoutMillis: 10000");

  const client = new Client({
    connectionString: databaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 10_000,
  });

  let clientHadError = false;
  client.on("error", (error: Error) => {
    clientHadError = true;
    console.error(`[pooler-write-test][${new Date().toISOString()}] Client error event: ${error.message}`);
  });

  let connected = false;
  let transactionOpen = false;

  try {
    await runTimed("CONNECT", async () => {
      await client.connect();
    });
    connected = true;

    // Transaction 1: simple transaction sanity check
    log("=== Transaction 1: BEGIN -> SELECT 1 -> ROLLBACK ===");
    await runTimed("TX1 BEGIN", async () => {
      await client.query("BEGIN");
    });
    transactionOpen = true;

    await runTimed("TX1 SELECT 1", async () => {
      const result = await client.query<{ ok: number }>("SELECT 1 AS ok");
      log(`TX1 SELECT 1 row: ${JSON.stringify(result.rows[0] ?? null)}`);
    });

    await runTimed("TX1 ROLLBACK", async () => {
      await client.query("ROLLBACK");
    });
    transactionOpen = false;
    log("=== Transaction 1 completed (rolled back) ===");

    // Transaction 2: safe write test using TEMP table (rolled back)
    log("=== Transaction 2: TEMP TABLE write test (will ROLLBACK) ===");
    await runTimed("TX2 BEGIN", async () => {
      await client.query("BEGIN");
    });
    transactionOpen = true;

    await runTimed("TX2 CREATE TEMP TABLE footly_connection_test", async () => {
      await client.query("CREATE TEMP TABLE footly_connection_test (id integer)");
    });

    await runTimed("TX2 INSERT INTO footly_connection_test", async () => {
      await client.query("INSERT INTO footly_connection_test (id) VALUES (1)");
    });

    await runTimed("TX2 SELECT COUNT(*) FROM footly_connection_test", async () => {
      const result = await client.query<{ count: string }>("SELECT COUNT(*)::text AS count FROM footly_connection_test");
      log(`TX2 COUNT(*) row: ${JSON.stringify(result.rows[0] ?? null)}`);
    });

    await runTimed("TX2 ROLLBACK", async () => {
      await client.query("ROLLBACK");
    });
    transactionOpen = false;
    log("=== Transaction 2 completed (rolled back; temp table should not persist) ===");

    log(`SUCCESS: diagnostic completed (clientHadError=${String(clientHadError)}).`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log(`ERROR: ${message}`);
    if (transactionOpen && !clientHadError) {
      try {
        await runTimed("ROLLBACK (after error)", async () => {
          await client.query("ROLLBACK");
        });
      } catch {
        // runTimed already logged the rollback failure
      }
    } else if (transactionOpen && clientHadError) {
      log("ROLLBACK skipped (connection is not usable after client error).");
    }
    throw error;
  } finally {
    if (connected) {
      await runTimed("CLOSE CONNECTION (client.end)", async () => {
        await client.end();
      }).catch(() => {
        // close failure already logged
      });
    } else {
      log("CLOSE CONNECTION skipped (client was never connected).");
    }
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[pooler-write-test] FAILED: ${message}`);
  process.exitCode = 1;
});
