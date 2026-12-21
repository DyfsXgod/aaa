import { Router } from "express";
import { healthRouter } from "./health";
import { leaguesRouter } from "./leagues";
import { teamsRouter } from "./teams";
import { standingsRouter } from "./standings";
import { matchesRouter } from "./matches";
import { playersRouter } from "./players";
import { meRouter } from "./me";
import { usernamesRouter } from "./usernames";

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(leaguesRouter);
apiRouter.use(teamsRouter);
apiRouter.use(standingsRouter);
apiRouter.use(matchesRouter);
apiRouter.use(playersRouter);
apiRouter.use("/usernames", usernamesRouter);
apiRouter.use("/me", meRouter);
