import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express, { type RequestHandler, type Router } from "express";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app";
import { errorHandler, notFoundHandler } from "../src/middleware/error";
import { createRequireAuth } from "../src/services/accessToken";
import {
  createDbIdentityDiagnosticsRouter,
  DB_COUNTS_SQL,
  DB_IDENTITY_DIAGNOSTICS_PATH,
  DB_IDENTITY_SQL,
  type DiagnosticQuery,
} from "../src/routes/dbIdentityDiagnostics";

const USER_ID = "123e4567-e89b-12d3-a456-426614174000";
const DIAGNOSTICS_TOKEN_ENV = "DB_IDENTITY_DIAGNOSTICS_TOKEN";
const DIAGNOSTICS_TOKEN_HEADER = "X-DB-Diagnostics-Token";

const IDENTITY_ROW: Record<string, unknown> = {
  database_name: "postgres",
  database_user: "postgres",
  schema_name: "public",
  server_address: "2a05:d018:5b7:f200:2cc3:1093:6c5d:eb7d/128",
  server_port: 5432,
  database_oid: 5,
  server_version: "170012",
  extra_secret: "must-not-be-returned",
};

const COUNTS_ROW: Record<string, unknown> = {
  leagues_count: "6",
  teams_count: "30",
  team_leagues_count: "30",
  matches_count: "22",
  extra_secret: "must-not-be-returned",
};

function makeAuthContext(): { auth: RequestHandler; authorization: string } {
  const jwtSecret = randomBytes(32).toString("hex");
  const auth = createRequireAuth(() => ({ jwtSecret }));
  const accessToken = jwt.sign(
    { sub: USER_ID, exp: Math.floor(Date.now() / 1000) + 300 },
    jwtSecret,
    { algorithm: "HS256" },
  );
  return { auth, authorization: `Bearer ${accessToken}` };
}

async function withDiagnosticsTokenEnv<T>(
  value: string | undefined,
  run: () => Promise<T>,
): Promise<T> {
  const previous = process.env[DIAGNOSTICS_TOKEN_ENV];
  if (value === undefined) delete process.env[DIAGNOSTICS_TOKEN_ENV];
  else process.env[DIAGNOSTICS_TOKEN_ENV] = value;
  try {
    return await run();
  } finally {
    if (previous === undefined) delete process.env[DIAGNOSTICS_TOKEN_ENV];
    else process.env[DIAGNOSTICS_TOKEN_ENV] = previous;
  }
}

async function withRouter(
  router: Router,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use("/diag", router);
  app.use(notFoundHandler);
  app.use(errorHandler);
  const server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections?.();
    });
  }
}

test("diagnostic route rejects requests without Supabase JWT", async () => {
  const server = createServer(createApp());
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  try {
    const response = await fetch(
      `http://127.0.0.1:${port}/api${DB_IDENTITY_DIAGNOSTICS_PATH}`,
      {
        headers: { [DIAGNOSTICS_TOKEN_HEADER]: randomBytes(24).toString("hex") },
      },
    );
    assert.equal(response.status, 401);
    const body = (await response.json()) as { error?: { message?: string } };
    assert.equal(body.error?.message, "Missing access token");
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections?.();
    });
  }
});

test("authenticated request without diagnostic token returns 404 and runs no SQL", async () => {
  const diagnosticsToken = randomBytes(24).toString("hex");
  const { auth, authorization } = makeAuthContext();
  let calls = 0;
  const query: DiagnosticQuery = async () => {
    calls += 1;
    return { rows: [] };
  };

  await withDiagnosticsTokenEnv(diagnosticsToken, async () => {
    const router = createDbIdentityDiagnosticsRouter({ auth, query });
    await withRouter(router, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/diag`, {
        headers: { Authorization: authorization },
      });
      assert.equal(response.status, 404);
      assert.deepEqual(await response.json(), {
        error: { message: "Route not found", statusCode: 404 },
      });
      assert.equal(calls, 0);
    });
  });
});

test("wrong diagnostic token returns 404 and runs no SQL", async () => {
  const diagnosticsToken = randomBytes(24).toString("hex");
  const wrongToken = randomBytes(24).toString("hex");
  assert.notEqual(wrongToken, diagnosticsToken);
  const { auth, authorization } = makeAuthContext();
  let calls = 0;
  const query: DiagnosticQuery = async () => {
    calls += 1;
    return { rows: [] };
  };

  await withDiagnosticsTokenEnv(diagnosticsToken, async () => {
    const router = createDbIdentityDiagnosticsRouter({ auth, query });
    await withRouter(router, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/diag`, {
        headers: {
          Authorization: authorization,
          [DIAGNOSTICS_TOKEN_HEADER]: wrongToken,
        },
      });
      assert.equal(response.status, 404);
      assert.deepEqual(await response.json(), {
        error: { message: "Route not found", statusCode: 404 },
      });
      assert.equal(calls, 0);
    });
  });
});

test("missing or invalid diagnostic env variable returns 404 and runs no SQL", async () => {
  const diagnosticsToken = randomBytes(24).toString("hex");
  const { auth, authorization } = makeAuthContext();
  let calls = 0;
  const query: DiagnosticQuery = async () => {
    calls += 1;
    return { rows: [] };
  };

  for (const envValue of [undefined, "", "   "]) {
    await withDiagnosticsTokenEnv(envValue, async () => {
      const router = createDbIdentityDiagnosticsRouter({ auth, query });
      await withRouter(router, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/diag`, {
          headers: {
            Authorization: authorization,
            [DIAGNOSTICS_TOKEN_HEADER]: diagnosticsToken,
          },
        });
        assert.equal(response.status, 404);
        assert.deepEqual(await response.json(), {
          error: { message: "Route not found", statusCode: 404 },
        });
      });
    });
  }
  assert.equal(calls, 0);
});

test("valid JWT and diagnostic token returns only the expected identity and count fields", async () => {
  const diagnosticsToken = randomBytes(24).toString("hex");
  const { auth, authorization } = makeAuthContext();
  const executed: string[] = [];
  const query: DiagnosticQuery = async (sql) => {
    executed.push(sql);
    if (sql === DB_IDENTITY_SQL) return { rows: [IDENTITY_ROW] };
    if (sql === DB_COUNTS_SQL) return { rows: [COUNTS_ROW] };
    throw new Error("Unexpected SQL");
  };

  await withDiagnosticsTokenEnv(diagnosticsToken, async () => {
    const router = createDbIdentityDiagnosticsRouter({ auth, query });
    await withRouter(router, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/diag`, {
        headers: {
          Authorization: authorization,
          [DIAGNOSTICS_TOKEN_HEADER]: diagnosticsToken,
        },
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      const body = (await response.json()) as Record<string, unknown>;
      assert.deepEqual(body, {
        data: {
          identity: {
            database_name: "postgres",
            database_user: "postgres",
            schema_name: "public",
            server_address: "2a05:d018:5b7:f200:2cc3:1093:6c5d:eb7d/128",
            server_port: 5432,
            database_oid: 5,
            server_version: "170012",
          },
          counts: {
            leagues_count: "6",
            teams_count: "30",
            team_leagues_count: "30",
            matches_count: "22",
          },
        },
      });
      const text = JSON.stringify(body);
      assert.equal(text.includes("extra_secret"), false);
      assert.equal(text.includes(diagnosticsToken), false);
      assert.equal(text.includes(authorization), false);
      assert.deepEqual(executed, [DB_IDENTITY_SQL, DB_COUNTS_SQL]);
    });
  });
});

test("diagnostic code executes only the two read-only SELECT statements", () => {
  assert.deepEqual([DB_IDENTITY_SQL, DB_COUNTS_SQL].map((sql) => sql.trim().split(/\s+/)[0]), [
    "SELECT",
    "SELECT",
  ]);
  for (const sql of [DB_IDENTITY_SQL, DB_COUNTS_SQL]) {
    assert.match(sql, /^SELECT\b/i);
    assert.doesNotMatch(
      sql,
      /\b(INSERT|UPDATE|DELETE|MERGE|ALTER|DROP|TRUNCATE|CREATE|GRANT|REVOKE|COPY|CALL|DO|BEGIN|COMMIT|ROLLBACK)\b/i,
    );
    assert.equal(sql.trim().replace(/;$/, "").includes(";"), false);
  }
});

test("diagnostic route does not handle non-GET methods", async () => {
  const diagnosticsToken = randomBytes(24).toString("hex");
  const { auth, authorization } = makeAuthContext();
  let calls = 0;
  const query: DiagnosticQuery = async () => {
    calls += 1;
    return { rows: [] };
  };

  await withDiagnosticsTokenEnv(diagnosticsToken, async () => {
    const router = createDbIdentityDiagnosticsRouter({ auth, query });
    await withRouter(router, async (baseUrl) => {
      const response = await fetch(`${baseUrl}/diag`, {
        method: "POST",
        headers: {
          Authorization: authorization,
          [DIAGNOSTICS_TOKEN_HEADER]: diagnosticsToken,
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      assert.equal(response.status, 404);
      assert.equal(calls, 0);
    });
  });
});

test("database errors do not expose connection strings, tokens, or secrets", async () => {
  const diagnosticsToken = randomBytes(24).toString("hex");
  const { auth, authorization } = makeAuthContext();
  const query: DiagnosticQuery = async () => {
    throw new Error(
      "connect ECONNREFUSED postgres://postgres:super-secret-password@db.internal:5432/postgres",
    );
  };
  const originalConsoleError = console.error;
  const logged: string[] = [];
  console.error = (...args: unknown[]) => {
    logged.push(args.map((value) => String(value)).join(" "));
  };

  try {
    await withDiagnosticsTokenEnv(diagnosticsToken, async () => {
      const router = createDbIdentityDiagnosticsRouter({ auth, query });
      await withRouter(router, async (baseUrl) => {
        const response = await fetch(`${baseUrl}/diag`, {
          headers: {
            Authorization: authorization,
            [DIAGNOSTICS_TOKEN_HEADER]: diagnosticsToken,
          },
        });
        assert.equal(response.status, 503);
        const text = await response.text();
        assert.deepEqual(JSON.parse(text), {
          error: {
            message: "Database identity diagnostics unavailable",
            statusCode: 503,
          },
        });
        for (const forbidden of [
          "postgres://",
          "super-secret-password",
          "ECONNREFUSED",
          "db.internal",
          "DATABASE_URL",
          diagnosticsToken,
          authorization,
        ]) {
          assert.equal(text.includes(forbidden), false, forbidden);
        }
        const logText = logged.join("\n");
        assert.equal(logText.includes("super-secret-password"), false);
        assert.equal(logText.includes("postgres://"), false);
        assert.equal(logText.includes(diagnosticsToken), false);
        assert.equal(logText.includes(authorization), false);
      });
    });
  } finally {
    console.error = originalConsoleError;
  }
});

test("diagnostic route rate-limits repeated requests per authenticated user", async () => {
  const diagnosticsToken = randomBytes(24).toString("hex");
  const { auth, authorization } = makeAuthContext();
  const query: DiagnosticQuery = async (sql) => ({
    rows: [sql === DB_IDENTITY_SQL ? IDENTITY_ROW : COUNTS_ROW],
  });

  await withDiagnosticsTokenEnv(diagnosticsToken, async () => {
    const router = createDbIdentityDiagnosticsRouter({ auth, query });
    await withRouter(router, async (baseUrl) => {
      const headers = {
        Authorization: authorization,
        [DIAGNOSTICS_TOKEN_HEADER]: diagnosticsToken,
      };
      for (let index = 0; index < 5; index += 1) {
        const response = await fetch(`${baseUrl}/diag`, { headers });
        assert.equal(response.status, 200);
      }
      const blocked = await fetch(`${baseUrl}/diag`, { headers });
      assert.equal(blocked.status, 429);
      assert.ok(blocked.headers.get("retry-after"));
    });
  });
});
