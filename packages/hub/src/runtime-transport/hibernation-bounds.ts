import { isPlainRecord, utf8ByteLength } from "@xmatrix/protocol";
import { isValidIsoDate, omitUndefined } from "./relay-socket-port-shared";

export const RUNTIME_HIBERNATION_MAX_ATTACHMENT_BYTES = 16_384;
export const RUNTIME_HIBERNATION_MAX_FIELD_BYTES = 512;
export const RUNTIME_HIBERNATION_MAX_AGE_MS = 15 * 60_000;
export const RUNTIME_HIBERNATION_RESTORE_GRACE_MS = 7 * 24 * 60 * 60_000;

export const hibernationRecord = isPlainRecord;
export const hibernationValidDate = isValidIsoDate;

export function hibernationHasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  return Object.keys(value).every((key) => allowed.has(key));
}

export function hibernationHasExactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && hibernationHasOnlyKeys(value, keys);
}

export function hibernationValidExpiry(value: unknown): value is string {
  const now = Date.now();
  const expires = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(expires) &&
    expires > now - RUNTIME_HIBERNATION_RESTORE_GRACE_MS &&
    expires <= now + RUNTIME_HIBERNATION_MAX_AGE_MS + 1_000;
}

export function hibernationBoundedString(
  value: unknown,
  maxBytes = RUNTIME_HIBERNATION_MAX_FIELD_BYTES,
): value is string {
  return typeof value === "string" && value.length > 0 && utf8ByteLength(value) <= maxBytes;
}

function varintByteLength(n: number): number {
  let bytes = 1;
  let value = n >>> 0;
  while (value >= 0x80) {
    value >>>= 7;
    bytes += 1;
  }
  return bytes;
}

function v8StringMaxBytes(value: string): number {
  for (let i = 0; i < value.length; i += 1) {
    if (value.charCodeAt(i) > 0xff) {
      const byteLength = value.length * 2;
      return 2 + varintByteLength(byteLength) + byteLength;
    }
  }
  return 1 + varintByteLength(value.length) + value.length;
}

/** Sound upper bound on V8's `ValueSerializer` byte size for JSON-shaped hibernation attachments. */
export function hibernationStructuredCloneMaxBytes(value: unknown): number {
  const active = new Set<object>();
  const walk = (current: unknown): number => {
    if (current === null || current === undefined || typeof current === "boolean") return 1;
    if (typeof current === "number") return 9;
    if (typeof current === "string") return v8StringMaxBytes(current);
    if (typeof current !== "object" || active.has(current)) return Number.POSITIVE_INFINITY;
    active.add(current);
    try {
      if (Array.isArray(current)) {
        let total = 1 + varintByteLength(current.length);
        for (let i = 0; i < current.length; i += 1) {
          total += walk(current[i]);
          if (!Number.isFinite(total)) return Number.POSITIVE_INFINITY;
        }
        return total + 1 + varintByteLength(0) + varintByteLength(current.length);
      }
      const keys = Object.keys(current);
      let total = 1;
      for (let i = 0; i < keys.length; i += 1) {
        total += v8StringMaxBytes(keys[i]) + walk((current as Record<string, unknown>)[keys[i]]);
        if (!Number.isFinite(total)) return Number.POSITIVE_INFINITY;
      }
      return total + 1 + varintByteLength(keys.length);
    } finally {
      active.delete(current);
    }
  };
  return 2 + walk(value);
}

export function hibernationBoundedJson(value: unknown): boolean {
  try {
    return utf8ByteLength(JSON.stringify(value)) <= RUNTIME_HIBERNATION_MAX_ATTACHMENT_BYTES &&
      hibernationStructuredCloneMaxBytes(value) <= RUNTIME_HIBERNATION_MAX_ATTACHMENT_BYTES;
  } catch {
    return false;
  }
}

export function nextRuntimeHibernationExpiry(): string {
  return new Date(Date.now() + RUNTIME_HIBERNATION_MAX_AGE_MS).toISOString();
}

export function parseHibernationEnvelope(
  value: unknown,
  domain: string,
): { expiresAt: string; session: Record<string, unknown> } | undefined {
  if (!hibernationRecord(value) || !hibernationHasExactKeys(value, ["version", "domain", "expiresAt", "session"]) ||
      value.version !== 1 || value.domain !== domain || !hibernationValidExpiry(value.expiresAt) ||
      !hibernationBoundedJson(value) || !hibernationRecord(value.session)) {
    return undefined;
  }
  return { expiresAt: value.expiresAt, session: value.session };
}

export function serializeHibernationEnvelope<T>(
  domain: string,
  session: unknown,
  parse: (value: unknown) => T | undefined,
  label: string,
): T {
  const parsed = parse({ version: 1, domain, expiresAt: nextRuntimeHibernationExpiry(), session });
  if (!parsed) throw new Error(`${label} session cannot be serialized as a bounded hibernation attachment`);
  return parsed;
}

export function hibernationClientVersions(session: Record<string, unknown>): {
  clientVersion?: string;
  clientProtocolVersion?: number;
} {
  return omitUndefined({
    clientVersion: typeof session.clientVersion === "string" ? session.clientVersion : undefined,
    clientProtocolVersion: typeof session.clientProtocolVersion === "number" ? session.clientProtocolVersion : undefined,
  });
}
