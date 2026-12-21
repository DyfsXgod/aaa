import type { PoolClient } from "pg";
import { pool } from "../config/db";

export type TransactionPool = {
  connect(): Promise<PoolClient>;
};

export class CommitOutcomeUnknownError extends Error {
  readonly code = "COMMIT_OUTCOME_UNKNOWN";

  constructor(cause: Error) {
    super(
      "Transaction COMMIT outcome is unknown because the PostgreSQL connection was lost before the server confirmed the result",
      { cause },
    );
    this.name = "CommitOutcomeUnknownError";
  }
}

function normalizeError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof Error) return error;
  if (typeof error === "string") return new Error(error);
  return new Error(fallbackMessage);
}

const CONNECTION_ERROR_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ECONNABORTED",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ERR_STREAM_DESTROYED",
  "ERR_SOCKET_CLOSED",
  "57P01",
  "57P02",
  "57P03",
]);

export function isConnectionError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" && CONNECTION_ERROR_CODES.has(code.toUpperCase())) {
    return true;
  }
  const message = (error as { message?: unknown }).message;
  return (
    typeof message === "string" &&
    /(ECONNRESET|connection terminated|connection ended|socket hang up|client was closed|connection timeout)/i.test(
      message,
    )
  );
}

/**
 * Runs a unit of work on a single pooled connection. The sync service uses
 * this for batches so a partial write cannot leave a half-updated match.
 */
export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
  dbPool: TransactionPool = pool,
): Promise<T> {
  const client = await dbPool.connect();
  let clientError: Error | undefined;

  const onClientError = (error: Error) => {
    if (!clientError) clientError = error;
  };

  // pg-pool removes its idle error listener when a client is checked out.
  // Keep an active listener so a socket reset cannot crash the process with
  // an unhandled "error" event, and remember the failure to avoid using a
  // connection that is already dead.
  client.on("error", onClientError);

  let releaseError: Error | undefined;
  let commitAttempted = false;

  const throwIfClientLost = () => {
    if (clientError) throw clientError;
  };

  try {
    await client.query("BEGIN");
    throwIfClientLost();

    const result = await work(client);
    throwIfClientLost();

    commitAttempted = true;
    await client.query("COMMIT");
    // COMMIT was confirmed by PostgreSQL. If the socket failed after that
    // confirmation, destroy the client on release but keep the committed result.
    if (clientError) releaseError = clientError;
    return result;
  } catch (error) {
    // A socket error may be delivered only as a rejected query without a
    // preceding "error" event. During/after COMMIT that still means the server
    // may have committed, so never issue ROLLBACK or retry the work.
    const connectionError =
      clientError ??
      (isConnectionError(error)
        ? normalizeError(error, "PostgreSQL connection was lost")
        : undefined);

    if (connectionError) {
      // The connection is dead: do not issue ROLLBACK on it. Releasing with the
      // connection error makes pg-pool destroy the client instead of reusing it.
      releaseError = connectionError;
      if (commitAttempted) {
        throw new CommitOutcomeUnknownError(connectionError);
      }
      throw clientError ?? error;
    }

    try {
      await client.query("ROLLBACK");
      if (clientError) releaseError = clientError;
    } catch (rollbackError) {
      // Keep the original error; destroy the client on release if ROLLBACK
      // failed so a broken connection is not returned to the pool.
      releaseError = clientError ?? normalizeError(rollbackError, "ROLLBACK failed");
    }
    throw error;
  } finally {
    client.removeListener("error", onClientError);
    client.release(releaseError);
  }
}
