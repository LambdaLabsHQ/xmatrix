import {
  cobcAdvanceOpeningFrameVisit,
  cobcCanApplySidecars,
  cobcCanReadBundledLaunches,
  cobcMergeKeyedOrder,
  cobcNormalizeContentRevision,
  cobcParsePageRevisionKey,
  cobcPlanBundledLaunchesUpdate,
  cobcPlanBundledPageEditsSeed,
  cobcPlanDiskOpenBundleAdmission,
  cobcPlanMissingEmbedPageIds,
  cobcPlanPageEditsQueryAction,
  cobcPlanPersistedBundleRefs,
  cobcPlanPrefetchEditSnapshots,
  cobcPlanReadBundledPageEdits,
  cobcShouldRecordSidecarRevision,
} from "#mbt/cache_history_models";
import { coldStartOpenBundleAdmission, openingSharedReadContinue } from "@xmatrix/core-mbt";
import {
  initialPageEditsFromWiderScope,
  pageEditsQueryKey,
  pageEditsScopeKey,
  type VersionedPageEditsResult,
} from "./page-message-edits-hold";
import { flowLayoutRetention } from "@/lib/query/flow-layout-retention";
import { schedulePrewarmOpenBundleDiffs } from "./page-diff-cache";
import { pageReferenceSnapshot } from "./page-reference-snapshot";
import {
  currentPageDocumentQuery,
  olderPageHead,
  pageReferenceSummaryQueryKey,
  pageRevisionBodyQueryKey,
} from "@/lib/pages/page-document-query";
import { pageRecentDiffBaselinePrefetchOptions, pageRevisionQuery } from "@/lib/pages/page-revision-query";
import type { PersistedChannelOpenBundle } from "@/lib/relay-v2/product-tail-cache";
import type { QueryClient } from "@tanstack/react-query";
import {
  HUB_ROUTES, WEB_PROXY_ROUTES, type ChannelOutlineResponse,
  deriveOpeningInlineMemoryRequirements,
  isLiveOverviewTimeline,
  isSpaceLiveSourceMetadata,
  MAX_CONVERSATION_LINKED_PAGES,
  MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  messageReferenceSpans,
  pageEditRevisionNumbers,
  selectFoldAwareHistoryWindow,
  type AgentInvocationQueryPage,
  type BlockEvaluationTraceRecord,
  type ChannelMessage,
  type ChannelOpenBundle,
  type ChannelOpenBundlePageSummary,
  type ChannelSnapshot,
  type PageCursorTrailEntry,
  type PageLink,
  type PageMessageEdit,
} from "@xmatrix/protocol";
import { openingTailRowTarget } from "./mobile-dock-policy";
import type { PageDocument } from "@/lib/pages/page-client";
import {
  hasMissingPrivateConnectorResults,
  prefetchChannelPrivateConnectorResults,
  PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
  privateConnectorResultQueryKey,
} from "@/lib/private-connector-result";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";

export interface OpeningFrameVersionBound {
  readonly headSequence: number | null;
  readonly contentRevision: number | null;
}

export interface PinnedOpeningFrameVisit {
  readonly channelId: string | null;
  readonly visitId: number;
  readonly wasProvisional: boolean;
  readonly pinned: OpeningFrameVersionBound;
}

/**
 * Pins the opening frame's lower-bound watermark when entering a Channel so live
 * streaming WebSocket updates (`R+1, R+2...`) cannot livelock an active Channel
 * behind the opening skeleton. Tightens only when a provisional snapshot promotes
 * to authoritative or when an unresolved catalog row resolves for the first time.
 */
export function advanceOpeningFrameVisit(
  prev: PinnedOpeningFrameVisit,
  channelId: string | null,
  isProvisional: boolean,
  liveRequired: OpeningFrameVersionBound,
): PinnedOpeningFrameVisit {
  const next = cobcAdvanceOpeningFrameVisit(
    prev.channelId ?? undefined,
    prev.visitId,
    prev.wasProvisional,
    prev.pinned.headSequence !== null,
    prev.pinned.headSequence ?? 0,
    prev.pinned.contentRevision !== null,
    prev.pinned.contentRevision ?? 0,
    channelId ?? undefined,
    isProvisional,
    liveRequired.headSequence !== null,
    liveRequired.headSequence ?? 0,
    liveRequired.contentRevision !== null,
    liveRequired.contentRevision ?? 0,
  );
  if (!next.changed) return prev;
  return {
    channelId: next.channelId ?? null,
    visitId: next.visitId,
    wasProvisional: next.wasProvisional,
    pinned: {
      headSequence: next.hasHead ? next.headSequence : null,
      contentRevision: next.hasRev ? next.contentRevision : null,
    },
  };
}

const BUNDLE_SIDECAR_TTL_MS = 60_000;
/** Revision-matched opening edits stay valid for Frame-0 hits as long as visited page-edit queries. */
const VERSIONED_BUNDLE_SIDECAR_TTL_MS = flowLayoutRetention.gcTime;

// A bundle can populate hundreds of revisions without mounting an observer.
// Mark them before setQueryData so boundIdleFlowLayout sees the first update.
function ensureFlowSeededQueryRetention(queryClient: QueryClient, queryKey: readonly unknown[]): void {
  const cache = queryClient.getQueryCache();
  const defaults = queryClient.defaultQueryOptions({ queryKey });
  const existing = cache.get(defaults.queryHash);
  if (existing?.meta?.flowLayout && existing.gcTime >= flowLayoutRetention.gcTime) return;

  const options = existing?.options ?? defaults;
  const gcTime = existing?.gcTime ?? defaults.gcTime ?? (typeof window === "undefined" ? Infinity : 0);
  const retained = {
    ...options,
    queryKey,
    gcTime: Math.max(gcTime, flowLayoutRetention.gcTime),
    meta: { ...options.meta, ...flowLayoutRetention.meta },
  };
  if (existing) existing.setOptions(retained);
  else cache.build(queryClient, retained);
}

/**
 * Whether an older-history Channel's cached slice still lacks enough visible
 * blocks after connector/receipt folding and can gain more from `/open`.
 */
const openingRowsCache = new WeakMap<
  readonly ChannelMessage[],
  { readonly len: number; readonly firstId: string | undefined; readonly lastId: string | undefined; readonly target: number; readonly result: boolean }
>();

export function needsMoreOpeningRows(
  messages: readonly ChannelMessage[],
  targetVisibleBlocks = openingTailRowTarget(),
): boolean {
  const target = Math.max(1, targetVisibleBlocks);
  if (messages.length < target) return true;
  if (messages.length >= MAX_FOLD_EXPANDED_HISTORY_LIMIT) return false;
  const firstId = messages[0]?.messageId;
  const lastId = messages[messages.length - 1]?.messageId;
  const cached = openingRowsCache.get(messages);
  if (cached && cached.len === messages.length && cached.firstId === firstId && cached.lastId === lastId && cached.target === target) {
    return cached.result;
  }
  const result = selectFoldAwareHistoryWindow(messages, {
    targetVisibleBlocks: target,
    minRawRows: messages.length,
  }).visibleBlocks < target;
  openingRowsCache.set(messages, { len: messages.length, firstId, lastId, target, result });
  return result;
}

interface CachedBundledLaunches {
  readonly receivedAt: number;
  readonly sourceMessageIds: readonly string[];
  readonly page: AgentInvocationQueryPage;
  readonly contentRevision?: number;
}

interface ChannelSidecarRevisionWatermark {
  readonly contentRevision: number;
}

export function channelEvaluationTracesQueryKey(userId: string, channelId: string) {
  return xmatrixQueryKeys.domain({ userId }, "channel-evaluation-traces", [channelId]);
}

export function channelOutlineQueryKey(userId: string, channelId: string) {
  return xmatrixQueryKeys.domain({ userId }, "channel-outline", [channelId]);
}

// The details rail, section navigation and bundle seeds share the authenticated
// user key. A Channel membership ID is a different cache namespace.
export function channelOutlineQuery(userId: string, channelId: string, token: string) {
  return {
    queryKey: channelOutlineQueryKey(userId, channelId),
    staleTime: BUNDLE_SIDECAR_TTL_MS,
    queryFn: ({ signal }: { signal: AbortSignal }) => xmatrixHubRead<ChannelOutlineResponse>({
      hubPath: HUB_ROUTES.channel_outline(channelId), webUrl: WEB_PROXY_ROUTES.channel_outline(channelId), token, signal,
    }).then((result) => (Array.isArray(result?.entries) ? result.entries : [])),
  };
}

function channelSidecarRevisionKey(userId: string, channelId: string) {
  return ["channel-open-bundle-sidecar-revision", userId, channelId] as const;
}

function setSidecarIfNotStale<T>(
  queryClient: QueryClient,
  queryKey: readonly unknown[],
  data: T,
  updatedAt: number,
): void {
  const existing = queryClient.getQueryState(queryKey);
  if (existing && existing.dataUpdatedAt > updatedAt) return;
  queryClient.setQueryData(queryKey, data, { updatedAt });
}

/**
 * Monotonic revision gate for channel-scoped `openBundle` sidecars.
 * Once a channel's sidecars are hydrated at a confirmed revision `R`, neither
 * an older revision (`< R`) nor an unversioned bundle may overwrite them.
 */
export function canApplyChannelOpenBundleSidecars(
  queryClient: QueryClient,
  userId: string,
  channelId: string,
  contentRevision: number | undefined,
): boolean {
  const held = queryClient.getQueryData<ChannelSidecarRevisionWatermark>(
    channelSidecarRevisionKey(userId, channelId),
  );
  return cobcCanApplySidecars(
    held !== undefined,
    held?.contentRevision ?? 0,
    contentRevision !== undefined,
    contentRevision ?? 0,
  );
}

function recordChannelOpenBundleSidecarRevision(
  queryClient: QueryClient,
  userId: string,
  channelId: string,
  contentRevision: number,
  updatedAt: number,
): void {
  const key = channelSidecarRevisionKey(userId, channelId);
  const held = queryClient.getQueryData<ChannelSidecarRevisionWatermark>(key);
  if (!cobcShouldRecordSidecarRevision(held !== undefined, held?.contentRevision ?? 0, contentRevision)) return;
  queryClient.setQueryData<ChannelSidecarRevisionWatermark>(key, { contentRevision }, { updatedAt });
}

interface CachedBundledPageEdits {
  readonly receivedAt: number;
  readonly messageIds: readonly string[];
  readonly spaceId: string;
  readonly edits: readonly PageMessageEdit[];
  readonly contentRevision?: number;
}

function bundledLaunchesKey(userId: string, channelId: string) {
  return ["channel-open-bundle-launches", userId, channelId] as const;
}

function bundledPageEditsKey(userId: string, channelId: string) {
  return ["channel-open-bundle-page-edits", userId, channelId] as const;
}

function mergeByKey<T>(
  prev: readonly T[] | undefined,
  next: readonly T[] | undefined,
  keyOf: (item: T) => string,
): T[] | undefined {
  if (!prev?.length && !next?.length) return next ? [...next] : prev ? [...prev] : undefined;
  const prevArr = prev ?? [];
  const nextArr = next ?? [];
  const plan = cobcMergeKeyedOrder(prevArr.map(keyOf), nextArr.map(keyOf));
  return plan.map((item) => (item.fromNext ? nextArr[item.index]! : prevArr[item.index]!));
}

function mergeInvocationPages(
  prev: AgentInvocationQueryPage | undefined,
  next: AgentInvocationQueryPage,
): AgentInvocationQueryPage {
  if (!prev) return next;
  return {
    ...prev,
    ...next,
    launches: mergeByKey(prev.launches, next.launches, (l) => `${l.launchId}:${l.sourceMessageId}`) ?? [],
    ...(prev.rejections || next.rejections
      ? { rejections: mergeByKey(prev.rejections, next.rejections, (r) => `${r.invocationId}:${r.sourceMessageId}:${r.sourceMention}`) }
      : {}),
    ...(prev.continuations || next.continuations
      ? { continuations: mergeByKey(prev.continuations, next.continuations, (c) => `${c.runId}:${c.sourceMessageId}`) }
      : {}),
    ...(prev.executions || next.executions
      ? { executions: mergeByKey(prev.executions, next.executions, (e) => `${e.sourceMessageId}:${e.executionId ?? e.instanceId ?? ""}`) }
      : {}),
    ...(prev.stops || next.stops
      ? { stops: mergeByKey(prev.stops, next.stops, (s) => `${s.stopId}:${s.sourceMessageId}`) }
      : {}),
    ...(prev.targets || next.targets
      ? { targets: mergeByKey(prev.targets, next.targets, (t) => `${t.id}:${t.sourceMessageId}`) }
      : {}),
    ...(prev.launchChoices || next.launchChoices
      ? { launchChoices: mergeByKey(prev.launchChoices, next.launchChoices, (c) => `${c.channelId}:${c.messageId}`) }
      : {}),
    ...(prev.asks || next.asks
      ? { asks: mergeByKey(prev.asks, next.asks, (a) => `${a.channelId}:${a.messageId}`) }
      : {}),
  };
}

function isPageDocumentRecord(value: unknown): value is PageDocument {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const doc = value as { pageId?: unknown; body?: unknown; headRevision?: unknown };
  return typeof doc.pageId === "string" && typeof doc.body === "string" && typeof doc.headRevision === "number";
}

function isPageSummaryRecord(value: unknown): value is ChannelOpenBundlePageSummary {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const summary = value as { pageId?: unknown; title?: unknown; headRevision?: unknown };
  return typeof summary.pageId === "string" && typeof summary.title === "string" && typeof summary.headRevision === "number";
}

// An empty edit index says nothing about discussion quotes or cursor trails.
// Only the batch query checking both tables in the history snapshot can skip
// both reads. Late speculation must never erase an already fetched link.
export function seedEmptyConversationMemory(
  client: QueryClient, userId: string, spaceId: string, channelId: string,
): void {
  seedConversationMemory(client, userId, spaceId, channelId, { linkedPages: [], memoryCursorTrail: [] }, Date.now(), true);
}

function seedConversationMemory(
  client: QueryClient, userId: string, spaceId: string, channelId: string,
  bundle: Pick<ChannelOpenBundle, "linkedPages" | "memoryCursorTrail">,
  updatedAt: number, seedOnly = false,
): void {
  const identity = { userId };
  if (Array.isArray(bundle.memoryCursorTrail)) {
    const key = xmatrixQueryKeys.domain(identity, "conversation-memory-cursor-trail", [channelId]);
    const held = client.getQueryData<{ spaceId?: unknown; entries?: unknown }>(key);
    const hasValidHeld = Boolean(held && held.spaceId === spaceId && Array.isArray(held.entries));
    if (!seedOnly || !hasValidHeld) {
      ensureFlowSeededQueryRetention(client, key);
      client.setQueryData(key, { spaceId, entries: bundle.memoryCursorTrail as PageCursorTrailEntry[] }, { updatedAt });
    }
  }
  if (Array.isArray(bundle.linkedPages)) {
    const key = xmatrixQueryKeys.domain(identity, "conversation-page-links", [spaceId, channelId]);
    const held = client.getQueryData<unknown>(key);
    if (!seedOnly || !Array.isArray(held)) {
      ensureFlowSeededQueryRetention(client, key);
      client.setQueryData(key, bundle.linkedPages as PageLink[], { updatedAt });
    }
  }
}

/**
 * Hydrates React Query caches from a `channel_open_bundle` (delivered via WS
 * `user_focus_channel` or static-URL `POST /api/channels/open` for both initial
 * open and adjacent spatial regions), eliminating redundant per-block HTTP
 * waterfalls and multi-stage layout shifts.
 */
export function applyChannelOpenBundleToCaches(
  queryClient: QueryClient,
  userId: string,
  bundle: ChannelOpenBundle | null | undefined,
  contentRevision?: number,
): void {
  if (!bundle || !userId || !bundle.channelId) return;
  const { channelId, spaceId } = bundle;
  const identity = { userId };
  const now = Date.now();
  const revCheck = cobcNormalizeContentRevision(typeof contentRevision === "number", contentRevision ?? 0);
  const normalizedRevision = revCheck.valid ? revCheck.value : undefined;

  if (bundle.pageSummaries && spaceId) {
    seedBundledPageSummaries(queryClient, userId, spaceId, bundle.pageSummaries, now);
  }

  if (bundle.pageDocuments && spaceId) {
    for (const [pageId, rawDoc] of Object.entries(bundle.pageDocuments)) {
      if (!isPageDocumentRecord(rawDoc) || rawDoc.pageId !== pageId) continue;
      if (rawDoc.revisionInfo?.revision !== undefined && rawDoc.revisionInfo.revision !== rawDoc.headRevision) continue;
      const summary = queryClient.getQueryData(pageReferenceSummaryQueryKey(userId, spaceId, pageId));
      if (!olderPageHead(summary, rawDoc)) {
        const docKey = xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]);
        ensureFlowSeededQueryRetention(queryClient, docKey);
        queryClient.setQueryData<PageDocument>(
          docKey,
          (held) => olderPageHead(held, rawDoc) ? undefined : rawDoc,
          { updatedAt: now },
        );
      }
      if (rawDoc.headRevision > 0) {
        const revKey = xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, pageId, rawDoc.headRevision]);
        const bodyKey = xmatrixQueryKeys.domain(identity, "page-document-revision-body", [spaceId, pageId, rawDoc.headRevision]);
        ensureFlowSeededQueryRetention(queryClient, revKey);
        queryClient.setQueryData<PageDocument>(revKey, rawDoc, { updatedAt: now });
        ensureFlowSeededQueryRetention(queryClient, bodyKey);
        queryClient.setQueryData<string>(bodyKey, rawDoc.body, { updatedAt: now });
      }
    }
  }

  if (bundle.pageRevisions && spaceId) {
    for (const [key, rawDoc] of Object.entries(bundle.pageRevisions)) {
      if (!isPageDocumentRecord(rawDoc)) continue;
      const parsed = cobcParsePageRevisionKey(key, rawDoc.pageId, rawDoc.headRevision);
      if (!parsed.valid) continue;
      const revKey = xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, parsed.pageId, parsed.revision]);
      const bodyKey = xmatrixQueryKeys.domain(identity, "page-document-revision-body", [spaceId, parsed.pageId, parsed.revision]);
      ensureFlowSeededQueryRetention(queryClient, revKey);
      queryClient.setQueryData<PageDocument>(revKey, rawDoc, { updatedAt: now });
      ensureFlowSeededQueryRetention(queryClient, bodyKey);
      queryClient.setQueryData<string>(bodyKey, rawDoc.body, { updatedAt: now });
    }
  }

  if (!canApplyChannelOpenBundleSidecars(queryClient, userId, channelId, normalizedRevision)) {
    return;
  }
  if (normalizedRevision !== undefined) {
    recordChannelOpenBundleSidecarRevision(queryClient, userId, channelId, normalizedRevision, now);
  }

  if (Array.isArray(bundle.evaluationTraces)) {
    setSidecarIfNotStale(queryClient, channelEvaluationTracesQueryKey(userId, channelId), bundle.evaluationTraces, now);
  }

  if (Array.isArray(bundle.pendingCrossSpaceReads)) {
    const mapped = bundle.pendingCrossSpaceReads.flatMap((raw) => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
      const grant = raw as { id?: unknown; spaceId?: unknown; ownerUserId?: unknown; agentName?: unknown };
      if (typeof grant.id !== "string" || typeof grant.spaceId !== "string" || typeof grant.ownerUserId !== "string") {
        return [];
      }
      const request = {
        grantId: grant.id,
        spaceId: grant.spaceId,
        ownerUserId: grant.ownerUserId,
        ...(typeof grant.agentName === "string" && grant.agentName ? { agentName: grant.agentName } : {}),
      };
      setSidecarIfNotStale(queryClient, ["cross-space-read-grant", userId, request.spaceId, request.grantId], raw, now);
      return [request];
    });
    setSidecarIfNotStale(queryClient, ["channel-pending-cross-space-reads", userId, channelId], mapped, now);
  }

  if (Array.isArray(bundle.connectorActionRequests)) {
    setSidecarIfNotStale(queryClient, ["connector-action-approvals", userId, channelId], bundle.connectorActionRequests, now);
  }

  if (bundle.outline && Array.isArray(bundle.outline.entries)) {
    setSidecarIfNotStale(queryClient, channelOutlineQueryKey(userId, channelId), bundle.outline.entries, now);
  }

  if (spaceId) seedConversationMemory(queryClient, userId, spaceId, channelId, bundle, now);

  if (bundle.privateConnectorResults) {
    for (const [messageId, state] of Object.entries(bundle.privateConnectorResults)) {
      if (!state || (state.status !== "ok" && state.status !== "unavailable")) continue;
      setSidecarIfNotStale(queryClient, privateConnectorResultQueryKey(userId, channelId, messageId), state, now);
    }
  }

  if (bundle.agentLaunches && Array.isArray(bundle.agentLaunches.sourceMessageIds)) {
    const existing = queryClient.getQueryData<CachedBundledLaunches>(bundledLaunchesKey(userId, channelId));
    const plan = cobcPlanBundledLaunchesUpdate(
      now,
      BUNDLE_SIDECAR_TTL_MS,
      existing !== undefined,
      existing?.receivedAt ?? 0,
      existing?.contentRevision !== undefined,
      existing?.contentRevision ?? 0,
      existing?.sourceMessageIds ?? [],
      normalizedRevision !== undefined,
      normalizedRevision ?? 0,
      bundle.agentLaunches.sourceMessageIds,
    );
    queryClient.setQueryData<CachedBundledLaunches>(
      bundledLaunchesKey(userId, channelId),
      {
        receivedAt: now,
        sourceMessageIds: plan.mergedSourceIds,
        page: mergeInvocationPages(plan.canMergeExisting ? existing?.page : undefined, bundle.agentLaunches.page),
        ...(normalizedRevision !== undefined ? { contentRevision: normalizedRevision } : {}),
      },
      { updatedAt: now },
    );
  }

  if (bundle.pageEdits && Array.isArray(bundle.pageEdits.messageIds)) {
    const edits = Array.isArray(bundle.pageEdits.edits) ? (bundle.pageEdits.edits as PageMessageEdit[]) : [];
    const merged = seedBundledPageEdits(queryClient, userId, channelId, {
      spaceId: bundle.pageEdits.spaceId,
      messageIds: bundle.pageEdits.messageIds,
      edits,
    }, now, normalizedRevision);
    if (merged) {
      const prefix = xmatrixQueryKeys.domain(identity, "page-message-edits", [channelId]);
      for (const query of queryClient.getQueryCache().findAll({ queryKey: prefix })) {
        const afterChannel = query.queryKey.slice(prefix.length).filter((v): v is string => typeof v === "string");
        const plan = cobcPlanPageEditsQueryAction(
          afterChannel,
          normalizedRevision !== undefined,
          normalizedRevision ?? 0,
          merged.messageIds,
        );
        if (plan.action === "skip") continue;
        if (plan.action === "update") {
          const requested = new Set(plan.requestedIds);
          queryClient.setQueryData<{ edits: PageMessageEdit[]; contentRevision: number | null }>(
            query.queryKey,
            {
              edits: merged.edits.filter((edit) => requested.has(edit.messageId)),
              contentRevision: normalizedRevision ?? null,
            },
            { updatedAt: now },
          );
        } else {
          queryClient.removeQueries({ queryKey: query.queryKey, exact: true });
        }
      }
    }
  }

  schedulePrewarmOpenBundleDiffs(queryClient, bundle);
}

/**
 * Applies an `older_region` spatial slice's `openBundle` without allowing a partial
 * older slice read at a newer `contentRevision` (`R+1`) to clobber the held tail
 * window's verified `pageEdits`, `agentLaunches`, or sidecar revision watermark at `R`.
 * Immutable page summaries, documents, historical revisions, and message-scoped
 * private connector results are always admitted.
 */
export function applyOlderRegionOpenBundleToCaches(
  queryClient: QueryClient,
  userId: string,
  bundle: ChannelOpenBundle | null | undefined,
  olderPageContentRevision: number | undefined,
  heldWindowRevision: number | undefined,
): void {
  if (!bundle || !userId || !bundle.channelId) return;
  if (
    heldWindowRevision === undefined
    || olderPageContentRevision === undefined
    || olderPageContentRevision !== heldWindowRevision
  ) {
    applyChannelOpenBundleToCaches(
      queryClient,
      userId,
      {
        channelId: bundle.channelId,
        spaceId: bundle.spaceId,
        ...(bundle.pageSummaries ? { pageSummaries: bundle.pageSummaries } : {}),
        ...(bundle.pageDocuments ? { pageDocuments: bundle.pageDocuments } : {}),
        ...(bundle.pageRevisions ? { pageRevisions: bundle.pageRevisions } : {}),
      },
      undefined,
    );
    if (bundle.privateConnectorResults) {
      const now = Date.now();
      for (const [messageId, state] of Object.entries(bundle.privateConnectorResults)) {
        if (!state || (state.status !== "ok" && state.status !== "unavailable")) continue;
        setSidecarIfNotStale(queryClient, privateConnectorResultQueryKey(userId, bundle.channelId, messageId), state, now);
      }
    }
    return;
  }
  applyChannelOpenBundleToCaches(queryClient, userId, bundle, olderPageContentRevision);
}

/** Seeds lightweight page-reference chip summaries into React Query (from open bundle or batch prewarm tails). */
export function seedBundledPageSummaries(
  queryClient: QueryClient,
  userId: string,
  spaceId: string,
  pageSummaries: Readonly<Record<string, ChannelOpenBundlePageSummary>>,
  now = Date.now(),
): void {
  if (!userId || !spaceId) return;
  for (const [pageId, summary] of Object.entries(pageSummaries)) {
    if (!isPageSummaryRecord(summary) || summary.pageId !== pageId) continue;
    const summaryKey = pageReferenceSummaryQueryKey(userId, spaceId, pageId);
    ensureFlowSeededQueryRetention(queryClient, summaryKey);
    const accepted = queryClient.setQueryData<ChannelOpenBundlePageSummary>(
      summaryKey,
      (held) => {
        if (olderPageHead(held, summary)) return undefined;
        // A title-only batch tail can arrive after the full opening bundle.
        // Preserve headings only when both reads describe exactly the same head.
        return held?.headRevision === summary.headRevision && held.sections && !summary.sections ? held : summary;
      },
      { updatedAt: now },
    );
    if (!accepted) continue;
    const queryKey = xmatrixQueryKeys.domain({ userId }, "page-document", [spaceId, pageId]);
    const doc = queryClient.getQueryCache().get(queryClient.defaultQueryOptions({ queryKey }).queryHash);
    if (doc && olderPageHead(accepted, doc.state.data)) doc.invalidate();
  }
}

/** Seeds React Query's bundled page-edits sidecar cache from an open bundle or batch prewarm tail. */
export function seedBundledPageEdits(
  queryClient: QueryClient,
  userId: string,
  channelId: string,
  pageEdits: { readonly spaceId: string; readonly messageIds: readonly string[]; readonly edits: readonly PageMessageEdit[] },
  now = Date.now(),
  contentRevision?: number,
): CachedBundledPageEdits | undefined {
  const key = bundledPageEditsKey(userId, channelId);
  const existing = queryClient.getQueryData<CachedBundledPageEdits>(key);
  const plan = cobcPlanBundledPageEditsSeed(
    now,
    BUNDLE_SIDECAR_TTL_MS,
    VERSIONED_BUNDLE_SIDECAR_TTL_MS,
    existing !== undefined,
    existing?.receivedAt ?? 0,
    existing?.contentRevision !== undefined,
    existing?.contentRevision ?? 0,
    existing?.messageIds ?? [],
    contentRevision !== undefined,
    contentRevision ?? 0,
    pageEdits.messageIds,
  );
  if (!plan.accept) return undefined;
  const mergedEdits = mergeByKey(
    plan.canMergeExisting ? existing?.edits : undefined,
    pageEdits.edits,
    (edit) => `${edit.messageId}:${edit.pageId}`,
  ) ?? [];
  const nextEntry: CachedBundledPageEdits = {
    receivedAt: now,
    messageIds: plan.mergedMessageIds,
    spaceId: pageEdits.spaceId,
    edits: mergedEdits,
    ...(contentRevision !== undefined ? { contentRevision } : {}),
  };
  if (contentRevision !== undefined) ensureFlowSeededQueryRetention(queryClient, key);
  queryClient.setQueryData<CachedBundledPageEdits>(key, nextEntry, { updatedAt: now });
  return nextEntry;
}

/** Returns a fresh bundled `AgentInvocationQueryPage` when 100% of `sourceMessageIds` were already fetched on open/region load. */
export function hasBundledAgentLaunches(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string | undefined,
): boolean {
  if (!userId || !channelId) return false;
  const cached = queryClient.getQueryData<CachedBundledLaunches>(bundledLaunchesKey(userId, channelId));
  return Boolean(cached && Date.now() - cached.receivedAt <= BUNDLE_SIDECAR_TTL_MS && cached.sourceMessageIds.length > 0);
}

export function readBundledAgentLaunches(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string | undefined,
  sourceMessageIds: readonly string[],
): AgentInvocationQueryPage | undefined {
  if (!userId || !channelId || sourceMessageIds.length === 0) return undefined;
  const cached = queryClient.getQueryData<CachedBundledLaunches>(bundledLaunchesKey(userId, channelId));
  if (!cached) return undefined;
  return cobcCanReadBundledLaunches(
    Date.now(),
    BUNDLE_SIDECAR_TTL_MS,
    cached.receivedAt,
    cached.sourceMessageIds,
    sourceMessageIds,
  ) ? cached.page : undefined;
}

/**
 * Returns bundled page edits alongside `receivedAt` when 100% of `messageIds` match
 * the exact requested `contentRevision`.
 */
export function readBundledPageEditsEntry(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string | null | undefined,
  messageIds: readonly string[],
  expectedContentRevision?: number,
  now = Date.now(),
): { edits: PageMessageEdit[]; contentRevision: number | null; receivedAt: number } | undefined {
  if (!userId || !channelId || messageIds.length === 0) return undefined;
  const cached = queryClient.getQueryData<CachedBundledPageEdits>(bundledPageEditsKey(userId, channelId));
  if (!cached) return undefined;
  const plan = cobcPlanReadBundledPageEdits(
    now,
    BUNDLE_SIDECAR_TTL_MS,
    VERSIONED_BUNDLE_SIDECAR_TTL_MS,
    cached.receivedAt,
    cached.contentRevision !== undefined,
    cached.contentRevision ?? 0,
    cached.messageIds,
    cached.edits.map((e) => e.messageId),
    messageIds,
    expectedContentRevision !== undefined,
    expectedContentRevision ?? 0,
  );
  if (!plan.hit) return undefined;
  return {
    edits: plan.matchingEditIndices.map((idx) => cached.edits[idx]!),
    contentRevision: cached.contentRevision ?? null,
    receivedAt: cached.receivedAt,
  };
}

/** Returns fresh bundled page edits when 100% of `messageIds` match the exact requested `contentRevision`. */
export function readBundledPageEdits(
  ...args: Parameters<typeof readBundledPageEditsEntry>
): { edits: PageMessageEdit[]; contentRevision: number | null } | undefined {
  const entry = readBundledPageEditsEntry(...args);
  return entry ? { edits: entry.edits, contentRevision: entry.contentRevision } : undefined;
}

/** An empty result proves absence. Missing coverage cannot. */
export function verifiedOpeningPageEdits(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string | null | undefined,
  contentRevision: number | undefined,
  messageIds: readonly string[],
): readonly PageMessageEdit[] | undefined {
  if (messageIds.length === 0) return [];
  if (!userId || !channelId || contentRevision === undefined) return;
  const bundled = readBundledPageEdits(queryClient, userId, channelId, messageIds, contentRevision);
  if (bundled) return bundled.edits;
  const state = queryClient.getQueryState<VersionedPageEditsResult>(
    pageEditsQueryKey(userId, channelId, contentRevision, messageIds),
  );
  if (
    state?.status === "success"
    && !state.isInvalidated
    && state.data?.contentRevision === contentRevision
    && Array.isArray(state.data.edits)
  ) {
    return state.data.edits;
  }
  return initialPageEditsFromWiderScope(queryClient, userId, channelId, contentRevision, messageIds)?.initialData.edits;
}

export function hasVerifiedOpeningPageEdits(...args: Parameters<typeof verifiedOpeningPageEdits>): boolean {
  return verifiedOpeningPageEdits(...args) !== undefined;
}

const MAX_PREFETCHED_EDIT_REVISIONS = 12;

/**
 * Runs a list of shared-read prefetch items either in parallel (foreground/explicit
 * callers) or sequentially under a speculative background lane (`continueLane`),
 * delegating stop/continue admission to the Z3-proved `openingSharedReadContinue`.
 */
async function runOpeningPrefetchItems<T>(
  items: readonly T[],
  runItem: (item: T) => Promise<unknown>,
  signal?: AbortSignal,
  continueLane?: () => boolean,
): Promise<void> {
  if (items.length === 0) return;
  if (!continueLane) {
    await Promise.all(items.map(runItem));
    return;
  }
  for (const item of items) {
    const policy = openingSharedReadContinue({
      laneAborted: Boolean(signal?.aborted),
      continueLane: continueLane(),
      activeReaders: 1,
    });
    if (!policy.startNextInLane) return;
    await runItem(item);
  }
}

/**
 * Background-prefetches immutable historical PageDocument snapshots referenced by newly
 * verified `PageMessageEdit`s so switching back to a Flow renders diff cards without Wave-2 waits.
 */
export async function prefetchMissingPageEditSnapshots(
  queryClient: QueryClient,
  userId: string | null | undefined,
  spaceId: string | null | undefined,
  token: string | null | undefined,
  edits: readonly PageMessageEdit[] | undefined,
  signal?: AbortSignal,
  // A sidebar lane owns one request at a time. A press can join the
  // outstanding query and start the rest without waiting for the lane.
  continueLane?: () => boolean,
): Promise<void> {
  if (!userId || !spaceId || !token || !edits?.length || signal?.aborted) return;
  const identity = { userId };
  const candidatePageIds: string[] = [];
  const candidateRevs: number[] = [];
  const cachedKeys: string[] = [];
  for (let i = edits.length - 1; i >= 0; i -= 1) {
    const edit = edits[i]!;
    for (const rev of pageEditRevisionNumbers(edit)) {
      candidatePageIds.push(edit.pageId);
      candidateRevs.push(rev);
      const queryKey = xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, edit.pageId, rev]);
      if (queryClient.getQueryData<PageDocument>(queryKey) !== undefined) {
        cachedKeys.push(`${edit.pageId}:${rev}`);
      }
    }
  }
  const refs = cobcPlanPrefetchEditSnapshots(candidatePageIds, candidateRevs, cachedKeys, MAX_PREFETCHED_EDIT_REVISIONS);
  // The lane signal stops subsequent reads. Only QueryClient can cancel a
  // shared read already joined by a card or another Flow.
  await runOpeningPrefetchItems(refs, ({ pageId, revision }) => {
    const snapshot = pageRevisionQuery(userId, spaceId, pageId, token, revision);
    return queryClient.prefetchQuery({
      ...snapshot,
      queryFn: async (context) => {
        const page = await snapshot.queryFn(context);
        const bodyKey = pageRevisionBodyQueryKey(userId, spaceId, pageId, revision);
        ensureFlowSeededQueryRetention(queryClient, bodyKey);
        queryClient.setQueryData<string>(bodyKey, page.body);
        return page;
      },
    });
  }, signal, continueLane);
}

/**
 * Prefetches missing or stale-behind-summary full `PageDocument`s required by
 * inline linked Memory embeds (edit/manual/quote links), sharing the exact
 * `currentPageDocumentQuery` key with `useConversationPages` so clicks join
 * the in-flight read without duplicate requests or Frame-0 `page.read` stalls.
 */
export async function prefetchMissingLinkedPageDocuments(
  queryClient: QueryClient,
  userId: string | null | undefined,
  spaceId: string | null | undefined,
  token: string | null | undefined,
  pageIds: readonly string[] | undefined,
  signal?: AbortSignal,
  continueLane?: () => boolean,
): Promise<void> {
  if (!userId || !spaceId || !token || !pageIds?.length || signal?.aborted) return;
  const identity = { userId };
  const missing: string[] = [];
  const seen = new Set<string>();
  for (const pageId of pageIds) {
    if (!pageId || seen.has(pageId)) continue;
    seen.add(pageId);
    const summary = queryClient.getQueryData<ChannelOpenBundlePageSummary>(
      pageReferenceSummaryQueryKey(userId, spaceId, pageId),
    );
    const docKey = xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]);
    const state = queryClient.getQueryState<PageDocument>(docKey);
    if (state?.data !== undefined && !olderPageHead(summary, state.data)) continue;
    if (state?.status === "error" && state.fetchStatus !== "fetching") continue;
    missing.push(pageId);
  }
  await runOpeningPrefetchItems(missing, (pageId) => {
    const query = currentPageDocumentQuery(identity, spaceId, pageId, token);
    return queryClient.prefetchQuery<PageDocument>({
      ...query,
      ...flowLayoutRetention,
      staleTime: 0,
      retry: false,
      queryFn: async (context) => {
        // The lane controls the next read. A mounted window may already
        // depend on this one, so only the shared query owns its signal.
        const page = await query.queryFn(context);
        context.signal.throwIfAborted();
        if (page.headRevision > 0) {
          const now = Date.now();
          const revKey = xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, pageId, page.headRevision]);
          const bodyKey = pageRevisionBodyQueryKey(userId, spaceId, pageId, page.headRevision);
          ensureFlowSeededQueryRetention(queryClient, revKey);
          queryClient.setQueryData<PageDocument>(revKey, page, { updatedAt: now });
          ensureFlowSeededQueryRetention(queryClient, bodyKey);
          queryClient.setQueryData<string>(bodyKey, page.body, { updatedAt: now });
        }
        return page;
      },
    });
  }, signal, continueLane);
}

/**
 * Prefetches missing immutable `headRevision - 1` markdown bodies required by
 * inline `MemoryLiveBlockWindow` auto-diff (`previousPageQuery`), sharing the exact
 * `page-document-revision-body` key and `flowLayoutRetention` with `MemoryLiveBlockWindow`.
 */
export async function prefetchMissingInlineDiffBaselines(
  queryClient: QueryClient,
  userId: string | null | undefined,
  spaceId: string | null | undefined,
  token: string | null | undefined,
  baselines: ReadonlyArray<{ readonly pageId: string; readonly revision: number }> | undefined,
  signal?: AbortSignal,
  continueLane?: () => boolean,
): Promise<void> {
  if (!userId || !spaceId || !token || !baselines?.length || signal?.aborted) return;
  const identity = { userId };
  const missing: Array<{ readonly pageId: string; readonly revision: number }> = [];
  const seen = new Set<string>();
  for (const baseline of baselines) {
    if (!baseline.pageId || baseline.revision < 1) continue;
    const key = `${baseline.pageId}:${baseline.revision}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const bodyKey = pageRevisionBodyQueryKey(userId, spaceId, baseline.pageId, baseline.revision);
    const bodyState = queryClient.getQueryState<string>(bodyKey);
    if (bodyState?.data !== undefined) continue;
    const revState = queryClient.getQueryState<PageDocument>(
      xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, baseline.pageId, baseline.revision]),
    );
    if (typeof revState?.data?.body === "string") {
      ensureFlowSeededQueryRetention(queryClient, bodyKey);
      queryClient.setQueryData<string>(bodyKey, revState.data.body, { updatedAt: Date.now() });
      continue;
    }
    if (revState?.fetchStatus === "fetching") continue;
    if (bodyState?.status === "error" && bodyState.fetchStatus !== "fetching") continue;
    missing.push(baseline);
  }
  await runOpeningPrefetchItems(
    missing,
    ({ pageId, revision }) => queryClient.prefetchQuery(
      pageRecentDiffBaselinePrefetchOptions(userId, spaceId, pageId, token, revision),
    ),
    signal,
    continueLane,
  );
}

/**
 * Single canonical orchestrator for completing any missing opening-context
 * dependencies after `/open` or from a held window (used by foreground opens,
 * hover preloads, and background sidebar warmup lanes):
 * 1. Starts edit-card revision snapshots FIRST so `page-document-revision` is
 *    already in flight before diff baselines inspect it (zero duplicate reads).
 * 2. Prefetches missing linked / editing-trail full `PageDocument`s.
 * 3. Recomputes and prefetches any missing `headRevision - 1` inline diff baselines.
 */
export async function completeOpeningContextDependencies(input: {
  readonly queryClient: QueryClient;
  readonly userId: string | null | undefined;
  readonly spaceId: string | null | undefined;
  readonly token: string | null | undefined;
  readonly edits?: readonly PageMessageEdit[];
  readonly linkedPageIds: readonly string[];
  readonly getDiffBaselines: () => ReadonlyArray<{ readonly pageId: string; readonly revision: number }>;
  readonly signal?: AbortSignal;
  readonly continueLane?: () => boolean;
}): Promise<void> {
  const { queryClient, userId, spaceId, token, edits, linkedPageIds, getDiffBaselines, signal, continueLane } = input;
  if (!userId || !spaceId || !token || signal?.aborted) return;
  const editsPromise = edits?.length
    ? prefetchMissingPageEditSnapshots(queryClient, userId, spaceId, token, edits, signal, continueLane)
    : Promise.resolve();
  const linkedAndBaselines = async () => {
    if (linkedPageIds.length > 0) {
      await prefetchMissingLinkedPageDocuments(queryClient, userId, spaceId, token, linkedPageIds, signal, continueLane);
    }
    const baselines = getDiffBaselines();
    if (baselines.length > 0) {
      await prefetchMissingInlineDiffBaselines(queryClient, userId, spaceId, token, baselines, signal, continueLane);
    }
  };
  if (continueLane) {
    await editsPromise;
    await linkedAndBaselines();
    return;
  }
  await Promise.all([editsPromise, linkedAndBaselines()]);
}

/** True when a `page-message-edits` React Query key for `channelId` is unversioned or strictly behind `staleBelowRevision`. */
export function isStalePageMessageEditsQuery(
  queryKey: readonly unknown[],
  channelId: string,
  staleBelowRevision?: number,
): boolean {
  const domainIdx = queryKey.indexOf("page-message-edits");
  if (domainIdx < 0 || queryKey[domainIdx + 1] !== channelId) return false;
  if (staleBelowRevision === undefined) return true;
  const revTag = queryKey[domainIdx + 2];
  if (typeof revTag !== "string" || !revTag.startsWith("rev:")) return true;
  const parsed = Number(revTag.slice(4));
  return !Number.isSafeInteger(parsed) || parsed < staleBelowRevision;
}

/**
 * Clears message-scoped sidecar bundle caches for `channelId` after a new or edited message arrives.
 * When `staleBelowRevision` is provided, sidecars already stamped at `>= staleBelowRevision` are preserved
 * so applying a fresher `/open` history page does not destroy the sidecars that the same `/open` just seeded.
 */
export function invalidateChannelOpenBundleSidecars(
  queryClient: QueryClient,
  userId: string,
  channelId: string,
  staleBelowRevision?: number,
): void {
  if (!userId || !channelId) return;
  const cache = queryClient.getQueryCache();
  const removeIfStale = (queryKey: readonly unknown[], cachedRevision: number | undefined) => {
    if (staleBelowRevision !== undefined && cachedRevision !== undefined && cachedRevision >= staleBelowRevision) return;
    const query = cache.get(queryClient.defaultQueryOptions({ queryKey }).queryHash);
    if (query) cache.remove(query);
  };
  const launchesKey = bundledLaunchesKey(userId, channelId);
  removeIfStale(launchesKey, queryClient.getQueryData<CachedBundledLaunches>(launchesKey)?.contentRevision);
  const editsKey = bundledPageEditsKey(userId, channelId);
  removeIfStale(editsKey, queryClient.getQueryData<CachedBundledPageEdits>(editsKey)?.contentRevision);
  const scopeKey = pageEditsScopeKey(userId, channelId);
  removeIfStale(scopeKey, queryClient.getQueryData<{ revision?: number }>(scopeKey)?.revision);
}

/**
 * Purges BOTH bundled sidecar page-edits AND cached `page-message-edits` React Query entries
 * for `channelId` when a background/stale channel advances version.
 */
export function purgeStaleChannelPageEdits(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string,
  staleBelowRevision?: number,
): void {
  if (!channelId) return;
  if (userId) {
    invalidateChannelOpenBundleSidecars(queryClient, userId, channelId, staleBelowRevision);
    const prefix = xmatrixQueryKeys.domain({ userId }, "page-message-edits", [channelId]);
    if (staleBelowRevision === undefined) {
      queryClient.removeQueries({ queryKey: prefix });
      return;
    }
    queryClient.removeQueries({
      queryKey: prefix,
      predicate: (query) => Array.isArray(query.queryKey) && isStalePageMessageEditsQuery(query.queryKey, channelId, staleBelowRevision),
    });
    return;
  }
  queryClient.removeQueries({
    predicate: (query) =>
      Array.isArray(query.queryKey)
      && isStalePageMessageEditsQuery(query.queryKey, channelId, staleBelowRevision),
  });
}

/**
 * Purges every channel-scoped React Query cache that a provisional disk openBundle
 * may have seeded, used when Hub reports revision drift or revocation/removal.
 */
export function purgeProvisionalChannelSidecars(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string,
  spaceId?: string | null,
): void {
  purgeStaleChannelPageEdits(queryClient, userId, channelId);
  if (!userId || !channelId) return;
  const identity = { userId };
  queryClient.removeQueries({ queryKey: channelSidecarRevisionKey(userId, channelId) });
  queryClient.removeQueries({ queryKey: xmatrixQueryKeys.domain(identity, "conversation-memory-cursor-trail", [channelId]) });
  queryClient.removeQueries({ queryKey: xmatrixQueryKeys.domain(identity, "private-connector-result", [channelId]) });
  if (spaceId) {
    queryClient.removeQueries({ queryKey: xmatrixQueryKeys.domain(identity, "conversation-page-links", [spaceId, channelId]) });
    queryClient.removeQueries({ queryKey: ["cross-space-read-grant", userId, spaceId] });
  }
  queryClient.removeQueries({ queryKey: channelOutlineQueryKey(userId, channelId) });
  queryClient.removeQueries({ queryKey: channelEvaluationTracesQueryKey(userId, channelId) });
  queryClient.removeQueries({ queryKey: ["channel-pending-cross-space-reads", userId, channelId] });
  queryClient.removeQueries({ queryKey: ["connector-action-approvals", userId, channelId] });
}

const MAX_FALLBACK_WINDOW_PAGE_PREFETCH = 8;

function collectMissingEmbedPageIds(
  queryClient: QueryClient,
  userId: string,
  spaceId: string | null | undefined,
  messages: readonly ChannelMessage[],
  channel?: Pick<ChannelSnapshot, "id" | "metadata"> | null,
  spaceMetadata?: Record<string, unknown> | null,
): string[] {
  if (!spaceId || isLiveOverviewTimeline(channel, spaceMetadata, messages)) return [];
  const identity = { userId };
  const candidates: string[] = [];
  const cached: string[] = [];
  for (let index = messages.length - 1; index >= 0; index--) {
    const msg = messages[index]!;
    if (msg.recalledAt || isSpaceLiveSourceMetadata(msg.metadata) || !msg.body || !/page:/iu.test(msg.body)) continue;
    for (const span of messageReferenceSpans(msg.body)) {
      if (span.kind !== "page") continue;
      const blockId = span.blockId?.trim();
      if (!blockId) continue;
      const key = xmatrixQueryKeys.domain(identity, "page-document", [spaceId, span.pageId]);
      const summary = queryClient.getQueryData<ChannelOpenBundlePageSummary>(
        pageReferenceSummaryQueryKey(userId, spaceId, span.pageId),
      );
      if (typeof summary?.sections?.[blockId] === "string") continue;
      candidates.push(span.pageId);
      if (pageReferenceSnapshot(queryClient.getQueryData<PageDocument>(key), summary).document) {
        cached.push(span.pageId);
      }
    }
  }
  return cobcPlanMissingEmbedPageIds(candidates, cached, MAX_FALLBACK_WINDOW_PAGE_PREFETCH);
}

interface WindowLayoutDepsBaseInput {
  readonly queryClient: QueryClient;
  readonly userId: string | null | undefined;
  readonly spaceId: string | null | undefined;
  readonly channelId: string;
  readonly messages: readonly ChannelMessage[];
  readonly channel?: Pick<ChannelSnapshot, "id" | "metadata"> | null;
  readonly spaceMetadata?: Record<string, unknown> | null;
}

/** Fast synchronous check: true only if any inline `page:<id>#<block>` embed or owned private connector result is missing from cache. */
export function hasMissingWindowLayoutDeps(input: WindowLayoutDepsBaseInput): boolean {
  const { queryClient, userId, spaceId, channelId, messages, channel, spaceMetadata } = input;
  if (!userId || messages.length === 0) return false;
  if (hasMissingPrivateConnectorResults(queryClient, userId, channelId, messages)) return true;
  return collectMissingEmbedPageIds(queryClient, userId, spaceId, messages, channel, spaceMetadata).length > 0;
}

/** Start fallback reads alongside the history window. */
export async function hydrateMissingWindowLayoutDeps(
  input: WindowLayoutDepsBaseInput & {
    readonly token: string | null | undefined;
    readonly signal?: AbortSignal;
    /** Existing scroll anchors need the prepended rows' final heights. */
    readonly prepending?: boolean;
  },
): Promise<void> {
  const { queryClient, userId, spaceId, channelId, token, messages, signal, channel, spaceMetadata } = input;
  if (!userId || !token || signal?.aborted || messages.length === 0) return;

  const identity = { userId };
  const missingEmbedPageIds = collectMissingEmbedPageIds(queryClient, userId, spaceId, messages, channel, spaceMetadata);
  const needsPrivateResults = hasMissingPrivateConnectorResults(queryClient, userId, channelId, messages);
  if (missingEmbedPageIds.length === 0 && !needsPrivateResults) return;

  const tasks: Promise<unknown>[] = [];
  if (spaceId && missingEmbedPageIds.length > 0) {
    for (const pageId of missingEmbedPageIds) {
      const docRequest = queryClient.fetchQuery<PageDocument>({
        ...currentPageDocumentQuery(identity, spaceId, pageId, token),
        staleTime: 0,
        retry: false,
      });
      if (!input.prepending) {
        void docRequest.catch(() => undefined);
        continue;
      }
      tasks.push(
        docRequest
          .then(async (doc) => {
            if (signal?.aborted || !doc || doc.headRevision <= 1) return;
            const latestInChannel = Boolean(doc.revisionInfo?.conversationIds?.includes(channelId));
            if (!latestInChannel) return;
            const prevRev = doc.headRevision - 1;
            await queryClient.prefetchQuery(
              pageRecentDiffBaselinePrefetchOptions(userId, spaceId, pageId, token, prevRev),
            );
          })
          .catch(() => undefined),
      );
    }
  }
  if (needsPrivateResults) {
    const privatePrefetch = prefetchChannelPrivateConnectorResults(queryClient, {
      userId,
      token,
      channelId,
      messages,
      signal,
      timeoutMs: PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
    }).catch(() => undefined);
    if (input.prepending) tasks.push(privatePrefetch);
    else void privatePrefetch;
  }
  if (tasks.length > 0) await Promise.all(tasks);
}

export interface OpenBundleDiskSnapshot {
  readonly openBundle: PersistedChannelOpenBundle;
  readonly docs: readonly PageDocument[];
  readonly revisions: ReadonlyArray<{ readonly pageId: string; readonly revision: number; readonly page: PageDocument }>;
}

/**
 * Extracts a compact, revision-stamped `PersistedChannelOpenBundle` plus any
 * referenced `PageDocument`s / immutable `PageDocument` revisions from React
 * Query for durable cold-start persistence.
 */
export function snapshotPersistedOpenBundleFromCaches(input: {
  readonly queryClient: QueryClient;
  readonly userId: string;
  readonly spaceId: string;
  readonly channelId: string;
  readonly contentRevision: number;
  readonly tailSequence: number;
  readonly messages: readonly Pick<ChannelMessage, "messageId" | "body" | "recalledAt" | "metadata">[];
}): OpenBundleDiskSnapshot | null {
  const { queryClient, userId, spaceId, channelId, contentRevision, tailSequence, messages } = input;
  if (!userId || !spaceId || !channelId) return null;
  if (!cobcNormalizeContentRevision(true, contentRevision).valid) return null;
  if (!cobcNormalizeContentRevision(true, tailSequence).valid) return null;
  const identity = { userId };

  const linkedPages = queryClient.getQueryData<PageLink[]>(
    xmatrixQueryKeys.domain(identity, "conversation-page-links", [spaceId, channelId]),
  );
  const trailData = queryClient.getQueryData<{ spaceId?: string; entries?: PageCursorTrailEntry[] }>(
    xmatrixQueryKeys.domain(identity, "conversation-memory-cursor-trail", [channelId]),
  );
  const memoryCursorTrail =
    Array.isArray(trailData?.entries) && (!trailData.spaceId || trailData.spaceId === spaceId)
      ? trailData.entries
      : (linkedPages?.length === 0 && trailData !== undefined ? [] : undefined);
  const evaluationTraces = queryClient.getQueryData<BlockEvaluationTraceRecord[]>(
    channelEvaluationTracesQueryKey(userId, channelId),
  );
  const bundledEdits = queryClient.getQueryData<CachedBundledPageEdits>(bundledPageEditsKey(userId, channelId));
  const pageEdits = bundledEdits && bundledEdits.spaceId === spaceId && bundledEdits.contentRevision === contentRevision
    ? { spaceId: bundledEdits.spaceId, messageIds: [...bundledEdits.messageIds], edits: [...bundledEdits.edits] }
    : undefined;
  const bundledLaunches = queryClient.getQueryData<CachedBundledLaunches>(bundledLaunchesKey(userId, channelId));
  const agentLaunches = bundledLaunches
    ? { sourceMessageIds: [...bundledLaunches.sourceMessageIds], page: bundledLaunches.page }
    : undefined;

  const editRevPageIds: string[] = [];
  const editRevs: number[] = [];
  for (const edit of pageEdits?.edits ?? []) {
    for (const rev of pageEditRevisionNumbers(edit)) {
      editRevPageIds.push(edit.pageId);
      editRevs.push(rev);
    }
  }
  const msgPageIds: string[] = [];
  const msgNeedsDoc: boolean[] = [];
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i]!;
    if (msg.recalledAt || isSpaceLiveSourceMetadata(msg.metadata) || !msg.body || !/page:/iu.test(msg.body)) continue;
    for (const span of messageReferenceSpans(msg.body)) {
      if (span.kind !== "page") continue;
      msgPageIds.push(span.pageId);
      msgNeedsDoc.push(Boolean(span.blockId?.trim()));
    }
  }

  const inlineReqs = deriveOpeningInlineMemoryRequirements({
    channelId,
    isLiveOverview: false,
    links: linkedPages,
    trail: memoryCursorTrail,
    maxLinkedPages: MAX_CONVERSATION_LINKED_PAGES,
  });
  const inlineReqIds = new Set(inlineReqs.map((r) => r.pageId));
  const refPlan = cobcPlanPersistedBundleRefs(
    (linkedPages ?? []).map((l) => l.pageId),
    (linkedPages ?? []).map((l) => inlineReqIds.has(l.pageId)),
    (memoryCursorTrail ?? []).map((e) => e.pageId),
    (memoryCursorTrail ?? []).map((e) => e.verb === "editing" && Boolean(e.blockId?.trim())),
    (pageEdits?.edits ?? []).map((e) => e.pageId),
    editRevPageIds,
    editRevs,
    msgPageIds,
    msgNeedsDoc,
    32,
  );

  const pageSummaries: Record<string, ChannelOpenBundlePageSummary> = {};
  for (const pageId of refPlan.summaryPageIds) {
    const summary = queryClient.getQueryData<ChannelOpenBundlePageSummary>(
      pageReferenceSummaryQueryKey(userId, spaceId, pageId),
    );
    if (summary && isPageSummaryRecord(summary) && summary.pageId === pageId) {
      pageSummaries[pageId] = summary;
    }
  }

  const revRefMap = new Map<string, { pageId: string; revision: number }>();
  for (const r of refPlan.revRefs) revRefMap.set(`${r.pageId}:${r.revision}`, r);
  const docs: PageDocument[] = [];
  const persistedDocIds: string[] = [];
  for (const pageId of refPlan.docPageIds) {
    if (docs.length >= 24) break;
    const doc = queryClient.getQueryData<PageDocument>(
      xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]),
    );
    if (!doc || !isPageDocumentRecord(doc) || doc.pageId !== pageId) continue;
    docs.push(doc);
    persistedDocIds.push(pageId);
    if (doc.headRevision > 1 && revRefMap.size < 32) {
      const prevRev = doc.headRevision - 1;
      const prevDoc = queryClient.getQueryData<PageDocument>(
        xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, pageId, prevRev]),
      );
      if (prevDoc && isPageDocumentRecord(prevDoc) && prevDoc.pageId === pageId) {
        revRefMap.set(`${pageId}:${prevRev}`, { pageId, revision: prevRev });
      }
    }
  }

  const revisions: Array<{ pageId: string; revision: number; page: PageDocument }> = [];
  const persistedRevRefs: Array<{ pageId: string; revision: number }> = [];
  for (const ref of revRefMap.values()) {
    const revDoc = queryClient.getQueryData<PageDocument>(
      xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, ref.pageId, ref.revision]),
    );
    if (!revDoc || !isPageDocumentRecord(revDoc) || revDoc.pageId !== ref.pageId) continue;
    revisions.push({ pageId: ref.pageId, revision: ref.revision, page: revDoc });
    persistedRevRefs.push(ref);
  }

  const hasAny = Boolean(
    linkedPages !== undefined
    || memoryCursorTrail !== undefined
    || pageEdits !== undefined
    || agentLaunches !== undefined
    || evaluationTraces !== undefined
    || Object.keys(pageSummaries).length > 0
    || persistedDocIds.length > 0
    || persistedRevRefs.length > 0,
  );
  if (!hasAny) return null;

  return {
    openBundle: {
      spaceId,
      contentRevision,
      tailSequence,
      ...(linkedPages !== undefined ? { linkedPages } : {}),
      ...(memoryCursorTrail !== undefined ? { memoryCursorTrail } : {}),
      ...(Object.keys(pageSummaries).length > 0 ? { pageSummaries } : {}),
      ...(pageEdits !== undefined ? { pageEdits } : {}),
      ...(agentLaunches !== undefined ? { agentLaunches } : {}),
      ...(evaluationTraces !== undefined ? { evaluationTraces } : {}),
      ...(persistedDocIds.length > 0 ? { pageDocIds: persistedDocIds } : {}),
      ...(persistedRevRefs.length > 0 ? { pageRevisionRefs: persistedRevRefs } : {}),
    },
    docs,
    revisions,
  };
}

/**
 * Applies the Z3-proved `coldStartOpenBundleAdmission` gate to a persisted
 * `PersistedChannelOpenBundle` + pre-read page snapshots.
 */
export function buildAdmittedOpenBundleFromDisk(input: {
  readonly userId: string;
  readonly entryUserId: string;
  readonly channelId: string;
  readonly entryChannelId: string;
  readonly spaceId: string;
  readonly entryRevision: number;
  readonly catalogRevision: number;
  readonly entryTailSeq: number;
  readonly catalogHeadSeq: number;
  readonly persisted: PersistedChannelOpenBundle | undefined;
  readonly pageDocuments?: Readonly<Record<string, PageDocument>>;
  readonly pageRevisions?: Readonly<Record<string, PageDocument>>;
}): ChannelOpenBundle | null {
  const { persisted } = input;
  if (!persisted) return null;
  const gate = coldStartOpenBundleAdmission({
    ownerMatch: Boolean(input.userId) && input.entryUserId === input.userId,
    channelMatch: Boolean(input.channelId) && input.entryChannelId === input.channelId,
    spaceMatch: Boolean(input.spaceId) && persisted.spaceId === input.spaceId,
    entryRevision: input.entryRevision,
    bundleRevision: persisted.contentRevision,
    catalogRevision: input.catalogRevision,
    entryTailSeq: input.entryTailSeq,
    bundleTailSeq: persisted.tailSequence,
    catalogHeadSeq: input.catalogHeadSeq,
  });
  const plan = cobcPlanDiskOpenBundleAdmission(
    gate.admitChannelMetadata,
    gate.admitWindowSidecars,
    gate.admitImmutableRevisions,
    gate.admitPageDocuments,
    persisted.linkedPages !== undefined,
    persisted.memoryCursorTrail !== undefined,
    Boolean(persisted.pageSummaries),
    persisted.evaluationTraces !== undefined,
    Boolean(persisted.pageEdits),
    Boolean(persisted.agentLaunches),
    Boolean(input.pageDocuments && Object.keys(input.pageDocuments).length > 0),
    Boolean(input.pageRevisions && Object.keys(input.pageRevisions).length > 0),
  );
  if (!plan.admitAny) return null;
  return {
    channelId: input.channelId,
    spaceId: input.spaceId,
    ...(plan.includeLinkedPages ? { linkedPages: persisted.linkedPages } : {}),
    ...(plan.includeMemoryCursorTrail ? { memoryCursorTrail: persisted.memoryCursorTrail } : {}),
    ...(plan.includePageSummaries ? { pageSummaries: persisted.pageSummaries } : {}),
    ...(plan.includeEvaluationTraces ? { evaluationTraces: persisted.evaluationTraces } : {}),
    ...(plan.includePageEdits ? { pageEdits: persisted.pageEdits } : {}),
    ...(plan.includeAgentLaunches ? { agentLaunches: persisted.agentLaunches } : {}),
    ...(plan.includePageDocuments ? { pageDocuments: input.pageDocuments } : {}),
    ...(plan.includePageRevisions ? { pageRevisions: input.pageRevisions } : {}),
  };
}
