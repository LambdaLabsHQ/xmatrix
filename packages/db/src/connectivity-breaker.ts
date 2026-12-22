import {
  connectivityBreakerAdmit,
  connectivityBreakerFailure,
  connectivityBreakerInitial,
  connectivityBreakerReleaseProbe,
  connectivityBreakerSuccess,
} from "#mbt/db_core";

import { isDatabaseConnectivityCode } from "./database-failure-classification.js";

/**
 * A per-isolate, per-shard circuit breaker for PostgreSQL connectivity.
 *
 * When the network path to a shard stalls, every request otherwise waits out
 * its full connect or first-statement deadline and piles more load onto the
 * Hyperdrive pool. After a burst of consecutive connectivity failures the
 * breaker fails new sessions fast, before any checkout, then lets one probe
 * session through per cooldown; any successful statement closes it again.
 *
 * The state is a hint held in one isolate's memory, never authority: it only
 * ever answers with a retryable `DatabaseCircuitOpenError`, never touches a
 * session that already holds a connection, and is lost on isolate eviction.
 */

/** Shards tracked per isolate; the oldest entry is forgotten beyond this. */
const MAX_TRACKED_SHARDS = 64;

/** Snapshot at refusal; no request ids, SQL, values or connection strings. */
export interface ConnectivityRejection {
  state: "open" | "half_open";
  failureCode: string;
  failureOperation: string;
  failureQuery: string;
  failureCount: number;
  failureAgeMs: number;
  retryAfterMs: number;
}

/** No PostgreSQL work was attempted: the shard's breaker is open. Always safe to replay. */
export class DatabaseCircuitOpenError extends Error {
  readonly code = "database_circuit_open";
  readonly retryable = true;

  constructor(readonly shardId: string, readonly retryAfterMs: number,
    readonly connectivity?: ConnectivityRejection) {
    super("PostgreSQL shard is temporarily unavailable");
    this.name = "DatabaseCircuitOpenError";
  }
}

/**
 * Whether a database error code says the path to the shard failed, rather than
 * the transaction: serialization, deadlock, constraint, statement-timeout and
 * contract failures are per-request and never trip the breaker.
 */
export function connectivityFailureCode(code: string): boolean {
  return isDatabaseConnectivityCode(code);
}

/** What `admit` granted: an ordinary session, or the single half-open probe. */
export interface ConnectivityAdmission {
  readonly probe: boolean;
}

export class ConnectivityBreaker {
  private snap = connectivityBreakerInitial();

  constructor(
    readonly shardId: string,
    private readonly now: () => number = Date.now,
  ) {}

  /** Admits a new connection attempt or throws `DatabaseCircuitOpenError`. */
  admit(): ConnectivityAdmission {
    const result = connectivityBreakerAdmit(this.snap, this.now());
    this.snap = result.next_state;
    if (result.admitted) return { probe: result.probe };
    throw new DatabaseCircuitOpenError(this.shardId, result.retry_after_ms, {
      state: result.rejection_state === "half_open" ? "half_open" : "open",
      failureCode: result.failure_code,
      failureOperation: result.failure_operation,
      failureQuery: result.failure_query,
      failureCount: result.failure_count,
      failureAgeMs: result.failure_age_ms,
      retryAfterMs: result.retry_after_ms,
    });
  }

  /** A statement completed on this shard: the path works. */
  success(): void {
    this.snap = connectivityBreakerSuccess();
  }

  /** A session met a connectivity failure (see `connectivityFailureCode`). */
  failure(code = "unknown", operation = "unknown", queryName = "unknown"): void {
    this.snap = connectivityBreakerFailure(this.snap, this.now(), code, operation, queryName);
  }

  /** A probe session ended without evidence either way; let the next one probe. */
  releaseProbe(): void {
    this.snap = connectivityBreakerReleaseProbe(this.snap, this.now());
  }
}

const breakers = new Map<string, ConnectivityBreaker>();

/** The isolate's breaker for one physical shard. */
export function shardConnectivityBreaker(shardId: string): ConnectivityBreaker {
  const existing = breakers.get(shardId);
  if (existing) return existing;
  if (breakers.size >= MAX_TRACKED_SHARDS) {
    const oldest = breakers.keys().next().value;
    if (oldest !== undefined) breakers.delete(oldest);
  }
  const breaker = new ConnectivityBreaker(shardId);
  breakers.set(shardId, breaker);
  return breaker;
}

/**
 * One request session's view of its shard breaker: admission before each new
 * checkout, and at most one reported outcome, so N failures are N sessions.
 */
export class SessionConnectivity {
  private admission: ConnectivityAdmission | null = null;
  private settled = false;

  constructor(private readonly breaker: ConnectivityBreaker) {}

  admit(): void {
    if (this.admission?.probe && !this.settled) return;
    this.admission = this.breaker.admit();
  }

  reached(): void {
    if (this.settled) return;
    this.settled = true;
    this.breaker.success();
  }

  failed(code: string, operation: string, queryName: string): void {
    if (this.settled || !connectivityFailureCode(code)) return;
    this.settled = true;
    this.breaker.failure(code, operation, queryName);
  }

  close(): void {
    if (this.admission?.probe && !this.settled) this.breaker.releaseProbe();
  }
}
