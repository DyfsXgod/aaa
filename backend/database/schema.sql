-- FOOTLY PostgreSQL schema
-- Source of truth for this schema: frontend domain model in src/types.ts and demo data in src/data/*.ts
-- Notes:
-- - Slug/text IDs are preserved to keep existing frontend routes and entity links stable.
-- - This schema prepares storage only. It does not seed data and does not modify frontend demo data.

BEGIN;

CREATE TABLE IF NOT EXISTS leagues (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  code TEXT NOT NULL,
  country TEXT NOT NULL,
  country_code TEXT NOT NULL,
  season TEXT NOT NULL,
  color TEXT NOT NULL,
  secondary TEXT NOT NULL,
  accent TEXT NOT NULL,
  description TEXT NOT NULL,
  CONSTRAINT leagues_code_not_blank CHECK (btrim(code) <> ''),
  CONSTRAINT leagues_name_not_blank CHECK (btrim(name) <> '')
);

CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  league_id TEXT NOT NULL REFERENCES leagues(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  code TEXT NOT NULL,
  city TEXT NOT NULL,
  stadium TEXT NOT NULL,
  founded INTEGER NOT NULL,
  coach TEXT NOT NULL,
  primary_color TEXT NOT NULL,
  secondary_color TEXT NOT NULL,
  accent_color TEXT NOT NULL,
  form TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  CONSTRAINT teams_founded_check CHECK (founded >= 1850 AND founded <= 2100),
  CONSTRAINT teams_form_values_check CHECK (form <@ ARRAY['W', 'D', 'L']::TEXT[]),
  CONSTRAINT teams_league_code_unique UNIQUE (league_id, code)
);

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  position TEXT NOT NULL,
  nationality TEXT NOT NULL,
  country_code TEXT NOT NULL,
  age INTEGER NOT NULL,
  height_cm INTEGER NOT NULL,
  foot TEXT NOT NULL,
  shirt_number INTEGER NOT NULL,
  CONSTRAINT players_position_check CHECK (position IN ('GK', 'DF', 'MF', 'FW')),
  CONSTRAINT players_foot_check CHECK (foot IN ('Left', 'Right')),
  CONSTRAINT players_age_check CHECK (age BETWEEN 14 AND 60),
  CONSTRAINT players_height_cm_check CHECK (height_cm BETWEEN 140 AND 230),
  CONSTRAINT players_shirt_number_check CHECK (shirt_number BETWEEN 1 AND 99),
  CONSTRAINT players_team_shirt_number_unique UNIQUE (team_id, shirt_number)
);

CREATE TABLE IF NOT EXISTS player_season_stats (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE ON UPDATE CASCADE,
  season TEXT NOT NULL,
  apps INTEGER NOT NULL,
  goals INTEGER NOT NULL,
  assists INTEGER NOT NULL,
  rating NUMERIC(3, 1) NOT NULL,
  minutes INTEGER NOT NULL,
  yellow_cards INTEGER NOT NULL,
  red_cards INTEGER NOT NULL,
  xg NUMERIC(4, 1) NOT NULL,
  PRIMARY KEY (player_id, season),
  CONSTRAINT player_season_stats_apps_check CHECK (apps >= 0),
  CONSTRAINT player_season_stats_goals_check CHECK (goals >= 0),
  CONSTRAINT player_season_stats_assists_check CHECK (assists >= 0),
  CONSTRAINT player_season_stats_minutes_check CHECK (minutes >= 0),
  CONSTRAINT player_season_stats_yellow_cards_check CHECK (yellow_cards >= 0),
  CONSTRAINT player_season_stats_red_cards_check CHECK (red_cards >= 0),
  CONSTRAINT player_season_stats_rating_check CHECK (rating >= 0 AND rating <= 10),
  CONSTRAINT player_season_stats_xg_check CHECK (xg >= 0)
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  league_id TEXT NOT NULL REFERENCES leagues(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  home_team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  away_team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  status TEXT NOT NULL,
  minute INTEGER,
  date_label TEXT NOT NULL,
  time_label TEXT NOT NULL,
  kickoff_at TIMESTAMPTZ NOT NULL,
  venue TEXT NOT NULL,
  home_score INTEGER NOT NULL,
  away_score INTEGER NOT NULL,
  halftime_home_score INTEGER,
  halftime_away_score INTEGER,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT matches_status_check CHECK (status IN ('live', 'halftime', 'scheduled', 'finished')),
  CONSTRAINT matches_team_distinct_check CHECK (home_team_id <> away_team_id),
  CONSTRAINT matches_minute_check CHECK (minute IS NULL OR (minute >= 0 AND minute <= 130)),
  CONSTRAINT matches_scores_check CHECK (home_score >= 0 AND away_score >= 0),
  CONSTRAINT matches_halftime_scores_check CHECK (
    (halftime_home_score IS NULL AND halftime_away_score IS NULL)
    OR (
      halftime_home_score IS NOT NULL
      AND halftime_away_score IS NOT NULL
      AND halftime_home_score >= 0
      AND halftime_away_score >= 0
      AND halftime_home_score <= home_score
      AND halftime_away_score <= away_score
    )
  )
);

CREATE TABLE IF NOT EXISTS match_events (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE ON UPDATE CASCADE,
  minute INTEGER NOT NULL,
  type TEXT NOT NULL,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  player_name TEXT NOT NULL,
  detail TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT match_events_minute_check CHECK (minute >= 0 AND minute <= 130),
  CONSTRAINT match_events_type_check CHECK (type IN ('goal', 'yellow', 'red', 'sub', 'chance', 'var', 'whistle'))
);

CREATE TABLE IF NOT EXISTS match_stats (
  match_id TEXT PRIMARY KEY REFERENCES matches(id) ON DELETE CASCADE ON UPDATE CASCADE,
  possession_home INTEGER NOT NULL,
  possession_away INTEGER NOT NULL,
  shots_home INTEGER NOT NULL,
  shots_away INTEGER NOT NULL,
  shots_on_target_home INTEGER NOT NULL,
  shots_on_target_away INTEGER NOT NULL,
  corners_home INTEGER NOT NULL,
  corners_away INTEGER NOT NULL,
  fouls_home INTEGER NOT NULL,
  fouls_away INTEGER NOT NULL,
  offsides_home INTEGER NOT NULL,
  offsides_away INTEGER NOT NULL,
  yellow_cards_home INTEGER NOT NULL,
  yellow_cards_away INTEGER NOT NULL,
  red_cards_home INTEGER NOT NULL,
  red_cards_away INTEGER NOT NULL,
  xg_home NUMERIC(4, 2) NOT NULL,
  xg_away NUMERIC(4, 2) NOT NULL,
  CONSTRAINT match_stats_possession_check CHECK (
    possession_home BETWEEN 0 AND 100
    AND possession_away BETWEEN 0 AND 100
    AND possession_home + possession_away = 100
  ),
  CONSTRAINT match_stats_non_negative_check CHECK (
    shots_home >= 0 AND shots_away >= 0
    AND shots_on_target_home >= 0 AND shots_on_target_away >= 0
    AND corners_home >= 0 AND corners_away >= 0
    AND fouls_home >= 0 AND fouls_away >= 0
    AND offsides_home >= 0 AND offsides_away >= 0
    AND yellow_cards_home >= 0 AND yellow_cards_away >= 0
    AND red_cards_home >= 0 AND red_cards_away >= 0
    AND xg_home >= 0 AND xg_away >= 0
  ),
  CONSTRAINT match_stats_shots_on_target_check CHECK (
    shots_on_target_home <= shots_home AND shots_on_target_away <= shots_away
  )
);

CREATE TABLE IF NOT EXISTS standings (
  league_id TEXT NOT NULL REFERENCES leagues(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  season TEXT NOT NULL,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  position INTEGER NOT NULL,
  played INTEGER NOT NULL,
  won INTEGER NOT NULL,
  drawn INTEGER NOT NULL,
  lost INTEGER NOT NULL,
  goals_for INTEGER NOT NULL,
  goals_against INTEGER NOT NULL,
  points INTEGER NOT NULL,
  form TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  PRIMARY KEY (league_id, season, team_id),
  CONSTRAINT standings_team_unique_per_league_season UNIQUE (league_id, season, position),
  CONSTRAINT standings_position_check CHECK (position > 0),
  CONSTRAINT standings_record_check CHECK (
    played >= 0 AND won >= 0 AND drawn >= 0 AND lost >= 0
    AND goals_for >= 0 AND goals_against >= 0 AND points >= 0
    AND played = won + drawn + lost
    AND points = won * 3 + drawn
  ),
  CONSTRAINT standings_form_values_check CHECK (form <@ ARRAY['W', 'D', 'L']::TEXT[])
);

CREATE INDEX IF NOT EXISTS idx_teams_league_id ON teams (league_id);
CREATE INDEX IF NOT EXISTS idx_players_team_id ON players (team_id);
CREATE INDEX IF NOT EXISTS idx_player_season_stats_season ON player_season_stats (season);
CREATE INDEX IF NOT EXISTS idx_matches_league_id ON matches (league_id);
CREATE INDEX IF NOT EXISTS idx_matches_home_team_id ON matches (home_team_id);
CREATE INDEX IF NOT EXISTS idx_matches_away_team_id ON matches (away_team_id);
CREATE INDEX IF NOT EXISTS idx_matches_status ON matches (status);
CREATE INDEX IF NOT EXISTS idx_matches_kickoff_at ON matches (kickoff_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_league_status_kickoff_at ON matches (league_id, status, kickoff_at DESC);
CREATE INDEX IF NOT EXISTS idx_match_events_match_id_sort_order ON match_events (match_id, sort_order, minute);
CREATE INDEX IF NOT EXISTS idx_match_events_team_id ON match_events (team_id);
CREATE INDEX IF NOT EXISTS idx_standings_league_season_position ON standings (league_id, season, position);

COMMIT;
