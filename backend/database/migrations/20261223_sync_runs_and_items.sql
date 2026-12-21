-- 2026-12-23 - FOOTLY Stage 3.0.3: reliable import tracking.
--
-- Additive migration for sync_runs and sync_run_items.
-- Apply manually only after review; never automatically.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
--     -f backend/database/migrations/20261223_sync_runs_and_items.sql
--
-- The migration only creates new tables/indexes and never changes existing
-- football data tables. A completed sync_run_items row is written inside the
-- same transaction as the imported batch, so a checkpoint is never recorded
-- without the corresponding data commit.

BEGIN;

CREATE TABLE IF NOT EXISTS sync_runs (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  sync_type TEXT NOT NULL,
  season TEXT,
  league_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  processed_count INTEGER NOT NULL DEFAULT 0,
  succeeded_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT sync_runs_provider_not_blank CHECK (btrim(provider) <> ''),
  CONSTRAINT sync_runs_sync_type_not_blank CHECK (btrim(sync_type) <> ''),
  CONSTRAINT sync_runs_status_check CHECK (
    status IN ('pending', 'running', 'completed', 'completed_with_errors', 'failed', 'commit_unknown')
  ),
  CONSTRAINT sync_runs_counts_check CHECK (
    processed_count >= 0 AND succeeded_count >= 0 AND failed_count >= 0
  )
);

CREATE TABLE IF NOT EXISTS sync_run_items (
  id BIGSERIAL PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES sync_runs(id) ON DELETE CASCADE ON UPDATE CASCADE,
  sequence INTEGER NOT NULL,
  item_key TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  league_id TEXT,
  range_start INTEGER,
  range_end INTEGER,
  entity_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  item_count INTEGER NOT NULL DEFAULT 0,
  succeeded_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  result JSONB,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT sync_run_items_run_sequence_unique UNIQUE (run_id, sequence),
  CONSTRAINT sync_run_items_run_key_unique UNIQUE (run_id, item_key),
  CONSTRAINT sync_run_items_sequence_check CHECK (sequence > 0),
  CONSTRAINT sync_run_items_status_check CHECK (
    status IN ('pending', 'running', 'completed', 'failed', 'commit_unknown')
  ),
  CONSTRAINT sync_run_items_counts_check CHECK (
    item_count >= 0 AND succeeded_count >= 0 AND failed_count >= 0 AND attempt_count >= 0
  ),
  CONSTRAINT sync_run_items_entity_ids_check CHECK (jsonb_typeof(entity_ids) = 'array'),
  CONSTRAINT sync_run_items_ranges_check CHECK (
    (range_start IS NULL OR range_start >= 0)
    AND (range_end IS NULL OR range_end >= 0)
    AND (range_start IS NULL OR range_end IS NULL OR range_end >= range_start)
  )
);

CREATE INDEX IF NOT EXISTS idx_sync_runs_lookup
  ON sync_runs (provider, sync_type, season, league_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_sync_run_items_run_status
  ON sync_run_items (run_id, status, sequence);

COMMIT;
