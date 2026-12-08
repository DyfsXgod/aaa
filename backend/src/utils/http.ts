export interface ApiSuccess<T> {
  data: T;
}

export function ok<T>(data: T): ApiSuccess<T> {
  return { data };
}

export function toIsoString(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
    return value;
  }
  throw new Error("Invalid date value");
}

export function toNumber(value: unknown, field: string): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  throw new Error(`Invalid numeric value for ${field}`);
}

export function toNullableNumber(value: unknown, field: string): number | null {
  if (value === null || value === undefined) return null;
  return toNumber(value, field);
}

export function toStringArray(value: unknown, field: string): string[] {
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value;
  }
  throw new Error(`Invalid string array for ${field}`);
}
