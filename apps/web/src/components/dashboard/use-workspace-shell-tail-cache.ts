import type { QueryClient } from "@tanstack/react-query";
import type { HistoryBook } from "./channel-history-book";
import { hasMissingPrivateConnectorResults, prefetchChannelPrivateConnectorResults } from "@/lib/private-connector-result";
import { createTailContiguity } from "./tail-contiguity";
import { createPostPaintScheduler } from "./post-paint-scheduler";
import type { SocketTransport } from "@/lib/connectivity/reconnecting-socket";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { buildProductTailCacheEntry, decideProductTailCacheAdmission, decideProvisionalTailCacheAdmission, type ProductTailCacheEntry, type ProductTailCacheMessage } from "@/lib/relay-v2/product-tail-cache";
import { ProductTailCacheStore } from "@/lib/relay-v2/product-tail-cache-store";
import { createProductTailCachePersistQueue } from "@/lib/relay-v2/product-tail-cache-persist-queue";
import { closeCachedPagePresentationStore } from "@/lib/pages/page-presentation-cache";
import { openSharedWorkspaceBroadcast, type SharedOutgoingMessage, type SharedWorkspaceBroadcastEvent, type SharedWorkspaceBroadcastHandle } from "@/lib/relay-v2/shared-workspace-broadcast";
import { channelCatalogContentRevision } from "@/lib/relay-v2/channel-content-revision";
import { applyChannelOpenBundleToCaches, buildAdmittedOpenBundleFromDisk, purgeProvisionalChannelSidecars, snapshotPersistedOpenBundleFromCaches } from "./channel-open-bundle-cache";
import { APP_CONNECTORS } from "@/lib/app-connectors";
import { parseAppMentions } from "./mention-complete";
import { mergePeerBroadcastChannel, replaceChannel } from "./workspace-admin-views";
import { browserTailCacheNamespace, readWorkingSpaceCache, sortChannels, PRODUCT_TAIL_CACHE_PERSIST_DEBOUNCE_MS, type OutgoingMessage } from "./workspace-shell-modules";
import type { ChannelMessage, ChannelSnapshot, PageDocument } from "@xmatrix/protocol";
import {
  tailComputeMaxSequence, tailFilterNewPeerOutgoingIndices, tailHasPageBundleRefs, tailPlanCandidateAdmissionAction,
  tailPlanCatalogSyncAction, tailPlanCommitHydratedGuard, tailPlanEvictCachedChannel, tailPlanOutgoingUpsertMerge,
  tailPlanPostHydrationUi, tailPlanPreAuthReset, tailPlanRender1Boot, tailPlanStaleStampInvalidations,
  tailPlanSyncStartupBoot, tailSelectSnapshotPreloadIndices, tailShouldApplyPeerSnapshotMessages,
} from "#mbt/editor_bridge_models";

type PageBundleSnapshots = { pageDocuments: Record<string, PageDocument>; pageRevisions: Record<string, PageDocument> };

function knownPageHeadsFromBundle(pageSummaries?: Record<string, { headRevision?: number }>): Record<string, number> {
  const knownHeads: Record<string, number> = {};
  for (const [pageId, summary] of Object.entries(pageSummaries ?? {})) {
    if (typeof summary?.headRevision === "number") knownHeads[pageId] = summary.headRevision;
  }
  return knownHeads;
}

function sharedToOutgoing(row: SharedOutgoingMessage): OutgoingMessage {
  return {
    clientMessageId: row.clientMessageId, channelId: row.channelId, body: row.body, attachments: [],
    appMentions: parseAppMentions(row.body, APP_CONNECTORS),
    ...(row.metadata ? { metadata: row.metadata } : {}), sentAt: row.sentAt, status: row.status,
    ...(row.error ? { error: row.error } : {}),
  };
}

function outgoingToShared(userId: string, outgoing: OutgoingMessage): SharedOutgoingMessage {
  return {
    clientMessageId: outgoing.clientMessageId, userId, channelId: outgoing.channelId, body: outgoing.body,
    ...(outgoing.metadata ? { metadata: outgoing.metadata } : {}), sentAt: outgoing.sentAt, status: outgoing.status,
    ...(outgoing.error ? { error: outgoing.error } : {}),
  };
}

function snapshotChannelForBroadcast(channel: ChannelSnapshot): ChannelSnapshot {
  const copy = { ...channel };
  copy.presence = undefined;
  return copy;
}

function applyAdmittedDiskBundle(
  queryClient: QueryClient, userId: string, entry: ProductTailCacheEntry, spaceId: string,
  catalogRevision: number, catalogHeadSeq: number, preloaded?: PageBundleSnapshots,
): boolean {
  if (!entry.openBundle) return false;
  const admitted = buildAdmittedOpenBundleFromDisk({
    userId, entryUserId: entry.userId, channelId: entry.channelId, entryChannelId: entry.channelId, spaceId,
    entryRevision: entry.appliedContentRevision, catalogRevision, entryTailSeq: entry.tailSequence, catalogHeadSeq,
    persisted: entry.openBundle, pageDocuments: preloaded?.pageDocuments, pageRevisions: preloaded?.pageRevisions,
  });
  if (!admitted) return false;
  applyChannelOpenBundleToCaches(queryClient, userId, admitted, entry.appliedContentRevision);
  return true;
}

export function hydrateSyncStartupTailIfAdmitted(input: {
  readonly mobileListFixture: unknown;
  readonly userId: string | null | undefined;
  readonly queryClient: QueryClient;
  readonly historyBook: HistoryBook;
  readonly view: string;
  readonly openingChannelId: string | null | undefined;
  readonly resolveOpeningChannelId: (catalog: ChannelSnapshot[]) => string | null;
}): { readonly selectedChannelId: string | null; readonly hydratedEntry: ProductTailCacheEntry | null } {
  const syncUserId = input.userId ?? ProductTailCacheStore.lastCatalogUserId() ?? "";
  const rawCatalog = !input.mobileListFixture && typeof window !== "undefined" && input.view === "messages" && syncUserId
    ? ProductTailCacheStore.readSyncStartupCatalog(syncUserId, readWorkingSpaceCache(syncUserId))
    : [];
  const sortedCatalog = rawCatalog.length > 0 ? sortChannels(rawCatalog) : [];
  const plan = tailPlanSyncStartupBoot(
    Boolean(input.mobileListFixture), typeof window !== "undefined", input.view, syncUserId,
    input.openingChannelId ?? "", sortedCatalog.map((r) => r.id),
    sortedCatalog.length > 0 ? (input.resolveOpeningChannelId(sortedCatalog) ?? "") : "",
  );
  if (!plan.should_run) return { selectedChannelId: null, hydratedEntry: null };
  const bootTargetId = plan.boot_target_id;
  const cachedRow = sortedCatalog.find((row) => row.id === bootTargetId);
  if (!cachedRow || input.historyBook.has(bootTargetId)) return { selectedChannelId: bootTargetId, hydratedEntry: null };
  const syncEntry = ProductTailCacheStore.readSyncStartupTail(syncUserId, bootTargetId);
  if (!syncEntry) return { selectedChannelId: bootTargetId, hydratedEntry: null };
  const provisional = decideProvisionalTailCacheAdmission(syncEntry, bootTargetId, syncUserId);
  if (provisional.decision === "purge") {
    ProductTailCacheStore.deleteSyncStartupTail(syncUserId, bootTargetId);
    return { selectedChannelId: bootTargetId, hydratedEntry: null };
  }
  applyAdmittedDiskBundle(input.queryClient, syncUserId, provisional.entry, cachedRow.spaceId, provisional.entry.appliedContentRevision, provisional.entry.tailSequence);
  return { selectedChannelId: bootTargetId, hydratedEntry: input.historyBook.hydrateProvisional(provisional) ? syncEntry : null };
}

export function useWorkspaceShellTailCache(deps: {
  user: { id: string } | null;
  token: string | undefined;
  queryClient: QueryClient;
  mobileListFixture: unknown;
  channels: ChannelSnapshot[];
  channelsRef: React.MutableRefObject<ChannelSnapshot[]>;
  getChannel?: (channelId: string) => ChannelSnapshot | undefined;
  selectedChannelId?: string | null;
  openingChannelId?: string | null;
  resolveOpeningChannelId?: (catalog: ChannelSnapshot[]) => string | null;
  initialHydratedEntry?: ProductTailCacheEntry | null;
  hasAuthoritativeCatalog: boolean;
  setChannels: (updater: ChannelSnapshot[] | ((current: ChannelSnapshot[]) => ChannelSnapshot[])) => void;
  outgoingMessagesRef: React.MutableRefObject<OutgoingMessage[]>;
  setOutgoingMessages: React.Dispatch<React.SetStateAction<OutgoingMessage[]>>;
  historyBook: HistoryBook;
  selectedChannelIdRef: React.MutableRefObject<string | null>;
  historyChannelIdRef: React.MutableRefObject<string | null>;
  relayPushConnectedRef: React.MutableRefObject<boolean>;
  relaySocketRef: React.MutableRefObject<SocketTransport | null>;
  setLoadingHistory: (value: boolean) => void;
  invalidateStaleChannelHistory: (channelId: string) => void;
  syncChannelSummaryFromHistory: (channelId: string, messages: ChannelMessage[]) => void;
  onRemoteHistoryMessages?: (channelId: string, messages: ChannelMessage[], hasOlderMessages: boolean, clientMessageId?: string) => void;
  onRemoteChannelDeleted?: (channelId: string) => void;
  onRemoteSpaceEvicted?: (spaceId: string) => void;
  onRemotePageEvicted?: (spaceId: string, pageId: string) => void;
}) {
  const {
    user, token, queryClient, mobileListFixture, channels, channelsRef, getChannel, selectedChannelId,
    hasAuthoritativeCatalog, setChannels, outgoingMessagesRef, setOutgoingMessages, historyBook,
    selectedChannelIdRef, historyChannelIdRef, relayPushConnectedRef, relaySocketRef, setLoadingHistory,
    invalidateStaleChannelHistory, syncChannelSummaryFromHistory,
  } = deps;

  const liveDepsRef = useRef(deps);
  liveDepsRef.current = deps;
  const productTailCacheStoreRef = useRef<ProductTailCacheStore | null>(null);
  const productTailCacheUserIdRef = useRef<string | null>(null);
  const productTailCacheCandidatesRef = useRef<Map<string, ProductTailCacheEntry>>(new Map());
  const productTailCachePageBundleCandidatesRef = useRef<Map<string, PageBundleSnapshots>>(new Map());
  const productTailCacheHydratedStampsRef = useRef<Map<string, { appliedContentRevision: number }>>(new Map());
  const productTailCacheGapRef = useRef<Map<string, number>>(new Map());
  const broadcastRef = useRef<SharedWorkspaceBroadcastHandle | null>(null);
  const openingChannelId = deps.openingChannelId;
  const openingChannelIdRef = useRef(openingChannelId);
  useLayoutEffect(() => { openingChannelIdRef.current = openingChannelId; }, [openingChannelId]);
  const requestedSpaceIdRef = useRef<string | null>(null);

  const lookupChannel = useCallback((channelId: string): ChannelSnapshot | undefined => (
    getChannel ? getChannel(channelId) : channelsRef.current.find((c) => c.id === channelId)
  ), [channelsRef, getChannel]);
  const lookupChannelRef = useRef(lookupChannel);
  lookupChannelRef.current = lookupChannel;

  const [cachedCatalogChannels, setCachedCatalogChannels] = useState<ChannelSnapshot[]>(() => {
    if (Boolean(mobileListFixture) || typeof window === "undefined") return [];
    const cachedUserId = user?.id ?? ProductTailCacheStore.lastCatalogUserId();
    if (!cachedUserId) return [];
    const syncRows = ProductTailCacheStore.readSyncStartupCatalog(cachedUserId, readWorkingSpaceCache(cachedUserId));
    return syncRows.length > 0 ? sortChannels(syncRows) : [];
  });
  const cachedCatalogChannelsRef = useRef(cachedCatalogChannels);
  cachedCatalogChannelsRef.current = cachedCatalogChannels;

  const seededInitialRef = useRef(false);
  if (!seededInitialRef.current && deps.initialHydratedEntry) {
    seededInitialRef.current = true;
    productTailCacheCandidatesRef.current.set(deps.initialHydratedEntry.channelId, deps.initialHydratedEntry);
  }
  const syncBootTailRef = useRef<string | null>(null);
  const render1UserId = user?.id ?? ProductTailCacheStore.lastCatalogUserId() ?? "";
  const render1Resolved = !mobileListFixture && typeof window !== "undefined" ? (deps.resolveOpeningChannelId?.(cachedCatalogChannels) ?? "") : "";
  const render1Target = selectedChannelId ?? openingChannelId ?? render1Resolved;
  const render1Plan = tailPlanRender1Boot(
    Boolean(mobileListFixture), typeof window !== "undefined", render1UserId, selectedChannelId ?? "",
    openingChannelId ?? "", render1Resolved, syncBootTailRef.current ?? "", Boolean(render1Target && historyBook.has(render1Target)),
  );
  if (render1Plan.should_check) {
    syncBootTailRef.current = render1Plan.boot_key;
    const cachedRow = cachedCatalogChannels.find((row) => row.id === render1Plan.boot_target_id);
    const syncEntry = cachedRow ? ProductTailCacheStore.readSyncStartupTail(render1UserId, render1Plan.boot_target_id) : null;
    if (cachedRow && syncEntry) {
      const provisional = decideProvisionalTailCacheAdmission(syncEntry, render1Plan.boot_target_id, render1UserId);
      if (provisional.decision === "purge") {
        ProductTailCacheStore.deleteSyncStartupTail(render1UserId, render1Plan.boot_target_id);
      } else {
        applyAdmittedDiskBundle(queryClient, render1UserId, provisional.entry, cachedRow.spaceId, provisional.entry.appliedContentRevision, provisional.entry.tailSequence);
        if (historyBook.hydrateProvisional(provisional)) productTailCacheCandidatesRef.current.set(render1Plan.boot_target_id, syncEntry);
      }
    }
  }

  const mergeCachedSpaceCatalog = useCallback((spaceId: string, rows: ChannelSnapshot[]) => {
    if (rows.length > 0) setCachedCatalogChannels((cur) => sortChannels([...cur.filter((c) => c.spaceId !== spaceId), ...rows]));
  }, []);

  const hydrateSpaceCatalog = useCallback((spaceId: string | null) => {
    requestedSpaceIdRef.current = spaceId;
    const store = spaceId ? productTailCacheStoreRef.current : null;
    if (spaceId && store) {
      void store.readSpaceCatalog(spaceId).then((rows) => {
        if (productTailCacheStoreRef.current === store && rows.length > 0) mergeCachedSpaceCatalog(spaceId, rows);
      });
    }
  }, [mergeCachedSpaceCatalog]);

  useLayoutEffect(() => {
    if (mobileListFixture) return;
    const cachedUserId = user?.id ?? ProductTailCacheStore.lastCatalogUserId();
    if (!cachedUserId) return;
    const syncRows = ProductTailCacheStore.readSyncStartupCatalog(cachedUserId, requestedSpaceIdRef.current ?? readWorkingSpaceCache(cachedUserId));
    if (syncRows.length > 0) setCachedCatalogChannels((cur) => (cur.length > 0 ? cur : sortChannels(syncRows)));
  }, [mobileListFixture, user?.id]);

  useEffect(() => {
    if (user?.id || mobileListFixture) return;
    const cachedUserId = ProductTailCacheStore.lastCatalogUserId();
    if (!cachedUserId) return;
    const targetSpaceId = requestedSpaceIdRef.current ?? readWorkingSpaceCache(cachedUserId);
    if (ProductTailCacheStore.readSyncStartupCatalog(cachedUserId, targetSpaceId).length > 0) return;
    const life = new AbortController();
    void (async () => {
      const store = await ProductTailCacheStore.open(browserTailCacheNamespace(cachedUserId));
      if (!store) return;
      const spaceRows = targetSpaceId ? await store.readSpaceCatalog(targetSpaceId) : [];
      const catalog = spaceRows.length > 0 ? spaceRows : await store.readCatalog();
      store.close();
      if (!life.signal.aborted && catalog.length > 0) setCachedCatalogChannels(sortChannels(catalog));
    })();
    return () => life.abort();
  }, [mobileListFixture, user?.id]);

  const relaySocketLive = useCallback((): boolean => (
    relayPushConnectedRef.current && relaySocketRef.current?.readyState === WebSocket.OPEN
  ), [relayPushConnectedRef, relaySocketRef]);
  const tailContiguity = useMemo(() => createTailContiguity(relaySocketLive), [relaySocketLive]);
  const [productTailCacheAdmissionInput, setProductTailCacheAdmissionInput] = useState(0);
  const [productTailCacheHydrationTick, setProductTailCacheHydrationTick] = useState(0);

  const [persistQueue] = useState(() => createProductTailCachePersistQueue({
    getStore: () => productTailCacheStoreRef.current,
    buildEntry: (channelId: string) => {
      const userId = productTailCacheUserIdRef.current;
      const channel = userId ? lookupChannelRef.current(channelId) : undefined;
      const cached = channel ? historyBook.snapshot(channelId) : undefined;
      if (!userId || !channel || !cached || cached.contentRevision === undefined) return { ready: false, entry: null };
      const tailSequence = tailComputeMaxSequence(cached.messages.map((m) => (typeof m.sequence === "number" && Number.isSafeInteger(m.sequence) ? m.sequence : 0)));
      const bundleSnapshot = channel.spaceId && tailSequence > 0
        ? snapshotPersistedOpenBundleFromCaches({ queryClient, userId, spaceId: channel.spaceId, channelId, contentRevision: cached.contentRevision, tailSequence, messages: cached.messages })
        : null;
      if (bundleSnapshot && (bundleSnapshot.docs.length > 0 || bundleSnapshot.revisions.length > 0)) {
        void productTailCacheStoreRef.current?.putPageBundleSnapshots(channel.spaceId, bundleSnapshot.docs, bundleSnapshot.revisions);
      }
      return {
        ready: true,
        entry: buildProductTailCacheEntry({
          userId, channelId, messages: cached.messages as unknown as ProductTailCacheMessage[],
          hasOlderMessages: cached.hasOlderMessages, olderPositionCursor: cached.olderPositionCursor,
          openBundle: bundleSnapshot?.openBundle, cachedAt: Date.now(), contentRevision: cached.contentRevision,
        }),
      };
    },
    debounceMs: PRODUCT_TAIL_CACHE_PERSIST_DEBOUNCE_MS,
  }));

  const scheduleProductTailCachePersist = useCallback((channelId: string) => {
    persistQueue.schedule(channelId, selectedChannelIdRef.current === channelId);
  }, [persistQueue, selectedChannelIdRef]);
  const [postPaintPersistFlush] = useState(() => createPostPaintScheduler(() => persistQueue.flushPending()));
  const holdProductTailCachePersistForSwitch = useCallback(() => {
    if (persistQueue.holdTimersForPostPaintFlush()) postPaintPersistFlush.enqueue();
  }, [persistQueue, postPaintPersistFlush]);

  useLayoutEffect(() => { holdProductTailCachePersistForSwitch(); }, [holdProductTailCachePersistForSwitch, selectedChannelId]);
  useEffect(() => () => postPaintPersistFlush.cancel(), [postPaintPersistFlush]);
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === "hidden") persistQueue.flushPending(); };
    const onHide = () => persistQueue.flushPending();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    return () => { document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pagehide", onHide); };
  }, [persistQueue]);

  const requestLiveChannelSnapshot = useCallback((channelId: string) => {
    if (!channelId || !broadcastRef.current) return;
    const requestId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `snap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    broadcastRef.current.post({ type: "snapshot-request", requestId, channelId });
  }, []);
  const broadcastChannelUpsert = useCallback((channel: ChannelSnapshot) => { broadcastRef.current?.post({ type: "channel-upsert", channel: snapshotChannelForBroadcast(channel) }); }, []);
  const broadcastChannelDelete = useCallback((channelId: string) => { broadcastRef.current?.post({ type: "channel-delete", channelId }); }, []);
  const broadcastSpaceEvict = useCallback((spaceId: string) => { broadcastRef.current?.post({ type: "space-evict", spaceId }); }, []);
  const broadcastOutgoingUpsert = useCallback((outgoing: OutgoingMessage) => {
    const userId = productTailCacheUserIdRef.current;
    if (userId) broadcastRef.current?.post({ type: "outgoing-upsert", message: outgoingToShared(userId, outgoing) });
  }, []);
  const broadcastOutgoingRemove = useCallback((channelId: string, clientMessageId: string) => { broadcastRef.current?.post({ type: "outgoing-remove", channelId, clientMessageId }); }, []);
  const broadcastHistoryMessages = useCallback((channelId: string, messages: ChannelMessage[], hasOlderMessages?: boolean, clientMessageId?: string) => {
    if (messages.length > 0) broadcastRef.current?.post({ type: "history-messages", channelId, messages, ...(hasOlderMessages !== undefined ? { hasOlderMessages } : {}), ...(clientMessageId ? { clientMessageId } : {}) });
  }, []);

  const purgeProductTailCacheChannel = useCallback((channelId?: string) => {
    const maps = [productTailCacheCandidatesRef.current, productTailCachePageBundleCandidatesRef.current, productTailCacheHydratedStampsRef.current, productTailCacheGapRef.current];
    if (channelId === undefined) { for (const m of maps) m.clear(); persistQueue.purge(); }
    else { for (const m of maps) m.delete(channelId); persistQueue.purge(channelId); }
  }, [persistQueue]);

  const evictCachedCatalogChannel = useCallback((channelId: string, spaceId?: string | null) => {
    const cached = cachedCatalogChannelsRef.current;
    const plan = tailPlanEvictCachedChannel(channelId, spaceId ?? "", cached.map((r) => r.id), cached.map((r) => r.spaceId ?? ""));
    if (!plan.valid) return;
    purgeProductTailCacheChannel(channelId);
    const resolvedSpaceId = plan.resolved_space_id || null;
    if (plan.found_in_cache) setCachedCatalogChannels((cur) => cur.filter((row) => row.id !== channelId));
    historyBook.deleteProvisional(channelId);
    purgeProvisionalChannelSidecars(queryClient, productTailCacheUserIdRef.current, channelId, resolvedSpaceId);
    void productTailCacheStoreRef.current?.deleteCatalogChannel(channelId, resolvedSpaceId);
  }, [historyBook, purgeProductTailCacheChannel, queryClient]);

  useEffect(() => {
    const prevStore = productTailCacheStoreRef.current;
    const reset = tailPlanPreAuthReset(Boolean(prevStore), productTailCacheUserIdRef.current ?? "", user?.id ?? "", ProductTailCacheStore.lastCatalogUserId() ?? "");
    if (reset.clear_store_before_close && prevStore) void prevStore.clearAll().finally(() => prevStore.close());
    else prevStore?.close();
    if (reset.close_page_store) closeCachedPagePresentationStore();
    broadcastRef.current?.close(); broadcastRef.current = null;
    productTailCacheStoreRef.current = null;
    productTailCacheCandidatesRef.current = new Map();
    productTailCachePageBundleCandidatesRef.current = new Map();
    productTailCacheHydratedStampsRef.current = new Map();
    productTailCacheGapRef.current = new Map();
    persistQueue.cancelTimers();
    if (reset.clear_cached_catalog) setCachedCatalogChannels([]);
    const userId = user?.id;
    productTailCacheUserIdRef.current = userId ?? null;
    if (!userId || mobileListFixture) return;

    const namespace = browserTailCacheNamespace(userId);
    const handleBroadcastEvent = (event: SharedWorkspaceBroadcastEvent) => {
      if (event.type === "snapshot-request") {
        const channel = lookupChannelRef.current(event.channelId);
        if (!channel) return;
        const cached = historyBook.snapshot(event.channelId);
        broadcastRef.current?.post({
          type: "snapshot-reply", targetSenderId: event.senderId, requestId: event.requestId,
          channel: snapshotChannelForBroadcast(channel), contentRevision: cached?.contentRevision ?? null,
          messages: cached?.messages ?? [], hasOlderMessages: cached?.hasOlderMessages ?? false,
          outgoing: outgoingMessagesRef.current.filter((i) => i.channelId === event.channelId).map((i) => outgoingToShared(userId, i)),
        });
      } else if (event.type === "snapshot-reply") {
        setChannels((cur) => (cur.some((i) => i.id === event.channel.id) ? mergePeerBroadcastChannel(cur, event.channel) : replaceChannel(cur, event.channel)));
        const localRev = historyBook.snapshot(event.channel.id)?.contentRevision;
        const peerRev = typeof event.contentRevision === "number" ? event.contentRevision : undefined;
        if (tailShouldApplyPeerSnapshotMessages(localRev !== undefined, localRev ?? 0, peerRev !== undefined, peerRev ?? 0, event.messages.length)) {
          liveDepsRef.current.onRemoteHistoryMessages?.(event.channel.id, event.messages, event.hasOlderMessages);
        }
        if (event.outgoing.length > 0) {
          const confirmedIds = (historyBook.get(event.channel.id)?.messages ?? []).map((m) => m.messageId);
          setOutgoingMessages((cur) => {
            const idxs = tailFilterNewPeerOutgoingIndices(event.outgoing.map((r) => r.userId), event.outgoing.map((r) => r.clientMessageId), userId, confirmedIds, cur.map((i) => i.clientMessageId));
            if (idxs.length === 0) return cur;
            const seen = new Set(cur.map((i) => i.clientMessageId));
            const additions: OutgoingMessage[] = [];
            for (const idx of idxs) {
              const row = event.outgoing[idx];
              if (row && !seen.has(row.clientMessageId)) { seen.add(row.clientMessageId); additions.push(sharedToOutgoing(row)); }
            }
            return additions.length > 0 ? [...cur, ...additions] : cur;
          });
        }
      } else if (event.type === "channel-upsert") {
        setChannels((current) => mergePeerBroadcastChannel(current, event.channel));
      } else if (event.type === "channel-delete") {
        liveDepsRef.current.onRemoteChannelDeleted?.(event.channelId);
      } else if (event.type === "space-evict") {
        liveDepsRef.current.onRemoteSpaceEvicted?.(event.spaceId);
      } else if (event.type === "page-evict") {
        liveDepsRef.current.onRemotePageEvicted?.(event.spaceId, event.pageId);
      } else if (event.type === "history-messages") {
        liveDepsRef.current.onRemoteHistoryMessages?.(event.channelId, event.messages, Boolean(event.hasOlderMessages), event.clientMessageId);
      } else if (event.type === "outgoing-upsert") {
        if (event.message.userId !== userId || historyBook.get(event.message.channelId)?.messages.some((e) => e.messageId === event.message.clientMessageId)) return;
        const nextOutgoing = sharedToOutgoing(event.message);
        setOutgoingMessages((cur) => {
          const plan = tailPlanOutgoingUpsertMerge(
            cur.map((i) => i.clientMessageId), cur.map((i) => i.status), cur.map((i) => i.error ?? ""), cur.map((i) => i.attachments.length > 0),
            nextOutgoing.clientMessageId, nextOutgoing.status, nextOutgoing.error ?? "",
          );
          if (plan.mode === "append") return [...cur, nextOutgoing];
          const existing = cur[plan.replace_index];
          const merged: OutgoingMessage = {
            ...nextOutgoing, status: plan.merged_status as OutgoingMessage["status"],
            ...(plan.has_merged_error ? { error: plan.merged_error } : {}),
            attachments: plan.keep_existing_attachments && existing ? existing.attachments : nextOutgoing.attachments,
          };
          return cur.map((item, i) => (i === plan.replace_index ? merged : item));
        });
      } else if (event.type === "outgoing-remove") {
        setOutgoingMessages((cur) => cur.filter((i) => i.clientMessageId !== event.clientMessageId));
      }
    };
    broadcastRef.current = openSharedWorkspaceBroadcast(namespace, handleBroadcastEvent);

    const life = new AbortController();
    void (async () => {
      const store = await ProductTailCacheStore.open(namespace);
      if (!store) return;
      if (life.signal.aborted) { store.close(); return; }
      productTailCacheStoreRef.current = store;
      const requestedSpaceId = requestedSpaceIdRef.current;
      const activeChannelId = openingChannelIdRef.current ?? selectedChannelIdRef.current ?? liveDepsRef.current.resolveOpeningChannelId?.(cachedCatalogChannelsRef.current) ?? null;
      const [activeEntry, cachedCatalog, requestedSpaceCatalog] = await Promise.all([
        activeChannelId ? store.read(activeChannelId) : Promise.resolve<ProductTailCacheEntry | null>(null),
        store.readCatalog(),
        requestedSpaceId ? store.readSpaceCatalog(requestedSpaceId) : Promise.resolve<ChannelSnapshot[]>([]),
      ]);
      if (life.signal.aborted) return;
      const syncAction = tailPlanCatalogSyncAction(channelsRef.current.length, liveDepsRef.current.hasAuthoritativeCatalog, Boolean(requestedSpaceId), requestedSpaceCatalog.length, cachedCatalog.length);
      if (syncAction === "put_authoritative") void store.putCatalog(channelsRef.current);
      else if (syncAction === "merge_space" && requestedSpaceId) mergeCachedSpaceCatalog(requestedSpaceId, requestedSpaceCatalog);
      else if (syncAction === "set_cached") setCachedCatalogChannels((cur) => (cur.length > 0 ? cur : sortChannels(cachedCatalog)));

      const preloadEntryPageSnapshots = async (entry: ProductTailCacheEntry) => {
        const persisted = entry.openBundle;
        if (!persisted?.spaceId || !tailHasPageBundleRefs(true, persisted.pageDocIds?.length ?? 0, persisted.pageRevisionRefs?.length ?? 0) || productTailCachePageBundleCandidatesRef.current.has(entry.channelId)) return;
        const pageSnapshots = await store.readPageBundleSnapshots(persisted.spaceId, persisted.pageDocIds ?? [], persisted.pageRevisionRefs ?? [], knownPageHeadsFromBundle(persisted.pageSummaries));
        if (!life.signal.aborted) productTailCachePageBundleCandidatesRef.current.set(entry.channelId, pageSnapshots);
      };
      if (activeEntry) {
        await preloadEntryPageSnapshots(activeEntry);
        if (life.signal.aborted) return;
        productTailCacheCandidatesRef.current.set(activeEntry.channelId, activeEntry);
        setProductTailCacheAdmissionInput((cur) => cur + 1);
      }
      const entries = await store.readAll();
      if (life.signal.aborted) return;
      const preloadIndices = tailSelectSnapshotPreloadIndices(
        entries.map((e) => e.channelId), entries.map((e) => e.cachedAt),
        entries.map((e) => !historyBook.has(e.channelId) && !productTailCachePageBundleCandidatesRef.current.has(e.channelId) && tailHasPageBundleRefs(Boolean(e.openBundle?.spaceId), e.openBundle?.pageDocIds?.length ?? 0, e.openBundle?.pageRevisionRefs?.length ?? 0)),
        selectedChannelIdRef.current ?? openingChannelIdRef.current ?? "", 6,
      );
      if (preloadIndices.length > 0) {
        await Promise.all(preloadIndices.map((idx) => preloadEntryPageSnapshots(entries[idx]!)));
        if (life.signal.aborted) return;
      }
      for (const entry of entries) if (!historyBook.has(entry.channelId)) productTailCacheCandidatesRef.current.set(entry.channelId, entry);
      if (entries.length > 0) setProductTailCacheAdmissionInput((cur) => cur + 1);
    })();
    return () => { life.abort(); persistQueue.cancelTimers(); broadcastRef.current?.close(); broadcastRef.current = null; };
  }, [user?.id, mobileListFixture, channelsRef, historyBook, historyChannelIdRef, outgoingMessagesRef, persistQueue, selectedChannelIdRef, setChannels, setOutgoingMessages, mergeCachedSpaceCatalog]);

  useEffect(() => {
    const storeRef = productTailCacheStoreRef;
    return () => { persistQueue.cancelTimers(); storeRef.current?.close(); storeRef.current = null; closeCachedPagePresentationStore(); };
  }, [persistQueue]);

  useEffect(() => {
    if (channels.length === 0 || !hasAuthoritativeCatalog) return;
    const timer = window.setTimeout(() => {
      const store = productTailCacheStoreRef.current;
      if (!store) return;
      void store.putCatalog(channels);
      const bySpace = new Map<string, ChannelSnapshot[]>();
      for (const channel of channels) {
        if (!channel.spaceId) continue;
        const list = bySpace.get(channel.spaceId);
        if (list) list.push(channel); else bySpace.set(channel.spaceId, [channel]);
      }
      for (const [spaceId, spaceRows] of bySpace) void store.putSpaceCatalog(spaceId, spaceRows);
    }, PRODUCT_TAIL_CACHE_PERSIST_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [channels, hasAuthoritativeCatalog, selectedChannelId]);

  useLayoutEffect(() => {
    const store = productTailCacheStoreRef.current;
    const userId = productTailCacheUserIdRef.current ?? user?.id ?? null;
    if (!userId) return;
    const hydratedStamps = productTailCacheHydratedStampsRef.current;
    const candidates = productTailCacheCandidatesRef.current;
    let fallbackById: Map<string, ChannelSnapshot> | null = null;
    const resolveChannel = (channelId: string): ChannelSnapshot | undefined => {
      if (channels.length === 0 && !getChannel) return undefined;
      if (getChannel) return getChannel(channelId);
      fallbackById ??= new Map(channels.map((c) => [c.id, c]));
      return fallbackById.get(channelId);
    };
    const hydratePersistedOpenBundle = (
      entry: ProductTailCacheEntry, spaceId: string, catalogRevision: number, catalogHeadSeq: number, preloaded?: PageBundleSnapshots,
    ) => {
      if (!applyAdmittedDiskBundle(queryClient, userId, entry, spaceId, catalogRevision, catalogHeadSeq, preloaded)) return;
      const persisted = entry.openBundle!;
      if (store && !preloaded && tailHasPageBundleRefs(true, persisted.pageDocIds?.length ?? 0, persisted.pageRevisionRefs?.length ?? 0)) {
        void store.readPageBundleSnapshots(spaceId, persisted.pageDocIds ?? [], persisted.pageRevisionRefs ?? [], knownPageHeadsFromBundle(persisted.pageSummaries)).then((snapshots) => {
          if (productTailCacheUserIdRef.current !== userId) return;
          if (Object.keys(snapshots.pageDocuments).length === 0 && Object.keys(snapshots.pageRevisions).length === 0) return;
          applyChannelOpenBundleToCaches(queryClient, userId, { channelId: entry.channelId, spaceId, pageDocuments: snapshots.pageDocuments, pageRevisions: snapshots.pageRevisions }, entry.appliedContentRevision);
        });
      }
    };

    let hydrated = false;
    const provisionalTargetId = selectedChannelId ?? openingChannelId ?? liveDepsRef.current.resolveOpeningChannelId?.(cachedCatalogChannels) ?? null;
    if (provisionalTargetId && !resolveChannel(provisionalTargetId) && !historyBook.has(provisionalTargetId)) {
      const cachedRow = cachedCatalogChannels.find((row) => row.id === provisionalTargetId);
      let candidate = candidates.get(provisionalTargetId);
      if (!candidate && cachedRow) {
        const syncEntry = ProductTailCacheStore.readSyncStartupTail(userId, provisionalTargetId);
        if (syncEntry) { candidates.set(provisionalTargetId, syncEntry); candidate = syncEntry; }
      }
      if (cachedRow && candidate) {
        const provisional = decideProvisionalTailCacheAdmission(candidate, provisionalTargetId, userId);
        if (provisional.decision === "purge") {
          candidates.delete(provisionalTargetId); productTailCachePageBundleCandidatesRef.current.delete(provisionalTargetId);
          ProductTailCacheStore.deleteSyncStartupTail(userId, provisionalTargetId); void store?.delete(provisionalTargetId);
        } else {
          hydratePersistedOpenBundle(provisional.entry, cachedRow.spaceId, provisional.entry.appliedContentRevision, provisional.entry.tailSequence, productTailCachePageBundleCandidatesRef.current.get(provisionalTargetId));
          if (historyBook.hydrateProvisional(provisional)) hydrated = true;
        }
      }
    }

    if (channels.length > 0 && (hydratedStamps.size > 0 || candidates.size > 0)) {
      const stampEntries = Array.from(hydratedStamps);
      for (const staleId of tailPlanStaleStampInvalidations(
        stampEntries.map(([cid]) => cid), stampEntries.map(([, s]) => s.appliedContentRevision),
        stampEntries.map(([cid]) => Boolean(resolveChannel(cid))),
        stampEntries.map(([cid]) => { const ch = resolveChannel(cid); return Boolean(ch && channelCatalogContentRevision(ch) !== undefined); }),
        stampEntries.map(([cid]) => { const ch = resolveChannel(cid); return (ch ? channelCatalogContentRevision(ch) : undefined) ?? 0; }),
      )) invalidateStaleChannelHistory(staleId);

      for (const [channelId, entry] of Array.from(candidates)) {
        const channel = resolveChannel(channelId);
        if (!channel) continue;
        const admission = decideProductTailCacheAdmission(entry, { channelId, historyHeadSequence: channel.historyHeadSequence, contentRevision: channelCatalogContentRevision(channel) }, userId);
        const existing = historyBook.get(channelId);
        const action = tailPlanCandidateAdmissionAction(admission.decision, Boolean(existing), Boolean(existing?.provisional));
        if (action === "skip_closed") continue;
        candidates.delete(channelId);
        if (action === "purge") {
          productTailCachePageBundleCandidatesRef.current.delete(channelId);
          ProductTailCacheStore.deleteSyncStartupTail(userId, channelId);
          void store?.delete(channelId);
          if (historyBook.deleteProvisional(channelId)) { purgeProvisionalChannelSidecars(queryClient, userId, channelId, channel.spaceId); hydrated = true; }
          continue;
        }
        const preloadedPageSnapshots = productTailCachePageBundleCandidatesRef.current.get(channelId);
        productTailCachePageBundleCandidatesRef.current.delete(channelId);
        if (action === "skip_non_provisional" || admission.decision !== "open") continue;
        const currentHeld = historyBook.get(channelId);
        const currentChannel = lookupChannelRef.current(channelId);
        const currentRevision = currentChannel ? channelCatalogContentRevision(currentChannel) : undefined;
        const guard = tailPlanCommitHydratedGuard(
          Boolean(currentHeld), Boolean(currentHeld?.provisional), productTailCacheUserIdRef.current ?? user?.id ?? "", userId,
          Boolean(currentChannel), currentRevision !== undefined, currentRevision ?? 0, entry.appliedContentRevision,
          typeof currentChannel?.historyHeadSequence === "number",
          typeof currentChannel?.historyHeadSequence === "number" ? currentChannel.historyHeadSequence : 0,
          admission.entry.tailSequence,
        );
        if (guard.can_commit && currentChannel) {
          if (guard.should_hydrate_bundle) hydratePersistedOpenBundle(admission.entry, currentChannel.spaceId, guard.catalog_revision, guard.catalog_head_seq, preloadedPageSnapshots);
          if (historyBook.hydrate(admission)) {
            hydratedStamps.set(channelId, { appliedContentRevision: entry.appliedContentRevision });
            productTailCacheGapRef.current.set(channelId, admission.revalidateAfterSequence);
            const messages = historyBook.messages(channelId);
            syncChannelSummaryFromHistory(channelId, messages);
            hydrated = true;
            if (token && hasMissingPrivateConnectorResults(queryClient, userId, channelId, messages)) {
              void prefetchChannelPrivateConnectorResults(queryClient, { userId, token, channelId, messages });
            }
          }
        }
      }
    }

    const currentSelectedId = selectedChannelIdRef.current ?? "";
    const uiPlan = tailPlanPostHydrationUi(
      hydrated, currentSelectedId, historyChannelIdRef.current ?? "",
      Boolean(currentSelectedId && historyBook.get(currentSelectedId)?.provisional),
      currentSelectedId ? historyBook.messages(currentSelectedId).length : 0,
    );
    if (uiPlan.clear_loading) setLoadingHistory(false);
    if (uiPlan.bump_tick) setProductTailCacheHydrationTick((cur) => cur + 1);
  }, [cachedCatalogChannels, channels, getChannel, invalidateStaleChannelHistory, historyBook, historyChannelIdRef, openingChannelId, productTailCacheAdmissionInput, queryClient, selectedChannelId, selectedChannelIdRef, setLoadingHistory, syncChannelSummaryFromHistory, token, user?.id]);

  return {
    cachedCatalogChannels, setCachedCatalogChannels, tailContiguity, productTailCacheGapRef,
    productTailCacheHydratedStampsRef, productTailCacheStoreRef, relaySocketLive,
    recordHistoryTailBase: tailContiguity.record, beginHistoryTailRead: tailContiguity.begin,
    historyTailContiguous: tailContiguity.contiguous, productTailCacheHydrationTick,
    scheduleProductTailCachePersist, holdProductTailCachePersistForSwitch, requestLiveChannelSnapshot,
    broadcastChannelUpsert, broadcastChannelDelete, broadcastSpaceEvict, broadcastOutgoingUpsert,
    broadcastOutgoingRemove, broadcastHistoryMessages, purgeProductTailCacheChannel,
    evictCachedCatalogChannel, hydrateSpaceCatalog,
  };
}
