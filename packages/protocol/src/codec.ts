import { utf8ByteLength } from "./hex.js";
import { isPlainRecord } from "./plain-record.js";
import { rfc3339TimestampEpochNanoseconds } from "./timestamp.js";

const OPT = Symbol("opt");

export type Decoder<T> = (value: unknown) => T | undefined;

export interface OptionalDecoder<T> {
  readonly [OPT]: true;
  readonly decode: Decoder<T>;
  readonly nullish?: boolean;
}

export type FieldDecoder<T = unknown> = Decoder<T> | OptionalDecoder<T>;

type DecodedShape<S extends Record<string, FieldDecoder>> = {
  [K in keyof S as S[K] extends OptionalDecoder<unknown> ? never : K]:
    S[K] extends Decoder<infer T> ? T : never;
} & {
  [K in keyof S as S[K] extends OptionalDecoder<unknown> ? K : never]?:
    S[K] extends OptionalDecoder<infer T> ? T : never;
};

type Flat<T> = { [K in keyof T]: T[K] };

export function opt<T>(decode: Decoder<T>, options?: { readonly nullish?: boolean }): OptionalDecoder<T> {
  return { [OPT]: true, decode, ...(options?.nullish ? { nullish: true } : {}) };
}

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return isPlainRecord(value) ? value : undefined;
}

export function hasOnlyKeys(record: Record<string, unknown>, allowed: readonly string[]): boolean {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) return false;
  }
  return true;
}

export function decodeRecord<S extends Record<string, FieldDecoder>>(
  value: unknown,
  shape: S,
  options?: { readonly exact?: boolean; readonly allowExtraKeys?: readonly string[] },
): Flat<DecodedShape<S>> | undefined {
  if (!isPlainRecord(value)) return undefined;
  const keys = Object.keys(shape);
  if (options?.exact) {
    const allowed = options.allowExtraKeys ? [...keys, ...options.allowExtraKeys] : keys;
    if (!hasOnlyKeys(value, allowed)) return undefined;
  }
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const field = shape[key]!;
    const raw = value[key];
    if (typeof field === "function") {
      const decoded = field(raw);
      if (decoded === undefined) return undefined;
      out[key] = decoded;
    } else if (raw !== undefined && !(field.nullish && raw === null)) {
      const decoded = field.decode(raw);
      if (decoded === undefined) return undefined;
      out[key] = decoded;
    }
  }
  return out as Flat<DecodedShape<S>>;
}

const CONTROL_CHAR_RE = /\p{Cc}/u;

export function str(maxLen?: number, options?: {
  readonly allowEmpty?: boolean;
  readonly trim?: boolean;
  readonly trimLen?: boolean;
  readonly exactTrim?: boolean;
  readonly maxCodePoints?: number;
  readonly noControlChars?: boolean;
  readonly maxBytes?: number;
  readonly pattern?: RegExp;
}): Decoder<string> {
  return (value: unknown) => {
    if (typeof value !== "string") return undefined;
    if (maxLen !== undefined && !options?.trimLen && value.length > maxLen) return undefined;
    const trimmed = value.trim();
    if (options?.exactTrim && trimmed !== value) return undefined;
    const out = options?.trim ? trimmed : value;
    if (!options?.allowEmpty && out.length === 0) return undefined;
    if (maxLen !== undefined && options?.trimLen && out.length > maxLen) return undefined;
    if (options?.maxCodePoints !== undefined && [...out].length > options.maxCodePoints) return undefined;
    if (options?.noControlChars && CONTROL_CHAR_RE.test(out)) return undefined;
    if (options?.maxBytes !== undefined && utf8ByteLength(out) > options.maxBytes) return undefined;
    if (options?.pattern && !options.pattern.test(out)) return undefined;
    return out;
  };
}

export const trimmedStr = (maxLen?: number, pattern?: RegExp): Decoder<string> =>
  str(maxLen, { trim: true, ...(pattern ? { pattern } : {}) });

/** @testonly */
export const anyStr = (maxLen?: number): Decoder<string> => str(maxLen, { allowEmpty: true });

export const nonNegInt: Decoder<number> = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;

export const posInt: Decoder<number> = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 1 ? value : undefined;

export const intRange = (min: number, max: number): Decoder<number> =>
  (value: unknown) =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max
      ? value
      : undefined;

export type CompactRecord<T extends Record<string, unknown>> = {
  [K in keyof T as undefined extends T[K] ? never : K]: T[K];
} & {
  [K in keyof T as undefined extends T[K] ? K : never]?: Exclude<T[K], undefined>;
};

export function compact<T extends Record<string, unknown>>(fields: T): CompactRecord<T> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) out[key] = value;
  }
  return out as CompactRecord<T>;
}

export const bool: Decoder<boolean> = (value: unknown) =>
  typeof value === "boolean" ? value : undefined;

export const lit = <const T extends string | number | boolean>(expected: T): Decoder<T> =>
  (value: unknown) => (value === expected ? expected : undefined);

export function oneOf<const T extends readonly (string | number)[]>(values: T): Decoder<T[number]> {
  const set = new Set<string | number>(values);
  return (value: unknown) =>
    (typeof value === "string" || typeof value === "number") && set.has(value)
      ? (value as T[number])
      : undefined;
}

export function isOneOf<const T extends readonly string[]>(values: T): (value: unknown) => value is T[number] {
  const set = new Set<string>(values);
  return (value: unknown): value is T[number] => typeof value === "string" && set.has(value);
}

export function arr<T>(
  item: Decoder<T>,
  options?: { readonly min?: number; readonly max?: number },
): Decoder<T[]> {
  return (value: unknown) => {
    if (!Array.isArray(value)) return undefined;
    if (options?.min !== undefined && value.length < options.min) return undefined;
    if (options?.max !== undefined && value.length > options.max) return undefined;
    const out: T[] = [];
    for (const entry of value) {
      const parsed = item(entry);
      if (parsed === undefined) return undefined;
      out.push(parsed);
    }
    return out;
  };
}

export function filterArr<T>(item: Decoder<T>, max?: number): Decoder<T[]> {
  return (value: unknown) => {
    if (!Array.isArray(value)) return undefined;
    const slice = max !== undefined ? value.slice(0, max) : value;
    const out: T[] = [];
    for (const entry of slice) {
      const parsed = item(entry);
      if (parsed !== undefined) out.push(parsed);
    }
    return out;
  };
}

/** @testonly */
export const isoTimestamp: Decoder<string> = (value: unknown) =>
  typeof value === "string" && rfc3339TimestampEpochNanoseconds(value) !== undefined ? value : undefined;
