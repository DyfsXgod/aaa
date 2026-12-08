import type { QueryResultRow } from "pg";
import { pool } from "../config/db";

const TRANSIENT_CODES = new Set(["ECONNRESET", "ETIMEDOUT", "EPIPE", "ECONNREFUSED"]);

function isTransientNetworkError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" && TRANSIENT_CODES.has(code)) return true;
  const message = (error as { message?: unknown }).message;
  return typeof message === "string" && /timeout exceeded when trying to connect/i.test(message);
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function queryRows<T extends QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  const maxAttempts = 4;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await pool.query<T>(text, values);
      return result.rows;
    } catch (error) {
      if (!isTransientNetworkError(error) || attempt === maxAttempts) throw error;
      console.warn(`[db] transient read error (attempt ${attempt}/${maxAttempts}): ${(error as { code?: string; message?: string }).code ?? (error as { message?: string }).message ?? "unknown"}; retrying...`);
      await sleep(400 * attempt);
    }
  }
  return [];
}

export async function queryOne<T extends QueryResultRow>(text: string, values: unknown[] = []): Promise<T | null> {
  const rows = await queryRows<T>(text, values);
  return rows[0] ?? null;
}
