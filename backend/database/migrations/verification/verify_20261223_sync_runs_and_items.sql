-- FOOTLY Stage 3.0.6
-- Read-only verification for:
--   backend/database/migrations/20261223_sync_runs_and_items.sql
--
-- Single read-only SELECT. Run AFTER applying the migration in Supabase SQL
-- Editor. Returns checks 1..12 plus 99 OVERALL.
-- Success criterion: every row has verification_status = 'PASS'.

WITH
expected_tables(table_name) AS (
  VALUES
    ('sync_runs'),
    ('sync_run_items')
),
actual_tables AS (
  SELECT
    c.oid,
    c.relname AS table_name,
    pg_get_userbyid(c.relowner) AS owner_name,
    c.relrowsecurity
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND c.relname IN ('sync_runs', 'sync_run_items')
),
expected_columns(
  table_name,
  ordinal_position,
  column_name,
  data_type,
  udt_name,
  numeric_precision,
  numeric_scale,
  is_nullable,
  expected_default
) AS (
  VALUES
    -- sync_runs
    ('sync_runs', 1, 'id', 'text', 'text', NULL::int, NULL::int, 'NO', ''),
    ('sync_runs', 2, 'provider', 'text', 'text', NULL::int, NULL::int, 'NO', ''),
    ('sync_runs', 3, 'sync_type', 'text', 'text', NULL::int, NULL::int, 'NO', ''),
    ('sync_runs', 4, 'season', 'text', 'text', NULL::int, NULL::int, 'YES', ''),
    ('sync_runs', 5, 'league_id', 'text', 'text', NULL::int, NULL::int, 'YES', ''),
    ('sync_runs', 6, 'status', 'text', 'text', NULL::int, NULL::int, 'NO', '''pending''::text'),
    ('sync_runs', 7, 'processed_count', 'integer', 'int4', 32, 0, 'NO', '0'),
    ('sync_runs', 8, 'succeeded_count', 'integer', 'int4', 32, 0, 'NO', '0'),
    ('sync_runs', 9, 'failed_count', 'integer', 'int4', 32, 0, 'NO', '0'),
    ('sync_runs', 10, 'error_message', 'text', 'text', NULL::int, NULL::int, 'YES', ''),
    ('sync_runs', 11, 'started_at', 'timestamp with time zone', 'timestamptz', NULL::int, NULL::int, 'NO', 'now()'),
    ('sync_runs', 12, 'finished_at', 'timestamp with time zone', 'timestamptz', NULL::int, NULL::int, 'YES', ''),
    ('sync_runs', 13, 'updated_at', 'timestamp with time zone', 'timestamptz', NULL::int, NULL::int, 'NO', 'now()'),
    -- sync_run_items
    ('sync_run_items', 1, 'id', 'bigint', 'int8', 64, 0, 'NO', '__SERIAL__'),
    ('sync_run_items', 2, 'run_id', 'text', 'text', NULL::int, NULL::int, 'NO', ''),
    ('sync_run_items', 3, 'sequence', 'integer', 'int4', 32, 0, 'NO', ''),
    ('sync_run_items', 4, 'item_key', 'text', 'text', NULL::int, NULL::int, 'NO', ''),
    ('sync_run_items', 5, 'entity_type', 'text', 'text', NULL::int, NULL::int, 'NO', ''),
    ('sync_run_items', 6, 'league_id', 'text', 'text', NULL::int, NULL::int, 'YES', ''),
    ('sync_run_items', 7, 'range_start', 'integer', 'int4', 32, 0, 'YES', ''),
    ('sync_run_items', 8, 'range_end', 'integer', 'int4', 32, 0, 'YES', ''),
    ('sync_run_items', 9, 'entity_ids', 'jsonb', 'jsonb', NULL::int, NULL::int, 'NO', '''[]''::jsonb'),
    ('sync_run_items', 10, 'status', 'text', 'text', NULL::int, NULL::int, 'NO', '''pending''::text'),
    ('sync_run_items', 11, 'item_count', 'integer', 'int4', 32, 0, 'NO', '0'),
    ('sync_run_items', 12, 'succeeded_count', 'integer', 'int4', 32, 0, 'NO', '0'),
    ('sync_run_items', 13, 'failed_count', 'integer', 'int4', 32, 0, 'NO', '0'),
    ('sync_run_items', 14, 'attempt_count', 'integer', 'int4', 32, 0, 'NO', '0'),
    ('sync_run_items', 15, 'result', 'jsonb', 'jsonb', NULL::int, NULL::int, 'YES', ''),
    ('sync_run_items', 16, 'error_message', 'text', 'text', NULL::int, NULL::int, 'YES', ''),
    ('sync_run_items', 17, 'started_at', 'timestamp with time zone', 'timestamptz', NULL::int, NULL::int, 'YES', ''),
    ('sync_run_items', 18, 'finished_at', 'timestamp with time zone', 'timestamptz', NULL::int, NULL::int, 'YES', ''),
    ('sync_run_items', 19, 'updated_at', 'timestamp with time zone', 'timestamptz', NULL::int, NULL::int, 'NO', 'now()')
),
actual_columns AS (
  SELECT
    table_name,
    ordinal_position,
    column_name,
    data_type,
    udt_name,
    numeric_precision,
    numeric_scale,
    is_nullable,
    column_default
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name IN ('sync_runs', 'sync_run_items')
),
column_sets AS (
  SELECT
    t.table_name,
    (
      SELECT count(*)::int
      FROM actual_columns a
      WHERE a.table_name = t.table_name
    ) AS actual_count,
    (
      SELECT count(*)::int
      FROM expected_columns e
      WHERE e.table_name = t.table_name
    ) AS expected_count,
    (
      SELECT count(*)::int
      FROM expected_columns e
      WHERE e.table_name = t.table_name
        AND NOT EXISTS (
          SELECT 1
          FROM actual_columns a
          WHERE a.table_name = e.table_name
            AND a.column_name = e.column_name
        )
    ) AS missing_count,
    (
      SELECT count(*)::int
      FROM actual_columns a
      WHERE a.table_name = t.table_name
        AND NOT EXISTS (
          SELECT 1
          FROM expected_columns e
          WHERE e.table_name = a.table_name
            AND e.column_name = a.column_name
        )
    ) AS extra_count,
    COALESCE((
      SELECT string_agg(e.column_name, ', ' ORDER BY e.ordinal_position)
      FROM expected_columns e
      WHERE e.table_name = t.table_name
        AND NOT EXISTS (
          SELECT 1
          FROM actual_columns a
          WHERE a.table_name = e.table_name
            AND a.column_name = e.column_name
        )
    ), '') AS missing_names,
    COALESCE((
      SELECT string_agg(a.column_name, ', ' ORDER BY a.ordinal_position)
      FROM actual_columns a
      WHERE a.table_name = t.table_name
        AND NOT EXISTS (
          SELECT 1
          FROM expected_columns e
          WHERE e.table_name = a.table_name
            AND e.column_name = a.column_name
        )
    ), '') AS extra_names
  FROM expected_tables t
),
column_defs AS (
  SELECT
    e.table_name,
    count(*) FILTER (
      WHERE a.column_name IS NOT NULL
        AND a.ordinal_position = e.ordinal_position
        AND a.data_type = e.data_type
        AND a.udt_name = e.udt_name
        AND a.numeric_precision IS NOT DISTINCT FROM e.numeric_precision
        AND a.numeric_scale IS NOT DISTINCT FROM e.numeric_scale
        AND a.is_nullable = e.is_nullable
        AND (
          CASE
            WHEN e.expected_default = '__SERIAL__' THEN
              a.column_default IS NOT NULL
              AND position('nextval(' in lower(a.column_default)) > 0
            ELSE
              COALESCE(lower(btrim(a.column_default)), '') = e.expected_default
          END
        )
    )::int AS matched,
    count(*)::int AS expected_count
  FROM expected_columns e
  LEFT JOIN actual_columns a
    ON a.table_name = e.table_name
   AND a.column_name = e.column_name
  GROUP BY e.table_name
),
sequence_check AS (
  SELECT
    EXISTS (
      SELECT 1
      FROM pg_class s
      JOIN pg_namespace ns ON ns.oid = s.relnamespace
      WHERE ns.nspname = 'public'
        AND s.relname = 'sync_run_items_id_seq'
        AND s.relkind = 'S'
    ) AS sequence_exists,
    CASE
      WHEN to_regclass('public.sync_run_items') IS NOT NULL
        AND to_regclass('public.sync_run_items_id_seq') IS NOT NULL
        THEN COALESCE(
          to_regclass(pg_get_serial_sequence('public.sync_run_items', 'id')) =
            to_regclass('public.sync_run_items_id_seq'),
          false
        )
      ELSE false
    END AS owned_by_id,
    EXISTS (
      SELECT 1
      FROM pg_sequence ps
      JOIN pg_class s ON s.oid = ps.seqrelid
      JOIN pg_namespace ns ON ns.oid = s.relnamespace
      WHERE ns.nspname = 'public'
        AND s.relname = 'sync_run_items_id_seq'
        AND ps.seqtypid = 'int8'::regtype
        AND ps.seqincrement = 1
        AND ps.seqstart = 1
    ) AS sequence_attrs_ok
),
actual_constraints AS (
  SELECT
    c.conname,
    t.relname AS table_name,
    c.contype,
    c.convalidated,
    btrim(regexp_replace(pg_get_constraintdef(c.oid), '[[:space:]]+', ' ', 'g')) AS definition,
    tgt.relname AS referenced_table,
    c.confdeltype,
    c.confupdtype
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  LEFT JOIN pg_class tgt
    ON tgt.oid = c.confrelid
   AND tgt.relnamespace = n.oid
  WHERE n.nspname = 'public'
    AND t.relname IN ('sync_runs', 'sync_run_items')
),
pk_check AS (
  SELECT
    count(*) FILTER (
      WHERE c.conname = e.conname
        AND c.table_name = e.table_name
        AND c.contype = 'p'
        AND c.convalidated
        AND c.definition = e.definition
    )::int AS matched
  FROM (
    VALUES
      ('sync_runs', 'sync_runs_pkey', 'PRIMARY KEY (id)'),
      ('sync_run_items', 'sync_run_items_pkey', 'PRIMARY KEY (id)')
  ) AS e(table_name, conname, definition)
  LEFT JOIN actual_constraints c
    ON c.table_name = e.table_name
   AND c.conname = e.conname
),
fk_check AS (
  SELECT
    count(*) FILTER (
      WHERE c.table_name = 'sync_run_items'
        AND c.conname = 'sync_run_items_run_id_fkey'
        AND c.contype = 'f'
        AND c.convalidated
        AND c.referenced_table = 'sync_runs'
        AND c.confdeltype = 'c'
        AND c.confupdtype = 'c'
        AND position('FOREIGN KEY (run_id)' in c.definition) > 0
        AND position('REFERENCES' in c.definition) > 0
        AND position('sync_runs(id)' in c.definition) > 0
    )::int AS matched
  FROM actual_constraints c
),
unique_check AS (
  SELECT
    count(*) FILTER (
      WHERE c.conname = e.conname
        AND c.table_name = e.table_name
        AND c.contype = 'u'
        AND c.convalidated
        AND c.definition = e.definition
    )::int AS matched
  FROM (
    VALUES
      ('sync_run_items', 'sync_run_items_run_sequence_unique', 'UNIQUE (run_id, sequence)'),
      ('sync_run_items', 'sync_run_items_run_key_unique', 'UNIQUE (run_id, item_key)')
  ) AS e(table_name, conname, definition)
  LEFT JOIN actual_constraints c
    ON c.table_name = e.table_name
   AND c.conname = e.conname
),
expected_check_constraints(table_name, conname) AS (
  VALUES
    ('sync_runs', 'sync_runs_provider_not_blank'),
    ('sync_runs', 'sync_runs_sync_type_not_blank'),
    ('sync_runs', 'sync_runs_status_check'),
    ('sync_runs', 'sync_runs_counts_check'),
    ('sync_run_items', 'sync_run_items_sequence_check'),
    ('sync_run_items', 'sync_run_items_status_check'),
    ('sync_run_items', 'sync_run_items_counts_check'),
    ('sync_run_items', 'sync_run_items_entity_ids_check'),
    ('sync_run_items', 'sync_run_items_ranges_check')
),
expected_check_tokens(conname, token) AS (
  VALUES
    ('sync_runs_provider_not_blank', 'btrim(provider) <>'),
    ('sync_runs_sync_type_not_blank', 'btrim(sync_type) <>'),
    ('sync_runs_status_check', '''pending'''),
    ('sync_runs_status_check', '''running'''),
    ('sync_runs_status_check', '''completed'''),
    ('sync_runs_status_check', '''completed_with_errors'''),
    ('sync_runs_status_check', '''failed'''),
    ('sync_runs_status_check', '''commit_unknown'''),
    ('sync_runs_counts_check', 'processed_count >= 0'),
    ('sync_runs_counts_check', 'succeeded_count >= 0'),
    ('sync_runs_counts_check', 'failed_count >= 0'),
    ('sync_run_items_sequence_check', 'sequence > 0'),
    ('sync_run_items_status_check', '''pending'''),
    ('sync_run_items_status_check', '''running'''),
    ('sync_run_items_status_check', '''completed'''),
    ('sync_run_items_status_check', '''failed'''),
    ('sync_run_items_status_check', '''commit_unknown'''),
    ('sync_run_items_counts_check', 'item_count >= 0'),
    ('sync_run_items_counts_check', 'succeeded_count >= 0'),
    ('sync_run_items_counts_check', 'failed_count >= 0'),
    ('sync_run_items_counts_check', 'attempt_count >= 0'),
    ('sync_run_items_entity_ids_check', 'jsonb_typeof(entity_ids)'),
    ('sync_run_items_entity_ids_check', '''array'''),
    ('sync_run_items_ranges_check', 'range_start IS NULL'),
    ('sync_run_items_ranges_check', 'range_end IS NULL'),
    ('sync_run_items_ranges_check', 'range_start >= 0'),
    ('sync_run_items_ranges_check', 'range_end >= 0'),
    ('sync_run_items_ranges_check', 'range_end >= range_start')
),
check_constraint_check AS (
  SELECT
    (
      SELECT count(*)::int
      FROM expected_check_constraints e
      JOIN actual_constraints c
        ON c.table_name = e.table_name
       AND c.conname = e.conname
      WHERE c.contype = 'c'
        AND c.convalidated
    ) AS matched_constraints,
    (
      SELECT count(*)::int
      FROM expected_check_tokens t
      JOIN actual_constraints c ON c.conname = t.conname
      WHERE c.contype = 'c'
        AND c.convalidated
        AND position(t.token in c.definition) > 0
    ) AS matched_tokens,
    (
      SELECT count(*)::int FROM expected_check_tokens
    ) AS total_tokens
),
actual_indexes AS (
  SELECT
    i.relname AS index_name,
    t.relname AS table_name,
    ix.indisvalid,
    ix.indisready,
    ix.indisunique,
    pg_get_indexdef(i.oid) AS indexdef
  FROM pg_class i
  JOIN pg_namespace ni ON ni.oid = i.relnamespace
  JOIN pg_index ix ON ix.indexrelid = i.oid
  JOIN pg_class t ON t.oid = ix.indrelid
  JOIN pg_namespace nt ON nt.oid = t.relnamespace
  WHERE ni.nspname = 'public'
    AND nt.nspname = 'public'
    AND t.relname IN ('sync_runs', 'sync_run_items')
),
expected_indexes(index_name, table_name) AS (
  VALUES
    ('sync_runs_pkey', 'sync_runs'),
    ('sync_run_items_pkey', 'sync_run_items'),
    ('sync_run_items_run_sequence_unique', 'sync_run_items'),
    ('sync_run_items_run_key_unique', 'sync_run_items'),
    ('idx_sync_runs_lookup', 'sync_runs'),
    ('idx_sync_run_items_run_status', 'sync_run_items')
),
index_presence AS (
  SELECT
    count(*) FILTER (
      WHERE i.index_name IS NOT NULL
        AND i.table_name = e.table_name
        AND i.indisvalid
        AND i.indisready
    )::int AS matched
  FROM expected_indexes e
  LEFT JOIN actual_indexes i ON i.index_name = e.index_name
),
explicit_index_check AS (
  SELECT
    COALESCE(bool_or(
      i.index_name = 'idx_sync_runs_lookup'
      AND i.table_name = 'sync_runs'
      AND i.indisvalid
      AND i.indisready
      AND NOT i.indisunique
      AND position(
        'USING btree (provider, sync_type, season, league_id, started_at DESC)'
        in i.indexdef
      ) > 0
    ), false) AS lookup_ok,
    COALESCE(bool_or(
      i.index_name = 'idx_sync_run_items_run_status'
      AND i.table_name = 'sync_run_items'
      AND i.indisvalid
      AND i.indisready
      AND NOT i.indisunique
      AND position(
        'USING btree (run_id, status, sequence)'
        in i.indexdef
      ) > 0
    ), false) AS run_status_ok
  FROM actual_indexes i
),
security_check AS (
  SELECT
    COALESCE(bool_and(NOT (
      (
        CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
          has_table_privilege('anon'::text, ('public.' || t.table_name)::text, 'SELECT'::text)
          OR has_table_privilege('anon'::text, ('public.' || t.table_name)::text, 'INSERT'::text)
          OR has_table_privilege('anon'::text, ('public.' || t.table_name)::text, 'UPDATE'::text)
          OR has_table_privilege('anon'::text, ('public.' || t.table_name)::text, 'DELETE'::text)
        ELSE false END
      )
      OR
      (
        CASE WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          has_table_privilege('authenticated'::text, ('public.' || t.table_name)::text, 'SELECT'::text)
          OR has_table_privilege('authenticated'::text, ('public.' || t.table_name)::text, 'INSERT'::text)
          OR has_table_privilege('authenticated'::text, ('public.' || t.table_name)::text, 'UPDATE'::text)
          OR has_table_privilege('authenticated'::text, ('public.' || t.table_name)::text, 'DELETE'::text)
        ELSE false END
      )
    )), false) AS no_public_role_dml,
    count(*)::int AS tables_checked,
    COALESCE(
      string_agg(
        t.table_name || ':' || t.owner_name || ':rls=' || t.relrowsecurity,
        ', '
        ORDER BY t.table_name
      ),
      ''
    ) AS table_details
  FROM actual_tables t
),
individual_checks AS (
  SELECT
    1 AS check_no,
    'Both sync tables exist as ordinary tables in public'::text AS check_name,
    format(
      'tables_found=%s/2%s',
      (SELECT count(*)::int FROM actual_tables),
      CASE
        WHEN (SELECT count(*)::int FROM actual_tables) = 2 THEN ''
        ELSE ', found=' || COALESCE((
          SELECT string_agg(table_name, ', ' ORDER BY table_name)
          FROM actual_tables
        ), 'NONE')
      END
    )::text AS details,
    CASE
      WHEN (SELECT count(*)::int FROM actual_tables) = 2 THEN 'PASS'
      ELSE 'FAIL'
    END::text AS verification_status

  UNION ALL

  SELECT
    2,
    'sync_runs has exactly 13 expected columns',
    format(
      'actual=%s, expected=%s, missing=%s, extra=%s%s%s',
      cs.actual_count,
      cs.expected_count,
      cs.missing_count,
      cs.extra_count,
      CASE WHEN cs.missing_names <> '' THEN ', missing_names=[' || cs.missing_names || ']' ELSE '' END,
      CASE WHEN cs.extra_names <> '' THEN ', extra_names=[' || cs.extra_names || ']' ELSE '' END
    ),
    CASE
      WHEN cs.actual_count = 13
        AND cs.expected_count = 13
        AND cs.missing_count = 0
        AND cs.extra_count = 0
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM column_sets cs
  WHERE cs.table_name = 'sync_runs'

  UNION ALL

  SELECT
    3,
    'sync_run_items has exactly 19 expected columns',
    format(
      'actual=%s, expected=%s, missing=%s, extra=%s%s%s',
      cs.actual_count,
      cs.expected_count,
      cs.missing_count,
      cs.extra_count,
      CASE WHEN cs.missing_names <> '' THEN ', missing_names=[' || cs.missing_names || ']' ELSE '' END,
      CASE WHEN cs.extra_names <> '' THEN ', extra_names=[' || cs.extra_names || ']' ELSE '' END
    ),
    CASE
      WHEN cs.actual_count = 19
        AND cs.expected_count = 19
        AND cs.missing_count = 0
        AND cs.extra_count = 0
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM column_sets cs
  WHERE cs.table_name = 'sync_run_items'

  UNION ALL

  SELECT
    4,
    'sync_runs columns have expected order, types, NULL-ability and defaults',
    format('matched=%s/%s', cd.matched, cd.expected_count),
    CASE
      WHEN cd.matched = 13 AND cd.expected_count = 13 THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM column_defs cd
  WHERE cd.table_name = 'sync_runs'

  UNION ALL

  SELECT
    5,
    'sync_run_items columns have expected order, types, NULL-ability and defaults',
    format('matched=%s/%s', cd.matched, cd.expected_count),
    CASE
      WHEN cd.matched = 19 AND cd.expected_count = 19 THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM column_defs cd
  WHERE cd.table_name = 'sync_run_items'

  UNION ALL

  SELECT
    6,
    'BIGSERIAL sequence sync_run_items_id_seq exists, is bigint and owns sync_run_items.id',
    format(
      'sequence_exists=%s, owned_by_id=%s, sequence_attrs_ok=%s',
      sc.sequence_exists,
      sc.owned_by_id,
      sc.sequence_attrs_ok
    ),
    CASE
      WHEN sc.sequence_exists AND sc.owned_by_id AND sc.sequence_attrs_ok
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM sequence_check sc

  UNION ALL

  SELECT
    7,
    'PRIMARY KEY constraints exist on both tables',
    format('matched=%s/2', pk.matched),
    CASE WHEN pk.matched = 2 THEN 'PASS' ELSE 'FAIL' END
  FROM pk_check pk

  UNION ALL

  SELECT
    8,
    'FK sync_run_items_run_id_fkey references sync_runs(id) with ON DELETE/UPDATE CASCADE',
    format('matched=%s/1', fk.matched),
    CASE WHEN fk.matched = 1 THEN 'PASS' ELSE 'FAIL' END
  FROM fk_check fk

  UNION ALL

  SELECT
    9,
    'UNIQUE constraints (run_id, sequence) and (run_id, item_key) exist',
    format('matched=%s/2', uq.matched),
    CASE WHEN uq.matched = 2 THEN 'PASS' ELSE 'FAIL' END
  FROM unique_check uq

  UNION ALL

  SELECT
    10,
    'All 9 CHECK constraints exist, are validated and contain expected clauses',
    format(
      'constraints=%s/9, tokens=%s/%s',
      cc.matched_constraints,
      cc.matched_tokens,
      cc.total_tokens
    ),
    CASE
      WHEN cc.matched_constraints = 9
        AND cc.total_tokens > 0
        AND cc.matched_tokens = cc.total_tokens
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM check_constraint_check cc

  UNION ALL

  SELECT
    11,
    'Expected indexes exist and explicit lookup indexes have expected definitions',
    format(
      'valid_indexes=%s/6, lookup=%s, run_status=%s',
      ip.matched,
      ei.lookup_ok,
      ei.run_status_ok
    ),
    CASE
      WHEN ip.matched = 6 AND ei.lookup_ok AND ei.run_status_ok
        THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM index_presence ip
  CROSS JOIN explicit_index_check ei

  UNION ALL

  SELECT
    12,
    'anon/authenticated have no SELECT/INSERT/UPDATE/DELETE privileges on new sync tables',
    format(
      'tables_checked=%s/2, anon_authenticated_dml=%s, tables=[%s]',
      sl.tables_checked,
      NOT sl.no_public_role_dml,
      sl.table_details
    ),
    CASE
      WHEN sl.tables_checked = 2 AND sl.no_public_role_dml THEN 'PASS'
      ELSE 'FAIL'
    END
  FROM security_check sl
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
      '%s/12 individual checks passed',
      count(*) FILTER (WHERE verification_status = 'PASS')
    ),
    CASE
      WHEN count(*) = 12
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
