import { utf8ByteLength } from "@xmatrix/protocol";

/**
 * The readers a command authority validates request fields with. Each throws
 * `invalid(field)` for a value it refuses, so every authority keeps its own
 * error type and code.
 */
export function commandFields(invalid: (field: string) => Error) {
  const fields = {
    /** A required string, trimmed, of at most `maximum` UTF-8 bytes. */
    text(value: unknown, field: string, maximum = 300): string {
      const result = typeof value === "string" ? value.trim() : "";
      if (!result || utf8ByteLength(result) > maximum) throw invalid(field);
      return result;
    },
    /** A safe integer no smaller than `minimum` and no larger than `maximum`. */
    integer(value: unknown, field: string, minimum = 0, maximum = Number.MAX_SAFE_INTEGER): number {
      const result = Number(value);
      if (!Number.isSafeInteger(result) || result < minimum || result > maximum) throw invalid(field);
      return result;
    },
    /** A safe positive integer (>= 1). */
    positive(value: unknown, field: string, maximum = Number.MAX_SAFE_INTEGER): number {
      if (!Number.isSafeInteger(value) || Number(value) < 1 || Number(value) > maximum) throw invalid(field);
      return Number(value);
    },
    /** A safe non-negative integer (>= 0). */
    nonnegative(value: unknown, field: string): number {
      if (!Number.isSafeInteger(value) || Number(value) < 0) throw invalid(field);
      return Number(value);
    },
    /** A 64-character lowercase SHA-256 hex digest. */
    hexDigest(value: unknown, field: string): string {
      const result = fields.text(value, field, 64);
      if (!/^[0-9a-f]{64}$/u.test(result)) throw invalid(field);
      return result;
    },
    /** A bounded parseable timestamp normalized to ISO-8601. */
    timestamp(value: unknown, field: string): string {
      const date = new Date(fields.text(value, field, 64));
      if (!Number.isFinite(date.getTime())) throw invalid(field);
      return date.toISOString();
    },
    /** A JSON object: not null and not an array. */
    object(value: unknown, field: string): Record<string, unknown> {
      if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid(field);
      return value as Record<string, unknown>;
    },
    /** The user or Agent a command acts for; a principal of any other kind is `forbidden()`. */
    principal(value: unknown, forbidden: () => Error): { kind: "user" | "agent"; id: string } {
      const principal = fields.object(value, "principal");
      if (principal.kind !== "user" && principal.kind !== "agent") throw forbidden();
      return { kind: principal.kind, id: fields.text(principal.id, "principal.id") };
    },
  };
  return fields;
}
