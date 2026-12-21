import "dotenv/config";
import { promises as fs } from "node:fs";
import path from "node:path";
import { closeDatabasePool, pool } from "../src/config/db";
import { config } from "../src/config/env";

function stripBom(content: string): string {
  return content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
}

function databaseHost(databaseUrl: string): string {
  try {
    // Only the host is printed; credentials stay in the environment.
    return new URL(databaseUrl).hostname;
  } catch {
    return "unknown-host";
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const fileArg = args.find((arg) => !arg.startsWith("--"));
  const confirmed = args.includes("--yes");

  if (!fileArg) {
    console.error("Usage: npm run db:apply -- database/migrations/<file>.sql --yes");
    process.exitCode = 1;
    return;
  }

  if (!config.databaseUrl) {
    throw new Error("DATABASE_URL is not configured. Set it in backend/.env first.");
  }

  const filePath = path.resolve(process.cwd(), fileArg);
  const sql = stripBom(await fs.readFile(filePath, "utf8"));

  if (!sql.trim()) {
    throw new Error(`SQL file is empty: ${filePath}`);
  }

  console.log(`[db] Target host: ${databaseHost(config.databaseUrl)}`);
  console.log(`[db] SQL file: ${filePath}`);

  if (!confirmed) {
    console.log("[db] Dry check only: nothing was executed.");
    console.log("[db] Re-run with --yes after reviewing the file and taking a backup.");
    return;
  }

  console.log("[db] Applying migration...");
  await pool.query(sql);
  console.log("[db] Migration applied successfully.");
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[db] Migration failed:", message);
    if (error instanceof Error && error.stack) console.error(error.stack);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabasePool().catch(() => undefined);
  });
