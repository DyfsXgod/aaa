export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;

const USERNAME_PATTERN = /^[\p{L}\p{N}_]+$/u;

export type UsernameFailureReason = "empty" | "too_short" | "too_long" | "invalid";

export type UsernameValidation =
  | { ok: true; username: string }
  | { ok: false; reason: UsernameFailureReason };

/**
 * JS-side trimmed lowercase helper for display/tests.
 * Database uniqueness and advisory locks intentionally use PostgreSQL lower()
 * directly so comparisons match the `lower(username)` unique index.
 */
export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function validateUsername(value: unknown): UsernameValidation {
  if (typeof value !== "string") return { ok: false, reason: "empty" };
  const username = value.trim();
  if (!username) return { ok: false, reason: "empty" };
  if (username.length < USERNAME_MIN_LENGTH) return { ok: false, reason: "too_short" };
  if (username.length > USERNAME_MAX_LENGTH) return { ok: false, reason: "too_long" };
  if (!USERNAME_PATTERN.test(username)) return { ok: false, reason: "invalid" };
  return { ok: true, username };
}
