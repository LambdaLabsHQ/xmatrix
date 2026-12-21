import { createJevClient } from "@xmatrix/decision-model";
import type { PostgresRuntimeRepository } from "@xmatrix/db";

import { refreshAgentRoutingQuota, registrationQuotaProbeTargetReader } from "./agent-routing-quota-refresh";
import {
  createPostgresAuthorityFleet,
  type PostgresAuthorityFleetEnv,
} from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS } from "./postgres-authority-http";
import type { RoutingEvaluator } from "./agent-routing-evaluation";
import { boundedOccurrenceAt } from "./bounded-occurrence-time";
import { summonDecisionEvaluator } from "./summon-decision-content";
import { meterJev, type JevFeature } from "./usage-cost-metering";
import type { Env } from "./types";
import { publishChannelInvocationsChanged, publishChannelPresenceChanged } from "./channel-live-judgment";
import {
  recordAgentLaunchFirstReply,
  recordInstancePresentation,
  runtimeDatabase,
  runtimeDirectory,
  runtimePlacement,
  runtimeRepository,
  type RuntimeEnv,
} from "./runtime-repository";

export {
  recordAgentLaunchFirstReply,
  recordInstancePresentation,
  runtimeDatabase,
  runtimeDirectory,
  runtimePlacement,
  runtimeRepository,
  type RuntimeEnv,
};

/** Name a repository a Run checked out itself on its Instance, and show the
 * Channel's people the Instance again when that changed it. Never throws. */
export async function recordRunCheckout(env: PostgresAuthorityFleetEnv, input: { runId: string; executionKey: string;
  actorUserId: string; repository: string }): Promise<void> {
  try {
    const changed = await runtimeRepository(env).recordRunCheckout({ ...input, requestId: crypto.randomUUID() });
    if (changed) await publishChannelPresenceChanged(env as Env, changed.channelId, [changed.instanceId]);
  } catch (error) {
    console.warn("A Run's checkout could not be shown", { errorCode: error instanceof Error ? error.name : "unknown" });
  }
}

/** Moves an Agent Launch along as its daemon reports admission, spawn or failure. */
export async function updateAgentLaunch(env: PostgresAuthorityFleetEnv, input: Omit<
  Parameters<PostgresRuntimeRepository["updateAgentLaunch"]>[0], "requestId" | "at"> & { at?: unknown }) {
  const updated = await runtimeRepository(env).updateAgentLaunch({ ...input, requestId: crypto.randomUUID(),
    at: boundedOccurrenceAt(input.at) });
  await publishChannelInvocationsChanged(env as Env, input.channelId);
  return updated;
}

/**
 * Jev for one decision about a message in the Space its Channel is placed in,
 * recording its evidence and metering each call to that Space; none while Jev
 * is unconfigured.
 */
export function jevEvaluator(env: RuntimeEnv, context: {
  feature: JevFeature; actorUserId: string; channelId: string; sourceMessageId: string; invocationId: string;
}): ((spaceId: string) => RoutingEvaluator) | undefined {
  const apiKey = env.JEV_AI_GATEWAY_API_KEY?.trim();
  if (!apiKey) return undefined;
  const { feature, ...decision } = context;
  return spaceId => summonDecisionEvaluator(env, { ...decision, spaceId, evaluate: meterJev(env, { feature, scope: { spaceId } },
    createJevClient({ apiKey, timeoutMs: 5000 }).evaluate) });
}

/** Read-only Jev evaluator for composer launch previews: metered to the Space,
 * without storing durable summon decision evidence. */
export function jevPreviewEvaluator(env: RuntimeEnv, spaceId: string): RoutingEvaluator | undefined {
  const apiKey = env.JEV_AI_GATEWAY_API_KEY?.trim();
  if (!apiKey) return undefined;
  return meterJev(env, { feature: "launch_preview", scope: { spaceId } },
    createJevClient({ apiKey, timeoutMs: 5000 }).evaluate);
}

/** How often one daemon is asked to read quota no reading covers, however
 * many summons there are. */
const UNREAD_QUOTA_REFRESH_INTERVAL_MS = 60_000;

/** Asks the daemons behind a Channel's Space's registrations to read the
 * quota no current reading covers. A pool an Instance or an earlier read keeps
 * current needs no request, and each daemon is asked at most once a minute. */
export async function refreshChannelRoutingQuota(env: Env, input: { channelId: string; actorUserId: string }) {
  const database = runtimeDatabase(env);
  const directory = createPostgresAuthorityFleet(env, {
    applicationName: "xmatrix-hub-quota-probe", ...POSTGRES_AUTHORITY_TIMEOUTS,
  }).directoryDatabase;
  return refreshAgentRoutingQuota({ env, directory, runtime: runtimeRepository(env, database), ...input,
    registrationTargets: registrationQuotaProbeTargetReader(database, directory,
      { onlyUnread: true, probedWithinMs: UNREAD_QUOTA_REFRESH_INTERVAL_MS }) });
}
