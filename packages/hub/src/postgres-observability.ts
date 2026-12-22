import {
  buildAgentLaunchStagePoint,
  buildPostgresQueryPoint,
  buildPostgresReadinessPoint,
  buildPostgresSessionPoint,
  postgresSampleRate,
} from "#mbt/domain_policies";
import { sampledAnalyticsPoint } from "./analytics-sampling";
import {
  DATABASE_EVIDENCE_CODES,
  type DatabaseObservation,
  type DatabaseObserver,
  type DatabaseSessionObservation,
  type DatabaseSessionObserver,
} from "@xmatrix/db";

import type { Env } from "./types";

/**
 * Every point shares blobs 1-11 and doubles 1-4 (duration, rows, slow, weight),
 * so one weighted quantile query covers any kind. Blob 11 is the code-defined
 * operation the family in blob 2 was derived from. Query points add double 5,
 * the statement's result bytes, then a breaker refusal's doubles 6-8. Session
 * points add doubles 5-16 in SESSION_SEGMENTS order.
 */
export const POSTGRES_OBSERVABILITY_SCHEMA = "postgres_substrate_observability_v4";

export type PostgresObservabilityEnv = Pick<Env,
  "RELAY_AUTHORITY_OBSERVABILITY_AE" | "RELAY_AUTHORITY_OBSERVABILITY_ENABLED" |
  "CF_VERSION_METADATA" | "POSTGRES_QUERY_OBSERVABILITY_SAMPLE_RATE" |
  "POSTGRES_SESSION_OBSERVABILITY_SAMPLE_RATE">;

const DEFAULT_QUERY_SAMPLE_RATE = 10;
const DEFAULT_SESSION_SAMPLE_RATE = 1;
const SLOW_SESSION_MS = 500;
const EVIDENCE_CODES: string[] = [...DATABASE_EVIDENCE_CODES];

function write(env: PostgresObservabilityEnv, point: AnalyticsEngineDataPoint): void {
  if (env.RELAY_AUTHORITY_OBSERVABILITY_ENABLED !== "true") return;
  try {
    env.RELAY_AUTHORITY_OBSERVABILITY_AE?.writeDataPoint(point);
  } catch {
    // PostgreSQL observation is derived state and cannot affect readiness.
  }
}

/** Query-level observation. SQL, parameters, results, credentials, and request ids never cross this boundary. */
export function recordPostgresQueryObservation(
  env: PostgresObservabilityEnv,
  input: DatabaseObservation,
): void {
  const rate = postgresSampleRate(env.POSTGRES_QUERY_OBSERVABILITY_SAMPLE_RATE, DEFAULT_QUERY_SAMPLE_RATE);
  const needsSample = input.outcome === "ok" && !input.slow && rate > 1;
  const point = buildPostgresQueryPoint({
    operation: input.operation,
    queryName: input.queryName,
    shardId: input.shardId ?? undefined,
    outcome: input.outcome,
    errorCode: input.errorCode,
    durationMs: input.durationMs,
    rowCount: input.rowCount,
    resultBytes: input.resultBytes ?? Number.NaN,
    slow: input.slow,
    version: env.CF_VERSION_METADATA?.id ?? "",
    sampleRateRaw: env.POSTGRES_QUERY_OBSERVABILITY_SAMPLE_RATE,
    sampled: needsSample ? sampledAnalyticsPoint(rate) : false,
    hasConnectivity: Boolean(input.connectivity),
    connState: input.connectivity?.state ?? "",
    connFailureCode: input.connectivity?.failureCode,
    connFailureOperation: input.connectivity?.failureOperation ?? "",
    connFailureQuery: input.connectivity?.failureQuery ?? "",
    connRetryAfterMs: input.connectivity?.retryAfterMs ?? 0,
    connFailureAgeMs: input.connectivity?.failureAgeMs ?? 0,
    connFailureCount: input.connectivity?.failureCount ?? 0,
    evidenceCodes: EVIDENCE_CODES,
  });
  writePoint(env, point);
}

function writePoint(
  env: PostgresObservabilityEnv,
  point: { readonly blobs: readonly string[]; readonly doubles: readonly number[] } | undefined,
): void {
  if (!point) return;
  write(env, {
    indexes: [POSTGRES_OBSERVABILITY_SCHEMA],
    blobs: [...point.blobs],
    doubles: [...point.doubles],
  });
}

/** Doubles 5-16 of a session point, in order. */
export const SESSION_SEGMENTS = [
  "queueMs", "checkoutMs", "firstStatementMs", "beginMs", "sqlMs", "sqlMaxMs",
  "commitMs", "rollbackMs", "roundTrips", "transactions", "queries", "resultBytes",
] as const satisfies readonly (keyof DatabaseSessionObservation)[];

/**
 * One point per connection checkout: the request-level view of database time.
 * p95/p99 of `wallMs` with its segments answers whether a tail came from
 * waiting for a connection, an origin connection, or SQL, in one row.
 */
export function recordPostgresSessionObservation(
  env: PostgresObservabilityEnv,
  input: DatabaseSessionObservation,
): void {
  const rate = postgresSampleRate(env.POSTGRES_SESSION_OBSERVABILITY_SAMPLE_RATE, DEFAULT_SESSION_SAMPLE_RATE);
  const outcomeOk = input.outcome === "ok" || input.outcome === "rollback";
  const wallMs = Number.isFinite(input.wallMs) && input.wallMs >= 0 ? input.wallMs : 0;
  const needsSample = !input.nestedIn && outcomeOk && wallMs < SLOW_SESSION_MS && rate > 1;
  const point = buildPostgresSessionPoint({
    operation: input.operation,
    shardId: input.shardId ?? undefined,
    outcome: input.outcome,
    errorCode: input.errorCode,
    wallMs: input.wallMs,
    rows: input.rows,
    nestedIn: input.nestedIn,
    version: env.CF_VERSION_METADATA?.id ?? "",
    sampleRateRaw: env.POSTGRES_SESSION_OBSERVABILITY_SAMPLE_RATE,
    sampled: needsSample ? sampledAnalyticsPoint(rate) : false,
    segments: SESSION_SEGMENTS.map((field) => input[field]),
    evidenceCodes: EVIDENCE_CODES,
  });
  writePoint(env, point);
}

/**
 * Observers for an authority database; every production PostgreSQL client
 * installs them. Authorities type their env narrowly, but the Worker env they
 * receive carries the observability bindings, which stay optional here.
 */
export function postgresDatabaseObservers(workerEnv: object): {
  observer: DatabaseObserver;
  sessionObserver: DatabaseSessionObserver;
} {
  const env = workerEnv as PostgresObservabilityEnv;
  return {
    observer: (observation) => recordPostgresQueryObservation(env, observation),
    sessionObserver: (observation) => recordPostgresSessionObservation(env, observation),
  };
}

/** Request-level summary also covers connection and transaction failures that occur before a SQL query runs. */
export function recordPostgresReadinessSummary(input: {
  env: PostgresObservabilityEnv;
  shardId: string;
  outcome: "ok" | "error";
  durationMs: number;
  errorCode?: string;
}): void {
  const point = buildPostgresReadinessPoint(
    input.shardId,
    input.outcome,
    input.durationMs,
    input.errorCode,
    input.env.CF_VERSION_METADATA?.id ?? "",
    EVIDENCE_CODES,
  );
  write(input.env, {
    indexes: [POSTGRES_OBSERVABILITY_SCHEMA],
    blobs: point.blobs,
    doubles: point.doubles,
  });
}

/** Low-cardinality lifecycle timing; business identities stay in bounded logs, never AE labels. */
export function recordAgentLaunchStage(input: { env: PostgresObservabilityEnv; stage: string; outcome: "ok" | "error";
  durationMs: number; shardId?: string; errorCode?: string }): void {
  const point = buildAgentLaunchStagePoint(
    input.stage,
    input.outcome,
    input.durationMs,
    input.shardId,
    input.errorCode,
    input.env.CF_VERSION_METADATA?.id ?? "",
    EVIDENCE_CODES,
  );
  if (!point) return;
  write(input.env, {
    indexes: [POSTGRES_OBSERVABILITY_SCHEMA],
    blobs: point.blobs,
    doubles: point.doubles,
  });
}
