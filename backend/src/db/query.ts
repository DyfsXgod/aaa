import type { QueryResultRow } from "pg";
import { pool } from "../config/db";

export type QueryExecutor = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;
};

const defaultExecutor: QueryExecutor = {
  query: async (text, values = []) => pool.query(text, values),
};

const READ_ONLY_MAX_ATTEMPTS = 4;
const READ_ONLY_RETRY_DELAY_MS = 400;

export class ReadOnlyQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReadOnlyQueryError";
  }
}

type SqlToken =
  | { kind: "word"; value: string }
  | { kind: "quoted_identifier"; value: string }
  | { kind: "literal" }
  | { kind: "number" }
  | { kind: "punct"; value: string };

const FORBIDDEN_READ_ONLY_TOKENS = new Set([
  "insert",
  "update",
  "delete",
  "merge",
  "truncate",
  "create",
  "alter",
  "drop",
  "rename",
  "comment",
  "grant",
  "revoke",
  "copy",
  "call",
  "do",
  "vacuum",
  "analyze",
  "lock",
  "set",
  "reset",
  "begin",
  "start",
  "commit",
  "rollback",
  "savepoint",
  "release",
  "prepare",
  "execute",
  "deallocate",
  "listen",
  "notify",
  "unlisten",
  "load",
  "checkpoint",
  "reindex",
  "cluster",
  "refresh",
  "import",
  "into",
  "returning",
  "uescape",
]);

// Explicit deny-list is kept for clear diagnostics and to prevent accidental
// future expansion of the safe-function allowlist. Unknown functions are
// rejected independently by SAFE_READ_ONLY_FUNCTIONS below.
const FORBIDDEN_READ_ONLY_FUNCTIONS = new Set([
  "nextval",
  "setval",
  "pg_notify",
  "set_config",
  "dblink",
  "dblink_exec",
  "pg_advisory_lock",
  "pg_advisory_lock_shared",
  "pg_try_advisory_lock",
  "pg_try_advisory_lock_shared",
  "pg_advisory_unlock",
  "pg_advisory_unlock_shared",
  "pg_advisory_unlock_all",
  "pg_advisory_xact_lock",
  "pg_advisory_xact_lock_shared",
  "pg_try_advisory_xact_lock",
  "pg_try_advisory_xact_lock_shared",
  "pg_terminate_backend",
  "pg_cancel_backend",
  "pg_reload_conf",
  "pg_rotate_logfile",
  "lo_create",
  "lo_unlink",
  "lo_put",
  "lo_from_bytea",
  "lo_import",
  "lo_export",
  "pg_logical_emit_message",
  "pg_stat_reset",
  "pg_stat_reset_shared",
  "pg_stat_reset_single_table_counters",
  "pg_replication_origin_create",
  "pg_replication_origin_drop",
  "pg_replication_origin_advance",
  "pg_create_restore_point",
  "pg_switch_wal",
]);

// Retry is allowed only for functions whose read-only behavior is verified for
// the current FOOTLY SELECT queries. Add functions here only after review.
const SAFE_READ_ONLY_FUNCTIONS = new Set(["count", "lower"]);

// Keywords/constructs that may legitimately precede a parenthesized
// expression/subquery rather than being a function call. The set deliberately
// stays narrow: unknown identifiers followed by "(" are rejected as unknown
// functions.
const SAFE_PAREN_KEYWORDS = new Set([
  "all",
  "and",
  "any",
  "as",
  "by",
  "cast",
  "distinct",
  "else",
  "except",
  "exists",
  "from",
  "group",
  "having",
  "in",
  "intersect",
  "join",
  "lateral",
  "limit",
  "not",
  "offset",
  "on",
  "or",
  "order",
  "recursive",
  "select",
  "some",
  "then",
  "union",
  "using",
  "values",
  "when",
  "where",
  "with",
]);

function isIdentifierStart(character: string): boolean {
  return /[A-Za-z_]/.test(character);
}

function isIdentifierPart(character: string): boolean {
  return /[A-Za-z0-9_$]/.test(character);
}

function isHexDigit(character: string | undefined): boolean {
  return character !== undefined && /[0-9A-Fa-f]/.test(character);
}

function hasHexSequence(text: string, start: number, length: number): boolean {
  if (start + length > text.length) return false;
  for (let index = start; index < start + length; index += 1) {
    if (!isHexDigit(text[index])) return false;
  }
  return true;
}

function readSingleQuoted(
  text: string,
  startIndex: number,
  options: { backslashEscapes: boolean; unicodeEscapes: boolean },
): number {
  let index = startIndex;

  while (index < text.length) {
    const character = text[index];

    if (character === "'") {
      if (text[index + 1] === "'") {
        index += 2;
        continue;
      }
      return index + 1;
    }

    if (character === "\\") {
      if (options.backslashEscapes) {
        if (index + 1 >= text.length) {
          throw new ReadOnlyQueryError("Read-only query rejected: unterminated escape string.");
        }
        index += 2;
        continue;
      }
      if (options.unicodeEscapes) {
        const next = text[index + 1];
        if (next === "\\") {
          index += 2;
          continue;
        }
        if (next === "+") {
          if (!hasHexSequence(text, index + 2, 6)) {
            throw new ReadOnlyQueryError(
              "Read-only query rejected: invalid Unicode escape sequence in U& string.",
            );
          }
          index += 8;
          continue;
        }
        if (hasHexSequence(text, index + 1, 4)) {
          index += 5;
          continue;
        }
        throw new ReadOnlyQueryError(
          "Read-only query rejected: invalid Unicode escape sequence in U& string.",
        );
      }
    }

    index += 1;
  }

  throw new ReadOnlyQueryError("Read-only query rejected: unterminated string literal.");
}

function readQuotedIdentifier(text: string, startIndex: number): { value: string; end: number } {
  let index = startIndex;
  let value = "";

  while (index < text.length) {
    const character = text[index];
    if (character === '"') {
      if (text[index + 1] === '"') {
        value += '"';
        index += 2;
        continue;
      }
      return { value, end: index + 1 };
    }
    value += character;
    index += 1;
  }

  throw new ReadOnlyQueryError("Read-only query rejected: unterminated quoted identifier.");
}

function tokenizeSql(text: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  let index = 0;

  while (index < text.length) {
    const character = text[index];

    if (/\s/.test(character)) {
      index += 1;
      continue;
    }

    if (character === "-" && text[index + 1] === "-") {
      index += 2;
      while (index < text.length && text[index] !== "\n" && text[index] !== "\r") {
        index += 1;
      }
      continue;
    }

    if (character === "/" && text[index + 1] === "*") {
      let depth = 1;
      index += 2;
      while (index < text.length && depth > 0) {
        if (text[index] === "/" && text[index + 1] === "*") {
          depth += 1;
          index += 2;
        } else if (text[index] === "*" && text[index + 1] === "/") {
          depth -= 1;
          index += 2;
        } else {
          index += 1;
        }
      }
      if (depth > 0) {
        throw new ReadOnlyQueryError("Read-only query rejected: unterminated block comment.");
      }
      continue;
    }

    if (character === "'") {
      index = readSingleQuoted(text, index + 1, {
        backslashEscapes: false,
        unicodeEscapes: false,
      });
      tokens.push({ kind: "literal" });
      continue;
    }

    if (character === '"') {
      const quoted = readQuotedIdentifier(text, index + 1);
      tokens.push({ kind: "quoted_identifier", value: quoted.value });
      index = quoted.end;
      continue;
    }

    if ((character === "E" || character === "e") && text[index + 1] === "'") {
      index = readSingleQuoted(text, index + 2, {
        backslashEscapes: true,
        unicodeEscapes: false,
      });
      tokens.push({ kind: "literal" });
      continue;
    }

    if ((character === "U" || character === "u") && text[index + 1] === "&") {
      if (text[index + 2] === "'") {
        index = readSingleQuoted(text, index + 3, {
          backslashEscapes: false,
          unicodeEscapes: true,
        });
        tokens.push({ kind: "literal" });
        continue;
      }
      if (text[index + 2] === '"') {
        throw new ReadOnlyQueryError(
          "Read-only query rejected: Unicode-escaped quoted identifiers are not allowed.",
        );
      }
    }

    if (character === "$") {
      const delimiterMatch = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(text.slice(index));
      if (delimiterMatch) {
        const delimiter = delimiterMatch[0];
        const end = text.indexOf(delimiter, index + delimiter.length);
        if (end === -1) {
          throw new ReadOnlyQueryError("Read-only query rejected: unterminated dollar-quoted string.");
        }
        tokens.push({ kind: "literal" });
        index = end + delimiter.length;
        continue;
      }
      // PostgreSQL positional parameter marker ($1, $2, ...): the number is
      // tokenized separately; the marker itself cannot affect statement kind.
      index += 1;
      continue;
    }

    if (isIdentifierStart(character)) {
      let end = index + 1;
      while (end < text.length && isIdentifierPart(text[end])) {
        end += 1;
      }
      // PostgreSQL folds unquoted identifiers to lower case.
      tokens.push({ kind: "word", value: text.slice(index, end).toLowerCase() });
      index = end;
      continue;
    }

    if (/[0-9]/.test(character)) {
      let end = index + 1;
      while (end < text.length && /[0-9A-Za-z_.]/.test(text[end])) {
        end += 1;
      }
      tokens.push({ kind: "number" });
      index = end;
      continue;
    }

    if (character === ":" && text[index + 1] === ":") {
      tokens.push({ kind: "punct", value: "::" });
      index += 2;
      continue;
    }

    tokens.push({ kind: "punct", value: character });
    index += 1;
  }

  return tokens;
}

function isIdentifierToken(token: SqlToken | undefined): token is Extract<SqlToken, { kind: "word" | "quoted_identifier" }> {
  return token !== undefined && (token.kind === "word" || token.kind === "quoted_identifier");
}

function normalizedIdentifier(token: Extract<SqlToken, { kind: "word" | "quoted_identifier" }>): string {
  // Unquoted identifiers are already folded to lower case during tokenization;
  // quoted identifiers preserve exact case and embedded quotes.
  return token.value;
}

/**
 * Validates that a SQL text is a single, provably safe read-only statement
 * before it is allowed into the retry loop.
 *
 * The guard scans the complete token stream (ignoring comments, string
 * literals and dollar-quoted strings), rejects DML/DDL/multiple statements,
 * data-modifying CTEs, row locking, SELECT INTO, and any function call outside
 * the reviewed SAFE_READ_ONLY_FUNCTIONS allowlist. Quoted identifiers are
 * normalized using PostgreSQL identifier rules, so "nextval" and
 * "pg_catalog"."nextval" cannot bypass the function check.
 */
export function assertReadOnlyQuery(text: string): void {
  if (typeof text !== "string" || text.trim().length === 0) {
    throw new ReadOnlyQueryError("Read-only query rejected: SQL text is empty.");
  }

  const tokens = tokenizeSql(text);
  if (tokens.length === 0) {
    throw new ReadOnlyQueryError("Read-only query rejected: SQL text has no statement.");
  }

  const last = tokens[tokens.length - 1];
  if (last.kind === "punct" && last.value === ";") {
    tokens.pop();
  }
  if (tokens.length === 0) {
    throw new ReadOnlyQueryError("Read-only query rejected: SQL text has no statement.");
  }
  if (tokens.some((token) => token.kind === "punct" && token.value === ";")) {
    throw new ReadOnlyQueryError("Read-only query rejected: multiple SQL statements are not allowed.");
  }

  const first = tokens[0];
  if (first.kind !== "word" || (first.value !== "select" && first.value !== "with")) {
    throw new ReadOnlyQueryError(
      "Read-only query rejected: statement must start with SELECT or WITH.",
    );
  }
  if (
    first.value === "with" &&
    !tokens.some((token) => token.kind === "word" && token.value === "select")
  ) {
    throw new ReadOnlyQueryError("Read-only query rejected: WITH statement has no SELECT query.");
  }

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.kind !== "word") continue;

    if (FORBIDDEN_READ_ONLY_TOKENS.has(token.value)) {
      throw new ReadOnlyQueryError(`Read-only query rejected: forbidden SQL token "${token.value}".`);
    }

    if (token.value === "for") {
      const next = tokens[index + 1];
      if (
        next !== undefined &&
        next.kind === "word" &&
        (next.value === "update" ||
          next.value === "share" ||
          next.value === "no" ||
          next.value === "key")
      ) {
        throw new ReadOnlyQueryError("Read-only query rejected: row-locking clause is not allowed.");
      }
    }
  }

  // Inspect every "(" preceded by an identifier chain. Unknown functions and
  // schema-qualified functions outside pg_catalog are rejected.
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.kind !== "punct" || token.value !== "(") continue;

    const previousIndex = index - 1;
    const previous = tokens[previousIndex];
    if (!isIdentifierToken(previous)) continue;

    const parts: Array<Extract<SqlToken, { kind: "word" | "quoted_identifier" }>> = [previous];
    let cursor = previousIndex - 1;
    while (
      cursor >= 1 &&
      tokens[cursor].kind === "punct" &&
      (tokens[cursor] as Extract<SqlToken, { kind: "punct" }>).value === "." &&
      isIdentifierToken(tokens[cursor - 1])
    ) {
      parts.unshift(tokens[cursor - 1] as Extract<SqlToken, { kind: "word" | "quoted_identifier" }>);
      cursor -= 2;
    }

    const isQualified = parts.length > 1;
    if (!isQualified && previous.kind === "word" && SAFE_PAREN_KEYWORDS.has(previous.value)) {
      continue;
    }

    if (!isQualified && previous.kind === "word" && previous.value === "filter") {
      const beforeFilter = tokens[previousIndex - 1];
      if (beforeFilter !== undefined && beforeFilter.kind === "punct" && beforeFilter.value === ")") {
        continue;
      }
    }

    if (!isQualified && previous.kind === "word" && previous.value === "over") {
      const beforeOver = tokens[previousIndex - 1];
      if (beforeOver !== undefined && beforeOver.kind === "punct" && beforeOver.value === ")") {
        continue;
      }
    }

    if (parts.length > 2) {
      throw new ReadOnlyQueryError(
        "Read-only query rejected: unsupported qualified function name.",
      );
    }

    let functionToken: Extract<SqlToken, { kind: "word" | "quoted_identifier" }>;
    if (parts.length === 2) {
      const schemaName = normalizedIdentifier(parts[0]);
      if (schemaName !== "pg_catalog") {
        throw new ReadOnlyQueryError(
          `Read-only query rejected: function schema "${schemaName}" is not allowed.`,
        );
      }
      functionToken = parts[1];
    } else {
      functionToken = parts[0];
    }

    const functionName = normalizedIdentifier(functionToken);
    if (FORBIDDEN_READ_ONLY_FUNCTIONS.has(functionName)) {
      throw new ReadOnlyQueryError(`Read-only query rejected: forbidden function "${functionName}".`);
    }
    if (!SAFE_READ_ONLY_FUNCTIONS.has(functionName)) {
      throw new ReadOnlyQueryError(`Read-only query rejected: unknown function "${functionName}".`);
    }
  }
}

function isTransientNetworkError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  if (
    typeof code === "string" &&
    ["ECONNRESET", "ETIMEDOUT", "EPIPE", "ECONNREFUSED"].includes(code)
  ) {
    return true;
  }
  const message = (error as { message?: unknown }).message;
  return typeof message === "string" && /timeout exceeded when trying to connect/i.test(message);
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function asRows<T extends QueryResultRow>(value: { rows: unknown[] }): T[] {
  return value.rows as T[];
}

/**
 * Executes a query exactly once. Intended for writes and for anything whose
 * safety for automatic retry is not explicitly guaranteed.
 */
export async function queryRows<T extends QueryResultRow>(
  text: string,
  values: unknown[] = [],
  executor: QueryExecutor = defaultExecutor,
): Promise<T[]> {
  const result = await executor.query(text, values);
  return asRows<T>(result);
}

/**
 * Executes a query exactly once and returns its first row or null.
 */
export async function queryOne<T extends QueryResultRow>(
  text: string,
  values: unknown[] = [],
  executor: QueryExecutor = defaultExecutor,
): Promise<T | null> {
  const rows = await queryRows<T>(text, values, executor);
  return rows[0] ?? null;
}

/**
 * Executes a validated read-only query and retries it on transient network
 * errors. SQL errors (for example 23505/42P01) are never retried.
 */
export async function queryRowsReadOnly<T extends QueryResultRow>(
  text: string,
  values: unknown[] = [],
  executor: QueryExecutor = defaultExecutor,
): Promise<T[]> {
  assertReadOnlyQuery(text);

  for (let attempt = 1; attempt <= READ_ONLY_MAX_ATTEMPTS; attempt += 1) {
    try {
      const result = await executor.query(text, values);
      return asRows<T>(result);
    } catch (error) {
      if (!isTransientNetworkError(error) || attempt === READ_ONLY_MAX_ATTEMPTS) {
        throw error;
      }
      console.warn(
        `[db] transient read error (attempt ${attempt}/${READ_ONLY_MAX_ATTEMPTS}): ` +
          `${(error as { code?: string; message?: string }).code ?? (error as { message?: string }).message ?? "unknown"}; retrying...`,
      );
      await sleep(READ_ONLY_RETRY_DELAY_MS * attempt);
    }
  }

  throw new Error("Read-only query failed without an error");
}

/**
 * Executes a validated read-only query and returns its first row or null,
 * retrying only transient network errors.
 */
export async function queryOneReadOnly<T extends QueryResultRow>(
  text: string,
  values: unknown[] = [],
  executor: QueryExecutor = defaultExecutor,
): Promise<T | null> {
  const rows = await queryRowsReadOnly<T>(text, values, executor);
  return rows[0] ?? null;
}
