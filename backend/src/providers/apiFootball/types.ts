/**
 * Minimal, explicit subset of the API-Football v3 response shapes used by
 * FOOTLY. Keeping these types local avoids a third-party SDK and makes the
 * mapping layer easy to review.
 */

export interface ApiFootballEnvelope<T> {
  get: string;
  parameters: Record<string, string | number>;
  errors: unknown;
  results: number;
  paging?: {
    current: number;
    total: number;
  };
  response: T[];
}

export interface ApiFootballCountry {
  name: string;
  code: string | null;
  flag: string | null;
}

export interface ApiFootballLeague {
  id: number;
  name: string;
  type: string;
  logo: string;
}

export interface ApiFootballSeason {
  year: number;
  start: string;
  end: string;
  current: boolean;
  coverage: unknown;
}

export interface ApiFootballLeagueEntry {
  league: ApiFootballLeague;
  country: ApiFootballCountry;
  seasons: ApiFootballSeason[];
}

export interface ApiFootballVenue {
  id: number | null;
  name: string | null;
  address: string | null;
  city: string | null;
  capacity: number | null;
  surface: string | null;
  image: string | null;
}

export interface ApiFootballTeam {
  id: number;
  name: string;
  code: string | null;
  country: string;
  founded: number | null;
  national: boolean;
  logo: string;
}

export interface ApiFootballTeamEntry {
  team: ApiFootballTeam;
  venue: ApiFootballVenue;
}

export interface ApiFootballFixtureStatus {
  long: string;
  short: string;
  elapsed: number | null;
  extra: number | null;
}

export interface ApiFootballFixtureTeams {
  home: {
    id: number;
    name: string;
    logo: string;
    winner: boolean | null;
  };
  away: {
    id: number;
    name: string;
    logo: string;
    winner: boolean | null;
  };
}

export interface ApiFootballFixtureScore {
  halftime: { home: number | null; away: number | null };
  fulltime: { home: number | null; away: number | null };
  extratime: { home: number | null; away: number | null };
  penalty: { home: number | null; away: number | null };
}

export interface ApiFootballFixture {
  fixture: {
    id: number;
    referee: string | null;
    timezone: string;
    date: string;
    timestamp: number;
    periods: { first: number | null; second: number | null };
    venue: { id: number | null; name: string | null; city: string | null };
    status: ApiFootballFixtureStatus;
  };
  league: {
    id: number;
    name: string;
    country: string;
    logo: string;
    flag: string | null;
    season: number;
    round: string;
    standings: boolean;
  };
  teams: ApiFootballFixtureTeams;
  goals: { home: number | null; away: number | null };
  score: ApiFootballFixtureScore;
}

export interface ApiFootballFixtureStatistics {
  team: {
    id: number;
    name: string;
    logo: string;
  };
  statistics: Array<{
    type: string;
    value: string | number | null;
  }>;
}

export interface ApiFootballFixtureEvent {
  time: {
    elapsed: number | null;
    extra: number | null;
  };
  team: {
    id: number;
    name: string;
    logo: string;
  };
  player: {
    id: number | null;
    name: string | null;
  };
  assist: {
    id: number | null;
    name: string | null;
  };
  type: string;
  detail: string;
  comments: string | null;
}
