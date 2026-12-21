import { CommitOutcomeUnknownError } from "../src/db/transaction";

const RETRYABLE_NETWORK_ERROR_CODES = new Set([
  "ECONNRESET",
  "ETIMEDOUT",
  "EPIPE",
  "ECONNREFUSED",
]);

function errorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

/**
 * Seed may retry after a confirmed rollback/connection loss, but never after an
 * unknown COMMIT outcome: the first transaction might already be committed.
 */
export function isRetryableSeedError(error: unknown): boolean {
  if (error instanceof CommitOutcomeUnknownError) return false;
  const code = errorCode(error);
  if (code === "COMMIT_OUTCOME_UNKNOWN") return false;
  return code !== undefined && RETRYABLE_NETWORK_ERROR_CODES.has(code);
}
