BEGIN;

CREATE TABLE IF NOT EXISTS team_leagues (
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  league_id TEXT NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  PRIMARY KEY (team_id, league_id)
);

CREATE INDEX IF NOT EXISTS idx_team_leagues_league_id
  ON team_leagues (league_id);

CREATE INDEX IF NOT EXISTS idx_team_leagues_team_id
  ON team_leagues (team_id);

INSERT INTO team_leagues (team_id, league_id)
SELECT id, league_id FROM teams
ON CONFLICT DO NOTHING;

COMMIT;
