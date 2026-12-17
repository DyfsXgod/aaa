
import { config } from "../../config/env";
import type { PitchApiLeague, PitchApiLeagueMatches } from "./types";

export class PitchApiClient {
  private readonly baseUrl: string;
  private readonly maxRetries = 2;

  constructor(
    private readonly apiKey: string,
    baseUrl = config.pitchApi.baseUrl,
    private readonly timeoutMs = config.pitchApi.timeoutMs,
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  private async get<T>(path: string): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const delays = [2000, 5000];

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const startedAt = Date.now();

      console.log(
        `[PitchAPI] GET ${path} (попытка ${attempt + 1}/${this.maxRetries + 1})`,
      );

      try {
        const response = await fetch(url, {
          method: "GET",
          headers: {
            "X-API-KEY": this.apiKey,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(this.timeoutMs),
        });

        const body = await response.text();
        const elapsed = Date.now() - startedAt;

        console.log(`[PitchAPI] ${response.status} ${path} (${elapsed} мс)`);

        let parsed: unknown;

        try {
          parsed = body ? JSON.parse(body) : {};
        } catch {
          throw new Error(`Некорректный JSON. HTTP ${response.status}`);
        }

        if (!response.ok) {
          const detail =
            typeof parsed === "object" &&
            parsed !== null &&
            "message" in parsed
              ? String((parsed as { message: unknown }).message)
              : body.slice(0, 300);

          const error = new Error(
            `HTTP ${response.status}: ${detail || response.statusText}`,
          ) as Error & { status?: number };

          error.status = response.status;
          throw error;
        }

        return parsed as T;
      } catch (error) {
        const elapsed = Date.now() - startedAt;
        const isTimeout =
          error instanceof Error && error.name === "TimeoutError";
        const isAbort =
          error instanceof Error && error.name === "AbortError";
        const status =
          error instanceof Error && "status" in error
            ? Number((error as Error & { status?: number }).status)
            : undefined;

        const isRetryable =
          isTimeout ||
          isAbort ||
          status === undefined ||
          status === 408 ||
          status === 429 ||
          (status !== undefined && status >= 500);

        if (!isRetryable || attempt === this.maxRetries) {
          throw new Error(
            `Ошибка PitchAPI (${path}): ${
              error instanceof Error ? error.message : String(error)
            }. Прошло ${elapsed} мс. Попыток: ${attempt + 1}.`,
          );
        }

        const delay = delays[attempt];

        console.warn(
          `[PitchAPI] Временная ошибка (${path}). Повтор через ${delay / 1000} сек.`,
        );

        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    throw new Error(`PitchAPI request failed: ${path}`);
  }

  async getLeagues(): Promise<PitchApiLeague[]> {
    console.log("[PitchAPI] Получение списка лиг...");

    const result = await this.get<unknown>("/leagues");

    const root = result as {
      data?: unknown;
      leagues?: unknown;
    };

    const data = root?.data ?? root?.leagues ?? result;

    const candidates =
      Array.isArray(data)
        ? data
        : typeof data === "object" &&
            data !== null &&
            "leagues" in data &&
            Array.isArray((data as { leagues: unknown[] }).leagues)
          ? (data as { leagues: unknown[] }).leagues
          : [];

    const leagues = candidates.filter(
      (item): item is PitchApiLeague => {
        if (typeof item !== "object" || item === null) {
          return false;
        }

        const row = item as Record<string, unknown>;

        return (
          typeof row.id === "string" &&
          typeof row.name === "string"
        );
      },
    );

    console.log(`[PitchAPI] Получено лиг: ${leagues.length}`);

    return leagues;
  }

  async getLeagueMatches(
    leagueId: string,
    season: string,
  ): Promise<PitchApiLeagueMatches> {
    const params = new URLSearchParams({
      season,
      status: "all",
    });

    const path = `/leagues/${encodeURIComponent(
      leagueId,
    )}/matches?${params.toString()}`;

    console.log(`[PitchAPI] Загрузка матчей лиги ${leagueId}...`);

    const result = await this.get<{
      data?: {
        league?: PitchApiLeagueMatches["league"];
        matches?: unknown;
      };
    }>(path);

    const data = result?.data;

    if (!data || !data.league || !Array.isArray(data.matches)) {
      throw new Error(
        `Неожиданный формат ответа для лиги ${leagueId}`,
      );
    }

    const matches = data.matches.filter((item) => {
      if (typeof item !== "object" || item === null) {
        return false;
      }

      const row = item as Record<string, unknown>;
      const home = row.home_team as
        | Record<string, unknown>
        | undefined;
      const away = row.away_team as
        | Record<string, unknown>
        | undefined;

      return (
        typeof row.id === "string" &&
        typeof row.date === "string" &&
        typeof row.status === "string" &&
        !!home &&
        typeof home.id === "string" &&
        typeof home.name === "string" &&
        !!away &&
        typeof away.id === "string" &&
        typeof away.name === "string"
      );
    });

    console.log(
      `[PitchAPI] ${data.league.name}: получено матчей ${matches.length}`,
    );

    return {
      league: data.league,
      matches,
    };
  }
}
