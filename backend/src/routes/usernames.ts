import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { ok } from "../utils/http";
import { AppError } from "../middleware/error";
import { isUsernameAvailable } from "../services/usersService";
import { validateUsername } from "../services/username";

export const usernamesRouter = Router();

/**
 * Public availability check used during registration. The authoritative
 * check still happens in PATCH /api/me under a transaction/advisory lock and
 * (once applied) the database unique index.
 */
usernamesRouter.get(
  "/available",
  asyncHandler(async (req, res) => {
    const raw = req.query.username;
    if (typeof raw !== "string") {
      throw new AppError("username query parameter is required", {
        statusCode: 400,
        expose: true,
      });
    }

    const validation = validateUsername(raw);
    if (!validation.ok) {
      res.json(ok({ available: false, valid: false, username: raw.trim() }));
      return;
    }

    const available = await isUsernameAvailable(validation.username);
    res.json(ok({ available, valid: true, username: validation.username }));
  }),
);
