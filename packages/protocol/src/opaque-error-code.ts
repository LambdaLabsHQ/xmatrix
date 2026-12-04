/**
 * Compile-time tainted machine error codes and stored failure reasons.
 *
 * Each type is a `unique symbol` at the TypeScript level (zero runtime cost:
 * values remain plain strings on the wire / JSON). Because `unique symbol` is
 * NOT assignable to `string`, `ReactNode`, `title?: string`, `+`, or template
 * literals (`${code}`), `tsc` rejects bare error-code leaks at compile time.
 *
 * Sanctioned ways out:
 *   1. User-facing primary text: `failureReasonCopy`, `wakeFailureCopy`,
 *      `launchFailureCopy`, `rebornFailureCopy`, `routingFailureCopy`.
 *   2. Folded Details / diagnostic slots only: `toDetailsErrorCode(code)` ->
 *      `detailsErrorCodeText(code)` (restricted to Details components by
 *      `scripts/check-problem-surface.mjs`).
 *   3. Protocol/DB/Hub/transport code: `errorCodeEquals`, `errorCodeStartsWith`,
 *      `rawErrorCodeForTransport`, `rawFailureReasonForTransport` (transport
 *      unboxers are forbidden in `apps/web/src/components/**`).
 */

declare const OPAQUE_ERROR_CODE_SYMBOL: unique symbol;
declare const OPAQUE_FAILURE_REASON_SYMBOL: unique symbol;
declare const DETAILS_ERROR_CODE_SYMBOL: unique symbol;

export type OpaqueErrorCode = typeof OPAQUE_ERROR_CODE_SYMBOL;
export type OpaqueFailureReason = typeof OPAQUE_FAILURE_REASON_SYMBOL;
export type DetailsErrorCode = typeof DETAILS_ERROR_CODE_SYMBOL;

/** Mark a bounded machine error code at a protocol/DB/Hub boundary. */
export function asOpaqueErrorCode(value: string): OpaqueErrorCode {
  return value as unknown as OpaqueErrorCode;
}

/** Mark a stored failure reason (`rest_reason`, raw reason text) at a boundary. */
export function asOpaqueFailureReason(value: string): OpaqueFailureReason {
  return value as unknown as OpaqueFailureReason;
}

/** Promote an opaque code into a folded-Details-only code. */
export function toDetailsErrorCode(value: OpaqueErrorCode | DetailsErrorCode | string): DetailsErrorCode {
  return value as unknown as DetailsErrorCode;
}

/**
 * Unbox a `DetailsErrorCode` to text for folded `<details>` / diagnostic views.
 * `scripts/check-problem-surface.mjs` restricts callers in `apps/web/src/**` to
 * sanctioned Details renderers.
 */
export function detailsErrorCodeText(value: DetailsErrorCode): string {
  return value as unknown as string;
}

/**
 * Unbox an `OpaqueErrorCode` for wire serialization, DB queries, Hub logic, or
 * protocol-internal catalog lookup. Forbidden in `apps/web/src/components/**`.
 */
export function rawErrorCodeForTransport(value: OpaqueErrorCode | string): string {
  return value as unknown as string;
}

/**
 * Unbox an `OpaqueFailureReason` for wire serialization, DB queries, or
 * protocol-internal parsing. Forbidden in `apps/web/src/components/**`.
 */
export function rawFailureReasonForTransport(value: OpaqueFailureReason | string): string {
  return value as unknown as string;
}

/** Compare an opaque error code against a literal without unboxing to `string`. */
export function errorCodeEquals(
  value: OpaqueErrorCode | DetailsErrorCode | string | undefined,
  expected: string,
): boolean {
  return (value as unknown as string | undefined) === expected;
}

/** Prefix check on an opaque error code without unboxing to `string`. */
export function errorCodeStartsWith(
  value: OpaqueErrorCode | DetailsErrorCode | string | undefined,
  prefix: string,
): boolean {
  const raw = value as unknown as string | undefined;
  return typeof raw === "string" && raw.startsWith(prefix);
}
