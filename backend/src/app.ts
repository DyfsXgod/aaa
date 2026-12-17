import cors, { type CorsOptions } from "cors";
import express, { type Application, type Request, type Response } from "express";
import { isCorsOriginAllowed } from "./config/cors";
import { config } from "./config/env";
import { errorHandler, notFoundHandler } from "./middleware/error";
import { apiRouter } from "./routes";

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Allow non-browser tools (no Origin header), same-origin calls, exact
    // configured origins, and controlled HTTPS patterns.
    if (isCorsOriginAllowed(origin, config.corsOrigins, config.corsOriginPatterns)) {
      callback(null, true);
      return;
    }

    callback(new Error(`Origin "${origin}" is not allowed by CORS`));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};

export function createApp(): Application {
  const app = express();

  app.disable("x-powered-by");
  app.use(cors(corsOptions));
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
