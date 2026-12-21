import { config } from "../../config/env";
import type {
  ApiFootballEnvelope,
  ApiFootballFixture,
  ApiFootballFixtureEvent,
  ApiFootballFixtureStatistics,
  ApiFootballLeagueEntry,
  ApiFootballTeamEntry,
} from "./types";

type FetchLike = typeof fetch;

export interface ApiFootballClientOptions {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
  minIntervalMs?: number;
  dailyLimit?: number;
  fetchImpl?: FetchLike;
  now?: () => number;
}

export interface ApiFootballUsage {
  day: string;
  requestsUsed: number;
  dailyLimit: number;
  remainingFromHeaders: number | null;
  /** Requests (including retries) made since the current sync run started. */
  runRequestsUsed: number;
  /** Hard per-run request budget, or null when no run budget is active. */
  runRequestLimit: number | null;
}

export class FootballApiError extends Error {
  public readonly code: string;
  public readonly status?: number;
  public readonly retryable: boolean;
  public readonly retryAfterMs?: number;

  constructor(
    message: string,
    options: { code: string; status?: number; retryable?: boolean; retryAfterMs?: number; cause?: unknown },
  ) {
    super(message, options.cause ? { cause: options.cause } : undefined);
    this.name = "FootballApiError";
    this.code = options.code;
    this.status = options.status;
    this.retryable = options.retryable ?? false;
    this.retryAfterMs = options.retryAfterMs;
  }
}

function utcDayKey(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

function parseHeaderNumber(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number.parseInt(value, 10);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;

  const date = new Date(value);
  if (!Number.isNaN(date.getTime())) {
    return Math.max(0, date.getTime() - Date.now());
  }
  return undefined;
}

/**
 * Serialises every outgoing request and enforces a conservative local budget.
 * The remote quota is authoritative; the local limit is a safety net so a
 * manual sync cannot accidentally burn an entire daily plan.
 */
class RequestBudget {
  private day: string;
  private used = 0;
  private remainingFromHeaders: number | null = null;
  private lastRequestAt = 0;
  private queue: Promise<void> = Promise.resolve();
  private runLimit: number | null = null;
  private runUsed = 0;

  constructor(
    private readonly dailyLimit: number,
    private readonly minIntervalMs: number,
    private readonly now: () => number,
  ) {
    this.day = utcDayKey(now());
  }

  /**
   * Starts a hard, per-run cap. Every HTTP attempt (including retries) consumes
   * one unit, so a CLI invocation can never exceed the value supplied by
   * --max-requests, even when the underlying request is retried.
   */
  beginRun(limit: number | null): void {
    this.runLimit = limit === null ? null : Math.max(0, Math.floor(limit));
    this.runUsed = 0;
  }

  async acquire(): Promise<void> {
    const next = this.queue.then(() => this.acquireInternal());
    // Keep the chain alive even when a request fails.
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private async acquireInternal(): Promise<void> {
    this.resetIfNeeded();

    if (this.runLimit !== null && this.runUsed >= this.runLimit) {
      throw new FootballApiError(`Local API-Football request limit reached (${this.runLimit} per run)`, {
        code: "RATE_LIMIT_RUN",
        retryable: false,
      });
    }

    if (this.remainingFromHeaders !== null && this.remainingFromHeaders <= 0) {
      throw new FootballApiError("API-Football daily request limit reached", {
        code: "RATE_LIMIT_DAILY",
        retryable: false,
      });
    }

    if (this.used >= this.dailyLimit) {
      throw new FootballApiError(
        `Local API-Football budget exhausted (${this.used}/${this.dailyLimit} requests)`,
        { code: "RATE_LIMIT_LOCAL", retryable: false },
      );
    }

    const waitMs = this.minIntervalMs - (this.now() - this.lastRequestAt);
    if (waitMs > 0) await sleep(waitMs);

    this.used += 1;
    this.runUsed += 1;
    this.lastRequestAt = this.now();
  }

  observeDaily(limitHeader: string | null, remainingHeader: string | null): void {
    this.resetIfNeeded();

    const limit = parseHeaderNumber(limitHeader);
    const remaining = parseHeaderNumber(remainingHeader);

    if (remaining !== null) {
      // Never allow the remote remaining counter to exceed the local safety net.
      this.remainingFromHeaders = remaining;
      if (this.used < (limit ?? this.dailyLimit) - remaining) {
        this.used = (limit ?? this.dailyLimit) - remaining;
      }
    }
  }

  usage(): ApiFootballUsage {
    this.resetIfNeeded();
    return {
      day: this.day,
      requestsUsed: this.used,
      dailyLimit: this.dailyLimit,
      remainingFromHeaders: this.remainingFromHeaders,
      runRequestsUsed: this.runUsed,
      runRequestLimit: this.runLimit,
    };
  }

  private resetIfNeeded(): void {
    const today = utcDayKey(this.now());
    if (today === this.day) return;
    this.day = today;
    this.used = 0;
    this.remainingFromHeaders = null;
  }
}

function summarizeApiErrors(errors: unknown): { code: string; message: string; retryable: boolean } | null {
  if (errors === null || errors === undefined) return null;
  if (Array.isArray(errors)) {
    if (errors.length === 0) return null;
    return {
      code: "API_ERROR",
      message: "API-Football returned an error response",
      retryable: false,
    };
  }

  if (typeof errors !== "object") {
    return {
      code: "API_ERROR",
      message: "API-Football returned an error response",
      retryable: false,
    };
  }

  const keys = Object.keys(errors as Record<string, unknown>);
  if (keys.length === 0) return null;

  // Do not echo values: they can contain request details and, in rare cases,
  // fragments of credentials. Map only the documented error keys.
  if (keys.includes("token")) {
    return { code: "API_AUTH", message: "API-Football rejected the API key", retryable: false };
  }
  if (keys.includes("plan")) {
    return { code: "API_PLAN", message: "API-Football plan does not allow this request", retryable: false };
  }
  if (keys.includes("requests")) {
    return { code: "RATE_LIMIT_DAILY", message: "API-Football daily request limit reached", retryable: false };
  }
  if (keys.includes("rateLimit")) {
    return { code: "RATE_LIMIT_MINUTE", message: "API-Football per-minute rate limit reached", retryable: true };
  }
  if (keys.includes("access")) {
    return { code: "API_ACCESS", message: "API-Football denied access to this resource", retryable: false };
  }

  return {
    code: "API_ERROR",
    message: `API-Football request failed (${keys.join(", ")})`,
    retryable: false,
  };
}

export class ApiFootballClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly fetchImpl: FetchLike;
  private readonly budget: RequestBudget;

  constructor(options: ApiFootballClientOptions = {}) {
    const apiKey = (options.apiKey ?? config.footballApi.key)?.trim();
    if (!apiKey) {
      throw new FootballApiError(
        "FOOTBALL_API_KEY is not configured. Set it in the environment or backend/.env (never commit it).",
        { code: "CONFIG_MISSING_KEY", retryable: false },
      );
    }

    this.apiKey = apiKey;
    this.baseUrl = (options.baseUrl ?? config.footballApi.baseUrl).replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? config.footballApi.timeoutMs;
    this.maxRetries = options.maxRetries ?? config.footballApi.maxRetries;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.budget = new RequestBudget(
      options.dailyLimit ?? config.footballApi.dailyLimit,
      options.minIntervalMs ?? config.footballApi.minIntervalMs,
      options.now ?? Date.now,
    );
  }

  get usage(): ApiFootballUsage {
    return this.budget.usage();
  }

  /** Resets and starts the hard per-run request cap used by the sync service. */
  beginRequestRun(limit: number | null): void {
    this.budget.beginRun(limit);
  }

  async getLeagues(params: { id?: number; season?: number; country?: string; search?: string } = {}) {
    return this.get<ApiFootballLeagueEntry>("/leagues", {
      id: params.id,
      season: params.season,
      country: params.country,
      search: params.search,
    });
  }

  async getTeams(params: { league: number; season: number }) {
    return this.get<ApiFootballTeamEntry>("/teams", {
      league: params.league,
      season: params.season,
    });
  }

  async getFixtures(
    params: {
      id?: number;
      league?: number;
      season?: number;
      from?: string;
      to?: string;
      date?: string;
      live?: string;
      page?: number;
      timezone?: string;
    } = {},
  ) {
    return this.get<ApiFootballFixture>("/fixtures", {
      id: params.id,
      league: params.league,
      season: params.season,
      from: params.from,
      to: params.to,
      date: params.date,
      live: params.live,
      page: params.page,
      timezone: params.timezone ?? "UTC",
    });
  }

  async getFixtureStatistics(fixture: number) {
    return this.get<ApiFootballFixtureStatistics>("/fixtures/statistics", { fixture });
  }

  async getFixtureEvents(fixture: number) {
    return this.get<ApiFootballFixtureEvent>("/fixtures/events", { fixture });
  }

  private async get<T>(path: string, params: Record<string, string | number | undefined>): Promise<ApiFootballEnvelope<T>> {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null || value === "") continue;
      search.set(key, String(value));
    }

    const query = search.toString();
    const url = `${this.baseUrl}${path}${query ? `?${query}` : ""}`;
    const maxAttempts = this.maxRetries + 1;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      await this.budget.acquire();

      try {
        return await this.requestOnce<T>(url);
      } catch (error) {
        lastError = error;
        const apiError = error instanceof FootballApiError ? error : null;
        const retryable = apiError?.retryable ?? false;

        if (!retryable || attempt === maxAttempts) throw error;

        const backoffMs = Math.min(8_000, 500 * 2 ** (attempt - 1));
        const jitterMs = Math.floor(Math.random() * 250);
        const delayMs = apiError?.retryAfterMs ?? backoffMs + jitterMs;

        console.warn(
          `[api-football] ${path} attempt ${attempt}/${maxAttempts} failed (${apiError?.code ?? "UNKNOWN"}); retrying in ${delayMs}ms`,
        );
        await sleep(delayMs);
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new FootballApiError("API-Football request failed", { code: "UNKNOWN", retryable: false });
  }

  private async requestOnce<T>(url: string): Promise<ApiFootballEnvelope<T>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;

    try {
      response = await this.fetchImpl(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "x-apisports-key": this.apiKey,
        },
        signal: controller.signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw new FootballApiError("API-Football request timed out", {
          code: "TIMEOUT",
          retryable: true,
          cause: error,
        });
      }
      throw new FootballApiError("API-Football network request failed", {
        code: "NETWORK",
        retryable: true,
        cause: error,
      });
    } finally {
      clearTimeout(timer);
    }

    this.budget.observeDaily(
      response.headers.get("x-ratelimit-requests-limit"),
      response.headers.get("x-ratelimit-requests-remaining"),
    );

    if (!response.ok) {
      const retryAfterMs = parseRetryAfter(response.headers.get("retry-after"));
      if (response.status === 429) {
        throw new FootballApiError("API-Football rate limit reached (HTTP 429)", {
          code: "RATE_LIMIT_MINUTE",
          status: response.status,
          retryable: true,
          retryAfterMs,
        });
      }
      if (response.status === 401 || response.status === 403) {
        throw new FootballApiError("API-Football rejected the API key", {
          code: "API_AUTH",
          status: response.status,
          retryable: false,
        });
      }
      if (response.status === 404) {
        throw new FootballApiError("API-Football resource not found", {
          code: "NOT_FOUND",
          status: response.status,
          retryable: false,
        });
      }
      if (response.status >= 500) {
        throw new FootballApiError(`API-Football server error (HTTP ${response.status})`, {
          code: "SERVER",
          status: response.status,
          retryable: true,
          retryAfterMs,
        });
      }
      throw new FootballApiError(`API-Football request failed (HTTP ${response.status})`, {
        code: "HTTP",
        status: response.status,
        retryable: false,
      });
    }

    let payload: ApiFootballEnvelope<T>;
    try {
      payload = (await response.json()) as ApiFootballEnvelope<T>;
    } catch (error) {
      throw new FootballApiError("API-Football returned invalid JSON", {
        code: "INVALID_JSON",
        retryable: true,
        cause: error,
      });
    }

    const apiError = summarizeApiErrors(payload.errors);
    if (apiError) {
      throw new FootballApiError(apiError.message, {
        code: apiError.code,
        status: response.status,
        retryable: apiError.retryable,
      });
    }

    return payload;
  }
}
