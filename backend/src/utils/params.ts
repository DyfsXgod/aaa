import { AppError } from "../middleware/error";

export function getRequiredParam(value: string | string[] | undefined, name: string): string {
  if (typeof value === "string" && value.trim()) return value;
  if (Array.isArray(value) && typeof value[0] === "string" && value[0].trim()) return value[0];
  throw new AppError(`Invalid route parameter: ${name}`, { statusCode: 400, expose: true });
}
