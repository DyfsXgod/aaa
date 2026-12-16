import type { PoolClient } from "pg";
import { pool } from "../config/db";

/**
 * Runs a unit of work on a single pooled connection. The sync service uses
 * this for batches so a partial write cannot leave a half-updated match.
 */
export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let releaseError: Error | undefined;

  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      // Keep the original error; destroy the client on release if ROLLBACK
      // failed so a broken connection is not returned to the pool.
      releaseError = rollbackError instanceof Error ? rollbackError : new Error("ROLLBACK failed");
    }
    throw error;
  } finally {
    client.release(releaseError);
  }
}
