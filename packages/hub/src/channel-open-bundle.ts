import { PostgresPageRepository, type PostgresMessagePlacement } from "@xmatrix/db";
import type { BlockEvaluationTraceRecord, ChannelMessage, ChannelOpenBundle } from "@xmatrix/protocol";
import { channelMessageHistory, channelMessageOutline } from "./channel-messages";
import { connectorActionRequestRepository } from "./connectors/credentials";
import { pendingCrossSpaceReadsForChannel } from "./cross-space-read";
import { pageDatabaseOptions } from "./index-routes-pages";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import {
  evictCachedMessageRoute,
  postgresCachedMessageRoute,
  postgresListChannelEvaluationTraces,
} from "./postgres-message-authority";
import { runtimeRepository } from "./runtime";
import type { Env } from "./types";

const MAX_BUNDLE_MESSAGE_IDS = 100;

export interface ChannelOpenParallelReads {
  readonly route: Promise<{ placement: PostgresMessagePlacement; fromCache: boolean } | null>;
  readonly evaluationTraces: Promise<BlockEvaluationTraceRecord[] | undefined>;
  readonly pendingCrossSpaceReads: Promise<unknown[] | undefined>;
  readonly connectorActionRequests: Promise<unknown[] | undefined>;
  readonly outline?: Promise<{ entries: unknown[] } | undefined>;
}

/**
 * Starts the channel-open sidecar reads that do not depend on the returned
 * history page so they run concurrently with `history` on the same open turn.
 */
export function startChannelOpenParallelReads(
  env: Env,
  input: {
    readonly channelId: string;
    readonly actorUserId: string;
    readonly includeOutline?: boolean;
  },
): ChannelOpenParallelReads {
  const { channelId, actorUserId } = input;
  const principal = { kind: "user" as const, id: actorUserId };
  const route = postgresCachedMessageRoute(env, channelId, `channel-open-route:${crypto.randomUUID()}`)
    .catch(() => null);
  const evaluationTraces = postgresListChannelEvaluationTraces(env, { channelId, principal })
    .catch(() => undefined);
  const pendingCrossSpaceReads = pendingCrossSpaceReadsForChannel(env, channelId, actorUserId)
    .catch(() => undefined);
  const connectorActionRequests = route.then(async (resolved) => {
    if (!resolved) return undefined;
    try {
      return await connectorActionRequestRepository(env).pending({
        channelId,
        spaceId: resolved.placement.spaceId,
        actorUserId,
      });
    } catch (error) {
      const status = (error as { status?: unknown })?.status;
      if (status === 403) return [];
      if (resolved.fromCache && status === 404) {
        evictCachedMessageRoute(env, channelId);
        const fresh = await postgresCachedMessageRoute(env, channelId, `channel-open-approvals-retry:${crypto.randomUUID()}`).catch(() => null);
        if (!fresh) return undefined;
        try {
          return await connectorActionRequestRepository(env).pending({
            channelId,
            spaceId: fresh.placement.spaceId,
            actorUserId,
          });
        } catch (retryError) {
          return (retryError as { status?: unknown })?.status === 403 ? [] : undefined;
        }
      }
      return undefined;
    }
  });
  const outline = input.includeOutline
    ? channelMessageOutline(env, { channelId, principal })
      .then((res) => ({ entries: [...res.entries] }))
      .catch(() => undefined)
    : undefined;
  return {
    route,
    evaluationTraces,
    pendingCrossSpaceReads,
    connectorActionRequests,
    ...(outline ? { outline } : {}),
  };
}

function extractBundleMessageIds(messages: readonly Pick<ChannelMessage, "messageId" | "from" | "metadata">[]): {
  readonly launchSourceMessageIds: string[];
  readonly agentMessageIds: string[];
} {
  const launchIds: string[] = [];
  const agentIds: string[] = [];
  const seenLaunch = new Set<string>();
  const seenAgent = new Set<string>();
  for (const message of messages) {
    const id = typeof message.messageId === "string" ? message.messageId.trim() : "";
    if (!id) continue;
    if (launchIds.length < MAX_BUNDLE_MESSAGE_IDS && !seenLaunch.has(id)) {
      seenLaunch.add(id);
      launchIds.push(id);
    }
    if (message.from?.kind === "agent" && agentIds.length < MAX_BUNDLE_MESSAGE_IDS && !seenAgent.has(id)) {
      seenAgent.add(id);
      agentIds.push(id);
    }
  }
  return { launchSourceMessageIds: launchIds, agentMessageIds: agentIds };
}

/**
 * Completes the `ChannelOpenBundle` after `history` finishes by querying
 * message-scoped launches and page edits in parallel with the already-running
 * sidecar reads. Each section is fault-isolated so an unavailable secondary
 * store never blocks opening a Channel.
 */
export async function finishChannelOpenBundle(
  env: Env,
  input: {
    readonly channelId: string;
    readonly actorUserId: string;
    readonly historyMessages: readonly Pick<ChannelMessage, "messageId" | "from" | "metadata">[];
    readonly parallelReads: ChannelOpenParallelReads;
  },
): Promise<ChannelOpenBundle | null> {
  const resolvedRoute = await input.parallelReads.route;
  if (!resolvedRoute) return null;
  const { placement } = resolvedRoute;
  const { launchSourceMessageIds, agentMessageIds } = extractBundleMessageIds(input.historyMessages);

  const launchesPromise = launchSourceMessageIds.length > 0
    ? runtimeRepository(env).queryAgentLaunches({
      requestId: crypto.randomUUID(),
      channelId: input.channelId,
      sourceMessageIds: launchSourceMessageIds,
      actorUserId: input.actorUserId,
      resolvedPlacement: placement,
    }).catch(() => undefined)
    : Promise.resolve(undefined);

  const pageEditsPromise = agentMessageIds.length > 0
    ? new PostgresPageRepository(
      createPostgresAuthorityDatabase(env, pageDatabaseOptions),
      pageRepositoryOptions(env),
    ).conversationPageEdits({
      requestId: crypto.randomUUID(),
      conversationId: input.channelId,
      spaceId: placement.spaceId,
      messageIds: agentMessageIds,
      principal: { kind: "user", id: input.actorUserId },
    }).catch(() => undefined)
    : Promise.resolve(undefined);

  const [
    evaluationTraces,
    pendingCrossSpaceReads,
    connectorActionRequests,
    launchesPage,
    pageEditsResult,
    outline,
  ] = await Promise.all([
    input.parallelReads.evaluationTraces,
    input.parallelReads.pendingCrossSpaceReads,
    input.parallelReads.connectorActionRequests,
    launchesPromise,
    pageEditsPromise,
    input.parallelReads.outline ?? Promise.resolve(undefined),
  ]);

  return {
    channelId: input.channelId,
    spaceId: placement.spaceId,
    ...(evaluationTraces !== undefined ? { evaluationTraces } : {}),
    ...(pendingCrossSpaceReads !== undefined ? { pendingCrossSpaceReads } : {}),
    ...(connectorActionRequests !== undefined ? { connectorActionRequests } : {}),
    ...(launchesPage !== undefined ? {
      agentLaunches: { sourceMessageIds: launchSourceMessageIds, page: launchesPage },
    } : {}),
    ...(pageEditsResult !== undefined ? {
      pageEdits: {
        messageIds: agentMessageIds,
        spaceId: pageEditsResult.spaceId,
        edits: pageEditsResult.edits,
      },
    } : {}),
    ...(outline !== undefined ? { outline } : {}),
  };
}

/**
 * Single static-URL Channel open bootstrap (`POST /api/channels/open`).
 * Runs history + independent sidecar reads in parallel under one auth & rate-limit
 * check, eliminating per-Channel CORS preflight storms on cold/uncached opens.
 */
export async function openChannelBootstrap(
  env: Env,
  input: {
    readonly channelId: string;
    readonly actorUserId: string;
    readonly historyLimit?: number;
    readonly order?: "sequence" | "position";
    readonly afterSequence?: number;
    readonly ifContentRevision?: number;
    readonly beforePosition?: string;
    readonly beforeMessageId?: string;
    readonly includeOpenBundle?: boolean;
    readonly includeOutline?: boolean;
  },
): Promise<{ history: Record<string, unknown>; unchanged?: boolean; openBundle?: ChannelOpenBundle | null }> {
  const principal = { kind: "user" as const, id: input.actorUserId };
  const parallelReads = input.includeOpenBundle !== false
    ? startChannelOpenParallelReads(env, {
      channelId: input.channelId,
      actorUserId: input.actorUserId,
      includeOutline: input.includeOutline,
    })
    : null;
  let history: Record<string, unknown>;
  let unchanged: boolean | undefined;
  if (input.ifContentRevision !== undefined && input.afterSequence !== undefined) {
    const delta = await channelMessageHistory(env, {
      channelId: input.channelId,
      principal,
      limit: input.historyLimit ?? 50,
      order: "sequence",
      afterSequence: input.afterSequence,
    });
    const rev = (delta.contentAuthority as { contentRevision?: unknown } | undefined)?.contentRevision;
    if (rev === input.ifContentRevision && delta.hasMore === false) {
      history = delta;
      unchanged = true;
    } else {
      history = await channelMessageHistory(env, {
        channelId: input.channelId,
        principal,
        ...(input.historyLimit !== undefined ? { limit: input.historyLimit } : {}),
        order: "position",
      });
      unchanged = false;
    }
  } else {
    history = await channelMessageHistory(env, {
      channelId: input.channelId,
      principal,
      ...(input.historyLimit !== undefined ? { limit: input.historyLimit } : {}),
      ...(input.order !== undefined ? { order: input.order } : {}),
      ...(input.afterSequence !== undefined ? { afterSequence: input.afterSequence } : {}),
      ...(input.beforePosition !== undefined ? { beforePosition: input.beforePosition } : {}),
      ...(input.beforeMessageId !== undefined ? { beforeMessageId: input.beforeMessageId } : {}),
    });
  }
  if (!parallelReads) return { history, ...(unchanged !== undefined ? { unchanged } : {}) };
  const historyMessages = Array.isArray(history.messages)
    ? history.messages as Pick<ChannelMessage, "messageId" | "from" | "metadata">[]
    : [];
  const openBundle = await finishChannelOpenBundle(env, {
    channelId: input.channelId,
    actorUserId: input.actorUserId,
    historyMessages,
    parallelReads,
  });
  return { history, ...(unchanged !== undefined ? { unchanged } : {}), openBundle };
}
