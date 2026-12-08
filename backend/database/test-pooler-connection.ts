import "dotenv/config";
import { performance } from "node:perf_hooks";
import { Client, type QueryResultRow } from "pg";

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

async function runTimedQuery<T extends QueryResultRow>(client: Client, label: string, sql: string): Promise<T[]> {
  const start = performance.now();
  console.log(`[pooler-test] Running: ${label}`);
  try {
    const result = await client.query<T>(sql);
    const durationMs = Math.round(performance.now() - start);
    console.log(`[pooler-test] ${label} OK (${durationMs} ms)`);
    return result.rows;
  } catch (error) {
    const durationMs = Math.round(performance.now() - start);
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[pooler-test] ${label} FAILED (${durationMs} ms): ${message}`);
    throw error;
  }
}

async function main(): Promise<void> {
  const databaseUrl = readEnv("DATABASE_URL");
  const sslOverride = parseBoolean(readEnv("DB_SSL"));

  console.log("[pooler-test] Starting pooler PostgreSQL connection test (read-only).");

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured. Set it in backend/.env for this test.");
  }

  const useSsl = sslOverride ?? !isLocalDatabaseHost(databaseUrl);
  console.log(`[pooler-test] Target (safe): ${maskConnectionTarget(databaseUrl)}`);
  console.log(`[pooler-test] SSL enabled: ${String(useSsl)} (DB_SSL override: ${sslOverride === undefined ? "not set" : String(sslOverride)})`);
  console.log("[pooler-test] connectionTimeoutMillis: 10000");

  const client = new Client({
    connectionString: databaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 10000,
  });

  let connected = false;
  try {
    const connectStart = performance.now();
    console.log("[pooler-test] Connecting...");
    await client.connect();
    connected = true;
    const connectMs = Math.round(performance.now() - connectStart);
    console.log(`[pooler-test] Connected successfully (${connectMs} ms).`);

    const selectOneRows = await runTimedQuery<{ ok: number }>(client, "SELECT 1", "SELECT 1 AS ok");
    console.log(`[pooler-test] SELECT 1 row: ${JSON.stringify(selectOneRows[0] ?? null)}`);

    const infoRows = await runTimedQuery<{ current_database: string; current_user: string }>(
      client,
      "SELECT current_database(), current_user",
      "SELECT current_database(), current_user",
    );
    const info = infoRows[0];
    console.log("[pooler-test] Connection info:");
    console.log(`  current_database: ${info?.current_database ?? "unknown"}`);
    console.log(`  current_user: ${info?.current_user ?? "unknown"}`);

    console.log("[pooler-test] SUCCESS: pooler connection test completed.");
  } finally {
    if (connected) {
      console.log("[pooler-test] Closing connection...");
    }
    await client.end().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[pooler-test] Failed to close connection cleanly: ${message}`);
    });
    console.log("[pooler-test] Connection closed.");
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[pooler-test] FAILED: ${message}`);
  process.exitCode = 1;
});
