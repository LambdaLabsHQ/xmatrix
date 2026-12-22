import { coldStartOpenBundleAdmission } from "@xmatrix/core-mbt";
import {
  initialPageEditsFromWiderScope,
  pageEditsQueryKey,
  pageEditsScopeKey,
  type VersionedPageEditsResult,
} from "./page-message-edits-hold";
import { flowLayoutRetention } from "@/lib/query/flow-layout-retention";
import { pageReferenceSnapshot } from "./page-reference-snapshot";
import { currentPageDocumentQuery, olderPageHead, pageReferenceSummaryQueryKey } from "@/lib/pages/page-document-query";
import type { PersistedChannelOpenBundle } from "@/lib/relay-v2/product-tail-cache";
import type { QueryClient } from "@tanstack/react-query";
import {
  MAX_FOLD_EXPANDED_HISTORY_LIMIT,
  messageReferenceSpans,
  selectFoldAwareHistoryWindow,
  type AgentInvocationQueryPage,
  type BlockEvaluationTraceRecord,
  type ChannelMessage,
  type ChannelOpenBundle,
  type ChannelOpenBundlePageSummary,
  type PageCursorTrailEntry,
  type PageLink,
  type PageMessageEdit,
} from "@xmatrix/protocol";
import { WARMUP_TAIL_HISTORY_LIMIT } from "./workspace-shell-constants";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import {
  hasMissingPrivateConnectorResults,
  prefetchChannelPrivateConnectorResults,
  PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
  privateConnectorResultQueryKey,
} from "@/lib/private-connector-result";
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
  if (prev.channelId !== channelId) {
    return {
      channelId,
      visitId: prev.visitId + 1,
      wasProvisional: isProvisional,
      pinned: liveRequired,
    };
  }
  const provisionalPromoted = prev.wasProvisional && !isProvisional;
  const initiallyUnresolved =
    prev.pinned.headSequence === null
    && prev.pinned.contentRevision === null
    && (liveRequired.headSequence !== null || liveRequired.contentRevision !== null);
  if (provisionalPromoted || initiallyUnresolved) {
    return {
      ...prev,
      wasProvisional: isProvisional,
      pinned: liveRequired,
    };
  }
  return prev;
}

const BUNDLE_SIDECAR_TTL_MS = 60_000;
/** Revision-matched opening edits stay valid for Frame-0 hits as long as visited page-edit queries. */
const VERSIONED_BUNDLE_SIDECAR_TTL_MS = flowLayoutRetention.gcTime;

function bundledPageEditsTtlMs(contentRevision: number | undefined): number {
  return contentRevision !== undefined ? VERSIONED_BUNDLE_SIDECAR_TTL_MS : BUNDLE_SIDECAR_TTL_MS;
}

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
  { readonly len: number; readonly firstId: string | undefined; readonly lastId: string | undefined; readonly result: boolean }
>();

export function needsMoreOpeningRows(messages: readonly ChannelMessage[]): boolean {
  if (messages.length < WARMUP_TAIL_HISTORY_LIMIT) return true;
  if (messages.length >= MAX_FOLD_EXPANDED_HISTORY_LIMIT) return false;
  const firstId = messages[0]?.messageId;
  const lastId = messages[messages.length - 1]?.messageId;
  const cached = openingRowsCache.get(messages);
  if (cached && cached.len === messages.length && cached.firstId === firstId && cached.lastId === lastId) {
    return cached.result;
  }
  const result = selectFoldAwareHistoryWindow(messages, {
    targetVisibleBlocks: WARMUP_TAIL_HISTORY_LIMIT,
    minRawRows: messages.length,
  }).visibleBlocks < WARMUP_TAIL_HISTORY_LIMIT;
  openingRowsCache.set(messages, { len: messages.length, firstId, lastId, result });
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
  if (held === undefined) return true;
  if (contentRevision === undefined) return false;
  return contentRevision >= held.contentRevision;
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
  if (held && held.contentRevision >= contentRevision) return;
  queryClient.setQueryData<ChannelSidecarRevisionWatermark>(
    key,
    { contentRevision },
    { updatedAt },
  );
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
  const merged = new Map<string, T>();
  for (const item of prev ?? []) merged.set(keyOf(item), item);
  for (const item of next ?? []) merged.set(keyOf(item), item);
  return [...merged.values()];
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
  const normalizedRevision =
    typeof contentRevision === "number" && Number.isSafeInteger(contentRevision) && contentRevision >= 0
      ? contentRevision
      : undefined;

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
      const sep = key.lastIndexOf(":");
      const parsedRev = sep > 0 ? Number(key.slice(sep + 1)) : NaN;
      const pageId = sep > 0 ? key.slice(0, sep) : rawDoc.pageId;
      const revision = Number.isSafeInteger(parsedRev) && parsedRev > 0 ? parsedRev : rawDoc.headRevision;
      if (!pageId || rawDoc.pageId !== pageId || !Number.isSafeInteger(revision) || revision <= 0) continue;
      const revKey = xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, pageId, revision]);
      const bodyKey = xmatrixQueryKeys.domain(identity, "page-document-revision-body", [spaceId, pageId, revision]);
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
    setSidecarIfNotStale(
      queryClient,
      channelEvaluationTracesQueryKey(userId, channelId),
      bundle.evaluationTraces,
      now,
    );
  }

  if (Array.isArray(bundle.pendingCrossSpaceReads)) {
    const mapped = bundle.pendingCrossSpaceReads.flatMap((raw) => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
      const grant = raw as {
        id?: unknown;
        spaceId?: unknown;
        ownerUserId?: unknown;
        agentName?: unknown;
      };
      if (typeof grant.id !== "string" || typeof grant.spaceId !== "string" || typeof grant.ownerUserId !== "string") {
        return [];
      }
      const request = {
        grantId: grant.id,
        spaceId: grant.spaceId,
        ownerUserId: grant.ownerUserId,
        ...(typeof grant.agentName === "string" && grant.agentName ? { agentName: grant.agentName } : {}),
      };
      setSidecarIfNotStale(
        queryClient,
        ["cross-space-read-grant", userId, request.spaceId, request.grantId],
        raw,
        now,
      );
      return [request];
    });
    setSidecarIfNotStale(
      queryClient,
      ["channel-pending-cross-space-reads", userId, channelId],
      mapped,
      now,
    );
  }

  if (Array.isArray(bundle.connectorActionRequests)) {
    setSidecarIfNotStale(
      queryClient,
      ["connector-action-approvals", userId, channelId],
      bundle.connectorActionRequests,
      now,
    );
  }

  if (bundle.outline && Array.isArray(bundle.outline.entries)) {
    setSidecarIfNotStale(
      queryClient,
      channelOutlineQueryKey(userId, channelId),
      bundle.outline.entries,
      now,
    );
  }

  if (spaceId) seedConversationMemory(queryClient, userId, spaceId, channelId, bundle, now);

  if (bundle.privateConnectorResults) {
    for (const [messageId, state] of Object.entries(bundle.privateConnectorResults)) {
      if (!state || (state.status !== "ok" && state.status !== "unavailable")) continue;
      setSidecarIfNotStale(
        queryClient,
        privateConnectorResultQueryKey(userId, channelId, messageId),
        state,
        now,
      );
    }
  }

  if (bundle.agentLaunches && Array.isArray(bundle.agentLaunches.sourceMessageIds)) {
    const existing = queryClient.getQueryData<CachedBundledLaunches>(bundledLaunchesKey(userId, channelId));
    const freshExisting = existing && now - existing.receivedAt <= BUNDLE_SIDECAR_TTL_MS ? existing : undefined;
    const canMergeExisting = Boolean(
      freshExisting
      && (normalizedRevision === undefined
        || freshExisting.contentRevision === undefined
        || normalizedRevision === freshExisting.contentRevision),
    );
    const base = canMergeExisting ? freshExisting : undefined;
    const mergedSourceIds = [...new Set([
      ...(base?.sourceMessageIds ?? []),
      ...bundle.agentLaunches.sourceMessageIds,
    ])];
    queryClient.setQueryData<CachedBundledLaunches>(
      bundledLaunchesKey(userId, channelId),
      {
        receivedAt: now,
        sourceMessageIds: mergedSourceIds,
        page: mergeInvocationPages(base?.page, bundle.agentLaunches.page),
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
      const covered = new Set(merged.messageIds);
      const targetRevTag = normalizedRevision !== undefined ? `rev:${normalizedRevision}` : "rev:unversioned";
      const prefix = xmatrixQueryKeys.domain(identity, "page-message-edits", [channelId]);
      for (const query of queryClient.getQueryCache().findAll({ queryKey: prefix })) {
        const afterChannel = query.queryKey.slice(prefix.length).filter((v): v is string => typeof v === "string");
        const firstSegment = afterChannel[0];
        const hasRevTag = typeof firstSegment === "string" && firstSegment.startsWith("rev:");
        // Strict version isolation: only update queries belonging to the exact same revision
        // (an unknown-version bundle must NEVER clear or overwrite a confirmed `rev:N` query).
        const matchesRevision = hasRevTag
          ? firstSegment === targetRevTag
          : normalizedRevision === undefined;
        if (!matchesRevision) continue;
        const requestedIds = hasRevTag ? afterChannel.slice(1) : afterChannel;
        if (requestedIds.length > 0 && requestedIds.every((id) => covered.has(id))) {
          const requested = new Set(requestedIds);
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
      (held) => olderPageHead(held, summary) ? undefined : summary,
      { updatedAt: now },
    );
    // A previously viewed body can outlive this short-lived summary. Mark
    // it stale now so it cannot resurface after the summary is collected.
    // A mounted reader keeps its document until the newer body is ready.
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
  const existingTtlMs = bundledPageEditsTtlMs(existing?.contentRevision);
  const freshExisting = existing && now >= existing.receivedAt && now - existing.receivedAt <= existingTtlMs
    ? existing
    : undefined;
  // An unknown-version bundle must never overwrite a confirmed versioned entry.
  if (contentRevision === undefined && freshExisting?.contentRevision !== undefined) {
    return undefined;
  }
  // Never let an older revision overwrite a newer revision's bundled page edits.
  if (
    contentRevision !== undefined
    && freshExisting?.contentRevision !== undefined
    && contentRevision < freshExisting.contentRevision
  ) {
    return undefined;
  }
  // Only merge with existing when both carry the exact same revision scope.
  const canMergeExisting = Boolean(freshExisting && contentRevision === freshExisting.contentRevision);
  const base = canMergeExisting ? freshExisting : undefined;
  const mergedMessageIds = [...new Set([
    ...(base?.messageIds ?? []),
    ...pageEdits.messageIds,
  ])];
  const mergedEdits = mergeByKey(
    base?.edits,
    pageEdits.edits,
    (edit) => `${edit.messageId}:${edit.pageId}`,
  ) ?? [];
  const nextEntry: CachedBundledPageEdits = {
    receivedAt: now,
    messageIds: mergedMessageIds,
    spaceId: pageEdits.spaceId,
    edits: mergedEdits,
    ...(contentRevision !== undefined ? { contentRevision } : {}),
  };
  if (contentRevision !== undefined) ensureFlowSeededQueryRetention(queryClient, key);
  queryClient.setQueryData<CachedBundledPageEdits>(
    key,
    nextEntry,
    { updatedAt: now },
  );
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
  if (!cached || Date.now() - cached.receivedAt > BUNDLE_SIDECAR_TTL_MS) return undefined;
  const covered = new Set(cached.sourceMessageIds);
  if (!sourceMessageIds.every((id) => covered.has(id))) return undefined;
  return cached.page;
}

/**
 * Returns bundled page edits alongside `receivedAt` when 100% of `messageIds` match
 * the exact requested `contentRevision`. Versioned entries remain valid for Frame-0
 * hits across `flowLayoutRetention.gcTime` (matching visited `page-message-edits`
 * queries), while callers pass `receivedAt` as `initialDataUpdatedAt` so entries
 * older than `PAGE_EDITS_STALE_MS` still trigger non-blocking background revalidation.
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
  // Strict revision equality: neither an older (r1) nor a newer (r3) nor an
  // unknown-version bundle may satisfy a window requesting `expectedContentRevision` (r2).
  if (expectedContentRevision !== undefined) {
    if (cached.contentRevision !== expectedContentRevision) return undefined;
  } else if (cached.contentRevision !== undefined) {
    return undefined;
  }
  const ttlMs = bundledPageEditsTtlMs(expectedContentRevision);
  if (now < cached.receivedAt || now - cached.receivedAt > ttlMs) return undefined;
  const covered = new Set(cached.messageIds);
  if (!messageIds.every((id) => covered.has(id))) return undefined;
  const requested = new Set(messageIds);
  return {
    edits: cached.edits.filter((edit) => requested.has(edit.messageId)),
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

/**
 * True when `queryClient` already holds an exact-revision, uninvalidated `page-message-edits`
 * result (direct query, bundled openBundle, or verified wider scope) covering every `messageIds`.
 */
export function hasVerifiedOpeningPageEdits(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string | null | undefined,
  contentRevision: number | undefined,
  messageIds: readonly string[],
): boolean {
  if (messageIds.length === 0) return true;
  if (!userId || !channelId || contentRevision === undefined) return false;
  if (readBundledPageEdits(queryClient, userId, channelId, messageIds, contentRevision) !== undefined) {
    return true;
  }
  const state = queryClient.getQueryState<VersionedPageEditsResult>(
    pageEditsQueryKey(userId, channelId, contentRevision, messageIds),
  );
  if (
    state?.status === "success"
    && !state.isInvalidated
    && state.data?.contentRevision === contentRevision
    && Array.isArray(state.data.edits)
  ) {
    return true;
  }
  return initialPageEditsFromWiderScope(queryClient, userId, channelId, contentRevision, messageIds) !== undefined;
}

const MAX_PREFETCHED_EDIT_REVISIONS = 12;

/**
 * Background-prefetches immutable historical PageDocument snapshots referenced by newly
 * verified `PageMessageEdit`s so switching back to a Flow renders diff cards without Wave-2 waits.
 */
export function prefetchMissingPageEditSnapshots(
  queryClient: QueryClient,
  userId: string | null | undefined,
  spaceId: string | null | undefined,
  token: string | null | undefined,
  edits: readonly PageMessageEdit[] | undefined,
  signal?: AbortSignal,
): void {
  if (!userId || !spaceId || !token || !edits?.length || signal?.aborted) return;
  const identity = { userId };
  const refs = new Map<string, { pageId: string; revision: number }>();
  for (let i = edits.length - 1; i >= 0 && refs.size < MAX_PREFETCHED_EDIT_REVISIONS; i -= 1) {
    const edit = edits[i]!;
    for (const rev of collectEditRevisionNumbers(edit)) {
      if (refs.size >= MAX_PREFETCHED_EDIT_REVISIONS) break;
      const refKey = `${edit.pageId}:${rev}`;
      if (refs.has(refKey)) continue;
      const queryKey = xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, edit.pageId, rev]);
      if (queryClient.getQueryData<PageDocument>(queryKey) !== undefined) continue;
      refs.set(refKey, { pageId: edit.pageId, revision: rev });
    }
  }
  for (const { pageId, revision } of refs.values()) {
    const revKey = xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, pageId, revision]);
    const bodyKey = xmatrixQueryKeys.domain(identity, "page-document-revision-body", [spaceId, pageId, revision]);
    void queryClient.prefetchQuery<PageDocument>({
      ...flowLayoutRetention,
      queryKey: revKey,
      staleTime: Infinity,
      retry: false,
      queryFn: async ({ signal: querySignal }) => {
        const { page } = await pageApi.read(spaceId, pageId, token, revision, signal ?? querySignal);
        queryClient.setQueryData<string>(bodyKey, page.body, { updatedAt: Date.now() });
        return page;
      },
    }).catch(() => undefined);
  }
}

/** Clears message-scoped sidecar bundle caches for `channelId` after a new or edited message arrives. */
export function invalidateChannelOpenBundleSidecars(
  queryClient: QueryClient,
  userId: string,
  channelId: string,
): void {
  if (!userId || !channelId) return;
  // removeQueries scans the whole cache even for an exact key. Live edits
  // invalidate these three known entries on every push.
  const cache = queryClient.getQueryCache();
  for (const queryKey of [
    bundledLaunchesKey(userId, channelId),
    bundledPageEditsKey(userId, channelId),
    pageEditsScopeKey(userId, channelId),
  ]) {
    const query = cache.get(queryClient.defaultQueryOptions({ queryKey }).queryHash);
    if (query) cache.remove(query);
  }
}

/**
 * Purges BOTH bundled sidecar page-edits AND cached `page-message-edits` React Query entries
 * for `channelId` when a background/stale channel advances version, so returning to an already-visited
 * channel with the same Agent message IDs never masks new edit cards behind a 60s empty cache.
 */
export function purgeStaleChannelPageEdits(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string,
): void {
  if (!channelId) return;
  if (userId) {
    invalidateChannelOpenBundleSidecars(queryClient, userId, channelId);
    queryClient.removeQueries({ queryKey: xmatrixQueryKeys.domain({ userId }, "page-message-edits", [channelId]) });
    return;
  }
  queryClient.removeQueries({
    predicate: (query) =>
      Array.isArray(query.queryKey)
      && query.queryKey.includes("page-message-edits")
      && query.queryKey.includes(channelId),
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
): string[] {
  if (!spaceId) return [];
  const identity = { userId };
  const seen = new Set<string>();
  const missing: string[] = [];
  // Prioritize the tail. Mounted queries also cover centered jumps and
  // references beyond the bounded speculative budget.
  for (let index = messages.length - 1; index >= 0 && missing.length < MAX_FALLBACK_WINDOW_PAGE_PREFETCH; index--) {
    const msg = messages[index]!;
    if (msg.recalledAt || !msg.body || !msg.body.includes("page:")) continue;
    for (const span of messageReferenceSpans(msg.body)) {
      if (span.kind !== "page" || !span.blockId?.trim()) continue;
      if (seen.has(span.pageId) || missing.length >= MAX_FALLBACK_WINDOW_PAGE_PREFETCH) continue;
      seen.add(span.pageId);
      const key = xmatrixQueryKeys.domain(identity, "page-document", [spaceId, span.pageId]);
      const summary = queryClient.getQueryData<ChannelOpenBundlePageSummary>(
        pageReferenceSummaryQueryKey(userId, spaceId, span.pageId),
      );
      if (!pageReferenceSnapshot(queryClient.getQueryData<PageDocument>(key), summary).document) {
        missing.push(span.pageId);
      }
    }
  }
  return missing;
}

interface WindowLayoutDepsBaseInput {
  readonly queryClient: QueryClient;
  readonly userId: string | null | undefined;
  readonly spaceId: string | null | undefined;
  readonly channelId: string;
  readonly messages: readonly ChannelMessage[];
}

/** Fast synchronous check: true only if any inline `page:<id>#<block>` embed or owned private connector result is missing from cache. */
export function hasMissingWindowLayoutDeps(input: WindowLayoutDepsBaseInput): boolean {
  const { queryClient, userId, spaceId, channelId, messages } = input;
  if (!userId || messages.length === 0) return false;
  if (hasMissingPrivateConnectorResults(queryClient, userId, channelId, messages)) return true;
  return collectMissingEmbedPageIds(queryClient, userId, spaceId, messages).length > 0;
}

/**
 * Start fallback reads alongside the history window. Only mounted rows know
 * which Memory references affect the opening viewport. An offscreen section
 * must not serialize history delivery behind its document and diff requests.
 */
export async function hydrateMissingWindowLayoutDeps(
  input: WindowLayoutDepsBaseInput & {
    readonly token: string | null | undefined;
    readonly signal?: AbortSignal;
    /** Existing scroll anchors need the prepended rows' final heights. */
    readonly prepending?: boolean;
  },
): Promise<void> {
  const { queryClient, userId, spaceId, channelId, token, messages, signal } = input;
  if (!userId || !token || signal?.aborted || messages.length === 0) return;

  const identity = { userId };
  const missingEmbedPageIds = collectMissingEmbedPageIds(queryClient, userId, spaceId, messages);

  const needsPrivateResults = hasMissingPrivateConnectorResults(queryClient, userId, channelId, messages);
  if (missingEmbedPageIds.length === 0 && !needsPrivateResults) return;

  const tasks: Promise<unknown>[] = [];
  if (spaceId && missingEmbedPageIds.length > 0) {
    for (const pageId of missingEmbedPageIds) {
      // A first open measures the mounted rows itself. Prepending to an
      // already visible document still needs the baselines before commit.
      const docRequest = queryClient.fetchQuery<PageDocument>({
        ...currentPageDocumentQuery(identity, spaceId, pageId, token),
        // Even a fresh cache entry can be behind the summary in this bundle.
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
            if (!doc || doc.headRevision <= 1) return;
            const latestInChannel = Boolean(doc.revisionInfo?.conversationIds?.includes(channelId));
            if (!latestInChannel) return;
            const prevRev = doc.headRevision - 1;
            const prevBodyKey = xmatrixQueryKeys.domain(identity, "page-document-revision-body", [
              spaceId,
              pageId,
              prevRev,
            ]);
            if (queryClient.getQueryData<string>(prevBodyKey) !== undefined) return;
            await queryClient.fetchQuery<string>({
              queryKey: prevBodyKey,
              staleTime: Infinity,
              retry: false,
              queryFn: ({ signal: querySignal }) =>
                pageApi.read(spaceId, pageId, token, prevRev, signal ?? querySignal).then((res) => res.page.body),
            }).catch(() => undefined);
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
    // Match inline Memory embeds above: only block on prepends where late
    // expansion would shift existing scroll anchors; opening reads reveal the
    // timeline immediately and each card joins the in-flight batch read.
    if (input.prepending) {
      tasks.push(privatePrefetch);
    } else {
      void privatePrefetch;
    }
  }
  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
}

function collectEditRevisionNumbers(edit: PageMessageEdit): number[] {
  const endpoints = edit.revisions.reduce<Array<[number, number]>>((acc, item) => {
    const start = item.basedOnRevision ?? item.revision - 1;
    const prev = acc[acc.length - 1];
    if (prev && prev[1] === start) prev[1] = item.revision;
    else acc.push([start, item.revision]);
    return acc;
  }, []);
  return [...new Set(endpoints.flat().filter((rev) => rev > 0))];
}

export interface OpenBundleDiskSnapshot {
  readonly openBundle: PersistedChannelOpenBundle;
  readonly docs: readonly PageDocument[];
  readonly revisions: ReadonlyArray<{ readonly pageId: string; readonly revision: number; readonly page: PageDocument }>;
}

/**
 * Extracts a compact, revision-stamped `PersistedChannelOpenBundle` plus any
 * referenced `PageDocument`s / immutable `PageDocument` revisions from React
 * Query for durable cold-start persistence. Strictly omits sensitive private
 * connector results and mutable approval cards.
 */
export function snapshotPersistedOpenBundleFromCaches(input: {
  readonly queryClient: QueryClient;
  readonly userId: string;
  readonly spaceId: string;
  readonly channelId: string;
  readonly contentRevision: number;
  readonly tailSequence: number;
  readonly messages: readonly Pick<ChannelMessage, "messageId" | "body" | "recalledAt">[];
}): OpenBundleDiskSnapshot | null {
  const { queryClient, userId, spaceId, channelId, contentRevision, tailSequence, messages } = input;
  if (!userId || !spaceId || !channelId) return null;
  if (!Number.isSafeInteger(contentRevision) || contentRevision < 0) return null;
  if (!Number.isSafeInteger(tailSequence) || tailSequence < 0) return null;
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

  const docPageIds = new Set<string>();
  const summaryPageIds = new Set<string>();
  const revRefMap = new Map<string, { pageId: string; revision: number }>();
  const addRevRef = (pageId: string, revision: number) => {
    if (!pageId || !Number.isSafeInteger(revision) || revision < 1 || revRefMap.size >= 32) return;
    revRefMap.set(`${pageId}:${revision}`, { pageId, revision });
  };

  for (const link of linkedPages ?? []) {
    summaryPageIds.add(link.pageId);
    if (link.source !== "read" || link.anchor?.quote) docPageIds.add(link.pageId);
  }
  for (const entry of memoryCursorTrail ?? []) {
    summaryPageIds.add(entry.pageId);
    if (entry.blockId?.trim()) docPageIds.add(entry.pageId);
  }
  for (const edit of pageEdits?.edits ?? []) {
    summaryPageIds.add(edit.pageId);
    docPageIds.add(edit.pageId);
    for (const rev of collectEditRevisionNumbers(edit)) addRevRef(edit.pageId, rev);
  }
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i]!;
    if (msg.recalledAt || !msg.body || !msg.body.includes("page:")) continue;
    for (const span of messageReferenceSpans(msg.body)) {
      if (span.kind !== "page") continue;
      summaryPageIds.add(span.pageId);
      if (span.blockId?.trim()) docPageIds.add(span.pageId);
    }
  }

  const pageSummaries: Record<string, ChannelOpenBundlePageSummary> = {};
  for (const pageId of summaryPageIds) {
    const summary = queryClient.getQueryData<ChannelOpenBundlePageSummary>(
      pageReferenceSummaryQueryKey(userId, spaceId, pageId),
    );
    if (summary && isPageSummaryRecord(summary) && summary.pageId === pageId) {
      pageSummaries[pageId] = summary;
    }
  }

  const docs: PageDocument[] = [];
  const persistedDocIds: string[] = [];
  for (const pageId of docPageIds) {
    if (docs.length >= 24) break;
    const doc = queryClient.getQueryData<PageDocument>(
      xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]),
    );
    if (!doc || !isPageDocumentRecord(doc) || doc.pageId !== pageId) continue;
    docs.push(doc);
    persistedDocIds.push(pageId);
    if (doc.headRevision > 1) {
      const prevRev = doc.headRevision - 1;
      const prevDoc = queryClient.getQueryData<PageDocument>(
        xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, pageId, prevRev]),
      );
      if (prevDoc && isPageDocumentRecord(prevDoc) && prevDoc.pageId === pageId) {
        addRevRef(pageId, prevRev);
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
 * `PersistedChannelOpenBundle` + pre-read page snapshots, returning a safe
 * `ChannelOpenBundle` (or `null` when fail-closed denies admission).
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
  if (
    !gate.admitChannelMetadata
    && !gate.admitWindowSidecars
    && !gate.admitImmutableRevisions
    && !gate.admitPageDocuments
  ) {
    return null;
  }
  return {
    channelId: input.channelId,
    spaceId: input.spaceId,
    ...(gate.admitChannelMetadata && persisted.linkedPages !== undefined ? { linkedPages: persisted.linkedPages } : {}),
    ...(gate.admitChannelMetadata && persisted.memoryCursorTrail !== undefined
      ? { memoryCursorTrail: persisted.memoryCursorTrail }
      : {}),
    ...(gate.admitChannelMetadata && persisted.pageSummaries ? { pageSummaries: persisted.pageSummaries } : {}),
    ...(gate.admitChannelMetadata && persisted.evaluationTraces !== undefined
      ? { evaluationTraces: persisted.evaluationTraces }
      : {}),
    ...(gate.admitWindowSidecars && persisted.pageEdits ? { pageEdits: persisted.pageEdits } : {}),
    ...(gate.admitWindowSidecars && persisted.agentLaunches ? { agentLaunches: persisted.agentLaunches } : {}),
    ...(gate.admitPageDocuments && input.pageDocuments && Object.keys(input.pageDocuments).length > 0
      ? { pageDocuments: input.pageDocuments }
      : {}),
    ...(gate.admitImmutableRevisions && input.pageRevisions && Object.keys(input.pageRevisions).length > 0
      ? { pageRevisions: input.pageRevisions }
      : {}),
  };
}
