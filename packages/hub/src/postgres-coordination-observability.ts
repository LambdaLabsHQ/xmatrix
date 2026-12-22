import {
  buildAgentLaunchCoordinatorPoint,
  buildChannelReservationCleanupPoint,
  buildMessageCoordinationPoint,
  buildSlowMessageCoordinationLog,
  coordinationSampleRate,
  coordinationSlowMs,
} from "#mbt/runtime_policies";
import { sampledAnalyticsPoint as sampled } from "./analytics-sampling";
import type { Env } from "./types";

export const POSTGRES_COORDINATION_OBSERVABILITY_SCHEMA =
  "postgres_coordination_observability_v1";

export interface MessageCoordinationDurations {
  routeMs: number;
  prepareMs: number;
  reserveMs: number;
  encodeMs: number;
  appendMs: number;
  confirmMs: number;
  totalMs: number;
}

function write(env: Env, point: AnalyticsEngineDataPoint): void {
  if (env.RELAY_AUTHORITY_OBSERVABILITY_ENABLED !== "true") return;
  try {
    env.RELAY_AUTHORITY_OBSERVABILITY_AE?.writeDataPoint(point);
  } catch {
    // Coordination observation is derived state and cannot affect a request.
  }
}

/** One privacy-safe point preserves every phase from a sampled append request. */
export function recordMessageCoordination(input: {
  env: Env;
  outcome: "ok" | "error";
  errorCode?: string;
  durations: MessageCoordinationDurations;
}): boolean {
  const rate = coordinationSampleRate(input.env.POSTGRES_COORDINATION_OBSERVABILITY_SAMPLE_RATE);
  const slowMs = coordinationSlowMs(input.env.RELAY_AUTHORITY_OBSERVABILITY_SLOW_MS);
  const slow = input.durations.totalMs >= slowMs;
  const takeSample = input.outcome === "ok" && !slow ? sampled(rate) : false;
  const point = buildMessageCoordinationPoint(
    input.outcome,
    input.errorCode,
    input.durations,
    input.env.CF_VERSION_METADATA?.id,
    input.env.POSTGRES_COORDINATION_OBSERVABILITY_SAMPLE_RATE,
    input.env.RELAY_AUTHORITY_OBSERVABILITY_SLOW_MS,
    takeSample,
  );
  if (!point) return false;
  writeCoordPoint(input.env, point);
  return true;
}

function writeCoordPoint(
  env: Env,
  point: { readonly blobs: readonly string[]; readonly doubles: readonly number[] },
): void {
  write(env, {
    indexes: [POSTGRES_COORDINATION_OBSERVABILITY_SCHEMA],
    blobs: [...point.blobs],
    doubles: [...point.doubles],
  });
}

export function recordChannelReservationCleanup(input: {
  env: Env;
  outcome: "ok" | "error";
  deleted: number;
  remaining: number;
  oldestAgeMs: number;
  durationMs: number;
}): void {
  const point = buildChannelReservationCleanupPoint(
    input.outcome,
    input.deleted,
    input.remaining,
    input.oldestAgeMs,
    input.durationMs,
    input.env.CF_VERSION_METADATA?.id,
  );
  writeCoordPoint(input.env, point);
}

export function recordAgentLaunchCoordinator(input: {
  env: Env;
  outcome: "ok" | "error";
  preparedToWakeMs: number;
  wakeToClaimMs: number;
  claimBatchSize: number;
  eligibleCount: number;
  oldestEligibleAgeMs: number;
  maintainMs: number;
}): void {
  const point = buildAgentLaunchCoordinatorPoint(
    input.outcome,
    input.preparedToWakeMs,
    input.wakeToClaimMs,
    input.claimBatchSize,
    input.eligibleCount,
    input.oldestEligibleAgeMs,
    input.maintainMs,
    input.env.CF_VERSION_METADATA?.id,
  );
  writeCoordPoint(input.env, point);
}

export function logSlowMessageCoordination(input: {
  outcome: "ok" | "error";
  commandId: string;
  spaceId?: string;
  channelId: string;
  errorCode?: string;
  durations: MessageCoordinationDurations;
}): void {
  const log = buildSlowMessageCoordinationLog(input.outcome, input.errorCode, input.durations);
  if (!log.shouldLog) return;
  const fields = {
    outcome: input.outcome,
    commandId: input.commandId,
    ...(input.spaceId ? { spaceId: input.spaceId } : {}),
    channelId: input.channelId,
    errorCode: log.errorCode,
    durations: {
      routeMs: log.routeMs,
      prepareMs: log.prepareMs,
      reserveMs: log.reserveMs,
      encodeMs: log.encodeMs,
      appendMs: log.appendMs,
      confirmMs: log.confirmMs,
      totalMs: log.totalMs,
    },
  };
  if (log.isWarn) console.warn("PostgreSQL message append coordination failed", fields);
  else console.log("PostgreSQL message append coordination was slow", fields);
}
