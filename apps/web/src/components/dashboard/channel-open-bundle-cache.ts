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
  pageEditRevisionNumbers,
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
 * streaming WebSocket updates cannot livelock an active Channel behind a skeleton.
 */
export function advanceOpeningFrameVisit(
  prev: PinnedOpeningFrameVisit,
  channelId: string | null,
  isProvisional: boolean,
  liveRequired: OpeningFrameVersionBound,
): PinnedOpeningFrameVisit {
  if (prev.channelId !== channelId) {
    return { channelId, visitId: prev.visitId + 1, wasProvisional: isProvisional, pinned: liveRequired };
  }
  const provisionalPromoted = prev.wasProvisional && !isProvisional;
  const initiallyUnresolved =
    prev.pinned.headSequence === null
    && prev.pinned.contentRevision === null
    && (liveRequired.headSequence !== null || liveRequired.contentRevision !== null);
  return provisionalPromoted || initiallyUnresolved
    ? { ...prev, wasProvisional: isProvisional, pinned: liveRequired }
    : prev;
}

const BUNDLE_SIDECAR_TTL_MS = 60_000;
const VERSIONED_BUNDLE_SIDECAR_TTL_MS = flowLayoutRetention.gcTime;
const MAX_PREFETCHED_EDIT_REVISIONS = 12;
const MAX_FALLBACK_WINDOW_PAGE_PREFETCH = 8;

const bundledPageEditsTtlMs = (contentRevision: number | undefined): number =>
  contentRevision !== undefined ? VERSIONED_BUNDLE_SIDECAR_TTL_MS : BUNDLE_SIDECAR_TTL_MS;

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

function seedPageRevisionPair(
  queryClient: QueryClient,
  identity: { userId: string },
  spaceId: string,
  pageId: string,
  revision: number,
  doc: PageDocument,
  updatedAt: number,
): void {
  const revKey = xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, pageId, revision]);
  const bodyKey = xmatrixQueryKeys.domain(identity, "page-document-revision-body", [spaceId, pageId, revision]);
  ensureFlowSeededQueryRetention(queryClient, revKey);
  queryClient.setQueryData<PageDocument>(revKey, doc, { updatedAt });
  ensureFlowSeededQueryRetention(queryClient, bodyKey);
  queryClient.setQueryData<string>(bodyKey, doc.body, { updatedAt });
}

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

interface CachedBundledPageEdits {
  readonly receivedAt: number;
  readonly messageIds: readonly string[];
  readonly spaceId: string;
  readonly edits: readonly PageMessageEdit[];
  readonly contentRevision?: number;
}

export const channelEvaluationTracesQueryKey = (userId: string, channelId: string) =>
  xmatrixQueryKeys.domain({ userId }, "channel-evaluation-traces", [channelId]);
export const channelOutlineQueryKey = (userId: string, channelId: string) =>
  xmatrixQueryKeys.domain({ userId }, "channel-outline", [channelId]);
const channelSidecarRevisionKey = (userId: string, channelId: string) =>
  ["channel-open-bundle-sidecar-revision", userId, channelId] as const;
const bundledLaunchesKey = (userId: string, channelId: string) =>
  ["channel-open-bundle-launches", userId, channelId] as const;
const bundledPageEditsKey = (userId: string, channelId: string) =>
  ["channel-open-bundle-page-edits", userId, channelId] as const;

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

/** Monotonic revision gate for channel-scoped `openBundle` sidecars. */
export function canApplyChannelOpenBundleSidecars(
  queryClient: QueryClient,
  userId: string,
  channelId: string,
  contentRevision: number | undefined,
): boolean {
  const held = queryClient.getQueryData<{ readonly contentRevision: number }>(
    channelSidecarRevisionKey(userId, channelId),
  );
  if (held === undefined) return true;
  return contentRevision !== undefined && contentRevision >= held.contentRevision;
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

const INVOCATION_MERGE_FIELDS: ReadonlyArray<
  readonly [keyof AgentInvocationQueryPage, (item: Record<string, unknown>) => string]
> = [
  ["launches", (l) => `${l.launchId}:${l.sourceMessageId}`],
  ["rejections", (r) => `${r.invocationId}:${r.sourceMessageId}:${r.sourceMention}`],
  ["continuations", (c) => `${c.runId}:${c.sourceMessageId}`],
  ["executions", (e) => `${e.sourceMessageId}:${e.executionId ?? e.instanceId ?? ""}`],
  ["stops", (s) => `${s.stopId}:${s.sourceMessageId}`],
  ["targets", (t) => `${t.id}:${t.sourceMessageId}`],
  ["launchChoices", (c) => `${c.channelId}:${c.messageId}`],
  ["asks", (a) => `${a.channelId}:${a.messageId}`],
];

function mergeInvocationPages(
  prev: AgentInvocationQueryPage | undefined,
  next: AgentInvocationQueryPage,
): AgentInvocationQueryPage {
  if (!prev) return next;
  const merged: Record<string, unknown> = { ...prev, ...next };
  for (const [field, keyOf] of INVOCATION_MERGE_FIELDS) {
    const p = prev[field] as readonly Record<string, unknown>[] | undefined;
    const n = next[field] as readonly Record<string, unknown>[] | undefined;
    if (field === "launches") merged[field] = mergeByKey(p, n, keyOf) ?? [];
    else if (p || n) merged[field] = mergeByKey(p, n, keyOf);
  }
  return merged as unknown as AgentInvocationQueryPage;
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

function forEachMessagePageSpan(
  messages: readonly Pick<ChannelMessage, "body" | "recalledAt">[],
  visit: (pageId: string, blockId: string | null | undefined) => boolean | void,
): void {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i]!;
    if (msg.recalledAt || !msg.body || !msg.body.includes("page:")) continue;
    for (const span of messageReferenceSpans(msg.body)) {
      if (span.kind !== "page") continue;
      if (visit(span.pageId, span.blockId) === false) return;
    }
  }
}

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
    if (!seedOnly || !(held && held.spaceId === spaceId && Array.isArray(held.entries))) {
      ensureFlowSeededQueryRetention(client, key);
      client.setQueryData(key, { spaceId, entries: bundle.memoryCursorTrail as PageCursorTrailEntry[] }, { updatedAt });
    }
  }
  if (Array.isArray(bundle.linkedPages)) {
    const key = xmatrixQueryKeys.domain(identity, "conversation-page-links", [spaceId, channelId]);
    if (!seedOnly || !Array.isArray(client.getQueryData<unknown>(key))) {
      ensureFlowSeededQueryRetention(client, key);
      client.setQueryData(key, bundle.linkedPages as PageLink[], { updatedAt });
    }
  }
}

function recordChannelOpenBundleSidecarRevision(
  queryClient: QueryClient,
  userId: string,
  channelId: string,
  contentRevision: number | undefined,
  updatedAt: number,
): void {
  if (contentRevision === undefined) return;
  const revKey = channelSidecarRevisionKey(userId, channelId);
  const held = queryClient.getQueryData<{ readonly contentRevision: number }>(revKey);
  if (!held || held.contentRevision < contentRevision) {
    queryClient.setQueryData(revKey, { contentRevision }, { updatedAt });
  }
}

/** Hydrates React Query caches from a `channel_open_bundle`. */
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
          (held) => (olderPageHead(held, rawDoc) ? undefined : rawDoc),
          { updatedAt: now },
        );
      }
      if (rawDoc.headRevision > 0) {
        seedPageRevisionPair(queryClient, identity, spaceId, pageId, rawDoc.headRevision, rawDoc, now);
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
      seedPageRevisionPair(queryClient, identity, spaceId, pageId, revision, rawDoc, now);
    }
  }

  if (!canApplyChannelOpenBundleSidecars(queryClient, userId, channelId, normalizedRevision)) return;
  recordChannelOpenBundleSidecarRevision(queryClient, userId, channelId, normalizedRevision, now);

  if (Array.isArray(bundle.evaluationTraces)) {
    setSidecarIfNotStale(queryClient, channelEvaluationTracesQueryKey(userId, channelId), bundle.evaluationTraces, now);
  }

  if (Array.isArray(bundle.pendingCrossSpaceReads)) {
    const mapped = bundle.pendingCrossSpaceReads.flatMap((raw) => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
      const grant = raw as {
        id?: unknown;
        spaceId?: unknown;
        ownerUserId?: unknown;
        agentName?: unknown
      };
      if (typeof grant.id !== "string" || typeof grant.spaceId !== "string" || typeof grant.ownerUserId !== "string") {
        return [];
      }
      const req = {
        grantId: grant.id,
        spaceId: grant.spaceId,
        ownerUserId: grant.ownerUserId,
        ...(typeof grant.agentName === "string" && grant.agentName ? { agentName: grant.agentName } : {}),
      };
      setSidecarIfNotStale(queryClient, ["cross-space-read-grant", userId, req.spaceId, req.grantId], raw, now);
      return [req];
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
    const freshExisting = existing && now - existing.receivedAt <= BUNDLE_SIDECAR_TTL_MS ? existing : undefined;
    const base = freshExisting && (
      normalizedRevision === undefined
      || freshExisting.contentRevision === undefined
      || normalizedRevision === freshExisting.contentRevision
    )
      ? freshExisting
      : undefined;
    queryClient.setQueryData<CachedBundledLaunches>(
      bundledLaunchesKey(userId, channelId),
      {
        receivedAt: now,
        sourceMessageIds: [...new Set([...(base?.sourceMessageIds ?? []), ...bundle.agentLaunches.sourceMessageIds])],
        page: mergeInvocationPages(base?.page, bundle.agentLaunches.page),
        ...(normalizedRevision !== undefined ? { contentRevision: normalizedRevision } : {}),
      },
      { updatedAt: now },
    );
  }

  if (bundle.pageEdits && Array.isArray(bundle.pageEdits.messageIds)) {
    const edits = Array.isArray(bundle.pageEdits.edits) ? (bundle.pageEdits.edits as PageMessageEdit[]) : [];
    const merged = seedBundledPageEdits(
      queryClient,
      userId,
      channelId,
      { spaceId: bundle.pageEdits.spaceId, messageIds: bundle.pageEdits.messageIds, edits },
      now,
      normalizedRevision,
    );
    if (merged) {
      const covered = new Set(merged.messageIds);
      const targetRevTag = normalizedRevision !== undefined ? `rev:${normalizedRevision}` : "rev:unversioned";
      const prefix = xmatrixQueryKeys.domain(identity, "page-message-edits", [channelId]);
      for (const query of queryClient.getQueryCache().findAll({ queryKey: prefix })) {
        const afterChannel = query.queryKey.slice(prefix.length).filter((v): v is string => typeof v === "string");
        const first = afterChannel[0];
        const hasRevTag = typeof first === "string" && first.startsWith("rev:");
        if (hasRevTag ? first !== targetRevTag : normalizedRevision !== undefined) continue;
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
      (held) => (olderPageHead(held, summary) ? undefined : summary),
      { updatedAt: now },
    );
    if (!accepted) continue;
    const queryKey = xmatrixQueryKeys.domain({ userId }, "page-document", [spaceId, pageId]);
    const doc = queryClient.getQueryCache().get(queryClient.defaultQueryOptions({ queryKey }).queryHash);
    if (doc && olderPageHead(accepted, doc.state.data)) doc.invalidate();
  }
}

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
  const freshExisting = existing && now >= existing.receivedAt && now - existing.receivedAt <= bundledPageEditsTtlMs(existing.contentRevision)
    ? existing
    : undefined;
  if (contentRevision === undefined && freshExisting?.contentRevision !== undefined) return undefined;
  if (
    contentRevision !== undefined
    && freshExisting?.contentRevision !== undefined
    && contentRevision < freshExisting.contentRevision
  ) {
    return undefined;
  }
  const base = freshExisting && contentRevision === freshExisting.contentRevision ? freshExisting : undefined;
  const nextEntry: CachedBundledPageEdits = {
    receivedAt: now,
    messageIds: [...new Set([...(base?.messageIds ?? []), ...pageEdits.messageIds])],
    spaceId: pageEdits.spaceId,
    edits: mergeByKey(base?.edits, pageEdits.edits, (edit) => `${edit.messageId}:${edit.pageId}`) ?? [],
    ...(contentRevision !== undefined ? { contentRevision } : {}),
  };
  if (contentRevision !== undefined) ensureFlowSeededQueryRetention(queryClient, key);
  queryClient.setQueryData<CachedBundledPageEdits>(key, nextEntry, { updatedAt: now });
  return nextEntry;
}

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
  return sourceMessageIds.every((id) => covered.has(id)) ? cached.page : undefined;
}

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
  if (!cached || cached.contentRevision !== expectedContentRevision) return undefined;
  if (now < cached.receivedAt || now - cached.receivedAt > bundledPageEditsTtlMs(expectedContentRevision)) {
    return undefined;
  }
  const covered = new Set(cached.messageIds);
  if (!messageIds.every((id) => covered.has(id))) return undefined;
  const requested = new Set(messageIds);
  return {
    edits: cached.edits.filter((edit) => requested.has(edit.messageId)),
    contentRevision: cached.contentRevision ?? null,
    receivedAt: cached.receivedAt,
  };
}

export function readBundledPageEdits(
  ...args: Parameters<typeof readBundledPageEditsEntry>
): { edits: PageMessageEdit[]; contentRevision: number | null } | undefined {
  const entry = readBundledPageEditsEntry(...args);
  return entry ? { edits: entry.edits, contentRevision: entry.contentRevision } : undefined;
}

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
    for (const rev of pageEditRevisionNumbers(edit)) {
      if (refs.size >= MAX_PREFETCHED_EDIT_REVISIONS) break;
      const refKey = `${edit.pageId}:${rev}`;
      if (refs.has(refKey)) continue;
      if (queryClient.getQueryData<PageDocument>(xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, edit.pageId, rev])) !== undefined) {
        continue;
      }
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

export function invalidateChannelOpenBundleSidecars(
  queryClient: QueryClient,
  userId: string,
  channelId: string,
): void {
  if (!userId || !channelId) return;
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

export function purgeProvisionalChannelSidecars(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string,
  spaceId?: string | null,
): void {
  purgeStaleChannelPageEdits(queryClient, userId, channelId);
  if (!userId || !channelId) return;
  const identity = { userId };
  const keys: readonly (readonly unknown[])[] = [
    channelSidecarRevisionKey(userId, channelId),
    xmatrixQueryKeys.domain(identity, "conversation-memory-cursor-trail", [channelId]),
    xmatrixQueryKeys.domain(identity, "private-connector-result", [channelId]),
    ...(spaceId
      ? [
        xmatrixQueryKeys.domain(identity, "conversation-page-links", [spaceId, channelId]),
        ["cross-space-read-grant", userId, spaceId],
      ]
      : []),
    channelOutlineQueryKey(userId, channelId),
    channelEvaluationTracesQueryKey(userId, channelId),
    ["channel-pending-cross-space-reads", userId, channelId],
    ["connector-action-approvals", userId, channelId],
  ];
  for (const queryKey of keys) queryClient.removeQueries({ queryKey });
}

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
  forEachMessagePageSpan(messages, (pageId, blockId) => {
    if (!blockId?.trim() || seen.has(pageId)) return;
    seen.add(pageId);
    const doc = queryClient.getQueryData<PageDocument>(xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]));
    const summary = queryClient.getQueryData<ChannelOpenBundlePageSummary>(pageReferenceSummaryQueryKey(userId, spaceId, pageId));
    if (!pageReferenceSnapshot(doc, summary).document) {
      missing.push(pageId);
      if (missing.length >= MAX_FALLBACK_WINDOW_PAGE_PREFETCH) return false;
    }
  });
  return missing;
}

interface WindowLayoutDepsBaseInput {
  readonly queryClient: QueryClient;
  readonly userId: string | null | undefined;
  readonly spaceId: string | null | undefined;
  readonly channelId: string;
  readonly messages: readonly ChannelMessage[];
}

export function hasMissingWindowLayoutDeps(input: WindowLayoutDepsBaseInput): boolean {
  const { queryClient, userId, spaceId, channelId, messages } = input;
  if (!userId || messages.length === 0) return false;
  return hasMissingPrivateConnectorResults(queryClient, userId, channelId, messages)
    || collectMissingEmbedPageIds(queryClient, userId, spaceId, messages).length > 0;
}

export async function hydrateMissingWindowLayoutDeps(
  input: WindowLayoutDepsBaseInput & {
    readonly token: string | null | undefined;
    readonly signal?: AbortSignal;
    readonly prepending?: boolean;
  },
): Promise<void> {
  const { queryClient, userId, spaceId, channelId, token, messages, signal, prepending } = input;
  if (!userId || !token || signal?.aborted || messages.length === 0) return;

  const identity = { userId };
  const missingEmbedPageIds = collectMissingEmbedPageIds(queryClient, userId, spaceId, messages);
  const needsPrivateResults = hasMissingPrivateConnectorResults(queryClient, userId, channelId, messages);
  if (missingEmbedPageIds.length === 0 && !needsPrivateResults) return;

  const tasks: Promise<unknown>[] = [];
  if (spaceId) {
    for (const pageId of missingEmbedPageIds) {
      const docRequest = queryClient.fetchQuery<PageDocument>({
        ...currentPageDocumentQuery(identity, spaceId, pageId, token),
        staleTime: 0,
        retry: false,
      });
      if (!prepending) {
        void docRequest.catch(() => undefined);
        continue;
      }
      tasks.push(
        docRequest
          .then(async (doc) => {
            if (!doc || doc.headRevision <= 1 || !doc.revisionInfo?.conversationIds?.includes(channelId)) return;
            const prevRev = doc.headRevision - 1;
            const prevBodyKey = xmatrixQueryKeys.domain(identity, "page-document-revision-body", [spaceId, pageId, prevRev]);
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
    if (prepending) tasks.push(privatePrefetch);
    else void privatePrefetch;
  }
  if (tasks.length > 0) await Promise.all(tasks);
}

export interface OpenBundleDiskSnapshot {
  readonly openBundle: PersistedChannelOpenBundle;
  readonly docs: readonly PageDocument[];
  readonly revisions: ReadonlyArray<{ readonly pageId: string; readonly revision: number; readonly page: PageDocument }>;
}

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
    if (pageId && Number.isSafeInteger(revision) && revision >= 1 && revRefMap.size < 32) {
      revRefMap.set(`${pageId}:${revision}`, { pageId, revision });
    }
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
    for (const rev of pageEditRevisionNumbers(edit)) addRevRef(edit.pageId, rev);
  }
  forEachMessagePageSpan(messages, (pageId, blockId) => {
    summaryPageIds.add(pageId);
    if (blockId?.trim()) docPageIds.add(pageId);
  });

  const pageSummaries: Record<string, ChannelOpenBundlePageSummary> = {};
  for (const pageId of summaryPageIds) {
    const summary = queryClient.getQueryData<ChannelOpenBundlePageSummary>(
      pageReferenceSummaryQueryKey(userId, spaceId, pageId),
    );
    if (summary && isPageSummaryRecord(summary) && summary.pageId === pageId) pageSummaries[pageId] = summary;
  }

  const docs: PageDocument[] = [];
  const persistedDocIds: string[] = [];
  for (const pageId of docPageIds) {
    if (docs.length >= 24) break;
    const doc = queryClient.getQueryData<PageDocument>(xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]));
    if (!doc || !isPageDocumentRecord(doc) || doc.pageId !== pageId) continue;
    docs.push(doc);
    persistedDocIds.push(pageId);
    if (doc.headRevision > 1) {
      const prevRev = doc.headRevision - 1;
      const prevDoc = queryClient.getQueryData<PageDocument>(
        xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, pageId, prevRev]),
      );
      if (prevDoc && isPageDocumentRecord(prevDoc) && prevDoc.pageId === pageId) addRevRef(pageId, prevRev);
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

  const hasSummaries = Object.keys(pageSummaries).length > 0;
  if (
    linkedPages === undefined
    && memoryCursorTrail === undefined
    && pageEdits === undefined
    && agentLaunches === undefined
    && evaluationTraces === undefined
    && !hasSummaries
    && persistedDocIds.length === 0
    && persistedRevRefs.length === 0
  ) {
    return null;
  }

  return {
    openBundle: {
      spaceId,
      contentRevision,
      tailSequence,
      ...(linkedPages !== undefined ? { linkedPages } : {}),
      ...(memoryCursorTrail !== undefined ? { memoryCursorTrail } : {}),
      ...(hasSummaries ? { pageSummaries } : {}),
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

/** Applies the Z3-proved `coldStartOpenBundleAdmission` gate to a persisted bundle + page snapshots. */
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
  if (!gate.admitChannelMetadata && !gate.admitWindowSidecars && !gate.admitImmutableRevisions && !gate.admitPageDocuments) {
    return null;
  }
  return {
    channelId: input.channelId,
    spaceId: input.spaceId,
    ...(gate.admitChannelMetadata && persisted.linkedPages !== undefined ? { linkedPages: persisted.linkedPages } : {}),
    ...(gate.admitChannelMetadata && persisted.memoryCursorTrail !== undefined ? { memoryCursorTrail: persisted.memoryCursorTrail } : {}),
    ...(gate.admitChannelMetadata && persisted.pageSummaries ? { pageSummaries: persisted.pageSummaries } : {}),
    ...(gate.admitChannelMetadata && persisted.evaluationTraces !== undefined ? { evaluationTraces: persisted.evaluationTraces } : {}),
    ...(gate.admitWindowSidecars && persisted.pageEdits ? { pageEdits: persisted.pageEdits } : {}),
    ...(gate.admitWindowSidecars && persisted.agentLaunches ? { agentLaunches: persisted.agentLaunches } : {}),
    ...(gate.admitPageDocuments && input.pageDocuments && Object.keys(input.pageDocuments).length > 0 ? { pageDocuments: input.pageDocuments } : {}),
    ...(gate.admitImmutableRevisions && input.pageRevisions && Object.keys(input.pageRevisions).length > 0 ? { pageRevisions: input.pageRevisions } : {}),
  };
}
