import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_CORS_ORIGIN,
  isCorsOriginAllowed,
  parseCorsOriginPatterns,
  parseCorsOrigins,
} from "../src/config/cors";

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
