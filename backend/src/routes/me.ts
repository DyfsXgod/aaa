import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { ok } from "../utils/http";
import { AppError } from "../middleware/error";
import { requireAuth } from "../middleware/auth";
import { getRequiredParam } from "../utils/params";
import { validateUsername, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from "../services/username";
import {
  addFavorite,
  ensureProfile,
  FavoriteItem,
  FavoriteType,
  getFavorites,
  getProfile,
  mergeFavorites,
  removeFavorite,
  replaceFavorites,
  updateProfile,
} from "../services/usersService";

const FAVORITE_TYPES = new Set<FavoriteType>(["team", "player", "league", "match"]);
const ALLOWED_LANGUAGES = new Set(["ru", "en", "es", "pt", "fr"]);
const MAX_FAVORITES = 500;
const MAX_FAVORITE_ID_LENGTH = 100;
const MAX_AVATAR_URL_LENGTH = 2048;

function getUserId(res: { locals: { userId?: string } }): string {
  const userId = res.locals.userId;
  if (typeof userId !== "string" || userId.length === 0) {
    throw new AppError("Unauthorized", { statusCode: 401, expose: true });
  }
  return userId;
}

function parseFavoriteType(value: unknown): FavoriteType {
  if (typeof value !== "string" || !FAVORITE_TYPES.has(value as FavoriteType)) {
    throw new AppError("Invalid favorite type", { statusCode: 400, expose: true });
  }
  return value as FavoriteType;
}

function parseFavoriteId(value: unknown): string {
  if (typeof value !== "string") {
    throw new AppError("Favorite id must be a string", { statusCode: 400, expose: true });
  }
  const id = value.trim();
  if (!id) {
    throw new AppError("Favorite id is required", { statusCode: 400, expose: true });
  }
  if (id.length > MAX_FAVORITE_ID_LENGTH) {
    throw new AppError(`Favorite id must be at most ${MAX_FAVORITE_ID_LENGTH} characters`, {
      statusCode: 400,
      expose: true,
    });
  }
  return id;
}

function parseFavoriteItems(raw: unknown): FavoriteItem[] {
  if (!Array.isArray(raw)) {
    throw new AppError("items must be an array", { statusCode: 400, expose: true });
  }
  if (raw.length > MAX_FAVORITES) {
    throw new AppError(`A maximum of ${MAX_FAVORITES} favorites is supported`, {
      statusCode: 400,
      expose: true,
    });
  }
  return raw.map((entry) => {
    if (!entry || typeof entry !== "object") {
      throw new AppError("Each favorite requires type and id", { statusCode: 400, expose: true });
    }
    const item = entry as { type?: unknown; id?: unknown };
    return { type: parseFavoriteType(item.type), id: parseFavoriteId(item.id) };
  });
}

function parseNullableStringField(
  value: unknown,
  field: string,
  maxLength: number,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new AppError(`${field} must be a string or null`, { statusCode: 400, expose: true });
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    throw new AppError(`${field} must be at most ${maxLength} characters`, {
      statusCode: 400,
      expose: true,
    });
  }
  return trimmed;
}

function parseUsername(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") {
    throw new AppError("Username must be a string or null", { statusCode: 400, expose: true });
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  const validation = validateUsername(trimmed);
  if (!validation.ok) {
    throw new AppError(
      `Username must be ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters using letters, numbers, or underscores`,
      { statusCode: 400, expose: true },
    );
  }
  return validation.username;
}

function parseAvatarUrl(value: unknown): string | null | undefined {
  const text = parseNullableStringField(value, "avatarUrl", MAX_AVATAR_URL_LENGTH);
  if (text === undefined || text === null) return text;

  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    throw new AppError("avatarUrl must be a valid HTTPS URL", { statusCode: 400, expose: true });
  }
  if (parsed.protocol !== "https:" || !parsed.hostname || parsed.username || parsed.password) {
    throw new AppError("avatarUrl must be a valid HTTPS URL", { statusCode: 400, expose: true });
  }
  return text;
}

function parseLanguage(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw new AppError("language must be one of ru, en, es, pt, fr", { statusCode: 400, expose: true });
  }
  const normalized = value.trim().toLowerCase();
  if (!ALLOWED_LANGUAGES.has(normalized)) {
    throw new AppError("language must be one of ru, en, es, pt, fr", { statusCode: 400, expose: true });
  }
  return normalized;
}

function serializeFavorites(rows: { entity_type: FavoriteType; entity_id: string }[]) {
  return rows.map((row) => ({ type: row.entity_type, id: row.entity_id }));
}

export const meRouter = Router();

meRouter.use(requireAuth);

meRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const userId = getUserId(res);
    const profile = (await getProfile(userId)) ?? (await ensureProfile(userId));
    res.json(ok({ ...profile, userId: profile.user_id }));
  }),
);

meRouter.patch(
  "/",
  asyncHandler(async (req, res) => {
    const userId = getUserId(res);
    const rawBody: unknown = req.body ?? {};
    if (typeof rawBody !== "object" || rawBody === null || Array.isArray(rawBody)) {
      throw new AppError("Request body must be a JSON object", { statusCode: 400, expose: true });
    }
    const body = rawBody as {
      username?: unknown;
      avatarUrl?: unknown;
      language?: unknown;
    };

    // Partial update semantics: missing key = leave unchanged; null / empty
    // string = clear the stored value.
    const username = parseUsername(body.username);
    const avatarUrl = parseAvatarUrl(body.avatarUrl);
    const language = parseLanguage(body.language);

    const profile = await updateProfile(userId, { username, avatarUrl, language });
    res.json(ok({ ...profile, userId: profile.user_id }));
  }),
);

meRouter.get(
  "/favorites",
  asyncHandler(async (_req, res) => {
    const userId = getUserId(res);
    const rows = await getFavorites(userId);
    res.json(ok(serializeFavorites(rows)));
  }),
);

meRouter.post(
  "/favorites/merge",
  asyncHandler(async (req, res) => {
    const userId = getUserId(res);
    const items = parseFavoriteItems(req.body?.items ?? req.body);
    const rows = await mergeFavorites(userId, items);
    res.json(ok(serializeFavorites(rows)));
  }),
);

// Authoritative replace: the client sends its complete favorite set.
meRouter.put(
  "/favorites",
  asyncHandler(async (req, res) => {
    const userId = getUserId(res);
    const items = parseFavoriteItems(req.body?.items ?? req.body);
    const rows = await replaceFavorites(userId, items);
    res.json(ok(serializeFavorites(rows)));
  }),
);

meRouter.put(
  "/favorites/:type/:id",
  asyncHandler(async (req, res) => {
    const userId = getUserId(res);
    const type = parseFavoriteType(getRequiredParam(req.params.type, "type"));
    const id = parseFavoriteId(getRequiredParam(req.params.id, "id"));
    const rows = await addFavorite(userId, type, id);
    res.json(ok(serializeFavorites(rows)));
  }),
);

meRouter.delete(
  "/favorites/:type/:id",
  asyncHandler(async (req, res) => {
    const userId = getUserId(res);
    const type = parseFavoriteType(getRequiredParam(req.params.type, "type"));
    const id = parseFavoriteId(getRequiredParam(req.params.id, "id"));
    const rows = await removeFavorite(userId, type, id);
    res.json(ok(serializeFavorites(rows)));
  }),
);
