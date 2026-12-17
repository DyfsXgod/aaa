import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import express from "express";
import {
  DEFAULT_CORS_ORIGIN,
  isCorsOriginAllowed,
  isLocalDevelopmentOrigin,
  parseCorsDevOrigins,
  parseCorsOriginPatterns,
  parseCorsOrigins,
} from "../src/config/cors";
import { createCorsMiddleware } from "../src/middleware/cors";
import { errorHandler } from "../src/middleware/error";

async function withCorsApp(
  origins: readonly string[],
  patterns: readonly RegExp[],
  run: (baseUrl: string) => Promise<void>,
  devOrigins: readonly string[] = [],
): Promise<void> {
  const app = express();
  app.use(createCorsMiddleware(origins, patterns, devOrigins));
  app.use(express.json());
  app.get("/api/ping", (_req, res) => {
    res.json({ ok: true });
  });
  app.patch("/api/me", (req, res) => {
    res.json({ ok: true, authorization: req.headers.authorization ?? null });
  });
  app.use(errorHandler);

  const server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const previewPattern = () =>
  parseCorsOriginPatterns("https://aaa-*-dy-8a45.vercel.app");

test("allows the current aaa Vercel Preview URL through CORS_ORIGIN_PATTERNS", () => {
  const patterns = previewPattern();
  assert.equal(
    isCorsOriginAllowed(
      "https://aaa-4wqni2nko-dy-8a45.vercel.app",
      parseCorsOrigins(undefined),
      patterns,
    ),
    true,
  );
});

test("allows another aaa Preview URL with the same scope suffix", () => {
  const patterns = previewPattern();
  const origins = parseCorsOrigins("https://aaa.example.com");
  assert.equal(
    isCorsOriginAllowed(
      "https://aaa-another123-dy-8a45.vercel.app",
      origins,
      patterns,
    ),
    true,
  );
  assert.equal(
    isCorsOriginAllowed(
      "https://aaa-git-feature-supabase-auth-dy-8a45.vercel.app",
      origins,
      patterns,
    ),
    true,
  );
});

test("rejects foreign vercel.app hosts", () => {
  const patterns = previewPattern();
  const origins = parseCorsOrigins("https://aaa.example.com");
  for (const origin of [
    "https://other-4wqni2nko-dy-8a45.vercel.app",
    "https://aaa-4wqni2nko-dy-8a45-other.vercel.app",
    "https://aaa-4wqni2nko-dy-8a45.vercel.app.evil.com",
    "https://evil.vercel.app",
  ]) {
    assert.equal(isCorsOriginAllowed(origin, origins, patterns), false, origin);
  }
});

test("rejects spoofed hostnames and partial matches", () => {
  const patterns = previewPattern();
  const origins = parseCorsOrigins("https://aaa.example.com");
  for (const origin of [
    "https://xaaa-4wqni2nko-dy-8a45.vercel.app",
    "https://aaa-4wqni2nko-dy-8a45.vercel.app.attacker.test",
    "https://aaa-4wqni2nko-dy-8a45.vercel.app:8443",
    "https://prefix.aaa-4wqni2nko-dy-8a45.vercel.app",
    "*",
  ]) {
    assert.equal(isCorsOriginAllowed(origin, origins, patterns), false, origin);
  }
});

test("rejects HTTP origins and HTTP patterns", () => {
  const patterns = previewPattern();
  assert.equal(
    isCorsOriginAllowed(
      "http://aaa-4wqni2nko-dy-8a45.vercel.app",
      parseCorsOrigins(undefined),
      patterns,
    ),
    false,
  );
  assert.throws(
    () => parseCorsOriginPatterns("http://aaa-*-dy-8a45.vercel.app"),
    /HTTPS/,
  );
});

test("rejects origins with a path and patterns with path/query/fragment/userinfo", () => {
  const patterns = previewPattern();
  assert.equal(
    isCorsOriginAllowed(
      "https://aaa-4wqni2nko-dy-8a45.vercel.app/some-path",
      parseCorsOrigins(undefined),
      patterns,
    ),
    false,
  );
  for (const invalid of [
    "https://aaa-*-dy-8a45.vercel.app/path",
    "https://aaa-*-dy-8a45.vercel.app?x=1",
    "https://aaa-*-dy-8a45.vercel.app#fragment",
    "https://user:pass@aaa-*-dy-8a45.vercel.app",
  ]) {
    assert.throws(() => parseCorsOriginPatterns(invalid), invalid);
  }
});

test("rejects standalone wildcard origins and https://*.vercel.app patterns", () => {
  assert.throws(() => parseCorsOrigins("*"), /wildcard/);
  assert.throws(() => parseCorsOriginPatterns("*"), /HTTPS/);
  assert.throws(
    () => parseCorsOriginPatterns("https://*.vercel.app"),
    /hostname|wildcard/,
  );
});

test("keeps exact CORS_ORIGIN behavior and default localhost support", () => {
  assert.deepEqual(parseCorsOrigins(undefined), [DEFAULT_CORS_ORIGIN]);
  assert.deepEqual(
    parseCorsOrigins("https://aaa.vercel.app, http://localhost:5173"),
    ["https://aaa.vercel.app", "http://localhost:5173"],
  );
  const origins = parseCorsOrigins(
    "https://aaa.vercel.app,http://localhost:5173",
  );
  assert.equal(
    isCorsOriginAllowed("https://aaa.vercel.app", origins, []),
    true,
  );
  assert.equal(
    isCorsOriginAllowed("http://localhost:5173", origins, []),
    true,
  );
  assert.equal(
    isCorsOriginAllowed("https://other.example.com", origins, []),
    false,
  );
  assert.equal(isCorsOriginAllowed(undefined, origins, []), true);
});

test("allows loopback Vite origins even when production CORS_ORIGIN is configured", () => {
  const origins = parseCorsOrigins("https://aaa.vercel.app");
  const patterns = previewPattern();
  for (const origin of [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://[::1]:5173",
  ]) {
    assert.equal(isLocalDevelopmentOrigin(origin), true, origin);
    assert.equal(isCorsOriginAllowed(origin, origins, patterns), true, origin);
  }
});

test("allows only explicitly configured LAN origins through CORS_DEV_ORIGINS", () => {
  const origins = parseCorsOrigins("https://aaa.vercel.app");
  const patterns = previewPattern();
  const lanOrigin = "http://192.168.0.103:5173";
  const devOrigins = parseCorsDevOrigins(lanOrigin);

  assert.deepEqual(devOrigins, [lanOrigin]);
  assert.equal(isLocalDevelopmentOrigin(lanOrigin), false);
  assert.equal(isCorsOriginAllowed(lanOrigin, origins, patterns, devOrigins), true);
  assert.equal(
    isCorsOriginAllowed("http://192.168.0.104:5173", origins, patterns, devOrigins),
    false,
  );
  assert.equal(
    isCorsOriginAllowed("http://10.0.0.24:5173", origins, patterns, devOrigins),
    false,
  );
  assert.equal(isCorsOriginAllowed(lanOrigin, origins, patterns), false);
  assert.deepEqual(parseCorsDevOrigins(undefined), []);
});

test("rejects non-loopback, non-Vite, HTTPS, public and spoofed local origins", () => {
  const origins = parseCorsOrigins("https://aaa.vercel.app");
  const patterns = previewPattern();
  for (const origin of [
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://localhost",
    "https://localhost:5173",
    "http://192.168.0.103:5174",
    "http://192.168.0.103",
    "https://192.168.0.103:5173",
    "http://8.8.8.8:5173",
    "http://172.15.0.1:5173",
    "http://172.32.0.1:5173",
    "http://192.169.0.1:5173",
    "http://127.0.0.2:5173",
    "http://192.168.0.103.evil.com:5173",
    "http://localhost.evil.com:5173",
    "http://user@localhost:5173",
    "http://localhost:5173/",
    "http://localhost:5173/path",
    "null",
  ]) {
    assert.equal(isLocalDevelopmentOrigin(origin), false, origin);
    assert.equal(isCorsOriginAllowed(origin, origins, patterns), false, origin);
  }
});

test("rejects invalid CORS_DEV_ORIGINS values without expanding the allowlist", () => {
  const invalid = [
    ["*", /wildcard/],
    ["https://192.168.0.103:5173", /HTTP/],
    ["http://192.168.0.103:5174", /port/],
    ["http://192.168.0.103", /Invalid/],
    ["http://8.8.8.8:5173", /localhost|LAN/],
    ["http://example.com:5173", /localhost|LAN/],
    ["http://172.32.0.1:5173", /localhost|LAN/],
    ["http://169.254.1.2:5173", /localhost|LAN/],
    ["http://192.169.0.1:5173", /localhost|LAN/],
    ["http://localhost:5173/", /Invalid/],
    ["http://localhost:5173/path", /Invalid/],
    ["http://user@localhost:5173", /Invalid/],
    ["http://192.168.000.103:5173", /Invalid/],
    ["http://[::2]:5173", /localhost|LAN/],
    ["null", /Invalid/],
    ["http://localhost:5173, *", /wildcard/],
  ] as const;

  for (const [value, pattern] of invalid) {
    assert.throws(() => parseCorsDevOrigins(value), pattern, value);
  }
  assert.throws(() => parseCorsDevOrigins("   "), /at least one/);
});

test("OPTIONS preflight succeeds for production and local origins with Authorization and Content-Type", async () => {
  const origins = parseCorsOrigins("https://aaa.vercel.app");
  const patterns = previewPattern();
  const lanOrigin = "http://192.168.0.103:5173";
  const devOrigins = parseCorsDevOrigins(lanOrigin);
  const allowedOrigins = [
    "https://aaa.vercel.app",
    "https://aaa-4wqni2nko-dy-8a45.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://[::1]:5173",
    lanOrigin,
  ];

  await withCorsApp(
    origins,
    patterns,
    async (baseUrl) => {
      for (const origin of allowedOrigins) {
        const response = await fetch(`${baseUrl}/api/me`, {
          method: "OPTIONS",
          headers: {
            Origin: origin,
            "Access-Control-Request-Method": "PATCH",
            "Access-Control-Request-Headers": "authorization, content-type",
          },
        });
        assert.equal(response.status, 204, origin);
        assert.equal(response.headers.get("access-control-allow-origin"), origin, origin);
        assert.equal(response.headers.get("access-control-allow-credentials"), null, origin);
        const methods = (response.headers.get("access-control-allow-methods") ?? "")
          .split(",")
          .map((method) => method.trim());
        for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
          assert.equal(methods.includes(method), true, `${origin}: ${method}`);
        }
        const allowedHeaders = (
          response.headers.get("access-control-allow-headers") ?? ""
        ).toLowerCase();
        assert.match(allowedHeaders, /authorization/, origin);
        assert.match(allowedHeaders, /content-type/, origin);
      }
    },
    devOrigins,
  );
});

test("actual cross-origin requests reflect the exact origin and keep Authorization available", async () => {
  const origins = parseCorsOrigins("https://aaa.vercel.app");
  const origin = "http://192.168.0.103:5173";
  await withCorsApp(
    origins,
    previewPattern(),
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/me`, {
        method: "PATCH",
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          Authorization: "Bearer test-token",
        },
        body: JSON.stringify({ avatarUrl: null }),
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("access-control-allow-origin"), origin);
      assert.equal(response.headers.get("access-control-allow-credentials"), null);
      assert.deepEqual(await response.json(), {
        ok: true,
        authorization: "Bearer test-token",
      });
    },
    parseCorsDevOrigins(origin),
  );
});

test("blocks arbitrary external, public and non-configured LAN origins without CORS headers", async () => {
  const origins = parseCorsOrigins("https://aaa.vercel.app");
  const devOrigins = parseCorsDevOrigins("http://192.168.0.103:5173");
  await withCorsApp(
    origins,
    previewPattern(),
    async (baseUrl) => {
      for (const origin of [
        "https://evil.example",
        "http://8.8.8.8:5173",
        "http://192.168.0.104:5173",
        "*",
      ]) {
        for (const method of ["GET", "OPTIONS"]) {
          const response = await fetch(`${baseUrl}/api/ping`, {
            method,
            headers: { Origin: origin },
          });
          assert.equal(response.status, 403, `${method} ${origin}`);
          assert.equal(
            response.headers.get("access-control-allow-origin"),
            null,
            `${method} ${origin}`,
          );
          assert.equal(
            response.headers.get("access-control-allow-credentials"),
            null,
            `${method} ${origin}`,
          );
        }
      }
    },
    devOrigins,
  );
});

test("non-browser requests without an Origin header still work", async () => {
  await withCorsApp(parseCorsOrigins("https://aaa.vercel.app"), [], async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/ping`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
  });
});
