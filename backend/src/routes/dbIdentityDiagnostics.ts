import { timingSafeEqual } from "node:crypto";
import { Router, type NextFunction, type Request, type RequestHandler, type Response } from "express";
import { pool } from "../config/db";
import { requireAuth } from "../middleware/auth";
import { AppError } from "../middleware/error";
import { asyncHandler } from "../utils/asyncHandler";
import { ok } from "../utils/http";

/**
 * Temporary, undisclosed diagnostic route. Remove this module, its mount in
 * routes/index.ts and the matching test once database identity is verified.
 */
export const DB_IDENTITY_DIAGNOSTICS_PATH = "/_internal/db-identity-4f7c9a2e6b1d8c3f";

export const DB_IDENTITY_SQL = `SELECT
  current_database() AS database_name,
  current_user AS database_user,
  current_schema() AS schema_name,
  inet_server_addr()::text AS server_address,
  inet_server_port() AS server_port,
  (
    SELECT oid
    FROM pg_database
    WHERE datname = current_database()
  ) AS database_oid,
  current_setting('server_version_num') AS server_version;`;

export const DB_COUNTS_SQL = `SELECT
  (SELECT COUNT(*) FROM public.leagues) AS leagues_count,
  (SELECT COUNT(*) FROM public.teams) AS teams_count,
  (SELECT COUNT(*) FROM public.team_leagues) AS team_leagues_count,
  (SELECT COUNT(*) FROM public.matches) AS matches_count;`;

export type DiagnosticQuery = (
  text: string,
) => Promise<{ rows: Record<string, unknown>[] }>;

export interface DatabaseIdentity {
  database_name: string;
  database_user: string;
  schema_name: string;
  server_address: string | null;
  server_port: number | null;
  database_oid: number;
  server_version: string;
}

export interface DatabaseCounts {
  leagues_count: string;
  teams_count: string;
  team_leagues_count: string;
  matches_count: string;
}

export interface DatabaseIdentityDiagnostics {
  identity: DatabaseIdentity;
  counts: DatabaseCounts;
}

async function queryWithPool(text: string): Promise<{ rows: Record<string, unknown>[] }> {
  const result = await pool.query(text);
  return { rows: result.rows as Record<string, unknown>[] };
}

export async function fetchDatabaseIdentity(
  query: DiagnosticQuery = queryWithPool,
): Promise<DatabaseIdentityDiagnostics> {
  const identityResult = await query(DB_IDENTITY_SQL);
  const countsResult = await query(DB_COUNTS_SQL);
  const identityRow = identityResult.rows[0];
  const countsRow = countsResult.rows[0];

  if (!identityRow || !countsRow) {
    throw new Error("Diagnostic query returned no rows");
  }

  return {
    identity: {
      database_name: String(identityRow.database_name),
      database_user: String(identityRow.database_user),
      schema_name: String(identityRow.schema_name),
      server_address:
        identityRow.server_address === null || identityRow.server_address === undefined
          ? null
          : String(identityRow.server_address),
      server_port:
        identityRow.server_port === null || identityRow.server_port === undefined
          ? null
          : Number(identityRow.server_port),
      database_oid: Number(identityRow.database_oid),
      server_version: String(identityRow.server_version),
    },
    counts: {
      leagues_count: String(countsRow.leagues_count),
      teams_count: String(countsRow.teams_count),
      team_leagues_count: String(countsRow.team_leagues_count),
      matches_count: String(countsRow.matches_count),
    },
  };
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 5;
const DIAGNOSTICS_TOKEN_ENV = "DB_IDENTITY_DIAGNOSTICS_TOKEN";
const DIAGNOSTICS_TOKEN_HEADER = "x-db-diagnostics-token";

function readConfiguredDiagnosticsToken(): string | null {
  const raw = process.env[DIAGNOSTICS_TOKEN_ENV];
  if (typeof raw !== "string") return null;
  const token = raw.trim();
  if (token.length === 0 || /[\r\n\0]/.test(token)) return null;
  return token;
}

function constantTimeTokenEquals(provided: string, expected: string): boolean {
  const providedBuffer = Buffer.from(provided, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (providedBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(providedBuffer, expectedBuffer);
}

export interface DbIdentityDiagnosticsRouterOptions {
  query?: DiagnosticQuery;
  auth?: RequestHandler;
}

export function createDbIdentityDiagnosticsRouter(
  options: DbIdentityDiagnosticsRouterOptions = {},
): Router {
  const query = options.query ?? queryWithPool;
  const auth = options.auth ?? requireAuth;
  const router = Router();
  const rateWindows = new Map<string, { startedAt: number; count: number }>();

  function requireDiagnosticsToken(req: Request, _res: Response, next: NextFunction): void {
    const expected = readConfiguredDiagnosticsToken();
    const provided = req.headers[DIAGNOSTICS_TOKEN_HEADER];
    if (
      expected === null ||
      typeof provided !== "string" ||
      !constantTimeTokenEquals(provided, expected)
    ) {
      next(new AppError("Route not found", { statusCode: 404, expose: true }));
      return;
    }
    next();
  }

  function rateLimit(_req: Request, res: Response, next: NextFunction): void {
    const userId = res.locals.userId;
    if (typeof userId !== "string" || userId.length === 0) {
      next(new AppError("Unauthorized", { statusCode: 401, expose: true }));
      return;
    }

    const now = Date.now();
    const current = rateWindows.get(userId);
    if (!current || now - current.startedAt >= RATE_LIMIT_WINDOW_MS) {
      if (rateWindows.size > 1000) {
        for (const [key, entry] of rateWindows) {
          if (now - entry.startedAt >= RATE_LIMIT_WINDOW_MS) rateWindows.delete(key);
        }
      }
      rateWindows.set(userId, { startedAt: now, count: 1 });
      next();
      return;
    }

    if (current.count >= RATE_LIMIT_MAX_REQUESTS) {
      res.setHeader(
        "Retry-After",
        String(Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - current.startedAt)) / 1000))),
      );
      next(new AppError("Too many diagnostic requests", { statusCode: 429, expose: true }));
      return;
    }

    current.count += 1;
    next();
  }

  router.use(auth);
  router.get(
    "/",
    (_req, res, next) => {
      res.setHeader("Cache-Control", "no-store");
      next();
    },
    requireDiagnosticsToken,
    rateLimit,
    asyncHandler(async (_req, res) => {
      let diagnostics: DatabaseIdentityDiagnostics;
      try {
        diagnostics = await fetchDatabaseIdentity(query);
      } catch {
        throw new AppError("Database identity diagnostics unavailable", {
          statusCode: 503,
          expose: true,
        });
      }
      res.json(ok(diagnostics));
    }),
  );

  return router;
}

export const dbIdentityDiagnosticsRouter = createDbIdentityDiagnosticsRouter();
