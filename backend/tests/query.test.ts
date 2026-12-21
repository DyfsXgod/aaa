import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import type { PoolClient } from "pg";
import { pool } from "../src/config/db";
import {
  assertReadOnlyQuery,
  queryOne,
  queryOneReadOnly,
  queryRows,
  queryRowsReadOnly,
  ReadOnlyQueryError,
  type QueryExecutor,
} from "../src/db/query";
import {
  CommitOutcomeUnknownError,
  withTransaction,
  type TransactionPool,
} from "../src/db/transaction";
import { postgresSyncRunStore } from "../src/services/syncRunService";

function networkError(code: "ECONNRESET" | "ETIMEDOUT"): NodeJS.ErrnoException {
  const error = new Error(code === "ECONNRESET" ? "read ECONNRESET" : "connection ETIMEDOUT") as NodeJS.ErrnoException;
  error.code = code;
  return error;
}

function sqlError(code: string): NodeJS.ErrnoException {
  const error = new Error(`SQL error ${code}`) as NodeJS.ErrnoException;
  error.code = code;
  return error;
}

function fakeExecutor(
  run: (text: string, values: unknown[]) => Promise<unknown[]>,
): QueryExecutor & { calls: number } {
  const executor = {
    calls: 0,
    query: async (text: string, values: unknown[] = []) => {
      executor.calls += 1;
      return { rows: await run(text, values) };
    },
  };
  return executor;
}

test("SELECT retries after ECONNRESET and returns the successful result", async () => {
  const firstError = networkError("ECONNRESET");
  const executor = fakeExecutor(async () => {
    if (executor.calls === 1) throw firstError;
    return [{ id: "row-1" }];
  });

  const rows = await queryRowsReadOnly<{ id: string }>(
    "SELECT id FROM example_table WHERE id = $1",
    ["row-1"],
    executor,
  );

  assert.deepEqual(rows, [{ id: "row-1" }]);
  assert.equal(executor.calls, 2);
});

test("SELECT retries after ETIMEDOUT and returns the successful result", async () => {
  const firstError = networkError("ETIMEDOUT");
  const executor = fakeExecutor(async () => {
    if (executor.calls === 1) throw firstError;
    return [{ id: "row-2" }];
  });

  const rows = await queryOneReadOnly<{ id: string }>(
    "SELECT id FROM example_table WHERE id = $1",
    ["row-2"],
    executor,
  );

  assert.deepEqual(rows, { id: "row-2" });
  assert.equal(executor.calls, 2);
});

test("read-only query returns the result from a successful attempt", async () => {
  const executor = fakeExecutor(async () => [{ ok: true }]);

  const rows = await queryRowsReadOnly<{ ok: boolean }>("SELECT true AS ok", [], executor);

  assert.deepEqual(rows, [{ ok: true }]);
  assert.equal(executor.calls, 1);
});

test("read-only query throws the last error after exhausting retry attempts", async () => {
  const errors = [
    networkError("ECONNRESET"),
    networkError("ETIMEDOUT"),
    networkError("ECONNRESET"),
    networkError("ETIMEDOUT"),
  ];
  const executor = fakeExecutor(async () => {
    throw errors[executor.calls - 1];
  });

  await assert.rejects(
    queryRowsReadOnly("SELECT 1", [], executor),
    (error: unknown) => error === errors[3],
  );
  assert.equal(executor.calls, 4);
});

test("SQL errors 23505 and 42P01 are not retried", async () => {
  for (const code of ["23505", "42P01"]) {
    const error = sqlError(code);
    const executor = fakeExecutor(async () => {
      throw error;
    });

    await assert.rejects(
      queryRowsReadOnly("SELECT 1", [], executor),
      (caught: unknown) => caught === error,
    );
    assert.equal(executor.calls, 1, `code ${code} must be attempted once`);
  }
});

test("INSERT is executed exactly once and its network error is propagated", async () => {
  const error = networkError("ECONNRESET");
  const executor = fakeExecutor(async () => {
    throw error;
  });

  await assert.rejects(
    queryRows("INSERT INTO example_table (id) VALUES ($1)", ["row-1"], executor),
    (caught: unknown) => caught === error,
  );
  assert.equal(executor.calls, 1);
});

test("UPDATE is executed exactly once and its network error is propagated", async () => {
  const error = networkError("ECONNRESET");
  const executor = fakeExecutor(async () => {
    throw error;
  });

  await assert.rejects(
    queryOne("UPDATE example_table SET value = $1 WHERE id = $2 RETURNING id", [1, "row-1"], executor),
    (caught: unknown) => caught === error,
  );
  assert.equal(executor.calls, 1);
});

test("DELETE is executed exactly once and its network error is propagated", async () => {
  const error = networkError("ETIMEDOUT");
  const executor = fakeExecutor(async () => {
    throw error;
  });

  await assert.rejects(
    queryRows("DELETE FROM example_table WHERE id = $1 RETURNING id", ["row-1"], executor),
    (caught: unknown) => caught === error,
  );
  assert.equal(executor.calls, 1);
});

test("read-only retry rejects data-modifying CTEs and other unsafe statements", async () => {
  const unsafeStatements = [
    "WITH removed AS (DELETE FROM example_table RETURNING id) SELECT id FROM removed",
    "WITH changed AS (UPDATE example_table SET value = 1 RETURNING id) SELECT id FROM changed",
    "WITH added AS (INSERT INTO example_table (id) VALUES ('x') RETURNING id) SELECT id FROM added",
    "SELECT * FROM example_table; DELETE FROM example_table",
    "SELECT * FROM example_table FOR UPDATE",
    "SELECT * FROM example_table FOR SHARE",
    "SELECT * INTO TEMP example_new_table FROM example_table",
    "SELECT nextval('example_sequence') FROM example_table",
    "CREATE TABLE example_new_table (id integer)",
  ];

  for (const sql of unsafeStatements) {
    const executor = fakeExecutor(async () => []);
    await assert.rejects(
      queryRowsReadOnly(sql, [], executor),
      (error: unknown) => error instanceof ReadOnlyQueryError,
      sql,
    );
    assert.equal(executor.calls, 0, `unsafe SQL must not reach executor: ${sql}`);
  }
  assert.throws(
    () => assertReadOnlyQuery("SELECT 1; UPDATE example_table SET value = 1"),
    (error: unknown) => error instanceof ReadOnlyQueryError,
  );
});

test("read-only validation ignores keywords in strings/comments and allows a read-only CTE", async () => {
  const sql =
    "/* DELETE is only a comment */ WITH recent AS (SELECT 1 AS id) " +
    "SELECT id, 'UPDATE example_table' AS note FROM recent WHERE id = 1 -- DROP TABLE\n";
  const executor = fakeExecutor(async () => [{ id: 1, note: "UPDATE example_table" }]);

  const rows = await queryRowsReadOnly<{ id: number; note: string }>(sql, [], executor);

  assert.deepEqual(rows, [{ id: 1, note: "UPDATE example_table" }]);
  assert.equal(executor.calls, 1);
});

test("read-only guard rejects quoted, schema-qualified and unknown/side-effect functions", async () => {
  const unsafeStatements = [
    "SELECT \"nextval\"('seq')",
    "SELECT \"nextval\" ('seq')",
    "SELECT \"pg_catalog\".\"nextval\"('seq')",
    "SELECT \"pg_catalog\".\"nextval\" ('seq')",
    "SELECT pg_catalog.nextval('seq')",
    "SELECT pg_catalog.\"nextval\"('seq')",
    "SELECT \"pg_catalog\".nextval('seq')",
    "SELECT \"NEXTVAL\"('seq')",
    "SELECT U&\"nextval\"('seq')",
    "SELECT pg_advisory_unlock_all()",
    "SELECT pg_advisory_unlock(1, 2)",
    "SELECT lo_create(0)",
    "SELECT pg_logical_emit_message(true, 'x', 'y')",
    "SELECT my_mutating_function()",
    "SELECT lower(my_mutating_function())",
    "SELECT lower(unknown_inner(lower('x')))",
    "SELECT \"my_mutating_function\"()",
    "SELECT public.lower('X')",
    "SELECT \"public\".\"lower\"('X')",
  ];

  for (const sql of unsafeStatements) {
    const executor = fakeExecutor(async () => [{ ok: true }]);
    await assert.rejects(
      queryRowsReadOnly(sql, [], executor),
      (error: unknown) => error instanceof ReadOnlyQueryError,
      sql,
    );
    assert.equal(executor.calls, 0, `function guard must reject before DB call: ${sql}`);
  }
});

test("read-only guard accepts quoted safe built-in functions with identifier normalization", async () => {
  const safeStatements = [
    "SELECT \"lower\"('ABC')",
    "SELECT \"lower\" ('ABC')",
    "SELECT \"pg_catalog\".\"lower\"('ABC')",
    "SELECT pg_catalog.LOWER('ABC')",
    "SELECT pg_catalog.count(*) FROM profiles",
    "SELECT COUNT (*) FROM profiles",
  ];

  for (const sql of safeStatements) {
    const executor = fakeExecutor(async () => [{ ok: true }]);
    const rows = await queryRowsReadOnly<{ ok: boolean }>(sql, [], executor);
    assert.deepEqual(rows, [{ ok: true }], sql);
    assert.equal(executor.calls, 1, sql);
  }
});

test("read-only guard handles E-strings with escaped quotes and rejects DML after them", async () => {
  const safeSql = "SELECT E'it\\'s' AS label, 'DELETE FROM example_table' AS note";
  const safeExecutor = fakeExecutor(async () => [{ label: "it's", note: "DELETE FROM example_table" }]);
  const safeRows = await queryRowsReadOnly<{ label: string; note: string }>(safeSql, [], safeExecutor);
  assert.equal(safeRows[0]?.label, "it's");
  assert.equal(safeExecutor.calls, 1);

  const unsafeSql = "SELECT E'it\\'s' AS label; DELETE FROM example_table";
  const unsafeExecutor = fakeExecutor(async () => []);
  await assert.rejects(
    queryRowsReadOnly(unsafeSql, [], unsafeExecutor),
    (error: unknown) => error instanceof ReadOnlyQueryError,
  );
  assert.equal(unsafeExecutor.calls, 0, "DML after E-string must be rejected");
});

test("read-only guard handles U&-strings and rejects invalid Unicode escapes", async () => {
  const safeSql = "SELECT U&'d\\0061t\\+000061' AS label, $$DELETE FROM example_table$$ AS note";
  const executor = fakeExecutor(async () => [{ label: "data", note: "DELETE FROM example_table" }]);
  const rows = await queryRowsReadOnly<{ label: string; note: string }>(safeSql, [], executor);
  assert.equal(rows[0]?.label, "data");
  assert.equal(executor.calls, 1);

  const invalidExecutor = fakeExecutor(async () => []);
  await assert.rejects(
    queryRowsReadOnly("SELECT U&'bad\\12'", [], invalidExecutor),
    (error: unknown) => error instanceof ReadOnlyQueryError,
  );
  assert.equal(invalidExecutor.calls, 0);
});

test("read-only guard ignores DML inside dollar-quoted strings and comments", async () => {
  const sql =
    "SELECT $$DELETE FROM example_table$$ AS note, $tag$UPDATE example_table SET x = 1$tag$ AS note2 " +
    "/* INSERT INTO example_table VALUES (1) */ -- DROP TABLE example_table\n";
  const executor = fakeExecutor(async () => [{ note: "DELETE", note2: "UPDATE" }]);
  const rows = await queryRowsReadOnly<{ note: string; note2: string }>(sql, [], executor);
  assert.equal(rows.length, 1);
  assert.equal(executor.calls, 1);
});

test("a SQL error on write is not converted into a successful result", async () => {
  const error = sqlError("23505");
  const executor = fakeExecutor(async () => {
    throw error;
  });

  await assert.rejects(
    queryOne("INSERT INTO example_table (id) VALUES ($1) RETURNING id", ["duplicate"], executor),
    (caught: unknown) => caught === error,
  );
  assert.equal(executor.calls, 1);
});

const EXISTING_READ_ONLY_QUERIES = [
  // footballSyncService.ts
  `SELECT external_id, league_id, home_team_id, away_team_id, status, minute,
          date_label, time_label, kickoff_at, venue, home_score, away_score,
          halftime_home_score, halftime_away_score
   FROM matches
   WHERE provider = $1 AND external_id = ANY($2::text[])`,
  `SELECT table_name, column_name
   FROM information_schema.columns
   WHERE table_schema = 'public'
     AND (
       (table_name IN ('leagues', 'teams', 'players', 'matches') AND column_name IN ('provider', 'external_id'))
       OR (table_name = 'teams' AND column_name = 'logo_url')
     )`,
  `SELECT indexname FROM pg_indexes
   WHERE schemaname = 'public' AND indexname = ANY($1::text[])`,
  `SELECT id, name, short_name, code, country, country_code, season, color, secondary, accent, description,
          provider, external_id
   FROM leagues
   ORDER BY id`,
  `SELECT id, name, short_name, code, league_id, external_id, provider, logo_url
   FROM teams
   ORDER BY id`,
  `SELECT id, external_id, provider, league_id, home_team_id, away_team_id, kickoff_at, featured
   FROM matches
   WHERE kickoff_at >= $1::timestamptz - interval '2 days'
     AND kickoff_at <= $2::timestamptz + interval '2 days'`,
  `SELECT id, external_id, provider, league_id, home_team_id, away_team_id, kickoff_at, featured
   FROM matches
   WHERE provider = $1 AND external_id = ANY($2::text[])`,
  // syncRunService.ts
  `SELECT id, provider, sync_type, season, league_id, status,
          processed_count, succeeded_count, failed_count, error_message,
          started_at, finished_at, updated_at
   FROM sync_runs WHERE id = $1`,
  `SELECT id, provider, sync_type, season, league_id, status,
          processed_count, succeeded_count, failed_count, error_message,
          started_at, finished_at, updated_at
   FROM sync_runs
   WHERE provider = $1 AND sync_type = $2
     AND season IS NOT DISTINCT FROM $3 AND league_id IS NOT DISTINCT FROM $4
     AND status = ANY($5::text[])
   ORDER BY started_at DESC, id DESC
   LIMIT $6`,
  `SELECT id, provider, sync_type, season, league_id, status,
          processed_count, succeeded_count, failed_count, error_message,
          started_at, finished_at, updated_at
   FROM sync_runs
   WHERE provider = $1 AND sync_type = $2
     AND season IS NOT DISTINCT FROM $3 AND league_id IS NOT DISTINCT FROM $4
     AND status = ANY($5::text[])
   ORDER BY started_at DESC, id DESC
   LIMIT 1`,
  `SELECT id, run_id, sequence, item_key, entity_type, league_id,
          range_start, range_end, entity_ids, status,
          item_count, succeeded_count, failed_count, attempt_count,
          result, error_message, started_at, finished_at, updated_at
   FROM sync_run_items WHERE run_id = $1 ORDER BY sequence ASC, id ASC`,
  `SELECT id, run_id, sequence, item_key, entity_type, league_id,
          range_start, range_end, entity_ids, status,
          item_count, succeeded_count, failed_count, attempt_count,
          result, error_message, started_at, finished_at, updated_at
   FROM sync_run_items WHERE run_id = $1 AND item_key = $2`,
  `SELECT COUNT(*)::int AS total_batches,
          COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_batches,
          COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_batches,
          COUNT(*) FILTER (WHERE status = 'commit_unknown')::int AS unknown_batches,
          (SELECT sequence FROM sync_run_items WHERE run_id = $1 AND status = 'completed' ORDER BY sequence DESC LIMIT 1) AS last_completed_sequence,
          (SELECT item_key FROM sync_run_items WHERE run_id = $1 AND status = 'completed' ORDER BY sequence DESC LIMIT 1) AS last_completed_item_key
   FROM sync_run_items WHERE run_id = $1`,
  `SELECT table_name FROM information_schema.tables
   WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
  // leaguesService.ts
  `SELECT id, name, short_name, code, country, country_code, season, color, secondary, accent, description
   FROM leagues
   ORDER BY CASE id
     WHEN 'premier-league' THEN 1
     WHEN 'la-liga' THEN 2
     WHEN 'serie-a' THEN 3
     WHEN 'bundesliga' THEN 4
     WHEN 'ligue-1' THEN 5
     WHEN 'champions-league' THEN 6
     ELSE 99 END, name ASC`,
  `SELECT id, name, short_name, code, country, country_code, season, color, secondary, accent, description
   FROM leagues WHERE id = $1`,
  // matchesService.ts
  `SELECT id, league_id, home_team_id, away_team_id, status, minute, date_label, time_label, kickoff_at, venue,
          home_score, away_score, halftime_home_score, halftime_away_score, featured, provider
   FROM matches
   WHERE league_id = $1 AND status = $2
   ORDER BY kickoff_at ASC, id ASC`,
  `SELECT match_id, id, minute, type, team_id, player_name, detail, sort_order
   FROM match_events
   WHERE match_id = ANY($1::text[])
   ORDER BY match_id ASC, minute ASC, sort_order ASC, id ASC`,
  `SELECT match_id, possession_home, possession_away, shots_home, shots_away, shots_on_target_home, shots_on_target_away,
          corners_home, corners_away, fouls_home, fouls_away, offsides_home, offsides_away,
          yellow_cards_home, yellow_cards_away, red_cards_home, red_cards_away, xg_home, xg_away
   FROM match_stats
   WHERE match_id = ANY($1::text[])`,
  `SELECT id, league_id, home_team_id, away_team_id, status, minute, date_label, time_label, kickoff_at, venue,
          home_score, away_score, halftime_home_score, halftime_away_score, featured, provider
   FROM matches WHERE id = $1`,
  `SELECT id, minute, type, team_id, player_name, detail, sort_order
   FROM match_events
   WHERE match_id = $1
   ORDER BY minute ASC, sort_order ASC, id ASC`,
  `SELECT match_id, possession_home, possession_away, shots_home, shots_away, shots_on_target_home, shots_on_target_away,
          corners_home, corners_away, fouls_home, fouls_away, offsides_home, offsides_away,
          yellow_cards_home, yellow_cards_away, red_cards_home, red_cards_away, xg_home, xg_away
   FROM match_stats
   WHERE match_id = $1`,
  // playersService.ts
  `SELECT p.id, p.name, p.short_name, p.team_id, t.name AS team_name, t.short_name AS team_short_name,
          t.code AS team_code, t.league_id AS team_league_id, t.logo_url AS team_logo_url,
          p.position, p.nationality, p.country_code, p.age, p.height_cm, p.foot, p.shirt_number,
          p.photo_url, p.provider, p.external_id
   FROM players p
   INNER JOIN teams t ON t.id = p.team_id
   WHERE p.id = $1`,
  `SELECT id FROM players WHERE id = $1`,
  `SELECT player_id, season, apps, goals, assists, rating, minutes, yellow_cards, red_cards, xg,
          xa, shots, shots_on_target, key_passes, successful_dribbles, passes_total, passes_accurate,
          pass_accuracy, tackles, interceptions, blocks, duels_won, fouls_committed, fouls_drawn,
          offsides, penalties_won, penalties_scored, penalties_missed, stat_coverage, source,
          provider, verified_at, updated_at
   FROM player_season_stats
   WHERE player_id = $1 AND season = $2`,
  `SELECT (
     EXISTS (SELECT 1 FROM leagues WHERE season = $1)
     OR EXISTS (SELECT 1 FROM standings WHERE season = $1)
   ) AS supported`,
  // standingsService.ts
  `SELECT id FROM leagues WHERE id = $1`,
  `SELECT team_id, position, played, won, drawn, lost, goals_for, goals_against, points, form
   FROM standings
   WHERE league_id = $1 AND season = $2
   ORDER BY position ASC, team_id ASC`,
  // teamsService.ts
  `SELECT t.id, t.name, t.short_name, t.code, tl.league_id, t.city, t.stadium, t.founded, t.coach,
          t.logo_url, t.primary_color, t.secondary_color, t.accent_color, t.form
   FROM teams t
   INNER JOIN team_leagues tl ON tl.team_id = t.id
   WHERE tl.league_id = $1
   ORDER BY t.name ASC`,
  `SELECT id, name, short_name, code, league_id, city, stadium, founded, coach, logo_url,
          primary_color, secondary_color, accent_color, form
   FROM teams
   ORDER BY league_id ASC, name ASC`,
  `SELECT id, name, short_name, code, league_id, city, stadium, founded, coach, logo_url,
          primary_color, secondary_color, accent_color, form
   FROM teams
   WHERE id = $1`,
  // usersService.ts
  `SELECT user_id, username, avatar_url, language
   FROM profiles
   WHERE user_id = $1`,
  `SELECT user_id
   FROM profiles
   WHERE lower(username) = lower($1)
     AND ($2::uuid IS NULL OR user_id <> $2::uuid)
   LIMIT 1`,
  `SELECT entity_type, entity_id
   FROM user_favorites
   WHERE user_id = $1
   ORDER BY entity_type ASC, entity_id ASC`,
  // pitchApiSyncService.ts
  `SELECT external_id, provider, league_id, home_team_id, away_team_id,
          status, home_score, away_score, kickoff_at, date_label, time_label
   FROM matches
   WHERE provider = $1 AND external_id = ANY($2::text[])`,
];

test("all 35 existing read-only SELECT queries pass the hardened guard", async () => {
  assert.equal(EXISTING_READ_ONLY_QUERIES.length, 35);
  const executor = fakeExecutor(async () => []);
  for (const sql of EXISTING_READ_ONLY_QUERIES) {
    await queryRowsReadOnly(sql, [], executor);
    assertReadOnlyQuery(sql);
  }
  assert.equal(executor.calls, 35);
});

test("postgresSyncRunStore.markItemRunning does not retry UPDATE and cannot double-increment attempt_count", async () => {
  const target = pool as unknown as {
    query: (text: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;
  };
  const originalQuery = target.query;
  const error = networkError("ECONNRESET");
  let calls = 0;

  target.query = async () => {
    calls += 1;
    throw error;
  };

  try {
    await assert.rejects(
      postgresSyncRunStore.markItemRunning("run-1", "item-1"),
      (caught: unknown) => caught === error,
    );
    assert.equal(calls, 1, "markItemRunning UPDATE must be single-attempt");
  } finally {
    target.query = originalQuery;
  }
});

test("postgresSyncRunStore.getRun uses read-only retry for its SELECT", async () => {
  const target = pool as unknown as {
    query: (text: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;
  };
  const originalQuery = target.query;
  const firstError = networkError("ECONNRESET");
  const now = new Date().toISOString();
  let calls = 0;

  target.query = async (text: string) => {
    calls += 1;
    if (!text.trim().startsWith("SELECT")) {
      throw new Error(`unexpected SQL in getRun test: ${text}`);
    }
    if (calls === 1) throw firstError;
    return {
      rows: [
        {
          id: "run-1",
          provider: "api-football",
          sync_type: "fixtures",
          season: "2026/27",
          league_id: null,
          status: "running",
          processed_count: 0,
          succeeded_count: 0,
          failed_count: 0,
          error_message: null,
          started_at: now,
          finished_at: null,
          updated_at: now,
        },
      ],
    };
  };

  try {
    const run = await postgresSyncRunStore.getRun("run-1");
    assert.equal(run?.id, "run-1");
    assert.equal(calls, 2);
  } finally {
    target.query = originalQuery;
  }
});

test("postgresSyncRunStore.finalizeRun does not retry its data-modifying CTE", async () => {
  const target = pool as unknown as {
    query: (text: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;
  };
  const originalQuery = target.query;
  const error = networkError("ECONNRESET");
  let calls = 0;

  target.query = async () => {
    calls += 1;
    throw error;
  };

  try {
    await assert.rejects(
      postgresSyncRunStore.finalizeRun("run-1"),
      (caught: unknown) => caught === error,
    );
    assert.equal(calls, 1, "finalizeRun UPDATE CTE must be single-attempt");
  } finally {
    target.query = originalQuery;
  }
});

test("query helpers do not alter CommitOutcomeUnknownError handling in withTransaction", async () => {
  class CommitFailingClient extends EventEmitter {
    queries: string[] = [];
    releaseCalls: Array<Error | boolean | undefined> = [];

    async query(text: string): Promise<{ rows: unknown[]; rowCount: number }> {
      this.queries.push(text);
      if (text === "COMMIT") throw networkError("ECONNRESET");
      return { rows: [], rowCount: 0 };
    }

    release(error?: Error | boolean): void {
      this.releaseCalls.push(error);
    }
  }

  const client = new CommitFailingClient();
  const transactionPool: TransactionPool = {
    connect: async () => client as unknown as PoolClient,
  };
  let thrown: unknown;

  await assert.rejects(
    withTransaction(async (db) => {
      await db.query("INSERT INTO example_table (id) VALUES ('row-1')");
      return "unreachable";
    }, transactionPool),
    (error: unknown) => {
      thrown = error;
      return error instanceof CommitOutcomeUnknownError;
    },
  );

  assert.ok(thrown instanceof CommitOutcomeUnknownError);
  assert.equal((thrown as { code?: string }).code, "COMMIT_OUTCOME_UNKNOWN");
  assert.deepEqual(client.queries, ["BEGIN", "INSERT INTO example_table (id) VALUES ('row-1')", "COMMIT"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.ok(client.releaseCalls[0] instanceof Error);
});
