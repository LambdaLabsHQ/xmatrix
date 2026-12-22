import { storedIso } from "./stored-values.js";

export type CompactRecord<T extends Record<string, unknown>> = {
  [K in keyof T as undefined extends T[K] ? never : K]: T[K];
} & {
  [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>;
};

/**
 * Strips entries whose value is `undefined` from a plain record, replacing
 * repetitive conditional object spreads (`...(v ? { k: v } : {})`) across
 * PostgreSQL row serializers while preserving `null`, `false`, `0`, and `""`.
 */
export function compact<T extends Record<string, unknown>>(fields: T): CompactRecord<T> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) out[key] = value;
  }
  return out as CompactRecord<T>;
}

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
