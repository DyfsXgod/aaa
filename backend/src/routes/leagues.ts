import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { ok } from "../utils/http";
import { AppError } from "../middleware/error";
import { getLeagueById, listLeagues } from "../services/leaguesService";
import { getRequiredParam } from "../utils/params";

export const leaguesRouter = Router();

leaguesRouter.get(
  "/leagues",
  asyncHandler(async (_req, res) => {
    const leagues = await listLeagues();
    res.json(ok(leagues));
  }),
);

leaguesRouter.get(
  "/leagues/:id",
  asyncHandler(async (req, res) => {
    const id = getRequiredParam(req.params.id, "id");
    const league = await getLeagueById(id);
    if (!league) {
      throw new AppError("League not found", { statusCode: 404, expose: true });
    }
    res.json(ok(league));
  }),
);
