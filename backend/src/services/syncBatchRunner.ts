import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../config/db";
import { CommitOutcomeUnknownError, withTransaction, type TransactionPool } from "../db/transaction";
import {
  postgresSyncRunStore,
  type SyncRunItemRecord,
  type SyncRunRecord,
  type SyncRunStore,
} from "./syncRunService";

export type SyncBatchVerification = "persisted" | "not_persisted" | "unknown";

export interface SyncBatch<T> {
  sequence: number;
  itemKey: string;
  entityType: string;
  leagueId?: string | null;
  rangeStart?: number | null;
  rangeEnd?: number | null;
  entityIds: string[];
  items: T[];
}

export interface SyncBatchExecutionResult {
  succeeded?: number;
  result?: unknown;
}

export interface SyncBatchExecutor<T> {
  execute(batch: SyncBatch<T>, db: PoolClient): Promise<SyncBatchExecutionResult>;
  /**
   * Checks actual persisted data after a crashed/running or COMMIT-unknown
   * batch. Must be read-only and must not mutate/fix data.
   */
  verify(batch: SyncBatch<T>): Promise<SyncBatchVerification>;
}

export interface RunSyncBatchesOptions<T> {
  provider: string;
  syncType: string;
  season?: string | null;
  leagueId?: string | null;
  batches: SyncBatch<T>[];
  executor: SyncBatchExecutor<T>;
  store?: SyncRunStore;
  /** Explicit run to resume. */
  runId?: string;
  /** Resume the latest incomplete run matching provider/syncType/season/league. */
  resume?: boolean;
  dbPool?: TransactionPool;
}

export interface SyncBatchRunSummary<T> {
  batch: SyncBatch<T>;
  executed: boolean;
  skipped: boolean;
  verified: boolean;
  result: unknown;
}

export interface SyncRunExecutionResult<T> {
  run: SyncRunRecord;
  items: SyncRunItemRecord[];
  summaries: Array<SyncBatchRunSummary<T>>;
  executedBatches: number;
  skippedBatches: number;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error);
}

function resultJson(value: unknown): string {
  if (value === undefined) return "null";
  try {
    return JSON.stringify(value);
  } catch {
    return "null";
  }
}

export function makeSyncBatchKey(entityType: string, sequence: number, entityIds: string[]): string {
  const digest = createHash("sha256").update(entityIds.join("|")).digest("hex").slice(0, 24);
  return `${entityType}:${sequence}:${digest}`;
}

export function buildSyncBatches<T>(params: {
  items: T[];
  batchSize: number;
  entityType: string;
  entityId: (item: T) => string;
  leagueId?: string | null;
}): Array<SyncBatch<T>> {
  if (!Number.isFinite(params.batchSize) || params.batchSize <= 0) {
    throw new Error("batchSize must be a positive integer");
  }
  const size = Math.max(1, Math.trunc(params.batchSize));
  const batches: Array<SyncBatch<T>> = [];
  for (let offset = 0, sequence = 1; offset < params.items.length; offset += size, sequence += 1) {
    const items = params.items.slice(offset, offset + size);
    const entityIds = items.map(params.entityId);
    batches.push({
      sequence,
      itemKey: makeSyncBatchKey(params.entityType, sequence, entityIds),
      entityType: params.entityType,
      leagueId: params.leagueId ?? null,
      rangeStart: offset,
      rangeEnd: offset + items.length - 1,
      entityIds,
      items,
    });
  }
  return batches;
}

function normalizeSucceeded(value: number | undefined, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.trunc(value));
}

async function safeFinalize(store: SyncRunStore, runId: string): Promise<SyncRunRecord | null> {
  try {
    return await store.finalizeRun(runId);
  } catch {
    return null;
  }
}

export async function runSyncBatches<T>(
  options: RunSyncBatchesOptions<T>,
): Promise<SyncRunExecutionResult<T>> {
  const store = options.store ?? postgresSyncRunStore;
  const dbPool = options.dbPool ?? pool;
  const season = options.season ?? null;
  const leagueId = options.leagueId ?? null;

  let run: SyncRunRecord | null = null;

  if (options.runId) {
    run = await store.getRun(options.runId);
    if (!run) throw new Error(`Sync run "${options.runId}" was not found`);
    if (
      run.provider !== options.provider ||
      run.syncType !== options.syncType ||
      (run.season ?? null) !== season ||
      (run.leagueId ?? null) !== leagueId
    ) {
      throw new Error(
        `Sync run "${run.id}" metadata does not match this import ` +
          `(expected ${options.provider}/${options.syncType}/${season ?? "-"}/${leagueId ?? "-"}, ` +
          `got ${run.provider}/${run.syncType}/${run.season ?? "-"}/${run.leagueId ?? "-"})`,
      );
    }
  } else if (options.resume) {
    run = await store.getLatestResumableRun({
      provider: options.provider,
      syncType: options.syncType,
      season,
      leagueId,
    });
  }

  if (!run) {
    run = await store.createRun({
      provider: options.provider,
      syncType: options.syncType,
      season,
      leagueId,
      status: "running",
    });
  }

  const existingItems = await store.getRunItems(run.id);
  const existingKeys = new Set(existingItems.map((item) => item.itemKey));
  const missingPlans = options.batches
    .filter((batch) => !existingKeys.has(batch.itemKey))
    .map((batch) => ({
      sequence: batch.sequence,
      itemKey: batch.itemKey,
      entityType: batch.entityType,
      leagueId: batch.leagueId ?? null,
      rangeStart: batch.rangeStart ?? null,
      rangeEnd: batch.rangeEnd ?? null,
      entityIds: batch.entityIds,
      itemCount: batch.items.length,
    }));

  if (missingPlans.length > 0) {
    await store.createRunItems(run.id, missingPlans);
  }

  let items = await store.getRunItems(run.id);
  let itemByKey = new Map(items.map((item) => [item.itemKey, item]));
  const summaries: Array<SyncBatchRunSummary<T>> = [];
  let executedBatches = 0;
  let skippedBatches = 0;

  for (const batch of options.batches) {
    let item = itemByKey.get(batch.itemKey);
    if (!item) {
      throw new Error(`Sync run item "${batch.itemKey}" was not created`);
    }

    if (item.status === "completed") {
      summaries.push({
        batch,
        executed: false,
        skipped: true,
        verified: false,
        result: item.result,
      });
      skippedBatches += 1;
      continue;
    }

    let verified = false;

    if (item.status === "commit_unknown" || item.status === "running") {
      let verification: SyncBatchVerification = "unknown";
      try {
        verification = await options.executor.verify(batch);
      } catch {
        verification = "unknown";
      }

      if (verification === "persisted") {
        const completed =
          (await store.markItemCompletedAfterVerification(run.id, batch.itemKey, {
            verified: true,
            recoveredFrom: item.status,
          })) ?? item;
        item = completed;
        itemByKey.set(item.itemKey, item);
        summaries.push({
          batch,
          executed: false,
          skipped: true,
          verified: true,
          result: item.result,
        });
        skippedBatches += 1;
        continue;
      }

      if (verification === "unknown") {
        try {
          const updated = await store.markItemCommitUnknown(
            run.id,
            batch.itemKey,
            item.errorMessage ?? "Batch state could not be verified after an incomplete attempt",
          );
          if (updated) itemByKey.set(updated.itemKey, updated);
        } catch {
          // Keep the original failure; the item stays non-completed and is
          // still unsafe to retry automatically.
        }
        await safeFinalize(store, run.id);
        throw new CommitOutcomeUnknownError(
          new Error(`Sync batch "${batch.itemKey}" has an unknown COMMIT outcome`),
        );
      }

      // Verification confirmed the previous attempt was not persisted. A
      // resumed run may safely process the idempotent batch again.
      const running = await store.markItemRunning(run.id, batch.itemKey);
      if (running) {
        item = running;
        itemByKey.set(item.itemKey, item);
      }
    } else {
      const running = await store.markItemRunning(run.id, batch.itemKey);
      if (running) {
        item = running;
        itemByKey.set(item.itemKey, item);
      }
    }

    try {
      const execution = await withTransaction(async (db) => {
        const outcome = await options.executor.execute(batch, db);
        const succeeded = normalizeSucceeded(outcome.succeeded, batch.items.length);

        const checkpoint = await db.query<{ id: string | number }>(
          `UPDATE sync_run_items
           SET status = 'completed',
               succeeded_count = $3,
               failed_count = 0,
               finished_at = NOW(),
               error_message = NULL,
               result = $4::jsonb,
               updated_at = NOW()
           WHERE run_id = $1 AND item_key = $2 AND status <> 'completed'
           RETURNING id`,
          [run.id, batch.itemKey, succeeded, resultJson(outcome.result)],
        );
        if (!checkpoint.rows || checkpoint.rows.length === 0) {
          throw new Error(`Checkpoint update failed for sync batch "${batch.itemKey}"`);
        }

        const runUpdate = await db.query<{ id: string }>(
          `UPDATE sync_runs
           SET processed_count = processed_count + $2,
               succeeded_count = succeeded_count + $2,
               updated_at = NOW()
           WHERE id = $1
           RETURNING id`,
          [run.id, succeeded],
        );
        if (!runUpdate.rows || runUpdate.rows.length === 0) {
          throw new Error(`Sync run update failed for batch "${batch.itemKey}"`);
        }

        return { succeeded, result: outcome.result ?? null };
      }, dbPool);

      item = {
        ...item,
        status: "completed",
        succeededCount: execution.succeeded,
        failedCount: 0,
        result: execution.result,
        finishedAt: new Date().toISOString(),
      };
      itemByKey.set(item.itemKey, item);
      summaries.push({
        batch,
        executed: true,
        skipped: false,
        verified,
        result: execution.result,
      });
      executedBatches += 1;
    } catch (error) {
      if (error instanceof CommitOutcomeUnknownError) {
        let verification: SyncBatchVerification = "unknown";
        try {
          verification = await options.executor.verify(batch);
        } catch {
          verification = "unknown";
        }

        if (verification === "persisted") {
          const completed =
            (await store.markItemCompletedAfterVerification(run.id, batch.itemKey, {
              verified: true,
              afterCommitUnknown: true,
            })) ?? item;
          item = completed;
          itemByKey.set(item.itemKey, item);
          summaries.push({
            batch,
            executed: true,
            skipped: false,
            verified: true,
            result: item.result,
          });
          executedBatches += 1;
          continue;
        }

        try {
          const updated = await store.markItemCommitUnknown(
            run.id,
            batch.itemKey,
            errorMessage(error.cause ?? error),
          );
          if (updated) itemByKey.set(updated.itemKey, updated);
        } catch {
          // Preserve the original CommitOutcomeUnknownError even if recording
          // the marker fails.
        }
        await safeFinalize(store, run.id);
        throw error;
      }

      try {
        const failed = await store.markItemFailed(run.id, batch.itemKey, errorMessage(error));
        if (failed) itemByKey.set(failed.itemKey, failed);
      } catch {
        // The original batch error is more important than a secondary marker
        // failure; the non-completed item will be verified on resume.
      }
      await safeFinalize(store, run.id);
      throw error;
    }
  }

  const finalRun = (await store.finalizeRun(run.id)) ?? (await store.getRun(run.id));
  if (!finalRun) throw new Error(`Failed to finalize sync run "${run.id}"`);
  items = await store.getRunItems(run.id);

  return {
    run: finalRun,
    items,
    summaries,
    executedBatches,
    skippedBatches,
  };
}
