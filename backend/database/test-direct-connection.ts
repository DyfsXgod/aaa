import "dotenv/config";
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
  throw new Error(`Invalid boolean value for ${"DB_SSL"}: "${value}"`);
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

async function main(): Promise<void> {
  const directDatabaseUrl = readEnv("DIRECT_DATABASE_URL");
  const sslOverride = parseBoolean(readEnv("DB_SSL"));

  console.log("[direct-test] Starting direct PostgreSQL connection test (read-only).");

  if (!directDatabaseUrl) {
    throw new Error("DIRECT_DATABASE_URL is not configured. Set it in backend/.env for this test.");
  }

  const useSsl = sslOverride ?? !isLocalDatabaseHost(directDatabaseUrl);
  console.log(`[direct-test] Target (safe): ${maskConnectionTarget(directDatabaseUrl)}`);
  console.log(`[direct-test] SSL enabled: ${String(useSsl)} (DB_SSL override: ${sslOverride === undefined ? "not set" : String(sslOverride)})`);

  const client = new Client({
    connectionString: directDatabaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 10_000,
  });

  let connected = false;
  try {
    console.log("[direct-test] Connecting...");
    await client.connect();
    connected = true;
    console.log("[direct-test] Connected successfully.");

    console.log("[direct-test] Running: SELECT 1");
    const selectOne = await client.query<{ ok: number }>("SELECT 1 AS ok");
    console.log(`[direct-test] SELECT 1 result: ${JSON.stringify(selectOne.rows[0] ?? null)}`);

    console.log("[direct-test] Running: SELECT current_database(), current_user, version()");
    const info = await client.query<{ current_database: string; current_user: string; version: string }>(
      "SELECT current_database(), current_user, version()",
    );
    const row = info.rows[0];
    console.log("[direct-test] Connection info:");
    console.log(`  current_database: ${row?.current_database ?? "unknown"}`);
    console.log(`  current_user: ${row?.current_user ?? "unknown"}`);
    console.log(`  version: ${row?.version ?? "unknown"}`);

    console.log("[direct-test] SUCCESS: direct connection test completed.");
  } finally {
    if (connected) {
      console.log("[direct-test] Closing connection...");
    }
    await client.end().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[direct-test] Failed to close connection cleanly: ${message}`);
    });
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[direct-test] FAILED: ${message}`);
  process.exitCode = 1;
});
