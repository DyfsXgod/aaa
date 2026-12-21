-- 2026-12-10 — add nullable players.photo_url
--
-- Additive and safe:
--   * nothing is updated, deleted or re-seeded;
--   * a full copy of players is kept in players_backup_20261210;
--   * the column is nullable, so existing rows and existing code keep working.
--
-- Run once against the project database (Supabase SQL Editor or a local
-- `psql "$DATABASE_URL" -f backend/database/migrations/20261210_add_player_photo_url.sql`).
--
-- Rollback (only if you really need it — drops the data stored in the column):
--   BEGIN;
--   ALTER TABLE players DROP COLUMN IF EXISTS photo_url;
--   COMMIT;
--
-- The backup table is intentionally kept after a successful migration.

BEGIN;

CREATE TABLE IF NOT EXISTS players_backup_20261210 AS
SELECT * FROM players;

ALTER TABLE players ADD COLUMN IF NOT EXISTS photo_url TEXT;

COMMIT;
