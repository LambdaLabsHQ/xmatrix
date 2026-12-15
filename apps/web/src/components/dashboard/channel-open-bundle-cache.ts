import { pageEditsScopeKey } from "./page-message-edits-hold";
import { pageReferenceSnapshot } from "./page-reference-snapshot";
import { currentPageDocumentQuery, olderPageHead, pageReferenceSummaryQueryKey } from "@/lib/pages/page-document-query";
import type { QueryClient } from "@tanstack/react-query";
import {
  messageReferenceSpans,
  type AgentInvocationQueryPage,
  type ChannelMessage,
  type ChannelOpenBundle,
  type ChannelOpenBundlePageSummary,
  type PageCursorTrailEntry,
  type PageLink,
  type PageMessageEdit,
} from "@xmatrix/protocol";
import { pageApi, type PageDocument } from "@/lib/pages/page-client";
import {
  hasMissingPrivateConnectorResults,
  prefetchChannelPrivateConnectorResults,
  PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
  privateConnectorResultQueryKey,
} from "@/lib/private-connector-result";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";

const BUNDLE_SIDECAR_TTL_MS = 60_000;

interface CachedBundledLaunches {
  readonly receivedAt: number;
  readonly sourceMessageIds: readonly string[];
  readonly page: AgentInvocationQueryPage;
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
    if (!seedOnly || client.getQueryData(key) === undefined) {
      client.setQueryData(key, { spaceId, entries: bundle.memoryCursorTrail as PageCursorTrailEntry[] }, { updatedAt });
    }
  }
  if (Array.isArray(bundle.linkedPages)) {
    const key = xmatrixQueryKeys.domain(identity, "conversation-page-links", [spaceId, channelId]);
    if (!seedOnly || client.getQueryData(key) === undefined) {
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

  if (Array.isArray(bundle.evaluationTraces)) {
    queryClient.setQueryData(
      ["channel-evaluation-traces", channelId],
      bundle.evaluationTraces,
      { updatedAt: now },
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
      queryClient.setQueryData(
        ["cross-space-read-grant", userId, request.spaceId, request.grantId],
        raw,
        { updatedAt: now },
      );
      return [request];
    });
    queryClient.setQueryData(
      ["channel-pending-cross-space-reads", userId, channelId],
      mapped,
      { updatedAt: now },
    );
  }

  if (Array.isArray(bundle.connectorActionRequests)) {
    queryClient.setQueryData(
      ["connector-action-approvals", userId, channelId],
      bundle.connectorActionRequests,
      { updatedAt: now },
    );
  }

  if (bundle.outline && Array.isArray(bundle.outline.entries)) {
    queryClient.setQueryData(
      ["channel-outline", channelId],
      bundle.outline.entries,
      { updatedAt: now },
    );
  }

  if (spaceId) seedConversationMemory(queryClient, userId, spaceId, channelId, bundle, now);

  if (bundle.pageSummaries && spaceId) {
    seedBundledPageSummaries(queryClient, userId, spaceId, bundle.pageSummaries, now);
  }

  if (bundle.pageDocuments && spaceId) {
    for (const [pageId, rawDoc] of Object.entries(bundle.pageDocuments)) {
      if (!isPageDocumentRecord(rawDoc) || rawDoc.pageId !== pageId) continue;
      if (rawDoc.revisionInfo?.revision !== undefined && rawDoc.revisionInfo.revision !== rawDoc.headRevision) continue;
      queryClient.setQueryData<PageDocument>(
        xmatrixQueryKeys.domain(identity, "page-document", [spaceId, pageId]),
        (held) => olderPageHead(held, rawDoc) ? undefined : rawDoc,
        { updatedAt: now },
      );
      if (rawDoc.headRevision > 0) {
        queryClient.setQueryData<PageDocument>(
          xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, pageId, rawDoc.headRevision]),
          rawDoc,
          { updatedAt: now },
        );
        queryClient.setQueryData<string>(
          xmatrixQueryKeys.domain(identity, "page-document-revision-body", [spaceId, pageId, rawDoc.headRevision]),
          rawDoc.body,
          { updatedAt: now },
        );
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
      queryClient.setQueryData<PageDocument>(
        xmatrixQueryKeys.domain(identity, "page-document-revision", [spaceId, pageId, revision]),
        rawDoc,
        { updatedAt: now },
      );
      queryClient.setQueryData<string>(
        xmatrixQueryKeys.domain(identity, "page-document-revision-body", [spaceId, pageId, revision]),
        rawDoc.body,
        { updatedAt: now },
      );
    }
  }

  if (bundle.privateConnectorResults) {
    for (const [messageId, state] of Object.entries(bundle.privateConnectorResults)) {
      if (!state || (state.status !== "ok" && state.status !== "unavailable")) continue;
      queryClient.setQueryData(
        privateConnectorResultQueryKey(userId, channelId, messageId),
        state,
        { updatedAt: now },
      );
    }
  }

  if (bundle.agentLaunches && Array.isArray(bundle.agentLaunches.sourceMessageIds)) {
    const existing = queryClient.getQueryData<CachedBundledLaunches>(bundledLaunchesKey(userId, channelId));
    const freshExisting = existing && now - existing.receivedAt <= BUNDLE_SIDECAR_TTL_MS ? existing : undefined;
    const mergedSourceIds = [...new Set([
      ...(freshExisting?.sourceMessageIds ?? []),
      ...bundle.agentLaunches.sourceMessageIds,
    ])];
    queryClient.setQueryData<CachedBundledLaunches>(
      bundledLaunchesKey(userId, channelId),
      {
        receivedAt: now,
        sourceMessageIds: mergedSourceIds,
        page: mergeInvocationPages(freshExisting?.page, bundle.agentLaunches.page),
      },
      { updatedAt: now },
    );
  }

  if (bundle.pageEdits && Array.isArray(bundle.pageEdits.messageIds)) {
    const edits = Array.isArray(bundle.pageEdits.edits) ? (bundle.pageEdits.edits as PageMessageEdit[]) : [];
    const normalizedRevision =
      typeof contentRevision === "number" && Number.isSafeInteger(contentRevision) && contentRevision >= 0
        ? contentRevision
        : undefined;
    seedBundledPageEdits(queryClient, userId, channelId, {
      spaceId: bundle.pageEdits.spaceId,
      messageIds: bundle.pageEdits.messageIds,
      edits,
    }, now, normalizedRevision);
    const covered = new Set(bundle.pageEdits.messageIds);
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
            edits: edits.filter((edit) => requested.has(edit.messageId)),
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
    queryClient.setQueryData<ChannelOpenBundlePageSummary>(
      pageReferenceSummaryQueryKey(userId, spaceId, pageId),
      (held) => olderPageHead(held, summary) ? undefined : summary,
      { updatedAt: now },
    );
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
): void {
  const existing = queryClient.getQueryData<CachedBundledPageEdits>(bundledPageEditsKey(userId, channelId));
  const freshExisting = existing && now - existing.receivedAt <= BUNDLE_SIDECAR_TTL_MS ? existing : undefined;
  // An unknown-version bundle must never overwrite a confirmed versioned entry.
  if (contentRevision === undefined && freshExisting?.contentRevision !== undefined) {
    return;
  }
  // Never let an older revision overwrite a newer revision's bundled page edits.
  if (
    contentRevision !== undefined
    && freshExisting?.contentRevision !== undefined
    && contentRevision < freshExisting.contentRevision
  ) {
    return;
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
  queryClient.setQueryData<CachedBundledPageEdits>(
    bundledPageEditsKey(userId, channelId),
    {
      receivedAt: now,
      messageIds: mergedMessageIds,
      spaceId: pageEdits.spaceId,
      edits: mergedEdits,
      ...(contentRevision !== undefined ? { contentRevision } : {}),
    },
    { updatedAt: now },
  );
}

/** Returns a fresh bundled `AgentInvocationQueryPage` when 100% of `sourceMessageIds` were already fetched on open/region load. */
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

/** Returns fresh bundled page edits when 100% of `messageIds` match the exact requested `contentRevision`. */
export function readBundledPageEdits(
  queryClient: QueryClient,
  userId: string | null | undefined,
  channelId: string | null | undefined,
  messageIds: readonly string[],
  expectedContentRevision?: number,
): { edits: PageMessageEdit[]; contentRevision: number | null } | undefined {
  if (!userId || !channelId || messageIds.length === 0) return undefined;
  const cached = queryClient.getQueryData<CachedBundledPageEdits>(bundledPageEditsKey(userId, channelId));
  if (!cached || Date.now() - cached.receivedAt > BUNDLE_SIDECAR_TTL_MS) return undefined;
  // Strict revision equality: neither an older (r1) nor a newer (r3) nor an
  // unknown-version bundle may satisfy a window requesting `expectedContentRevision` (r2).
  if (expectedContentRevision !== undefined) {
    if (cached.contentRevision !== expectedContentRevision) return undefined;
  } else if (cached.contentRevision !== undefined) {
    return undefined;
  }
  const covered = new Set(cached.messageIds);
  if (!messageIds.every((id) => covered.has(id))) return undefined;
  const requested = new Set(messageIds);
  return {
    edits: cached.edits.filter((edit) => requested.has(edit.messageId)),
    contentRevision: cached.contentRevision ?? null,
  };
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
    tasks.push(
      prefetchChannelPrivateConnectorResults(queryClient, {
        userId,
        token,
        channelId,
        messages,
        signal,
        timeoutMs: PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
      }).catch(() => undefined),
    );
  }
  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
}
