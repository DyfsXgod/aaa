import type { League, Match, MatchStatus, StandingRow, Team } from "../types";
import { apiGet } from "./client";

export interface TeamsQuery {
  leagueId?: string;
}

export interface StandingsQuery {
  leagueId: string;
  season?: string;
}

export interface MatchesQuery {
  leagueId?: string;
  status?: MatchStatus;
}

function buildQuery(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export function getLeagues(init?: RequestInit): Promise<League[]> {
  return apiGet<League[]>("/api/leagues", init);
}

export function getTeams(params: TeamsQuery = {}, init?: RequestInit): Promise<Team[]> {
  return apiGet<Team[]>(`/api/teams${buildQuery({ leagueId: params.leagueId })}`, init);
}

export function getStandings(params: StandingsQuery, init?: RequestInit): Promise<StandingRow[]> {
  return apiGet<StandingRow[]>(
    `/api/standings${buildQuery({ leagueId: params.leagueId, season: params.season ?? "2026/27" })}`,
    init,
  );
}

export function getMatches(params: MatchesQuery = {}, init?: RequestInit): Promise<Match[]> {
  return apiGet<Match[]>(`/api/matches${buildQuery({ leagueId: params.leagueId, status: params.status })}`, init);
}
