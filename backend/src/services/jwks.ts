import { createPublicKey, type KeyObject } from "node:crypto";

/**
 * JWKS-based key resolver for Supabase Auth asymmetric signing keys
 * (ES256 / P-256 and RS256). Keys are fetched from
 * `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`, cached by `kid` with a TTL,
 * and refreshed lazily (coalesced, throttled) when an unknown `kid` is seen.
 */

export interface JwksHttpResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export type JwksFetch = (
  url: string,
  init: { signal: AbortSignal; headers: Record<string, string> },
) => Promise<JwksHttpResponse>;

export interface JwksResolverOptions {
  url: string;
  fetchImpl?: JwksFetch;
  /** How long a fetched JWKS is considered fresh. */
  ttlMs?: number;
  /** Minimum delay between fetches (including after failures / unknown kids). */
  cooldownMs?: number;
  /** Per-request network timeout. */
  timeoutMs?: number;
  now?: () => number;
}

export class JwksUnavailableError extends Error {
  constructor(message = "JWKS is unavailable") {
    super(message);
    this.name = "JwksUnavailableError";
  }
}

export class UnknownSigningKeyError extends Error {
  constructor(kid: string) {
    super(`Unknown signing key: ${kid}`);
    this.name = "UnknownSigningKeyError";
  }
}

interface CachedJwk {
  key: KeyObject;
  alg: string | null;
}

const DEFAULT_TTL_MS = 10 * 60 * 1000;
const DEFAULT_COOLDOWN_MS = 30 * 1000;
const DEFAULT_TIMEOUT_MS = 5 * 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

/**
 * Builds the project JWKS URL from the server-side SUPABASE_URL. Never accepts
 * a URL from the client/token. HTTPS is required except for localhost dev.
 */
export function buildSupabaseJwksUrl(supabaseUrl: string): string {
  const trimmed = supabaseUrl.trim();
  if (!trimmed) {
    throw new Error("SUPABASE_URL is not configured");
  }

  let base: URL;
  try {
    base = new URL(trimmed);
  } catch {
    throw new Error("SUPABASE_URL is not a valid URL");
  }

  if (base.username || base.password) {
    throw new Error("SUPABASE_URL must not contain credentials");
  }
  if (base.protocol !== "https:" && !(base.protocol === "http:" && isLocalHost(base.hostname))) {
    throw new Error("SUPABASE_URL must use https");
  }

  const path = base.pathname.replace(/\/+$/, "");
  return `${base.origin}${path}/auth/v1/.well-known/jwks.json`;
}

function supportsAlgorithm(entry: CachedJwk, alg: string): boolean {
  if (entry.alg !== null) return entry.alg === alg;
  return true;
}

function parseJwk(raw: unknown, expectedKid: string): CachedJwk | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.kid !== "string" || raw.kid.length === 0) return null;
  if (raw.kid !== expectedKid) return null;

  if (raw.use !== undefined && raw.use !== "sig") return null;
  if (raw.key_ops !== undefined) {
    if (!Array.isArray(raw.key_ops) || !raw.key_ops.includes("verify")) return null;
  }

  const alg = typeof raw.alg === "string" ? raw.alg : null;
  if (alg !== null && alg !== "ES256" && alg !== "RS256") return null;

  const kty = raw.kty;
  if (alg === "ES256" || (alg === null && kty === "EC")) {
    if (kty !== "EC" || raw.crv !== "P-256") return null;
  } else if (alg === "RS256" || (alg === null && kty === "RSA")) {
    if (kty !== "RSA") return null;
  } else {
    return null;
  }

  try {
    const key = createPublicKey({ key: raw as never, format: "jwk" });
    return { key, alg };
  } catch {
    return null;
  }
}

export class JwksKeyResolver {
  private readonly url: string;
  private readonly fetchImpl: JwksFetch;
  private readonly ttlMs: number;
  private readonly cooldownMs: number;
  private readonly timeoutMs: number;
  private readonly now: () => number;
  private keys = new Map<string, CachedJwk>();
  private expiresAt = 0;
  private nextFetchAt = 0;
  private lastFetchFailed = false;
  private inflight: Promise<void> | null = null;

  constructor(options: JwksResolverOptions) {
    this.url = options.url;
    this.fetchImpl =
      options.fetchImpl ??
      ((url, init) =>
        fetch(url, init) as unknown as Promise<JwksHttpResponse>);
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
    this.cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.now = options.now ?? (() => Date.now());
  }

  private async fetchJwks(): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(this.url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new JwksUnavailableError(`JWKS request failed with status ${response.status}`);
      }
      const body = await response.json();
      if (!isRecord(body) || !Array.isArray(body.keys)) {
        throw new JwksUnavailableError("JWKS response has an invalid shape");
      }

      const nextKeys = new Map<string, CachedJwk>();
      for (const raw of body.keys) {
        if (!isRecord(raw) || typeof raw.kid !== "string") continue;
        const parsed = parseJwk(raw, raw.kid);
        if (parsed) nextKeys.set(raw.kid, parsed);
      }

      this.keys = nextKeys;
      this.expiresAt = this.now() + this.ttlMs;
      this.lastFetchFailed = false;
    } catch (error) {
      this.lastFetchFailed = true;
      if (error instanceof JwksUnavailableError) throw error;
      throw new JwksUnavailableError("JWKS request failed");
    } finally {
      clearTimeout(timer);
      this.nextFetchAt = this.now() + this.cooldownMs;
    }
  }

  private async refresh(): Promise<void> {
    if (!this.inflight) {
      this.inflight = this.fetchJwks().finally(() => {
        this.inflight = null;
      });
    }
    await this.inflight;
  }

  async getKey(kid: string, alg: string): Promise<KeyObject> {
    const now = this.now();
    const cached = this.keys.get(kid);
    const compatibleCached = cached && supportsAlgorithm(cached, alg) ? cached : null;

    if (compatibleCached && now < this.expiresAt) {
      return compatibleCached.key;
    }

    if (now >= this.nextFetchAt) {
      try {
        await this.refresh();
      } catch (error) {
        // Grace period: keep using a previously fetched key while JWKS is down.
        if (compatibleCached) return compatibleCached.key;
        throw error;
      }
    } else if (!compatibleCached) {
      // Within the cooldown window: distinguish "key really is unknown after a
      // successful JWKS fetch" (401) from "JWKS is unreachable" (503).
      if (this.lastFetchFailed) {
        throw new JwksUnavailableError("JWKS is unavailable");
      }
      throw new UnknownSigningKeyError(kid);
    }

    const fresh = this.keys.get(kid);
    if (fresh && supportsAlgorithm(fresh, alg)) {
      return fresh.key;
    }
    throw new UnknownSigningKeyError(kid);
  }
}
