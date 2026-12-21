import "dotenv/config";
import { closeDatabasePool } from "../config/db";
import { config } from "../config/env";
import { ApiFootballClient, currentSeasonStartYear, seasonStartYearFromLabel } from "../providers/apiFootball";
import { API_FOOTBALL_LEAGUES, syncFootballData } from "../services/footballSyncService";
import { getSyncRunCheckpoint, listSyncRuns } from "../services/syncRunService";

function readArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const match = process.argv.slice(2).find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.slice(2).includes(`--${name}`);
}

function fail(message: string): never {
  console.error(`[sync] ${message}`);
  process.exit(1);
}

function parseSeason(): number {
  const raw = readArg("season");
  if (!raw) return currentSeasonStartYear();

  const fromLabel = seasonStartYearFromLabel(raw);
  if (fromLabel !== null) return fromLabel;

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1900 || parsed > 2100) {
    fail(`Invalid --season value "${raw}". Use 2026 or 2026/27.`);
  }
  return parsed;
}

function parsePositiveInteger(name: string, fallback: number): number {
  const raw = readArg(name);
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    fail(`Invalid --${name} value "${raw}". Expected a positive integer.`);
  }
  return parsed;
}

function parseDate(name: string): string | undefined {
  const raw = readArg(name);
  if (!raw) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(new Date(`${raw}T00:00:00Z`).getTime())) {
    fail(`Invalid --${name} value "${raw}". Expected YYYY-MM-DD.`);
  }
  return raw;
}

function parseLeagues(): string[] | undefined {
  const raw = readArg("leagues");
  if (!raw) return undefined;

  const ids = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  for (const id of ids) {
    if (!(id in API_FOOTBALL_LEAGUES)) {
      fail(`Unknown league "${id}". Allowed: ${Object.keys(API_FOOTBALL_LEAGUES).join(", ")}`);
    }
  }
  return ids;
}

function printHelp(): void {
  console.log(`FOOTLY API-Football v3 sync (manual only)

Usage:
  npm run sync:api-football -- [options]

Options:
  --season=2026|2026/27   Season start year (default: current European season)
  --leagues=a,b           Subset of: ${Object.keys(API_FOOTBALL_LEAGUES).join(", ")}
  --from=YYYY-MM-DD       Fixture window start (default: today - 3 days)
  --to=YYYY-MM-DD         Fixture window end   (default: today + 10 days)
  --max-fixtures=200      Maximum fixtures imported per run
  --max-requests=40       Hard request budget for this run
  --batch-size=25         Fixtures per transaction (1-50)
  --resume                Resume the latest incomplete run for this import
  --run-id=<id>           Resume a specific sync run
  --list-runs             List recent sync runs and checkpoints (read-only)
  --with-stats            Also fetch /fixtures/statistics (one request per fixture)
  --with-events           Also fetch /fixtures/events     (one request per fixture)
  --dry-run               Fetch and validate, but write nothing
  --help                  Show this help

Environment:
  FOOTBALL_API_KEY        Required. Never commit it.
  FOOTBALL_API_*          Optional timeouts, retries, rate limits.

This command is the only sync entry point. The API server never calls it.
`);
}

async function main(): Promise<void> {
  if (hasFlag("help")) {
    printHelp();
    return;
  }

  if (hasFlag("list-runs")) {
    if (!config.databaseUrl) {
      fail("DATABASE_URL is not set. Sync runs are stored in the FOOTLY database.");
    }
    const runs = await listSyncRuns({
      provider: "api-football",
      limit: parsePositiveInteger("limit", 20),
    });
    const withCheckpoints = await Promise.all(
      runs.map(async (run) => ({
        ...run,
        checkpoint: await getSyncRunCheckpoint(run.id),
      })),
    );
    console.log(JSON.stringify({ provider: "api-football", runs: withCheckpoints }, null, 2));
    return;
  }

  if (!config.footballApi.key) {
    fail("FOOTBALL_API_KEY is not set. Add it to backend/.env locally or to the Render environment.");
  }

  if (!config.databaseUrl) {
    fail("DATABASE_URL is not set. The sync writes to the FOOTLY database.");
  }

  const client = new ApiFootballClient();
  const seasonStartYear = parseSeason();
  const report = await syncFootballData(client, {
    seasonStartYear,
    leagueIds: parseLeagues(),
    from: parseDate("from"),
    to: parseDate("to"),
    maxFixtures: parsePositiveInteger("max-fixtures", 200),
    maxRequests: parsePositiveInteger("max-requests", config.footballApi.syncMaxRequests),
    batchSize: parsePositiveInteger("batch-size", 25),
    resume: hasFlag("resume"),
    resumeRunId: readArg("run-id"),
    dryRun: hasFlag("dry-run"),
    includeStats: hasFlag("with-stats"),
    includeEvents: hasFlag("with-events"),
  });

  console.log(JSON.stringify(report, null, 2));
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    // The client never includes the API key in messages.
    console.error(`[sync] Failed: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabasePool().catch(() => undefined);
  });
