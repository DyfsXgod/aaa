-- FOOTLY Stage 3.0.6
-- Read-only preflight for:
--   backend/database/migrations/20261223_sync_runs_and_items.sql
--
-- Single read-only SELECT. Run BEFORE applying the migration in Supabase SQL
-- Editor. Success criterion: check rows 1..6 and row 99 OVERALL = PASS.
-- Any SQL error or any FAIL means: do not apply the migration until resolved.

WITH
expected_relations(object_name) AS (
  VALUES
    ('sync_runs'),
    ('sync_run_items'),
    ('sync_run_items_id_seq'),
    ('idx_sync_runs_lookup'),
    ('idx_sync_run_items_run_status'),
    ('sync_runs_pkey'),
    ('sync_run_items_pkey'),
    ('sync_run_items_run_sequence_unique'),
    ('sync_run_items_run_key_unique')
),
relation_conflicts AS (
  SELECT
    e.object_name,
    c.relkind::text AS relkind
  FROM expected_relations e
  JOIN pg_class c ON c.relname = e.object_name
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
),
expected_types(typname) AS (
  VALUES
    ('sync_runs'),
    ('sync_run_items'),
    ('_sync_runs'),
    ('_sync_run_items')
),
type_conflicts AS (
  SELECT t.typname
  FROM expected_types e
  JOIN pg_type t ON t.typname = e.typname
  JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public'
),
expected_constraints(conname) AS (
  VALUES
    ('sync_runs_provider_not_blank'),
    ('sync_runs_sync_type_not_blank'),
    ('sync_runs_status_check'),
    ('sync_runs_counts_check'),
    ('sync_run_items_run_sequence_unique'),
    ('sync_run_items_run_key_unique'),
    ('sync_run_items_sequence_check'),
    ('sync_run_items_status_check'),
    ('sync_run_items_counts_check'),
    ('sync_run_items_entity_ids_check'),
    ('sync_run_items_ranges_check'),
    ('sync_runs_pkey'),
    ('sync_run_items_pkey'),
    ('sync_run_items_run_id_fkey')
),
constraint_conflicts AS (
  SELECT c.conname
  FROM expected_constraints e
  JOIN pg_constraint c ON c.conname = e.conname
  WHERE c.connamespace = 'public'::regnamespace
),
role_state AS (
  SELECT
    current_user::text AS current_role,
    EXISTS (
      SELECT 1 FROM pg_namespace WHERE nspname = 'public'
    ) AS schema_exists,
    has_schema_privilege(current_user::text, 'public', 'CREATE') AS can_create
),
baseline AS (
  SELECT
    (
      SELECT count(*)::int
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'player_season_stats'
    ) AS stats_columns,
    (
      SELECT count(*)::int
      FROM public.player_season_stats
    ) AS stats_rows
),
backup_xml AS (
  SELECT
    CASE
      WHEN to_regclass('public.player_season_stats_backup_20261222_stats') IS NOT NULL
        THEN query_to_xml(
          'SELECT count(*)::int AS c FROM public.player_season_stats_backup_20261222_stats',
          false,
          true,
          ''
        )
    END AS doc
),
backup_metrics AS (
  SELECT
    (xpath('/row/c/text()', doc))[1]::text::int AS backup_rows
  FROM backup_xml
),
version_state AS (
  SELECT
    current_setting('server_version') AS server_version,
    current_setting('server_version_num')::int AS server_version_num
),
preflight_checks AS (
  SELECT
    1 AS check_no,
    'Migration role is postgres and can create in public schema'::text AS check_name,
    format(
      'current_role=%s, schema_exists=%s, create_privilege=%s',
      rs.current_role,
      rs.schema_exists,
      rs.can_create
    )::text AS details,
    CASE
      WHEN rs.current_role = 'postgres' AND rs.schema_exists AND rs.can_create
        THEN 'PASS'
      ELSE 'FAIL'
    END::text AS verification_status
  FROM role_state rs

  UNION ALL

  SELECT
    2,
    'Target tables/sequences/indexes do not already exist in public',
    format(
      'conflicts=%s%s',
      count(*),
      CASE
        WHEN count(*) = 0 THEN ''
        ELSE ', existing=' || string_agg(rc.object_name || '[' || rc.relkind || ']', ', ' ORDER BY rc.object_name)
      END
    ),
    CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END
  FROM relation_conflicts rc

  UNION ALL

  SELECT
    3,
    'Target composite/array type names are free in public',
    format(
      'conflicts=%s%s',
      count(*),
      CASE
        WHEN count(*) = 0 THEN ''
        ELSE ', existing=' || string_agg(tc.typname, ', ' ORDER BY tc.typname)
      END
    ),
    CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END
  FROM type_conflicts tc

  UNION ALL

  SELECT
    4,
    'Target constraint names are free in public',
    format(
      'conflicts=%s%s',
      count(*),
      CASE
        WHEN count(*) = 0 THEN ''
        ELSE ', existing=' || string_agg(cc.conname, ', ' ORDER BY cc.conname)
      END
    ),
    CASE WHEN count(*) = 0 THEN 'PASS' ELSE 'FAIL' END
  FROM constraint_conflicts cc

  UNION ALL

  SELECT
    5,
    'Applied migration 20261222 baseline is intact',
    format(
      'player_stats_columns=%s (expected 33), player_stats_rows=%s (expected 58), backup_20261222_rows=%s (expected 58)',
      b.stats_columns,
      b.stats_rows,
      COALESCE(bm.backup_rows::text, 'NULL')
    ),
    CASE
      WHEN b.stats_columns = 33
        AND b.stats_rows = 58
        AND bm.backup_rows = 58
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM baseline b
  CROSS JOIN backup_metrics bm

  UNION ALL

  SELECT
    6,
    'PostgreSQL server supports this migration (version >= 12)',
    format('server_version=%s (%s)', vs.server_version, vs.server_version_num),
    CASE WHEN vs.server_version_num >= 120000 THEN 'PASS' ELSE 'FAIL' END
  FROM version_state vs
),
final_result AS (
  SELECT
    check_no,
    check_name,
    details,
    verification_status
  FROM preflight_checks

  UNION ALL

  SELECT
    99,
    'OVERALL',
    format(
      '%s/6 preflight checks passed',
      count(*) FILTER (WHERE verification_status = 'PASS')
    ),
    CASE
      WHEN count(*) = 6
        AND count(*) FILTER (WHERE verification_status = 'FAIL') = 0
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM preflight_checks
)
SELECT
  check_no,
  check_name,
  details,
  verification_status
FROM final_result
ORDER BY check_no;
