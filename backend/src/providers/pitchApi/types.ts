export interface PitchApiLeague {
  id: string;
  name: string;
  season?: string;
  [key: string]: unknown;
}

export interface PitchApiTeam {
  id: string;
  name: string;
  image_url?: string | null;
}

export interface PitchApiMatch {
  id: string;
  date: string;
  time_utc?: string | null;
  status: string;
  home_team: PitchApiTeam;
  away_team: PitchApiTeam;
  score_home?: number | null;
  score_away?: number | null;
}

export interface PitchApiLeagueMatches {
  league: {
    id: string;
    name: string;
    season?: string;
    image_url?: string | null;
  };
  matches: PitchApiMatch[];
}

export interface PitchApiEnvelope<T> {
  data: T;
}
