import { config } from "../config/env";
import { buildSupabaseJwksUrl, JwksKeyResolver } from "../services/jwks";
import { createRequireAuth, type AccessTokenVerifierOptions } from "../services/accessToken";

let defaultJwksResolver: JwksKeyResolver | null | undefined;

function getDefaultJwksResolver(): JwksKeyResolver | null {
  if (defaultJwksResolver !== undefined) return defaultJwksResolver;

  if (!config.supabase.url) {
    defaultJwksResolver = null;
    return null;
  }
  try {
    defaultJwksResolver = new JwksKeyResolver({
      url: buildSupabaseJwksUrl(config.supabase.url),
    });
  } catch (error) {
    console.error(
      "[auth] Invalid SUPABASE_URL configuration:",
      error instanceof Error ? error.message : "unknown error",
    );
    defaultJwksResolver = null;
  }
  return defaultJwksResolver;
}

function getDefaultOptions(): AccessTokenVerifierOptions {
  return {
    jwks: getDefaultJwksResolver(),
    jwtSecret: config.supabase.jwtSecret,
  };
}

/**
 * Express middleware: verifies `Authorization: Bearer <Supabase access token>`
 * (JWKS ES256/RS256 or legacy HS256) and sets `res.locals.userId` from the
 * verified `sub` claim only. Never reads a user id from the request body/query.
 */
export const requireAuth = createRequireAuth(getDefaultOptions);
