import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import jwt from "jsonwebtoken";
import { verifyAccessToken } from "../src/services/accessToken";
import { buildSupabaseJwksUrl, JwksKeyResolver, JwksUnavailableError } from "../src/services/jwks";

/**
 * Live integration test against the project's PUBLIC JWKS endpoint.
 * Uses no secrets and no user tokens. Override the full JWKS URL with
 * SUPABASE_JWKS_TEST_URL if needed; defaults to the FOOTLY project's public
 * Supabase URL derived via buildSupabaseJwksUrl.
 */
const PUBLIC_SUPABASE_URL = "https://tuyljmtlvqubtdwhgkaj.supabase.co";
const JWKS_URL =
  process.env.SUPABASE_JWKS_TEST_URL ?? buildSupabaseJwksUrl(PUBLIC_SUPABASE_URL);
const REAL_KID = "eac4445f-261d-462d-b128-cb983a4c9f69";
const USER_ID = "123e4567-e89b-12d3-a456-426614174000";

test("live JWKS: resolver loads the public project JWKS and accepts the ES256 P-256 key", async (t) => {
  const resolver = new JwksKeyResolver({
    url: JWKS_URL,
    timeoutMs: 10_000,
  });

  let key;
  try {
    key = await resolver.getKey(REAL_KID, "ES256");
  } catch (error) {
    if (error instanceof JwksUnavailableError) {
      t.skip(`Public JWKS endpoint unreachable: ${error.message}`);
      return;
    }
    throw error;
  }

  const jwk = key.export({ format: "jwk" }) as Record<string, unknown>;
  assert.equal(key.asymmetricKeyType, "ec");
  assert.equal(jwk.kty, "EC");
  assert.equal(jwk.crv, "P-256");
  assert.ok(typeof jwk.x === "string" && jwk.x.length > 0);
  assert.ok(typeof jwk.y === "string" && jwk.y.length > 0);

  // A token signed by a different key but claiming the real kid must be
  // rejected with 401 (proves signature verification uses the real public key).
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const forged = jwt.sign(
    { sub: USER_ID, exp: Math.floor(Date.now() / 1000) + 300 },
    privateKey,
    { algorithm: "ES256", header: { kid: REAL_KID } },
  );
  await assert.rejects(
    () => verifyAccessToken(forged, { jwks: resolver }),
    (error: unknown) => (error as { statusCode?: number }).statusCode === 401,
  );
});
