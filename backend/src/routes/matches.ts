import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { ok } from "../utils/http";
import { AppError } from "../middleware/error";
import { getMatchById, listMatches } from "../services/matchesService";
import { assertValidMatchStatus } from "../services/mappers";
import { getRequiredParam } from "../utils/params";

export const matchesRouter = Router();

matchesRouter.get(
  "/matches",
  asyncHandler(async (req, res) => {
    const leagueId = typeof req.query.leagueId === "string" ? req.query.leagueId : undefined;
    const statusRaw = typeof req.query.status === "string" ? req.query.status : undefined;
    const status = statusRaw ? assertValidMatchStatus(statusRaw) : undefined;

    const matches = await listMatches({ leagueId, status });
    res.json(ok(matches));
  }),
);

matchesRouter.get(
  "/matches/:id",
  asyncHandler(async (req, res) => {
    const id = getRequiredParam(req.params.id, "id");
    const match = await getMatchById(id);
    if (!match) {
      throw new AppError("Match not found", { statusCode: 404, expose: true });
    }
    res.json(ok(match));
  }),
);
