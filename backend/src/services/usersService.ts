import type { PoolClient } from "pg";
import { queryOneReadOnly, queryRowsReadOnly } from "../db/query";
import { withTransaction } from "../db/transaction";
import { AppError } from "../middleware/error";

export type FavoriteType = "team" | "player" | "league" | "match";

export interface ProfileRow {
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  language: string | null;
}

export interface FavoriteRow {
  entity_type: FavoriteType;
  entity_id: string;
}

export interface FavoriteItem {
  type: FavoriteType;
  id: string;
}

export interface ProfileUpdate {
  /** `undefined` = leave unchanged, `null` = clear the field. */
  username?: string | null;
  avatarUrl?: string | null;
  language?: string;
}

/**
 * Advisory-lock namespace for per-user favorite mutations. Every write
 * (add/remove/merge/replace) takes the same transaction-scoped lock, so
 * concurrent syncs from multiple devices are serialized in PostgreSQL even
 * when handled by different backend instances.
 */
const FAVORITES_LOCK_NAMESPACE = 7482001;
/** Advisory-lock namespace for case-insensitive username reservation. */
const USERNAME_LOCK_NAMESPACE = 7482002;

function usernameTakenError(): AppError {
  return new AppError("Username is already taken", { statusCode: 409, expose: true });
}

export async function getProfile(userId: string): Promise<ProfileRow | null> {
  return queryOneReadOnly<ProfileRow>(
    `SELECT user_id, username, avatar_url, language
     FROM profiles
     WHERE user_id = $1`,
    [userId],
  );
}

export async function ensureProfile(userId: string): Promise<ProfileRow> {
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO profiles (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );
  });
  const profile = await getProfile(userId);
  return (
    profile ?? { user_id: userId, username: null, avatar_url: null, language: null }
  );
}

export async function isUsernameAvailable(username: string, excludeUserId?: string): Promise<boolean> {
  // Use PostgreSQL lower() as the single source of truth for comparison so the
  // availability check matches the unique index on lower(username) and the
  // transactional advisory-lock check below.
  const candidate = username.trim();
  const row = await queryOneReadOnly<{ user_id: string }>(
    `SELECT user_id
     FROM profiles
     WHERE lower(username) = lower($1)
       AND ($2::uuid IS NULL OR user_id <> $2::uuid)
     LIMIT 1`,
    [candidate, excludeUserId ?? null],
  );
  return !row;
}

export async function updateProfile(userId: string, update: ProfileUpdate): Promise<ProfileRow> {
  return withTransaction(async (client) => {
    await client.query(
      `INSERT INTO profiles (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );

    if (update.username !== undefined && update.username !== null) {
      const candidate = update.username.trim();
      // Serialize competing reservations even before the DB unique index is
      // applied. Both the lock key and conflict check use PostgreSQL lower()
      // so they always match the prepared unique index on lower(username).
      await client.query(`SELECT pg_advisory_xact_lock($1, hashtext(lower($2)))`, [
        USERNAME_LOCK_NAMESPACE,
        candidate,
      ]);
      const conflict = await client.query(
        `SELECT 1
         FROM profiles
         WHERE lower(username) = lower($1)
           AND user_id <> $2
         LIMIT 1`,
        [candidate, userId],
      );
      if ((conflict.rowCount ?? 0) > 0) throw usernameTakenError();
    }

    const assignments: string[] = [];
    const values: unknown[] = [userId];

    if (update.username !== undefined) {
      values.push(update.username);
      assignments.push(`username = $${values.length}`);
    }
    if (update.avatarUrl !== undefined) {
      values.push(update.avatarUrl);
      assignments.push(`avatar_url = $${values.length}`);
    }
    if (update.language !== undefined) {
      values.push(update.language);
      assignments.push(`language = $${values.length}`);
    }

    if (assignments.length === 0) {
      const existing = await client.query<ProfileRow>(
        `SELECT user_id, username, avatar_url, language
         FROM profiles
         WHERE user_id = $1`,
        [userId],
      );
      return existing.rows[0] ?? {
        user_id: userId,
        username: null,
        avatar_url: null,
        language: null,
      };
    }

    assignments.push("updated_at = now()");
    try {
      const result = await client.query<ProfileRow>(
        `UPDATE profiles
         SET ${assignments.join(", ")}
         WHERE user_id = $1
         RETURNING user_id, username, avatar_url, language`,
        values,
      );
      const row = result.rows[0];
      if (!row) throw new Error("Failed to update profile");
      return row;
    } catch (error) {
      if ((error as { code?: string }).code === "23505") throw usernameTakenError();
      throw error;
    }
  });
}

export async function getFavorites(userId: string): Promise<FavoriteRow[]> {
  return queryRowsReadOnly<FavoriteRow>(
    `SELECT entity_type, entity_id
     FROM user_favorites
     WHERE user_id = $1
     ORDER BY entity_type ASC, entity_id ASC`,
    [userId],
  );
}

async function lockUserFavorites(client: PoolClient, userId: string): Promise<void> {
  await client.query(`SELECT pg_advisory_xact_lock($1, hashtext($2))`, [
    FAVORITES_LOCK_NAMESPACE,
    userId,
  ]);
}

async function selectFavorites(client: PoolClient, userId: string): Promise<FavoriteRow[]> {
  const result = await client.query<FavoriteRow>(
    `SELECT entity_type, entity_id
     FROM user_favorites
     WHERE user_id = $1
     ORDER BY entity_type ASC, entity_id ASC`,
    [userId],
  );
  return result.rows;
}

export async function addFavorite(userId: string, type: FavoriteType, id: string): Promise<FavoriteRow[]> {
  return withTransaction(async (client) => {
    await lockUserFavorites(client, userId);
    await client.query(
      `INSERT INTO user_favorites (user_id, entity_type, entity_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, entity_type, entity_id) DO NOTHING`,
      [userId, type, id],
    );
    return selectFavorites(client, userId);
  });
}

export async function removeFavorite(userId: string, type: FavoriteType, id: string): Promise<FavoriteRow[]> {
  return withTransaction(async (client) => {
    await lockUserFavorites(client, userId);
    await client.query(
      `DELETE FROM user_favorites
       WHERE user_id = $1 AND entity_type = $2 AND entity_id = $3`,
      [userId, type, id],
    );
    return selectFavorites(client, userId);
  });
}

export async function mergeFavorites(userId: string, items: FavoriteItem[]): Promise<FavoriteRow[]> {
  const unique = new Map<string, FavoriteItem>();
  for (const item of items) unique.set(`${item.type}:${item.id}`, item);

  return withTransaction(async (client) => {
    await lockUserFavorites(client, userId);
    for (const item of unique.values()) {
      await client.query(
        `INSERT INTO user_favorites (user_id, entity_type, entity_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, entity_type, entity_id) DO NOTHING`,
        [userId, item.type, item.id],
      );
    }
    return selectFavorites(client, userId);
  });
}

/**
 * Authoritative replace: the provided set becomes the user's full favorite set.
 * Runs under the same per-user advisory lock as add/remove/merge so a concurrent
 * merge from another device cannot interleave with DELETE/INSERT and leave a
 * half-merged set behind.
 */
export async function replaceFavorites(userId: string, items: FavoriteItem[]): Promise<FavoriteRow[]> {
  const unique = new Map<string, FavoriteItem>();
  for (const item of items) unique.set(`${item.type}:${item.id}`, item);
  const list = [...unique.values()];

  return withTransaction(async (client) => {
    await lockUserFavorites(client, userId);
    await client.query(`DELETE FROM user_favorites WHERE user_id = $1`, [userId]);
    for (const item of list) {
      await client.query(
        `INSERT INTO user_favorites (user_id, entity_type, entity_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, entity_type, entity_id) DO NOTHING`,
        [userId, item.type, item.id],
      );
    }
    return selectFavorites(client, userId);
  });
}
