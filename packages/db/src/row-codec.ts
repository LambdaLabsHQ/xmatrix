import { storedIso } from "./stored-values.js";
export { compact, type CompactRecord } from "@xmatrix/protocol";

/** Optional non-empty string field decoded from a PostgreSQL row column. */
export function optStr(value: unknown): string | undefined {
  return value ? String(value) : undefined;
}

/** Optional non-empty trimmed string field decoded from a PostgreSQL row column. */
export function optTrimmed(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

/** Optional numeric field decoded from a PostgreSQL row column (preserves 0). */
export function optNum(value: unknown): number | undefined {
  return value === null || value === undefined ? undefined : Number(value);
}

/** Optional ISO-8601 timestamp decoded from a PostgreSQL `timestamptz` column. */
export function optIso(value: unknown): string | undefined {
  return value === null || value === undefined ? undefined : storedIso(value);
}

/** Nullable ISO-8601 timestamp decoded from a PostgreSQL `timestamptz` column. */
export function nullIso(value: unknown): string | null {
  return value === null || value === undefined ? null : storedIso(value);
}

/** Parses a JSON-encoded string-tuple pagination cursor of fixed `arity`. */
export function parseJsonCursor(value: unknown, arity: number): string[] | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed)
      && parsed.length === arity
      && parsed.every((item) => typeof item === "string")
      ? parsed as string[]
      : null;
  } catch {
    return null;
  }
}

/** Validates an optional optimistic-concurrency `expectedVersion` >= `minimum`. */
export function assertExpectedVersion(
  value: number | undefined,
  minimum: number,
  onInvalid: () => Error,
): void {
  if (value !== undefined && (!Number.isSafeInteger(value) || value < minimum)) {
    throw onInvalid();
  }
}

/** Parses a bounded integer page limit with a caller-supplied error factory. */
export function parseBoundedLimit(
  value: number | undefined,
  defaultLimit: number,
  maxLimit: number,
  onInvalid: () => Error,
): number {
  const limit = value ?? defaultLimit;
  if (!Number.isSafeInteger(limit) || limit < 1) throw onInvalid();
  return Math.min(limit, maxLimit);
}
