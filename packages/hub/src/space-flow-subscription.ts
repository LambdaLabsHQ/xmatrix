import { PostgresSpaceControlRepository, type PostgresAppRepository } from "@xmatrix/db";
import {
  allowsSpaceFlowFanoutEdge,
  legacySpaceFlowFeedMessageId,
  mergeSpaceFlowFeedFact,
  SPACE_FLOW_FEED_MAX_ITEMS,
  SPACE_FLOW_MAX_SUBSCRIBERS,
  spaceFlowFeedMessageId,
  type SpaceFlowFeedEventKind,
  type SpaceFlowFeedItem,
  SPACE_CONNECTOR,
  SPACE_FLOW_SOURCE,
} from "@xmatrix/protocol";
import { channelMessageCommand, upsertChannelAppFact } from "./channel-messages";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS, postgresAuthorityShardId } from "./postgres-authority-http";
import type { Env } from "./types";
import type { ConnectorSubscriptionSync } from "./connectors/provider";

export interface SpaceFlowCatalogEvent {
  spaceId: string;
  sourceChannelId: string;
  sourceChannelName: string;
  sourceChannelMode: "open" | "closed";
  kind: SpaceFlowFeedEventKind;
  summary?: string;
  at: string;
}

const cleanedLegacyFeedChannels = new Set<string>();

/**
 * Best-effort removal of pre-unification `app:xmatrix:space-flows:<channelId>`
 * blocks left in a subscribed Flow from earlier builds.
 */
export async function deleteLegacySpaceFlowFeedBlock(
  env: Env,
  input: {
    commandId: string;
    channelId: string;
    actorUserId: string;
  },
): Promise<boolean> {
  const messageId = legacySpaceFlowFeedMessageId(input.channelId);
  try {
    await channelMessageCommand(env, input.channelId, "delete-message", {
      commandId: `space-flows-legacy-cleanup:${input.channelId}:${input.commandId}`.slice(0, 200),
      channelId: input.channelId,
      messageId,
      principal: { kind: "user", id: input.actorUserId },
    });
    return true;
  } catch {
    return false;
  }
}

const SPACE_FLOW_EVALUATION_PROMPT_NOTE =
  "（频道内已原地更新折叠数据源块 `Space Flows`：仅当此变动属于实质状态切换、新拍板项、新阻塞或关键指标变化时，用 `patch:` 原地更新对应板块；无实质变化请保持静默。）";

/**
 * Fan out a committed open-Flow catalog change into every subscribed Flow's
 * persisted, single-line folded & human-quiet live source block
 * (`app:xmatrix:source:space-flows:<channelId>`), using the unified
 * block-change evaluation wake path (live WS + resting Agent resume).
 *
 * Cycle-safe and low-noise by construction:
 * - Authored by `xmatrix-system` (read-only to Agents, eliminating edit loops).
 * - Carries `xmatrixQuiet: true` (`messageKind = "xmatrix.quiet"`): never marks
 *   unread, never hijacks sidebar previews, never bumps `activity_at`, never pushes.
 * - Carries `xmatrixFold` (`defaultCollapsed: true, kind: "source"`): renders as
 *   one quiet expandable line; readers can inspect sources or leave inline comments.
 * - Rejects closed source Flows, self-edges, and mutual subscriber edges
 *   (`allowsSpaceFlowFanoutEdge`).
 */
export async function fanoutSpaceFlowCatalogEvent(
  env: Env,
  repository: Pick<PostgresAppRepository, "connectorEventRoutes">,
  input: {
    requestId: string;
    event: SpaceFlowCatalogEvent;
  },
  dependencies: {
    upsertFact?: typeof upsertChannelAppFact;
    cleanupLegacyBlock?: typeof deleteLegacySpaceFlowFeedBlock;
  } = {},
): Promise<{ notifiedChannelIds: string[]; wokenInstanceIds: string[] }> {
  const { event } = input;
  if (event.sourceChannelMode !== "open") {
    return { notifiedChannelIds: [], wokenInstanceIds: [] };
  }
  const routes = await repository.connectorEventRoutes({
    requestId: input.requestId,
    connectionId: `${event.spaceId}:${SPACE_CONNECTOR.id}`,
    sourceRef: SPACE_FLOW_SOURCE,
    originChannelId: event.sourceChannelId,
    limit: SPACE_FLOW_MAX_SUBSCRIBERS,
  });
  const subscribers = routes.filter(route => route.spaceId === event.spaceId && route.features.includes("updates"));
  if (subscribers.length === 0) {
    return { notifiedChannelIds: [], wokenInstanceIds: [] };
  }
  const sourceIsSubscriber = subscribers.some(route => route.channelId === event.sourceChannelId);
  const upsertFact = dependencies.upsertFact ?? upsertChannelAppFact;
  const cleanupLegacy = dependencies.cleanupLegacyBlock ?? deleteLegacySpaceFlowFeedBlock;
  const useIsolateCleanupCache = !dependencies.cleanupLegacyBlock;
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
        sourceIsSubscriber,
        targetChannelId: subscriber.channelId,
      })) {
        return;
      }
      const actorUserId = subscriber.authorityRootUserId;
      if (!actorUserId) return;
      if (!useIsolateCleanupCache || !cleanedLegacyFeedChannels.has(subscriber.channelId)) {
        if (useIsolateCleanupCache) {
          if (cleanedLegacyFeedChannels.size >= 256) cleanedLegacyFeedChannels.clear();
          cleanedLegacyFeedChannels.add(subscriber.channelId);
        }
        await cleanupLegacy(env, {
          commandId: input.requestId,
          channelId: subscriber.channelId,
          actorUserId,
        });
      }
      const result = await upsertFact(env, {
        commandId: `space-flows:${subscriber.channelId}:${input.requestId}`.slice(0, 200),
        channelId: subscriber.channelId,
        messageId: spaceFlowFeedMessageId(subscriber.channelId),
        xmatrixAuthor: true,
        includeActivityProvenance: false,
        scheduleAbout: false,
        wakeResting: true,
        restingWakePrompt: `${item.name}${item.summary ? ` — ${item.summary}` : "（新建 Flow）"}\n\n${SPACE_FLOW_EVALUATION_PROMPT_NOTE}`,
        principal: { kind: "user", id: actorUserId },
        merge: (existing) => mergeSpaceFlowFeedFact(existing, {
          spaceId: event.spaceId,
          at: event.at,
          item,
        }),
      });
      if (result.mode !== "unchanged") {
        notifiedChannelIds.push(subscriber.channelId);
      }
      const woken = result.wokenInstanceIds ?? result.wokenLiveInstanceIds;
      if (woken.length > 0) {
        wokenInstanceIds.push(...woken);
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
 * Seeds or refreshes the Channel's persisted 1-line folded & quiet `Space Flows`
 * live source block when a Flow subscribes to `space:flows`, waking any online
 * or resting resident Agent through the unified document-change path.
 */
export async function notifySubscribedSpaceFlowSnapshot(
  env: Env,
  input: {
    commandId: string;
    spaceId: string;
    channelId: string;
    actorUserId: string;
    at: string;
  },
  dependencies: {
    upsertFact?: typeof upsertChannelAppFact;
    listRecentFlows?: () => Promise<Array<{ channelId: string; name: string; summary?: string; updatedAt: string }>>;
  } = {},
): Promise<{ wokenInstanceIds: string[] }> {
  const recent = dependencies.listRecentFlows
    ? await dependencies.listRecentFlows()
    : await (() => {
        const shardId = postgresAuthorityShardId(env, "Space Flow subscription");
        const database = createPostgresAuthorityDatabase(env, {
          applicationName: "xmatrix-hub-space-flows",
          ...POSTGRES_AUTHORITY_TIMEOUTS,
        });
        const repository = new PostgresSpaceControlRepository(database, shardId);
        return repository.listRecentOpenSpaceFlows({
          requestId: input.commandId,
          spaceId: input.spaceId,
          excludeChannelId: input.channelId,
          limit: SPACE_FLOW_FEED_MAX_ITEMS,
        });
      })();
  const initialItems: SpaceFlowFeedItem[] = recent.map((flow) => ({
    channelId: flow.channelId,
    name: flow.name,
    ...(flow.summary ? { summary: flow.summary } : {}),
    kind: flow.summary ? "summary" : "created",
    at: flow.updatedAt,
  }));
  const upsertFact = dependencies.upsertFact ?? upsertChannelAppFact;
  const result = await upsertFact(env, {
    commandId: `space-flows-seed:${input.channelId}:${input.commandId}`.slice(0, 200),
    channelId: input.channelId,
    messageId: spaceFlowFeedMessageId(input.channelId),
    xmatrixAuthor: true,
    includeActivityProvenance: false,
    scheduleAbout: false,
    wakeResting: true,
    principal: { kind: "user", id: input.actorUserId },
    merge: (existing) => mergeSpaceFlowFeedFact(existing, {
      spaceId: input.spaceId,
      at: input.at,
      initialItems,
    }),
  });
  return { wokenInstanceIds: result.wokenInstanceIds ?? result.wokenLiveInstanceIds };
}

export const SPACE_SUBSCRIPTIONS: ConnectorSubscriptionSync = {
  async seed(env, input) {
    await deleteLegacySpaceFlowFeedBlock(env, input);
    return notifySubscribedSpaceFlowSnapshot(env, input);
  },
};
