import { queryOneReadOnly, queryRowsReadOnly } from "../db/query";
import { mapStandingRow, StandingRowDb, StandingRowDto } from "./mappers";

export async function listStandings(filters: { leagueId: string; season: string }): Promise<StandingRowDto[] | null> {
  const league = await queryOneReadOnly<{ id: string }>(`SELECT id FROM leagues WHERE id = $1`, [filters.leagueId]);
  if (!league) return null;

  const rows = await queryRowsReadOnly<StandingRowDb>(
    `SELECT team_id, position, played, won, drawn, lost, goals_for, goals_against, points, form
     FROM standings
     WHERE league_id = $1 AND season = $2
     ORDER BY position ASC, team_id ASC`,
    [filters.leagueId, filters.season],
  );
  return rows.map(mapStandingRow);
}
