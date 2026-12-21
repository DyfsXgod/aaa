import { queryOneReadOnly, queryRowsReadOnly } from "../db/query";
import { LeagueDto, LeagueRow, mapLeagueRow } from "./mappers";

export async function listLeagues(): Promise<LeagueDto[]> {
  const rows = await queryRowsReadOnly<LeagueRow>(
    `SELECT id, name, short_name, code, country, country_code, season, color, secondary, accent, description
     FROM leagues
     ORDER BY CASE id
       WHEN 'premier-league' THEN 1
       WHEN 'la-liga' THEN 2
       WHEN 'serie-a' THEN 3
       WHEN 'bundesliga' THEN 4
       WHEN 'ligue-1' THEN 5
       WHEN 'champions-league' THEN 6
       ELSE 99 END, name ASC`,
  );
  return rows.map(mapLeagueRow);
}

export async function getLeagueById(id: string): Promise<LeagueDto | null> {
  const row = await queryOneReadOnly<LeagueRow>(
    `SELECT id, name, short_name, code, country, country_code, season, color, secondary, accent, description
     FROM leagues
     WHERE id = $1`,
    [id],
  );
  return row ? mapLeagueRow(row) : null;
}
