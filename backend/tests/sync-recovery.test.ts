import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import type { PoolClient } from "pg";
import { CommitOutcomeUnknownError, type TransactionPool } from "../src/db/transaction";
import {
  buildSyncBatches,
  runSyncBatches,
  type SyncBatch,
  type SyncBatchExecutor,
  type SyncBatchVerification,
} from "../src/services/syncBatchRunner";
import type {
  SyncRunCheckpoint,
  SyncRunFilters,
  SyncRunItemPlan,
  SyncRunItemRecord,
  SyncRunRecord,
  SyncRunStore,
} from "../src/services/syncRunService";
import { isRetryableSeedError } from "../database/seedRetry";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

class MemorySyncRunStore implements SyncRunStore {
  runs = new Map<string, SyncRunRecord>();
  items: SyncRunItemRecord[] = [];
  private nextItemId = 1;
  private nextRunId = 1;

  snapshot(): { runs: Map<string, SyncRunRecord>; items: SyncRunItemRecord[]; nextItemId: number; nextRunId: number } {
    return {
      runs: new Map([...this.runs.entries()].map(([key, value]) => [key, clone(value)])),
      items: clone(this.items),
      nextItemId: this.nextItemId,
      nextRunId: this.nextRunId,
    };
  }

  restore(snapshot: ReturnType<MemorySyncRunStore["snapshot"]>): void {
    this.runs = new Map([...snapshot.runs.entries()].map(([key, value]) => [key, clone(value)]));
    this.items = clone(snapshot.items);
    this.nextItemId = snapshot.nextItemId;
    this.nextRunId = snapshot.nextRunId;
  }

  private now(): string {
    return new Date().toISOString();
  }

  async createRun(input: {
    id?: string;
    provider: string;
    syncType: string;
    season?: string | null;
    leagueId?: string | null;
    status?: SyncRunRecord["status"];
  }): Promise<SyncRunRecord> {
    const id = input.id ?? `run-${this.nextRunId++}`;
    const now = this.now();
    const run: SyncRunRecord = {
      id,
      provider: input.provider,
      syncType: input.syncType,
      season: input.season ?? null,
      leagueId: input.leagueId ?? null,
      status: input.status ?? "running",
      processedCount: 0,
      succeededCount: 0,
      failedCount: 0,
      errorMessage: null,
      startedAt: now,
      finishedAt: null,
      updatedAt: now,
    };
    this.runs.set(id, run);
    return clone(run);
  }

  async getRun(runId: string): Promise<SyncRunRecord | null> {
    const run = this.runs.get(runId);
    return run ? clone(run) : null;
  }

  async listRuns(filters: SyncRunFilters = {}): Promise<SyncRunRecord[]> {
    const list = [...this.runs.values()].filter((run) => {
      if (filters.provider && run.provider !== filters.provider) return false;
      if (filters.syncType && run.syncType !== filters.syncType) return false;
      if (filters.season !== undefined && run.season !== filters.season) return false;
      if (filters.leagueId !== undefined && run.leagueId !== filters.leagueId) return false;
      if (filters.statuses?.length && !filters.statuses.includes(run.status)) return false;
      return true;
    });
    return list.slice(0, filters.limit ?? 50).map(clone);
  }

  async getLatestResumableRun(filters: {
    provider: string;
    syncType: string;
    season?: string | null;
    leagueId?: string | null;
  }): Promise<SyncRunRecord | null> {
    const resumable = ["pending", "running", "failed", "completed_with_errors", "commit_unknown"];
    const list = [...this.runs.values()].filter(
      (run) =>
        run.provider === filters.provider &&
        run.syncType === filters.syncType &&
        run.season === (filters.season ?? null) &&
        run.leagueId === (filters.leagueId ?? null) &&
        resumable.includes(run.status),
    );
    return list.length ? clone(list[list.length - 1]) : null;
  }

  async createRunItems(runId: string, plans: SyncRunItemPlan[]): Promise<SyncRunItemRecord[]> {
    for (const plan of plans) {
      if (this.items.some((item) => item.runId === runId && item.itemKey === plan.itemKey)) continue;
      const now = this.now();
      this.items.push({
        id: String(this.nextItemId++),
        runId,
        sequence: plan.sequence,
        itemKey: plan.itemKey,
        entityType: plan.entityType,
        leagueId: plan.leagueId ?? null,
        rangeStart: plan.rangeStart ?? null,
        rangeEnd: plan.rangeEnd ?? null,
        entityIds: [...plan.entityIds],
        status: "pending",
        itemCount: plan.itemCount,
        succeededCount: 0,
        failedCount: 0,
        attemptCount: 0,
        result: null,
        errorMessage: null,
        startedAt: null,
        finishedAt: null,
        updatedAt: now,
      });
    }
    return this.getRunItems(runId);
  }

  async getRunItems(runId: string): Promise<SyncRunItemRecord[]> {
    return this.items
      .filter((item) => item.runId === runId)
      .sort((a, b) => a.sequence - b.sequence)
      .map(clone);
  }

  async getRunItem(runId: string, itemKey: string): Promise<SyncRunItemRecord | null> {
    const item = this.items.find((entry) => entry.runId === runId && entry.itemKey === itemKey);
    return item ? clone(item) : null;
  }

  async markItemRunning(runId: string, itemKey: string): Promise<SyncRunItemRecord | null> {
    const item = this.items.find((entry) => entry.runId === runId && entry.itemKey === itemKey);
    if (!item || item.status === "completed") return null;
    item.status = "running";
    item.attemptCount += 1;
    item.startedAt ??= this.now();
    item.finishedAt = null;
    item.errorMessage = null;
    item.updatedAt = this.now();
    return clone(item);
  }

  async markItemFailed(runId: string, itemKey: string, errorMessage: string, result?: unknown) {
    const item = this.items.find((entry) => entry.runId === runId && entry.itemKey === itemKey);
    if (!item || item.status === "completed") return null;
    item.status = "failed";
    item.failedCount = item.itemCount;
    item.succeededCount = 0;
    item.finishedAt = this.now();
    item.errorMessage = errorMessage;
    item.result = result ?? item.result;
    item.updatedAt = this.now();
    return clone(item);
  }

  async markItemCommitUnknown(runId: string, itemKey: string, errorMessage: string, result?: unknown) {
    const item = this.items.find((entry) => entry.runId === runId && entry.itemKey === itemKey);
    if (!item || item.status === "completed") return null;
    item.status = "commit_unknown";
    item.failedCount = item.itemCount;
    item.succeededCount = 0;
    item.finishedAt = this.now();
    item.errorMessage = errorMessage;
    item.result = result ?? item.result;
    item.updatedAt = this.now();
    return clone(item);
  }

  async markItemCompletedAfterVerification(runId: string, itemKey: string, result?: unknown) {
    const item = this.items.find((entry) => entry.runId === runId && entry.itemKey === itemKey);
    if (!item) return null;
    if (item.status === "completed") return clone(item);
    item.status = "completed";
    item.succeededCount = item.itemCount;
    item.failedCount = 0;
    item.finishedAt ??= this.now();
    item.errorMessage = null;
    item.result = result ?? item.result;
    item.updatedAt = this.now();
    return clone(item);
  }

  async setRunStatus(runId: string, status: SyncRunRecord["status"], errorMessage: string | null = null) {
    const run = this.runs.get(runId);
    if (!run) return null;
    run.status = status;
    run.errorMessage = errorMessage;
    run.updatedAt = this.now();
    if (["completed", "completed_with_errors", "failed", "commit_unknown"].includes(status)) {
      run.finishedAt ??= this.now();
    }
    return clone(run);
  }

  async finalizeRun(runId: string): Promise<SyncRunRecord | null> {
    const run = this.runs.get(runId);
    if (!run) return null;
    const items = this.items.filter((item) => item.runId === runId);
    const completed = items.filter((item) => item.status === "completed");
    const failed = items.filter((item) => item.status === "failed");
    const unknown = items.filter((item) => item.status === "commit_unknown");
    const open = items.filter((item) => item.status === "pending" || item.status === "running");
    run.processedCount =
      completed.reduce((sum, item) => sum + item.succeededCount, 0) +
      failed.reduce((sum, item) => sum + item.failedCount, 0) +
      unknown.reduce((sum, item) => sum + item.failedCount, 0);
    run.succeededCount = completed.reduce((sum, item) => sum + item.succeededCount, 0);
    run.failedCount =
      failed.reduce((sum, item) => sum + item.failedCount, 0) +
      unknown.reduce((sum, item) => sum + item.failedCount, 0);
    run.status =
      unknown.length > 0
        ? "commit_unknown"
        : failed.length > 0 || open.length > 0
          ? "failed"
          : "completed";
    run.finishedAt = open.length === 0 ? (run.finishedAt ?? this.now()) : null;
    run.updatedAt = this.now();
    return clone(run);
  }

  async getCheckpoint(runId: string): Promise<SyncRunCheckpoint | null> {
    const items = this.items.filter((item) => item.runId === runId);
    const completed = items.filter((item) => item.status === "completed");
    const last = completed.sort((a, b) => b.sequence - a.sequence)[0];
    return {
      runId,
      totalBatches: items.length,
      completedBatches: completed.length,
      failedBatches: items.filter((item) => item.status === "failed").length,
      unknownBatches: items.filter((item) => item.status === "commit_unknown").length,
      lastCompletedSequence: last?.sequence ?? null,
      lastCompletedItemKey: last?.itemKey ?? null,
    };
  }
}

type CommitMode = "ok" | "unknown_committed" | "unknown_rolled_back";

class FakeBatchClient extends EventEmitter {
  readonly queries: string[] = [];
  readonly releaseCalls: Array<Error | boolean | undefined> = [];
  private snapshot: ReturnType<MemorySyncRunStore["snapshot"]> | null = null;
  private dataSnapshot: string[] | null = null;

  constructor(
    private readonly store: MemorySyncRunStore,
    private readonly state: { data: string[] },
    private readonly pool: FakeBatchPool,
  ) {
    super();
  }

  private restoreSnapshot(): void {
    if (!this.snapshot) return;
    this.store.restore(this.snapshot);
    if (this.dataSnapshot) {
      this.state.data.splice(0, this.state.data.length, ...this.dataSnapshot);
    }
    this.snapshot = null;
    this.dataSnapshot = null;
  }

  async query(text: string, values: unknown[] = []): Promise<{ rows: unknown[]; rowCount: number }> {
    const sql = text.replace(/\s+/g, " ").trim();
    this.queries.push(sql);

    if (sql === "BEGIN") {
      this.snapshot = this.store.snapshot();
      this.dataSnapshot = [...this.state.data];
      return { rows: [], rowCount: 0 };
    }
    if (sql === "COMMIT") {
      const mode = this.pool.nextCommitMode();
      if (mode === "ok") {
        this.snapshot = null;
        this.dataSnapshot = null;
        return { rows: [], rowCount: 0 };
      }
      const error = makeEconnreset();
      if (mode === "unknown_committed") {
        this.snapshot = null;
        this.dataSnapshot = null;
      } else {
        this.restoreSnapshot();
      }
      throw error;
    }
    if (sql === "ROLLBACK") {
      this.restoreSnapshot();
      return { rows: [], rowCount: 0 };
    }

    if (/^UPDATE sync_run_items SET status = 'completed'/.test(sql)) {
      if (this.pool.failCheckpointOnce) {
        this.pool.failCheckpointOnce = false;
        throw new Error("simulated checkpoint write failure");
      }
      const [runId, itemKey, succeeded, resultJson] = values as [string, string, number, string];
      const item = this.store.items.find((entry) => entry.runId === runId && entry.itemKey === itemKey);
      if (!item || item.status === "completed") return { rows: [], rowCount: 0 };
      item.status = "completed";
      item.succeededCount = succeeded;
      item.failedCount = 0;
      item.finishedAt = new Date().toISOString();
      item.result = resultJson ? (JSON.parse(resultJson) as unknown) : null;
      item.updatedAt = item.finishedAt;
      return { rows: [{ id: item.id }], rowCount: 1 };
    }

    if (/^UPDATE sync_runs SET processed_count = processed_count \+/.test(sql)) {
      const [runId, succeeded] = values as [string, number];
      const run = this.store.runs.get(runId);
      if (!run) return { rows: [], rowCount: 0 };
      run.processedCount += succeeded;
      run.succeededCount += succeeded;
      run.updatedAt = new Date().toISOString();
      return { rows: [{ id: run.id }], rowCount: 1 };
    }

    throw new Error(`Unexpected SQL in fake batch client: ${sql}`);
  }

  release(error?: Error | boolean): void {
    this.releaseCalls.push(error);
  }
}

class FakeBatchPool implements TransactionPool {
  readonly clients: FakeBatchClient[] = [];
  private commitModes: CommitMode[] = [];
  failCheckpointOnce = false;

  constructor(
    private readonly store: MemorySyncRunStore,
    private readonly state: { data: string[] },
  ) {}

  queueCommitModes(...modes: CommitMode[]): void {
    this.commitModes.push(...modes);
  }

  nextCommitMode(): CommitMode {
    return this.commitModes.shift() ?? "ok";
  }

  async connect(): Promise<PoolClient> {
    const client = new FakeBatchClient(this.store, this.state, this);
    this.clients.push(client);
    return client as unknown as PoolClient;
  }
}

function makeEconnreset(): NodeJS.ErrnoException {
  const error = new Error("read ECONNRESET") as NodeJS.ErrnoException;
  error.code = "ECONNRESET";
  return error;
}

function makeExecutor(
  state: { data: string[] },
  options: { failOn?: (item: string) => boolean; verifyResult?: SyncBatchVerification } = {},
) {
  let executeCalls = 0;
  const executor: SyncBatchExecutor<string> = {
    execute: async (batch) => {
      executeCalls += 1;
      for (const item of batch.items) {
        if (!state.data.includes(item)) state.data.push(item);
        if (options.failOn?.(item)) throw new Error(`simulated failure on ${item}`);
      }
      return { succeeded: batch.items.length, result: { items: batch.items } };
    },
    verify: async (batch): Promise<SyncBatchVerification> => {
      if (options.verifyResult) return options.verifyResult;
      return batch.items.every((item) => state.data.includes(item)) ? "persisted" : "not_persisted";
    },
  };
  return { executor, executeCalls: () => executeCalls };
}

function batchesFor(items: string[], batchSize: number): Array<SyncBatch<string>> {
  return buildSyncBatches({
    items,
    batchSize,
    entityType: "test-items",
    entityId: (item) => item,
  });
}

function baseOptions(
  store: MemorySyncRunStore,
  state: { data: string[] },
  batches: Array<SyncBatch<string>>,
  executor: SyncBatchExecutor<string>,
  pool: FakeBatchPool,
) {
  return {
    provider: "test-provider",
    syncType: "fixtures",
    season: "2026/27",
    leagueId: "premier-league",
    batches,
    executor,
    store,
    dbPool: pool,
  };
}

test("runSyncBatches commits several batches and checkpoints every batch", async () => {
  const store = new MemorySyncRunStore();
  const state = { data: [] as string[] };
  const pool = new FakeBatchPool(store, state);
  const { executor } = makeExecutor(state);
  const batches = batchesFor(["a", "b", "c", "d", "e"], 2);

  const result = await runSyncBatches(baseOptions(store, state, batches, executor, pool));

  assert.equal(result.run.status, "completed");
  assert.equal(result.run.succeededCount, 5);
  assert.equal(result.executedBatches, 3);
  assert.equal(result.skippedBatches, 0);
  assert.deepEqual(state.data.sort(), ["a", "b", "c", "d", "e"]);
  assert.equal(result.items.length, 3);
  assert.ok(result.items.every((item) => item.status === "completed"));
  assert.equal(pool.clients.length, 3);
  for (const client of pool.clients) {
    assert.equal(client.queries[0], "BEGIN");
    assert.ok(client.queries.some((sql) => sql.startsWith("UPDATE sync_run_items SET status = 'completed'")));
    assert.ok(client.queries.some((sql) => sql.startsWith("UPDATE sync_runs SET processed_count")));
    assert.equal(client.queries[client.queries.length - 1], "COMMIT");
  }
  const checkpoint = await store.getCheckpoint(result.run.id);
  assert.equal(checkpoint?.completedBatches, 3);
  assert.equal(checkpoint?.lastCompletedSequence, 3);
});

test("a failed batch rolls back, keeps previous checkpoints, and resume continues without duplicates", async () => {
  const store = new MemorySyncRunStore();
  const state = { data: [] as string[] };
  const pool = new FakeBatchPool(store, state);
  let failOnce = true;
  const failOn = (item: string) => item === "c" && failOnce;
  const { executor, executeCalls } = makeExecutor(state, {
    failOn: (item) => {
      const shouldFail = failOn(item);
      if (shouldFail) failOnce = false;
      return shouldFail;
    },
  });
  const batches = batchesFor(["a", "b", "c", "d", "e"], 2);

  await assert.rejects(
    runSyncBatches(baseOptions(store, state, batches, executor, pool)),
    /simulated failure on c/,
  );

  assert.deepEqual(state.data, ["a", "b"]);
  let runs = await store.listRuns({ provider: "test-provider" });
  assert.equal(runs.length, 1);
  const runId = runs[0].id;
  assert.equal(runs[0].status, "failed");
  assert.equal(runs[0].succeededCount, 2);
  assert.equal(runs[0].failedCount, 2);
  let items = await store.getRunItems(runId);
  assert.deepEqual(items.map((item) => item.status), ["completed", "failed", "pending"]);
  let checkpoint = await store.getCheckpoint(runId);
  assert.equal(checkpoint?.completedBatches, 1);
  assert.equal(checkpoint?.lastCompletedSequence, 1);

  const resumed = await runSyncBatches({
    ...baseOptions(store, state, batches, executor, pool),
    runId,
  });

  assert.equal(resumed.executedBatches, 2);
  assert.equal(resumed.skippedBatches, 1);
  assert.equal(resumed.run.status, "completed");
  assert.deepEqual(state.data.sort(), ["a", "b", "c", "d", "e"]);
  assert.equal(executeCalls(), 4); // a/b once, failed c attempt, then resumed c and d/e
  items = await store.getRunItems(runId);
  assert.ok(items.every((item) => item.status === "completed"));
  checkpoint = await store.getCheckpoint(runId);
  assert.equal(checkpoint?.completedBatches, 3);
  assert.equal(checkpoint?.lastCompletedSequence, 3);
});

test("re-running skips completed batches and a new run remains duplicate-safe with idempotent work", async () => {
  const store = new MemorySyncRunStore();
  const state = { data: [] as string[] };
  const pool = new FakeBatchPool(store, state);
  const { executor, executeCalls } = makeExecutor(state);
  const batches = batchesFor(["a", "b", "c"], 2);

  const first = await runSyncBatches(baseOptions(store, state, batches, executor, pool));
  assert.equal(first.executedBatches, 2);
  assert.equal(executeCalls(), 2);

  const resumed = await runSyncBatches({
    ...baseOptions(store, state, batches, executor, pool),
    runId: first.run.id,
  });
  assert.equal(resumed.executedBatches, 0);
  assert.equal(resumed.skippedBatches, 2);
  assert.equal(executeCalls(), 2);
  assert.equal(state.data.length, 3);

  const rerun = await runSyncBatches(baseOptions(store, state, batches, executor, pool));
  assert.notEqual(rerun.run.id, first.run.id);
  assert.equal(rerun.run.status, "completed");
  assert.equal(executeCalls(), 4);
  assert.equal(state.data.length, 3);
  assert.equal((await store.listRuns({ provider: "test-provider" })).length, 2);
});

test("COMMIT outcome unknown is verified and recovered when the batch actually committed", async () => {
  const store = new MemorySyncRunStore();
  const state = { data: [] as string[] };
  const pool = new FakeBatchPool(store, state);
  pool.queueCommitModes("unknown_committed", "ok");
  const { executor, executeCalls } = makeExecutor(state);
  const batches = batchesFor(["a", "b", "c", "d"], 2);

  const result = await runSyncBatches(baseOptions(store, state, batches, executor, pool));

  assert.equal(result.run.status, "completed");
  assert.equal(result.executedBatches, 2);
  assert.equal(executeCalls(), 2);
  assert.deepEqual(state.data.sort(), ["a", "b", "c", "d"]);
  assert.equal(result.summaries[0].verified, true);
  assert.equal(pool.clients[0].queries.includes("ROLLBACK"), false);
  assert.ok(pool.clients[0].releaseCalls[0] instanceof Error);
});

test("COMMIT outcome unknown with rolled-back data is not retried automatically and can be resumed after verification", async () => {
  const store = new MemorySyncRunStore();
  const state = { data: [] as string[] };
  const pool = new FakeBatchPool(store, state);
  pool.queueCommitModes("unknown_rolled_back");
  const { executor, executeCalls } = makeExecutor(state);
  const batches = batchesFor(["a"], 1);

  await assert.rejects(
    runSyncBatches(baseOptions(store, state, batches, executor, pool)),
    (error: unknown) => error instanceof CommitOutcomeUnknownError,
  );

  assert.equal(executeCalls(), 1, "unknown commit batch must not be retried automatically");
  assert.deepEqual(state.data, []);
  const runs = await store.listRuns({ provider: "test-provider" });
  assert.equal(runs[0].status, "commit_unknown");
  const items = await store.getRunItems(runs[0].id);
  assert.equal(items[0].status, "commit_unknown");

  const resumed = await runSyncBatches({
    ...baseOptions(store, state, batches, executor, pool),
    runId: runs[0].id,
  });
  assert.equal(resumed.run.status, "completed");
  assert.deepEqual(state.data, ["a"]);
  assert.equal(executeCalls(), 2);
  const finalItem = await store.getRunItem(runs[0].id, batches[0].itemKey);
  assert.equal(finalItem?.status, "completed");
});

test("an unknown verification result keeps the batch uncommitted and halts", async () => {
  const store = new MemorySyncRunStore();
  const state = { data: [] as string[] };
  const pool = new FakeBatchPool(store, state);
  pool.queueCommitModes("unknown_rolled_back");
  const { executor, executeCalls } = makeExecutor(state, { verifyResult: "unknown" });
  const batches = batchesFor(["a"], 1);

  await assert.rejects(
    runSyncBatches(baseOptions(store, state, batches, executor, pool)),
    (error: unknown) => error instanceof CommitOutcomeUnknownError,
  );

  assert.equal(executeCalls(), 1);
  const runs = await store.listRuns({ provider: "test-provider" });
  assert.equal(runs[0].status, "commit_unknown");
  assert.equal((await store.getRunItems(runs[0].id))[0].status, "commit_unknown");
});

test("a checkpoint write failure rolls back the data transaction and can be resumed", async () => {
  const store = new MemorySyncRunStore();
  const state = { data: [] as string[] };
  const pool = new FakeBatchPool(store, state);
  pool.failCheckpointOnce = true;
  const { executor } = makeExecutor(state);
  const batches = batchesFor(["a", "b"], 2);

  await assert.rejects(
    runSyncBatches(baseOptions(store, state, batches, executor, pool)),
    /simulated checkpoint write failure/,
  );

  assert.deepEqual(state.data, [], "data must roll back with a failed checkpoint update");
  const runs = await store.listRuns({ provider: "test-provider" });
  assert.equal(runs[0].status, "failed");
  const items = await store.getRunItems(runs[0].id);
  assert.equal(items[0].status, "failed");
  assert.equal(items[0].succeededCount, 0);

  const resumed = await runSyncBatches({
    ...baseOptions(store, state, batches, executor, pool),
    runId: runs[0].id,
  });
  assert.equal(resumed.run.status, "completed");
  assert.deepEqual(state.data.sort(), ["a", "b"]);
});

test("an empty import creates a completed run with zero counts and no transactions", async () => {
  const store = new MemorySyncRunStore();
  const state = { data: [] as string[] };
  const pool = new FakeBatchPool(store, state);
  const { executor, executeCalls } = makeExecutor(state);

  const result = await runSyncBatches(baseOptions(store, state, [], executor, pool));

  assert.equal(result.run.status, "completed");
  assert.equal(result.run.processedCount, 0);
  assert.equal(result.run.succeededCount, 0);
  assert.equal(result.run.failedCount, 0);
  assert.equal(result.items.length, 0);
  assert.equal(result.executedBatches, 0);
  assert.equal(result.skippedBatches, 0);
  assert.equal(executeCalls(), 0);
  assert.equal(pool.clients.length, 0);
  const checkpoint = await store.getCheckpoint(result.run.id);
  assert.equal(checkpoint?.totalBatches, 0);
  assert.equal(checkpoint?.lastCompletedSequence, null);
});

test("resume:true finds and continues the latest incomplete run", async () => {
  const store = new MemorySyncRunStore();
  const state = { data: [] as string[] };
  const pool = new FakeBatchPool(store, state);
  let failOnce = true;
  const { executor } = makeExecutor(state, {
    failOn: (item) => item === "c" && failOnce,
  });
  const batches = batchesFor(["a", "b", "c"], 2);

  // Fail on batch 2, then switch the failure flag off after the first attempt.
  const wrapBatchFailure = executor;
  const originalExecute = wrapBatchFailure.execute;
  wrapBatchFailure.execute = async (batch, db) => {
    const shouldFail = failOnce && batch.sequence === 2;
    if (shouldFail) failOnce = false;
    if (shouldFail) throw new Error("simulated batch 2 failure");
    return originalExecute(batch, db);
  };

  await assert.rejects(
    runSyncBatches(baseOptions(store, state, batches, executor, pool)),
    /simulated batch 2 failure/,
  );
  const failedRun = (await store.listRuns({ provider: "test-provider" }))[0];
  assert.equal(failedRun.status, "failed");

  const resumed = await runSyncBatches({
    ...baseOptions(store, state, batches, executor, pool),
    resume: true,
  });
  assert.equal(resumed.run.id, failedRun.id);
  assert.equal(resumed.skippedBatches, 1);
  assert.equal(resumed.executedBatches, 1);
  assert.equal(resumed.run.status, "completed");
  assert.deepEqual(state.data.sort(), ["a", "b", "c"]);
});

test("resuming a run with mismatched metadata is rejected", async () => {
  const store = new MemorySyncRunStore();
  const state = { data: [] as string[] };
  const pool = new FakeBatchPool(store, state);
  const { executor } = makeExecutor(state);
  const batches = batchesFor(["a"], 1);
  const first = await runSyncBatches(baseOptions(store, state, batches, executor, pool));

  await assert.rejects(
    runSyncBatches({
      ...baseOptions(store, state, batches, executor, pool),
      season: "2025/26",
      runId: first.run.id,
    }),
    /metadata does not match/,
  );
});

test("seed retry policy never retries an unknown COMMIT outcome", () => {
  const econnreset = Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" });
  const unknown = new CommitOutcomeUnknownError(econnreset);
  const sqlError = Object.assign(new Error("constraint violation"), { code: "23505" });

  assert.equal(isRetryableSeedError(econnreset), true);
  assert.equal(isRetryableSeedError(unknown), false);
  assert.equal(isRetryableSeedError({ code: "COMMIT_OUTCOME_UNKNOWN" }), false);
  assert.equal(isRetryableSeedError(sqlError), false);
  assert.equal(isRetryableSeedError(new Error("plain error")), false);
});
