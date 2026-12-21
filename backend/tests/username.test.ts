import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeUsername,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  validateUsername,
} from "../src/services/username";

test("validateUsername normalizes valid unicode usernames", () => {
  assert.deepEqual(validateUsername("  Fan_2026  "), { ok: true, username: "Fan_2026" });
  assert.deepEqual(validateUsername("Любитель"), { ok: true, username: "Любитель" });
  assert.equal(validateUsername("abc").ok, true);
});

test("validateUsername rejects short, long, empty and unsafe usernames", () => {
  assert.deepEqual(validateUsername(""), { ok: false, reason: "empty" });
  assert.deepEqual(validateUsername("ab"), { ok: false, reason: "too_short" });
  assert.deepEqual(validateUsername("a".repeat(USERNAME_MAX_LENGTH + 1)), {
    ok: false,
    reason: "too_long",
  });
  assert.deepEqual(validateUsername("bad name!"), { ok: false, reason: "invalid" });
  assert.deepEqual(validateUsername(null), { ok: false, reason: "empty" });
  assert.equal(USERNAME_MIN_LENGTH, 3);
});

test("normalizeUsername is trimmed and case-insensitive", () => {
  assert.equal(normalizeUsername("  Fan_Mixed  "), "fan_mixed");
});
