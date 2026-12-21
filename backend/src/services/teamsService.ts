
import { queryOneReadOnly, queryRowsReadOnly } from "../db/query";
import { mapTeamRow, TeamDto, TeamRow } from "./mappers";


export async function listTeams(filters: { leagueId?: string }): Promise<TeamDto[]> {
  let rows: TeamRow[];

  if (filters.leagueId) {
    rows = await queryRowsReadOnly<TeamRow>(
      `SELECT
         t.id, t.name, t.short_name, t.code,
         tl.league_id,
         t.city, t.stadium, t.founded, t.coach,
         t.logo_url, t.primary_color, t.secondary_color,
         t.accent_color, t.form
       FROM teams t
       INNER JOIN team_leagues tl ON tl.team_id = t.id
       WHERE tl.league_id = $1
       ORDER BY t.name ASC`,
      [filters.leagueId],
    );
  } else {
    rows = await queryRowsReadOnly<TeamRow>(
      `SELECT
         id, name, short_name, code, league_id,
         city, stadium, founded, coach, logo_url,
         primary_color, secondary_color, accent_color, form
       FROM teams
       ORDER BY league_id ASC, name ASC`,
    );
  }

  return rows.map(mapTeamRow);
}

export async function getTeamById(id: string): Promise<TeamDto | null> {
  const row = await queryOneReadOnly<TeamRow>(
    `SELECT id, name, short_name, code, league_id, city, stadium, founded, coach, logo_url, primary_color, secondary_color, accent_color, form
     FROM teams
     WHERE id = $1`,
    [id],
  );

  return row ? mapTeamRow(row) : null;
}
