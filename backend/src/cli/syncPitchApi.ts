import { config } from "../config/env";
import { closeDatabasePool } from "../config/db";
import { PitchApiClient } from "../providers/pitchApi/client";
import { syncPitchApiData } from "../services/pitchApiSyncService";
import { getSyncRunCheckpoint, listSyncRuns } from "../services/syncRunService";

function readArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const arg = process.argv.slice(2).find((value) => value.startsWith(prefix));
  return arg?.slice(prefix.length);
}

function hasFlag(name: string): boolean {
  return process.argv.slice(2).includes(`--${name}`);
}

function printHelp(): void {
  console.log(`
FOOTLY PitchAPI sync

Usage:
  npm run sync:pitchapi -- --season=2026/2027
  npm run sync:pitchapi -- --season=2026/2027 --leagues=premier-league,la-liga
  npm run sync:pitchapi -- --season=2026/2027 --apply

Options:
  --season=YYYY/YYYY      Season to import (default: 2026/2027)
  --leagues=id,id         Optional FOOTLY league IDs
  --max-matches=N         Limit matches per league (testing only)
  --batch-size=25         Matches per transaction (1-50)
  --resume                Resume the latest incomplete run per league
  --run-id=<id>           Resume a specific sync run (single league only)
  --list-runs             List recent sync runs and checkpoints (read-only)
  --apply                 Write changes to the database
  --help                  Show this help

Without --apply the command is DRY RUN and does not modify the database.
`);
}

async function main(): Promise<void> {
  if (hasFlag("help")) {
    printHelp();
    return;
  }
  if (hasFlag("list-runs")) {
    if (!config.databaseUrl) throw new Error("DATABASE_URL is missing from backend/.env");
    const limitRaw = readArg("limit");
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 20;
    if (!Number.isInteger(limit) || limit <= 0) {
      throw new Error("--limit must be a positive integer");
    }
    const runs = await listSyncRuns({ provider: "pitchapi", limit });
    const withCheckpoints = await Promise.all(
      runs.map(async (run) => ({
        ...run,
        checkpoint: await getSyncRunCheckpoint(run.id),
      })),
    );
    console.log(JSON.stringify({ provider: "pitchapi", runs: withCheckpoints }, null, 2));
    return;
  }
  if (!config.pitchApi.key) throw new Error("PITCH_API_KEY is missing from backend/.env");
  if (!config.databaseUrl) throw new Error("DATABASE_URL is missing from backend/.env");

  const season = readArg("season") ?? "2026/2027";
  const leagues = readArg("leagues")?.split(",").map((value) => value.trim()).filter(Boolean);
  const maxMatchesRaw = readArg("max-matches");
  const maxMatches = maxMatchesRaw ? Number.parseInt(maxMatchesRaw, 10) : undefined;
  if (maxMatchesRaw && (!Number.isInteger(maxMatches) || (maxMatches ?? 0) <= 0)) {
    throw new Error("--max-matches must be a positive integer");
  }
  const batchSizeRaw = readArg("batch-size");
  const batchSize = batchSizeRaw ? Number.parseInt(batchSizeRaw, 10) : 25;
  if (batchSizeRaw && (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 50)) {
    throw new Error("--batch-size must be an integer between 1 and 50");
  }

  const client = new PitchApiClient(config.pitchApi.key);
  const report = await syncPitchApiData(client, {
    season,
    apply: hasFlag("apply"),
    selectedLeagues: leagues,
    maxMatches,
    batchSize,
    resume: hasFlag("resume"),
    resumeRunId: readArg("run-id"),
  });

  console.log(`\nPitchAPI sync: ${report.mode}`);
  console.log(`Season: ${report.season}`);
  console.table(report.leagues);
  console.log(`Matches read: ${report.totalMatches}`);
  if (report.mode === "APPLY") {
    console.log(`Inserted: ${report.totalInserted}; updated: ${report.totalUpdated}`);
  }
  for (const warning of report.warnings) console.warn(`WARN: ${warning}`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabasePool().catch(() => undefined);
  });
