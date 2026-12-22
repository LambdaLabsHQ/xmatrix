import {
  isValidCommandPrincipalKind,
  validateCommandHexDigest,
  validateCommandInteger,
  validateCommandNonnegative,
  validateCommandPositive,
  validateCommandText,
} from "#mbt/db_core";

/**
 * The readers a command authority validates request fields with. Each throws
 * `invalid(field)` for a value it refuses, so every authority keeps its own
 * error type and code.
 */
export function commandFields(invalid: (field: string) => Error) {
  const fields = {
    /** A required string, trimmed, of at most `maximum` UTF-8 bytes. */
    text(value: unknown, field: string, maximum = 300): string {
      const result = typeof value === "string" ? validateCommandText(value, maximum) : undefined;
      if (result === undefined) throw invalid(field);
      return result;
    },
    /** A safe integer no smaller than `minimum` and no larger than `maximum`. */
    integer(value: unknown, field: string, minimum = 0, maximum = Number.MAX_SAFE_INTEGER): number {
      const result = Number(value);
      if (!validateCommandInteger(result, minimum, maximum)) throw invalid(field);
      return result;
    },
    /** A safe positive integer (>= 1). */
    positive(value: unknown, field: string, maximum = Number.MAX_SAFE_INTEGER): number {
      if (typeof value !== "number" || !validateCommandPositive(value, maximum)) throw invalid(field);
      return value;
    },
    /** A safe non-negative integer (>= 0). */
    nonnegative(value: unknown, field: string): number {
      if (typeof value !== "number" || !validateCommandNonnegative(value)) throw invalid(field);
      return value;
    },
    /** A 64-character lowercase SHA-256 hex digest. */
    hexDigest(value: unknown, field: string): string {
      const result = typeof value === "string" ? validateCommandHexDigest(value) : undefined;
      if (result === undefined) throw invalid(field);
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
      if (typeof principal.kind !== "string" || !isValidCommandPrincipalKind(principal.kind)) throw forbidden();
      return {
        kind: principal.kind as "user" | "agent",
        id: fields.text(principal.id, "principal.id"),
      };
    },
  };
  return fields;
}
