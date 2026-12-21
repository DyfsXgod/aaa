-- 2026-12-22 - FOOTLY Stage 3.1A: Player Statistics Foundation.
--
-- Additive migration for player_season_stats:
--   * adds nullable advanced-statistics columns (no values are backfilled);
--   * adds provenance/coverage metadata columns;
--   * adds NULL-safe constraints for new columns only;
--   * keeps the existing PRIMARY KEY (player_id, season), FOREIGN KEY to
--     players(id) and existing NOT NULL/CHECK constraints untouched.
--
-- Safe to run repeatedly. It never deletes rows or overwrites existing values.
-- A copy of the affected table is kept as player_season_stats_backup_20261222_stats.
--
-- Apply manually (never automatically and never against Production without approval):
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
--     -f backend/database/migrations/20261222_extend_player_statistics.sql
-- or paste the file into the Supabase SQL editor.
--
-- Rollback notes (manual, only if required):
--   The new columns can be dropped without affecting existing columns/PK/FK.
--   Backup table is intentionally kept after a successful migration.

BEGIN;

-- ---------------------------------------------------------------------------
-- Backup (safety net before structural changes)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS player_season_stats_backup_20261222_stats AS
SELECT * FROM player_season_stats;

-- ---------------------------------------------------------------------------
-- Extended player season statistics (all nullable until a real source exists)
-- ---------------------------------------------------------------------------
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS xa NUMERIC(6, 2);
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS shots INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS shots_on_target INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS key_passes INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS successful_dribbles INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS passes_total INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS passes_accurate INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS pass_accuracy NUMERIC(5, 2);
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS tackles INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS interceptions INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS blocks INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS duels_won INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS fouls_committed INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS fouls_drawn INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS offsides INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS penalties_won INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS penalties_scored INTEGER;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS penalties_missed INTEGER;

-- ---------------------------------------------------------------------------
-- Provenance / coverage metadata
-- ---------------------------------------------------------------------------
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS stat_coverage JSONB;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS source TEXT;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS provider TEXT;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE player_season_stats ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

-- ---------------------------------------------------------------------------
-- NULL-safe constraints for newly added columns
-- ---------------------------------------------------------------------------
ALTER TABLE player_season_stats DROP CONSTRAINT IF EXISTS player_season_stats_stat_coverage_check;
ALTER TABLE player_season_stats ADD CONSTRAINT player_season_stats_stat_coverage_check CHECK (
  stat_coverage IS NULL OR jsonb_typeof(stat_coverage) = 'object'
);

ALTER TABLE player_season_stats DROP CONSTRAINT IF EXISTS player_season_stats_extended_non_negative_check;
ALTER TABLE player_season_stats ADD CONSTRAINT player_season_stats_extended_non_negative_check CHECK (
  (xa IS NULL OR xa >= 0)
  AND (shots IS NULL OR shots >= 0)
  AND (shots_on_target IS NULL OR shots_on_target >= 0)
  AND (key_passes IS NULL OR key_passes >= 0)
  AND (successful_dribbles IS NULL OR successful_dribbles >= 0)
  AND (passes_total IS NULL OR passes_total >= 0)
  AND (passes_accurate IS NULL OR passes_accurate >= 0)
  AND (pass_accuracy IS NULL OR (pass_accuracy >= 0 AND pass_accuracy <= 100))
  AND (tackles IS NULL OR tackles >= 0)
  AND (interceptions IS NULL OR interceptions >= 0)
  AND (blocks IS NULL OR blocks >= 0)
  AND (duels_won IS NULL OR duels_won >= 0)
  AND (fouls_committed IS NULL OR fouls_committed >= 0)
  AND (fouls_drawn IS NULL OR fouls_drawn >= 0)
  AND (offsides IS NULL OR offsides >= 0)
  AND (penalties_won IS NULL OR penalties_won >= 0)
  AND (penalties_scored IS NULL OR penalties_scored >= 0)
  AND (penalties_missed IS NULL OR penalties_missed >= 0)
);

ALTER TABLE player_season_stats DROP CONSTRAINT IF EXISTS player_season_stats_shots_on_target_check;
ALTER TABLE player_season_stats ADD CONSTRAINT player_season_stats_shots_on_target_check CHECK (
  shots_on_target IS NULL OR shots IS NULL OR shots_on_target <= shots
);

ALTER TABLE player_season_stats DROP CONSTRAINT IF EXISTS player_season_stats_passes_accurate_check;
ALTER TABLE player_season_stats ADD CONSTRAINT player_season_stats_passes_accurate_check CHECK (
  passes_accurate IS NULL OR passes_total IS NULL OR passes_accurate <= passes_total
);

CREATE INDEX IF NOT EXISTS idx_player_season_stats_source
  ON player_season_stats (source)
  WHERE source IS NOT NULL;

COMMENT ON COLUMN player_season_stats.stat_coverage IS
  'Per-metric coverage booleans (false = unavailable, never a confirmed zero).';
COMMENT ON COLUMN player_season_stats.source IS
  'Human-readable source identifier, e.g. verified-local-dataset or provider name.';
COMMENT ON COLUMN player_season_stats.provider IS
  'External provider when statistics came from an API (NULL for local verified data).';
COMMENT ON COLUMN player_season_stats.verified_at IS
  'Timestamp/date when the source verified these statistics.';

COMMIT;
