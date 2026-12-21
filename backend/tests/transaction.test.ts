import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import type { PoolClient } from "pg";
import {
  CommitOutcomeUnknownError,
  withTransaction,
  type TransactionPool,
} from "../src/db/transaction";

class FakePoolClient extends EventEmitter {
  readonly queries: string[] = [];
  readonly releaseCalls: Array<Error | boolean | undefined> = [];
  private readonly sqlErrors = new Map<string, Error>();
  private readonly socketErrors = new Map<string, Error>();
  private readonly postSuccessErrors = new Map<string, Error>();

  failWithSqlError(sql: string, error: Error): void {
    this.sqlErrors.set(sql, error);
  }

  failWithSocketError(sql: string, error: Error): void {
    this.socketErrors.set(sql, error);
  }

  emitErrorAfterSuccess(sql: string, error: Error): void {
    this.postSuccessErrors.set(sql, error);
  }

  async query(text: string): Promise<{ rows: unknown[]; rowCount: number }> {
    this.queries.push(text);

    const socketError = this.socketErrors.get(text);
    if (socketError) {
      this.socketErrors.delete(text);
      // Mirror pg's Client._handleErrorEvent: reject the active query and
      // emit the socket error on the Client from the I/O callback.
      return await new Promise((_, reject) => {
        setImmediate(() => {
          reject(socketError);
          this.emit("error", socketError);
        });
      });
    }

    const sqlError = this.sqlErrors.get(text);
    if (sqlError) throw sqlError;

    const postSuccessError = this.postSuccessErrors.get(text);
    if (postSuccessError) {
      this.postSuccessErrors.delete(text);
      this.emit("error", postSuccessError);
    }

    return { rows: [], rowCount: 0 };
  }

  release(error?: Error | boolean): void {
    this.releaseCalls.push(error);
  }
}

function asPoolClient(client: FakePoolClient): PoolClient {
  return client as unknown as PoolClient;
}

function createPool(client: FakePoolClient): TransactionPool {
  return {
    connect: async () => asPoolClient(client),
  };
}

function makeEconnreset(): NodeJS.ErrnoException {
  const error = new Error("read ECONNRESET") as NodeJS.ErrnoException;
  error.code = "ECONNRESET";
  error.syscall = "read";
  return error;
}

test("withTransaction commits a successful transaction and releases the client once", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);

  const result = await withTransaction(async (db) => {
    await db.query("INSERT INTO t VALUES (1)");
    return "committed";
  }, pool);

  assert.equal(result, "committed");
  assert.deepEqual(client.queries, ["BEGIN", "INSERT INTO t VALUES (1)", "COMMIT"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], undefined);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction rolls back ordinary SQL errors on a healthy client", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const sqlError = Object.assign(new Error('duplicate key value violates unique constraint'), {
    code: "23505",
  });
  client.failWithSqlError("INSERT INTO t VALUES (1)", sqlError);

  await assert.rejects(
    withTransaction(async (db) => {
      await db.query("INSERT INTO t VALUES (1)");
      return "unreachable";
    }, pool),
    (error: unknown) => error === sqlError,
  );

  assert.deepEqual(client.queries, ["BEGIN", "INSERT INTO t VALUES (1)", "ROLLBACK"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], undefined);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction handles connection loss during an active query without ROLLBACK", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const resetError = makeEconnreset();
  client.failWithSocketError("INSERT INTO t VALUES (1)", resetError);

  await assert.rejects(
    withTransaction(async (db) => {
      await db.query("INSERT INTO t VALUES (1)");
      return "unreachable";
    }, pool),
    (error: unknown) => error === resetError && (error as NodeJS.ErrnoException).code === "ECONNRESET",
  );

  assert.deepEqual(client.queries, ["BEGIN", "INSERT INTO t VALUES (1)"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], resetError);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction handles an error event on an active PoolClient without unhandled exception", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const resetError = makeEconnreset();

  await assert.rejects(
    withTransaction(async () => {
      await new Promise<void>((resolve) => {
        setImmediate(() => {
          // Without an active client error listener EventEmitter throws here
          // as an unhandled error outside the transaction promise chain.
          client.emit("error", resetError);
          resolve();
        });
      });
      return "unreachable";
    }, pool),
    (error: unknown) => error === resetError,
  );

  assert.deepEqual(client.queries, ["BEGIN"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], resetError);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction releases a poisoned client with the error so pg-pool destroys it", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const resetError = makeEconnreset();
  client.failWithSocketError("UPDATE t SET x = 1", resetError);

  await assert.rejects(
    withTransaction(async (db) => {
      await db.query("UPDATE t SET x = 1");
      return "unreachable";
    }, pool),
    (error: unknown) => error === resetError,
  );

  // release(error) is the pg-pool contract that discards and destroys the client.
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], resetError);
  assert.equal(client.queries.includes("ROLLBACK"), false);
});

test("withTransaction does not release the client more than once after repeated client errors", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const firstError = makeEconnreset();
  const secondError = Object.assign(new Error("write EPIPE"), { code: "EPIPE" });

  await assert.rejects(
    withTransaction(async () => {
      await new Promise<void>((resolve) => {
        setImmediate(() => {
          client.emit("error", firstError);
          client.emit("error", secondError);
          resolve();
        });
      });
      return "unreachable";
    }, pool),
    (error: unknown) => error === firstError,
  );

  assert.deepEqual(client.queries, ["BEGIN"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], firstError);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction preserves the original error when ROLLBACK fails on a dead connection", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const workError = Object.assign(new Error("division by zero"), { code: "22012" });
  const rollbackError = makeEconnreset();
  client.failWithSqlError("SELECT 1 / 0", workError);

  const originalQuery = client.query.bind(client);
  client.query = async (text: string) => {
    if (text === "ROLLBACK") {
      client.queries.push(text);
      return await new Promise((_, reject) => {
        setImmediate(() => {
          reject(rollbackError);
          client.emit("error", rollbackError);
        });
      });
    }
    return await originalQuery(text);
  };

  await assert.rejects(
    withTransaction(async (db) => {
      await db.query("SELECT 1 / 0");
      return "unreachable";
    }, pool),
    (error: unknown) => error === workError,
  );

  assert.deepEqual(client.queries, ["BEGIN", "SELECT 1 / 0", "ROLLBACK"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], rollbackError);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction throws CommitOutcomeUnknownError when ECONNRESET occurs during COMMIT", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const resetError = makeEconnreset();
  client.failWithSocketError("COMMIT", resetError);

  let thrown: unknown;
  await assert.rejects(
    withTransaction(async (db) => {
      await db.query("INSERT INTO t VALUES (1)");
      return "unreachable";
    }, pool),
    (error: unknown) => {
      thrown = error;
      return error instanceof CommitOutcomeUnknownError;
    },
  );

  assert.ok(thrown instanceof CommitOutcomeUnknownError);
  assert.equal((thrown as { cause?: unknown }).cause, resetError);
  assert.equal((thrown as { code?: string }).code, "COMMIT_OUTCOME_UNKNOWN");
  assert.deepEqual(client.queries, ["BEGIN", "INSERT INTO t VALUES (1)", "COMMIT"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], resetError);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction returns result and destroys client when error occurs after confirmed COMMIT", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const resetError = makeEconnreset();
  client.emitErrorAfterSuccess("COMMIT", resetError);

  const result = await withTransaction(async (db) => {
    await db.query("INSERT INTO t VALUES (1)");
    return { ok: true };
  }, pool);

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(client.queries, ["BEGIN", "INSERT INTO t VALUES (1)", "COMMIT"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], resetError);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction preserves work error and destroys client when error occurs after successful ROLLBACK", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const workError = Object.assign(new Error("division by zero"), { code: "22012" });
  const resetError = makeEconnreset();
  client.failWithSqlError("SELECT 1 / 0", workError);
  client.emitErrorAfterSuccess("ROLLBACK", resetError);

  await assert.rejects(
    withTransaction(async (db) => {
      await db.query("SELECT 1 / 0");
      return "unreachable";
    }, pool),
    (error: unknown) => error === workError,
  );

  assert.deepEqual(client.queries, ["BEGIN", "SELECT 1 / 0", "ROLLBACK"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], resetError);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction preserves work error and destroys client when ROLLBACK fails with SQL error", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const workError = Object.assign(new Error("division by zero"), { code: "22012" });
  const rollbackError = Object.assign(new Error("rollback failed"), { code: "XX000" });
  client.failWithSqlError("SELECT 1 / 0", workError);
  client.failWithSqlError("ROLLBACK", rollbackError);

  await assert.rejects(
    withTransaction(async (db) => {
      await db.query("SELECT 1 / 0");
      return "unreachable";
    }, pool),
    (error: unknown) => error === workError,
  );

  assert.deepEqual(client.queries, ["BEGIN", "SELECT 1 / 0", "ROLLBACK"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], rollbackError);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction leaves error events after release to the pool idle listener", async () => {
  const client = new FakePoolClient();
  let idleErrors = 0;
  const originalRelease = client.release.bind(client);
  client.release = (error?: Error | boolean) => {
    originalRelease(error);
    if (error === undefined) {
      client.on("error", () => {
        idleErrors += 1;
      });
    }
  };
  const pool = createPool(client);

  const result = await withTransaction(async (db) => {
    await db.query("SELECT 1");
    return "ok";
  }, pool);

  assert.equal(result, "ok");
  assert.doesNotThrow(() => client.emit("error", makeEconnreset()));
  assert.equal(idleErrors, 1);
  assert.equal(client.releaseCalls.length, 1);
});

test("withTransaction fails before BEGIN when the pool cannot provide a client", async () => {
  const connectError = makeEconnreset();
  let workCalls = 0;
  let connects = 0;
  const pool: TransactionPool = {
    connect: async () => {
      connects += 1;
      throw connectError;
    },
  };

  await assert.rejects(
    withTransaction(async () => {
      workCalls += 1;
      return "unreachable";
    }, pool),
    (error: unknown) => error === connectError,
  );

  assert.equal(connects, 1);
  assert.equal(workCalls, 0);
});

test("withTransaction does not issue ROLLBACK when BEGIN loses the connection", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const resetError = makeEconnreset();
  const originalQuery = client.query.bind(client);
  client.query = async (text: string) => {
    if (text === "BEGIN") {
      client.queries.push(text);
      throw resetError;
    }
    return await originalQuery(text);
  };

  await assert.rejects(
    withTransaction(async () => "unreachable", pool),
    (error: unknown) => error === resetError,
  );

  assert.deepEqual(client.queries, ["BEGIN"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], resetError);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction treats COMMIT rejection without an error event as unknown outcome", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const resetError = makeEconnreset();
  const originalQuery = client.query.bind(client);
  client.query = async (text: string) => {
    if (text === "COMMIT") {
      client.queries.push(text);
      throw resetError;
    }
    return await originalQuery(text);
  };

  let workCalls = 0;
  let thrown: unknown;
  await assert.rejects(
    withTransaction(async (db) => {
      workCalls += 1;
      await db.query("INSERT INTO t VALUES (1)");
      return "unreachable";
    }, pool),
    (error: unknown) => {
      thrown = error;
      return error instanceof CommitOutcomeUnknownError;
    },
  );

  assert.equal(workCalls, 1);
  assert.ok(thrown instanceof CommitOutcomeUnknownError);
  assert.equal((thrown as { cause?: unknown }).cause, resetError);
  assert.deepEqual(client.queries, ["BEGIN", "INSERT INTO t VALUES (1)", "COMMIT"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], resetError);
  assert.equal(client.listenerCount("error"), 0);
});

test("withTransaction recognizes a connection-terminated message during COMMIT", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const terminatedError = new Error("Connection terminated unexpectedly");
  const originalQuery = client.query.bind(client);
  client.query = async (text: string) => {
    if (text === "COMMIT") {
      client.queries.push(text);
      throw terminatedError;
    }
    return await originalQuery(text);
  };

  await assert.rejects(
    withTransaction(async (db) => {
      await db.query("SELECT 1");
      return "unreachable";
    }, pool),
    (error: unknown) => error instanceof CommitOutcomeUnknownError,
  );

  assert.deepEqual(client.queries, ["BEGIN", "SELECT 1", "COMMIT"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], terminatedError);
  assert.equal(client.queries.includes("ROLLBACK"), false);
});

test("withTransaction does not retry work when COMMIT fails with a SQL error", async () => {
  const client = new FakePoolClient();
  const pool = createPool(client);
  const commitError = Object.assign(new Error("could not serialize access"), { code: "40001" });
  client.failWithSqlError("COMMIT", commitError);
  let workCalls = 0;

  await assert.rejects(
    withTransaction(async (db) => {
      workCalls += 1;
      await db.query("INSERT INTO t VALUES (1)");
      return "unreachable";
    }, pool),
    (error: unknown) => error === commitError,
  );

  assert.equal(workCalls, 1);
  assert.deepEqual(client.queries, ["BEGIN", "INSERT INTO t VALUES (1)", "COMMIT", "ROLLBACK"]);
  assert.equal(client.releaseCalls.length, 1);
  assert.equal(client.releaseCalls[0], undefined);
  assert.equal(client.listenerCount("error"), 0);
});

test("the next transaction runs on a fresh client after a poisoned client is discarded", async () => {
  const firstClient = new FakePoolClient();
  const secondClient = new FakePoolClient();
  const firstReset = makeEconnreset();
  firstClient.failWithSocketError("COMMIT", firstReset);
  const clients = [firstClient, secondClient];
  let connectIndex = 0;
  const pool: TransactionPool = {
    connect: async () => {
      const next = clients[connectIndex];
      connectIndex += 1;
      if (!next) throw new Error("pool unexpectedly requested a third client");
      return asPoolClient(next);
    },
  };

  await assert.rejects(
    withTransaction(async (db) => {
      await db.query("INSERT INTO first_tx VALUES (1)");
      return "first";
    }, pool),
    (error: unknown) => error instanceof CommitOutcomeUnknownError,
  );

  const secondResult = await withTransaction(async (db) => {
    await db.query("SELECT 2 AS ok");
    return "second";
  }, pool);

  assert.equal(secondResult, "second");
  assert.equal(connectIndex, 2);
  assert.equal(firstClient.releaseCalls.length, 1);
  assert.equal(firstClient.releaseCalls[0], firstReset);
  assert.equal(secondClient.releaseCalls.length, 1);
  assert.equal(secondClient.releaseCalls[0], undefined);
  assert.deepEqual(secondClient.queries, ["BEGIN", "SELECT 2 AS ok", "COMMIT"]);
});
