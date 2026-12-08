
import { queryOne, queryRows } from "../db/query";
import { mapTeamRow, TeamDto, TeamRow } from "./mappers";

export async function listTeams(filters: { leagueId?: string }): Promise<TeamDto[]> {
  const values: unknown[] = [];
  const where: string[] = [];

  if (filters.leagueId) {
    values.push(filters.leagueId);
    where.push(`league_id = $${values.length}`);
  }

  const rows = await queryRows<TeamRow>(
    `SELECT id, name, short_name, code, league_id, city, stadium, founded, coach, logo_url, primary_color, secondary_color, accent_color, form
     FROM teams
     ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
     ORDER BY league_id ASC, name ASC`,
    values,
  );

  return rows.map(mapTeamRow);
}

export async function getTeamById(id: string): Promise<TeamDto | null> {
  const row = await queryOne<TeamRow>(
    `SELECT id, name, short_name, code, league_id, city, stadium, founded, coach, logo_url, primary_color, secondary_color, accent_color, form
     FROM teams
     WHERE id = $1`,
    [id],
  );

  return row ? mapTeamRow(row) : null;
}
