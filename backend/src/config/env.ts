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

function parseCorsOrigins(value: string | undefined): string[] {
  if (!value) return ["http://localhost:5173"];
  const origins = value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error("CORS_ORIGIN must contain at least one origin or be omitted");
  }

  return origins;
}

function isLocalDatabaseHost(databaseUrl: string): boolean {
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    // If URL parsing fails, default to non-local behavior (safer for managed Postgres).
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
} as const;

export type AppConfig = typeof config;
