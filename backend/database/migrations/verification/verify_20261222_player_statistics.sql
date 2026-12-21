-- FOOTLY Stage 3.0.5
-- Read-only verification for:
--   backend/database/migrations/20261222_extend_player_statistics.sql
--
-- This file contains a single read-only SELECT statement (with read-only
-- subqueries executed through query_to_xml for backup checks). It performs no
-- writes and can be executed after the migration in the Supabase SQL Editor.
--
-- Result: one row per check (1..11) plus check 99 = OVERALL.
-- Success criterion: every row must have verification_status = 'PASS'.
-- If the backup table is absent, the query still returns FAIL for backup checks.

WITH
expected_columns(column_name) AS (
  VALUES
    ('player_id'),
    ('season'),
    ('apps'),
    ('goals'),
    ('assists'),
    ('rating'),
    ('minutes'),
    ('yellow_cards'),
    ('red_cards'),
    ('xg'),
    ('xa'),
    ('shots'),
    ('shots_on_target'),
    ('key_passes'),
    ('successful_dribbles'),
    ('passes_total'),
    ('passes_accurate'),
    ('pass_accuracy'),
    ('tackles'),
    ('interceptions'),
    ('blocks'),
    ('duels_won'),
    ('fouls_committed'),
    ('fouls_drawn'),
    ('offsides'),
    ('penalties_won'),
    ('penalties_scored'),
    ('penalties_missed'),
    ('stat_coverage'),
    ('source'),
    ('provider'),
    ('verified_at'),
    ('updated_at')
),
actual_columns AS (
  SELECT
    column_name,
    ordinal_position,
    data_type,
    udt_name,
    numeric_precision,
    numeric_scale,
    is_nullable,
    column_default
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'player_season_stats'
),
column_set AS (
  SELECT
    (SELECT count(*)::int FROM actual_columns) AS actual_count,
    (
      SELECT count(*)::int
      FROM expected_columns e
      WHERE NOT EXISTS (
        SELECT 1 FROM actual_columns a WHERE a.column_name = e.column_name
      )
    ) AS missing_count,
    (
      SELECT count(*)::int
      FROM actual_columns a
      WHERE NOT EXISTS (
        SELECT 1 FROM expected_columns e WHERE e.column_name = a.column_name
      )
    ) AS extra_count,
    COALESCE((
      SELECT string_agg(e.column_name, ', ' ORDER BY e.column_name)
      FROM expected_columns e
      WHERE NOT EXISTS (
        SELECT 1 FROM actual_columns a WHERE a.column_name = e.column_name
      )
    ), '') AS missing_names,
    COALESCE((
      SELECT string_agg(a.column_name, ', ' ORDER BY a.column_name)
      FROM actual_columns a
      WHERE NOT EXISTS (
        SELECT 1 FROM expected_columns e WHERE e.column_name = a.column_name
      )
    ), '') AS extra_names
),
source_rows AS (
  SELECT count(*)::int AS current_rows
  FROM public.player_season_stats
),
backup_status AS (
  SELECT EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'player_season_stats_backup_20261222_stats'
      AND c.relkind IN ('r', 'p')
  ) AS exists_ok
),
backup_xml AS (
  SELECT
    CASE
      WHEN (SELECT exists_ok FROM backup_status) THEN query_to_xml(
        '
        SELECT
          (SELECT count(*)::int
           FROM public.player_season_stats_backup_20261222_stats) AS backup_rows,
          (SELECT count(*)::int
           FROM (
             SELECT player_id, season, apps, goals, assists, rating, minutes,
                    yellow_cards, red_cards, xg
             FROM public.player_season_stats
             EXCEPT
             SELECT player_id, season, apps, goals, assists, rating, minutes,
                    yellow_cards, red_cards, xg
             FROM public.player_season_stats_backup_20261222_stats
           ) d) AS current_only_rows,
          (SELECT count(*)::int
           FROM (
             SELECT player_id, season, apps, goals, assists, rating, minutes,
                    yellow_cards, red_cards, xg
             FROM public.player_season_stats_backup_20261222_stats
             EXCEPT
             SELECT player_id, season, apps, goals, assists, rating, minutes,
                    yellow_cards, red_cards, xg
             FROM public.player_season_stats
           ) d) AS backup_only_rows,
          (SELECT count(*)::int
           FROM (
             SELECT player_id, season
             FROM public.player_season_stats
             EXCEPT
             SELECT player_id, season
             FROM public.player_season_stats_backup_20261222_stats
           ) d) AS keys_only_in_current,
          (SELECT count(*)::int
           FROM (
             SELECT player_id, season
             FROM public.player_season_stats_backup_20261222_stats
             EXCEPT
             SELECT player_id, season
             FROM public.player_season_stats
           ) d) AS keys_only_in_backup,
          (SELECT count(*)::int
           FROM (
             SELECT player_id, season
             FROM public.player_season_stats_backup_20261222_stats
             GROUP BY player_id, season
             HAVING count(*) > 1
           ) d) AS backup_duplicate_keys,
          (SELECT count(*)::int
           FROM public.player_season_stats_backup_20261222_stats
           WHERE player_id IS NULL OR season IS NULL) AS backup_null_keys
        ',
        false,
        true,
        ''
      )
    END AS doc
),
backup_metrics AS (
  SELECT
    (xpath('/row/backup_rows/text()', doc))[1]::text::int AS backup_rows,
    (xpath('/row/current_only_rows/text()', doc))[1]::text::int AS current_only_rows,
    (xpath('/row/backup_only_rows/text()', doc))[1]::text::int AS backup_only_rows,
    (xpath('/row/keys_only_in_current/text()', doc))[1]::text::int AS keys_only_in_current,
    (xpath('/row/keys_only_in_backup/text()', doc))[1]::text::int AS keys_only_in_backup,
    (xpath('/row/backup_duplicate_keys/text()', doc))[1]::text::int AS backup_duplicate_keys,
    (xpath('/row/backup_null_keys/text()', doc))[1]::text::int AS backup_null_keys
  FROM backup_xml
),
expected_old_columns(
  column_name,
  ordinal_position,
  data_type,
  udt_name,
  numeric_precision,
  numeric_scale,
  is_nullable
) AS (
  VALUES
    ('player_id', 1, 'text', 'text', NULL::int, NULL::int, 'NO'),
    ('season', 2, 'text', 'text', NULL::int, NULL::int, 'NO'),
    ('apps', 3, 'integer', 'int4', 32, 0, 'NO'),
    ('goals', 4, 'integer', 'int4', 32, 0, 'NO'),
    ('assists', 5, 'integer', 'int4', 32, 0, 'NO'),
    ('rating', 6, 'numeric', 'numeric', 3, 1, 'YES'),
    ('minutes', 7, 'integer', 'int4', 32, 0, 'NO'),
    ('yellow_cards', 8, 'integer', 'int4', 32, 0, 'NO'),
    ('red_cards', 9, 'integer', 'int4', 32, 0, 'NO'),
    ('xg', 10, 'numeric', 'numeric', 4, 1, 'YES')
),
expected_new_columns(
  column_name,
  data_type,
  udt_name,
  numeric_precision,
  numeric_scale,
  is_nullable
) AS (
  VALUES
    ('xa', 'numeric', 'numeric', 6, 2, 'YES'),
    ('shots', 'integer', 'int4', 32, 0, 'YES'),
    ('shots_on_target', 'integer', 'int4', 32, 0, 'YES'),
    ('key_passes', 'integer', 'int4', 32, 0, 'YES'),
    ('successful_dribbles', 'integer', 'int4', 32, 0, 'YES'),
    ('passes_total', 'integer', 'int4', 32, 0, 'YES'),
    ('passes_accurate', 'integer', 'int4', 32, 0, 'YES'),
    ('pass_accuracy', 'numeric', 'numeric', 5, 2, 'YES'),
    ('tackles', 'integer', 'int4', 32, 0, 'YES'),
    ('interceptions', 'integer', 'int4', 32, 0, 'YES'),
    ('blocks', 'integer', 'int4', 32, 0, 'YES'),
    ('duels_won', 'integer', 'int4', 32, 0, 'YES'),
    ('fouls_committed', 'integer', 'int4', 32, 0, 'YES'),
    ('fouls_drawn', 'integer', 'int4', 32, 0, 'YES'),
    ('offsides', 'integer', 'int4', 32, 0, 'YES'),
    ('penalties_won', 'integer', 'int4', 32, 0, 'YES'),
    ('penalties_scored', 'integer', 'int4', 32, 0, 'YES'),
    ('penalties_missed', 'integer', 'int4', 32, 0, 'YES'),
    ('stat_coverage', 'jsonb', 'jsonb', NULL::int, NULL::int, 'YES'),
    ('source', 'text', 'text', NULL::int, NULL::int, 'YES'),
    ('provider', 'text', 'text', NULL::int, NULL::int, 'YES'),
    ('verified_at', 'timestamp with time zone', 'timestamptz', NULL::int, NULL::int, 'YES'),
    ('updated_at', 'timestamp with time zone', 'timestamptz', NULL::int, NULL::int, 'YES')
),
old_column_defs AS (
  SELECT
    count(*) FILTER (
      WHERE a.column_name IS NOT NULL
        AND a.ordinal_position = e.ordinal_position
        AND a.data_type = e.data_type
        AND a.udt_name = e.udt_name
        AND a.numeric_precision IS NOT DISTINCT FROM e.numeric_precision
        AND a.numeric_scale IS NOT DISTINCT FROM e.numeric_scale
        AND a.is_nullable = e.is_nullable
        AND a.column_default IS NULL
    )::int AS matched
  FROM expected_old_columns e
  LEFT JOIN actual_columns a ON a.column_name = e.column_name
),
new_column_defs AS (
  SELECT
    count(*) FILTER (
      WHERE a.column_name IS NOT NULL
        AND a.data_type = e.data_type
        AND a.udt_name = e.udt_name
        AND a.numeric_precision IS NOT DISTINCT FROM e.numeric_precision
        AND a.numeric_scale IS NOT DISTINCT FROM e.numeric_scale
        AND a.is_nullable = e.is_nullable
        AND a.column_default IS NULL
    )::int AS matched
  FROM expected_new_columns e
  LEFT JOIN actual_columns a ON a.column_name = e.column_name
),
actual_constraints AS (
  SELECT
    c.conname,
    c.contype,
    c.convalidated,
    btrim(regexp_replace(pg_get_constraintdef(c.oid), '[[:space:]]+', ' ', 'g')) AS definition
  FROM pg_constraint c
  WHERE c.conrelid = 'public.player_season_stats'::regclass
),
expected_old_check_constraints(conname, definition) AS (
  VALUES
    ('player_season_stats_apps_check', 'CHECK ((apps >= 0))'),
    ('player_season_stats_goals_check', 'CHECK ((goals >= 0))'),
    ('player_season_stats_assists_check', 'CHECK ((assists >= 0))'),
    ('player_season_stats_minutes_check', 'CHECK ((minutes >= 0))'),
    ('player_season_stats_yellow_cards_check', 'CHECK ((yellow_cards >= 0))'),
    ('player_season_stats_red_cards_check', 'CHECK ((red_cards >= 0))'),
    ('player_season_stats_rating_check', 'CHECK (((rating IS NULL) OR ((rating >= (0)::numeric) AND (rating <= (10)::numeric))))'),
    ('player_season_stats_xg_check', 'CHECK (((xg IS NULL) OR (xg >= (0)::numeric)))')
),
old_constraint_check AS (
  SELECT
    (
      SELECT count(*)::int
      FROM expected_old_check_constraints e
      JOIN actual_constraints c ON c.conname = e.conname
      WHERE c.contype = 'c'
        AND c.convalidated
        AND c.definition = e.definition
    ) AS old_checks_matched,
    EXISTS (
      SELECT 1
      FROM actual_constraints c
      WHERE c.conname = 'player_season_stats_pkey'
        AND c.contype = 'p'
        AND c.convalidated
        AND c.definition = 'PRIMARY KEY (player_id, season)'
    ) AS pk_ok,
    EXISTS (
      SELECT 1
      FROM actual_constraints c
      JOIN pg_constraint pc
        ON pc.conname = c.conname
       AND pc.conrelid = 'public.player_season_stats'::regclass
      WHERE c.conname = 'player_season_stats_player_id_fkey'
        AND c.contype = 'f'
        AND c.convalidated
        AND pc.contype = 'f'
        AND pc.convalidated
        AND pc.confrelid = 'public.players'::regclass
        AND pc.confdeltype = 'c'
        AND pc.confupdtype = 'c'
        AND position('FOREIGN KEY (player_id)' in c.definition) > 0
        AND position('REFERENCES' in c.definition) > 0
        AND position('players(id)' in c.definition) > 0
    ) AS fk_ok
),
expected_new_constraints(conname) AS (
  VALUES
    ('player_season_stats_stat_coverage_check'),
    ('player_season_stats_extended_non_negative_check'),
    ('player_season_stats_shots_on_target_check'),
    ('player_season_stats_passes_accurate_check')
),
new_constraint_check AS (
  SELECT
    (
      SELECT count(*)::int
      FROM expected_new_constraints e
      JOIN actual_constraints c ON c.conname = e.conname
      WHERE c.contype = 'c'
        AND c.convalidated
    ) AS present_count,
    COALESCE(bool_or(
      c.conname = 'player_season_stats_stat_coverage_check'
      AND c.contype = 'c'
      AND c.convalidated
      AND position('stat_coverage IS NULL' in c.definition) > 0
      AND position('jsonb_typeof(stat_coverage)' in c.definition) > 0
      AND position('''object''' in c.definition) > 0
    ), false) AS coverage_ok,
    COALESCE(bool_or(
      c.conname = 'player_season_stats_extended_non_negative_check'
      AND c.contype = 'c'
      AND c.convalidated
      AND position('xa IS NULL' in c.definition) > 0
      AND position('shots IS NULL' in c.definition) > 0
      AND position('shots_on_target IS NULL' in c.definition) > 0
      AND position('key_passes IS NULL' in c.definition) > 0
      AND position('successful_dribbles IS NULL' in c.definition) > 0
      AND position('passes_total IS NULL' in c.definition) > 0
      AND position('passes_accurate IS NULL' in c.definition) > 0
      AND position('pass_accuracy IS NULL' in c.definition) > 0
      AND position('tackles IS NULL' in c.definition) > 0
      AND position('interceptions IS NULL' in c.definition) > 0
      AND position('blocks IS NULL' in c.definition) > 0
      AND position('duels_won IS NULL' in c.definition) > 0
      AND position('fouls_committed IS NULL' in c.definition) > 0
      AND position('fouls_drawn IS NULL' in c.definition) > 0
      AND position('offsides IS NULL' in c.definition) > 0
      AND position('penalties_won IS NULL' in c.definition) > 0
      AND position('penalties_scored IS NULL' in c.definition) > 0
      AND position('penalties_missed IS NULL' in c.definition) > 0
      AND position('pass_accuracy <=' in c.definition) > 0
      AND position('100' in c.definition) > 0
    ), false) AS extended_ok,
    COALESCE(bool_or(
      c.conname = 'player_season_stats_shots_on_target_check'
      AND c.contype = 'c'
      AND c.convalidated
      AND position('shots_on_target IS NULL' in c.definition) > 0
      AND position('shots IS NULL' in c.definition) > 0
      AND position('shots_on_target <= shots' in c.definition) > 0
    ), false) AS shots_on_target_ok,
    COALESCE(bool_or(
      c.conname = 'player_season_stats_passes_accurate_check'
      AND c.contype = 'c'
      AND c.convalidated
      AND position('passes_accurate IS NULL' in c.definition) > 0
      AND position('passes_total IS NULL' in c.definition) > 0
      AND position('passes_accurate <= passes_total' in c.definition) > 0
    ), false) AS passes_accurate_ok
  FROM expected_new_constraints e
  LEFT JOIN actual_constraints c ON c.conname = e.conname
),
partial_index_check AS (
  SELECT EXISTS (
    SELECT 1
    FROM pg_class i
    JOIN pg_namespace ni ON ni.oid = i.relnamespace
    JOIN pg_index ix ON ix.indexrelid = i.oid
    JOIN pg_class t ON t.oid = ix.indrelid
    JOIN pg_namespace nt ON nt.oid = t.relnamespace
    WHERE ni.nspname = 'public'
      AND nt.nspname = 'public'
      AND t.relname = 'player_season_stats'
      AND i.relname = 'idx_player_season_stats_source'
      AND ix.indisvalid
      AND ix.indisready
      AND ix.indpred IS NOT NULL
      AND ix.indnkeyatts = 1
      AND position('USING btree (source)' in pg_get_indexdef(i.oid)) > 0
      AND position('source IS NOT NULL' in pg_get_expr(ix.indpred, ix.indrelid)) > 0
  ) AS ok
),
individual_checks AS (
  SELECT
    1 AS check_no,
    'All 33 columns present (exact set)'::text AS check_name,
    format(
      'actual=%s, missing=%s, extra=%s%s%s',
      cs.actual_count,
      cs.missing_count,
      cs.extra_count,
      CASE WHEN cs.missing_names <> '' THEN ', missing_names=[' || cs.missing_names || ']' ELSE '' END,
      CASE WHEN cs.extra_names <> '' THEN ', extra_names=[' || cs.extra_names || ']' ELSE '' END
    )::text AS details,
    CASE
      WHEN cs.actual_count = 33 AND cs.missing_count = 0 AND cs.extra_count = 0
        THEN 'PASS'
      ELSE 'FAIL'
    END::text AS verification_status
  FROM column_set cs

  UNION ALL

  SELECT
    2,
    'Source player_season_stats has 58 rows',
    format('current_rows=%s, expected=58', sr.current_rows),
    CASE WHEN sr.current_rows = 58 THEN 'PASS' ELSE 'FAIL' END
  FROM source_rows sr

  UNION ALL

  SELECT
    3,
    'Backup table player_season_stats_backup_20261222_stats exists',
    format('backup_table_exists=%s', bs.exists_ok),
    CASE WHEN bs.exists_ok THEN 'PASS' ELSE 'FAIL' END
  FROM backup_status bs

  UNION ALL

  SELECT
    4,
    'Backup table has 58 rows',
    format('backup_rows=%s, expected=58', COALESCE(bm.backup_rows::text, 'NULL')),
    CASE WHEN bm.backup_rows = 58 THEN 'PASS' ELSE 'FAIL' END
  FROM backup_metrics bm

  UNION ALL

  SELECT
    5,
    'Two-way EXCEPT between source and backup on all 10 old columns',
    format(
      'current_only_rows=%s, backup_only_rows=%s',
      COALESCE(bm.current_only_rows::text, 'NULL'),
      COALESCE(bm.backup_only_rows::text, 'NULL')
    ),
    CASE
      WHEN bm.current_only_rows = 0 AND bm.backup_only_rows = 0
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM backup_metrics bm

  UNION ALL

  SELECT
    6,
    'No missing/extra rows or duplicate/null keys in backup',
    format(
      'keys_only_in_current=%s, keys_only_in_backup=%s, backup_duplicate_keys=%s, backup_null_keys=%s, current_rows=%s, backup_rows=%s',
      COALESCE(bm.keys_only_in_current::text, 'NULL'),
      COALESCE(bm.keys_only_in_backup::text, 'NULL'),
      COALESCE(bm.backup_duplicate_keys::text, 'NULL'),
      COALESCE(bm.backup_null_keys::text, 'NULL'),
      sr.current_rows,
      COALESCE(bm.backup_rows::text, 'NULL')
    ),
    CASE
      WHEN COALESCE(bm.keys_only_in_current, -1) = 0
        AND COALESCE(bm.keys_only_in_backup, -1) = 0
        AND COALESCE(bm.backup_duplicate_keys, -1) = 0
        AND COALESCE(bm.backup_null_keys, -1) = 0
        AND sr.current_rows = bm.backup_rows
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM backup_metrics bm
  CROSS JOIN source_rows sr

  UNION ALL

  SELECT
    7,
    'PRIMARY KEY, FOREIGN KEY and 8 old CHECK constraints intact',
    format(
      'old_checks_matched=%s/8, pk=%s, fk=%s',
      oc.old_checks_matched,
      oc.pk_ok,
      oc.fk_ok
    ),
    CASE
      WHEN oc.old_checks_matched = 8 AND oc.pk_ok AND oc.fk_ok
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM old_constraint_check oc

  UNION ALL

  SELECT
    8,
    '4 new CHECK constraints exist, are validated and match expected clauses',
    format(
      'present_and_validated=%s/4, coverage=%s, extended_non_negative=%s, shots_on_target=%s, passes_accurate=%s',
      nc.present_count,
      nc.coverage_ok,
      nc.extended_ok,
      nc.shots_on_target_ok,
      nc.passes_accurate_ok
    ),
    CASE
      WHEN nc.present_count = 4
        AND nc.coverage_ok
        AND nc.extended_ok
        AND nc.shots_on_target_ok
        AND nc.passes_accurate_ok
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM new_constraint_check nc

  UNION ALL

  SELECT
    9,
    'Partial index idx_player_season_stats_source is valid on (source) WHERE source IS NOT NULL',
    format('partial_index_valid=%s', pic.ok),
    CASE WHEN pic.ok THEN 'PASS' ELSE 'FAIL' END
  FROM partial_index_check pic

  UNION ALL

  SELECT
    10,
    'All 23 new columns have expected types, NULL-ability and default NULL',
    format('matched=%s/23', nd.matched),
    CASE WHEN nd.matched = 23 THEN 'PASS' ELSE 'FAIL' END
  FROM new_column_defs nd

  UNION ALL

  SELECT
    11,
    'All 10 old columns keep expected order, types, NULL-ability and default NULL',
    format('matched=%s/10', od.matched),
    CASE WHEN od.matched = 10 THEN 'PASS' ELSE 'FAIL' END
  FROM old_column_defs od
),
final_result AS (
  SELECT
    check_no,
    check_name,
    details,
    verification_status
  FROM individual_checks

  UNION ALL

  SELECT
    99,
    'OVERALL',
    format(
      '%s/11 individual checks passed',
      count(*) FILTER (WHERE verification_status = 'PASS')
    ),
    CASE
      WHEN count(*) = 11
        AND count(*) FILTER (WHERE verification_status = 'FAIL') = 0
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM individual_checks
)
SELECT
  check_no,
  check_name,
  details,
  verification_status
FROM final_result
ORDER BY check_no;
