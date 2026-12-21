import assert from "node:assert/strict";
import test, { after } from "node:test";
import { closeDatabasePool } from "../src/config/db";
import {
  buildMatchStatsRows,
  buildPlayerSeasonStatsRow,
  type SeedPlayer,
} from "../database/seedMappers";
import {
  assertValidSeason,
  mapPlayerRow,
  mapPlayerSeasonStatsRow,
  emptyPlayerSeasonStatsDto,
  type PlayerRowDb,
  type PlayerSeasonStatsRowDb,
} from "../src/services/mappers";
import { assertValidPlayerId } from "../src/services/playersService";
import { availableMetric, unavailableMetric } from "../src/services/provenance";

after(async () => {
  await closeDatabasePool().catch(() => undefined);
});

const basePlayer: SeedPlayer = {
  id: "test-player",
  teamId: "team-a",
  name: "Test Player",
  shortName: "Test",
  position: "FW",
  nationality: "England",
  countryCode: "ENG",
  age: 24,
  height: 180,
  number: 9,
  stats: {
    apps: 10,
    goals: 3,
    assists: 2,
    rating: 0,
    minutes: 900,
    yellowCards: 1,
    redCards: 0,
    xG: 0,
  },
  statCoverage: {
    apps: true,
    goals: true,
    assists: true,
    rating: false,
    minutes: true,
    yellowCards: true,
    redCards: true,
    xG: false,
  },
  dataSource: "VERIFIED",
  verifiedAt: "2026-12-21",
  photoUrl: "/images/players/test.webp",
};

const validStats = {
  possession: [55, 45] as [number, number],
  shots: [12, 8] as [number, number],
  shotsOnTarget: [5, 3] as [number, number],
  corners: [4, 2] as [number, number],
  fouls: [10, 12] as [number, number],
  offsides: [1, 2] as [number, number],
  yellowCards: [1, 2] as [number, number],
  redCards: [0, 0] as [number, number],
  xG: [1.6, 0.8] as [number, number],
};

function statsRow(overrides: Partial<PlayerSeasonStatsRowDb> = {}): PlayerSeasonStatsRowDb {
  return {
    player_id: "test-player",
    season: "2026/27",
    apps: 10,
    goals: 3,
    assists: 2,
    rating: null,
    minutes: 900,
    yellow_cards: 1,
    red_cards: 0,
    xg: null,
    xa: null,
    shots: null,
    shots_on_target: null,
    key_passes: null,
    successful_dribbles: null,
    passes_total: null,
    passes_accurate: null,
    pass_accuracy: null,
    tackles: null,
    interceptions: null,
    blocks: null,
    duels_won: null,
    fouls_committed: null,
    fouls_drawn: null,
    offsides: null,
    penalties_won: null,
    penalties_scored: null,
    penalties_missed: null,
    stat_coverage: {
      apps: true,
      goals: true,
      assists: true,
      minutes: true,
      yellowCards: true,
      redCards: true,
      rating: false,
      xG: false,
      shots: false,
    },
    source: "verified-local-dataset",
    provider: null,
    verified_at: "2026-12-21T00:00:00.000Z",
    updated_at: "2026-12-22T00:00:00.000Z",
    ...overrides,
  };
}

test("seed mapper stores NULL for uncovered rating/xG and leaves new fields NULL", () => {
  const row = buildPlayerSeasonStatsRow(basePlayer, "2026/27", "2026-12-22T12:00:00.000Z");
  assert.equal(row.rating, null);
  assert.equal(row.xg, null);
  assert.equal(row.xa, null);
  assert.equal(row.shots, null);
  assert.equal(row.passesTotal, null);
  assert.equal(row.penaltiesMissed, null);
  assert.equal(row.statCoverage.rating, false);
  assert.equal(row.statCoverage.xG, false);
  assert.equal(row.statCoverage.shots, false);
  assert.equal(row.source, "verified-local-dataset");
  assert.equal(row.provider, null);
  assert.equal(row.verifiedAt, "2026-12-21");
  assert.equal(row.updatedAt, "2026-12-22T12:00:00.000Z");
  assert.equal(row.goals, 3);
});

test("seed mapper keeps a covered zero and a covered rating/xG", () => {
  const row = buildPlayerSeasonStatsRow(
    {
      ...basePlayer,
      stats: { ...basePlayer.stats, goals: 0, rating: 7.2, xG: 0 },
      statCoverage: {
        apps: true,
        goals: true,
        assists: true,
        minutes: true,
        rating: true,
        xG: true,
        yellowCards: true,
        redCards: true,
      },
    },
    "2026/27",
    "2026-12-22T12:00:00.000Z",
  );
  assert.equal(row.goals, 0);
  assert.equal(row.rating, 7.2);
  assert.equal(row.xg, 0);
  assert.equal(row.statCoverage.rating, true);
  assert.equal(row.statCoverage.xG, true);
});

test("seed mapper skips matches whose stats are null", () => {
  const rows = buildMatchStatsRows([
    { id: "m-null", stats: null },
    { id: "m-valid", stats: validStats },
    { id: "m-null-2", stats: null },
  ]);
  assert.deepEqual(rows.map((row) => row.matchId), ["m-valid"]);
  assert.equal(rows[0].shotsHome, 12);
  assert.equal(rows[0].xgAway, 0.8);
  assert.deepEqual(buildMatchStatsRows([{ id: "only-null", stats: null }]), []);
});

test("player row mapper returns identity, team and nullable profile fields", () => {
  const row: PlayerRowDb = {
    id: "test-player",
    name: "Test Player",
    short_name: "Test",
    team_id: "team-a",
    team_name: "Team A",
    team_short_name: "A",
    team_code: "TMA",
    team_league_id: "premier-league",
    team_logo_url: "/images/teams/team-a.webp",
    position: "FW",
    nationality: "England",
    country_code: "ENG",
    age: 24,
    height_cm: 180,
    foot: null,
    shirt_number: 9,
    photo_url: "/images/players/test.webp",
    provider: null,
    external_id: null,
  };
  const dto = mapPlayerRow(row);
  assert.equal(dto.id, "test-player");
  assert.equal(dto.team.name, "Team A");
  assert.equal(dto.team.leagueId, "premier-league");
  assert.equal(dto.age, 24);
  assert.equal(dto.foot, null);
  assert.equal(dto.photoUrl, "/images/players/test.webp");

  assert.throws(() => mapPlayerRow({ ...row, position: "ST" }), /Invalid player position/);
});

test("player stats mapper marks missing metrics UNAVAILABLE and keeps confirmed zero", () => {
  const dto = mapPlayerSeasonStatsRow(
    statsRow({
      stat_coverage: {
        apps: true,
        goals: true,
        assists: true,
        minutes: true,
        yellowCards: true,
        redCards: true,
        rating: false,
        xG: true,
        shots: true,
        xA: false,
      },
      xg: 0,
      shots: 0,
    }),
    "2026/27",
  );
  assert.equal(dto.hasStats, true);
  assert.equal(dto.status, "VERIFIED");
  assert.equal(dto.metrics.appearances.value, 10);
  assert.equal(dto.metrics.goals.value, 3);
  assert.equal(dto.metrics.rating.value, null);
  assert.equal(dto.metrics.rating.status, "UNAVAILABLE");
  assert.equal(dto.metrics.rating.unavailableReason, "not_covered");
  // Confirmed zero xG/shots with coverage=true are real values.
  assert.equal(dto.metrics.xG.value, 0);
  assert.equal(dto.metrics.xG.status, "VERIFIED");
  assert.equal(dto.metrics.shots.value, 0);
  assert.equal(dto.metrics.xA.value, null);
  assert.equal(dto.metrics.tackles.value, null);
  assert.equal(dto.metrics.tackles.status, "UNAVAILABLE");
});

test("player stats mapper rejects legacy zero rating/xG when coverage is unknown", () => {
  const dto = mapPlayerSeasonStatsRow(
    statsRow({
      stat_coverage: null,
      rating: 0,
      xg: 0,
    }),
    "2026/27",
  );
  assert.equal(dto.metrics.rating.value, null);
  assert.equal(dto.metrics.rating.status, "UNAVAILABLE");
  assert.equal(dto.metrics.xG.value, null);
  assert.equal(dto.metrics.xG.status, "UNAVAILABLE");
  assert.equal(dto.metrics.goals.value, 3);
});

test("player stats mapper recognises external provider data as REAL", () => {
  const dto = mapPlayerSeasonStatsRow(
    statsRow({
      source: "api-football",
      provider: "api-football",
      stat_coverage: { apps: true, goals: true, shots: true },
      shots: 12,
      goals: 4,
    }),
    "2026/27",
  );
  assert.equal(dto.status, "REAL");
  assert.equal(dto.metrics.shots.status, "REAL");
  assert.equal(dto.metrics.shots.value, 12);
  assert.equal(dto.metrics.shots.provider, "api-football");
});

test("empty player stats DTO returns null/UNAVAILABLE for every metric", () => {
  const dto = emptyPlayerSeasonStatsDto("test-player", "2025/26");
  assert.equal(dto.hasStats, false);
  assert.equal(dto.status, "UNAVAILABLE");
  for (const [key, metric] of Object.entries(dto.metrics)) {
    assert.equal(metric.value, null, `${key} should be null`);
    assert.equal(metric.status, "UNAVAILABLE", `${key} should be unavailable`);
    assert.equal(metric.unavailableReason, "no_season_stats");
  }
});

test("player id and season validation reject invalid input", () => {
  assert.equal(assertValidPlayerId("erling-haaland"), "erling-haaland");
  assert.throws(() => assertValidPlayerId("../admin"), (error: unknown) => (error as { statusCode?: number }).statusCode === 400);
  assert.throws(() => assertValidPlayerId("bad id"), (error: unknown) => (error as { statusCode?: number }).statusCode === 400);
  assert.equal(assertValidSeason("2026/27"), "2026/27");
  assert.throws(() => assertValidSeason("2026-27"), (error: unknown) => (error as { statusCode?: number }).statusCode === 400);
});

test("backend provenance helpers preserve null and origin semantics", () => {
  const missing = unavailableMetric("not_provided");
  assert.equal(missing.value, null);
  assert.equal(missing.status, "UNAVAILABLE");
  assert.equal(missing.coverage, false);

  const available = availableMetric(0, { status: "REAL", provider: "api-football" });
  assert.equal(available.value, 0);
  assert.equal(available.status, "REAL");
  assert.equal(available.origin, "REAL");
  assert.equal(available.coverage, true);
});
