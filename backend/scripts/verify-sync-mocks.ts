/**
 * Isolated mock checks for the API-Football sync.
 *
 * This script never opens a network connection and never talks to a real
 * database: the API client uses a local fetch stub and the pg pool is replaced
 * with an in-memory fake before syncFootballData() is called.
 *
 * Run with: npm run sync:api-football:verify
 */
import assert from "node:assert/strict";
import { pool } from "../src/config/db";
import {
  ApiFootballClient,
  type ApiFootballEnvelope,
  type ApiFootballFixture,
  type ApiFootballFixtureEvent,
  type ApiFootballFixtureStatistics,
  type ApiFootballLeagueEntry,
  type ApiFootballTeamEntry,
} from "../src/providers/apiFootball";
import { syncFootballData } from "../src/services/footballSyncService";

/* ------------------------------------------------------------------ */
/* Test harness                                                        */
/* ------------------------------------------------------------------ */

let passed = 0;

async function check(name: string, work: () => Promise<void>): Promise<void> {
  await work();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

function normalizeSql(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function result<T extends Record<string, unknown>>(rows: T[]): { rows: T[]; rowCount: number } {
  return { rows, rowCount: rows.length };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

interface FakeSeed {
  leagues?: Array<Record<string, unknown>>;
  teams?: Array<Record<string, unknown>>;
  matches?: Array<Record<string, unknown>>;
}

const SCHEMA_COLUMNS = [
  ["leagues", "provider"],
  ["leagues", "external_id"],
  ["teams", "provider"],
  ["teams", "external_id"],
  ["teams", "logo_url"],
  ["players", "provider"],
  ["players", "external_id"],
  ["matches", "provider"],
  ["matches", "external_id"],
].map(([table_name, column_name]) => ({ table_name, column_name }));

const INDEX_NAMES = [
  "ux_leagues_provider_external_id",
  "ux_teams_provider_external_id",
  "ux_players_provider_external_id",
  "ux_matches_provider_external_id",
].map((indexname) => ({ indexname }));

class FakeDatabase {
  leagues: Array<Record<string, unknown>>;
  teams: Array<Record<string, unknown>>;
  matches: Array<Record<string, unknown>>;
  matchStats: Array<Record<string, unknown>> = [];
  matchEvents: Array<Record<string, unknown>> = [];
  writes: Array<{ sql: string; values: unknown[] }> = [];
  failStats = false;
  failEvents = false;

  constructor(seed: FakeSeed = {}) {
    this.leagues = seed.leagues ?? [];
    this.teams = seed.teams ?? [];
    this.matches = seed.matches ?? [];
  }

  resetWrites(): void {
    this.writes = [];
  }

  private record(sql: string, values: unknown[]): void {
    this.writes.push({ sql, values });
  }

  private matchValues(values: unknown[]): Record<string, unknown> {
    return {
      id: values[0],
      league_id: values[1],
      home_team_id: values[2],
      away_team_id: values[3],
      status: values[4],
      minute: values[5],
      date_label: values[6],
      time_label: values[7],
      kickoff_at: values[8],
      venue: values[9],
      home_score: values[10],
      away_score: values[11],
      halftime_home_score: values[12],
      halftime_away_score: values[13],
      provider: values[14],
      external_id: values[15],
      featured: false,
    };
  }

  query = async (text: string, values: unknown[] = []): Promise<{ rows: unknown[]; rowCount: number }> => {
    const sql = normalizeSql(text);

    if (/information_schema\.columns/i.test(sql)) return result(SCHEMA_COLUMNS);
    if (/FROM pg_indexes/i.test(sql)) return result(INDEX_NAMES);

    if (/^SELECT .* FROM leagues ORDER BY id/i.test(sql)) return result(this.leagues);
    if (/^SELECT .* FROM teams ORDER BY id/i.test(sql)) return result(this.teams);

    if (/^SELECT .* FROM matches/i.test(sql)) {
      if (/kickoff_at >=/i.test(sql)) {
        const from = new Date(String(values[0])).getTime() - 2 * 86_400_000;
        const to = new Date(String(values[1])).getTime() + 2 * 86_400_000;
        const rows = this.matches.filter((row) => {
          const kickoff = new Date(String(row.kickoff_at)).getTime();
          return Number.isFinite(kickoff) && kickoff >= from && kickoff <= to;
        });
        return result(rows);
      }
      if (/provider = \$1 AND external_id = ANY/i.test(sql)) {
        const provider = values[0];
        const externalIds = new Set((values[1] as unknown[]).map(String));
        return result(
          this.matches.filter(
            (row) =>
              row.provider === provider &&
              row.external_id !== null &&
              externalIds.has(String(row.external_id)),
          ),
        );
      }
      if (/provider = \$1 AND external_id = \$2/i.test(sql)) {
        return result(
          this.matches.filter((row) => row.provider === values[0] && row.external_id === values[1]),
        );
      }
      if (/^SELECT external_id FROM matches WHERE id = \$1/i.test(sql)) {
        return result(
          this.matches
            .filter((row) => row.id === values[0])
            .map((row) => ({ external_id: row.external_id })),
        );
      }
      if (/^SELECT id FROM matches/i.test(sql)) {
        return result(this.matches.filter((row) => row.id === values[0]).map((row) => ({ id: row.id })));
      }
    }

    if (/^UPDATE leagues SET provider = \$1, external_id = \$2 WHERE id = \$3/i.test(sql)) {
      this.record(sql, values);
      const row = this.leagues.find((item) => item.id === values[2]);
      if (row) {
        row.provider = values[0];
        row.external_id = values[1];
        return result([{ id: row.id }]);
      }
      return result([]);
    }

    if (/^INSERT INTO leagues/i.test(sql)) {
      this.record(sql, values);
      const row = {
        id: values[0],
        name: values[1],
        short_name: values[2],
        code: values[3],
        country: values[4],
        country_code: values[5],
        season: values[6],
        color: values[7],
        secondary: values[8],
        accent: values[9],
        description: values[10],
        provider: values[11],
        external_id: values[12],
      };
      this.leagues.push(row);
      return result([{ id: row.id }]);
    }

    if (/^UPDATE teams SET provider = \$1, external_id = \$2, logo_url = CASE WHEN logo_url IS NULL THEN \$4 ELSE logo_url END WHERE id = \$3/i.test(sql)) {
      this.record(sql, values);
      const row = this.teams.find((item) => item.id === values[2]);
      if (row) {
        row.provider = values[0];
        row.external_id = values[1];
        if (row.logo_url === null || row.logo_url === undefined) row.logo_url = values[3];
        return result([{ id: row.id }]);
      }
      return result([]);
    }

    if (/^INSERT INTO teams/i.test(sql)) {
      this.record(sql, values);
      const row = {
        id: values[0],
        name: values[1],
        short_name: values[2],
        code: values[3],
        league_id: values[4],
        city: values[5],
        stadium: values[6],
        founded: values[7],
        coach: values[8],
        logo_url: values[9],
        primary_color: values[10],
        secondary_color: values[11],
        accent_color: values[12],
        form: values[13],
        provider: values[14],
        external_id: values[15],
      };
      this.teams.push(row);
      return result([{ id: row.id }]);
    }

    if (/^UPDATE matches SET/i.test(sql)) {
      this.record(sql, values);
      const row = this.matches.find((item) => item.id === values[0]);
      if (row) {
        const { featured: _ignored, ...fields } = this.matchValues(values);
        Object.assign(row, fields);
        return result([]);
      }
      return result([]);
    }

    if (/^INSERT INTO matches/i.test(sql)) {
      this.record(sql, values);
      const incoming = this.matchValues(values);
      const conflict = this.matches.find(
        (row) =>
          row.provider === incoming.provider &&
          row.external_id !== null &&
          row.external_id === incoming.external_id,
      );
      if (conflict) {
        const id = conflict.id;
        Object.assign(conflict, incoming, { id, featured: conflict.featured ?? false });
        return result([{ id }]);
      }
      this.matches.push(incoming);
      return result([{ id: incoming.id }]);
    }

    if (/^INSERT INTO team_leagues/i.test(sql)) {
      this.record(sql, values);
      return result([]);
    }

    if (/^INSERT INTO match_stats/i.test(sql)) {
      this.record(sql, values);
      if (this.failStats) throw new Error("simulated match_stats constraint violation");
      const existing = this.matchStats.find((row) => row.match_id === values[0]);
      if (existing) Object.assign(existing, { match_id: values[0] });
      else this.matchStats.push({ match_id: values[0] });
      return result([{ match_id: values[0] }]);
    }

    if (/^DELETE FROM match_events/i.test(sql)) {
      this.record(sql, values);
      this.matchEvents = this.matchEvents.filter((row) => row.match_id !== values[0]);
      return result([]);
    }

    if (/^INSERT INTO match_events/i.test(sql)) {
      this.record(sql, values);
      if (this.failEvents) throw new Error("simulated match_events constraint violation");
      this.matchEvents = this.matchEvents.filter((row) => row.id !== values[0]);
      this.matchEvents.push({
        id: values[0],
        match_id: values[1],
        minute: values[2],
        type: values[3],
        team_id: values[4],
        player_name: values[5],
        detail: values[6],
        sort_order: values[7],
      });
      return result([]);
    }

    throw new Error(`Fake database does not handle SQL: ${sql}`);
  };

  connect = async () => {
    let snapshot: FakeSeed | null = null;
    const takeSnapshot = (): FakeSeed => ({
      leagues: this.leagues.map((row) => ({ ...row })),
      teams: this.teams.map((row) => ({ ...row })),
      matches: this.matches.map((row) => ({ ...row })),
    });

    return {
      query: async (text: string, values: unknown[] = []) => {
        const sql = normalizeSql(text);
        if (sql === "BEGIN") {
          snapshot = takeSnapshot();
          return result([]);
        }
        if (sql === "COMMIT") {
          snapshot = null;
          return result([]);
        }
        if (sql === "ROLLBACK") {
          if (snapshot) {
            this.leagues = snapshot.leagues ?? [];
            this.teams = snapshot.teams ?? [];
            this.matches = snapshot.matches ?? [];
          }
          snapshot = null;
          return result([]);
        }
        return this.query(text, values);
      },
      on: () => undefined,
      removeListener: () => undefined,
      release: () => undefined,
    };
  };
}

function installFakeDatabase(db: FakeDatabase): void {
  const target = pool as unknown as {
    query: FakeDatabase["query"];
    connect: FakeDatabase["connect"];
    end: () => Promise<void>;
  };
  target.query = db.query;
  target.connect = db.connect;
  target.end = async () => undefined;
}

/* ------------------------------------------------------------------ */
/* API fixtures                                                        */
/* ------------------------------------------------------------------ */

const LEAGUE_ID = 39;
const SEASON = 2026;
const FROM = "2026-12-01";
const TO = "2026-12-10";

function leagueEnvelope(): ApiFootballEnvelope<ApiFootballLeagueEntry> {
  return {
    get: "leagues",
    parameters: {},
    errors: [],
    results: 1,
    response: [
      {
        league: { id: LEAGUE_ID, name: "Premier League", type: "League", logo: "" },
        country: { name: "England", code: "GB", flag: null },
        seasons: [{ year: SEASON, start: "2026-08-01", end: "2027-05-31", current: true, coverage: {} }],
      },
    ],
  };
}

function teamEntry(id: number, name: string, code: string): ApiFootballTeamEntry {
  return {
    team: {
      id,
      name,
      code,
      country: "England",
      founded: 1886,
      national: false,
      logo: `https://logos.test/${id}.png`,
    },
    venue: {
      id: 1,
      name: `${name} Stadium`,
      address: null,
      city: "London",
      capacity: 60000,
      surface: "grass",
      image: null,
    },
  };
}

function teamsEnvelope(entries: ApiFootballTeamEntry[]): ApiFootballEnvelope<ApiFootballTeamEntry> {
  return { get: "teams", parameters: {}, errors: [], results: entries.length, response: entries };
}

function fixtureEnvelope(
  fixtures: ApiFootballFixture[],
  page = 1,
  totalPages = 1,
): ApiFootballEnvelope<ApiFootballFixture> {
  return {
    get: "fixtures",
    parameters: {},
    errors: [],
    results: fixtures.length,
    paging: { current: page, total: totalPages },
    response: fixtures,
  };
}

function fixture(
  id: number,
  home: { id: number; name: string },
  away: { id: number; name: string },
  date: string,
): ApiFootballFixture {
  return {
    fixture: {
      id,
      referee: null,
      timezone: "UTC",
      date,
      timestamp: Math.floor(new Date(date).getTime() / 1000),
      periods: { first: null, second: null },
      venue: { id: 1, name: "Test Stadium", city: "London" },
      status: { long: "Not Started", short: "NS", elapsed: null, extra: null },
    },
    league: {
      id: LEAGUE_ID,
      name: "Premier League",
      country: "England",
      logo: "",
      flag: null,
      season: SEASON,
      round: "Regular Season - 1",
      standings: true,
    },
    teams: {
      home: { id: home.id, name: home.name, logo: "", winner: null },
      away: { id: away.id, name: away.name, logo: "", winner: null },
    },
    goals: { home: null, away: null },
    score: {
      halftime: { home: null, away: null },
      fulltime: { home: null, away: null },
      extratime: { home: null, away: null },
      penalty: { home: null, away: null },
    },
  };
}

function statsEnvelope(homeId: number, awayId: number): ApiFootballEnvelope<ApiFootballFixtureStatistics> {
  return {
    get: "fixtures/statistics",
    parameters: {},
    errors: [],
    results: 2,
    response: [
      {
        team: { id: homeId, name: "Home", logo: "" },
        statistics: [
          { type: "Ball Possession", value: "55%" },
          { type: "Total Shots", value: 10 },
          { type: "Shots on Goal", value: 4 },
          { type: "Corner Kicks", value: 5 },
          { type: "Fouls", value: 8 },
          { type: "Offsides", value: 2 },
          { type: "Yellow Cards", value: 1 },
          { type: "Red Cards", value: 0 },
          { type: "expected_goals", value: "1.25" },
        ],
      },
      {
        team: { id: awayId, name: "Away", logo: "" },
        statistics: [
          { type: "Ball Possession", value: "45%" },
          { type: "Total Shots", value: 7 },
          { type: "Shots on Goal", value: 2 },
          { type: "Corner Kicks", value: 3 },
          { type: "Fouls", value: 11 },
          { type: "Offsides", value: 1 },
          { type: "Yellow Cards", value: 2 },
          { type: "Red Cards", value: 0 },
          { type: "expected_goals", value: "0.75" },
        ],
      },
    ],
  };
}

function eventsEnvelope(homeId: number): ApiFootballEnvelope<ApiFootballFixtureEvent> {
  return {
    get: "fixtures/events",
    parameters: {},
    errors: [],
    results: 1,
    response: [
      {
        time: { elapsed: 12, extra: null },
        team: { id: homeId, name: "Home", logo: "" },
        player: { id: 1, name: "Player One" },
        assist: { id: null, name: null },
        type: "Goal",
        detail: "Normal Goal",
        comments: null,
      },
    ],
  };
}

type RouteHandler = (url: URL) => Response;

function makeClient(fetchImpl: RouteHandler, maxRetries = 0): ApiFootballClient {
  return new ApiFootballClient({
    apiKey: "test-key-not-real",
    baseUrl: "https://api.test",
    timeoutMs: 1_000,
    maxRetries,
    minIntervalMs: 0,
    dailyLimit: 1_000,
    fetchImpl: (input: RequestInfo | URL) => Promise.resolve(fetchImpl(new URL(String(input)))),
  });
}

function seedLeague(): Record<string, unknown> {
  return {
    id: "premier-league",
    name: "Premier League",
    short_name: "PL",
    code: "PL",
    country: "England",
    country_code: "GB",
    season: "2026/27",
    color: "#111111",
    secondary: "#222222",
    accent: "#333333",
    description: "",
    provider: null,
    external_id: null,
  };
}

function seedTeam(
  id: string,
  name: string,
  code: string,
  logoUrl: string | null,
): Record<string, unknown> {
  return {
    id,
    name,
    short_name: name,
    code,
    league_id: "premier-league",
    external_id: null,
    provider: null,
    logo_url: logoUrl,
  };
}

function seedMatch(
  id: string,
  kickoffAt: string,
  externalId: string | null = null,
  provider: string | null = null,
): Record<string, unknown> {
  return {
    id,
    external_id: externalId,
    provider,
    league_id: "premier-league",
    home_team_id: "arsenal",
    away_team_id: "chelsea",
    kickoff_at: kickoffAt,
    featured: true,
  };
}

/* ------------------------------------------------------------------ */
/* Checks                                                              */
/* ------------------------------------------------------------------ */

async function main(): Promise<void> {
  await check("client enforces maxRequests=1 and counts retries", async () => {
    let calls = 0;
    const client = makeClient(() => {
      calls += 1;
      if (calls === 1) return new Response("server error", { status: 500 });
      return jsonResponse(leagueEnvelope());
    }, 1);

    client.beginRequestRun(1);
    await assert.rejects(
      () => client.getLeagues({ id: LEAGUE_ID, season: SEASON }),
      (error: unknown) =>
        error instanceof Error && (error as { code?: string }).code === "RATE_LIMIT_RUN",
    );
    assert.equal(calls, 1, "retry must not perform a second HTTP request after the cap is reached");
  });

  await check("client allows exactly maxRequests=2 attempts", async () => {
    let calls = 0;
    const client = makeClient(() => {
      calls += 1;
      return jsonResponse(leagueEnvelope());
    });

    client.beginRequestRun(2);
    await client.getLeagues({ id: LEAGUE_ID, season: SEASON });
    await client.getLeagues({ id: LEAGUE_ID, season: SEASON });
    await assert.rejects(
      () => client.getLeagues({ id: LEAGUE_ID, season: SEASON }),
      (error: unknown) =>
        error instanceof Error && (error as { code?: string }).code === "RATE_LIMIT_RUN",
    );
    assert.equal(calls, 2);
  });

  await check("sync with maxRequests=1 performs only one API request in dry-run", async () => {
    const db = new FakeDatabase({ leagues: [seedLeague()] });
    installFakeDatabase(db);

    const calls: string[] = [];
    const client = makeClient((url) => {
      calls.push(url.pathname);
      if (url.pathname === "/leagues") return jsonResponse(leagueEnvelope());
      throw new Error(`unexpected request ${url.pathname}`);
    });

    const report = await syncFootballData(client, {
      seasonStartYear: SEASON,
      leagueIds: ["premier-league"],
      from: FROM,
      to: TO,
      maxRequests: 1,
      maxFixtures: 10,
      dryRun: true,
    });

    assert.deepEqual(calls, ["/leagues"]);
    assert.equal(report.requests.used, 1);
    assert.equal(report.requests.limitReached, true);
    assert.equal(report.requests.stopped, true);
    assert.equal(report.matches.inserted, 0);
    assert.equal(report.matches.updated, 0);
    assert.equal(db.writes.length, 0, "dry-run must not write to the database");
  });

  await check("sync with maxRequests=2 stops before fixtures", async () => {
    const db = new FakeDatabase({ leagues: [seedLeague()] });
    installFakeDatabase(db);

    const calls: string[] = [];
    const client = makeClient((url) => {
      calls.push(url.pathname);
      if (url.pathname === "/leagues") return jsonResponse(leagueEnvelope());
      if (url.pathname === "/teams") return jsonResponse(teamsEnvelope([teamEntry(42, "Arsenal", "ARS")]));
      throw new Error(`unexpected request ${url.pathname}`);
    });

    const report = await syncFootballData(client, {
      seasonStartYear: SEASON,
      leagueIds: ["premier-league"],
      from: FROM,
      to: TO,
      maxRequests: 2,
      maxFixtures: 10,
      dryRun: true,
    });

    assert.deepEqual(calls, ["/leagues", "/teams"]);
    assert.equal(report.requests.used, 2);
    assert.equal(report.requests.limitReached, true);
    assert.equal(report.teams.inserted, 1);
    assert.equal(report.matches.inserted, 0);
    assert.equal(db.writes.length, 0);
  });

  await check("maxFixtures=1 does not request the next page", async () => {
    const db = new FakeDatabase({ leagues: [seedLeague()] });
    installFakeDatabase(db);

    const calls: string[] = [];
    const client = makeClient((url) => {
      calls.push(url.pathname + url.search);
      if (url.pathname === "/leagues") return jsonResponse(leagueEnvelope());
      if (url.pathname === "/teams") {
        return jsonResponse(
          teamsEnvelope([
            teamEntry(42, "Arsenal", "ARS"),
            teamEntry(49, "Chelsea", "CHE"),
            teamEntry(50, "Liverpool", "LIV"),
          ]),
        );
      }
      if (url.pathname === "/fixtures") {
        const page = Number(url.searchParams.get("page") ?? "1");
        assert.equal(page, 1, "page 2 must not be requested after maxFixtures is reached");
        return jsonResponse(
          fixtureEnvelope(
            [
              fixture(1001, { id: 42, name: "Arsenal" }, { id: 49, name: "Chelsea" }, "2026-12-05T15:00:00Z"),
              fixture(1002, { id: 50, name: "Liverpool" }, { id: 42, name: "Arsenal" }, "2026-12-06T15:00:00Z"),
            ],
            1,
            5,
          ),
        );
      }
      throw new Error(`unexpected request ${url.pathname}`);
    });

    const report = await syncFootballData(client, {
      seasonStartYear: SEASON,
      leagueIds: ["premier-league"],
      from: FROM,
      to: TO,
      maxRequests: 10,
      maxFixtures: 1,
      dryRun: true,
    });

    assert.equal(calls.filter((call) => call.startsWith("/fixtures")).length, 1);
    assert.equal(report.matches.inserted + report.matches.updated, 1);
    assert.ok(report.warnings.some((warning) => warning.includes("Match limit (1)")));
    assert.equal(db.writes.length, 0);
  });

  await check("repeat import updates the demo match and keeps its internal id and logo", async () => {
    const db = new FakeDatabase({
      leagues: [seedLeague()],
      teams: [
        seedTeam("arsenal", "Arsenal", "ARS", "https://cdn.test/arsenal.png"),
        seedTeam("chelsea", "Chelsea", "CHE", "https://cdn.test/chelsea.png"),
      ],
      matches: [seedMatch("m-demo-1", "2026-12-05T15:00:00.000Z")],
    });
    installFakeDatabase(db);

    const client = makeClient((url) => {
      if (url.pathname === "/leagues") return jsonResponse(leagueEnvelope());
      if (url.pathname === "/teams") {
        return jsonResponse(teamsEnvelope([teamEntry(42, "Arsenal", "ARS"), teamEntry(49, "Chelsea", "CHE")]));
      }
      if (url.pathname === "/fixtures") {
        return jsonResponse(
          fixtureEnvelope([
            fixture(1001, { id: 42, name: "Arsenal" }, { id: 49, name: "Chelsea" }, "2026-12-05T15:00:00Z"),
          ]),
        );
      }
      throw new Error(`unexpected request ${url.pathname}`);
    });

    const options = {
      seasonStartYear: SEASON,
      leagueIds: ["premier-league"],
      from: FROM,
      to: TO,
      maxRequests: 10,
      maxFixtures: 10,
      dryRun: false,
      syncTracking: false,
    } as const;

    const first = await syncFootballData(client, options);
    assert.equal(first.matches.inserted, 0);
    assert.equal(first.matches.updated, 1);
    assert.equal(db.matches.length, 1);
    assert.equal(db.matches[0].id, "m-demo-1");
    assert.equal(db.matches[0].external_id, "1001");
    assert.equal(db.matches[0].featured, true, "featured flag must be preserved");
    assert.equal(db.teams.find((team) => team.id === "arsenal")?.logo_url, "https://cdn.test/arsenal.png");
    assert.equal(db.teams.find((team) => team.id === "chelsea")?.logo_url, "https://cdn.test/chelsea.png");

    const second = await syncFootballData(client, options);
    assert.equal(second.matches.inserted, 0);
    assert.equal(second.matches.updated, 1);
    assert.equal(db.matches.length, 1, "repeated import must not create a duplicate");
    assert.equal(db.matches[0].id, "m-demo-1");
  });

  await check("an existing external link updates the row even outside the window", async () => {
    const db = new FakeDatabase({
      leagues: [seedLeague()],
      teams: [
        seedTeam("arsenal", "Arsenal", "ARS", null),
        seedTeam("chelsea", "Chelsea", "CHE", null),
      ],
      matches: [seedMatch("m-outside-window", "2026-11-01T15:00:00.000Z", "1001", "api-football")],
    });
    installFakeDatabase(db);

    const client = makeClient((url) => {
      if (url.pathname === "/leagues") return jsonResponse(leagueEnvelope());
      if (url.pathname === "/teams") {
        return jsonResponse(teamsEnvelope([teamEntry(42, "Arsenal", "ARS"), teamEntry(49, "Chelsea", "CHE")]));
      }
      if (url.pathname === "/fixtures") {
        return jsonResponse(
          fixtureEnvelope([
            fixture(1001, { id: 42, name: "Arsenal" }, { id: 49, name: "Chelsea" }, "2026-12-05T15:00:00Z"),
          ]),
        );
      }
      throw new Error(`unexpected request ${url.pathname}`);
    });

    const report = await syncFootballData(client, {
      seasonStartYear: SEASON,
      leagueIds: ["premier-league"],
      from: FROM,
      to: TO,
      maxRequests: 10,
      maxFixtures: 10,
      dryRun: false,
      syncTracking: false,
    });

    assert.equal(report.matches.inserted, 0);
    assert.equal(report.matches.updated, 1);
    assert.equal(db.matches.length, 1);
    assert.equal(db.matches[0].id, "m-outside-window");
    assert.equal(db.matches[0].kickoff_at, "2026-12-05T15:00:00.000Z");
  });

  await check("ambiguous demo matches are skipped instead of duplicated", async () => {
    const db = new FakeDatabase({
      leagues: [seedLeague()],
      teams: [
        seedTeam("arsenal", "Arsenal", "ARS", null),
        seedTeam("chelsea", "Chelsea", "CHE", null),
      ],
      matches: [
        seedMatch("m-demo-early", "2026-12-05T15:00:00.000Z"),
        seedMatch("m-demo-late", "2026-12-05T15:30:00.000Z"),
      ],
    });
    installFakeDatabase(db);

    const client = makeClient((url) => {
      if (url.pathname === "/leagues") return jsonResponse(leagueEnvelope());
      if (url.pathname === "/teams") {
        return jsonResponse(teamsEnvelope([teamEntry(42, "Arsenal", "ARS"), teamEntry(49, "Chelsea", "CHE")]));
      }
      if (url.pathname === "/fixtures") {
        return jsonResponse(
          fixtureEnvelope([
            fixture(1001, { id: 42, name: "Arsenal" }, { id: 49, name: "Chelsea" }, "2026-12-05T15:00:00Z"),
          ]),
        );
      }
      throw new Error(`unexpected request ${url.pathname}`);
    });

    const report = await syncFootballData(client, {
      seasonStartYear: SEASON,
      leagueIds: ["premier-league"],
      from: FROM,
      to: TO,
      maxRequests: 10,
      maxFixtures: 10,
      dryRun: true,
    });

    assert.equal(report.matches.inserted, 0);
    assert.equal(report.matches.updated, 0);
    assert.equal(report.matches.skipped, 1);
    assert.ok(report.skippedFixtures.some((item) => item.reason.includes("ambiguous demo match")));
    assert.equal(db.matches.length, 2);
    assert.equal(db.writes.length, 0);
  });

  await check("database errors in statistics are surfaced, not reported as missing data", async () => {
    const db = new FakeDatabase({
      leagues: [seedLeague()],
      teams: [
        seedTeam("arsenal", "Arsenal", "ARS", null),
        seedTeam("chelsea", "Chelsea", "CHE", null),
      ],
    });
    db.failStats = true;
    installFakeDatabase(db);

    const client = makeClient((url) => {
      if (url.pathname === "/leagues") return jsonResponse(leagueEnvelope());
      if (url.pathname === "/teams") {
        return jsonResponse(teamsEnvelope([teamEntry(42, "Arsenal", "ARS"), teamEntry(49, "Chelsea", "CHE")]));
      }
      if (url.pathname === "/fixtures") {
        return jsonResponse(
          fixtureEnvelope([
            fixture(1001, { id: 42, name: "Arsenal" }, { id: 49, name: "Chelsea" }, "2026-12-05T15:00:00Z"),
          ]),
        );
      }
      if (url.pathname === "/fixtures/statistics") return jsonResponse(statsEnvelope(42, 49));
      if (url.pathname === "/fixtures/events") return jsonResponse(eventsEnvelope(42));
      throw new Error(`unexpected request ${url.pathname}`);
    });

    await assert.rejects(
      () =>
        syncFootballData(client, {
          seasonStartYear: SEASON,
          leagueIds: ["premier-league"],
          from: FROM,
          to: TO,
          maxRequests: 10,
          maxFixtures: 10,
          includeStats: true,
          dryRun: false,
          syncTracking: false,
        }),
      /Database error while writing statistics for fixture 1001/,
    );
  });

  await check("database errors in events are surfaced, not reported as missing data", async () => {
    const db = new FakeDatabase({
      leagues: [seedLeague()],
      teams: [
        seedTeam("arsenal", "Arsenal", "ARS", null),
        seedTeam("chelsea", "Chelsea", "CHE", null),
      ],
    });
    db.failEvents = true;
    installFakeDatabase(db);

    const client = makeClient((url) => {
      if (url.pathname === "/leagues") return jsonResponse(leagueEnvelope());
      if (url.pathname === "/teams") {
        return jsonResponse(teamsEnvelope([teamEntry(42, "Arsenal", "ARS"), teamEntry(49, "Chelsea", "CHE")]));
      }
      if (url.pathname === "/fixtures") {
        return jsonResponse(
          fixtureEnvelope([
            fixture(1001, { id: 42, name: "Arsenal" }, { id: 49, name: "Chelsea" }, "2026-12-05T15:00:00Z"),
          ]),
        );
      }
      if (url.pathname === "/fixtures/events") return jsonResponse(eventsEnvelope(42));
      throw new Error(`unexpected request ${url.pathname}`);
    });

    await assert.rejects(
      () =>
        syncFootballData(client, {
          seasonStartYear: SEASON,
          leagueIds: ["premier-league"],
          from: FROM,
          to: TO,
          maxRequests: 10,
          maxFixtures: 10,
          includeEvents: true,
          dryRun: false,
          syncTracking: false,
        }),
      /Database error while writing events for fixture 1001/,
    );
  });

  console.log(`\n${passed} mock checks passed`);
}

main().catch((error: unknown) => {
  console.error("\nMock check failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
