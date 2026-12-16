import "dotenv/config";

function readEnv(name: string): string | undefined {
  const value = process.env[name];
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parsePort(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 65535) {
    throw new Error(`Invalid PORT value: "${value}"`);
  }
  return parsed;
}

function parseBoolean(value: string | undefined): boolean | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  throw new Error(`Invalid boolean value: "${value}"`);
}

function parseIntegerInRange(
  value: string | undefined,
  fallback: number,
  name: string,
  min: number,
  max: number,
): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error(`Invalid ${name} value: "${value}"`);
  }
  return parsed;
}

function parseCorsOrigins(value: string | undefined): string[] {
  if (!value) return ["http://localhost:5173"];
  const origins = value.split(",").map((origin) => origin.trim()).filter(Boolean);
  if (origins.length === 0) {
    throw new Error("CORS_ORIGIN must contain at least one origin or be omitted");
  }
  return origins;
}

function isLocalDatabaseHost(databaseUrl: string): boolean {
  try {
    const host = new URL(databaseUrl).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

const databaseUrl = readEnv("DATABASE_URL");
const dbSslOverride = parseBoolean(readEnv("DB_SSL"));

export const config = {
  nodeEnv: readEnv("NODE_ENV") ?? "development",
  port: parsePort(readEnv("PORT"), 4000),
  databaseUrl,
  corsOrigins: parseCorsOrigins(readEnv("CORS_ORIGIN")),
  dbSsl: dbSslOverride ?? (databaseUrl ? !isLocalDatabaseHost(databaseUrl) : false),
  footballApi: {
    key: readEnv("FOOTBALL_API_KEY"),
    baseUrl: readEnv("FOOTBALL_API_BASE_URL") ?? "https://v3.football.api-sports.io",
    timeoutMs: parseIntegerInRange(readEnv("FOOTBALL_API_TIMEOUT_MS"), 15_000, "FOOTBALL_API_TIMEOUT_MS", 1_000, 120_000),
    maxRetries: parseIntegerInRange(readEnv("FOOTBALL_API_MAX_RETRIES"), 3, "FOOTBALL_API_MAX_RETRIES", 0, 10),
    minIntervalMs: parseIntegerInRange(readEnv("FOOTBALL_API_MIN_INTERVAL_MS"), 500, "FOOTBALL_API_MIN_INTERVAL_MS", 0, 60_000),
    dailyLimit: parseIntegerInRange(readEnv("FOOTBALL_API_DAILY_LIMIT"), 100, "FOOTBALL_API_DAILY_LIMIT", 1, 1_000_000),
    syncMaxRequests: parseIntegerInRange(readEnv("FOOTBALL_API_SYNC_MAX_REQUESTS"), 40, "FOOTBALL_API_SYNC_MAX_REQUESTS", 1, 10_000),
  },
  pitchApi: {
    key: readEnv("PITCH_API_KEY"),
    baseUrl: readEnv("PITCH_API_BASE_URL") ?? "https://api.pitchapi.dev/v1",
    timeoutMs: parseIntegerInRange(readEnv("PITCH_API_TIMEOUT_MS"), 20_000, "PITCH_API_TIMEOUT_MS", 1_000, 120_000),
  },
  supabase: {
    // Project base URL; the backend derives the JWKS URL from it:
    // ${SUPABASE_URL}/auth/v1/.well-known/jwks.json (ES256/RS256 verification).
    url: readEnv("SUPABASE_URL"),
    // Optional legacy HMAC secret (Supabase "Previous signing key", HS256).
    // Kept server-side only; never exposed to the frontend.
    jwtSecret: readEnv("SUPABASE_JWT_SECRET"),
  },
} as const;

export type AppConfig = typeof config;
