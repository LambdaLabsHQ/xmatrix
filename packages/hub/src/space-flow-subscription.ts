import {
  PostgresAppRepository,
  PostgresSpaceControlRepository,
  type OpenSpacePageSummaryEvent,
} from "@xmatrix/db";
import {
  allowsSpaceFlowFanoutEdge,
  flushSpaceFlowFeedPendingWake,
  flushSpacePageFeedPendingWake,
  legacySpaceFlowFeedMessageId,
  mergeSpaceFlowFeedFact,
  mergeSpacePageFeedFact,
  SPACE_CONNECTOR,
  SPACE_FEED_WAKE_COOLDOWN_MS,
  SPACE_FLOW_FEED_MAX_ITEMS,
  SPACE_FLOW_MAX_SUBSCRIBERS,
  SPACE_FLOW_SOURCE,
  SPACE_PAGE_FEED_MAX_ITEMS,
  SPACE_PAGE_MAX_SUBSCRIBERS,
  SPACE_PAGE_SOURCE,
  spaceFlowFeedMessageId,
  spacePageFeedMessageId,
  type SpaceFlowFeedEventKind,
  type SpaceFlowFeedItem,
  type SpacePageFeedItem,
} from "@xmatrix/protocol";
import { channelMessageCommand, upsertChannelAppFact } from "./channel-messages";
import { summaryPages } from "./page-summary";
import { createPostgresAuthorityDatabase, createPostgresAuthorityFleet } from "./postgres-authority-fleet";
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
const DUE_SPACE_FEED_ROUTES_PER_PASS = 50;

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

const SPACE_PAGE_EVALUATION_PROMPT_NOTE =
  "（频道内已原地更新折叠数据源块 `Space Pages`：仅当公开 Memory 的变动属于实质结论、新问题、状态切换或关键指标变化时，用 `patch:` 原地更新对应板块；无实质变化请保持静默。）";

function formatPageWakeLine(event: OpenSpacePageSummaryEvent): string {
  const heading = event.blockTitle ? `${event.title} › ${event.blockTitle}` : event.title;
  const tag = event.resultKind ? `[${event.resultKind}] ` : "";
  const detail = event.resultText ?? event.summary;
  return detail ? `${heading} — ${tag}${detail}` : heading;
}

async function fanoutSpaceFeedToSubscribers(
  env: Env,
  repository: Pick<PostgresAppRepository, "connectorEventRoutes">,
  input: {
    readonly requestId: string;
    readonly spaceId: string;
    readonly sourceRef: string;
    readonly originChannelId?: string;
    readonly limit: number;
    readonly commandPrefix: string;
    readonly messageIdFor: (channelId: string) => string;
    readonly restingWakePrompt: string;
    readonly warnLabel: string;
    readonly warnMeta: Record<string, unknown>;
    readonly filterSubscribers?: (subscribers: ReadonlyArray<{ channelId: string; authorityRootUserId?: string | null }>, subscriber: { channelId: string; authorityRootUserId?: string | null }) => boolean;
    readonly beforeUpsert?: (channelId: string, actorUserId: string) => Promise<void>;
    readonly merge: Parameters<typeof upsertChannelAppFact>[1]["merge"];
    readonly upsertFact?: typeof upsertChannelAppFact;
  },
): Promise<{ notifiedChannelIds: string[]; wokenInstanceIds: string[] }> {
  const routes = await repository.connectorEventRoutes({
    requestId: input.requestId,
    connectionId: `${input.spaceId}:${SPACE_CONNECTOR.id}`,
    sourceRef: input.sourceRef,
    ...(input.originChannelId ? { originChannelId: input.originChannelId } : {}),
    limit: input.limit,
  });
  const subscribers = routes.filter((route) => route.spaceId === input.spaceId && route.features.includes("updates"));
  if (subscribers.length === 0) {
    return { notifiedChannelIds: [], wokenInstanceIds: [] };
  }
  const upsertFact = input.upsertFact ?? upsertChannelAppFact;
  const notifiedChannelIds: string[] = [];
  const wokenInstanceIds: string[] = [];
  const results = await Promise.allSettled(
    subscribers.map(async (subscriber) => {
      if (input.filterSubscribers && !input.filterSubscribers(subscribers, subscriber)) return;
      const actorUserId = subscriber.authorityRootUserId;
      if (!actorUserId) return;
      if (input.beforeUpsert) await input.beforeUpsert(subscriber.channelId, actorUserId);
      const result = await upsertFact(env, {
        commandId: `${input.commandPrefix}:${subscriber.channelId}:${input.requestId}`.slice(0, 200),
        channelId: subscriber.channelId,
        messageId: input.messageIdFor(subscriber.channelId),
        xmatrixAuthor: true,
        includeActivityProvenance: false,
        scheduleAbout: false,
        restingWakePrompt: input.restingWakePrompt,
        principal: { kind: "user", id: actorUserId },
        merge: input.merge,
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
      console.warn(input.warnLabel, {
        spaceId: input.spaceId,
        ...input.warnMeta,
        error: outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason),
      });
    }
  }
  return { notifiedChannelIds, wokenInstanceIds };
}

/**
 * Fan out a committed open-Flow catalog change into every subscribed Flow's
 * persisted, single-line folded & human-quiet live source block
 * (`app:xmatrix:source:space-flows:<channelId>`), using the unified
 * block-change evaluation wake path with persisted cooldown coalescing.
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
    cooldownMs?: number;
  } = {},
): Promise<{ notifiedChannelIds: string[]; wokenInstanceIds: string[] }> {
  const { event } = input;
  if (event.sourceChannelMode !== "open") {
    return { notifiedChannelIds: [], wokenInstanceIds: [] };
  }
  const cleanupLegacy = dependencies.cleanupLegacyBlock ?? deleteLegacySpaceFlowFeedBlock;
  const useIsolateCleanupCache = !dependencies.cleanupLegacyBlock;
  const item: SpaceFlowFeedItem = {
    channelId: event.sourceChannelId,
    name: event.sourceChannelName,
    ...(event.summary ? { summary: event.summary } : {}),
    kind: event.kind,
    at: event.at,
  };
  return fanoutSpaceFeedToSubscribers(env, repository, {
    requestId: input.requestId,
    spaceId: event.spaceId,
    sourceRef: SPACE_FLOW_SOURCE,
    originChannelId: event.sourceChannelId,
    limit: SPACE_FLOW_MAX_SUBSCRIBERS,
    commandPrefix: "space-flows",
    messageIdFor: spaceFlowFeedMessageId,
    restingWakePrompt: `${item.name}${item.summary ? ` — ${item.summary}` : "（新建 Flow）"}\n\n${SPACE_FLOW_EVALUATION_PROMPT_NOTE}`,
    warnLabel: "Space Flow subscription fanout failed for subscriber",
    warnMeta: { sourceChannelId: event.sourceChannelId },
    filterSubscribers: (subscribers, subscriber) => allowsSpaceFlowFanoutEdge({
      sourceChannelId: event.sourceChannelId,
      sourceChannelMode: event.sourceChannelMode,
      sourceIsSubscriber: subscribers.some((route) => route.channelId === event.sourceChannelId),
      targetChannelId: subscriber.channelId,
    }),
    beforeUpsert: async (channelId, actorUserId) => {
      if (useIsolateCleanupCache && cleanedLegacyFeedChannels.has(channelId)) return;
      if (useIsolateCleanupCache) {
        if (cleanedLegacyFeedChannels.size >= 256) cleanedLegacyFeedChannels.clear();
        cleanedLegacyFeedChannels.add(channelId);
      }
      await cleanupLegacy(env, { commandId: input.requestId, channelId, actorUserId });
    },
    merge: (existing) => mergeSpaceFlowFeedFact(existing, {
      spaceId: event.spaceId,
      at: event.at,
      item,
      ...(dependencies.cooldownMs !== undefined ? { cooldownMs: dependencies.cooldownMs } : {}),
    }),
    upsertFact: dependencies.upsertFact,
  });
}

function toSpacePageFeedItem(event: OpenSpacePageSummaryEvent): SpacePageFeedItem {
  return {
    pageId: event.pageId,
    title: event.title,
    revision: event.revision,
    ...(event.summary ? { summary: event.summary } : {}),
    ...(event.resultKind ? { resultKind: event.resultKind } : {}),
    ...(event.resultText ? { resultText: event.resultText } : {}),
    ...(event.blockId ? { blockId: event.blockId } : {}),
    ...(event.blockTitle ? { blockTitle: event.blockTitle } : {}),
    at: event.at,
  };
}

async function seedSpaceFeedBlock(
  env: Env,
  input: {
    readonly commandPrefix: string;
    readonly commandId: string;
    readonly channelId: string;
    readonly messageId: string;
    readonly actorUserId: string;
    readonly merge: Parameters<typeof upsertChannelAppFact>[1]["merge"];
    readonly upsertFact?: typeof upsertChannelAppFact;
  },
): Promise<{ wokenInstanceIds: string[] }> {
  const upsertFact = input.upsertFact ?? upsertChannelAppFact;
  const result = await upsertFact(env, {
    commandId: `${input.commandPrefix}:${input.channelId}:${input.commandId}`.slice(0, 200),
    channelId: input.channelId,
    messageId: input.messageId,
    xmatrixAuthor: true,
    includeActivityProvenance: false,
    scheduleAbout: false,
    principal: { kind: "user", id: input.actorUserId },
    merge: input.merge,
  });
  return { wokenInstanceIds: result.wokenInstanceIds ?? result.wokenLiveInstanceIds };
}

/**
 * Fan out a committed open Memory Page summary/result update into every
 * subscribed Flow's persisted 1-line folded & quiet `Space Pages` source block
 * (`app:xmatrix:source:space-pages:<channelId>`). Urgent `problem` results wake
 * immediately; routine updates coalesce across the cooldown window.
 */
export async function fanoutSpacePageSummaryEvent(
  env: Env,
  repository: Pick<PostgresAppRepository, "connectorEventRoutes">,
  input: {
    requestId: string;
    event: OpenSpacePageSummaryEvent;
  },
  dependencies: {
    upsertFact?: typeof upsertChannelAppFact;
    cooldownMs?: number;
  } = {},
): Promise<{ notifiedChannelIds: string[]; wokenInstanceIds: string[] }> {
  const { event } = input;
  const item = toSpacePageFeedItem(event);
  return fanoutSpaceFeedToSubscribers(env, repository, {
    requestId: input.requestId,
    spaceId: event.spaceId,
    sourceRef: SPACE_PAGE_SOURCE,
    limit: SPACE_PAGE_MAX_SUBSCRIBERS,
    commandPrefix: "space-pages",
    messageIdFor: spacePageFeedMessageId,
    restingWakePrompt: `${formatPageWakeLine(event)}\n\n${SPACE_PAGE_EVALUATION_PROMPT_NOTE}`,
    warnLabel: "Space Page subscription fanout failed for subscriber",
    warnMeta: { pageId: event.pageId },
    merge: (existing) => mergeSpacePageFeedFact(existing, {
      spaceId: event.spaceId,
      at: event.at,
      item,
      ...(dependencies.cooldownMs !== undefined ? { cooldownMs: dependencies.cooldownMs } : {}),
    }),
    upsertFact: dependencies.upsertFact,
  });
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
  return seedSpaceFeedBlock(env, {
    commandPrefix: "space-flows-seed",
    commandId: input.commandId,
    channelId: input.channelId,
    messageId: spaceFlowFeedMessageId(input.channelId),
    actorUserId: input.actorUserId,
    upsertFact: dependencies.upsertFact,
    merge: (existing) => mergeSpaceFlowFeedFact(existing, {
      spaceId: input.spaceId,
      at: input.at,
      initialItems,
    }),
  });
}

/**
 * Seeds or refreshes the Channel's persisted 1-line folded & quiet `Space Pages`
 * live source block when a Flow subscribes to `space:pages`.
 */
export async function notifySubscribedSpacePageSnapshot(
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
    listRecentPages?: () => Promise<OpenSpacePageSummaryEvent[]>;
  } = {},
): Promise<{ wokenInstanceIds: string[] }> {
  const recent = dependencies.listRecentPages
    ? await dependencies.listRecentPages()
    : await summaryPages(env).listRecentOpenSpacePages({
        requestId: input.commandId,
        spaceId: input.spaceId,
        limit: SPACE_PAGE_FEED_MAX_ITEMS,
      });
  const initialItems = recent.map(toSpacePageFeedItem);
  return seedSpaceFeedBlock(env, {
    commandPrefix: "space-pages-seed",
    commandId: input.commandId,
    channelId: input.channelId,
    messageId: spacePageFeedMessageId(input.channelId),
    actorUserId: input.actorUserId,
    upsertFact: dependencies.upsertFact,
    merge: (existing) => mergeSpacePageFeedFact(existing, {
      spaceId: input.spaceId,
      at: input.at,
      initialItems,
    }),
  });
}

/**
 * Scheduled minute pass: flushes any coalesced `space:flows` / `space:pages`
 * updates whose cooldown window has elapsed so burst updates never stay stranded
 * without waking the resident Agent.
 */
export async function flushDueSpaceFeedWakes(
  env: Env,
  dependencies: {
    nowIso?: () => string;
    cooldownMs?: number;
    listRoutes?: () => Promise<Array<{ spaceId: string; channelId: string; sourceRef: string; authorityRootUserId: string; features: string[] }>>;
    upsertFact?: typeof upsertChannelAppFact;
  } = {},
): Promise<{ flushedChannelIds: string[]; wokenInstanceIds: string[] }> {
  const at = dependencies.nowIso ? dependencies.nowIso() : new Date().toISOString();
  const cooldownMs = dependencies.cooldownMs ?? SPACE_FEED_WAKE_COOLDOWN_MS;
  const upsertFact = dependencies.upsertFact ?? upsertChannelAppFact;
  const routes = dependencies.listRoutes
    ? await dependencies.listRoutes()
    : await (async () => {
        const all: Array<{ spaceId: string; channelId: string; sourceRef: string; authorityRootUserId: string; features: string[] }> = [];
        for (const shard of createPostgresAuthorityFleet(env, {
          applicationName: "xmatrix-space-feed-flush",
          statementTimeoutMs: 5_000,
          transactionTimeoutMs: 10_000,
          lockTimeoutMs: 2_000,
        }).physicalShards) {
          const shardRoutes = await new PostgresAppRepository(shard.database).listSpaceFeedRoutes({
            requestId: crypto.randomUUID(),
            sourceRefs: [SPACE_FLOW_SOURCE, SPACE_PAGE_SOURCE],
            limit: DUE_SPACE_FEED_ROUTES_PER_PASS,
          });
          all.push(...shardRoutes);
        }
        return all;
      })();

  const flushedChannelIds: string[] = [];
  const wokenInstanceIds: string[] = [];
  for (const route of routes) {
    if (!route.authorityRootUserId || !route.features.includes("updates")) continue;
    const isPages = route.sourceRef === SPACE_PAGE_SOURCE;
    const messageId = isPages ? spacePageFeedMessageId(route.channelId) : spaceFlowFeedMessageId(route.channelId);
    const note = isPages ? SPACE_PAGE_EVALUATION_PROMPT_NOTE : SPACE_FLOW_EVALUATION_PROMPT_NOTE;
    try {
      const result = await upsertFact(env, {
        commandId: `space-feed-flush:${route.sourceRef}:${route.channelId}:${at.slice(0, 16)}`.slice(0, 200),
        channelId: route.channelId,
        messageId,
        xmatrixAuthor: true,
        includeActivityProvenance: false,
        scheduleAbout: false,
        updateOnly: true,
        restingWakePrompt: `合并窗口已到，请核对本频道 \`${isPages ? "Space Pages" : "Space Flows"}\` 源块内的最新动态。\n\n${note}`,
        principal: { kind: "user", id: route.authorityRootUserId },
        merge: (existing) => isPages
          ? flushSpacePageFeedPendingWake(existing, { at, cooldownMs })
          : flushSpaceFlowFeedPendingWake(existing, { at, cooldownMs }),
      });
      if (result.mode !== "unchanged") {
        flushedChannelIds.push(route.channelId);
      }
      const woken = result.wokenInstanceIds ?? result.wokenLiveInstanceIds;
      if (woken.length > 0) {
        wokenInstanceIds.push(...woken);
      }
    } catch (error) {
      console.warn("Space feed wake flush failed for subscriber", {
        spaceId: route.spaceId,
        channelId: route.channelId,
        sourceRef: route.sourceRef,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { flushedChannelIds, wokenInstanceIds };
}

export const SPACE_SUBSCRIPTIONS: ConnectorSubscriptionSync = {
  async seed(env, input) {
    if (input.sourceRef === SPACE_PAGE_SOURCE) {
      return notifySubscribedSpacePageSnapshot(env, input);
    }
    await deleteLegacySpaceFlowFeedBlock(env, input);
    return notifySubscribedSpaceFlowSnapshot(env, input);
  },
};
