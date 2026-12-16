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
import { channelMessageCommand, deliverChannelMessage } from "./channel-messages";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import {
  postgresMessageLiveAudience,
  withPostgresMessageRequestScope,
} from "./postgres-message-authority";
import { POSTGRES_AUTHORITY_TIMEOUTS, postgresAuthorityShardId } from "./postgres-authority-http";
import { wakeRestingInstances } from "./registration-launch-dispatch";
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

export interface SpaceFlowAgentSignalDelivery {
  channelId: string;
  messageId: string;
  spaceId: string;
  requestId: string;
  at: string;
  body: string;
  metadata: Record<string, unknown>;
}

type DeliverSpaceFlowSignal = (
  env: Env,
  signal: SpaceFlowAgentSignalDelivery,
) => Promise<{ wokenInstanceIds: string[] }>;

function sendSpaceFlowSignal(
  deliver: DeliverSpaceFlowSignal,
  env: Env,
  input: Omit<SpaceFlowAgentSignalDelivery, "messageId">,
): Promise<{ wokenInstanceIds: string[] }> {
  return deliver(env, {
    ...input,
    messageId: spaceFlowFeedMessageId(input.channelId),
  });
}

const SPACE_FLOW_SYSTEM_SENDER = {
  kind: "system",
  id: "xmatrix-system",
  identityId: "xmatrix-system",
  label: "xMatrix",
  userId: "",
  email: "",
} as const;

let lastSignalEntityVersion = 0;
const cleanedLegacyFeedChannels = new Set<string>();

function nextSignalEntityVersion(): number {
  const now = Date.now();
  lastSignalEntityVersion = now > lastSignalEntityVersion ? now : lastSignalEntityVersion + 1;
  return lastSignalEntityVersion;
}

/**
 * Best-effort permanent removal of any pre-cutover visible `app:xmatrix:space-flows:<channelId>`
 * block left in a subscribed Flow from earlier builds.
 */
export async function deleteLegacySpaceFlowFeedBlock(
  env: Env,
  input: {
    commandId: string;
    channelId: string;
    actorUserId: string;
  },
): Promise<boolean> {
  const messageId = spaceFlowFeedMessageId(input.channelId);
  try {
    await channelMessageCommand(env, input.channelId, "delete-message", {
      commandId: `space-flows-cleanup:${input.channelId}:${input.commandId}`.slice(0, 200),
      channelId: input.channelId,
      messageId,
      principal: { kind: "user", id: input.actorUserId },
    });
    return true;
  } catch {
    return false;
  }
}

function formatInvisibleSpaceFlowEventBody(event: SpaceFlowCatalogEvent): string {
  const kindLabel = event.kind === "created" ? "新建 Flow" : "摘要更新";
  const header = `[Space Flow 后台实时推送 · 仅推送给常驻 Agent，不会写入频道正文]`;
  const source = `来源：channel:${event.sourceChannelId}（${event.sourceChannelName}）· ${kindLabel}（${event.at}）`;
  const detail = event.summary?.trim() ? event.summary.trim() : "（新创建的公开 Flow，暂无摘要）";
  const guidance = "说明：仅当此变动属于实质状态切换、新拍板项、新阻塞或关键指标变化时，用 `patch:` 原地微调对应板块；细节波动或无关改动请保持静默（输出零个 `⟦doc⟧` 块，不要发新消息）。";
  return `${header}\n${source}\n${detail}\n\n${guidance}`;
}

function formatInvisibleSpaceFlowSnapshotBody(items: readonly SpaceFlowFeedItem[], at: string): string {
  const header = `[Space Flow 实时订阅已开启 · 初始快照（仅推送给常驻 Agent，不会写入频道正文，${at}）]`;
  const lines = items.map((item) => {
    const suffix = item.summary?.trim() ? ` — ${item.summary.trim()}` : "（新建 Flow）";
    return `- channel:${item.channelId}（${item.name}）${suffix}`;
  });
  const body = lines.length > 0 ? lines.join("\n") : "（当前 Space 暂无其他近期活跃的公开 Flow）";
  const guidance = "说明：后续全 Space 公开 Flow 新建或摘要更新会以隐形后台信号直接唤醒你，绝不会写入频道正文。按需 `patch:` 原地更新受影响板块即可，无实质变化保持静默。";
  return `${header}\n${body}\n\n${guidance}`;
}

const RESTING_WAKE_CATCHUP_HINT =
  "（你刚从休眠中被后台实时推送唤醒，如有需要可顺手用 `xmatrix channels` 扫一眼休眠期间活跃的公开 Flow 摘要并补齐过期状态。）";

export async function deliverInvisibleSpaceFlowSignal(
  env: Env,
  input: SpaceFlowAgentSignalDelivery,
  dependencies: {
    readLiveAudience?: (channelId: string) => Promise<{ instanceOwnerUserIds: string[] }>;
    deliverLive?: typeof deliverChannelMessage;
    wakeResting?: typeof wakeRestingInstances;
  } = {},
): Promise<{ wokenInstanceIds: string[] }> {
  const audience = dependencies.readLiveAudience
    ? await dependencies.readLiveAudience(input.channelId)
    : await withPostgresMessageRequestScope(env, (scope) =>
      postgresMessageLiveAudience(env, input.channelId, scope),
    );
  if (audience.instanceOwnerUserIds.length > 0) {
    const deliverLive = dependencies.deliverLive ?? deliverChannelMessage;
    const delivery = await deliverLive(
      env,
      {
        channelId: input.channelId,
        messageId: input.messageId,
        sequence: 1,
        deliveryKind: "update",
        entityVersion: nextSignalEntityVersion(),
        sentAt: input.at,
        editedAt: input.at,
        body: input.body,
        from: { ...SPACE_FLOW_SYSTEM_SENDER },
        metadata: input.metadata,
        wakeAllLiveAgents: true,
      },
      {
        // Invisible background trigger: deliver ONLY to live Agent instances,
        // never to Human WebSockets and never persisted in `data.messages`.
        recipientUserIds: [],
        recipientNotifications: [],
        instanceOwnerUserIds: audience.instanceOwnerUserIds,
      },
    );
    if (delivery.wokenInstanceIds.length > 0) {
      return { wokenInstanceIds: delivery.wokenInstanceIds };
    }
  }
  const wakeResting = dependencies.wakeResting ?? wakeRestingInstances;
  const wakeKey = `space-flows:${input.channelId}:${input.requestId}`.slice(0, 160);
  const resumed = await wakeResting(env, {
    commandId: `space-flows-wake:${input.channelId}:${input.requestId}`.slice(0, 200),
    channelId: input.channelId,
    sourceMessageId: input.messageId,
    wakeKey,
    prompt: `${input.body}\n\n${RESTING_WAKE_CATCHUP_HINT}`,
  });
  return { wokenInstanceIds: resumed.woken.map((entry) => entry.instanceId) };
}

/**
 * Fan out a committed open-Flow catalog change (piggybacking on the existing
 * `publishCatalogChanges` WebSocket catalog stream) directly to live Agents in
 * every Flow in the same Space that subscribed to `space:flows`.
 *
 * Invisible & cycle-safe by construction:
 * - Never persists a visible message into `data.messages` and never sends Human
 *   WebSocket frames (zero pollution in Overview Flows across all clients).
 * - Never affects human WebSocket `space_channel_catalog_changed` delivery.
 * - Rejects closed source Flows, self-edges, and mutual subscriber edges
 *   (`allowsSpaceFlowFanoutEdge`).
 */
export async function fanoutSpaceFlowCatalogEvent(
  env: Env,
  repository: Pick<PostgresSpaceControlRepository, "listSpaceFlowSubscribers">,
  input: {
    requestId: string;
    event: SpaceFlowCatalogEvent;
  },
  dependencies: {
    deliverSignal?: DeliverSpaceFlowSignal;
    cleanupLegacyBlock?: typeof deleteLegacySpaceFlowFeedBlock;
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
  const deliver = dependencies.deliverSignal ?? deliverInvisibleSpaceFlowSignal;
  const cleanupLegacy = dependencies.cleanupLegacyBlock ?? deleteLegacySpaceFlowFeedBlock;
  const useIsolateCleanupCache = !dependencies.cleanupLegacyBlock;
  const item: SpaceFlowFeedItem = {
    channelId: event.sourceChannelId,
    name: event.sourceChannelName,
    ...(event.summary ? { summary: event.summary } : {}),
    kind: event.kind,
    at: event.at,
  };
  const body = formatInvisibleSpaceFlowEventBody(event);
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
      const cleanupActorId = subscriber.subscribedByUserId ?? subscriber.createdByUserId;
      if (cleanupActorId && (!useIsolateCleanupCache || !cleanedLegacyFeedChannels.has(subscriber.channelId))) {
        if (useIsolateCleanupCache) {
          if (cleanedLegacyFeedChannels.size >= 256) cleanedLegacyFeedChannels.clear();
          cleanedLegacyFeedChannels.add(subscriber.channelId);
        }
        await cleanupLegacy(env, {
          commandId: input.requestId,
          channelId: subscriber.channelId,
          actorUserId: cleanupActorId,
        });
      }
      const factOutcome = mergeSpaceFlowFeedFact(undefined, {
        spaceId: event.spaceId,
        at: event.at,
        item,
      });
      const result = await sendSpaceFlowSignal(deliver, env, {
        channelId: subscriber.channelId,
        spaceId: event.spaceId,
        requestId: input.requestId,
        at: event.at,
        body,
        metadata: factOutcome.appMetadata,
      });
      if (result.wokenInstanceIds.length > 0) {
        notifiedChannelIds.push(subscriber.channelId);
        wokenInstanceIds.push(...result.wokenInstanceIds);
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

/**
 * Sends a one-shot invisible initial snapshot of recent open Flows to any live
 * Agent in a newly subscribed Flow without creating a visible message block.
 */
export async function notifySubscribedSpaceFlowSnapshot(
  env: Env,
  input: {
    commandId: string;
    spaceId: string;
    channelId: string;
    at: string;
  },
  dependencies: {
    deliverSignal?: DeliverSpaceFlowSignal;
    cleanupLegacyBlock?: typeof deleteLegacySpaceFlowFeedBlock;
  } = {},
): Promise<{ wokenInstanceIds: string[] }> {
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
  const factOutcome = mergeSpaceFlowFeedFact(undefined, {
    spaceId: input.spaceId,
    at: input.at,
    initialItems,
  });
  const deliver = dependencies.deliverSignal ?? deliverInvisibleSpaceFlowSignal;
  return sendSpaceFlowSignal(deliver, env, {
    channelId: input.channelId,
    spaceId: input.spaceId,
    requestId: input.commandId,
    at: input.at,
    body: formatInvisibleSpaceFlowSnapshotBody(initialItems, input.at),
    metadata: factOutcome.appMetadata,
  });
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
