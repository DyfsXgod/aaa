export const DEFAULT_CORS_ORIGIN = "http://localhost:5173";
export const LOCAL_DEV_PORT = 5173;

function parseOriginUrl(origin: string): URL | null {
  if (typeof origin !== "string" || origin.length === 0 || origin.length > 2048) {
    return null;
  }
  try {
    const parsed = new URL(origin);
    if (parsed.username || parsed.password) return null;
    // Only accept a serialized origin (no path, query, fragment or trailing slash).
    if (parsed.origin !== origin) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split(".");
  if (parts.length !== 4) return false;
  if (parts.some((part) => !/^\d{1,3}$/.test(part))) return false;
  if (parts.some((part) => part.length > 1 && part.startsWith("0"))) return false;

  const octets = parts.map(Number);
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false;
  }

  const [first, second] = octets;
  return (
    first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}

function isLoopbackHostname(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

/**
 * Automatic local Vite development origins: loopback hosts over HTTP on the
 * standard Vite port only. Private LAN origins must be listed explicitly via
 * CORS_DEV_ORIGINS instead of being accepted automatically.
 */
export function isLocalDevelopmentOrigin(origin: string): boolean {
  const parsed = parseOriginUrl(origin);
  if (!parsed) return false;
  if (parsed.protocol !== "http:") return false;
  if (parsed.port !== String(LOCAL_DEV_PORT)) return false;

  return isLoopbackHostname(parsed.hostname.toLowerCase());
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Parses exact allowed origins. Wildcards are intentionally rejected here and
 * must use CORS_ORIGIN_PATTERNS instead.
 */
export function parseCorsOrigins(value: string | undefined): string[] {
  if (!value) return [DEFAULT_CORS_ORIGIN];

  const origins = value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error("CORS_ORIGIN must contain at least one origin or be omitted");
  }

  for (const origin of origins) {
    if (origin.includes("*")) {
      throw new Error(
        `CORS_ORIGIN does not support wildcard entries: "${origin}". Use CORS_ORIGIN_PATTERNS instead`,
      );
    }
  }

  return origins;
}

/**
 * Parses optional exact local-development origins for use from another device
 * (for example a phone on the LAN). Entries must be canonical HTTP origins on
 * the Vite port, with a loopback or RFC1918 IPv4 host and no wildcards.
 */
export function parseCorsDevOrigins(value: string | undefined): string[] {
  if (!value) return [];

  const origins = value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error("CORS_DEV_ORIGINS must contain at least one origin or be omitted");
  }

  for (const origin of origins) {
    if (origin.includes("*")) {
      throw new Error(`CORS_DEV_ORIGINS does not support wildcard entries: "${origin}"`);
    }

    const parsed = parseOriginUrl(origin);
    if (!parsed) {
      throw new Error(`Invalid CORS_DEV_ORIGINS origin: "${origin}"`);
    }
    if (parsed.protocol !== "http:") {
      throw new Error(`CORS_DEV_ORIGINS entry must use HTTP: "${origin}"`);
    }
    if (parsed.port !== String(LOCAL_DEV_PORT)) {
      throw new Error(
        `Invalid CORS_DEV_ORIGINS port: "${origin}". Only port ${LOCAL_DEV_PORT} is allowed`,
      );
    }

    const hostname = parsed.hostname.toLowerCase();
    if (!isLoopbackHostname(hostname) && !isPrivateIpv4(hostname)) {
      throw new Error(
        `CORS_DEV_ORIGINS entry must be a localhost or private LAN IPv4 origin: "${origin}"`,
      );
    }
  }

  return origins;
}

function parseCorsOriginPattern(pattern: string): RegExp {
  if (!/^https:\/\//i.test(pattern)) {
    throw new Error(`CORS_ORIGIN_PATTERNS entry must use HTTPS: "${pattern}"`);
  }

  const authority = pattern.slice("https://".length);
  if (!authority) {
    throw new Error(`CORS_ORIGIN_PATTERNS entry must include a hostname: "${pattern}"`);
  }

  if (/[/?#@\\\s]/.test(authority)) {
    throw new Error(
      `CORS_ORIGIN_PATTERNS entry must not include path, query, fragment, userinfo or whitespace: "${pattern}"`,
    );
  }

  let hostname = authority;
  let portSuffix = "";
  const colonIndex = authority.indexOf(":");
  if (colonIndex !== -1) {
    if (authority.indexOf(":", colonIndex + 1) !== -1) {
      throw new Error(`Invalid CORS_ORIGIN_PATTERNS port: "${pattern}"`);
    }
    const portValue = authority.slice(colonIndex + 1);
    if (!/^\d{1,5}$/.test(portValue)) {
      throw new Error(`Invalid CORS_ORIGIN_PATTERNS port: "${pattern}"`);
    }
    const port = Number.parseInt(portValue, 10);
    if (port < 1 || port > 65535) {
      throw new Error(`Invalid CORS_ORIGIN_PATTERNS port: "${pattern}"`);
    }
    hostname = authority.slice(0, colonIndex);
    portSuffix = `:${port}`;
  }

  if (!hostname) {
    throw new Error(`CORS_ORIGIN_PATTERNS entry must include a hostname: "${pattern}"`);
  }

  const labels = hostname.split(".");
  if (labels.some((label) => label.length === 0)) {
    throw new Error(`Invalid CORS_ORIGIN_PATTERNS hostname: "${pattern}"`);
  }

  const compiledLabels = labels.map((label) => {
    if (!/^[a-z0-9][a-z0-9-*]*$/i.test(label) || label.endsWith("-")) {
      throw new Error(`Invalid CORS_ORIGIN_PATTERNS hostname label: "${pattern}"`);
    }

    const wildcardCount = (label.match(/\*/g) ?? []).length;
    if (wildcardCount > 1) {
      throw new Error(`CORS_ORIGIN_PATTERNS allows at most one wildcard per label: "${pattern}"`);
    }
    if (label.startsWith("*") || wildcardCount === 1 && !/[a-z0-9]/i.test(label.replace("*", ""))) {
      throw new Error(
        `CORS_ORIGIN_PATTERNS wildcard must be inside a hostname label, not standalone: "${pattern}"`,
      );
    }

    return label
      .split("*")
      .map(escapeRegExp)
      .join("[a-z0-9-]+");
  });

  return new RegExp(`^https://${compiledLabels.join("\\.")}${portSuffix}$`, "i");
}

/**
 * Parses comma-separated HTTPS hostname patterns. Wildcards are allowed only
 * inside hostname labels (for example `https://aaa-*-dy-8a45.vercel.app`) and
 * compile to `[a-z0-9-]+` with an anchored full-origin match.
 */
export function parseCorsOriginPatterns(value: string | undefined): RegExp[] {
  if (!value) return [];

  const patterns = value
    .split(",")
    .map((pattern) => pattern.trim())
    .filter(Boolean);

  if (patterns.length === 0) {
    throw new Error("CORS_ORIGIN_PATTERNS must contain at least one pattern or be omitted");
  }

  return patterns.map(parseCorsOriginPattern);
}

export function isCorsOriginAllowed(
  origin: string | undefined,
  origins: readonly string[],
  patterns: readonly RegExp[],
  devOrigins: readonly string[] = [],
): boolean {
  // Non-browser tools, same-origin/server requests and health checks omit Origin.
  if (!origin) return true;
  if (origin === "*") return false;
  if (isLocalDevelopmentOrigin(origin)) return true;
  if (devOrigins.includes(origin)) return true;
  if (origins.includes(origin)) return true;
  return patterns.some((pattern) => pattern.test(origin));
}
