import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { ok } from "../utils/http";
import { AppError } from "../middleware/error";
import { getRequiredParam } from "../utils/params";
import { getPlayerById, getPlayerSeasonStats } from "../services/playersService";

export const playersRouter = Router();

playersRouter.get(
  "/players/:id",
  asyncHandler(async (req, res) => {
    const id = getRequiredParam(req.params.id, "id");
    const player = await getPlayerById(id);
    if (!player) {
      throw new AppError("Player not found", { statusCode: 404, expose: true });
    }
    res.json(ok(player));
  }),
);

playersRouter.get(
  "/players/:id/stats",
  asyncHandler(async (req, res) => {
    const id = getRequiredParam(req.params.id, "id");
    const seasonRaw = typeof req.query.season === "string" ? req.query.season : "2026/27";
    const stats = await getPlayerSeasonStats(id, seasonRaw);
    if (!stats) {
      throw new AppError("Player not found", { statusCode: 404, expose: true });
    }
    res.json(ok(stats));
  }),
);
