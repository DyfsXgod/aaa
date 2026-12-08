import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { ok } from "../utils/http";
import { AppError } from "../middleware/error";
import { getTeamById, listTeams } from "../services/teamsService";
import { getRequiredParam } from "../utils/params";

export const teamsRouter = Router();

teamsRouter.get(
  "/teams",
  asyncHandler(async (req, res) => {
    const leagueId = typeof req.query.leagueId === "string" ? req.query.leagueId : undefined;
    const teams = await listTeams({ leagueId });
    res.json(ok(teams));
  }),
);

teamsRouter.get(
  "/teams/:id",
  asyncHandler(async (req, res) => {
    const id = getRequiredParam(req.params.id, "id");
    const team = await getTeamById(id);
    if (!team) {
      throw new AppError("Team not found", { statusCode: 404, expose: true });
    }
    res.json(ok(team));
  }),
);
