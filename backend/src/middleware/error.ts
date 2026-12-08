import type { NextFunction, Request, Response } from "express";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly expose: boolean;
  public readonly details?: unknown;

  constructor(
    message: string,
    options?: { statusCode?: number; expose?: boolean; details?: unknown; cause?: unknown },
  ) {
    super(message, options?.cause ? { cause: options.cause } : undefined);
    this.name = "AppError";
    this.statusCode = options?.statusCode ?? 500;
    this.expose = options?.expose ?? this.statusCode < 500;
    this.details = options?.details;
  }
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError("Route not found", { statusCode: 404, expose: true }));
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Unexpected error";
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const appError = error instanceof AppError ? error : null;
  const statusCode = appError ? appError.statusCode : 500;
  const expose = appError ? appError.expose : false;
  const message = expose ? getErrorMessage(error) : "Internal server error";

  if (statusCode >= 500) {
    console.error("[api] Unhandled error", error);
  }

  const payload: {
    error: {
      message: string;
      statusCode: number;
      details?: unknown;
    };
  } = {
    error: {
      message,
      statusCode,
    },
  };

  if (appError && appError.details !== undefined && expose) {
    payload.error.details = appError.details;
  }

  res.status(statusCode).json(payload);
}
