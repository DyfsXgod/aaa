import type { KeyObject } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { AppError } from "../middleware/error";
import { JwksKeyResolver, JwksUnavailableError, UnknownSigningKeyError } from "./jwks";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ASYMMETRIC_ALGORITHMS = new Set(["ES256", "RS256"]);
const ALLOWED_ALGORITHMS = new Set(["HS256", "ES256", "RS256"]);

export interface AccessTokenVerifierOptions {
  /** JWKS key resolver for asymmetric (ES256/RS256) Supabase tokens. */
  jwks?: JwksKeyResolver | null;
  /** Legacy HS256 shared secret (Supabase "Previous signing key"). */
  jwtSecret?: string;
}

function unauthorized(message = "Invalid or expired access token"): AppError {
  return new AppError(message, { statusCode: 401, expose: true });
}

/**
 * Verifies a Supabase Auth access token.
 *
 * - Algorithm is taken from the token header only to *look up* a verifier, and
 *   must be in the strict allowlist {HS256, ES256, RS256}. `alg: none` and any
 *   other algorithm are rejected; the algorithm passed to `jwt.verify` is the
 *   exact allowlisted value.
 * - ES256/RS256 tokens are verified with a public key from the project JWKS
 *   (`${SUPABASE_URL}/auth/v1/.well-known/jwks.json`), selected by `kid`.
 * - HS256 tokens are verified only with the server-side SUPABASE_JWT_SECRET.
 * - `exp` and `nbf` are checked; an explicit numeric `exp` is required.
 * - The returned user id is the verified `sub` claim (UUID only).
 */
export async function verifyAccessToken(
  token: string,
  options: AccessTokenVerifierOptions,
): Promise<string> {
  if (!options.jwks && !options.jwtSecret) {
    throw new AppError("Authentication is not configured on the server", {
      statusCode: 503,
      expose: true,
    });
  }

  let decoded: jwt.Jwt | null;
  try {
    decoded = jwt.decode(token, { complete: true });
  } catch {
    throw unauthorized();
  }
  if (!decoded || typeof decoded !== "object") throw unauthorized();

  const header = decoded.header as { alg?: unknown; kid?: unknown };
  if (!header || typeof header !== "object") throw unauthorized();
  const alg = header.alg;
  if (typeof alg !== "string" || !ALLOWED_ALGORITHMS.has(alg)) throw unauthorized();

  let key: string | KeyObject;
  if (alg === "HS256") {
    if (!options.jwtSecret) throw unauthorized();
    key = options.jwtSecret;
  } else {
    if (!ASYMMETRIC_ALGORITHMS.has(alg)) throw unauthorized();
    if (!options.jwks) throw unauthorized();
    const kid = header.kid;
    if (typeof kid !== "string" || kid.trim().length === 0) throw unauthorized();
    try {
      key = await options.jwks.getKey(kid, alg);
    } catch (error) {
      if (error instanceof UnknownSigningKeyError) throw unauthorized();
      if (error instanceof JwksUnavailableError) {
        throw new AppError("Authentication service temporarily unavailable", {
          statusCode: 503,
          expose: true,
        });
      }
      throw new AppError("Authentication service temporarily unavailable", {
        statusCode: 503,
        expose: true,
      });
    }
  }

  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, key, { algorithms: [alg as jwt.Algorithm] });
  } catch {
    throw unauthorized();
  }

  if (typeof payload !== "object" || payload === null) {
    throw new AppError("Invalid access token payload", { statusCode: 401, expose: true });
  }

  // Require an explicit numeric expiry so tokens without `exp` are rejected.
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp)) {
    throw unauthorized();
  }

  if (typeof payload.sub !== "string" || !UUID_PATTERN.test(payload.sub)) {
    throw new AppError("Invalid access token subject", { statusCode: 401, expose: true });
  }

  return payload.sub;
}

/**
 * Express middleware factory: verifies `Authorization: Bearer <Supabase access
 * token>` (JWKS ES256/RS256 or legacy HS256) and sets `res.locals.userId` from
 * the verified `sub` claim only. Never reads a user id from body/query.
 */
export function createRequireAuth(
  getOptions: () => AccessTokenVerifierOptions,
): (req: Request, res: Response, next: NextFunction) => void {
  return function requireAuth(req: Request, res: Response, next: NextFunction): void {
    void (async () => {
      try {
        const header = req.headers.authorization;
        if (!header || !header.startsWith("Bearer ")) {
          throw new AppError("Missing access token", { statusCode: 401, expose: true });
        }
        const token = header.slice("Bearer ".length).trim();
        if (!token) {
          throw new AppError("Missing access token", { statusCode: 401, expose: true });
        }

        const userId = await verifyAccessToken(token, getOptions());

        res.locals.userId = userId;
        next();
      } catch (error) {
        next(error);
      }
    })();
  };
}
