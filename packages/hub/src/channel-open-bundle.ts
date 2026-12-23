import { PostgresPageRepository, type PostgresMessagePlacement } from "@xmatrix/db";
import {
  CHANNEL_LOAD_PLAN_SPEC,
  hasOperationalAgentInvocation,
  isLiveOverviewTimeline,
  isSpaceLiveSourceMetadata,
  MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  messageReferenceSpans,
  pageBlocks,
  parseAgentStopInvocation,
  parseAutoLaunchMentions,
  parseConnectorInvocation,
  visibleOwnedPrivateConnectorResultIds,
  type AgentInvocationQueryPage,
  type BlockEvaluationTraceRecord,
  type ChannelOpenBundle,
  type ChannelOpenBundlePageSummary,
  type ChannelOpenBundlePrivateConnectorResult,
  type FoldableHistoryMessageLike,
  type PageCursorTrailEntry,
  type PageDocument,
  type PageLink,
} from "@xmatrix/protocol";
import { channelMessageHistory, channelMessageOutline } from "./channel-messages";
import { createChannelOpenPhaseMetrics, type ChannelOpenPhaseMetrics } from "./channel-open-observability";
import { connectorActionRequestRepository } from "./connectors/credentials";
import { readConnectorPrivateResults, type PrivateConnectorResultsTimings } from "./connectors/private-result-content";
import { pendingCrossSpaceReadsForChannel, resolvePendingCrossSpaceReadNotices } from "./cross-space-read";
import { pageDatabaseOptions } from "./page-session-client";
import { pageRepositoryOptions } from "./page-blocks-flag";
import { createPostgresAuthorityDatabase } from "./postgres-authority-fleet";
import {
  evictCachedMessageRoute,
  postgresCachedMessageRoute,
} from "./postgres-message-authority";
import { relayContentRepository } from "./relay-r2-upload-private-api";
import { runtimeRepository } from "./runtime-repository";
import type { Env } from "./types";

const MAX_BUNDLE_MESSAGE_IDS = CHANNEL_LOAD_PLAN_SPEC.envelope.maxFoldedHistoryScan;
const MAX_BUNDLE_PAGE_DOCUMENTS = CHANNEL_LOAD_PLAN_SPEC.envelope.maxDocuments;
const MAX_BUNDLE_PAGE_SUMMARIES = CHANNEL_LOAD_PLAN_SPEC.envelope.maxSummaries;
const MAX_BUNDLE_PAGE_REVISIONS = CHANNEL_LOAD_PLAN_SPEC.envelope.maxRevisions;
const MAX_BUNDLE_LINKED_PAGES = 12;
const MAX_BATCH_TAIL_PAGE_SUMMARIES = 48;

/** Only attest a version the history or edits read actually supplied. */
export function channelOpenContentAuthority(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)
    || !("protocolVersion" in raw) || raw.protocolVersion !== 1 || !("contentRevision" in raw)) return undefined;
  const revision = raw.contentRevision;
  return typeof revision === "number" && Number.isSafeInteger(revision) && revision >= 0
    ? { protocolVersion: 1 as const, contentRevision: revision }
    : undefined;
}

/** Separate reads may straddle a commit, even when sent in one response.
 * An unverified empty answer would suppress the client's own edit lookup. */
export function editsMatchOpeningHistory(historyRevision: number | null, editsAuthority: unknown): boolean {
  return historyRevision !== null && historyRevision === channelOpenContentAuthority(editsAuthority)?.contentRevision;
}

export interface ChannelOpenParallelReads {
  readonly route: Promise<{ placement: PostgresMessagePlacement; fromCache: boolean } | null>;
  readonly regionOnly: boolean;
  readonly evaluationTraces: Promise<BlockEvaluationTraceRecord[] | undefined>;
  readonly pendingCrossSpaceReads: Promise<unknown[] | undefined>;
  readonly connectorActionRequests: Promise<unknown[] | undefined>;
  readonly memoryContext: Promise<{
    readonly entries: readonly PageCursorTrailEntry[];
    readonly links: readonly PageLink[];
    readonly contentRevision?: number | null;
    readonly hasPageEdits?: boolean;
  } | undefined>;
  readonly memoryContextStartedAt?: number;
  readonly getMemoryContextWallMs?: () => number;
  readonly getSidecarsWallMs?: () => number;
  readonly outline?: Promise<{ entries: unknown[] } | undefined>;
}

function createPageRepository(env: Env): PostgresPageRepository {
  return new PostgresPageRepository(
    createPostgresAuthorityDatabase(env, pageDatabaseOptions),
    pageRepositoryOptions(env),
  );
}

/**
 * Starts the channel-open sidecar reads that do not depend on the returned
 * history page so they run concurrently with `history` on the same open turn.
 * When `regionOnly` is true (adjacent older-page shard), channel-wide static
 * reads are skipped so off-screen regions only fetch window-scoped data.
 */
export function startChannelOpenParallelReads(
  env: Env,
  input: {
    readonly channelId: string;
    readonly actorUserId: string;
    readonly includeOutline?: boolean;
    readonly regionOnly?: boolean;
  },
  options?: {
    readonly route?: ChannelOpenParallelReads["route"];
    readonly pageRepo?: Pick<PostgresPageRepository, "readConversationMemoryContext">;
    readonly metrics?: ChannelOpenPhaseMetrics;
    readonly now?: () => number;
  },
): ChannelOpenParallelReads {
  const { channelId, actorUserId } = input;
  const regionOnly = input.regionOnly === true;
  const principal = { kind: "user" as const, id: actorUserId };
  const route = options?.route
    ?? Promise.resolve().then(() => postgresCachedMessageRoute(env, channelId, `channel-open-route:${crypto.randomUUID()}`))
      .catch(() => null);
  if (regionOnly) {
    return {
      route,
      regionOnly: true,
      evaluationTraces: Promise.resolve(undefined),
      pendingCrossSpaceReads: Promise.resolve(undefined),
      connectorActionRequests: Promise.resolve(undefined),
      memoryContext: Promise.resolve(undefined),
    };
  }
  const now = options?.now ?? (() => performance.now());
  const sidecarsStartedAt = now();
  let maxSidecarWallMs = 0;
  const trackSidecar = <T>(p: Promise<T>): Promise<T> =>
    p.finally(() => {
      const elapsed = Math.max(0, now() - sidecarsStartedAt);
      if (elapsed > maxSidecarWallMs) maxSidecarWallMs = elapsed;
      if (options?.metrics) options.metrics.sidecarsWallMs = maxSidecarWallMs;
    });
  let cachedPageRepo: Pick<PostgresPageRepository, "readConversationMemoryContext"> | null = options?.pageRepo ?? null;
  const pageRepo = () => (cachedPageRepo ??= createPageRepository(env));
  // Read cursor trail, conversation links, evaluation traces, and cross-space
  // read notices in ONE single `readInSpace` Wave-1 session instead of four
  // separate Hyperdrive checkouts competing for the same origin pool.
  // Start the phase clock immediately so parallel overlap with `history` is never lost.
  const memoryStartedAt = now();
  let measuredMemoryWallMs: number | undefined;
  const finishMemoryTimer = () => {
    measuredMemoryWallMs ??= Math.max(0, now() - memoryStartedAt);
    if (options?.metrics) options.metrics.memoryContextWallMs = measuredMemoryWallMs;
  };
  const primaryShardId = env.RELAY_POSTGRES_SHARD_ID?.trim() ?? "";
  const memoryContextWithSidecars = route.then(async (resolved) => {
    if (!resolved) {
      finishMemoryTimer();
      return undefined;
    }
    const onPrimaryShard = Boolean(primaryShardId && resolved.placement.shardId === primaryShardId);
    return pageRepo()
      .readConversationMemoryContext({
        requestId: crypto.randomUUID(),
        spaceId: resolved.placement.spaceId,
        conversationId: channelId,
        principal,
        resolvedPlacement: resolved.placement,
        includeChannelSidecars: true,
        includePrimaryActionRequestProbe: onPrimaryShard,
      })
      .then(
        (res) => {
          finishMemoryTimer();
          return res;
        },
        () => {
          finishMemoryTimer();
          return undefined;
        },
      );
  });
  const memoryContext = memoryContextWithSidecars.then((res) => (
    res
      ? {
        entries: res.entries,
        links: res.links,
        ...(res.contentRevision !== undefined ? { contentRevision: res.contentRevision } : {}),
        ...(res.hasPageEdits !== undefined ? { hasPageEdits: res.hasPageEdits } : {}),
      }
      : undefined
  ));
  // Evaluation traces are post-paint secondary data (`useChannelEvaluationTraces`
  // gates on `usePostPaintScopeReady`), so never hold `/open` or background
  // sidebar warmups on a 3rd Wave-2 PG session (`block_evaluation_trace.list`).
  // When Wave-1 already proves zero traces exist, emit `[]` so the client skips
  // the post-paint fetch altogether; otherwise omit so only the opened channel
  // fetches lazily after first paint.
  const evaluationTraces = trackSidecar(
    memoryContextWithSidecars.then((res) => (res?.hasEvaluationTraces === false ? [] : undefined)),
  );
  const pendingCrossSpaceReads = trackSidecar(
    memoryContextWithSidecars.then((res) => {
      if (res?.crossSpaceReadNotices !== undefined) {
        return resolvePendingCrossSpaceReadNotices(env, res.crossSpaceReadNotices, actorUserId).catch(() => undefined);
      }
      return Promise.resolve()
        .then(() => pendingCrossSpaceReadsForChannel(env, channelId, actorUserId))
        .catch(() => undefined);
    }),
  );
  const fetchPendingActionRequests = async (resolved: { placement: PostgresMessagePlacement; fromCache: boolean }) => {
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
        const fresh = await Promise.resolve()
          .then(() => postgresCachedMessageRoute(env, channelId, `channel-open-approvals-retry:${crypto.randomUUID()}`))
          .catch(() => null);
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
  };
  const connectorActionRequests = trackSidecar(route.then(async (resolved) => {
    if (!resolved) return undefined;
    const onPrimaryShard = Boolean(primaryShardId && resolved.placement.shardId === primaryShardId);
    if (onPrimaryShard) {
      const mem = await memoryContextWithSidecars;
      if (mem?.hasPendingActionRequests === false) return [];
      if (mem && mem.memberRole !== undefined && mem.memberRole !== "owner" && mem.memberRole !== "admin") {
        return [];
      }
    }
    return fetchPendingActionRequests(resolved);
  }));
  const outline = input.includeOutline
    ? trackSidecar(
      Promise.resolve()
        .then(() => channelMessageOutline(env, { channelId, principal }))
        .then((res) => ({ entries: [...res.entries] }))
        .catch(() => undefined),
    )
    : undefined;
  return {
    route,
    regionOnly: false,
    evaluationTraces,
    pendingCrossSpaceReads,
    connectorActionRequests,
    memoryContext,
    memoryContextStartedAt: memoryStartedAt,
    getMemoryContextWallMs: () => measuredMemoryWallMs ?? Math.max(0, now() - memoryStartedAt),
    getSidecarsWallMs: () => maxSidecarWallMs,
    ...(outline ? { outline } : {}),
  };
}

type BundleMessageLike = FoldableHistoryMessageLike;

export function extractBundleWindowTargets(
  messages: readonly BundleMessageLike[],
  actorUserId: string,
): {
  readonly launchSourceMessageIds: string[];
  readonly launchQueryMessageIds: string[];
  readonly agentMessageIds: string[];
  readonly ownedPrivateResultMessageIds: string[];
  readonly inlineEmbedPageIds: string[];
  readonly inlineChipOnlyPageIds: string[];
} {
  const launchIds: string[] = [];
  const launchQueryIds: string[] = [];
  const agentIds: string[] = [];
  const inlineEmbedIds: string[] = [];
  const inlineChipIds: string[] = [];
  const seenLaunch = new Set<string>();
  const seenAgent = new Set<string>();
  const seenEmbed = new Set<string>();
  const seenChip = new Set<string>();

  // Scan newest-to-oldest so windows larger than the per-query caps always
  // keep the Frame-0 visible tail messages and newest inline Memory references
  // instead of truncating them in favor of off-screen older messages.
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i]!;
    const id = typeof message.messageId === "string" ? message.messageId.trim() : "";
    const rawBody = typeof message.body === "string" ? message.body : "";
    const connectorInvocation = rawBody ? parseConnectorInvocation(rawBody) : null;
    const isPureConnectorInvocation = Boolean(
      connectorInvocation && rawBody.slice(connectorInvocation.end).trim().length === 0,
    );
    if (id) {
      if (!isPureConnectorInvocation && launchIds.length < MAX_BUNDLE_MESSAGE_IDS && !seenLaunch.has(id)) {
        seenLaunch.add(id);
        launchIds.push(id);
        // Mirror client `isInvocationSource`: only human messages or messages carrying
        // an operational Agent mention / `@auto` / stop command can have launch records.
        // All window IDs stay in `launchSourceMessageIds` so client cache coverage hits 100%.
        const isInvocationCandidate =
          message.from?.kind === "user"
          || hasOperationalAgentInvocation(rawBody)
          || parseAutoLaunchMentions(rawBody).length > 0
          || parseAgentStopInvocation(rawBody) !== undefined;
        if (isInvocationCandidate) {
          launchQueryIds.push(id);
        }
      }
      if (
        !isPureConnectorInvocation
        && (message.from?.kind === "agent" || id.startsWith("norn:"))
        && agentIds.length < MAX_BUNDLE_MESSAGE_IDS
        && !seenAgent.has(id)
      ) {
        seenAgent.add(id);
        agentIds.push(id);
      }
    }
    if (!message.recalledAt && !isSpaceLiveSourceMetadata(message.metadata) && rawBody.includes("page:")) {
      for (const span of messageReferenceSpans(rawBody)) {
        if (span.kind !== "page") continue;
        if (span.blockId?.trim()) {
          if (!seenEmbed.has(span.pageId)) {
            seenEmbed.add(span.pageId);
            inlineEmbedIds.push(span.pageId);
          }
        } else if (!seenChip.has(span.pageId)) {
          seenChip.add(span.pageId);
          inlineChipIds.push(span.pageId);
        }
      }
    }
  }
  launchIds.reverse();
  launchQueryIds.reverse();
  agentIds.reverse();
  const privateIds = visibleOwnedPrivateConnectorResultIds(messages, actorUserId, MAX_BUNDLE_MESSAGE_IDS);
  return {
    launchSourceMessageIds: launchIds,
    launchQueryMessageIds: launchQueryIds,
    agentMessageIds: agentIds,
    ownedPrivateResultMessageIds: privateIds,
    inlineEmbedPageIds: inlineEmbedIds,
    inlineChipOnlyPageIds: inlineChipIds.filter((pageId) => !seenEmbed.has(pageId)),
  };
}

function pageSummaryOf(doc: PageDocument): ChannelOpenBundlePageSummary {
  const blocks = pageBlocks(doc.body);
  const sections: Record<string, string> = {};
  for (const block of blocks) {
    if (block.id && block.title.trim()) {
      sections[block.id] = block.title.trim();
    }
  }
  return {
    pageId: doc.pageId,
    title: doc.title,
    headRevision: doc.headRevision,
    ...(Object.keys(sections).length > 0 ? { sections } : {}),
  };
}

/**
 * Completes the `ChannelOpenBundle` after `history` finishes by querying
 * window-scoped launches, private connector results, and a single combined
 * DB session for `pageEdits` + layout-required Memory documents/revisions +
 * chip-only page summaries in parallel.
 * Each section is fault-isolated so an unavailable secondary store never blocks
 * opening a Channel.
 */
export async function finishChannelOpenBundle(
  env: Env,
  input: {
    readonly channelId: string;
    readonly actorUserId: string;
    readonly historyMessages: readonly BundleMessageLike[];
    readonly historyContentRevision: number | null;
    readonly parallelReads: ChannelOpenParallelReads;
  },
  options?: {
    readonly pageRepo?: Pick<PostgresPageRepository, "readOpenBundleEditsAndPages">;
    readonly contentRepo?: Pick<ReturnType<typeof relayContentRepository>, "connectorResultRefs">;
    readonly metrics?: ChannelOpenPhaseMetrics;
    readonly now?: () => number;
  },
): Promise<ChannelOpenBundle | null> {
  const now = options?.now ?? (() => performance.now());
  const bundleStartedAt = now();
  const resolvedRoute = await input.parallelReads.route;
  if (!resolvedRoute) return null;
  const { placement } = resolvedRoute;
  const principal = { kind: "user" as const, id: input.actorUserId };
  const pageRepo = options?.pageRepo ?? createPageRepository(env);
  const metrics = options?.metrics;
  const {
    launchSourceMessageIds,
    launchQueryMessageIds,
    agentMessageIds,
    ownedPrivateResultMessageIds,
    inlineEmbedPageIds,
    inlineChipOnlyPageIds,
  } = extractBundleWindowTargets(input.historyMessages, input.actorUserId);
  if (metrics) metrics.privateResultCount = ownedPrivateResultMessageIds.length;

  const emptyLaunchesPage: AgentInvocationQueryPage = { launches: [], nextCursor: null };
  const launchesStartedAt = now();
  const launchesPromise: Promise<AgentInvocationQueryPage | undefined> = (launchQueryMessageIds.length > 0
    ? Promise.resolve()
      .then(() => runtimeRepository(env).queryAgentLaunches({
        requestId: crypto.randomUUID(),
        channelId: input.channelId,
        sourceMessageIds: launchQueryMessageIds,
        actorUserId: input.actorUserId,
        resolvedPlacement: placement,
      }))
      .catch(() => undefined)
    : launchSourceMessageIds.length > 0
      ? Promise.resolve(emptyLaunchesPage)
      : Promise.resolve(undefined)
  ).finally(() => {
    if (metrics && launchQueryMessageIds.length > 0) metrics.launchesWallMs = Math.max(0, now() - launchesStartedAt);
  });

  const privateStartedAt = now();
  const privateTimings: PrivateConnectorResultsTimings = {
    firstRefsWallMs: 0,
    objectsWallMs: 0,
    reauthRefsWallMs: 0,
  };
  const privateConnectorResultsPromise: Promise<Record<string, ChannelOpenBundlePrivateConnectorResult> | undefined> =
    (ownedPrivateResultMessageIds.length > 0
      ? readConnectorPrivateResults(
        env,
        {
          channelId: input.channelId,
          messageIds: ownedPrivateResultMessageIds,
          ownerUserId: input.actorUserId,
        },
        {
          timings: privateTimings,
          ...(options?.contentRepo ? { content: options.contentRepo } : {}),
          ...(options?.now ? { now: options.now } : {}),
        },
      ).then(({ results }) => {
        const mapped: Record<string, ChannelOpenBundlePrivateConnectorResult> = {};
        for (const messageId of ownedPrivateResultMessageIds) {
          const detail = results[messageId];
          mapped[messageId] = typeof detail === "string"
            ? { status: "ok", detail }
            : { status: "unavailable" };
        }
        return mapped;
      }).catch(() => undefined)
      : Promise.resolve(undefined)
    ).finally(() => {
      if (metrics && ownedPrivateResultMessageIds.length > 0) {
        metrics.privateResultsWallMs = Math.max(0, now() - privateStartedAt);
        metrics.privateRefsFirstWallMs = privateTimings.firstRefsWallMs;
        metrics.privateObjectsWallMs = privateTimings.objectsWallMs;
        metrics.privateRefsReauthWallMs = privateTimings.reauthRefsWallMs;
      }
    });

  const messageOrderIds = input.historyMessages
    .map((m) => (typeof m.messageId === "string" ? m.messageId : ""))
    .filter((id) => id.length > 0);

  // Merge pageEdits + PageDocuments + historical diff revisions + chip summaries
  // into ONE `readInConversation` PG session right after Wave-1 `memoryContext` lands,
  // running in parallel with `launchesPromise` and `privateConnectorResultsPromise`.
  const liveOverview = !input.parallelReads.regionOnly
    && isLiveOverviewTimeline(undefined, undefined, input.historyMessages);
  const wireDocumentPageIds = new Set<string>();
  const memoryWaitStartedAt = input.parallelReads.memoryContextStartedAt ?? now();
  const editsAndPagesPromise = input.parallelReads.memoryContext.then((memoryContext) => {
    if (metrics && !input.parallelReads.regionOnly) {
      metrics.memoryContextWallMs = input.parallelReads.getMemoryContextWallMs
        ? input.parallelReads.getMemoryContextWallMs()
        : Math.max(0, now() - memoryWaitStartedAt);
    }
    const trailBlockPageIds: string[] = [];
    const trailEditedPageIds: string[] = [];
    const linkedCandidates: Array<{ pageId: string; alwaysInclude: boolean }> = [];
    if (!input.parallelReads.regionOnly && !liveOverview) {
      for (const entry of memoryContext?.entries ?? []) {
        if (entry.verb === "editing") {
          trailEditedPageIds.push(entry.pageId);
          wireDocumentPageIds.add(entry.pageId);
        }
        if (entry.blockId.trim().length > 0) {
          trailBlockPageIds.push(entry.pageId);
          wireDocumentPageIds.add(entry.pageId);
        }
      }
      for (const link of memoryContext?.links ?? []) {
        const alwaysInclude = link.source !== "read" || Boolean(link.anchor?.quote);
        linkedCandidates.push({
          pageId: link.pageId,
          alwaysInclude,
        });
        if (alwaysInclude) wireDocumentPageIds.add(link.pageId);
      }
    }
    const provenNoPageEdits =
      liveOverview
      || (
        !input.parallelReads.regionOnly
        && memoryContext?.hasPageEdits === false
        && input.historyContentRevision !== null
        && memoryContext.contentRevision === input.historyContentRevision
      );
    const provenEmptyPageEdits = provenNoPageEdits && agentMessageIds.length > 0 && input.historyContentRevision !== null
      ? {
        spaceId: placement.spaceId,
        edits: [],
        contentAuthority: { protocolVersion: 1 as const, contentRevision: input.historyContentRevision },
      }
      : undefined;
    const queryAgentMessageIds = provenNoPageEdits ? [] : agentMessageIds;
    const hasAnyTarget =
      queryAgentMessageIds.length > 0
      || inlineEmbedPageIds.length > 0
      || inlineChipOnlyPageIds.length > 0
      || trailBlockPageIds.length > 0
      || linkedCandidates.length > 0;
    if (!hasAnyTarget) {
      return { pageDocuments: {}, pageRevisions: {}, summaries: [], pageEdits: provenEmptyPageEdits };
    }
    const editsStartedAt = now();
    return pageRepo.readOpenBundleEditsAndPages({
      requestId: crypto.randomUUID(),
      spaceId: placement.spaceId,
      conversationId: input.channelId,
      principal,
      resolvedPlacement: placement,
      agentMessageIds: queryAgentMessageIds,
      expectedContentRevision: input.historyContentRevision,
      messageOrderIds,
      inlineEmbedPageIds,
      inlineChipOnlyPageIds,
      trailBlockPageIds,
      trailEditedPageIds,
      linkedCandidates,
      maxDocuments: MAX_BUNDLE_PAGE_DOCUMENTS,
      maxRevisions: liveOverview ? 0 : MAX_BUNDLE_PAGE_REVISIONS,
      maxSummaries: MAX_BUNDLE_PAGE_SUMMARIES,
      maxLinkedPages: MAX_BUNDLE_LINKED_PAGES,
    })
      .then((res) => (provenEmptyPageEdits ? { ...res, pageEdits: provenEmptyPageEdits } : res))
      .catch(() => ({ pageDocuments: {}, pageRevisions: {}, summaries: [], pageEdits: provenEmptyPageEdits }))
      .finally(() => {
        if (metrics) metrics.editsAndPagesWallMs = Math.max(0, now() - editsStartedAt);
      });
  });

  const [
    evaluationTraces,
    pendingCrossSpaceReads,
    connectorActionRequests,
    memoryContext,
    launchesPage,
    privateConnectorResults,
    editsAndPages,
    outline,
  ] = await Promise.all([
    input.parallelReads.evaluationTraces,
    input.parallelReads.pendingCrossSpaceReads,
    input.parallelReads.connectorActionRequests,
    input.parallelReads.memoryContext,
    launchesPromise,
    privateConnectorResultsPromise,
    editsAndPagesPromise,
    input.parallelReads.outline ?? Promise.resolve(undefined),
  ]);
  const memoryCursorTrail = memoryContext?.entries;
  const linkedPages = memoryContext?.links;
  const pageEditsResult = editsAndPages.pageEdits && editsMatchOpeningHistory(
    input.historyContentRevision,
    editsAndPages.pageEdits.contentAuthority,
  )
    ? editsAndPages.pageEdits
    : undefined;

  if (!liveOverview) {
    for (const edit of pageEditsResult?.edits ?? []) wireDocumentPageIds.add(edit.pageId);
  }
  const pageSummaries: Record<string, ChannelOpenBundlePageSummary> = {};
  for (const summary of editsAndPages.summaries) {
    pageSummaries[summary.pageId] = summary;
  }
  const pageDocuments: Record<string, PageDocument> = {};
  for (const [pageId, doc] of Object.entries(editsAndPages.pageDocuments)) {
    pageSummaries[pageId] = pageSummaryOf(doc);
    // Read-only `page:<id>#<section>` chips only need `{ title, headRevision, sections }`
    // on Frame 0; omit full 20–55 KB PageDocument bodies unless an inline window or edit card needs them.
    if (wireDocumentPageIds.has(pageId)) {
      pageDocuments[pageId] = doc;
    }
  }
  const pageRevisions: Record<string, PageDocument> = liveOverview ? {} : editsAndPages.pageRevisions;

  if (metrics) {
    if (input.parallelReads.getSidecarsWallMs) {
      metrics.sidecarsWallMs = Math.max(metrics.sidecarsWallMs, input.parallelReads.getSidecarsWallMs());
    }
    metrics.bundleWallMs = Math.max(0, now() - bundleStartedAt);
  }
  return {
    channelId: input.channelId,
    spaceId: placement.spaceId,
    ...(evaluationTraces !== undefined ? { evaluationTraces } : {}),
    ...(pendingCrossSpaceReads !== undefined ? { pendingCrossSpaceReads } : {}),
    ...(connectorActionRequests !== undefined ? { connectorActionRequests } : {}),
    ...(memoryCursorTrail !== undefined ? { memoryCursorTrail: [...memoryCursorTrail] } : {}),
    ...(linkedPages !== undefined ? { linkedPages: [...linkedPages] } : {}),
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
    ...(Object.keys(pageSummaries).length > 0 ? { pageSummaries } : {}),
    ...(Object.keys(pageDocuments).length > 0 ? { pageDocuments } : {}),
    ...(Object.keys(pageRevisions).length > 0 ? { pageRevisions } : {}),
    ...(privateConnectorResults !== undefined ? { privateConnectorResults } : {}),
    ...(outline !== undefined ? { outline } : {}),
  };
}

/**
 * Single static-URL Channel open bootstrap (`POST /api/channels/open`).
 * Runs history + independent sidecar reads in parallel under one auth & rate-limit
 * check, eliminating per-Channel CORS preflight storms on cold/uncached opens
 * and hydrating adjacent spatial regions atomically before paint.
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
    readonly metrics?: ChannelOpenPhaseMetrics;
  },
): Promise<{ history: Record<string, unknown>; unchanged?: boolean; openBundle?: ChannelOpenBundle | null }> {
  const principal = { kind: "user" as const, id: input.actorUserId };
  const isOlderRegion = input.beforePosition !== undefined || input.beforeMessageId !== undefined;
  const metrics = input.metrics ?? createChannelOpenPhaseMetrics();
  const parallelReads = input.includeOpenBundle !== false
    ? startChannelOpenParallelReads(env, {
      channelId: input.channelId,
      actorUserId: input.actorUserId,
      includeOutline: input.includeOutline,
      regionOnly: isOlderRegion,
    }, { metrics })
    : null;
  let history: Record<string, unknown>;
  let unchanged: boolean | undefined;
  const historyStartedAt = performance.now();
  if (input.ifContentRevision !== undefined && input.afterSequence !== undefined) {
    const delta = await channelMessageHistory(env, {
      channelId: input.channelId,
      principal,
      limit: input.historyLimit ?? 50,
      order: "sequence",
      afterSequence: input.afterSequence,
    });
    const rev = channelOpenContentAuthority(delta.contentAuthority)?.contentRevision;
    if (rev === input.ifContentRevision && delta.hasMore === false) {
      history = delta;
      unchanged = true;
      metrics.mode = "delta_unchanged";
    } else {
      history = await channelMessageHistory(env, {
        channelId: input.channelId,
        principal,
        ...(input.historyLimit !== undefined ? { limit: input.historyLimit } : {}),
        order: "position",
        expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT,
      });
      unchanged = false;
      metrics.mode = "delta_replaced";
    }
  } else {
    metrics.mode = !parallelReads ? "history_only" : isOlderRegion ? "older_region" : "initial";
    const effectiveOrder = input.order ?? (input.beforePosition !== undefined ? "position" : undefined);
    const shouldExpandFolded = effectiveOrder === "position" && input.afterSequence === undefined;
    history = await channelMessageHistory(env, {
      channelId: input.channelId,
      principal,
      ...(input.historyLimit !== undefined ? { limit: input.historyLimit } : {}),
      ...(input.order !== undefined ? { order: input.order } : {}),
      ...(shouldExpandFolded ? { expandFoldedTo: MAX_FOLD_EXPANDED_HISTORY_LIMIT } : {}),
      ...(input.afterSequence !== undefined ? { afterSequence: input.afterSequence } : {}),
      ...(input.beforePosition !== undefined ? { beforePosition: input.beforePosition } : {}),
      ...(input.beforeMessageId !== undefined ? { beforeMessageId: input.beforeMessageId } : {}),
    });
  }
  metrics.historyWallMs = performance.now() - historyStartedAt;
  const historyMessages = Array.isArray(history.messages)
    ? history.messages as BundleMessageLike[]
    : [];
  metrics.historyRowCount = historyMessages.length;
  if (!parallelReads) return { history, ...(unchanged !== undefined ? { unchanged } : {}) };
  const openBundle = await finishChannelOpenBundle(env, {
    channelId: input.channelId,
    actorUserId: input.actorUserId,
    historyMessages,
    historyContentRevision: channelOpenContentAuthority(history.contentAuthority)?.contentRevision ?? null,
    parallelReads,
  }, { metrics });
  return { history, ...(unchanged !== undefined ? { unchanged } : {}), openBundle };
}

/**
 * Batch-reads lightweight page summaries (`title`, `headRevision`, `sections`)
 * for inline `page:<id>` references appearing across prewarmed channel tails so
 * switching into a prewarmed channel resolves page-reference chips on Frame 0
 * with zero per-page summary HTTP round trips. Returns `undefined` when no tail
 * references a page (zero extra DB queries).
 */
export async function readBatchTailPageSummaries(
  env: Env,
  input: {
    readonly spaceId: string;
    readonly tails: ReadonlyArray<{ readonly messages: readonly Record<string, unknown>[] }>;
    readonly actorUserId: string;
  },
): Promise<Record<string, ChannelOpenBundlePageSummary> | undefined> {
  const seen = new Set<string>();
  const pageIds: string[] = [];
  for (const tail of input.tails) {
    for (const raw of tail.messages) {
      if (raw.recalledAt || raw.deletedAt || isSpaceLiveSourceMetadata(raw.metadata)) continue;
      const body = typeof raw.body === "string" ? raw.body : "";
      if (!body || !body.includes("page:")) continue;
      for (const span of messageReferenceSpans(body)) {
        if (span.kind !== "page" || seen.has(span.pageId)) continue;
        seen.add(span.pageId);
        pageIds.push(span.pageId);
        if (pageIds.length >= MAX_BATCH_TAIL_PAGE_SUMMARIES) break;
      }
      if (pageIds.length >= MAX_BATCH_TAIL_PAGE_SUMMARIES) break;
    }
    if (pageIds.length >= MAX_BATCH_TAIL_PAGE_SUMMARIES) break;
  }
  if (pageIds.length === 0) return undefined;
  const pageRepo = createPageRepository(env);
  const summaries = await pageRepo.readSummaries({
    requestId: crypto.randomUUID(),
    spaceId: input.spaceId,
    pageIds,
    principal: { kind: "user", id: input.actorUserId },
  }).then((res) => res.summaries).catch(() => []);
  if (summaries.length === 0) return undefined;
  const byId: Record<string, ChannelOpenBundlePageSummary> = {};
  for (const summary of summaries) {
    byId[summary.pageId] = summary;
  }
  return byId;
}
