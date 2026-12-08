import "dotenv/config";
import { promises as fs } from "node:fs";
import path from "node:path";
import { closeDatabasePool, pool } from "../src/config/db";
import { config } from "../src/config/env";

async function resolveSchemaPath(): Promise<string> {
  const candidates = [
    path.resolve(process.cwd(), "database/schema.sql"),
    path.resolve(__dirname, "../database/schema.sql"),
    path.resolve(__dirname, "../../database/schema.sql"),
  ];

  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // try next candidate
    }
  }

  throw new Error(
    `Schema file not found. Tried:\n${candidates.map((candidate) => `- ${candidate}`).join("\n")}`,
  );
}

function stripBom(content: string): string {
  return content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
}

async function main(): Promise<void> {
  if (!config.databaseUrl) {
    throw new Error("DATABASE_URL is not configured. Set it in backend/.env before running migrations.");
  }

  const schemaPath = await resolveSchemaPath();
  const sql = stripBom(await fs.readFile(schemaPath, "utf8"));

  if (!sql.trim()) {
    throw new Error(`Schema file is empty: ${schemaPath}`);
  }

  console.log(`[db] Applying schema: ${schemaPath}`);
  await pool.query(sql);
  console.log("[db] Schema applied successfully.");
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[db] Migration failed:", message);
    if (error instanceof Error && error.stack) {
      console.error(error.stack);
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabasePool().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error("[db] Failed to close database pool cleanly:", message);
      process.exitCode = 1;
    });
  });
