import { CONNECTIVITY_MAX_COOLDOWN_MS, DatabaseCircuitOpenError } from "./connectivity-breaker.js";
import { parsePostgresLockWait, type PostgresLockWait } from "./postgres-lock-wait.js";

// These messages collapse to CONNECTION_TERMINATED in the client. Preserve
// their distinction at capture time without retaining arbitrary driver text.
const DRIVER_REASONS = {
  pg_connection_terminated: "Connection terminated",
  pg_connection_terminated_unexpectedly: "Connection terminated unexpectedly",
  hyperdrive_egress_severed: "Egress connection severed outside of Hyperdrive",
} as const;

/** Metadata-only failures. Never retain SQL, parameters, caller IDs or driver messages. */
export interface DatabaseFailureEvidence {
  operation: string;
  shardId: string;
  statement: "single_read" | "transaction";
  phase: "pool_checkout" | "begin" | "sql" | "commit" | "rollback";
  queryName: string;
  code: string;
  durationMs: number;
  /** A rejected checkout can be linked to the original transport error returned to the caller. */
  retryAfterMs?: number;
  driverReason?: keyof typeof DRIVER_REASONS;
  lockWait?: PostgresLockWait;
  queryWait?: PostgresLockWait;
  /** Cumulative session progress at this failure, before rollback or retry. */
  session?: Readonly<Record<"wallMs" | "queueMs" | "checkoutMs" | "beginMs" | "sqlMs" |
    "sqlMaxMs" | "commitMs" | "roundTrips" | "queries", number>>;
}
const failures = new WeakMap<object, readonly DatabaseFailureEvidence[]>();
const LIMIT = 4;
const FIELDS = ["operation", "shardId", "statement", "phase", "queryName", "code", "durationMs"];
const OPTIONAL_FIELDS = new Set(["session", "lockWait", "queryWait", "driverReason", "retryAfterMs"]);
const SESSION_FIELDS = ["wallMs", "queueMs", "checkoutMs", "beginMs", "sqlMs", "sqlMaxMs",
  "commitMs", "roundTrips", "queries"] as const;
const CODES = new Set(["QUERY_READ_TIMEOUT", "CONNECTION_TERMINATED", "CONNECTION_UNUSABLE", "CONNECT_TIMEOUT",
  "ECONNRESET", "EHOSTUNREACH", "ENETDOWN", "ENETUNREACH", "EPIPE", "ETIMEDOUT", "DATABASE_CIRCUIT_OPEN",
  "DATABASE_CONTRACT_ERROR", "DATABASE_ERROR"]);

/** The connector reads this exact bounded projection, never arbitrary event extras. */
export function parseDatabaseFailureEvidence(value: unknown): readonly DatabaseFailureEvidence[] {
  if (!Array.isArray(value) || value.length > LIMIT) return [];
  const result: DatabaseFailureEvidence[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || !FIELDS.every(key => Object.hasOwn(item, key)) ||
        Object.keys(item).some(key => !OPTIONAL_FIELDS.has(key) && !FIELDS.includes(key)) ||
        typeof item.operation !== "string" || !/^[a-z][a-z0-9_.:-]{0,119}$/u.test(item.operation) ||
        typeof item.shardId !== "string" || !/^[a-z0-9][a-z0-9_.:-]{0,79}$/u.test(item.shardId) ||
        !["single_read", "transaction"].includes(item.statement) ||
        !["pool_checkout", "begin", "sql", "commit", "rollback"].includes(item.phase) ||
        typeof item.queryName !== "string" || !/^[a-z][a-z0-9_]{0,159}$/u.test(item.queryName) ||
        typeof item.code !== "string" || !(CODES.has(item.code) || /^[0-9A-Z]{5}$/u.test(item.code)) ||
        !Number.isSafeInteger(item.durationMs) || item.durationMs < 0 || item.durationMs > 120_000) return [];
    if ("retryAfterMs" in item && (item.code !== "DATABASE_CIRCUIT_OPEN" || item.phase !== "pool_checkout" ||
        !Number.isSafeInteger(item.retryAfterMs) || item.retryAfterMs < 1 || item.retryAfterMs > CONNECTIVITY_MAX_COOLDOWN_MS)) return [];
    if ("driverReason" in item && (item.code !== "CONNECTION_TERMINATED" ||
        typeof item.driverReason !== "string" || !Object.hasOwn(DRIVER_REASONS, item.driverReason))) return [];
    const session = "session" in item ? parseSession(item.session) : undefined;
    if (session === null) return [];
    const lockWait = "lockWait" in item ? parsePostgresLockWait(item.lockWait) : undefined;
    if ("lockWait" in item && !lockWait) return [];
    const queryWait = "queryWait" in item ? parsePostgresLockWait(item.queryWait) : undefined;
    if ("queryWait" in item && !queryWait) return [];
    result.push(Object.freeze({ operation: item.operation, shardId: item.shardId, statement: item.statement,
      phase: item.phase, queryName: item.queryName, code: item.code, durationMs: item.durationMs,
      ...("retryAfterMs" in item ? { retryAfterMs: item.retryAfterMs } : {}),
      ...("driverReason" in item ? { driverReason: item.driverReason as DatabaseFailureEvidence["driverReason"] } : {}),
      ...(session ? { session } : {}), ...(lockWait ? { lockWait } : {}), ...(queryWait ? { queryWait } : {}) }));
  }
  return Object.freeze(result);
}

function parseSession(value: unknown): DatabaseFailureEvidence["session"] | null {
  if (!value || typeof value !== "object" || Object.keys(value).length !== SESSION_FIELDS.length ||
      Object.keys(value).some(key => !SESSION_FIELDS.includes(key as typeof SESSION_FIELDS[number]))) return null;
  const session = value as NonNullable<DatabaseFailureEvidence["session"]>;
  if (SESSION_FIELDS.some(key => !Number.isSafeInteger(session[key]) || session[key] < 0 || session[key] > 120_000)) return null;
  return Object.freeze({ ...session });
}

export function recordDatabaseFailure(error: unknown, evidence: DatabaseFailureEvidence): void {
  if (!error || typeof error !== "object") return;
  const code = evidence.code.toUpperCase();
  const driverReason = code === "CONNECTION_TERMINATED" && error instanceof Error
    ? Object.entries(DRIVER_REASONS).find(([, message]) => error.message === message)?.[0] : undefined;
  const safe = parseDatabaseFailureEvidence([{ ...evidence,
    ...(driverReason ? { driverReason } : {}),
    ...(error instanceof DatabaseCircuitOpenError ? { retryAfterMs: error.retryAfterMs } : {}),
    code: CODES.has(code) || /^[0-9A-Z]{5}$/u.test(code) ? code : "DATABASE_ERROR",
    durationMs: Math.min(120_000, Math.max(0, Math.round(evidence.durationMs))),
    ...(evidence.session ? { session: Object.fromEntries(SESSION_FIELDS.map(key =>
      [key, Math.min(120_000, Math.max(0, Math.round(evidence.session![key]))) ])) } : {}) }]);
  if (safe.length) failures.set(error, safe);
}

/** Follow only Error causes and aggregate children, with cycle and size bounds. */
export function databaseFailureEvidence(error: unknown): readonly DatabaseFailureEvidence[] {
  const seen = new Set<object>();
  const visit = (value: unknown): readonly DatabaseFailureEvidence[] => {
    if (!(value instanceof Error) || seen.has(value) || seen.size >= 16) return [];
    seen.add(value);
    const own = failures.get(value);
    if (own) return own;
    return (value instanceof AggregateError ? value.errors.slice(0, LIMIT).flatMap(visit) : visit(value.cause)).slice(-LIMIT);
  };
  return visit(error);
}

/** A retry keeps the failed first attempt when its fresh attempt also fails. */
export function linkDatabaseFailures(error: unknown, previous: unknown, latest: unknown = error): void {
  if (!error || typeof error !== "object" || (error === previous && latest === error)) return;
  const combined = [...databaseFailureEvidence(previous), ...databaseFailureEvidence(latest)].slice(-LIMIT);
  if (combined.length) failures.set(error, Object.freeze(combined));
}

/**
 * Encode bounded database failure evidence into Sentry extra fields.
 * Each attempt is also split into compact per-attempt JSON strings
 * (`database_failure_1..4`, plus `database_lock_wait_1..4` /
 * `database_read_wait_1..4`) so Sentry Relay string truncation on a
 * multi-attempt `database_failure_attempts` array never drops evidence
 * (XMATRIX-HUB-F1, XMATRIX-HUB-FS).
 */
export function databaseFailureExtras(attempts: readonly DatabaseFailureEvidence[]): Record<string, string> {
  if (!attempts.length) return {};
  const extras: Record<string, string> = {
    database_failure_attempts: JSON.stringify(attempts),
  };
  for (const [index, attempt] of attempts.slice(0, LIMIT).entries()) {
    const slot = index + 1;
    const { lockWait, queryWait, ...core } = attempt;
    extras[`database_failure_${slot}`] = JSON.stringify(core);
    if (lockWait) extras[`database_lock_wait_${slot}`] = JSON.stringify(lockWait);
    if (queryWait) extras[`database_read_wait_${slot}`] = JSON.stringify(queryWait);
  }
  return extras;
}

/**
 * Read per-attempt database failure extras first (resilient to Sentry Relay
 * truncating a multi-attempt array string), falling back to the legacy
 * `database_failure_attempts` array for older events.
 */
export function parseDatabaseFailureExtras(extra: Record<string, unknown>): readonly DatabaseFailureEvidence[] {
  const split: DatabaseFailureEvidence[] = [];
  for (let slot = 1; slot <= LIMIT; slot += 1) {
    const raw = extra[`database_failure_${slot}`];
    if (typeof raw !== "string" || raw.length > 4096) continue;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
      const entry: Record<string, unknown> = { ...(parsed as Record<string, unknown>) };
      const rawLock = extra[`database_lock_wait_${slot}`];
      if (typeof rawLock === "string" && rawLock.length <= 4096) {
        try {
          const lockWait = parsePostgresLockWait(JSON.parse(rawLock));
          if (lockWait) entry.lockWait = lockWait;
        } catch { /* Keep the core attempt when wait JSON is malformed or truncated. */ }
      }
      const rawRead = extra[`database_read_wait_${slot}`];
      if (typeof rawRead === "string" && rawRead.length <= 4096) {
        try {
          const queryWait = parsePostgresLockWait(JSON.parse(rawRead));
          if (queryWait) entry.queryWait = queryWait;
        } catch { /* Keep the core attempt when wait JSON is malformed or truncated. */ }
      }
      const validated = parseDatabaseFailureEvidence([entry]);
      if (validated.length) split.push(validated[0]!);
    } catch { /* Malformed optional diagnostics do not fail the issue read. */ }
  }
  if (split.length) return Object.freeze(split);
  const legacy = extra.database_failure_attempts;
  if (typeof legacy === "string" && legacy.length <= 8192) {
    try {
      return parseDatabaseFailureEvidence(JSON.parse(legacy));
    } catch { /* Malformed optional diagnostics do not fail the issue read. */ }
  }
  return [];
}
