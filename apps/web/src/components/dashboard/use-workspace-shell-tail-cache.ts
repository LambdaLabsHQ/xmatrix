import type { QueryClient } from "@tanstack/react-query";
import type { HistoryBook } from "./channel-history-book";
import {
  hasMissingPrivateConnectorResults,
  prefetchChannelPrivateConnectorResults,
} from "@/lib/private-connector-result";
import { createTailContiguity } from "./tail-contiguity";
import { createPostPaintScheduler } from "./post-paint-scheduler";
import type { SocketTransport } from "@/lib/connectivity/reconnecting-socket";
// Product tail cache engine for the workspace shell (peeled by semantic
// domain from use-workspace-shell-state.ts). Owns the durable bounded-tail
// candidate store, the strict catalog-manifest admission gate, leading-edge
// throttled write-through persistence, live same-origin BroadcastChannel
// request/reply + delta sync across running views, and socket-generation
// tail-contiguity tracking.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  buildProductTailCacheEntry,
  decideProductTailCacheAdmission,
  decideProvisionalTailCacheAdmission,
  type ProductTailCacheEntry,
  type ProductTailCacheMessage,
} from "@/lib/relay-v2/product-tail-cache";
import { ProductTailCacheStore } from "@/lib/relay-v2/product-tail-cache-store";
import { createProductTailCachePersistQueue } from "@/lib/relay-v2/product-tail-cache-persist-queue";
import { closeCachedPagePresentationStore } from "@/lib/pages/page-presentation-cache";
import {
  openSharedWorkspaceBroadcast,
  type SharedOutgoingMessage,
  type SharedWorkspaceBroadcastEvent,
  type SharedWorkspaceBroadcastHandle,
} from "@/lib/relay-v2/shared-workspace-broadcast";
import {
  channelCatalogContentRevision,
} from "@/lib/relay-v2/channel-content-revision";
import {
  applyChannelOpenBundleToCaches,
  buildAdmittedOpenBundleFromDisk,
  purgeProvisionalChannelSidecars,
  snapshotPersistedOpenBundleFromCaches,
} from "./channel-open-bundle-cache";
import { APP_CONNECTORS } from "@/lib/app-connectors";
import { parseAppMentions } from "./mention-complete";
import { mergePeerBroadcastChannel, replaceChannel } from "./workspace-admin-views";
import {
  browserTailCacheNamespace,
  readWorkingSpaceCache,
  sortChannels,
  PRODUCT_TAIL_CACHE_PERSIST_DEBOUNCE_MS,
  type OutgoingMessage,
} from "./workspace-shell-modules";
import type { ChannelMessage, ChannelSnapshot, PageDocument } from "@xmatrix/protocol";

function knownPageHeadsFromBundle(pageSummaries?: Record<string, { headRevision?: number }>): Record<string, number> {
  const knownHeads: Record<string, number> = {};
  for (const [pageId, summary] of Object.entries(pageSummaries ?? {})) {
    if (typeof summary?.headRevision === "number") knownHeads[pageId] = summary.headRevision;
  }
  return knownHeads;
}

function sharedToOutgoing(row: SharedOutgoingMessage): OutgoingMessage {
  return {
    clientMessageId: row.clientMessageId,
    channelId: row.channelId,
    body: row.body,
    attachments: [],
    appMentions: parseAppMentions(row.body, APP_CONNECTORS),
    ...(row.metadata ? { metadata: row.metadata } : {}),
    sentAt: row.sentAt,
    status: row.status,
    ...(row.error ? { error: row.error } : {}),
  };
}

function outgoingToShared(userId: string, outgoing: OutgoingMessage): SharedOutgoingMessage {
  return {
    clientMessageId: outgoing.clientMessageId,
    userId,
    channelId: outgoing.channelId,
    body: outgoing.body,
    ...(outgoing.metadata ? { metadata: outgoing.metadata } : {}),
    sentAt: outgoing.sentAt,
    status: outgoing.status,
    ...(outgoing.error ? { error: outgoing.error } : {}),
  };
}

function snapshotChannelForBroadcast(channel: ChannelSnapshot): ChannelSnapshot {
  // Strip non-clonable runtime fields if any; keep the full snapshot fields.
  const copy = { ...channel };
  copy.presence = undefined;
  return copy;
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
  if (Boolean(input.mobileListFixture) || typeof window === "undefined" || input.view !== "messages") {
    return { selectedChannelId: null, hydratedEntry: null };
  }
  const syncUserId = input.userId ?? ProductTailCacheStore.lastCatalogUserId();
  if (!syncUserId) return { selectedChannelId: null, hydratedEntry: null };
  const targetSpaceId = readWorkingSpaceCache(syncUserId);
  const rawCatalog = ProductTailCacheStore.readSyncStartupCatalog(syncUserId, targetSpaceId);
  if (rawCatalog.length === 0) return { selectedChannelId: null, hydratedEntry: null };
  const sortedCatalog = sortChannels(rawCatalog);
  const bootTargetId =
    (input.openingChannelId && sortedCatalog.some((row) => row.id === input.openingChannelId)
      ? input.openingChannelId
      : null)
    ?? input.resolveOpeningChannelId(sortedCatalog)
    ?? null;
  if (!bootTargetId) return { selectedChannelId: null, hydratedEntry: null };
  const cachedRow = sortedCatalog.find((row) => row.id === bootTargetId);
  if (!cachedRow) return { selectedChannelId: null, hydratedEntry: null };
  if (input.historyBook.has(bootTargetId)) {
    return { selectedChannelId: bootTargetId, hydratedEntry: null };
  }
  const syncEntry = ProductTailCacheStore.readSyncStartupTail(syncUserId, bootTargetId);
  if (!syncEntry) return { selectedChannelId: bootTargetId, hydratedEntry: null };
  const provisional = decideProvisionalTailCacheAdmission(syncEntry, bootTargetId, syncUserId);
  if (provisional.decision === "purge") {
    ProductTailCacheStore.deleteSyncStartupTail(syncUserId, bootTargetId);
    return { selectedChannelId: bootTargetId, hydratedEntry: null };
  }
  if (provisional.entry.openBundle) {
    const admittedBundle = buildAdmittedOpenBundleFromDisk({
      userId: syncUserId,
      entryUserId: provisional.entry.userId,
      channelId: provisional.entry.channelId,
      entryChannelId: provisional.entry.channelId,
      spaceId: cachedRow.spaceId,
      entryRevision: provisional.entry.appliedContentRevision,
      catalogRevision: provisional.entry.appliedContentRevision,
      entryTailSeq: provisional.entry.tailSequence,
      catalogHeadSeq: provisional.entry.tailSequence,
      persisted: provisional.entry.openBundle,
    });
    if (admittedBundle) {
      applyChannelOpenBundleToCaches(
        input.queryClient,
        syncUserId,
        admittedBundle,
        provisional.entry.appliedContentRevision,
      );
    }
  }
  if (input.historyBook.hydrateProvisional(provisional)) {
    return { selectedChannelId: bootTargetId, hydratedEntry: syncEntry };
  }
  return { selectedChannelId: bootTargetId, hydratedEntry: null };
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
  onRemoteHistoryMessages?: (
    channelId: string,
    messages: ChannelMessage[],
    hasOlderMessages: boolean,
    clientMessageId?: string,
  ) => void;
  onRemoteChannelDeleted?: (channelId: string) => void;
  onRemoteSpaceEvicted?: (spaceId: string) => void;
  onRemotePageEvicted?: (spaceId: string, pageId: string) => void;
}) {
  const {
    user,
    token,
    queryClient,
    mobileListFixture,
    channels,
    channelsRef,
    getChannel,
    selectedChannelId,
    hasAuthoritativeCatalog,
    setChannels,
    outgoingMessagesRef,
    setOutgoingMessages,
    historyBook,
    selectedChannelIdRef,
    historyChannelIdRef,
    relayPushConnectedRef,
    relaySocketRef,
    setLoadingHistory,
    invalidateStaleChannelHistory,
    syncChannelSummaryFromHistory,
    onRemoteHistoryMessages,
    onRemoteChannelDeleted,
    onRemoteSpaceEvicted,
    onRemotePageEvicted,
  } = deps;

  const onRemoteHistoryMessagesRef = useRef(onRemoteHistoryMessages);
  onRemoteHistoryMessagesRef.current = onRemoteHistoryMessages;
  const onRemoteChannelDeletedRef = useRef(onRemoteChannelDeleted);
  onRemoteChannelDeletedRef.current = onRemoteChannelDeleted;
  const onRemoteSpaceEvictedRef = useRef(onRemoteSpaceEvicted);
  onRemoteSpaceEvictedRef.current = onRemoteSpaceEvicted;
  const onRemotePageEvictedRef = useRef(onRemotePageEvicted);
  onRemotePageEvictedRef.current = onRemotePageEvicted;
  const hasAuthoritativeCatalogRef = useRef(hasAuthoritativeCatalog);
  hasAuthoritativeCatalogRef.current = hasAuthoritativeCatalog;

  // Product tail cache (durable bounded-tail history behind the catalog's
  // per-channel content watermark). Candidates are loaded bytes that have
  // proven nothing yet; they render only after decideProductTailCacheAdmission
  // accepts them against a fresh authenticated catalog row. Stamps track what
  // an admitted channel proved so later catalogs can close the gate again
  // while the window is still made of disk bytes.
  const productTailCacheStoreRef = useRef<ProductTailCacheStore | null>(null);
  const productTailCacheUserIdRef = useRef<string | null>(null);
  const productTailCacheCandidatesRef = useRef<Map<string, ProductTailCacheEntry>>(new Map());
  const productTailCachePageBundleCandidatesRef = useRef<
    Map<string, { pageDocuments: Record<string, PageDocument>; pageRevisions: Record<string, PageDocument> }>
  >(new Map());
  const productTailCacheHydratedStampsRef = useRef<
    Map<string, { appliedContentRevision: number }>
  >(new Map());
  const productTailCacheGapRef = useRef<Map<string, number>>(new Map());
  const broadcastRef = useRef<SharedWorkspaceBroadcastHandle | null>(null);
  // An exact address is known before the catalog can select a row. It can
  // prioritize a disk read but cannot satisfy the admission check below.
  const openingChannelId = deps.openingChannelId;
  const openingChannelIdRef = useRef(openingChannelId);
  useLayoutEffect(() => {
    openingChannelIdRef.current = openingChannelId;
  }, [openingChannelId]);
  const resolveOpeningChannelIdRef = useRef(deps.resolveOpeningChannelId);
  resolveOpeningChannelIdRef.current = deps.resolveOpeningChannelId;
  const requestedSpaceIdRef = useRef<string | null>(null);

  const lookupChannel = useCallback((channelId: string): ChannelSnapshot | undefined => {
    if (getChannel) return getChannel(channelId);
    return channelsRef.current.find((candidate) => candidate.id === channelId);
  }, [channelsRef, getChannel]);
  const lookupChannelRef = useRef(lookupChannel);
  lookupChannelRef.current = lookupChannel;
  // Presentation-only cold-start & per-Space switch catalog (disk rows shown before live catalog resolves).
  // Seeded synchronously on Frame 0 so `listReached` hits immediately on mount without an extra commit.
  const [cachedCatalogChannels, setCachedCatalogChannels] = useState<ChannelSnapshot[]>(() => {
    if (Boolean(mobileListFixture) || typeof window === "undefined") return [];
    const cachedUserId = user?.id ?? ProductTailCacheStore.lastCatalogUserId();
    if (!cachedUserId) return [];
    const targetSpaceId = readWorkingSpaceCache(cachedUserId);
    const syncRows = ProductTailCacheStore.readSyncStartupCatalog(cachedUserId, targetSpaceId);
    return syncRows.length > 0 ? sortChannels(syncRows) : [];
  });
  const cachedCatalogChannelsRef = useRef(cachedCatalogChannels);
  cachedCatalogChannelsRef.current = cachedCatalogChannels;

  // Synchronous Render-1 provisional hydration from the bounded warm-startup tail
  // mirror so warm reloads mount `<MessageTimeline>` with verified messages on the
  // very first pass instead of waiting 150-300 ms for IndexedDB `open()`.
  const seededInitialRef = useRef(false);
  if (!seededInitialRef.current && deps.initialHydratedEntry) {
    seededInitialRef.current = true;
    productTailCacheCandidatesRef.current.set(deps.initialHydratedEntry.channelId, deps.initialHydratedEntry);
  }
  const syncBootTailRef = useRef<string | null>(null);
  if (!mobileListFixture && typeof window !== "undefined") {
    const syncUserId = user?.id ?? ProductTailCacheStore.lastCatalogUserId();
    const bootTargetId =
      selectedChannelId
      ?? openingChannelId
      ?? deps.resolveOpeningChannelId?.(cachedCatalogChannels)
      ?? null;
    const bootKey = syncUserId && bootTargetId ? `${syncUserId}:${bootTargetId}` : null;
    if (bootKey && syncBootTailRef.current !== bootKey && !historyBook.has(bootTargetId!)) {
      syncBootTailRef.current = bootKey;
      const cachedRow = cachedCatalogChannels.find((row) => row.id === bootTargetId);
      const syncEntry = cachedRow ? ProductTailCacheStore.readSyncStartupTail(syncUserId!, bootTargetId!) : null;
      if (cachedRow && syncEntry) {
        const provisional = decideProvisionalTailCacheAdmission(syncEntry, bootTargetId!, syncUserId!);
        if (provisional.decision === "purge") {
          ProductTailCacheStore.deleteSyncStartupTail(syncUserId!, bootTargetId!);
        } else {
          if (provisional.entry.openBundle) {
            const admittedBundle = buildAdmittedOpenBundleFromDisk({
              userId: syncUserId!,
              entryUserId: provisional.entry.userId,
              channelId: provisional.entry.channelId,
              entryChannelId: provisional.entry.channelId,
              spaceId: cachedRow.spaceId,
              entryRevision: provisional.entry.appliedContentRevision,
              catalogRevision: provisional.entry.appliedContentRevision,
              entryTailSeq: provisional.entry.tailSequence,
              catalogHeadSeq: provisional.entry.tailSequence,
              persisted: provisional.entry.openBundle,
            });
            if (admittedBundle) {
              applyChannelOpenBundleToCaches(
                queryClient,
                syncUserId!,
                admittedBundle,
                provisional.entry.appliedContentRevision,
              );
            }
          }
          if (historyBook.hydrateProvisional(provisional)) {
            productTailCacheCandidatesRef.current.set(bootTargetId!, syncEntry);
          }
        }
      }
    }
  }

  const mergeCachedSpaceCatalog = useCallback((spaceId: string, rows: ChannelSnapshot[]) => {
    if (rows.length === 0) return;
    setCachedCatalogChannels((current) => {
      const others = current.filter((channel) => channel.spaceId !== spaceId);
      return sortChannels([...others, ...rows]);
    });
  }, []);

  const hydrateSpaceCatalog = useCallback((spaceId: string | null) => {
    requestedSpaceIdRef.current = spaceId;
    if (!spaceId) return;
    const store = productTailCacheStoreRef.current;
    if (!store) return;
    void store.readSpaceCatalog(spaceId).then((rows) => {
      if (productTailCacheStoreRef.current !== store || rows.length === 0) return;
      mergeCachedSpaceCatalog(spaceId, rows);
    });
  }, [mergeCachedSpaceCatalog]);

  // Hydrate the first-screen presentation catalog synchronously before first
  // browser paint from the bounded localStorage mirror (scoped to the user's
  // last working Space), avoiding any Frame-0 skeleton flash or cross-Space
  // jump while IndexedDB and native-session auth resolve in parallel.
  useLayoutEffect(() => {
    if (mobileListFixture) return;
    const cachedUserId = user?.id ?? ProductTailCacheStore.lastCatalogUserId();
    if (!cachedUserId) return;
    const targetSpaceId = requestedSpaceIdRef.current ?? readWorkingSpaceCache(cachedUserId);
    const syncRows = ProductTailCacheStore.readSyncStartupCatalog(cachedUserId, targetSpaceId);
    if (syncRows.length > 0) {
      setCachedCatalogChannels((current) => (current.length > 0 ? current : sortChannels(syncRows)));
    }
  }, [mobileListFixture, user?.id]);

  // Read the last same-device IDB catalog in parallel with native-session auth
  // when the synchronous mirror has no entry yet (e.g. first launch after upgrade).
  // Only the inert list is rendered from this path; no token or authority is
  // inferred from the persisted user partition.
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
    relayPushConnectedRef.current &&
    relaySocketRef.current?.readyState === WebSocket.OPEN
  ), [relayPushConnectedRef, relaySocketRef]);

  // Tail contiguity for incremental (afterSequence) refreshes (tail-contiguity.ts).
  const tailContiguity = useMemo(() => createTailContiguity(relaySocketLive), [relaySocketLive]);
  const recordHistoryTailBase = tailContiguity.record;
  const beginHistoryTailRead = tailContiguity.begin;
  const historyTailContiguous = tailContiguity.contiguous;

  const [productTailCacheAdmissionInput, setProductTailCacheAdmissionInput] = useState(0);
  const [productTailCacheHydrationTick, setProductTailCacheHydrationTick] = useState(0);

  const [persistQueue] = useState(() => createProductTailCachePersistQueue({
    getStore: () => productTailCacheStoreRef.current,
    buildEntry: (channelId: string) => {
      const userId = productTailCacheUserIdRef.current;
      if (!userId) return { ready: false, entry: null };
      const channel = lookupChannelRef.current(channelId);
      const cached = historyBook.snapshot(channelId);
      if (!channel || !cached) return { ready: false, entry: null };
      const contentRevision = cached.contentRevision;
      if (contentRevision === undefined) return { ready: false, entry: null };
      let tailSequence = 0;
      for (const message of cached.messages) {
        if (typeof message.sequence === "number" && Number.isSafeInteger(message.sequence) && message.sequence > tailSequence) {
          tailSequence = message.sequence;
        }
      }
      const bundleSnapshot = channel.spaceId && tailSequence > 0
        ? snapshotPersistedOpenBundleFromCaches({
          queryClient,
          userId,
          spaceId: channel.spaceId,
          channelId,
          contentRevision,
          tailSequence,
          messages: cached.messages,
        })
        : null;
      if (bundleSnapshot && (bundleSnapshot.docs.length > 0 || bundleSnapshot.revisions.length > 0)) {
        void productTailCacheStoreRef.current?.putPageBundleSnapshots(
          channel.spaceId,
          bundleSnapshot.docs,
          bundleSnapshot.revisions,
        );
      }
      return {
        ready: true,
        entry: buildProductTailCacheEntry({
          userId,
          channelId,
          messages: cached.messages as unknown as ProductTailCacheMessage[],
          hasOlderMessages: cached.hasOlderMessages,
          olderPositionCursor: cached.olderPositionCursor,
          openBundle: bundleSnapshot?.openBundle,
          cachedAt: Date.now(),
          contentRevision,
        }),
      };
    },
    debounceMs: PRODUCT_TAIL_CACHE_PERSIST_DEBOUNCE_MS,
  }));

  // Write-through persistence for the durable tail cache: focused channel
  // flushes leading-edge immediately; background channels coalesce into one
  // multi-channel IDB transaction per debounce window, defer strictly
  // post-paint across foreground Flow switches so IDB structured-clone never
  // stalls Frame 0, and flush synchronously on tab hide or pagehide.
  const scheduleProductTailCachePersist = useCallback((channelId: string) => {
    persistQueue.schedule(channelId, selectedChannelIdRef.current === channelId);
  }, [persistQueue, selectedChannelIdRef]);

  const [postPaintPersistFlush] = useState(() => createPostPaintScheduler(() => {
    persistQueue.flushPending();
  }));

  const holdProductTailCachePersistForSwitch = useCallback(() => {
    if (persistQueue.holdTimersForPostPaintFlush()) {
      postPaintPersistFlush.enqueue();
    }
  }, [persistQueue, postPaintPersistFlush]);

  useLayoutEffect(() => {
    holdProductTailCachePersistForSwitch();
  }, [holdProductTailCachePersistForSwitch, selectedChannelId]);

  useEffect(() => () => {
    postPaintPersistFlush.cancel();
  }, [postPaintPersistFlush]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") persistQueue.flushPending();
    };
    const onPageHide = () => persistQueue.flushPending();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [persistQueue]);

  const requestLiveChannelSnapshot = useCallback((channelId: string) => {
    if (!channelId || !broadcastRef.current) return;
    const requestId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `snap-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    broadcastRef.current.post({ type: "snapshot-request", requestId, channelId });
  }, []);

  const broadcastChannelUpsert = useCallback((channel: ChannelSnapshot) => {
    broadcastRef.current?.post({
      type: "channel-upsert",
      channel: snapshotChannelForBroadcast(channel),
    });
  }, []);

  const broadcastChannelDelete = useCallback((channelId: string) => {
    broadcastRef.current?.post({ type: "channel-delete", channelId });
  }, []);

  const broadcastSpaceEvict = useCallback((spaceId: string) => {
    broadcastRef.current?.post({ type: "space-evict", spaceId });
  }, []);

  const broadcastOutgoingUpsert = useCallback((outgoing: OutgoingMessage) => {
    const userId = productTailCacheUserIdRef.current;
    if (!userId) return;
    broadcastRef.current?.post({
      type: "outgoing-upsert",
      message: outgoingToShared(userId, outgoing),
    });
  }, []);

  const broadcastOutgoingRemove = useCallback((channelId: string, clientMessageId: string) => {
    broadcastRef.current?.post({ type: "outgoing-remove", channelId, clientMessageId });
  }, []);

  const broadcastHistoryMessages = useCallback((
    channelId: string,
    messages: ChannelMessage[],
    hasOlderMessages?: boolean,
    clientMessageId?: string,
  ) => {
    if (messages.length === 0) return;
    broadcastRef.current?.post({
      type: "history-messages",
      channelId,
      messages,
      ...(hasOlderMessages !== undefined ? { hasOlderMessages } : {}),
      ...(clientMessageId ? { clientMessageId } : {}),
    });
  }, []);

  const purgeProductTailCacheChannel = useCallback((channelId?: string) => {
    if (channelId === undefined) {
      productTailCacheCandidatesRef.current.clear();
      productTailCachePageBundleCandidatesRef.current.clear();
      productTailCacheHydratedStampsRef.current.clear();
      productTailCacheGapRef.current.clear();
      persistQueue.purge();
    } else {
      productTailCacheCandidatesRef.current.delete(channelId);
      productTailCachePageBundleCandidatesRef.current.delete(channelId);
      productTailCacheHydratedStampsRef.current.delete(channelId);
      productTailCacheGapRef.current.delete(channelId);
      persistQueue.purge(channelId);
    }
  }, [persistQueue]);

  /** Fail-closed eviction for a revoked or missing cached channel (memory, provisional view, sidecars, IDB, and sync mirror). */
  const evictCachedCatalogChannel = useCallback((channelId: string, spaceId?: string | null) => {
    if (!channelId) return;
    purgeProductTailCacheChannel(channelId);
    const removedRow = cachedCatalogChannelsRef.current.find((row) => row.id === channelId);
    const resolvedSpaceId = spaceId ?? removedRow?.spaceId ?? null;
    if (removedRow) {
      setCachedCatalogChannels((current) => current.filter((row) => row.id !== channelId));
    }
    historyBook.deleteProvisional(channelId);
    purgeProvisionalChannelSidecars(queryClient, productTailCacheUserIdRef.current, channelId, resolvedSpaceId);
    void productTailCacheStoreRef.current?.deleteCatalogChannel(channelId, resolvedSpaceId);
  }, [historyBook, purgeProductTailCacheChannel, queryClient]);

  // Boot: open the per-user durable store (strictly gated behind authenticated
  // catalog admission) AND open the same-origin BroadcastChannel so running
  // views share live Hub-authenticated state immediately without touching disk rules.
  useEffect(() => {
    const previousStore = productTailCacheStoreRef.current;
    const previousUserId = productTailCacheUserIdRef.current;
    const nextUserId = user?.id ?? null;
    if (previousStore && previousUserId && previousUserId !== nextUserId) {
      void previousStore.clearAll().finally(() => previousStore.close());
    } else {
      previousStore?.close();
    }
    if (previousUserId !== nextUserId) {
      closeCachedPagePresentationStore();
    }
    broadcastRef.current?.close();
    broadcastRef.current = null;
    productTailCacheStoreRef.current = null;
    productTailCacheCandidatesRef.current = new Map();
    productTailCachePageBundleCandidatesRef.current = new Map();
    productTailCacheHydratedStampsRef.current = new Map();
    productTailCacheGapRef.current = new Map();
    persistQueue.cancelTimers();
    // A pre-auth snapshot belongs to an unopened, user-partitioned store. Hide
    // it when signing out or when auth resolves to another user, but keep it on
    // initial pre-auth boot (`previousUserId === null && nextUserId === null`)
    // and retain that account's isolated disk partition for multi-account switches.
    if (
      (previousUserId && !nextUserId)
      || (nextUserId && ProductTailCacheStore.lastCatalogUserId() !== nextUserId)
    ) {
      setCachedCatalogChannels([]);
    }
    const userId = user?.id;
    productTailCacheUserIdRef.current = userId ?? null;
    if (!userId || mobileListFixture) return;

    const namespace = browserTailCacheNamespace(userId);
    const handleBroadcastEvent = (event: SharedWorkspaceBroadcastEvent) => {
      if (event.type === "snapshot-request") {
        const channel = lookupChannelRef.current(event.channelId);
        if (!channel) return;
        const cached = historyBook.snapshot(event.channelId);
        const messages = cached?.messages ?? [];
        const hasOlderMessages = cached?.hasOlderMessages ?? false;
        const outgoing = outgoingMessagesRef.current
          .filter((item) => item.channelId === event.channelId)
          .map((item) => outgoingToShared(userId, item));
        broadcastRef.current?.post({
          type: "snapshot-reply",
          targetSenderId: event.senderId,
          requestId: event.requestId,
          channel: snapshotChannelForBroadcast(channel),
          contentRevision: cached?.contentRevision ?? null,
          messages,
          hasOlderMessages,
          outgoing,
        });
      } else if (event.type === "snapshot-reply") {
        setChannels((current) => current.some(item => item.id === event.channel.id)
          ? mergePeerBroadcastChannel(current, event.channel)
          : replaceChannel(current, event.channel));
        const localRev = historyBook.snapshot(event.channel.id)?.contentRevision;
        const peerRev = typeof event.contentRevision === "number" ? event.contentRevision : undefined;
        const peerSnapshotStale = localRev !== undefined && (peerRev === undefined || peerRev < localRev);
        if (event.messages.length > 0 && !peerSnapshotStale) {
          onRemoteHistoryMessagesRef.current?.(
            event.channel.id,
            event.messages,
            event.hasOlderMessages,
          );
        }
        if (event.outgoing.length > 0) {
          const confirmedIds = new Set(
            (historyBook.get(event.channel.id)?.messages ?? []).map((m) => m.messageId),
          );
          const additions = event.outgoing
            .filter((row) => row.userId === userId && !confirmedIds.has(row.clientMessageId))
            .map(sharedToOutgoing);
          if (additions.length > 0) {
            setOutgoingMessages((current) => {
              const byId = new Map(current.map((item) => [item.clientMessageId, item]));
              for (const item of additions) {
                if (!byId.has(item.clientMessageId)) byId.set(item.clientMessageId, item);
              }
              return [...byId.values()];
            });
          }
        }
      } else if (event.type === "channel-upsert") {
        setChannels((current) => mergePeerBroadcastChannel(current, event.channel));
      } else if (event.type === "channel-delete") {
        onRemoteChannelDeletedRef.current?.(event.channelId);
      } else if (event.type === "space-evict") {
        onRemoteSpaceEvictedRef.current?.(event.spaceId);
      } else if (event.type === "page-evict") {
        onRemotePageEvictedRef.current?.(event.spaceId, event.pageId);
      } else if (event.type === "history-messages") {
        onRemoteHistoryMessagesRef.current?.(
          event.channelId,
          event.messages,
          Boolean(event.hasOlderMessages),
          event.clientMessageId,
        );
      } else if (event.type === "outgoing-upsert") {
        if (event.message.userId !== userId) return;
        const confirmed = historyBook.get(event.message.channelId)?.messages.some(
          (entry) => entry.messageId === event.message.clientMessageId,
        );
        if (confirmed) return;
        const nextOutgoing = sharedToOutgoing(event.message);
        const rank = (status: OutgoingMessage["status"]): number =>
          status === "failed" ? 2 : status === "unconfirmed" ? 1 : 0;
        setOutgoingMessages((current) => {
          const existing = current.find((item) => item.clientMessageId === nextOutgoing.clientMessageId);
          if (!existing) return [...current, nextOutgoing];
          // Outgoing state lattice (`D3-F12`): delayed peer `pending` broadcasts never downgrade
          // local `failed`/`unconfirmed` state or wipe local attachments.
          const mergedStatus = rank(existing.status) > rank(nextOutgoing.status)
            ? existing.status
            : nextOutgoing.status;
          const mergedError = mergedStatus === existing.status && existing.error
            ? existing.error
            : (nextOutgoing.error ?? existing.error);
          const merged: OutgoingMessage = {
            ...nextOutgoing,
            status: mergedStatus,
            ...(mergedError ? { error: mergedError } : {}),
            attachments: existing.attachments.length > 0 ? existing.attachments : nextOutgoing.attachments,
          };
          return current.map((item) => (item.clientMessageId === merged.clientMessageId ? merged : item));
        });
      } else if (event.type === "outgoing-remove") {
        setOutgoingMessages((current) =>
          current.filter((item) => item.clientMessageId !== event.clientMessageId)
        );
      }
    };
    broadcastRef.current = openSharedWorkspaceBroadcast(namespace, handleBroadcastEvent);

    const life = new AbortController();
    void (async () => {
      const store = await ProductTailCacheStore.open(namespace);
      if (!store) return;
      if (life.signal.aborted) {
        store.close();
        return;
      }
      productTailCacheStoreRef.current = store;
      const requestedSpaceId = requestedSpaceIdRef.current;
      const activeChannelId = openingChannelIdRef.current
        ?? selectedChannelIdRef.current
        ?? resolveOpeningChannelIdRef.current?.(cachedCatalogChannelsRef.current)
        ?? null;
      // Fast-path: read the active channel's single IDB key + catalog first so
      // cold start paints immediately without waiting for the full 8 MB getAll().
      const [activeEntry, cachedCatalog, requestedSpaceCatalog] = await Promise.all([
        activeChannelId ? store.read(activeChannelId) : Promise.resolve<ProductTailCacheEntry | null>(null),
        store.readCatalog(),
        requestedSpaceId ? store.readSpaceCatalog(requestedSpaceId) : Promise.resolve<ChannelSnapshot[]>([]),
      ]);
      if (life.signal.aborted) return;
      if (channelsRef.current.length > 0 && hasAuthoritativeCatalogRef.current) {
        void store.putCatalog(channelsRef.current);
      } else if (requestedSpaceId && requestedSpaceCatalog.length > 0) {
        mergeCachedSpaceCatalog(requestedSpaceId, requestedSpaceCatalog);
      } else if (cachedCatalog.length > 0) {
        setCachedCatalogChannels((current) => (current.length > 0 ? current : sortChannels(cachedCatalog)));
      }
      const preloadEntryPageSnapshots = async (entry: ProductTailCacheEntry) => {
        const persistedBundle = entry.openBundle;
        if (
          !persistedBundle?.spaceId
          || ((persistedBundle.pageDocIds?.length ?? 0) === 0 && (persistedBundle.pageRevisionRefs?.length ?? 0) === 0)
        ) {
          return;
        }
        if (productTailCachePageBundleCandidatesRef.current.has(entry.channelId)) return;
        const pageSnapshots = await store.readPageBundleSnapshots(
          persistedBundle.spaceId,
          persistedBundle.pageDocIds ?? [],
          persistedBundle.pageRevisionRefs ?? [],
          knownPageHeadsFromBundle(persistedBundle.pageSummaries),
        );
        if (life.signal.aborted) return;
        productTailCachePageBundleCandidatesRef.current.set(entry.channelId, pageSnapshots);
      };
      if (activeEntry) {
        await preloadEntryPageSnapshots(activeEntry);
        if (life.signal.aborted) return;
        productTailCacheCandidatesRef.current.set(activeEntry.channelId, activeEntry);
        setProductTailCacheAdmissionInput((current) => current + 1);
      }
      const entries = await store.readAll();
      if (life.signal.aborted) return;
      const currentSelectedId = selectedChannelIdRef.current ?? openingChannelIdRef.current;
      const snapshotCandidates = entries
        .filter(
          (entry) =>
            !historyBook.has(entry.channelId)
            && !productTailCachePageBundleCandidatesRef.current.has(entry.channelId)
            && Boolean(entry.openBundle?.spaceId)
            && ((entry.openBundle?.pageDocIds?.length ?? 0) > 0 || (entry.openBundle?.pageRevisionRefs?.length ?? 0) > 0),
        )
        .sort((left, right) => {
          if (left.channelId === currentSelectedId) return -1;
          if (right.channelId === currentSelectedId) return 1;
          return right.cachedAt - left.cachedAt;
        })
        .slice(0, 6);
      if (snapshotCandidates.length > 0) {
        await Promise.all(snapshotCandidates.map((entry) => preloadEntryPageSnapshots(entry)));
        if (life.signal.aborted) return;
      }
      for (const entry of entries) {
        if (!historyBook.has(entry.channelId)) {
          productTailCacheCandidatesRef.current.set(entry.channelId, entry);
        }
      }
      if (entries.length > 0) setProductTailCacheAdmissionInput((current) => current + 1);
    })();
    return () => {
      life.abort();
      persistQueue.cancelTimers();
      broadcastRef.current?.close();
      broadcastRef.current = null;
    };
  }, [
    user?.id,
    mobileListFixture,
    channelsRef,
    historyBook,
    historyChannelIdRef,
    outgoingMessagesRef,
    persistQueue,
    selectedChannelIdRef,
    setChannels,
    setOutgoingMessages,
    mergeCachedSpaceCatalog,
  ]);

  // Close the durable store and drop any pending persist timers on true unmount
  // without interfering with account-switch clearAll() in the effect above.
  useEffect(() => {
    const storeRef = productTailCacheStoreRef;
    return () => {
      persistQueue.cancelTimers();
      storeRef.current?.close();
      storeRef.current = null;
      closeCachedPagePresentationStore();
    };
  }, [persistQueue]);

  // Keep the pre-auth list current once the Hub catalog has arrived: the next
  // cold start paints the rows this account last saw while its session is still
  // being confirmed. Never overwrite the disk catalog with a single live-synced row.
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
        if (list) list.push(channel);
        else bySpace.set(channel.spaceId, [channel]);
      }
      for (const [spaceId, spaceRows] of bySpace) {
        void store.putSpaceCatalog(spaceId, spaceRows);
      }
    }, PRODUCT_TAIL_CACHE_PERSIST_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [channels, hasAuthoritativeCatalog, selectedChannelId]);

  // Admission: every authenticated channel row re-judges both directions — loaded
  // candidates may open as soon as their channel arrives (including a resolved
  // direct-route channel before the full catalog loads), and previously admitted
  // channels still made of disk bytes must close (and durably purge) when the
  // catalog's content watermark moves past what the cached window had applied.
  // Candidates for channels absent from the current `channels` array (other
  // Spaces or later catalog pages) are kept intact rather than deleted.
  // Admission runs in `useLayoutEffect` (before `startChannelHistoryRead`'s
  // `useLayoutEffect` and before first paint) so an already-loaded IDB candidate
  // hydrates `historyBook` + `openBundle` caches synchronously the instant the
  // catalog row arrives, avoiding a redundant full `POST /api/channels/open`
  // or Frame-0 skeleton flash on cold-start reloads.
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
      fallbackById ??= new Map(channels.map((candidate) => [candidate.id, candidate]));
      return fallbackById.get(channelId);
    };
    const hydratePersistedOpenBundle = (
      entry: ProductTailCacheEntry,
      spaceId: string,
      catalogRevision: number,
      catalogHeadSeq: number,
      preloadedPageSnapshots?: { pageDocuments: Record<string, PageDocument>; pageRevisions: Record<string, PageDocument> },
    ) => {
      const persistedBundle = entry.openBundle;
      if (!persistedBundle) return;
      const admittedBundle = buildAdmittedOpenBundleFromDisk({
        userId,
        entryUserId: entry.userId,
        channelId: entry.channelId,
        entryChannelId: entry.channelId,
        spaceId,
        entryRevision: entry.appliedContentRevision,
        catalogRevision,
        entryTailSeq: entry.tailSequence,
        catalogHeadSeq,
        persisted: persistedBundle,
        pageDocuments: preloadedPageSnapshots?.pageDocuments,
        pageRevisions: preloadedPageSnapshots?.pageRevisions,
      });
      if (!admittedBundle) return;
      applyChannelOpenBundleToCaches(queryClient, userId, admittedBundle, entry.appliedContentRevision);
      if (
        store
        && !preloadedPageSnapshots
        && ((persistedBundle.pageDocIds?.length ?? 0) > 0 || (persistedBundle.pageRevisionRefs?.length ?? 0) > 0)
      ) {
        void store.readPageBundleSnapshots(
          spaceId,
          persistedBundle.pageDocIds ?? [],
          persistedBundle.pageRevisionRefs ?? [],
          knownPageHeadsFromBundle(persistedBundle.pageSummaries),
        ).then((snapshots) => {
          if (productTailCacheUserIdRef.current !== userId) return;
          if (
            Object.keys(snapshots.pageDocuments).length === 0
            && Object.keys(snapshots.pageRevisions).length === 0
          ) {
            return;
          }
          applyChannelOpenBundleToCaches(
            queryClient,
            userId,
            {
              channelId: entry.channelId,
              spaceId,
              pageDocuments: snapshots.pageDocuments,
              pageRevisions: snapshots.pageRevisions,
            },
            entry.appliedContentRevision,
          );
        });
      }
    };

    let hydrated = false;
    // Presentation-only optimistic hydration (P0#1 exception): while the Hub
    // catalog has not yet confirmed the active cached channel, render its local
    // IDB snapshot + openBundle in read-only mode so warm opens paint in ms.
    // Keep the candidate in `candidates` so authoritative admission immediately
    // promotes (on match) or purges + withdraws (on drift) once Hub responds.
    const provisionalTargetId = selectedChannelId
      ?? openingChannelId
      ?? resolveOpeningChannelIdRef.current?.(cachedCatalogChannels)
      ?? null;
    if (provisionalTargetId && !resolveChannel(provisionalTargetId) && !historyBook.has(provisionalTargetId)) {
      const cachedRow = cachedCatalogChannels.find((row) => row.id === provisionalTargetId);
      let candidate = candidates.get(provisionalTargetId);
      if (!candidate && cachedRow) {
        const syncEntry = ProductTailCacheStore.readSyncStartupTail(userId, provisionalTargetId);
        if (syncEntry) {
          candidates.set(provisionalTargetId, syncEntry);
          candidate = syncEntry;
        }
      }
      if (cachedRow && candidate) {
        const provisional = decideProvisionalTailCacheAdmission(candidate, provisionalTargetId, userId);
        if (provisional.decision === "purge") {
          productTailCacheCandidatesRef.current.delete(provisionalTargetId);
          productTailCachePageBundleCandidatesRef.current.delete(provisionalTargetId);
          ProductTailCacheStore.deleteSyncStartupTail(userId, provisionalTargetId);
          void store?.delete(provisionalTargetId);
        } else {
          const preloaded = productTailCachePageBundleCandidatesRef.current.get(provisionalTargetId);
          hydratePersistedOpenBundle(
            provisional.entry,
            cachedRow.spaceId,
            provisional.entry.appliedContentRevision,
            provisional.entry.tailSequence,
            preloaded,
          );
          if (historyBook.hydrateProvisional(provisional)) {
            hydrated = true;
          }
        }
      }
    }

    if (channels.length > 0 && (hydratedStamps.size > 0 || candidates.size > 0)) {
      for (const [channelId, stamp] of Array.from(hydratedStamps)) {
        const channel = resolveChannel(channelId);
        const revision = channel ? channelCatalogContentRevision(channel) : undefined;
        if (
          channel &&
          revision !== undefined &&
          revision !== stamp.appliedContentRevision
        ) {
          invalidateStaleChannelHistory(channelId);
        }
      }
      for (const [channelId, entry] of Array.from(candidates)) {
        const channel = resolveChannel(channelId);
        if (!channel) continue;
        const admission = decideProductTailCacheAdmission(
          entry,
          {
            channelId,
            historyHeadSequence: channel.historyHeadSequence,
            contentRevision: channelCatalogContentRevision(channel),
          },
          userId,
        );
        if (admission.decision === "closed") continue;
        productTailCacheCandidatesRef.current.delete(channelId);
        if (admission.decision === "purge") {
          productTailCachePageBundleCandidatesRef.current.delete(channelId);
          ProductTailCacheStore.deleteSyncStartupTail(userId, channelId);
          void store?.delete(channelId);
          if (historyBook.deleteProvisional(channelId)) {
            purgeProvisionalChannelSidecars(queryClient, userId, channelId, channel.spaceId);
            hydrated = true;
          }
          continue;
        }
        const existing = historyBook.get(channelId);
        if (existing && !existing.provisional) {
          productTailCachePageBundleCandidatesRef.current.delete(channelId);
          continue;
        }
        const preloadedPageSnapshots = productTailCachePageBundleCandidatesRef.current.get(channelId);
        productTailCachePageBundleCandidatesRef.current.delete(channelId);
        const commitHydrated = () => {
          const currentHeld = historyBook.get(channelId);
          const activeUserId = productTailCacheUserIdRef.current ?? user?.id ?? null;
          if ((currentHeld && !currentHeld.provisional) || activeUserId !== userId) return false;
          const currentChannel = lookupChannelRef.current(channelId);
          const currentRevision = currentChannel ? channelCatalogContentRevision(currentChannel) : undefined;
          if (!currentChannel || (currentRevision !== undefined && currentRevision !== entry.appliedContentRevision)) {
            return false;
          }
          const catalogRevision = currentRevision ?? entry.appliedContentRevision;
          const catalogHeadSeq = typeof currentChannel.historyHeadSequence === "number"
            ? currentChannel.historyHeadSequence
            : admission.entry.tailSequence;
          if (!currentHeld?.provisional) {
            hydratePersistedOpenBundle(
              admission.entry,
              currentChannel.spaceId,
              catalogRevision,
              catalogHeadSeq,
              preloadedPageSnapshots,
            );
          }
          // Preserve persisted authoritative `olderPositionCursor` and exact
          // `historyHeadSequence` when the disk entry was not budget-trimmed,
          // avoiding a second serial position-order history fetch or stale-head hold.
          if (!historyBook.hydrate(admission)) return false;
          productTailCacheHydratedStampsRef.current.set(channelId, {
            appliedContentRevision: entry.appliedContentRevision,
          });
          // Appends never move the watermark, so an admitted window always
          // revalidates its tail with one afterSequence fetch (empty when fresh).
          productTailCacheGapRef.current.set(channelId, admission.revalidateAfterSequence);
          return true;
        };
        if (commitHydrated()) {
          const messages = historyBook.messages(channelId);
          syncChannelSummaryFromHistory(channelId, messages);
          hydrated = true;
          if (token && hasMissingPrivateConnectorResults(queryClient, userId, channelId, messages)) {
            void prefetchChannelPrivateConnectorResults(queryClient, {
              userId, token, channelId, messages,
            });
          }
        }
      }
    }
    if (!hydrated) return;
    const currentSelectedId = selectedChannelIdRef.current;
    if (currentSelectedId && (historyChannelIdRef.current === currentSelectedId || historyBook.get(currentSelectedId)?.provisional) &&
        historyBook.messages(currentSelectedId).length > 0) setLoadingHistory(false);
    setProductTailCacheHydrationTick((current) => current + 1);
  }, [
    cachedCatalogChannels,
    channels,
    getChannel,
    invalidateStaleChannelHistory,
    historyBook,
    historyChannelIdRef,
    openingChannelId,
    productTailCacheAdmissionInput,
    queryClient,
    selectedChannelId,
    selectedChannelIdRef,
    setLoadingHistory,
    syncChannelSummaryFromHistory,
    token,
    user?.id,
  ]);

  return {
    cachedCatalogChannels,
    setCachedCatalogChannels,
    tailContiguity,
    productTailCacheGapRef,
    productTailCacheHydratedStampsRef,
    productTailCacheStoreRef,
    relaySocketLive,
    recordHistoryTailBase,
    beginHistoryTailRead,
    historyTailContiguous,
    productTailCacheHydrationTick,
    scheduleProductTailCachePersist,
    holdProductTailCachePersistForSwitch,
    requestLiveChannelSnapshot,
    broadcastChannelUpsert,
    broadcastChannelDelete,
    broadcastSpaceEvict,
    broadcastOutgoingUpsert,
    broadcastOutgoingRemove,
    broadcastHistoryMessages,
    purgeProductTailCacheChannel,
    evictCachedCatalogChannel,
    hydrateSpaceCatalog,
  };
}
