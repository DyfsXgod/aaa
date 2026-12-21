export type InternalMatchStatus = "live" | "halftime" | "scheduled" | "finished";
export type InternalMatchEventType = "goal" | "yellow" | "red" | "sub" | "chance" | "var" | "whistle";

const FINISHED_STATUSES = new Set(["FT", "AET", "PEN", "CANC", "ABD", "AWD", "WO"]);
const HALFTIME_STATUSES = new Set(["HT"]);
const LIVE_STATUSES = new Set(["1H", "2H", "ET", "BT", "P", "LIVE", "SUSP", "INT"]);

/**
 * Maps API-Football `fixture.status.short` to the four statuses FOOTLY already
 * exposes. Postponed/unknown matches stay "scheduled"; cancelled/awarded
 * matches are terminal and therefore become "finished".
 */
export function mapFixtureStatus(short: string | null | undefined): InternalMatchStatus {
  const value = (short ?? "").toUpperCase();
  if (FINISHED_STATUSES.has(value)) return "finished";
  if (HALFTIME_STATUSES.has(value)) return "halftime";
  if (LIVE_STATUSES.has(value)) return "live";
  return "scheduled";
}

export function mapFixtureMinute(elapsed: number | null | undefined): number | null {
  if (typeof elapsed !== "number" || !Number.isFinite(elapsed) || elapsed < 0) return null;
  return Math.min(130, Math.round(elapsed));
}

export function mapEventType(type: string, detail: string): InternalMatchEventType | null {
  const normalizedType = type.trim().toLowerCase();
  const normalizedDetail = detail.trim().toLowerCase();

  if (normalizedType === "goal") return "goal";
  if (normalizedType === "subst") return "sub";
  if (normalizedType === "var") return "var";

  if (normalizedType === "card") {
    if (normalizedDetail.includes("red")) return "red";
    if (normalizedDetail.includes("yellow")) return "yellow";
    return "yellow";
  }

  // API-Football also reports missed penalties and other events; FOOTLY only
  // stores the five visual types above, so unknown events are skipped.
  return null;
}

export function seasonLabelFromStartYear(startYear: number): string {
  const nextYear = (startYear + 1) % 100;
  return `${startYear}/${String(nextYear).padStart(2, "0")}`;
}

export function seasonStartYearFromLabel(label: string): number | null {
  const match = /^(\d{4})\/(\d{2})$/.exec(label.trim());
  if (!match) return null;
  return Number.parseInt(match[1], 10);
}

/** European season starts in July; January–June belongs to the previous year. */
export function currentSeasonStartYear(now: Date = new Date()): number {
  const month = now.getUTCMonth() + 1;
  return month >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

function utcDayStart(timestamp: number): number {
  const date = new Date(timestamp);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function formatDateLabel(kickoff: Date, now: Date = new Date()): string {
  const dayDifference = Math.round((utcDayStart(kickoff.getTime()) - utcDayStart(now.getTime())) / 86_400_000);
  if (dayDifference === 0) return "Today";
  if (dayDifference === 1) return "Tomorrow";
  if (dayDifference === -1) return "Yesterday";

  const formatter = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
  return formatter.format(kickoff);
}

export function formatTimeLabel(kickoff: Date): string {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
  return formatter.format(kickoff);
}

export function parseStatValue(value: string | number | null | undefined): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;

  const cleaned = value.replace("%", "").trim();
  if (!cleaned) return null;

  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function roundTo(value: number | null, decimals: number): number | null {
  if (value === null) return null;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function normalizeName(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}
