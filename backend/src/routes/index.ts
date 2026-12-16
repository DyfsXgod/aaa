import { Router } from "express";
import { healthRouter } from "./health";
import { leaguesRouter } from "./leagues";
import { teamsRouter } from "./teams";
import { standingsRouter } from "./standings";
import { matchesRouter } from "./matches";
import { meRouter } from "./me";

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(leaguesRouter);
apiRouter.use(teamsRouter);
apiRouter.use(standingsRouter);
apiRouter.use(matchesRouter);
apiRouter.use("/me", meRouter);
