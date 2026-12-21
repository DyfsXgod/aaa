import { randomUUID } from "node:crypto";
import { queryOne, queryOneReadOnly, queryRowsReadOnly } from "../db/query";

export type SyncRunStatus =
  | "pending"
  | "running"
  | "completed"
  | "completed_with_errors"
  | "failed"
  | "commit_unknown";

export type SyncRunItemStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "commit_unknown";

export interface SyncRunRecord {
  id: string;
  provider: string;
  syncType: string;
  season: string | null;
  leagueId: string | null;
  status: SyncRunStatus;
  processedCount: number;
  succeededCount: number;
  failedCount: number;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
  updatedAt: string;
}

export interface SyncRunItemRecord {
  id: string;
  runId: string;
  sequence: number;
  itemKey: string;
  entityType: string;
  leagueId: string | null;
  rangeStart: number | null;
  rangeEnd: number | null;
  entityIds: string[];
  status: SyncRunItemStatus;
  itemCount: number;
  succeededCount: number;
  failedCount: number;
  attemptCount: number;
  result: unknown;
  errorMessage: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  updatedAt: string;
}

export interface SyncRunItemPlan {
  sequence: number;
  itemKey: string;
  entityType: string;
  leagueId?: string | null;
  rangeStart?: number | null;
  rangeEnd?: number | null;
  entityIds: string[];
  itemCount: number;
}

export interface SyncRunFilters {
  provider?: string;
  syncType?: string;
  season?: string | null;
  leagueId?: string | null;
  statuses?: SyncRunStatus[];
  limit?: number;
}

export interface SyncRunCheckpoint {
  runId: string;
  totalBatches: number;
  completedBatches: number;
  failedBatches: number;
  unknownBatches: number;
  lastCompletedSequence: number | null;
  lastCompletedItemKey: string | null;
}

export interface SyncRunStore {
  createRun(input: {
    id?: string;
    provider: string;
    syncType: string;
    season?: string | null;
    leagueId?: string | null;
    status?: SyncRunStatus;
  }): Promise<SyncRunRecord>;
  getRun(runId: string): Promise<SyncRunRecord | null>;
  listRuns(filters?: SyncRunFilters): Promise<SyncRunRecord[]>;
  getLatestResumableRun(filters: {
    provider: string;
    syncType: string;
    season?: string | null;
    leagueId?: string | null;
  }): Promise<SyncRunRecord | null>;
  createRunItems(runId: string, items: SyncRunItemPlan[]): Promise<SyncRunItemRecord[]>;
  getRunItems(runId: string): Promise<SyncRunItemRecord[]>;
  getRunItem(runId: string, itemKey: string): Promise<SyncRunItemRecord | null>;
  markItemRunning(runId: string, itemKey: string): Promise<SyncRunItemRecord | null>;
  markItemFailed(runId: string, itemKey: string, errorMessage: string, result?: unknown): Promise<SyncRunItemRecord | null>;
  markItemCommitUnknown(runId: string, itemKey: string, errorMessage: string, result?: unknown): Promise<SyncRunItemRecord | null>;
  markItemCompletedAfterVerification(
    runId: string,
    itemKey: string,
    result?: unknown,
  ): Promise<SyncRunItemRecord | null>;
  setRunStatus(runId: string, status: SyncRunStatus, errorMessage?: string | null): Promise<SyncRunRecord | null>;
  finalizeRun(runId: string): Promise<SyncRunRecord | null>;
  getCheckpoint(runId: string): Promise<SyncRunCheckpoint | null>;
}

interface SyncRunRow {
  id: string;
  provider: string;
  sync_type: string;
  season: string | null;
  league_id: string | null;
  status: string;
  processed_count: number | string;
  succeeded_count: number | string;
  failed_count: number | string;
  error_message: string | null;
  started_at: Date | string;
  finished_at: Date | string | null;
  updated_at: Date | string;
}

interface SyncRunItemRow {
  id: number | string;
  run_id: string;
  sequence: number | string;
  item_key: string;
  entity_type: string;
  league_id: string | null;
  range_start: number | string | null;
  range_end: number | string | null;
  entity_ids: unknown;
  status: string;
  item_count: number | string;
  succeeded_count: number | string;
  failed_count: number | string;
  attempt_count: number | string;
  result: unknown;
  error_message: string | null;
  started_at: Date | string | null;
  finished_at: Date | string | null;
  updated_at: Date | string;
}

interface SyncRunStatusRow {
  status: string;
}

interface SyncRunItemAggregateRow {
  total_batches: number | string;
  completed_batches: number | string;
  failed_batches: number | string;
  unknown_batches: number | string;
  last_completed_sequence: number | string | null;
  last_completed_item_key: string | null;
}

function toIso(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function toNumber(value: number | string | null | undefined, fallback = 0): number {
  if (value === null || value === undefined) return fallback;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toNullableNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseJson(value: unknown): unknown {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function parseEntityIds(value: unknown): string[] {
  const parsed = parseJson(value);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((item) => String(item));
}

function isRunStatus(value: string): value is SyncRunStatus {
  return [
    "pending",
    "running",
    "completed",
    "completed_with_errors",
    "failed",
    "commit_unknown",
  ].includes(value);
}

function isItemStatus(value: string): value is SyncRunItemStatus {
  return ["pending", "running", "completed", "failed", "commit_unknown"].includes(value);
}

function mapRunRow(row: SyncRunRow): SyncRunRecord {
  return {
    id: row.id,
    provider: row.provider,
    syncType: row.sync_type,
    season: row.season,
    leagueId: row.league_id,
    status: isRunStatus(row.status) ? row.status : "failed",
    processedCount: toNumber(row.processed_count),
    succeededCount: toNumber(row.succeeded_count),
    failedCount: toNumber(row.failed_count),
    errorMessage: row.error_message,
    startedAt: toIso(row.started_at) ?? new Date(0).toISOString(),
    finishedAt: toIso(row.finished_at),
    updatedAt: toIso(row.updated_at) ?? new Date(0).toISOString(),
  };
}

function mapItemRow(row: SyncRunItemRow): SyncRunItemRecord {
  return {
    id: String(row.id),
    runId: row.run_id,
    sequence: toNumber(row.sequence),
    itemKey: row.item_key,
    entityType: row.entity_type,
    leagueId: row.league_id,
    rangeStart: toNullableNumber(row.range_start),
    rangeEnd: toNullableNumber(row.range_end),
    entityIds: parseEntityIds(row.entity_ids),
    status: isItemStatus(row.status) ? row.status : "failed",
    itemCount: toNumber(row.item_count),
    succeededCount: toNumber(row.succeeded_count),
    failedCount: toNumber(row.failed_count),
    attemptCount: toNumber(row.attempt_count),
    result: parseJson(row.result),
    errorMessage: row.error_message,
    startedAt: toIso(row.started_at),
    finishedAt: toIso(row.finished_at),
    updatedAt: toIso(row.updated_at) ?? new Date(0).toISOString(),
  };
}

function resultJson(value: unknown): string | null {
  if (value === undefined) return null;
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

const RUN_SELECT = `
  SELECT id, provider, sync_type, season, league_id, status,
         processed_count, succeeded_count, failed_count, error_message,
         started_at, finished_at, updated_at
  FROM sync_runs`;

const ITEM_SELECT = `
  SELECT id, run_id, sequence, item_key, entity_type, league_id,
         range_start, range_end, entity_ids, status,
         item_count, succeeded_count, failed_count, attempt_count,
         result, error_message, started_at, finished_at, updated_at
  FROM sync_run_items`;

export const postgresSyncRunStore: SyncRunStore = {
  async createRun(input) {
    const id = input.id ?? randomUUID();
    const row = await queryOne<SyncRunRow>(
      `INSERT INTO sync_runs (id, provider, sync_type, season, league_id, status, started_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
       RETURNING id, provider, sync_type, season, league_id, status,
                 processed_count, succeeded_count, failed_count, error_message,
                 started_at, finished_at, updated_at`,
      [id, input.provider, input.syncType, input.season ?? null, input.leagueId ?? null, input.status ?? "running"],
    );
    if (!row) throw new Error("Failed to create sync run");
    return mapRunRow(row);
  },

  async getRun(runId) {
    const row = await queryOneReadOnly<SyncRunRow>(`${RUN_SELECT} WHERE id = $1`, [runId]);
    return row ? mapRunRow(row) : null;
  },

  async listRuns(filters = {}) {
    const where: string[] = [];
    const values: unknown[] = [];
    if (filters.provider) {
      values.push(filters.provider);
      where.push(`provider = $${values.length}`);
    }
    if (filters.syncType) {
      values.push(filters.syncType);
      where.push(`sync_type = $${values.length}`);
    }
    if (filters.season !== undefined) {
      values.push(filters.season);
      where.push(`season IS NOT DISTINCT FROM $${values.length}`);
    }
    if (filters.leagueId !== undefined) {
      values.push(filters.leagueId);
      where.push(`league_id IS NOT DISTINCT FROM $${values.length}`);
    }
    if (filters.statuses?.length) {
      values.push(filters.statuses);
      where.push(`status = ANY($${values.length}::text[])`);
    }
    const limit = Math.min(200, Math.max(1, Math.trunc(filters.limit ?? 50)));
    values.push(limit);
    const rows = await queryRowsReadOnly<SyncRunRow>(
      `${RUN_SELECT}
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY started_at DESC, id DESC
       LIMIT $${values.length}`,
      values,
    );
    return rows.map(mapRunRow);
  },

  async getLatestResumableRun(filters) {
    const row = await queryOneReadOnly<SyncRunRow>(
      `${RUN_SELECT}
       WHERE provider = $1
         AND sync_type = $2
         AND season IS NOT DISTINCT FROM $3
         AND league_id IS NOT DISTINCT FROM $4
         AND status = ANY($5::text[])
       ORDER BY started_at DESC, id DESC
       LIMIT 1`,
      [
        filters.provider,
        filters.syncType,
        filters.season ?? null,
        filters.leagueId ?? null,
        ["pending", "running", "failed", "completed_with_errors", "commit_unknown"],
      ],
    );
    return row ? mapRunRow(row) : null;
  },

  async createRunItems(runId, items) {
    for (const item of items) {
      await queryOne<SyncRunItemRow>(
        `INSERT INTO sync_run_items
           (run_id, sequence, item_key, entity_type, league_id, range_start, range_end,
            entity_ids, status, item_count, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, 'pending', $9, NOW())
         ON CONFLICT (run_id, item_key) DO NOTHING
         RETURNING id, run_id, sequence, item_key, entity_type, league_id,
                   range_start, range_end, entity_ids, status,
                   item_count, succeeded_count, failed_count, attempt_count,
                   result, error_message, started_at, finished_at, updated_at`,
        [
          runId,
          item.sequence,
          item.itemKey,
          item.entityType,
          item.leagueId ?? null,
          item.rangeStart ?? null,
          item.rangeEnd ?? null,
          JSON.stringify(item.entityIds),
          item.itemCount,
        ],
      );
    }
    return postgresSyncRunStore.getRunItems(runId);
  },

  async getRunItems(runId) {
    const rows = await queryRowsReadOnly<SyncRunItemRow>(
      `${ITEM_SELECT} WHERE run_id = $1 ORDER BY sequence ASC, id ASC`,
      [runId],
    );
    return rows.map(mapItemRow);
  },

  async getRunItem(runId, itemKey) {
    const row = await queryOneReadOnly<SyncRunItemRow>(
      `${ITEM_SELECT} WHERE run_id = $1 AND item_key = $2`,
      [runId, itemKey],
    );
    return row ? mapItemRow(row) : null;
  },

  async markItemRunning(runId, itemKey) {
    const row = await queryOne<SyncRunItemRow>(
      `UPDATE sync_run_items
       SET status = 'running',
           attempt_count = attempt_count + 1,
           started_at = COALESCE(started_at, NOW()),
           finished_at = NULL,
           error_message = NULL,
           updated_at = NOW()
       WHERE run_id = $1 AND item_key = $2 AND status <> 'completed'
       RETURNING id, run_id, sequence, item_key, entity_type, league_id,
                 range_start, range_end, entity_ids, status,
                 item_count, succeeded_count, failed_count, attempt_count,
                 result, error_message, started_at, finished_at, updated_at`,
      [runId, itemKey],
    );
    return row ? mapItemRow(row) : null;
  },

  async markItemFailed(runId, itemKey, errorMessage, result) {
    const row = await queryOne<SyncRunItemRow>(
      `UPDATE sync_run_items
       SET status = 'failed',
           failed_count = item_count,
           succeeded_count = 0,
           finished_at = NOW(),
           error_message = $3,
           result = COALESCE($4::jsonb, result),
           updated_at = NOW()
       WHERE run_id = $1 AND item_key = $2 AND status <> 'completed'
       RETURNING id, run_id, sequence, item_key, entity_type, league_id,
                 range_start, range_end, entity_ids, status,
                 item_count, succeeded_count, failed_count, attempt_count,
                 result, error_message, started_at, finished_at, updated_at`,
      [runId, itemKey, errorMessage, resultJson(result)],
    );
    return row ? mapItemRow(row) : null;
  },

  async markItemCommitUnknown(runId, itemKey, errorMessage, result) {
    const row = await queryOne<SyncRunItemRow>(
      `UPDATE sync_run_items
       SET status = 'commit_unknown',
           failed_count = item_count,
           succeeded_count = 0,
           finished_at = NOW(),
           error_message = $3,
           result = COALESCE($4::jsonb, result),
           updated_at = NOW()
       WHERE run_id = $1 AND item_key = $2 AND status <> 'completed'
       RETURNING id, run_id, sequence, item_key, entity_type, league_id,
                 range_start, range_end, entity_ids, status,
                 item_count, succeeded_count, failed_count, attempt_count,
                 result, error_message, started_at, finished_at, updated_at`,
      [runId, itemKey, errorMessage, resultJson(result)],
    );
    return row ? mapItemRow(row) : null;
  },

  async markItemCompletedAfterVerification(runId, itemKey, result) {
    const row = await queryOne<SyncRunItemRow>(
      `UPDATE sync_run_items
       SET status = 'completed',
           succeeded_count = item_count,
           failed_count = 0,
           finished_at = COALESCE(finished_at, NOW()),
           error_message = NULL,
           result = COALESCE($3::jsonb, result),
           updated_at = NOW()
       WHERE run_id = $1 AND item_key = $2 AND status <> 'completed'
       RETURNING id, run_id, sequence, item_key, entity_type, league_id,
                 range_start, range_end, entity_ids, status,
                 item_count, succeeded_count, failed_count, attempt_count,
                 result, error_message, started_at, finished_at, updated_at`,
      [runId, itemKey, resultJson(result)],
    );
    return row ? mapItemRow(row) : postgresSyncRunStore.getRunItem(runId, itemKey);
  },

  async setRunStatus(runId, status, errorMessage = null) {
    const row = await queryOne<SyncRunRow>(
      `UPDATE sync_runs
       SET status = $2,
           error_message = $3,
           finished_at = CASE
             WHEN $2 IN ('completed', 'completed_with_errors', 'failed', 'commit_unknown') THEN NOW()
             ELSE finished_at
           END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, provider, sync_type, season, league_id, status,
                 processed_count, succeeded_count, failed_count, error_message,
                 started_at, finished_at, updated_at`,
      [runId, status, errorMessage],
    );
    return row ? mapRunRow(row) : null;
  },

  async finalizeRun(runId) {
    const row = await queryOne<SyncRunRow>(
      `WITH stats AS (
         SELECT
           COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_batches,
           COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_batches,
           COUNT(*) FILTER (WHERE status = 'commit_unknown')::int AS unknown_batches,
           COUNT(*) FILTER (WHERE status IN ('pending', 'running'))::int AS open_batches,
           COALESCE(SUM(CASE WHEN status = 'completed' THEN succeeded_count ELSE 0 END), 0)::int AS succeeded_records,
           COALESCE(SUM(CASE WHEN status IN ('failed', 'commit_unknown') THEN failed_count ELSE 0 END), 0)::int AS failed_records
         FROM sync_run_items
         WHERE run_id = $1
       )
       UPDATE sync_runs r
       SET processed_count = stats.succeeded_records + stats.failed_records,
           succeeded_count = stats.succeeded_records,
           failed_count = stats.failed_records,
           status = CASE
             WHEN stats.unknown_batches > 0 THEN 'commit_unknown'
             WHEN stats.failed_batches > 0 OR stats.open_batches > 0 THEN 'failed'
             ELSE 'completed'
           END,
           finished_at = CASE WHEN stats.open_batches = 0 THEN COALESCE(r.finished_at, NOW()) ELSE NULL END,
           updated_at = NOW()
       FROM stats
       WHERE r.id = $1
       RETURNING r.id, r.provider, r.sync_type, r.season, r.league_id, r.status,
                 r.processed_count, r.succeeded_count, r.failed_count, r.error_message,
                 r.started_at, r.finished_at, r.updated_at`,
      [runId],
    );
    return row ? mapRunRow(row) : null;
  },

  async getCheckpoint(runId) {
    const row = await queryOneReadOnly<SyncRunItemAggregateRow>(
      `SELECT
         COUNT(*)::int AS total_batches,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_batches,
         COUNT(*) FILTER (WHERE status = 'failed')::int AS failed_batches,
         COUNT(*) FILTER (WHERE status = 'commit_unknown')::int AS unknown_batches,
         (SELECT sequence FROM sync_run_items
          WHERE run_id = $1 AND status = 'completed'
          ORDER BY sequence DESC LIMIT 1) AS last_completed_sequence,
         (SELECT item_key FROM sync_run_items
          WHERE run_id = $1 AND status = 'completed'
          ORDER BY sequence DESC LIMIT 1) AS last_completed_item_key
       FROM sync_run_items
       WHERE run_id = $1`,
      [runId],
    );
    if (!row) return null;
    return {
      runId,
      totalBatches: toNumber(row.total_batches),
      completedBatches: toNumber(row.completed_batches),
      failedBatches: toNumber(row.failed_batches),
      unknownBatches: toNumber(row.unknown_batches),
      lastCompletedSequence: toNullableNumber(row.last_completed_sequence),
      lastCompletedItemKey: row.last_completed_item_key,
    };
  },
};

export async function verifySyncTrackingSchema(): Promise<void> {
  const rows = await queryRowsReadOnly<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
    [["sync_runs", "sync_run_items"]],
  );
  const present = new Set(rows.map((row) => row.table_name));
  const missing = ["sync_runs", "sync_run_items"].filter((name) => !present.has(name));
  if (missing.length > 0) {
    throw new Error(
      `Sync tracking schema is not applied (${missing.join(", ")}). Run the migration first: ` +
        "npm run db:apply -- database/migrations/20261223_sync_runs_and_items.sql --yes",
    );
  }
}

export async function listSyncRuns(filters?: SyncRunFilters): Promise<SyncRunRecord[]> {
  return postgresSyncRunStore.listRuns(filters);
}

export async function getSyncRun(runId: string): Promise<SyncRunRecord | null> {
  return postgresSyncRunStore.getRun(runId);
}

export async function getSyncRunCheckpoint(runId: string): Promise<SyncRunCheckpoint | null> {
  return postgresSyncRunStore.getCheckpoint(runId);
}

// Exported for tests/type checking; keeps the SQL status set explicit.
export const SYNC_RUN_STATUSES: readonly SyncRunStatus[] = [
  "pending",
  "running",
  "completed",
  "completed_with_errors",
  "failed",
  "commit_unknown",
];

export const SYNC_RUN_ITEM_STATUSES: readonly SyncRunItemStatus[] = [
  "pending",
  "running",
  "completed",
  "failed",
  "commit_unknown",
];

export function assertSyncRunStatus(value: string): SyncRunStatus {
  if (!isRunStatus(value)) throw new Error(`Unsupported sync run status: ${value}`);
  return value;
}

export function assertSyncRunItemStatus(value: string): SyncRunItemStatus {
  if (!isItemStatus(value)) throw new Error(`Unsupported sync run item status: ${value}`);
  return value;
}

// Unused type guard suppression helper for environments with strict imports.
export type SyncRunStateRow = SyncRunStatusRow;
