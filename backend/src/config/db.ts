
import { Pool } from "pg";
import { config } from "./env";

type PgSslConfig = false | { rejectUnauthorized: false };

const sslConfig: PgSslConfig = config.dbSsl
  ? { rejectUnauthorized: false }
  : false;

// The backend connects directly with the PostgreSQL role from DATABASE_URL.
// RLS policies on profiles/user_favorites only apply to non-owner roles
// without BYPASSRLS (e.g. anon/authenticated through Supabase PostgREST);
// privileged server roles (postgres, BYPASSRLS) bypass RLS, so application
// queries must always scope rows by the verified JWT user id.
export const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: sslConfig,
  max: 5,
  min: 0,
  idleTimeoutMillis: 15_000,
  connectionTimeoutMillis: 10_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 5_000,
});

pool.on("error", (error: Error) => {
  console.error("[db] Unexpected idle client error:", error.message);
});

export async function checkDatabaseConnection(): Promise<void> {
  if (!config.databaseUrl) {
    throw new Error("DATABASE_URL is not configured");
  }

  await pool.query("SELECT 1");
}

export async function closeDatabasePool(): Promise<void> {
  await pool.end();
}
