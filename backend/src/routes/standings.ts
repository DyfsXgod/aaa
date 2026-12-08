import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { ok } from "../utils/http";
import { AppError } from "../middleware/error";
import { listStandings } from "../services/standingsService";
import { assertValidSeason } from "../services/mappers";

export const standingsRouter = Router();

standingsRouter.get(
  "/standings",
  asyncHandler(async (req, res) => {
    const leagueId = typeof req.query.leagueId === "string" ? req.query.leagueId : undefined;
    const seasonRaw = typeof req.query.season === "string" ? req.query.season : "2026/27";

    if (!leagueId) {
      throw new AppError("leagueId query parameter is required", { statusCode: 400, expose: true });
    }
    const season = assertValidSeason(seasonRaw);

    const rows = await listStandings({ leagueId, season });
    if (!rows) {
      throw new AppError("League not found", { statusCode: 404, expose: true });
    }

    res.json(ok(rows));
  }),
);
