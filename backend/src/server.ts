import { createServer } from "node:http";
import { createApp } from "./app";
import { closeDatabasePool } from "./config/db";
import { config } from "./config/env";

async function start(): Promise<void> {
  const app = createApp();
  const server = createServer(app);

  server.listen(config.port, () => {
    console.log(`[api] FOOTLY backend listening on http://localhost:${config.port}`);
    console.log(`[api] Health check: http://localhost:${config.port}/api/health`);
  });

  let isShuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[api] Received ${signal}, shutting down...`);

    server.close(async () => {
      try {
        await closeDatabasePool();
      } catch (error) {
        console.error("[api] Error while closing database pool", error);
      } finally {
        process.exit(0);
      }
    });
  };

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });

  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

start().catch((error: unknown) => {
  console.error("[api] Failed to start server", error);
  process.exit(1);
});
