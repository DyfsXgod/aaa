import { Router, type Request, type Response } from "express";
import { checkDatabaseConnection } from "../config/db";

type ServiceState = "up" | "down";

interface HealthResponse {
  status: "ok" | "degraded";
  timestamp: string;
  services: {
    api: ServiceState;
    database: ServiceState;
  };
  error?: string;
}

export const healthRouter = Router();

healthRouter.get("/health", async (_req: Request, res: Response<HealthResponse>) => {
  const timestamp = new Date().toISOString();

  try {
    await checkDatabaseConnection();

    res.status(200).json({
      status: "ok",
      timestamp,
      services: {
        api: "up",
        database: "up",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Database check failed";

    res.status(503).json({
      status: "degraded",
      timestamp,
      services: {
        api: "up",
        database: "down",
      },
      error: message,
    });
  }
});
