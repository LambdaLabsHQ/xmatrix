import {
  encodeDatabaseFailureExtrasJson,
  normalizeDatabaseFailureEvidenceJson,
  parseDatabaseFailureExtrasJson,
} from "#mbt/db_core";
import { encodeMbtSentinelJson } from "@xmatrix/protocol";

import { DatabaseCircuitOpenError } from "./connectivity-breaker.js";
import { type DATABASE_DRIVER_TERMINATION_REASONS } from "./database-failure-classification.js";
import { type PostgresLockWait } from "./postgres-lock-wait.js";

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
  driverReason?: keyof typeof DATABASE_DRIVER_TERMINATION_REASONS;
  lockWait?: PostgresLockWait;
  queryWait?: PostgresLockWait;
  /** Cumulative session progress at this failure, before rollback or retry. */
  session?: Readonly<Record<"wallMs" | "queueMs" | "checkoutMs" | "beginMs" | "sqlMs" |
    "sqlMaxMs" | "commitMs" | "roundTrips" | "queries", number>>;
}

const failures = new WeakMap<object, readonly DatabaseFailureEvidence[]>();
const LIMIT = 4;

function freezeLockWait(wait: PostgresLockWait): PostgresLockWait {
  return Object.freeze({
    status: wait.status,
    ...(wait.waiter ? { waiter: Object.freeze({ ...wait.waiter }) } : {}),
    blockers: Object.freeze(wait.blockers.map((backend) => Object.freeze({ ...backend }))),
  });
}

function freezeEvidenceList(rawJson: string): readonly DatabaseFailureEvidence[] {
  const parsed = JSON.parse(rawJson) as DatabaseFailureEvidence[];
  if (!parsed.length) return Object.freeze([]);
  return Object.freeze(
    parsed.map((item) => Object.freeze({
      ...item,
      ...(item.session ? { session: Object.freeze({ ...item.session }) } : {}),
      ...(item.lockWait ? { lockWait: freezeLockWait(item.lockWait) } : {}),
      ...(item.queryWait ? { queryWait: freezeLockWait(item.queryWait) } : {}),
    })),
  );
}

export function recordDatabaseFailure(error: unknown, evidence: DatabaseFailureEvidence): void {
  if (!error || typeof error !== "object") return;
  const isError = error instanceof Error;
  const isCircuitOpen = error instanceof DatabaseCircuitOpenError;
  const safe = freezeEvidenceList(
    normalizeDatabaseFailureEvidenceJson(
      encodeMbtSentinelJson(evidence),
      isError,
      isError ? error.message : "",
      isCircuitOpen,
      isCircuitOpen ? error.retryAfterMs : 0,
    ),
  );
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
  return JSON.parse(encodeDatabaseFailureExtrasJson(JSON.stringify(attempts))) as Record<string, string>;
}

/**
 * Read per-attempt database failure extras first (resilient to Sentry Relay
 * truncating a multi-attempt array string), falling back to the legacy
 * `database_failure_attempts` array for older events.
 */
export function parseDatabaseFailureExtras(extra: Record<string, unknown>): readonly DatabaseFailureEvidence[] {
  const failureSlots: string[] = [];
  const lockWaitSlots: string[] = [];
  const readWaitSlots: string[] = [];
  for (let slot = 1; slot <= LIMIT; slot += 1) {
    const raw = extra[`database_failure_${slot}`];
    failureSlots.push(typeof raw === "string" ? raw : "");
    const rawLock = extra[`database_lock_wait_${slot}`];
    lockWaitSlots.push(typeof rawLock === "string" ? rawLock : "");
    const rawRead = extra[`database_read_wait_${slot}`];
    readWaitSlots.push(typeof rawRead === "string" ? rawRead : "");
  }
  const legacy = typeof extra.database_failure_attempts === "string"
    ? extra.database_failure_attempts
    : "";
  return freezeEvidenceList(
    parseDatabaseFailureExtrasJson(failureSlots, lockWaitSlots, readWaitSlots, legacy),
  );
}
