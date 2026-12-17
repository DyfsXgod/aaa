import express, { type Application, type Request, type Response } from "express";
import { config } from "./config/env";
import { createCorsMiddleware } from "./middleware/cors";
import { errorHandler, notFoundHandler } from "./middleware/error";
import { apiRouter } from "./routes";

export function createApp(): Application {
  const app = express();

  app.disable("x-powered-by");
  app.use(
    createCorsMiddleware(
      config.corsOrigins,
      config.corsOriginPatterns,
      config.corsDevOrigins,
    ),
  );
  app.use(express.json({ limit: "1mb" }));

  app.get("/", (_req: Request, res: Response) => {
    res.status(200).json({
      name: "footly-backend",
      status: "ok",
      docs: {
        health: "/api/health",
      },
    });
  });

  app.use("/api", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
