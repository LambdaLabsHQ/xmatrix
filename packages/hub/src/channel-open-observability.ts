import {
  buildChannelOpenObservationPoint,
  createChannelOpenPhaseMetrics as mbtCreateChannelOpenPhaseMetrics,
} from "#mbt/runtime_policies";
import {
  CHANNEL_LOAD_PLAN_SPEC,
  evaluateChannelLoadPlanDag,
  evaluateHubOpenObservedDag,
  verifyChannelLoadPlanBudget,
} from "@xmatrix/protocol";
import type { Env } from "./types";

const HUB_DECLARED_OPEN_PLAN_BOUND = evaluateChannelLoadPlanDag("hub_channel_open", {
  maxViolBps: CHANNEL_LOAD_PLAN_SPEC.targets.switchP95.maxViolBps,
});
if (
  HUB_DECLARED_OPEN_PLAN_BOUND.upperUs < HUB_DECLARED_OPEN_PLAN_BOUND.lowerUs ||
  verifyChannelLoadPlanBudget("switch_hit", "switchP50", { workload: { openingRows: 18 } }).verdict !== "verified" ||
  verifyChannelLoadPlanBudget("switch_hit", "switchP95").verdict !== "verified" ||
  verifyChannelLoadPlanBudget("startup_warm_list", "startupListP95").verdict !== "verified" ||
  verifyChannelLoadPlanBudget("startup_warm_visible", "startupVisibleP95", {
    workload: { startupSnapshot: "complete" },
  }).verdict !== "verified" ||
  verifyChannelLoadPlanBudget("startup_warm_visible", "startupVisibleP95").verdict === "verified"
) {
  throw new Error("Declared channel-load-plan budget invariant violated");
}

export const CHANNEL_OPEN_OBSERVABILITY_SCHEMA = "channel_open_observability_v1" as const;

export type ChannelOpenOutcome = "ok" | "client_error" | "server_error";
export type ChannelOpenMode =
  | "initial"
  | "delta_unchanged"
  | "delta_replaced"
  | "older_region"
  | "history_only";

/**
 * Per-request phase timings and bounded counts for `POST /api/channels/open`.
 * Carries zero user, Space, Channel, message, or request identifiers.
 */
export interface ChannelOpenPhaseMetrics {
  mode: ChannelOpenMode;
  authParseWallMs: number;
  historyWallMs: number;
  bundleWallMs: number;
  privateResultsWallMs: number;
  privateRefsFirstWallMs: number;
  privateObjectsWallMs: number;
  privateRefsReauthWallMs: number;
  editsAndPagesWallMs: number;
  launchesWallMs: number;
  memoryContextWallMs: number;
  sidecarsWallMs: number;
  revocationWallMs: number;
  historyRowCount: number;
  privateResultCount: number;
}

export function createChannelOpenPhaseMetrics(mode: ChannelOpenMode = "initial"): ChannelOpenPhaseMetrics {
  const m = mbtCreateChannelOpenPhaseMetrics(mode);
  return { ...m, mode };
}

export function recordChannelOpenObservation(
  env: Pick<
    Env,
    "RELAY_AUTHORITY_OBSERVABILITY_AE" | "RELAY_AUTHORITY_OBSERVABILITY_ENABLED" | "CF_VERSION_METADATA"
  >,
  input: {
    outcome: ChannelOpenOutcome;
    totalWallMs: number;
    metrics: ChannelOpenPhaseMetrics;
  },
): void {
  const dataset = env.RELAY_AUTHORITY_OBSERVABILITY_AE;
  if (!dataset || env.RELAY_AUTHORITY_OBSERVABILITY_ENABLED !== "true") return;
  const m = input.metrics;
  try {
    const dagEval = evaluateHubOpenObservedDag({
      totalWallMs: input.totalWallMs,
      authParseWallMs: m.authParseWallMs,
      historyWallMs: m.historyWallMs,
      memoryContextWallMs: m.memoryContextWallMs,
      editsAndPagesWallMs: m.editsAndPagesWallMs,
      launchesWallMs: m.launchesWallMs,
      privateResultsWallMs: m.privateResultsWallMs,
      sidecarsWallMs: m.sidecarsWallMs,
      revocationWallMs: m.revocationWallMs,
    });
    const point = buildChannelOpenObservationPoint(
      input.outcome,
      env.CF_VERSION_METADATA?.id,
      input.totalWallMs,
      dagEval.unaccountedWallMs,
      m,
    );
    dataset.writeDataPoint({
      indexes: [CHANNEL_OPEN_OBSERVABILITY_SCHEMA],
      blobs: point.blobs,
      doubles: point.doubles,
    });
  } catch {
    // Telemetry must never fail a Channel read.
  }
}
