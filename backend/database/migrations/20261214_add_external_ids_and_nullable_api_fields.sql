-- 2026-12-14 - API-Football v3 phase 1: external ids + nullable real-world fields.
--
-- Safe to run repeatedly. It only:
--   * adds nullable provider/external_id columns for leagues, teams, players, matches;
--   * adds unique indexes used by the idempotent sync (NULL rows never conflict);
--   * relaxes NOT NULL / CHECK constraints that real provider payloads cannot
--     always satisfy (future matches without scores, missing statistics,
--     players without height/foot/shirt number, missing rating/xG);
--   * adds teams.logo_url for environments created before that column existed.
--
-- It never deletes rows, never changes existing values and never touches
-- Storage URLs. A copy of each affected table is kept as *_backup_20261214_api
-- before any structural change.
--
-- Apply manually (never automatically):
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 \
--     -f backend/database/migrations/20261214_add_external_ids_and_nullable_api_fields.sql
-- or paste the file into the Supabase SQL editor.
--
-- Rollback notes (manual, only if required):
--   The new columns can be dropped; restoring the old NOT NULL constraints will
--   fail if real provider rows already contain NULLs, so clean data first.
--   Backup tables are intentionally kept after a successful migration.

BEGIN;

-- ---------------------------------------------------------------------------
-- Backups (small tables, cheap safety net)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leagues_backup_20261214_api AS SELECT * FROM leagues;
CREATE TABLE IF NOT EXISTS teams_backup_20261214_api AS SELECT * FROM teams;
CREATE TABLE IF NOT EXISTS players_backup_20261214_api AS SELECT * FROM players;
CREATE TABLE IF NOT EXISTS matches_backup_20261214_api AS SELECT * FROM matches;
CREATE TABLE IF NOT EXISTS match_stats_backup_20261214_api AS SELECT * FROM match_stats;
CREATE TABLE IF NOT EXISTS player_season_stats_backup_20261214_api AS SELECT * FROM player_season_stats;

-- ---------------------------------------------------------------------------
-- Provider / external id columns
-- ---------------------------------------------------------------------------
ALTER TABLE leagues ADD COLUMN IF NOT EXISTS provider TEXT;
ALTER TABLE leagues ADD COLUMN IF NOT EXISTS external_id TEXT;

ALTER TABLE teams ADD COLUMN IF NOT EXISTS provider TEXT;
ALTER TABLE teams ADD COLUMN IF NOT EXISTS external_id TEXT;
ALTER TABLE teams ADD COLUMN IF NOT EXISTS logo_url TEXT;

ALTER TABLE players ADD COLUMN IF NOT EXISTS provider TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS external_id TEXT;

ALTER TABLE matches ADD COLUMN IF NOT EXISTS provider TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS external_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS ux_leagues_provider_external_id ON leagues (provider, external_id);
CREATE UNIQUE INDEX IF NOT EXISTS ux_teams_provider_external_id ON teams (provider, external_id);
CREATE UNIQUE INDEX IF NOT EXISTS ux_players_provider_external_id ON players (provider, external_id);
CREATE UNIQUE INDEX IF NOT EXISTS ux_matches_provider_external_id ON matches (provider, external_id);

-- ---------------------------------------------------------------------------
-- teams: API-Football does not always expose a founding year.
-- coach/stadium/city stay NOT NULL and are written as '' by the sync.
-- ---------------------------------------------------------------------------
ALTER TABLE teams ALTER COLUMN founded DROP NOT NULL;
ALTER TABLE teams DROP CONSTRAINT IF EXISTS teams_founded_check;
ALTER TABLE teams ADD CONSTRAINT teams_founded_check CHECK (
  founded IS NULL OR (founded >= 1850 AND founded <= 2100)
);

-- ---------------------------------------------------------------------------
-- players: keep identity/position mandatory, allow unknown profile details.
-- ---------------------------------------------------------------------------
ALTER TABLE players ALTER COLUMN nationality DROP NOT NULL;
ALTER TABLE players ALTER COLUMN country_code DROP NOT NULL;
ALTER TABLE players ALTER COLUMN age DROP NOT NULL;
ALTER TABLE players ALTER COLUMN height_cm DROP NOT NULL;
ALTER TABLE players ALTER COLUMN foot DROP NOT NULL;
ALTER TABLE players ALTER COLUMN shirt_number DROP NOT NULL;

ALTER TABLE players DROP CONSTRAINT IF EXISTS players_age_check;
ALTER TABLE players ADD CONSTRAINT players_age_check CHECK (
  age IS NULL OR (age BETWEEN 14 AND 60)
);

ALTER TABLE players DROP CONSTRAINT IF EXISTS players_height_cm_check;
ALTER TABLE players ADD CONSTRAINT players_height_cm_check CHECK (
  height_cm IS NULL OR (height_cm BETWEEN 140 AND 230)
);

ALTER TABLE players DROP CONSTRAINT IF EXISTS players_foot_check;
ALTER TABLE players ADD CONSTRAINT players_foot_check CHECK (
  foot IS NULL OR foot IN ('Left', 'Right')
);

ALTER TABLE players DROP CONSTRAINT IF EXISTS players_shirt_number_check;
ALTER TABLE players ADD CONSTRAINT players_shirt_number_check CHECK (
  shirt_number IS NULL OR (shirt_number BETWEEN 1 AND 99)
);

-- ---------------------------------------------------------------------------
-- matches: future fixtures legitimately have no score yet.
-- ---------------------------------------------------------------------------
ALTER TABLE matches ALTER COLUMN home_score DROP NOT NULL;
ALTER TABLE matches ALTER COLUMN away_score DROP NOT NULL;

ALTER TABLE matches DROP CONSTRAINT IF EXISTS matches_scores_check;
ALTER TABLE matches ADD CONSTRAINT matches_scores_check CHECK (
  (home_score IS NULL OR home_score >= 0)
  AND (away_score IS NULL OR away_score >= 0)
);

ALTER TABLE matches DROP CONSTRAINT IF EXISTS matches_halftime_scores_check;
ALTER TABLE matches ADD CONSTRAINT matches_halftime_scores_check CHECK (
  (halftime_home_score IS NULL AND halftime_away_score IS NULL)
  OR (
    halftime_home_score IS NOT NULL
    AND halftime_away_score IS NOT NULL
    AND halftime_home_score >= 0
    AND halftime_away_score >= 0
    AND (home_score IS NULL OR halftime_home_score <= home_score)
    AND (away_score IS NULL OR halftime_away_score <= away_score)
  )
);

-- ---------------------------------------------------------------------------
-- match_stats: providers do not always publish every metric. All columns
-- except match_id become nullable, and checks are NULL-safe.
-- ---------------------------------------------------------------------------
ALTER TABLE match_stats ALTER COLUMN possession_home DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN possession_away DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN shots_home DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN shots_away DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN shots_on_target_home DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN shots_on_target_away DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN corners_home DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN corners_away DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN fouls_home DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN fouls_away DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN offsides_home DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN offsides_away DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN yellow_cards_home DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN yellow_cards_away DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN red_cards_home DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN red_cards_away DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN xg_home DROP NOT NULL;
ALTER TABLE match_stats ALTER COLUMN xg_away DROP NOT NULL;

ALTER TABLE match_stats DROP CONSTRAINT IF EXISTS match_stats_possession_check;
ALTER TABLE match_stats ADD CONSTRAINT match_stats_possession_check CHECK (
  (possession_home IS NULL AND possession_away IS NULL)
  OR (
    possession_home BETWEEN 0 AND 100
    AND possession_away BETWEEN 0 AND 100
    AND possession_home + possession_away = 100
  )
);

ALTER TABLE match_stats DROP CONSTRAINT IF EXISTS match_stats_non_negative_check;
ALTER TABLE match_stats ADD CONSTRAINT match_stats_non_negative_check CHECK (
  (shots_home IS NULL OR shots_home >= 0)
  AND (shots_away IS NULL OR shots_away >= 0)
  AND (shots_on_target_home IS NULL OR shots_on_target_home >= 0)
  AND (shots_on_target_away IS NULL OR shots_on_target_away >= 0)
  AND (corners_home IS NULL OR corners_home >= 0)
  AND (corners_away IS NULL OR corners_away >= 0)
  AND (fouls_home IS NULL OR fouls_home >= 0)
  AND (fouls_away IS NULL OR fouls_away >= 0)
  AND (offsides_home IS NULL OR offsides_home >= 0)
  AND (offsides_away IS NULL OR offsides_away >= 0)
  AND (yellow_cards_home IS NULL OR yellow_cards_home >= 0)
  AND (yellow_cards_away IS NULL OR yellow_cards_away >= 0)
  AND (red_cards_home IS NULL OR red_cards_home >= 0)
  AND (red_cards_away IS NULL OR red_cards_away >= 0)
  AND (xg_home IS NULL OR xg_home >= 0)
  AND (xg_away IS NULL OR xg_away >= 0)
);

ALTER TABLE match_stats DROP CONSTRAINT IF EXISTS match_stats_shots_on_target_check;
ALTER TABLE match_stats ADD CONSTRAINT match_stats_shots_on_target_check CHECK (
  (shots_on_target_home IS NULL OR shots_home IS NULL OR shots_on_target_home <= shots_home)
  AND (shots_on_target_away IS NULL OR shots_away IS NULL OR shots_on_target_away <= shots_away)
);

-- ---------------------------------------------------------------------------
-- player_season_stats: rating and xG are not available on every plan.
-- ---------------------------------------------------------------------------
ALTER TABLE player_season_stats ALTER COLUMN rating DROP NOT NULL;
ALTER TABLE player_season_stats ALTER COLUMN xg DROP NOT NULL;

ALTER TABLE player_season_stats DROP CONSTRAINT IF EXISTS player_season_stats_rating_check;
ALTER TABLE player_season_stats ADD CONSTRAINT player_season_stats_rating_check CHECK (
  rating IS NULL OR (rating >= 0 AND rating <= 10)
);

ALTER TABLE player_season_stats DROP CONSTRAINT IF EXISTS player_season_stats_xg_check;
ALTER TABLE player_season_stats ADD CONSTRAINT player_season_stats_xg_check CHECK (
  xg IS NULL OR xg >= 0
);

COMMIT;
