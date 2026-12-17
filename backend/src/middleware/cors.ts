import cors, { type CorsOptions } from "cors";
import { isCorsOriginAllowed } from "../config/cors";
import { AppError } from "./error";

export const CORS_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
export const CORS_ALLOWED_HEADERS = ["Content-Type", "Authorization"];

export function createCorsOptions(
  origins: readonly string[],
  patterns: readonly RegExp[],
  devOrigins: readonly string[] = [],
): CorsOptions {
  return {
    origin(origin, callback) {
      // Allow non-browser tools (no Origin header), same-origin calls, exact
      // local development origins, exact configured origins, and controlled
      // HTTPS patterns. The cors package reflects the exact allowed Origin
      // (never "*") because the callback returns true below.
      if (isCorsOriginAllowed(origin, origins, patterns, devOrigins)) {
        callback(null, true);
        return;
      }

      callback(
        new AppError("Origin is not allowed by CORS", {
          statusCode: 403,
          expose: true,
        }),
      );
    },
    methods: CORS_METHODS,
    allowedHeaders: CORS_ALLOWED_HEADERS,
    optionsSuccessStatus: 204,
  };
}

export function createCorsMiddleware(
  origins: readonly string[],
  patterns: readonly RegExp[],
  devOrigins: readonly string[] = [],
) {
  return cors(createCorsOptions(origins, patterns, devOrigins));
}
