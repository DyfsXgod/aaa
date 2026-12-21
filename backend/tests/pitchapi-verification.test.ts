import assert from "node:assert/strict";
import test from "node:test";
import type { QueryExecutor } from "../src/db/query";
import type { PitchApiMatch } from "../src/providers/pitchApi/types";
import {
  buildPitchMatchWriteValues,
  verifyPitchApiMatchesPersisted,
} from "../src/services/pitchApiSyncService";

type MatchVerificationRow = {
  external_id: string | null;
  provider: string | null;
  league_id: string | null;
  home_team_id: string | null;
  away_team_id: string | null;
  status: string;
  home_score: number | string | null;
  away_score: number | string | null;
  kickoff_at: string;
  date_label: string;
  time_label: string;
};

type VerificationTeam = {
  id: string;
  name: string;
  league_id?: string;
  provider: string | null;
  external_id: string | null;
};

type VerificationLink = { team_id: string; league_id: string };

function sqlNorm(value: string): string {
  return value.replace(/[^a-zA-Z0-9]+/g, "").toLowerCase();
}

function createVerificationExecutor(options: {
  matchRows: MatchVerificationRow[];
  teams?: VerificationTeam[];
  links?: VerificationLink[];
  failOn?: (text: string, values: unknown[], callNumber: number) => Error | undefined;
}) {
  const teams = (options.teams ?? []).map((team) => ({ ...team }));
  const links = (options.links ?? []).map((link) => ({ ...link }));
  const calls: Array<{ text: string; values: unknown[] }> = [];

  const executor: QueryExecutor & { calls: typeof calls; teams: typeof teams; links: typeof links } = {
    calls,
    teams,
    links,
    query: async (text: string, values: unknown[] = []) => {
      calls.push({ text, values });
      const callNumber = calls.length;
      const error = options.failOn?.(text, values, callNumber);
      if (error) throw error;

      const sql = text.replace(/\s+/g, " ").trim();
      if (!/^SELECT\b/i.test(sql)) {
        throw new Error(`Unexpected non-SELECT query during verification: ${sql}`);
      }

      if (sql.includes("FROM matches")) {
        return { rows: options.matchRows };
      }

      if (
        sql.includes("FROM teams") &&
        sql.includes("WHERE provider = $1 AND external_id = $2") &&
        !sql.includes("LEFT JOIN")
      ) {
        const [provider, externalId] = values as [string, string];
        return {
          rows: teams.filter(
            (team) => team.provider === provider && team.external_id === externalId,
          ),
        };
      }

      if (sql.includes("FROM teams") && sql.includes("WHERE id = $1")) {
        const [id] = values as [string];
        return { rows: teams.filter((team) => team.id === id) };
      }

      if (sql.includes("LEFT JOIN team_leagues tl")) {
        const [leagueId, name] = values as [string, string];
        const target = sqlNorm(name);
        const candidates = teams
          .filter((team) => sqlNorm(team.name) === target)
          .map((team) => ({
            team,
            priority:
              team.league_id === leagueId ||
              links.some((link) => link.team_id === team.id && link.league_id === leagueId)
                ? 0
                : 1,
          }))
          .sort((a, b) => a.priority - b.priority);
        return { rows: candidates.slice(0, 1).map((candidate) => candidate.team) };
      }

      throw new Error(`Unexpected query during verification: ${sql}`);
    },
  };

  return executor;
}

const BASE_MATCH: PitchApiMatch = {
  id: "m_1",
  date: "2027-01-02",
  time_utc: "2027-01-02T15:00:00Z",
  status: "finished",
  home_team: { id: "t_home", name: "Home FC" },
  away_team: { id: "t_away", name: "Away FC" },
  score_home: 2,
  score_away: 1,
};

const BASE_LEAGUE = "premier-league";
const BASE_TEAMS: VerificationTeam[] = [
  {
    id: "home-id",
    name: "Home FC",
    league_id: BASE_LEAGUE,
    provider: "pitchapi",
    external_id: "t_home",
  },
  {
    id: "away-id",
    name: "Away FC",
    league_id: BASE_LEAGUE,
    provider: "pitchapi",
    external_id: "t_away",
  },
];

function expectedRow(overrides: Partial<MatchVerificationRow> = {}): MatchVerificationRow {
  const expected = buildPitchMatchWriteValues(BASE_LEAGUE, BASE_MATCH, "home-id", "away-id");
  return {
    external_id: expected.externalId,
    provider: expected.provider,
    league_id: expected.leagueId,
    home_team_id: expected.homeTeamId,
    away_team_id: expected.awayTeamId,
    status: expected.status,
    home_score: expected.homeScore,
    away_score: expected.awayScore,
    kickoff_at: expected.kickoffAt,
    date_label: expected.dateLabel,
    time_label: expected.timeLabel,
    ...overrides,
  };
}

function networkError(code: "ECONNRESET" | "ETIMEDOUT" = "ECONNRESET"): NodeJS.ErrnoException {
  const error = new Error(code) as NodeJS.ErrnoException;
  error.code = code;
  return error;
}

test("verification returns persisted when all match fields and team ids match", async () => {
  const executor = createVerificationExecutor({
    matchRows: [expectedRow()],
    teams: BASE_TEAMS,
  });

  const result = await verifyPitchApiMatchesPersisted([BASE_MATCH], BASE_LEAGUE, executor);

  assert.equal(result, "persisted");
  assert.ok(executor.calls.length >= 3);
  assert.ok(executor.calls.every((call) => /^\s*SELECT\b/i.test(call.text)));
});

for (const [field, override] of [
  ["league_id", { league_id: "la-liga" }],
  ["home_team_id", { home_team_id: "wrong-home" }],
  ["away_team_id", { away_team_id: "wrong-away" }],
  ["date_label", { date_label: "03 Jan 2027" }],
  ["time_label", { time_label: "16:00" }],
  ["provider", { provider: "other-provider" }],
  ["status", { status: "scheduled" }],
  ["home_score", { home_score: 9 }],
  ["away_score", { away_score: 9 }],
  ["kickoff_at", { kickoff_at: "2027-01-02T16:00:00.000Z" }],
] as Array<[string, Partial<MatchVerificationRow>]>) {
  test(`verification returns not_persisted when ${field} differs`, async () => {
    const executor = createVerificationExecutor({
      matchRows: [expectedRow(override)],
      teams: BASE_TEAMS,
    });

    const result = await verifyPitchApiMatchesPersisted([BASE_MATCH], BASE_LEAGUE, executor);

    assert.equal(result, "not_persisted", field);
  });
}

test("verification returns not_persisted when external_id differs", async () => {
  const executor = createVerificationExecutor({
    matchRows: [expectedRow({ external_id: "other-external-id" })],
    teams: BASE_TEAMS,
  });

  assert.equal(
    await verifyPitchApiMatchesPersisted([BASE_MATCH], BASE_LEAGUE, executor),
    "not_persisted",
  );
});

test("verification returns not_persisted when the match row is absent", async () => {
  const executor = createVerificationExecutor({ matchRows: [], teams: BASE_TEAMS });

  assert.equal(
    await verifyPitchApiMatchesPersisted([BASE_MATCH], BASE_LEAGUE, executor),
    "not_persisted",
  );
  assert.equal(executor.calls.length, 1, "team resolution must not run when match is missing");
});

test("verification propagates SQL errors instead of returning persisted", async () => {
  const sqlError = Object.assign(new Error("relation does not exist"), { code: "42P01" });
  const executor = createVerificationExecutor({
    matchRows: [expectedRow()],
    teams: BASE_TEAMS,
    failOn: (text) => (text.includes("FROM matches") ? sqlError : undefined),
  });

  await assert.rejects(
    verifyPitchApiMatchesPersisted([BASE_MATCH], BASE_LEAGUE, executor),
    (error: unknown) => error === sqlError,
  );
  assert.equal(executor.calls.length, 1, "SQL errors must not be retried as reads");
});

test("verification propagates network errors during team resolution instead of confirming persistence", async () => {
  const network = networkError("ECONNRESET");
  const executor = createVerificationExecutor({
    matchRows: [expectedRow()],
    teams: BASE_TEAMS,
    failOn: (text) => (text.includes("FROM teams") ? network : undefined),
  });

  await assert.rejects(
    verifyPitchApiMatchesPersisted([BASE_MATCH], BASE_LEAGUE, executor),
    (error: unknown) => error === network,
  );
});

test("verification resolves the external team id before overrides and name fallback", async () => {
  const match: PitchApiMatch = {
    ...BASE_MATCH,
    home_team: { id: "t_3CPHHF", name: "Inter" },
  };
  const teams: VerificationTeam[] = [
    {
      id: "external-inter",
      name: "Inter",
      league_id: "serie-a",
      provider: "pitchapi",
      external_id: "t_3CPHHF",
    },
    { id: "inter", name: "Inter", league_id: "serie-a", provider: null, external_id: null },
  ];
  const expected = buildPitchMatchWriteValues("serie-a", match, "external-inter", "away-id");
  const executor = createVerificationExecutor({
    matchRows: [
      {
        external_id: expected.externalId,
        provider: expected.provider,
        league_id: expected.leagueId,
        home_team_id: expected.homeTeamId,
        away_team_id: expected.awayTeamId,
        status: expected.status,
        home_score: expected.homeScore,
        away_score: expected.awayScore,
        kickoff_at: expected.kickoffAt,
        date_label: expected.dateLabel,
        time_label: expected.timeLabel,
      },
    ],
    teams: [
      ...teams,
      {
        id: "away-id",
        name: "Away FC",
        league_id: "serie-a",
        provider: "pitchapi",
        external_id: "t_away",
      },
    ],
  });

  assert.equal(
    await verifyPitchApiMatchesPersisted([match], "serie-a", executor),
    "persisted",
  );
});

test("verification resolves explicit override before normalized-name fallback without updating teams", async () => {
  const match: PitchApiMatch = {
    ...BASE_MATCH,
    home_team: { id: "t_3CPHHF", name: "Inter" },
  };
  const teams: VerificationTeam[] = [
    { id: "inter", name: "Inter Milan", league_id: "serie-a", provider: null, external_id: null },
    { id: "decoy", name: "Inter", league_id: "serie-a", provider: null, external_id: null },
    {
      id: "away-id",
      name: "Away FC",
      league_id: "serie-a",
      provider: "pitchapi",
      external_id: "t_away",
    },
  ];
  const expected = buildPitchMatchWriteValues("serie-a", match, "inter", "away-id");
  const executor = createVerificationExecutor({
    matchRows: [
      {
        external_id: expected.externalId,
        provider: expected.provider,
        league_id: expected.leagueId,
        home_team_id: expected.homeTeamId,
        away_team_id: expected.awayTeamId,
        status: expected.status,
        home_score: expected.homeScore,
        away_score: expected.awayScore,
        kickoff_at: expected.kickoffAt,
        date_label: expected.dateLabel,
        time_label: expected.timeLabel,
      },
    ],
    teams,
  });
  const snapshot = JSON.stringify(executor.teams);

  assert.equal(
    await verifyPitchApiMatchesPersisted([match], "serie-a", executor),
    "persisted",
  );
  assert.equal(JSON.stringify(executor.teams), snapshot);
  assert.ok(executor.calls.every((call) => /^\s*SELECT\b/i.test(call.text)));
  assert.equal(
    executor.calls.some((call) => /INSERT\s+INTO|UPDATE\s+teams|DELETE\s+FROM|FOR\s+UPDATE/i.test(call.text)),
    false,
  );
});

test("verification resolves name fallback and does not create or modify teams", async () => {
  const match: PitchApiMatch = {
    ...BASE_MATCH,
    home_team: { id: "t_unlinked_home", name: "Home FC" },
  };
  const teams: VerificationTeam[] = [
    {
      id: "home-by-name",
      name: "Home FC",
      league_id: BASE_LEAGUE,
      provider: null,
      external_id: null,
    },
    {
      id: "away-id",
      name: "Away FC",
      league_id: BASE_LEAGUE,
      provider: "pitchapi",
      external_id: "t_away",
    },
  ];
  const expected = buildPitchMatchWriteValues(BASE_LEAGUE, match, "home-by-name", "away-id");
  const executor = createVerificationExecutor({
    matchRows: [
      {
        external_id: expected.externalId,
        provider: expected.provider,
        league_id: expected.leagueId,
        home_team_id: expected.homeTeamId,
        away_team_id: expected.awayTeamId,
        status: expected.status,
        home_score: expected.homeScore,
        away_score: expected.awayScore,
        kickoff_at: expected.kickoffAt,
        date_label: expected.dateLabel,
        time_label: expected.timeLabel,
      },
    ],
    teams,
  });
  const before = JSON.stringify(executor.teams);

  assert.equal(
    await verifyPitchApiMatchesPersisted([match], BASE_LEAGUE, executor),
    "persisted",
  );
  assert.equal(JSON.stringify(executor.teams), before);
  assert.ok(executor.calls.every((call) => /^\s*SELECT\b/i.test(call.text)));
  assert.equal(
    executor.calls.some((call) => /INSERT\s+INTO|UPDATE\s+teams|DELETE\s+FROM|FOR\s+UPDATE/i.test(call.text)),
    false,
  );
});

test("verification returns not_persisted when expected team cannot be resolved", async () => {
  const executor = createVerificationExecutor({ matchRows: [expectedRow()], teams: [] });

  assert.equal(
    await verifyPitchApiMatchesPersisted([BASE_MATCH], BASE_LEAGUE, executor),
    "not_persisted",
  );
});

test("verification returns not_persisted when a candidate team has conflicting provider or external id", async () => {
  const conflictingTeams: VerificationTeam[] = [
    {
      id: "home-id",
      name: "Home FC",
      league_id: BASE_LEAGUE,
      provider: "other-provider",
      external_id: "t_home",
    },
    BASE_TEAMS[1],
  ];
  const executor = createVerificationExecutor({
    matchRows: [expectedRow()],
    teams: conflictingTeams,
  });

  // byExternal still finds the row only when provider matches; use override/name path
  // for the conflict check by matching a team by name with an incompatible provider.
  const overrideMatch: PitchApiMatch = {
    ...BASE_MATCH,
    home_team: { id: "t_unlinked_home", name: "Home FC" },
  };
  const conflictExecutor = createVerificationExecutor({
    matchRows: [
      expectedRow({
        home_team_id: "home-by-name",
      }),
    ],
    teams: [
      {
        id: "home-by-name",
        name: "Home FC",
        league_id: BASE_LEAGUE,
        provider: "other-provider",
        external_id: null,
      },
      BASE_TEAMS[1],
    ],
  });

  assert.equal(
    await verifyPitchApiMatchesPersisted([overrideMatch], BASE_LEAGUE, conflictExecutor),
    "not_persisted",
  );
  assert.equal(
    await verifyPitchApiMatchesPersisted([BASE_MATCH], BASE_LEAGUE, executor),
    "not_persisted",
  );
});

test("shared expected-values builder matches write fields and rejects invalid kickoff", () => {
  const values = buildPitchMatchWriteValues(BASE_LEAGUE, BASE_MATCH, "home-id", "away-id");
  assert.deepEqual(values, {
    externalId: "m_1",
    leagueId: "premier-league",
    homeTeamId: "home-id",
    awayTeamId: "away-id",
    status: "finished",
    homeScore: 2,
    awayScore: 1,
    kickoffAt: "2027-01-02T15:00:00.000Z",
    dateLabel: "02 Jan 2027",
    timeLabel: "15:00",
    provider: "pitchapi",
  });
  assert.throws(
    () =>
      buildPitchMatchWriteValues(BASE_LEAGUE, { ...BASE_MATCH, date: "not-a-date", time_utc: null }, "h", "a"),
    /Invalid kickoff date/,
  );
});
