import assert from "node:assert/strict";
import test, { after } from "node:test";
import type { PoolClient } from "pg";
import { closeDatabasePool } from "../src/config/db";
import type { PitchApiMatch } from "../src/providers/pitchApi/types";
import {
  PITCHAPI_TEAM_OVERRIDES,
  ensureTeam,
  mapStatus,
  matchLeague,
  writeMatch,
} from "../src/services/pitchApiSyncService";

after(async () => {
  await closeDatabasePool().catch(() => undefined);
});

type FakeTeam = {
  id: string;
  name: string;
  league_id: string;
  provider: string | null;
  external_id: string | null;
  logo_url: string | null;
  code: string;
};

type FakeLink = { team_id: string; league_id: string };

function sqlNorm(value: string): string {
  return value.replace(/[^a-zA-Z0-9]+/g, "").toLowerCase();
}

/**
 * Minimal in-memory stand-in for the PoolClient queries issued by ensureTeam.
 * It mirrors the SQL semantics that matter for matching and logo updates.
 */
function createFakeDb(initialTeams: FakeTeam[], initialLinks: FakeLink[] = []) {
  const teams = initialTeams.map((team) => ({ ...team }));
  const links = initialLinks.map((link) => ({ ...link }));
  const queries: Array<{ text: string; values: unknown[] }> = [];

  const db = {
    async query(text: string, values: unknown[] = []) {
      queries.push({ text, values });

      if (text.includes("FROM teams\n     WHERE provider = $1 AND external_id = $2")) {
        const [provider, externalId] = values as [string, string];
        const rows = teams.filter(
          (team) => team.provider === provider && team.external_id === externalId,
        );
        return { rows, rowCount: rows.length };
      }

      if (text.includes("SELECT 1 FROM teams WHERE id = $1")) {
        const [id] = values as [string];
        const rows = teams.some((team) => team.id === id) ? [{ exists: 1 }] : [];
        return { rows, rowCount: rows.length };
      }

      if (text.includes("SELECT 1 FROM teams WHERE league_id = $1 AND code = $2")) {
        const [leagueId, code] = values as [string, string];
        const rows = teams.some((team) => team.league_id === leagueId && team.code === code)
          ? [{ exists: 1 }]
          : [];
        return { rows, rowCount: rows.length };
      }

      if (text.includes("FROM teams\n       WHERE id = $1")) {
        const [id] = values as [string];
        const rows = teams.filter((team) => team.id === id);
        return { rows, rowCount: rows.length };
      }

      if (text.includes("LEFT JOIN team_leagues tl")) {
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
        const rows = candidates.slice(0, 1).map((candidate) => candidate.team);
        return { rows, rowCount: rows.length };
      }

      if (text.includes("INSERT INTO team_leagues")) {
        const [teamId, leagueId] = values as [string, string];
        if (!links.some((link) => link.team_id === teamId && link.league_id === leagueId)) {
          links.push({ team_id: teamId, league_id: leagueId });
        }
        return { rows: [], rowCount: 1 };
      }

      if (text.includes("INSERT INTO teams")) {
        const [id, name, code, leagueId, logoUrl, provider, externalId] = values as [
          string,
          string,
          string,
          string,
          string | null,
          string,
          string,
        ];
        teams.push({
          id,
          name,
          league_id: leagueId,
          code,
          provider,
          external_id: externalId,
          logo_url: logoUrl ?? null,
        });
        return { rows: [], rowCount: 1 };
      }

      if (text.includes("UPDATE teams") && text.includes("SET provider = $1")) {
        const [provider, externalId, imageUrl, id] = values as [string, string, string, string];
        const team = teams.find((item) => item.id === id);
        if (team) {
          team.provider = provider;
          team.external_id = externalId;
          if (!team.logo_url || team.logo_url.trim() === "") {
            team.logo_url = imageUrl || null;
          }
        }
        return { rows: [], rowCount: team ? 1 : 0 };
      }

      if (text.includes("UPDATE teams") && text.includes("btrim(logo_url)")) {
        const [imageUrl, id] = values as [string, string];
        const team = teams.find((item) => item.id === id);
        if (team && (!team.logo_url || team.logo_url.trim() === "")) {
          team.logo_url = imageUrl || null;
        }
        return { rows: [], rowCount: team ? 1 : 0 };
      }

      throw new Error(`Unexpected query in fake DB: ${text}`);
    },
  };

  return { db: db as unknown as PoolClient, teams, links, queries };
}

const OLD_LOGO = "https://crests.football-data.org/57.png";
const API_LOGO = "https://cdn.pitchapi.dev/images/teams/arsenal.webp";

test("explicit PitchAPI mapping resolves the 9 clubs to existing FOOTLY ids", async () => {
  const expected: Record<string, { teamId: string; leagueId: string; name: string }> = {
    t_3CPHHF: { teamId: "inter", leagueId: "serie-a", name: "Inter" },
    t_1DYf1D: { teamId: "ac-milan", leagueId: "serie-a", name: "Milan" },
    t_0RhqmW: { teamId: "roma", leagueId: "serie-a", name: "Roma" },
    t_1cpjqO: { teamId: "bayern", leagueId: "bundesliga", name: "Bayern München" },
    t_2s2eyG: { teamId: "marseille", leagueId: "ligue-1", name: "Marseille" },
    t_13gLEF: { teamId: "monaco", leagueId: "ligue-1", name: "Monaco" },
    t_0tnX1I: { teamId: "lille", leagueId: "ligue-1", name: "Lille" },
    t_0xMlRV: { teamId: "lyon", leagueId: "ligue-1", name: "Lyon" },
    t_0QUJ2Y: { teamId: "nice", leagueId: "ligue-1", name: "Nice" },
  };

  assert.deepEqual(Object.keys(PITCHAPI_TEAM_OVERRIDES).sort(), Object.keys(expected).sort());

  for (const [pitchTeamId, config] of Object.entries(expected)) {
    // Existing name differs from PitchAPI, so only the explicit map can match.
    const fake = createFakeDb([
      {
        id: config.teamId,
        name: `${config.name} Old Name`,
        league_id: config.leagueId,
        provider: null,
        external_id: null,
        logo_url: "https://storage.example/logo.png",
        code: "OLD",
      },
    ]);

    const resolved = await ensureTeam(
      fake.db,
      config.leagueId,
      pitchTeamId,
      config.name,
      "https://cdn.pitchapi.dev/images/teams/new.webp",
    );

    assert.equal(resolved, config.teamId, pitchTeamId);
    assert.equal(fake.teams.length, 1, `no duplicate created for ${pitchTeamId}`);
    assert.equal(fake.teams[0].provider, "pitchapi");
    assert.equal(fake.teams[0].external_id, pitchTeamId);
    assert.equal(fake.teams[0].logo_url, "https://storage.example/logo.png");
    assert.deepEqual(fake.links, [{ team_id: config.teamId, league_id: config.leagueId }]);
  }
});

test("explicit mapping runs before the normalized-name fallback", async () => {
  const fake = createFakeDb([
    {
      id: "inter",
      name: "Inter Milan",
      league_id: "serie-a",
      provider: null,
      external_id: null,
      logo_url: "https://storage.example/inter.png",
      code: "INT",
    },
    {
      id: "decoy",
      name: "Inter",
      league_id: "serie-a",
      provider: null,
      external_id: null,
      logo_url: "https://storage.example/decoy.png",
      code: "DEC",
    },
  ]);

  const resolved = await ensureTeam(
    fake.db,
    "champions-league",
    "t_3CPHHF",
    "Inter",
    "https://cdn.pitchapi.dev/images/teams/inter.webp",
  );

  assert.equal(resolved, "inter");
  assert.equal(fake.teams.length, 2);
  const decoy = fake.teams.find((team) => team.id === "decoy");
  assert.equal(decoy?.provider, null);
  assert.equal(decoy?.external_id, null);
  const inter = fake.teams.find((team) => team.id === "inter");
  assert.equal(inter?.provider, "pitchapi");
  assert.equal(inter?.external_id, "t_3CPHHF");
  assert.equal(inter?.logo_url, "https://storage.example/inter.png");
  assert.deepEqual(fake.links, [{ team_id: "inter", league_id: "champions-league" }]);
});

test("existing non-empty logo_url is preserved on name fallback and on repeat sync", async () => {
  const fake = createFakeDb([
    {
      id: "arsenal",
      name: "Arsenal",
      league_id: "premier-league",
      provider: null,
      external_id: null,
      logo_url: OLD_LOGO,
      code: "ARS",
    },
  ]);

  const first = await ensureTeam(fake.db, "premier-league", "t_arsenal", "Arsenal", API_LOGO);
  assert.equal(first, "arsenal");
  assert.equal(fake.teams[0].logo_url, OLD_LOGO);

  // Subsequent syncs resolve by provider + external_id and still keep the logo.
  const second = await ensureTeam(
    fake.db,
    "champions-league",
    "t_arsenal",
    "Arsenal",
    "https://cdn.pitchapi.dev/images/teams/arsenal-new.webp",
  );
  assert.equal(second, "arsenal");
  assert.equal(fake.teams[0].logo_url, OLD_LOGO);
  assert.equal(fake.teams.length, 1);
  assert.deepEqual(fake.links, [
    { team_id: "arsenal", league_id: "premier-league" },
    { team_id: "arsenal", league_id: "champions-league" },
  ]);
});

test("existing team with null or empty logo_url receives the PitchAPI logo", async () => {
  for (const initialLogo of [null, "", "   "]) {
    const fake = createFakeDb([
      {
        id: "arsenal",
        name: "Arsenal",
        league_id: "premier-league",
        provider: null,
        external_id: null,
        logo_url: initialLogo,
        code: "ARS",
      },
    ]);

    const resolved = await ensureTeam(fake.db, "premier-league", "t_arsenal", "Arsenal", API_LOGO);
    assert.equal(resolved, "arsenal");
    assert.equal(fake.teams[0].logo_url, API_LOGO, JSON.stringify(initialLogo));
    assert.equal(fake.teams[0].provider, "pitchapi");
    assert.equal(fake.teams[0].external_id, "t_arsenal");
  }
});

test("new team is created with the PitchAPI logo_url", async () => {
  const fake = createFakeDb([]);

  const resolved = await ensureTeam(
    fake.db,
    "premier-league",
    "t_coventry",
    "Coventry City",
    API_LOGO,
  );

  assert.equal(resolved, "pitch-coventry-city");
  assert.equal(fake.teams.length, 1);
  assert.equal(fake.teams[0].id, "pitch-coventry-city");
  assert.equal(fake.teams[0].provider, "pitchapi");
  assert.equal(fake.teams[0].external_id, "t_coventry");
  assert.equal(fake.teams[0].logo_url, API_LOGO);
  assert.deepEqual(fake.links, [
    { team_id: "pitch-coventry-city", league_id: "premier-league" },
  ]);
});

test("override mapping fails loudly if the configured FOOTLY team is missing", async () => {
  const fake = createFakeDb([]);

  await assert.rejects(
    () => ensureTeam(fake.db, "serie-a", "t_3CPHHF", "Inter", API_LOGO),
    /FOOTLY team "inter".*was not found/,
  );
  assert.equal(fake.teams.length, 0);
});

test("mapStatus explicitly maps not_started to scheduled", () => {
  assert.equal(mapStatus("not_started"), "scheduled");
  assert.equal(mapStatus("NOT STARTED"), "scheduled");
  assert.equal(mapStatus("scheduled"), "scheduled");
  assert.equal(mapStatus("finished"), "finished");
  assert.equal(mapStatus("live"), "live");
  assert.equal(mapStatus("halftime"), "halftime");
  assert.equal(mapStatus("unknown_status"), "scheduled");
});

test("matchLeague refuses to pick the first league when candidates are ambiguous", () => {
  const target = {
    id: "premier-league",
    aliases: ["premier league", "english premier league"],
    countryCode: "ENG",
  };

  assert.throws(
    () =>
      matchLeague(
        [
          { id: "l_eng_1", name: "Premier League", country_code: "ENG" },
          { id: "l_eng_2", name: "Premier League", country_code: "ENG" },
        ],
        target,
      ),
    /multiple leagues matching FOOTLY league "premier-league"/,
  );
});

test("matchLeague selects the country-specific league and ignores other countries", () => {
  const target = {
    id: "premier-league",
    aliases: ["premier league"],
    countryCode: "ENG",
  };

  const selected = matchLeague(
    [
      { id: "l_rus", name: "Premier League", country_code: "RUS" },
      { id: "l_eng", name: "Premier League", country_code: "ENG" },
    ],
    target,
  );

  assert.equal(selected?.id, "l_eng");
});

type FakeMatch = {
  id: string;
  league_id: string;
  home_team_id: string;
  away_team_id: string;
  status: string;
  minute: number | null;
  date_label: string;
  time_label: string;
  kickoff_at: string;
  venue: string;
  home_score: number | null;
  away_score: number | null;
  halftime_home_score: number | null;
  halftime_away_score: number | null;
  featured: boolean;
  provider: string | null;
  external_id: string | null;
};

/**
 * Minimal in-memory stand-in for the PoolClient queries issued by writeMatch.
 * It deliberately still understands the removed demo-reuse query so that a
 * regression would return a demo row and be caught by the tests.
 */
function createFakeMatchDb(initialMatches: FakeMatch[]) {
  const matches = initialMatches.map((match) => ({ ...match }));
  const queries: Array<{ text: string; values: unknown[] }> = [];

  const db = {
    async query(text: string, values: unknown[] = []) {
      queries.push({ text, values });

      if (text.includes("SELECT id FROM matches WHERE provider = $1 AND external_id = $2")) {
        const [provider, externalId] = values as [string, string];
        const rows = matches
          .filter((match) => match.provider === provider && match.external_id === externalId)
          .map((match) => ({ id: match.id }));
        return { rows, rowCount: rows.length };
      }

      if (
        text.includes("FROM matches") &&
        text.includes("provider IS NULL") &&
        text.includes("external_id IS NULL")
      ) {
        const [leagueId, homeTeamId, awayTeamId, kickoffIso] = values as [
          string,
          string,
          string,
          string,
        ];
        const kickoffMs = new Date(kickoffIso).getTime();
        const rows = matches
          .filter(
            (match) =>
              match.provider === null &&
              match.external_id === null &&
              match.league_id === leagueId &&
              match.home_team_id === homeTeamId &&
              match.away_team_id === awayTeamId &&
              Math.abs(new Date(match.kickoff_at).getTime() - kickoffMs) <= 24 * 60 * 60 * 1000,
          )
          .map((match) => ({ id: match.id }));
        return { rows, rowCount: rows.length };
      }

      if (text.includes("SELECT 1 FROM matches WHERE id = $1")) {
        const [id] = values as [string];
        const rows = matches.some((match) => match.id === id) ? [{ exists: 1 }] : [];
        return { rows, rowCount: rows.length };
      }

      if (text.includes("UPDATE matches SET")) {
        const [
          leagueId,
          homeTeamId,
          awayTeamId,
          status,
          dateLabel,
          timeLabel,
          kickoffAt,
          homeScore,
          awayScore,
          provider,
          externalId,
          id,
        ] = values as [
          string,
          string,
          string,
          string,
          string,
          string,
          string,
          number | null,
          number | null,
          string,
          string,
          string,
        ];
        const row = matches.find((match) => match.id === id);
        if (row) {
          Object.assign(row, {
            league_id: leagueId,
            home_team_id: homeTeamId,
            away_team_id: awayTeamId,
            status,
            date_label: dateLabel,
            time_label: timeLabel,
            kickoff_at: kickoffAt,
            home_score: homeScore,
            away_score: awayScore,
            provider,
            external_id: externalId,
          });
        }
        return { rows: [], rowCount: row ? 1 : 0 };
      }

      if (text.includes("INSERT INTO matches")) {
        const [
          id,
          leagueId,
          homeTeamId,
          awayTeamId,
          status,
          dateLabel,
          timeLabel,
          kickoffAt,
          homeScore,
          awayScore,
          provider,
          externalId,
        ] = values as [
          string,
          string,
          string,
          string,
          string,
          string,
          string,
          string,
          number | null,
          number | null,
          string,
          string,
        ];
        matches.push({
          id,
          league_id: leagueId,
          home_team_id: homeTeamId,
          away_team_id: awayTeamId,
          status,
          minute: null,
          date_label: dateLabel,
          time_label: timeLabel,
          kickoff_at: kickoffAt,
          venue: "",
          home_score: homeScore,
          away_score: awayScore,
          halftime_home_score: null,
          halftime_away_score: null,
          featured: false,
          provider,
          external_id: externalId,
        });
        return { rows: [], rowCount: 1 };
      }

      throw new Error(`Unexpected query in fake match DB: ${text}`);
    },
  };

  return { db: db as unknown as PoolClient, matches, queries };
}

const DEMO_MATCH: FakeMatch = {
  id: "m-demo-1",
  league_id: "premier-league",
  home_team_id: "arsenal",
  away_team_id: "liverpool",
  status: "scheduled",
  minute: null,
  date_label: "05 Dec 2026",
  time_label: "17:30",
  kickoff_at: "2026-12-05T17:30:00.000Z",
  venue: "Emirates Stadium",
  home_score: 1,
  away_score: 0,
  halftime_home_score: null,
  halftime_away_score: null,
  featured: true,
  provider: null,
  external_id: null,
};

test("writeMatch never reuses or updates a matching unlinked demo fixture", async () => {
  const fake = createFakeMatchDb([DEMO_MATCH]);
  const demoSnapshot = { ...DEMO_MATCH };
  const match: PitchApiMatch = {
    id: "m_demo_1",
    date: "2026-12-05",
    time_utc: "2026-12-05T17:30:00Z",
    status: "finished",
    home_team: { id: "t_arsenal", name: "Arsenal" },
    away_team: { id: "t_liverpool", name: "Liverpool" },
    score_home: 3,
    score_away: 1,
  };

  const outcome = await writeMatch(fake.db, "premier-league", match, "arsenal", "liverpool");

  assert.equal(outcome, "inserted");
  assert.equal(fake.matches.length, 2);

  // The existing demo row is byte-for-byte unchanged.
  assert.deepEqual(fake.matches.find((row) => row.id === "m-demo-1"), demoSnapshot);

  const created = fake.matches.find((row) => row.id !== "m-demo-1");
  assert.ok(created);
  assert.equal(created.id, "pitch-m-demo-1");
  assert.equal(created.league_id, "premier-league");
  assert.equal(created.home_team_id, "arsenal");
  assert.equal(created.away_team_id, "liverpool");
  assert.equal(created.status, "finished");
  assert.equal(created.home_score, 3);
  assert.equal(created.away_score, 1);
  assert.equal(created.provider, "pitchapi");
  assert.equal(created.external_id, "m_demo_1");
  assert.equal(created.kickoff_at, "2026-12-05T17:30:00.000Z");
  assert.equal(created.minute, null);
  assert.equal(created.venue, "");
  assert.equal(created.featured, false);

  assert.equal(
    fake.queries.some((query) => /provider IS NULL|external_id IS NULL|BETWEEN/i.test(query.text)),
    false,
  );
  assert.equal(
    fake.queries.some((query) => query.text.includes("UPDATE matches")),
    false,
  );
});

test("writeMatch updates an existing PitchAPI match in place and preserves its internal id", async () => {
  const existing: FakeMatch = {
    id: "internal-real-42",
    league_id: "premier-league",
    home_team_id: "arsenal",
    away_team_id: "liverpool",
    status: "scheduled",
    minute: null,
    date_label: "01 Jan 2027",
    time_label: "12:00",
    kickoff_at: "2027-01-01T12:00:00.000Z",
    venue: "",
    home_score: null,
    away_score: null,
    halftime_home_score: null,
    halftime_away_score: null,
    featured: false,
    provider: "pitchapi",
    external_id: "m_real_1",
  };
  const fake = createFakeMatchDb([existing]);
  const match: PitchApiMatch = {
    id: "m_real_1",
    date: "2027-01-02",
    time_utc: "2027-01-02T15:00:00Z",
    status: "finished",
    home_team: { id: "t_arsenal", name: "Arsenal" },
    away_team: { id: "t_liverpool", name: "Liverpool" },
    score_home: 2,
    score_away: 1,
  };

  const first = await writeMatch(fake.db, "premier-league", match, "arsenal", "liverpool");
  assert.equal(first, "updated");
  assert.equal(fake.matches.length, 1);
  assert.equal(fake.matches[0].id, "internal-real-42");
  assert.equal(fake.matches[0].status, "finished");
  assert.equal(fake.matches[0].home_score, 2);
  assert.equal(fake.matches[0].away_score, 1);
  assert.equal(fake.matches[0].date_label, "02 Jan 2027");
  assert.equal(fake.matches[0].time_label, "15:00");
  assert.equal(fake.matches[0].kickoff_at, "2027-01-02T15:00:00.000Z");
  assert.equal(fake.matches[0].provider, "pitchapi");
  assert.equal(fake.matches[0].external_id, "m_real_1");

  // A repeated sync updates the same row again without creating duplicates.
  const second = await writeMatch(
    fake.db,
    "premier-league",
    { ...match, score_home: 2, score_away: 2 },
    "arsenal",
    "liverpool",
  );
  assert.equal(second, "updated");
  assert.equal(fake.matches.length, 1);
  assert.equal(fake.matches[0].id, "internal-real-42");
  assert.equal(fake.matches[0].away_score, 2);

  assert.equal(
    fake.queries.some((query) => /provider IS NULL|external_id IS NULL/.test(query.text)),
    false,
  );
  assert.equal(
    fake.queries.some((query) => query.text.includes("INSERT INTO matches")),
    false,
  );
});

test("writeMatch creates a new PitchAPI match with provider pitchapi and a deterministic pitch id", async () => {
  const fake = createFakeMatchDb([]);
  const match: PitchApiMatch = {
    id: "m_new_1",
    date: "2027-02-01",
    time_utc: "2027-02-01T18:00:00Z",
    status: "not_started",
    home_team: { id: "t_inter", name: "Inter" },
    away_team: { id: "t_milan", name: "Milan" },
  };

  const outcome = await writeMatch(fake.db, "serie-a", match, "inter", "ac-milan");

  assert.equal(outcome, "inserted");
  assert.equal(fake.matches.length, 1);
  const created = fake.matches[0];
  assert.equal(created.id, "pitch-m-new-1");
  assert.equal(created.league_id, "serie-a");
  assert.equal(created.status, "scheduled");
  assert.equal(created.provider, "pitchapi");
  assert.equal(created.external_id, "m_new_1");
  assert.equal(created.kickoff_at, "2027-02-01T18:00:00.000Z");
  assert.equal(created.home_score, null);
  assert.equal(created.away_score, null);
  assert.equal(
    fake.queries.some((query) => /provider IS NULL|external_id IS NULL/.test(query.text)),
    false,
  );
});
