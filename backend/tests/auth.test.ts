import assert from "node:assert/strict";
import { generateKeyPairSync, type KeyObject } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { errorHandler } from "../src/middleware/error";
import { createRequireAuth, verifyAccessToken, type AccessTokenVerifierOptions } from "../src/services/accessToken";
import {
  buildSupabaseJwksUrl,
  JwksKeyResolver,
  type JwksFetch,
} from "../src/services/jwks";

const USER_ID = "123e4567-e89b-12d3-a456-426614174000";
const OTHER_USER_ID = "223e4567-e89b-12d3-a456-426614174000";

interface EcKeyPair {
  publicKey: KeyObject;
  privateKey: KeyObject;
  jwk: Record<string, unknown>;
}

function generateEcKeyPair(kid: string): EcKeyPair {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" }) as Record<string, unknown>;
  return {
    publicKey,
    privateKey,
    jwk: { ...jwk, kid, alg: "ES256", use: "sig", key_ops: ["verify"] },
  };
}

function signEs256(
  privateKey: KeyObject,
  kid: string,
  payload: Record<string, unknown> = { sub: USER_ID, exp: Math.floor(Date.now() / 1000) + 300 },
): string {
  return jwt.sign(payload, privateKey, { algorithm: "ES256", header: { kid } });
}

function makeJwksFetch(keys: Record<string, unknown>[], options?: { fail?: boolean }): {
  fetchImpl: JwksFetch;
  getCalls: () => number;
} {
  let calls = 0;
  const fetchImpl: JwksFetch = async () => {
    calls += 1;
    if (options?.fail) {
      return { ok: false, status: 503, json: async () => ({}) };
    }
    return { ok: true, status: 200, json: async () => ({ keys }) };
  };
  return { fetchImpl, getCalls: () => calls };
}

test("buildSupabaseJwksUrl derives JWKS URL from SUPABASE_URL", () => {
  assert.equal(
    buildSupabaseJwksUrl("https://project-ref.supabase.co/"),
    "https://project-ref.supabase.co/auth/v1/.well-known/jwks.json",
  );
  assert.equal(
    buildSupabaseJwksUrl("https://project-ref.supabase.co"),
    "https://project-ref.supabase.co/auth/v1/.well-known/jwks.json",
  );
  assert.throws(() => buildSupabaseJwksUrl("http://project-ref.supabase.co"));
  assert.throws(() => buildSupabaseJwksUrl(""));
});

test("accepts a valid ES256 token signed by a JWKS key and caches JWKS", async () => {
  const key = generateEcKeyPair("key-1");
  const mock = makeJwksFetch([key.jwk]);
  const resolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: mock.fetchImpl,
  });
  const token = signEs256(key.privateKey, "key-1");

  assert.equal(await verifyAccessToken(token, { jwks: resolver }), USER_ID);
  assert.equal(await verifyAccessToken(token, { jwks: resolver }), USER_ID);
  assert.equal(mock.getCalls(), 1);
});

test("rejects ES256 token with invalid signature", async () => {
  const key = generateEcKeyPair("key-1");
  const other = generateEcKeyPair("key-1");
  const mock = makeJwksFetch([key.jwk]);
  const resolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: mock.fetchImpl,
  });
  const token = signEs256(other.privateKey, "key-1");

  await assert.rejects(
    () => verifyAccessToken(token, { jwks: resolver }),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 401,
  );
});

test("rejects an expired ES256 token", async () => {
  const key = generateEcKeyPair("key-1");
  const mock = makeJwksFetch([key.jwk]);
  const resolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: mock.fetchImpl,
  });
  const token = signEs256(key.privateKey, "key-1", {
    sub: USER_ID,
    exp: Math.floor(Date.now() / 1000) - 60,
  });

  await assert.rejects(
    () => verifyAccessToken(token, { jwks: resolver }),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 401,
  );
});

test("rejects an ES256 token with a non-UUID sub", async () => {
  const key = generateEcKeyPair("key-1");
  const mock = makeJwksFetch([key.jwk]);
  const resolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: mock.fetchImpl,
  });
  const token = signEs256(key.privateKey, "key-1", {
    sub: "not-a-uuid",
    exp: Math.floor(Date.now() / 1000) + 300,
  });

  await assert.rejects(
    () => verifyAccessToken(token, { jwks: resolver }),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 401,
  );
});

test("rejects an ES256 token with an unknown kid", async () => {
  const key = generateEcKeyPair("key-1");
  const mock = makeJwksFetch([key.jwk]);
  const resolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: mock.fetchImpl,
  });
  const token = signEs256(key.privateKey, "unknown-kid");

  await assert.rejects(
    () => verifyAccessToken(token, { jwks: resolver }),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 401,
  );
});

test("returns 503 when JWKS is unavailable and no key is cached", async () => {
  const key = generateEcKeyPair("key-1");
  const mock = makeJwksFetch([key.jwk], { fail: true });
  const resolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: mock.fetchImpl,
  });
  const token = signEs256(key.privateKey, "key-1");

  await assert.rejects(
    () => verifyAccessToken(token, { jwks: resolver }),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 503,
  );
});

test("keeps using a cached key if JWKS refresh fails (grace period)", async () => {
  const key = generateEcKeyPair("key-1");
  let fail = false;
  const fetchImpl: JwksFetch = async () => {
    if (fail) return { ok: false, status: 503, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ keys: [key.jwk] }) };
  };
  let now = 1_000_000;
  const resolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl,
    ttlMs: 1_000,
    cooldownMs: 100,
    now: () => now,
  });
  const token = signEs256(key.privateKey, "key-1");

  assert.equal(await verifyAccessToken(token, { jwks: resolver }), USER_ID);
  fail = true;
  now += 5_000; // cache expired, refresh will fail
  assert.equal(await verifyAccessToken(token, { jwks: resolver }), USER_ID);
});

test("supports legacy HS256 tokens only with the configured secret", async () => {
  const secret = "test-hs256-secret-not-real";
  const payload = { sub: USER_ID, exp: Math.floor(Date.now() / 1000) + 300 };
  const token = jwt.sign(payload, secret, { algorithm: "HS256" });

  assert.equal(await verifyAccessToken(token, { jwtSecret: secret }), USER_ID);

  await assert.rejects(
    () => verifyAccessToken(token, { jwtSecret: "wrong-secret" }),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 401,
  );

  await assert.rejects(
    () => verifyAccessToken(token, {}),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 503,
  );
});

test("rejects HS256 token when only JWKS is configured", async () => {
  const key = generateEcKeyPair("key-1");
  const mock = makeJwksFetch([key.jwk]);
  const resolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: mock.fetchImpl,
  });
  const token = jwt.sign(
    { sub: USER_ID, exp: Math.floor(Date.now() / 1000) + 300 },
    "some-secret",
    { algorithm: "HS256" },
  );

  await assert.rejects(
    () => verifyAccessToken(token, { jwks: resolver }),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 401,
  );
});

test("rejects alg=none and malformed tokens", async () => {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const noneToken = `${encode({ alg: "none", typ: "JWT" })}.${encode({
    sub: USER_ID,
    exp: Math.floor(Date.now() / 1000) + 300,
  })}.`;

  await assert.rejects(
    () => verifyAccessToken(noneToken, { jwtSecret: "test-secret" }),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 401,
  );
  await assert.rejects(
    () => verifyAccessToken("not-a-jwt", { jwtSecret: "test-secret" }),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 401,
  );
});

test("rejects a token without exp even with a valid signature", async () => {
  const secret = "test-hs256-secret-not-real";
  const token = jwt.sign({ sub: OTHER_USER_ID }, secret, { algorithm: "HS256" });

  await assert.rejects(
    () => verifyAccessToken(token, { jwtSecret: secret }),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 401,
  );
});

test("accepts exact Supabase JWKS key shape (EC P-256, ES256, use sig, key_ops verify)", async () => {
  const key = generateEcKeyPair("eac4445f-261d-462d-b128-cb983a4c9f69");
  const mock = makeJwksFetch([key.jwk]);
  const resolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: mock.fetchImpl,
  });
  const token = signEs256(key.privateKey, "eac4445f-261d-462d-b128-cb983a4c9f69");

  assert.equal(await verifyAccessToken(token, { jwks: resolver }), USER_ID);
});

test("ES256 middleware works without SUPABASE_JWT_SECRET (jwks only)", async () => {
  const key = generateEcKeyPair("key-1");
  const mock = makeJwksFetch([key.jwk]);
  const resolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: mock.fetchImpl,
  });
  const options: AccessTokenVerifierOptions = { jwks: resolver };
  const token = signEs256(key.privateKey, "key-1");

  const app = express();
  app.get("/protected", createRequireAuth(() => options), (_req, res) => {
    res.json({ userId: res.locals.userId });
  });
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = (server.address() as AddressInfo).port;
  try {
    const response = await fetch(`http://127.0.0.1:${port}/protected`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { userId: USER_ID });
  } finally {
    server.close();
  }
});

test("JWKS network error returns 503, invalid/missing tokens return 401 via HTTP", async () => {
  const key = generateEcKeyPair("key-1");
  const okResolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: makeJwksFetch([key.jwk]).fetchImpl,
  });
  const failingResolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: async () => {
      throw new Error("simulated network failure");
    },
  });

  const app = express();
  app.get(
    "/ok",
    createRequireAuth(() => ({ jwks: okResolver })),
    (_req, res) => res.json({ userId: res.locals.userId }),
  );
  app.get(
    "/down",
    createRequireAuth(() => ({ jwks: failingResolver })),
    (_req, res) => res.json({ userId: res.locals.userId }),
  );
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;
  try {
    const missing = await fetch(`${base}/ok`);
    assert.equal(missing.status, 401);

    const invalid = await fetch(`${base}/ok`, {
      headers: { Authorization: `Bearer ${signEs256(generateEcKeyPair("key-1").privateKey, "key-1")}` },
    });
    assert.equal(invalid.status, 401);

    const downToken = signEs256(key.privateKey, "key-1");
    const down = await fetch(`${base}/down`, {
      headers: { Authorization: `Bearer ${downToken}` },
    });
    assert.equal(down.status, 503);
  } finally {
    server.close();
  }
});

test("JWKS timeout and repeated failure during cooldown return 503", async () => {
  const key = generateEcKeyPair("key-1");
  const token = signEs256(key.privateKey, "key-1");
  const timeoutFetch: JwksFetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new Error("aborted")));
    });
  const resolver = new JwksKeyResolver({
    url: "https://example.supabase.co/auth/v1/.well-known/jwks.json",
    fetchImpl: timeoutFetch,
    timeoutMs: 20,
    cooldownMs: 60_000,
  });

  for (let attempt = 0; attempt < 2; attempt += 1) {
    await assert.rejects(
      () => verifyAccessToken(token, { jwks: resolver }),
      (error: unknown) => (error as { statusCode?: number }).statusCode === 503,
    );
  }
});
