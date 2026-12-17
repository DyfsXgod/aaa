import { Router } from "express";
import { healthRouter } from "./health";
import { leaguesRouter } from "./leagues";
import { teamsRouter } from "./teams";
import { standingsRouter } from "./standings";
import { matchesRouter } from "./matches";
import { meRouter } from "./me";
import { usernamesRouter } from "./usernames";
import {
  DB_IDENTITY_DIAGNOSTICS_PATH,
  dbIdentityDiagnosticsRouter,
} from "./dbIdentityDiagnostics";

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(leaguesRouter);
apiRouter.use(teamsRouter);
apiRouter.use(standingsRouter);
apiRouter.use(matchesRouter);
apiRouter.use("/usernames", usernamesRouter);
apiRouter.use("/me", meRouter);
apiRouter.use(DB_IDENTITY_DIAGNOSTICS_PATH, dbIdentityDiagnosticsRouter);
