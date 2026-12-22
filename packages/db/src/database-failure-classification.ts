import {
  classifyDatabaseErrorCodeFields,
  classifyHyperdriveProviderReasonFields,
  databaseFailureCodeTables,
  isDatabaseConnectivityCode as mbtIsDatabaseConnectivityCode,
  isDatabaseRetryableEvidenceCode as mbtIsDatabaseRetryableEvidenceCode,
  isDatabaseTransportCode as mbtIsDatabaseTransportCode,
  isRetryablePlainDatabaseDriverMessage as mbtIsRetryablePlainDatabaseDriverMessage,
  isSqlstateClass08 as mbtIsSqlstateClass08,
} from "#mbt/db_core";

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

export const HYPERDRIVE_PROVIDER_REASON_VALUES: ReadonlySet<string> = new Set(
  Object.keys(HYPERDRIVE_PROVIDER_REASONS),
);

const CODE_TABLES = databaseFailureCodeTables();

/** SQLSTATE codes indicating transient database capacity/startup rejection. */
export const DATABASE_CAPACITY_ERROR_CODES: ReadonlySet<string> = new Set(
  CODE_TABLES.capacity_codes,
);

/** SQLSTATE codes indicating a concurrent transaction conflict safe to replay immediately. */
export const DATABASE_TRANSACTION_CONFLICT_CODES: ReadonlySet<string> = new Set(
  CODE_TABLES.transaction_conflict_codes,
);

/** Network/transport/breaker codes considered retryable by Hub HTTP & runtime boundaries. */
export const DATABASE_RETRYABLE_NETWORK_CODES: ReadonlySet<string> = new Set(
  CODE_TABLES.retryable_network_codes,
);

/** Canonical non-SQLSTATE error codes preserved verbatim by evidence & observability sinks. */
export const DATABASE_EVIDENCE_CODES: ReadonlySet<string> = new Set(
  CODE_TABLES.evidence_codes,
);

export function isSqlstateClass08(code: string): boolean {
  return mbtIsSqlstateClass08(code);
}

export function isDatabaseConnectivityCode(code: string): boolean {
  return mbtIsDatabaseConnectivityCode(code);
}

export function isDatabaseTransportCode(code: string): boolean {
  return mbtIsDatabaseTransportCode(code);
}

export function isDatabaseRetryableEvidenceCode(code: string): boolean {
  return mbtIsDatabaseRetryableEvidenceCode(code);
}

export function classifyHyperdriveProviderReason(error: unknown): HyperdriveProviderReason | undefined {
  if (!(error instanceof Error)) return undefined;
  const supplied = "code" in error && typeof error.code === "string" ? error.code : undefined;
  return classifyHyperdriveProviderReasonFields(true, supplied, error.message) as
    | HyperdriveProviderReason
    | undefined;
}

export function isRetryablePlainDatabaseDriverMessage(message: string): boolean {
  return mbtIsRetryablePlainDatabaseDriverMessage(message);
}

export function classifyDatabaseErrorCode(error: unknown, fallback = "database_error"): string {
  const isError = error instanceof Error;
  const supplied = error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code
    : undefined;
  return classifyDatabaseErrorCodeFields(
    isError,
    supplied,
    isError ? error.message : "",
    fallback,
  );
}
