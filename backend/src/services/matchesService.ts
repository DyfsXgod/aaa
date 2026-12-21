import { queryOneReadOnly, queryRowsReadOnly } from "../db/query";
import {
  mapMatchEventRow,
  mapMatchRow,
  mapMatchStatsRow,
  MatchDto,
  MatchEventRowDb,
  MatchRowDb,
  MatchStatsRowDb,
} from "./mappers";

const MATCH_SELECT = `
  SELECT id, league_id, home_team_id, away_team_id, status, minute, date_label, time_label, kickoff_at, venue,
         home_score, away_score, halftime_home_score, halftime_away_score, featured, provider
  FROM matches`;

export async function listMatches(filters: { leagueId?: string; status?: string }): Promise<MatchDto[]> {
  const values: unknown[] = [];
  const where: string[] = [];
  if (filters.leagueId) {
    values.push(filters.leagueId);
    where.push(`league_id = $${values.length}`);
  }
  if (filters.status) {
    values.push(filters.status);
    where.push(`status = $${values.length}`);
  }

  const rows = await queryRowsReadOnly<MatchRowDb>(
    `${MATCH_SELECT}
     ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
     ORDER BY kickoff_at ASC, id ASC`,
    values,
  );

  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const eventRows = await queryRowsReadOnly<MatchEventRowDb & { match_id: string }>(
    `SELECT match_id, id, minute, type, team_id, player_name, detail, sort_order
     FROM match_events
     WHERE match_id = ANY($1::text[])
     ORDER BY match_id ASC, minute ASC, sort_order ASC, id ASC`,
    [ids],
  );
  const statsRows = await queryRowsReadOnly<MatchStatsRowDb>(
    `SELECT match_id, possession_home, possession_away, shots_home, shots_away, shots_on_target_home, shots_on_target_away,
            corners_home, corners_away, fouls_home, fouls_away, offsides_home, offsides_away,
            yellow_cards_home, yellow_cards_away, red_cards_home, red_cards_away, xg_home, xg_away
     FROM match_stats
     WHERE match_id = ANY($1::text[])`,
    [ids],
  );

  const eventsByMatch = new Map<string, ReturnType<typeof mapMatchEventRow>[]>();
  for (const row of eventRows) {
    const list = eventsByMatch.get(row.match_id) ?? [];
    list.push(mapMatchEventRow(row));
    eventsByMatch.set(row.match_id, list);
  }

  const statsByMatch = new Map<string, ReturnType<typeof mapMatchStatsRow>>();
  for (const row of statsRows) {
    statsByMatch.set(row.match_id, mapMatchStatsRow(row));
  }

  return rows.map((row) => {
    const events = eventsByMatch.get(row.id) ?? [];
    // Statistics are optional for real provider data; the DTO keeps the same
    // shape and falls back to zeroes when the provider has no stats row.
    return mapMatchRow(row, events, statsByMatch.get(row.id) ?? null);
  });
}

export async function getMatchById(id: string): Promise<MatchDto | null> {
  const row = await queryOneReadOnly<MatchRowDb>(`${MATCH_SELECT} WHERE id = $1`, [id]);
  if (!row) return null;

  const eventRows = await queryRowsReadOnly<MatchEventRowDb>(
    `SELECT id, minute, type, team_id, player_name, detail, sort_order
     FROM match_events
     WHERE match_id = $1
     ORDER BY minute ASC, sort_order ASC, id ASC`,
    [id],
  );
  const statsRow = await queryOneReadOnly<MatchStatsRowDb>(
    `SELECT match_id, possession_home, possession_away, shots_home, shots_away, shots_on_target_home, shots_on_target_away,
            corners_home, corners_away, fouls_home, fouls_away, offsides_home, offsides_away,
            yellow_cards_home, yellow_cards_away, red_cards_home, red_cards_away, xg_home, xg_away
     FROM match_stats
     WHERE match_id = $1`,
    [id],
  );

  return mapMatchRow(
    row,
    eventRows.map(mapMatchEventRow),
    statsRow ? mapMatchStatsRow(statsRow) : null,
  );
}
