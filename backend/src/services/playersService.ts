import { queryOneReadOnly } from "../db/query";
import { AppError } from "../middleware/error";
import {
  assertValidSeason,
  emptyPlayerSeasonStatsDto,
  mapPlayerRow,
  mapPlayerSeasonStatsRow,
  type PlayerDto,
  type PlayerRowDb,
  type PlayerSeasonStatsDto,
  type PlayerSeasonStatsRowDb,
} from "./mappers";

const PLAYER_SELECT = `
  SELECT
    p.id,
    p.name,
    p.short_name,
    p.team_id,
    t.name AS team_name,
    t.short_name AS team_short_name,
    t.code AS team_code,
    t.league_id AS team_league_id,
    t.logo_url AS team_logo_url,
    p.position,
    p.nationality,
    p.country_code,
    p.age,
    p.height_cm,
    p.foot,
    p.shirt_number,
    p.photo_url,
    p.provider,
    p.external_id
  FROM players p
  INNER JOIN teams t ON t.id = p.team_id`;

const PLAYER_STATS_SELECT = `
  SELECT
    player_id,
    season,
    apps,
    goals,
    assists,
    rating,
    minutes,
    yellow_cards,
    red_cards,
    xg,
    xa,
    shots,
    shots_on_target,
    key_passes,
    successful_dribbles,
    passes_total,
    passes_accurate,
    pass_accuracy,
    tackles,
    interceptions,
    blocks,
    duels_won,
    fouls_committed,
    fouls_drawn,
    offsides,
    penalties_won,
    penalties_scored,
    penalties_missed,
    stat_coverage,
    source,
    provider,
    verified_at,
    updated_at
  FROM player_season_stats`;

export function assertValidPlayerId(id: string): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id)) {
    throw new AppError("Invalid player id.", {
      statusCode: 400,
      expose: true,
      details: { id },
    });
  }
  return id;
}

export async function getPlayerById(id: string): Promise<PlayerDto | null> {
  const playerId = assertValidPlayerId(id);
  const row = await queryOneReadOnly<PlayerRowDb>(`${PLAYER_SELECT} WHERE p.id = $1`, [playerId]);
  return row ? mapPlayerRow(row) : null;
}

export async function getPlayerSeasonStats(
  id: string,
  seasonRaw: string,
): Promise<PlayerSeasonStatsDto | null> {
  const playerId = assertValidPlayerId(id);
  const season = assertValidSeason(seasonRaw);

  const player = await queryOneReadOnly<{ id: string }>(
    `SELECT id FROM players WHERE id = $1`,
    [playerId],
  );
  if (!player) return null;

  const row = await queryOneReadOnly<PlayerSeasonStatsRowDb>(
    `${PLAYER_STATS_SELECT} WHERE player_id = $1 AND season = $2`,
    [playerId, season],
  );

  if (row) return mapPlayerSeasonStatsRow(row, season);

  // A valid format for a season that the database does not support is a
  // client error, while a supported season with no stats row is a valid
  // UNAVAILABLE response (never zero-filled metrics).
  const supported = await queryOneReadOnly<{ supported: boolean }>(
    `SELECT (
       EXISTS (SELECT 1 FROM leagues WHERE season = $1)
       OR EXISTS (SELECT 1 FROM standings WHERE season = $1)
     ) AS supported`,
    [season],
  );
  if (!supported?.supported) {
    throw new AppError("Unsupported season.", {
      statusCode: 400,
      expose: true,
      details: { season },
    });
  }

  return emptyPlayerSeasonStatsDto(playerId, season, "no_season_stats");
}
