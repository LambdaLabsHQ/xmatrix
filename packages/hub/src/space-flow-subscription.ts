import { PostgresSpaceControlRepository } from "@xmatrix/db";
import {
  allowsSpaceFlowFanoutEdge,
  mergeSpaceFlowFeedFact,
  SPACE_FLOW_FEED_MAX_ITEMS,
  SPACE_FLOW_MAX_SUBSCRIBERS,
  spaceFlowFeedMessageId,
  type SpaceFlowFeedEventKind,
  type SpaceFlowFeedItem,
  type SpaceFlowSubscription,
} from "@xmatrix/protocol";
import { upsertChannelAppFact } from "./channel-messages";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS, postgresAuthorityShardId } from "./postgres-authority-http";
import type { Env } from "./types";

export interface SpaceFlowCatalogEvent {
  spaceId: string;
  sourceChannelId: string;
  sourceChannelName: string;
  sourceChannelMode: "open" | "closed";
  sourceIsSubscriber: boolean;
  kind: SpaceFlowFeedEventKind;
  summary?: string;
  at: string;
}

/**
 * Fan out a committed open-Flow catalog change (piggybacking on the existing
 * `publishCatalogChanges` WebSocket catalog stream) to every Flow in the same
 * Space that subscribed to `space:flows`.
 *
 * Cycle-safe by construction:
 * - Never affects human WebSocket `space_channel_catalog_changed` delivery.
 * - Rejects closed source Flows, self-edges, and mutual subscriber edges
 *   (`allowsSpaceFlowFanoutEdge`).
 * - Writes into the target Flow with `scheduleAbout: false` so pushing never
 *   triggers `channel-about` recursion.
 */
export async function fanoutSpaceFlowCatalogEvent(
  env: Env,
  repository: Pick<PostgresSpaceControlRepository, "listSpaceFlowSubscribers">,
  input: {
    requestId: string;
    event: SpaceFlowCatalogEvent;
  },
  dependencies: {
    upsertFact?: typeof upsertChannelAppFact;
  } = {},
): Promise<{ notifiedChannelIds: string[]; wokenInstanceIds: string[] }> {
  const { event } = input;
  if (event.sourceChannelMode !== "open" || event.sourceIsSubscriber) {
    return { notifiedChannelIds: [], wokenInstanceIds: [] };
  }
  const subscribers = await repository.listSpaceFlowSubscribers({
    requestId: input.requestId,
    spaceId: event.spaceId,
    excludeChannelId: event.sourceChannelId,
    limit: SPACE_FLOW_MAX_SUBSCRIBERS,
  });
  if (subscribers.length === 0) {
    return { notifiedChannelIds: [], wokenInstanceIds: [] };
  }
  const upsert = dependencies.upsertFact ?? upsertChannelAppFact;
  const item: SpaceFlowFeedItem = {
    channelId: event.sourceChannelId,
    name: event.sourceChannelName,
    ...(event.summary ? { summary: event.summary } : {}),
    kind: event.kind,
    at: event.at,
  };
  const notifiedChannelIds: string[] = [];
  const wokenInstanceIds: string[] = [];
  const results = await Promise.allSettled(
    subscribers.map(async (subscriber) => {
      if (!allowsSpaceFlowFanoutEdge({
        sourceChannelId: event.sourceChannelId,
        sourceChannelMode: event.sourceChannelMode,
        sourceIsSubscriber: event.sourceIsSubscriber,
        targetChannelId: subscriber.channelId,
      })) {
        return;
      }
      const authorityUserId = subscriber.subscribedByUserId ?? subscriber.createdByUserId;
      if (!authorityUserId) return;
      const result = await upsert(env, {
        commandId: `space-flows:${subscriber.channelId}:${input.requestId}`.slice(0, 200),
        channelId: subscriber.channelId,
        messageId: spaceFlowFeedMessageId(subscriber.channelId),
        xmatrixAuthor: true,
        includeActivityProvenance: false,
        scheduleAbout: false,
        principal: { kind: "user", id: authorityUserId },
        merge: (existingMetadata) => mergeSpaceFlowFeedFact(existingMetadata, {
          spaceId: event.spaceId,
          at: event.at,
          item,
        }),
      });
      if (result.mode !== "unchanged") {
        notifiedChannelIds.push(subscriber.channelId);
        wokenInstanceIds.push(...result.wokenLiveInstanceIds);
      }
    }),
  );
  for (const outcome of results) {
    if (outcome.status === "rejected") {
      console.warn("Space Flow subscription fanout failed for subscriber", {
        spaceId: event.spaceId,
        sourceChannelId: event.sourceChannelId,
        error: outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason),
      });
    }
  }
  return { notifiedChannelIds, wokenInstanceIds };
}

export async function seedSpaceFlowFeedBlock(
  env: Env,
  input: {
    commandId: string;
    spaceId: string;
    channelId: string;
    actorUserId: string;
    at: string;
    underMessageId?: string;
    afterMessageId?: string;
  },
): Promise<{ blockMessageId: string }> {
  const shardId = postgresAuthorityShardId(env, "Space Flow subscription");
  const database = createPostgresAuthorityDatabase(env, {
    applicationName: "xmatrix-hub-space-flows",
    ...POSTGRES_AUTHORITY_TIMEOUTS,
  });
  const repository = new PostgresSpaceControlRepository(database, shardId);
  const recent = await repository.listRecentOpenSpaceFlows({
    requestId: input.commandId,
    spaceId: input.spaceId,
    excludeChannelId: input.channelId,
    limit: SPACE_FLOW_FEED_MAX_ITEMS,
  });
  const initialItems: SpaceFlowFeedItem[] = recent.map((flow) => ({
    channelId: flow.channelId,
    name: flow.name,
    ...(flow.summary ? { summary: flow.summary } : {}),
    kind: flow.summary ? "summary" : "created",
    at: flow.updatedAt,
  }));
  const blockMessageId = spaceFlowFeedMessageId(input.channelId);
  await upsertChannelAppFact(env, {
    commandId: `space-flows-seed:${input.channelId}:${input.commandId}`.slice(0, 200),
    channelId: input.channelId,
    messageId: blockMessageId,
    xmatrixAuthor: true,
    includeActivityProvenance: false,
    scheduleAbout: false,
    principal: { kind: "user", id: input.actorUserId },
    ...(input.underMessageId ? { underMessageId: input.underMessageId } : {}),
    ...(input.afterMessageId ? { afterMessageId: input.afterMessageId } : {}),
    merge: (existingMetadata) => mergeSpaceFlowFeedFact(existingMetadata, {
      spaceId: input.spaceId,
      at: input.at,
      initialItems,
    }),
  });
  return { blockMessageId };
}

export function buildSpaceFlowSubscriptionValue(
  enabled: boolean,
  actorUserId: string,
  at: string,
): SpaceFlowSubscription | null {
  if (!enabled) return null;
  return {
    enabled: true,
    scope: "open",
    subscribedAt: at,
    subscribedByUserId: actorUserId,
  };
}
