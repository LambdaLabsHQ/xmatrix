import { channelAboutCoalesceSchedule } from "@xmatrix/core-mbt";
import { PostgresSpacePlacementDirectory, scheduleChannelAboutUpdate } from "@xmatrix/db";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import {
  ACTIVE_EDIT_MAX_WAIT_MS,
  channelAboutTriggerDelayMs,
  type ChannelAboutTriggerEvent,
} from "./channel-about-policy";
import { createPostgresAuthorityDatabase, createPostgresAuthorityFleet } from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS } from "./postgres-authority-http";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import { channelSpaceId } from "./space-reads";
import type { Env } from "./types";

/**
 * Schedules a debounced Channel About refresh in PostgreSQL and wakes the
 * Channel's Durable Object coordinator (`RelayPostgresAgentLaunchChannel`).
 * Repeated appends/edits coalesce onto a single due timestamp capped by
 * `ACTIVE_EDIT_MAX_WAIT_MS`.
 */
export async function scheduleChannelAbout(
  env: Env,
  input: { channelId: string; spaceId?: string; event: ChannelAboutTriggerEvent },
): Promise<void> {
  const spaceId = input.spaceId ?? await channelSpaceId(env, input.channelId);
  const fleet = createPostgresAuthorityFleet(env, {
    applicationName: "xmatrix-channel-about-schedule",
    ...POSTGRES_AUTHORITY_TIMEOUTS,
  });
  const placement = await new PostgresSpacePlacementDirectory(fleet.directoryDatabase).resolve(
    { requestId: `channel-about-placement:${crypto.randomUUID()}`, operation: "channel.about.placement" },
    spaceId,
  );
  if (placement.state !== "active" || placement.spaceId !== spaceId) return;
  const database = createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-channel-about-schedule",
    connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
    statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000,
    lockTimeoutMs: 2_000,
  });
  const nowMs = Date.now();
  const delayMs = channelAboutTriggerDelayMs(input.event);
  const { dueAtMs } = channelAboutCoalesceSchedule({
    nowMs,
    delayMs,
    maxWaitMs: ACTIVE_EDIT_MAX_WAIT_MS,
  });
  await scheduleChannelAboutUpdate(database, {
    spaceId,
    channelId: input.channelId,
    now: new Date(nowMs).toISOString(),
    dueAt: new Date(dueAtMs).toISOString(),
    maxWaitMs: ACTIVE_EDIT_MAX_WAIT_MS,
    placement: { spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch },
  });
  await wakeAgentLaunchCoordinator(env, input.channelId, ["channelAbout"]).catch(() => undefined);
}
