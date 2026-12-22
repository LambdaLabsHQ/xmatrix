/**
 * Single canonical classification table for PostgreSQL, node-postgres, and
 * Cloudflare Hyperdrive transport/connectivity failures.
 *
 * Every `@xmatrix/db` and `@xmatrix/hub` consumer (`client.ts`,
 * `connectivity-breaker.ts`, `database-failure-evidence.ts`,
 * `postgres-error-classification.ts`, `postgres-observability.ts`, and
 * `runtime-database-failure.ts`) derives its codes and driver/provider reasons
 * from this file so retries, circuit breakers, HTTP 503 vs 500 responses, and
 * diagnostics never drift.
 */

export const DATABASE_DRIVER_TERMINATION_REASONS = {
  pg_connection_terminated: "Connection terminated",
  pg_connection_terminated_unexpectedly: "Connection terminated unexpectedly",
  hyperdrive_egress_severed: "Egress connection severed outside of Hyperdrive",
} as const;

export type DatabaseDriverTerminationReason = keyof typeof DATABASE_DRIVER_TERMINATION_REASONS;

/**
 * Exact Cloudflare Hyperdrive `58000` messages whose generic SQLSTATE alone
 * cannot distinguish transport/pool outages from other errors.
 * https://developers.cloudflare.com/hyperdrive/observability/troubleshooting/
 */
export const HYPERDRIVE_PROVIDER_REASONS = {
  hyperdrive_internal: "Internal error.",
  hyperdrive_pool_acquire: "Failed to acquire a connection from the pool.",
  hyperdrive_connection_refused: "Server connection attempt failed: connection_refused",
} as const;

export type HyperdriveProviderReason = keyof typeof HYPERDRIVE_PROVIDER_REASONS;

export interface DatabaseDriverMessageSpec {
  readonly code: string;
  readonly driverReason?: DatabaseDriverTerminationReason;
  readonly providerReason?: HyperdriveProviderReason;
  /**
   * Whether a plain Error (without SQLSTATE) carrying this exact message is
   * positive driver evidence of a retryable transport outage even when not
   * wrapped with `databaseFailureEvidence`.
   */
  readonly retryablePlainMessage: boolean;
}

/**
 * Exact node-postgres and Hyperdrive driver failure messages mapped to their
 * canonical database error code and optional diagnostic reason.
 */
export const DATABASE_DRIVER_ERROR_MESSAGES: ReadonlyMap<string, DatabaseDriverMessageSpec> = new Map([
  ["Query read timeout", { code: "QUERY_READ_TIMEOUT", retryablePlainMessage: true }],
  ["Connection terminated", {
    code: "CONNECTION_TERMINATED",
    driverReason: "pg_connection_terminated",
    retryablePlainMessage: false,
  }],
  ["Connection terminated unexpectedly", {
    code: "CONNECTION_TERMINATED",
    driverReason: "pg_connection_terminated_unexpectedly",
    retryablePlainMessage: true,
  }],
  ["Egress connection severed outside of Hyperdrive", {
    code: "CONNECTION_TERMINATED",
    driverReason: "hyperdrive_egress_severed",
    retryablePlainMessage: false,
  }],
  ["Client has encountered a connection error and is not queryable", {
    code: "CONNECTION_UNUSABLE",
    retryablePlainMessage: true,
  }],
  ["Client was closed and is not queryable", {
    code: "CONNECTION_UNUSABLE",
    retryablePlainMessage: true,
  }],
  ["Connection terminated due to connection timeout", {
    code: "CONNECT_TIMEOUT",
    retryablePlainMessage: true,
  }],
  ["timeout exceeded when trying to connect", {
    code: "CONNECT_TIMEOUT",
    retryablePlainMessage: true,
  }],
  // Hyperdrive answers with generic 58000 when no origin slot is available or
  // origin TCP connect fails (XMATRIX-HUB-DC).
  ["Timed out while waiting for an open slot in the pool.", {
    code: "CONNECT_TIMEOUT",
    retryablePlainMessage: false,
  }],
  ["Failed to acquire a connection from the pool.", {
    code: "CONNECT_TIMEOUT",
    providerReason: "hyperdrive_pool_acquire",
    retryablePlainMessage: false,
  }],
  ["Server connection attempt failed: connection_refused", {
    code: "ECONNREFUSED",
    providerReason: "hyperdrive_connection_refused",
    retryablePlainMessage: false,
  }],
  ["Internal error.", {
    code: "58000",
    providerReason: "hyperdrive_internal",
    retryablePlainMessage: false,
  }],
]);

const HYPERDRIVE_PROVIDER_REASON_BY_MESSAGE: ReadonlyMap<string, HyperdriveProviderReason> = new Map(
  (Object.entries(HYPERDRIVE_PROVIDER_REASONS) as [HyperdriveProviderReason, string][])
    .map(([reason, message]) => [message, reason]),
);

export const HYPERDRIVE_PROVIDER_REASON_VALUES: ReadonlySet<string> = new Set(
  Object.keys(HYPERDRIVE_PROVIDER_REASONS),
);

/** Transport/connection codes where a request's outcome on the wire may be unknown. */
export const DATABASE_TRANSPORT_ERROR_CODES: ReadonlySet<string> = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETDOWN",
  "ENETUNREACH",
  "ENOTFOUND",
  "EPIPE",
  "ETIMEDOUT",
  "QUERY_READ_TIMEOUT",
  "CONNECTION_TERMINATED",
  "CONNECTION_UNUSABLE",
  "CONNECT_TIMEOUT",
]);

/** SQLSTATE codes indicating transient database capacity/startup rejection. */
export const DATABASE_CAPACITY_ERROR_CODES: ReadonlySet<string> = new Set([
  "53300",
  "57P03",
]);

/** SQLSTATE codes indicating a concurrent transaction conflict safe to replay immediately. */
export const DATABASE_TRANSACTION_CONFLICT_CODES: ReadonlySet<string> = new Set([
  "40001",
  "40P01",
]);

/** Codes that indicate the connectivity path to a shard failed and count toward the breaker. */
export const DATABASE_CONNECTIVITY_ERROR_CODES: ReadonlySet<string> = new Set([
  ...DATABASE_TRANSPORT_ERROR_CODES,
  ...DATABASE_CAPACITY_ERROR_CODES,
]);

/** Network/transport/breaker codes considered retryable by Hub HTTP & runtime boundaries. */
export const DATABASE_RETRYABLE_NETWORK_CODES: ReadonlySet<string> = new Set([
  ...DATABASE_TRANSPORT_ERROR_CODES,
  "DATABASE_COMMIT_UNKNOWN",
  "DATABASE_CIRCUIT_OPEN",
]);

/** Canonical non-SQLSTATE error codes preserved verbatim by evidence & observability sinks. */
export const DATABASE_EVIDENCE_CODES: ReadonlySet<string> = new Set([
  ...DATABASE_RETRYABLE_NETWORK_CODES,
  "DATABASE_CONTRACT_ERROR",
  "DATABASE_ROW_LIMIT_EXCEEDED",
  "BINDING_UNAVAILABLE",
  "DATABASE_ERROR",
]);

const SQLSTATE_CLASS_08_RE = /^08[0-9A-Z]{3}$/u;

export function isSqlstateClass08(code: string): boolean {
  return SQLSTATE_CLASS_08_RE.test(code.trim().toUpperCase());
}

export function isDatabaseConnectivityCode(code: string): boolean {
  const normalized = code.trim().toUpperCase();
  return DATABASE_CONNECTIVITY_ERROR_CODES.has(normalized) || SQLSTATE_CLASS_08_RE.test(normalized);
}

export function isDatabaseTransportCode(code: string): boolean {
  const normalized = code.trim().toUpperCase();
  return DATABASE_TRANSPORT_ERROR_CODES.has(normalized) || SQLSTATE_CLASS_08_RE.test(normalized);
}

export function isDatabaseRetryableEvidenceCode(code: string): boolean {
  const normalized = code.trim().toUpperCase();
  return DATABASE_RETRYABLE_NETWORK_CODES.has(normalized)
    || DATABASE_CAPACITY_ERROR_CODES.has(normalized)
    || DATABASE_TRANSACTION_CONFLICT_CODES.has(normalized)
    || SQLSTATE_CLASS_08_RE.test(normalized);
}

export function classifyHyperdriveProviderReason(error: unknown): HyperdriveProviderReason | undefined {
  if (!(error instanceof Error)) return undefined;
  const supplied = "code" in error && typeof error.code === "string" ? error.code : undefined;
  if (supplied !== undefined && supplied !== "58000") return undefined;
  return HYPERDRIVE_PROVIDER_REASON_BY_MESSAGE.get(error.message);
}

export function isRetryablePlainDatabaseDriverMessage(message: string): boolean {
  return DATABASE_DRIVER_ERROR_MESSAGES.get(message)?.retryablePlainMessage === true;
}

export function classifyDatabaseErrorCode(error: unknown, fallback = "database_error"): string {
  const supplied = error && typeof error === "object" && "code" in error &&
    typeof error.code === "string" && error.code.length <= 80 ? error.code : undefined;
  // Hyperdrive can attach PostgreSQL's generic 58000 to a transport failure.
  // Its exact driver message is more specific than that SQLSTATE, but never
  // overrides an explicit rejection such as authentication or a SQL defect.
  if (error instanceof Error && (supplied === undefined || supplied === "58000")) {
    const spec = DATABASE_DRIVER_ERROR_MESSAGES.get(error.message);
    if (spec) return spec.code;
  }
  if (supplied !== undefined) return supplied;
  return fallback;
}
