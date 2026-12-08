import { Pool } from "pg";
import { config } from "./env";

type PgSslConfig = false | { rejectUnauthorized: false };

const sslConfig: PgSslConfig = config.dbSsl ? { rejectUnauthorized: false } : false;

export const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: sslConfig,
  max: 1,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
});

pool.on("error", (error: Error) => {
  // Prevents unhandled pool errors from crashing the process unexpectedly.
  console.error("[db] Unexpected idle client error", error);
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
