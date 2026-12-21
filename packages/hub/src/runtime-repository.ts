import { clearRegistrationAccountHold, observeRegistrationQuota, PostgresRuntimeRepository, type AuthorityDatabase } from "@xmatrix/db";

import type { AppConnectorEnv } from "./app-connectors";
import {
  createPostgresAuthorityDatabase,
  createPostgresAuthorityFleet,
  type PostgresAuthorityFleetEnv,
} from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS } from "./postgres-authority-http";
import { retryablePostgresFailure } from "./postgres-error-classification";
import type { UsageCostEnv } from "./usage-cost-metering";

/** What Runs, Instances and their launches need from the Worker. */
export interface RuntimeEnv extends PostgresAuthorityFleetEnv, AppConnectorEnv, UsageCostEnv {
  RELAY_PAYLOAD_BUCKET?: R2Bucket;
  RELAY_SUMMON_DECISION_CLOCK?: DurableObjectNamespace;
  JEV_AI_GATEWAY_API_KEY?: string;
}

/** The Space shards Runs and Instances live on. */
export function runtimeDatabase(env: PostgresAuthorityFleetEnv): AuthorityDatabase {
  return createPostgresAuthorityDatabase(env, { applicationName: "xmatrix-hub-runtime", ...POSTGRES_AUTHORITY_TIMEOUTS });
}

/** The directory that places Spaces and holds registrations, beside the runtime shards. */
export function runtimeDirectory(env: PostgresAuthorityFleetEnv): AuthorityDatabase {
  return createPostgresAuthorityFleet(env, {
    applicationName: "xmatrix-hub-runtime-directory", ...POSTGRES_AUTHORITY_TIMEOUTS,
  }).directoryDatabase;
}

export function runtimeRepository(
  env: PostgresAuthorityFleetEnv,
  database: AuthorityDatabase = runtimeDatabase(env),
): PostgresRuntimeRepository {
  return new PostgresRuntimeRepository(database, env.RELAY_POSTGRES_SHARD_ID?.trim() || undefined);
}

/** A launch decision's databases: the Space shards and the registration directory. */
export function runtimePlacement<E extends RuntimeEnv>(env: E) {
  const fleet = createPostgresAuthorityFleet(env, {
    applicationName: "xmatrix-hub-runtime", ...POSTGRES_AUTHORITY_TIMEOUTS,
  });
  return { env, database: fleet.database, directory: fleet.directoryDatabase };
}

/**
 * An Instance's display state — model, effort, usage — which is not a
 * lifecycle transition: it writes no command replay and publishes no route.
 * Usage it reports also updates its registration's quota reading.
 */
export async function recordInstancePresentation(env: RuntimeEnv, input: {
  commandId: string; actorUserId: string; spaceId: string; instanceId: string;
  presentation: Record<string, unknown> | null; status?: string; at: string;
  /** Whether this presentation write carries a fresh provider quota reading to observe (default true). */
  observeQuota?: boolean;
  /** The reporting connection's revision; with it the write answers with the Instance's record. */
  ordering?: { expectedVersion: number; runId: string; presenceSequence: number };
}) {
  const result = await runtimeRepository(env).recordInstancePresentation({
    actorUserId: input.actorUserId, requestId: input.commandId, spaceId: input.spaceId,
    instanceId: input.instanceId, presentation: input.presentation,
    ...(input.status ? { status: input.status } : {}), ...input.ordering,
    ...(input.observeQuota !== undefined ? { observeQuota: input.observeQuota } : {}), at: input.at,
  });
  // A reading with headroom may leave a refused summon's wait ready; the
  // caller delivers it without holding up this report. HUB-C9: the presentation
  // write already committed — a capacity/outage on this follow-up observe must
  // not fail presence (next reading retries). Never pass the Error to console.
  let quotaWaitsReady = false;
  if (result.registration) {
    try {
      quotaWaitsReady = await observeRegistrationQuota(runtimeDirectory(env), result.registration,
        input.presentation?.usage, input.commandId);
    } catch (error) {
      if (!retryablePostgresFailure(error)) throw error;
    }
  }
  return { instanceId: result.instanceId, recorded: result.recorded, ...(result.record ? { record: result.record } : {}),
    ...(quotaWaitsReady && result.registration ? { quotaWaitsReadyFor: result.registration.ownerUserId } : {}) };
}

/** Record the first reply of an Agent Launch and clear any active account billing hold on its registration. */
export async function recordAgentLaunchFirstReply(env: PostgresAuthorityFleetEnv, input: {
  requestId: string; channelId: string; runId: string; actorUserId: string; at: string;
}): Promise<{ recorded: boolean; launchAgeMs?: number }> {
  const repo = runtimeRepository(env);
  const recorded = await repo.recordAgentLaunchFirstReply(input);
  if (recorded.recorded) {
    const registration = await repo.readRunRegistration({ requestId: `${input.requestId}:reg`,
      channelId: input.channelId, runId: input.runId }).catch(() => undefined);
    if (registration) {
      await clearRegistrationAccountHold(runtimeDirectory(env), {
        requestId: `${input.requestId}:clear-hold`, ...registration }).catch(() => undefined);
    }
  }
  return recorded;
}
