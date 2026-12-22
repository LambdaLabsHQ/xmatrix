import type { QueryClient } from "@tanstack/react-query";
import type { HistoryBook } from "./channel-history-book";
import {
  hasMissingPrivateConnectorResults,
  prefetchChannelPrivateConnectorResults,
} from "@/lib/private-connector-result";
import { createTailContiguity } from "./tail-contiguity";
import { createPostPaintScheduler } from "./post-paint-scheduler";
import type { SocketTransport } from "@/lib/connectivity/reconnecting-socket";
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
import { channelCatalogContentRevision } from "@/lib/relay-v2/channel-content-revision";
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

type PreloadedPageSnapshots = {
  pageDocuments: Record<string, PageDocument>;
  pageRevisions: Record<string, PageDocument>;
};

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
  const copy = { ...channel };
  copy.presence = undefined;
  return copy;
}

function hasPersistedPageRefs(entry: ProductTailCacheEntry): boolean {
  const bundle = entry.openBundle;
  return Boolean(
    bundle?.spaceId
    && ((bundle.pageDocIds?.length ?? 0) > 0 || (bundle.pageRevisionRefs?.length ?? 0) > 0),
  );
}

function applyAdmittedDiskOpenBundle(input: {
  queryClient: QueryClient;
  userId: string;
  entry: ProductTailCacheEntry;
  spaceId: string;
  catalogRevision: number;
  catalogHeadSeq: number;
  preloadedPageSnapshots?: PreloadedPageSnapshots;
  store?: ProductTailCacheStore | null;
  isCurrentUser?: () => boolean;
}): void {
  const persisted = input.entry.openBundle;
  if (!persisted) return;
  const admittedBundle = buildAdmittedOpenBundleFromDisk({
    userId: input.userId,
    entryUserId: input.entry.userId,
    channelId: input.entry.channelId,
    entryChannelId: input.entry.channelId,
    spaceId: input.spaceId,
    entryRevision: input.entry.appliedContentRevision,
    catalogRevision: input.catalogRevision,
    entryTailSeq: input.entry.tailSequence,
    catalogHeadSeq: input.catalogHeadSeq,
    persisted,
    pageDocuments: input.preloadedPageSnapshots?.pageDocuments,
    pageRevisions: input.preloadedPageSnapshots?.pageRevisions,
  });
  if (!admittedBundle) return;
  applyChannelOpenBundleToCaches(
    input.queryClient,
    input.userId,
    admittedBundle,
    input.entry.appliedContentRevision,
  );
  if (input.store && !input.preloadedPageSnapshots && hasPersistedPageRefs(input.entry)) {
    void input.store
      .readPageBundleSnapshots(
        input.spaceId,
        persisted.pageDocIds ?? [],
        persisted.pageRevisionRefs ?? [],
        knownPageHeadsFromBundle(persisted.pageSummaries),
      )
      .then((snapshots) => {
        if (input.isCurrentUser && !input.isCurrentUser()) return;
        if (!Object.keys(snapshots.pageDocuments).length && !Object.keys(snapshots.pageRevisions).length) return;
        applyChannelOpenBundleToCaches(
          input.queryClient,
          input.userId,
          {
            channelId: input.entry.channelId,
            spaceId: input.spaceId,
            pageDocuments: snapshots.pageDocuments,
            pageRevisions: snapshots.pageRevisions,
          },
          input.entry.appliedContentRevision,
        );
      });
  }
}

function tryHydrateProvisionalTail(input: {
  queryClient: QueryClient;
  historyBook: HistoryBook;
  userId: string;
  channelId: string;
  spaceId: string;
  entry: ProductTailCacheEntry;
  preloadedPageSnapshots?: PreloadedPageSnapshots;
  store?: ProductTailCacheStore | null;
  isCurrentUser?: () => boolean;
  onPurge?: () => void;
}): boolean {
  const provisional = decideProvisionalTailCacheAdmission(input.entry, input.channelId, input.userId);
  if (provisional.decision === "purge") {
    ProductTailCacheStore.deleteSyncStartupTail(input.userId, input.channelId);
    input.onPurge?.();
    return false;
  }
  applyAdmittedDiskOpenBundle({
    queryClient: input.queryClient,
    userId: input.userId,
    entry: provisional.entry,
    spaceId: input.spaceId,
    catalogRevision: provisional.entry.appliedContentRevision,
    catalogHeadSeq: provisional.entry.tailSequence,
    preloadedPageSnapshots: input.preloadedPageSnapshots,
    store: input.store,
    isCurrentUser: input.isCurrentUser,
  });
  return input.historyBook.hydrateProvisional(provisional);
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
  const rawCatalog = ProductTailCacheStore.readSyncStartupCatalog(syncUserId, readWorkingSpaceCache(syncUserId));
  if (rawCatalog.length === 0) return { selectedChannelId: null, hydratedEntry: null };
  const sortedCatalog = sortChannels(rawCatalog);
  const bootTargetId =
    (input.openingChannelId && sortedCatalog.some((row) => row.id === input.openingChannelId)
      ? input.openingChannelId
      : null)
    ?? input.resolveOpeningChannelId(sortedCatalog)
    ?? null;
  const cachedRow = bootTargetId ? sortedCatalog.find((row) => row.id === bootTargetId) : undefined;
  if (!bootTargetId || !cachedRow) return { selectedChannelId: null, hydratedEntry: null };
  if (input.historyBook.has(bootTargetId)) return { selectedChannelId: bootTargetId, hydratedEntry: null };
  const syncEntry = ProductTailCacheStore.readSyncStartupTail(syncUserId, bootTargetId);
  if (!syncEntry) return { selectedChannelId: bootTargetId, hydratedEntry: null };
  const hydrated = tryHydrateProvisionalTail({
    queryClient: input.queryClient,
    historyBook: input.historyBook,
    userId: syncUserId,
    channelId: bootTargetId,
    spaceId: cachedRow.spaceId,
    entry: syncEntry,
  });
  return { selectedChannelId: bootTargetId, hydratedEntry: hydrated ? syncEntry : null };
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
    openingChannelId,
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
  } = deps;

  const lookupChannel = useCallback(
    (channelId: string): ChannelSnapshot | undefined =>
      getChannel ? getChannel(channelId) : channelsRef.current.find((c) => c.id === channelId),
    [channelsRef, getChannel],
  );
  const liveDepsRef = useRef({ deps, lookupChannel });
  liveDepsRef.current = { deps, lookupChannel };

  const productTailCacheStoreRef = useRef<ProductTailCacheStore | null>(null);
  const productTailCacheUserIdRef = useRef<string | null>(null);
  const productTailCacheCandidatesRef = useRef<Map<string, ProductTailCacheEntry>>(new Map());
  const productTailCachePageBundleCandidatesRef = useRef<Map<string, PreloadedPageSnapshots>>(new Map());
  const productTailCacheHydratedStampsRef = useRef<Map<string, { appliedContentRevision: number }>>(new Map());
  const productTailCacheGapRef = useRef<Map<string, number>>(new Map());
  const broadcastRef = useRef<SharedWorkspaceBroadcastHandle | null>(null);
  const openingChannelIdRef = useRef(openingChannelId);
  useLayoutEffect(() => {
    openingChannelIdRef.current = openingChannelId;
  }, [openingChannelId]);
  const requestedSpaceIdRef = useRef<string | null>(null);

  const [cachedCatalogChannels, setCachedCatalogChannels] = useState<ChannelSnapshot[]>(() => {
    if (Boolean(mobileListFixture) || typeof window === "undefined") return [];
    const cachedUserId = user?.id ?? ProductTailCacheStore.lastCatalogUserId();
    if (!cachedUserId) return [];
    const syncRows = ProductTailCacheStore.readSyncStartupCatalog(cachedUserId, readWorkingSpaceCache(cachedUserId));
    return syncRows.length > 0 ? sortChannels(syncRows) : [];
  });
  const cachedCatalogChannelsRef = useRef(cachedCatalogChannels);
  cachedCatalogChannelsRef.current = cachedCatalogChannels;

  // Synchronous Render-1 provisional hydration from warm-startup mirror.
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
      if (
        cachedRow
        && syncEntry
        && tryHydrateProvisionalTail({
          queryClient,
          historyBook,
          userId: syncUserId!,
          channelId: bootTargetId!,
          spaceId: cachedRow.spaceId,
          entry: syncEntry,
        })
      ) {
        productTailCacheCandidatesRef.current.set(bootTargetId!, syncEntry);
      }
    }
  }

  const mergeCachedSpaceCatalog = useCallback((spaceId: string, rows: ChannelSnapshot[]) => {
    if (rows.length === 0) return;
    setCachedCatalogChannels((current) =>
      sortChannels([...current.filter((channel) => channel.spaceId !== spaceId), ...rows]),
    );
  }, []);

  const hydrateSpaceCatalog = useCallback((spaceId: string | null) => {
    requestedSpaceIdRef.current = spaceId;
    const store = spaceId ? productTailCacheStoreRef.current : null;
    if (!spaceId || !store) return;
    void store.readSpaceCatalog(spaceId).then((rows) => {
      if (productTailCacheStoreRef.current === store && rows.length > 0) {
        mergeCachedSpaceCatalog(spaceId, rows);
      }
    });
  }, [mergeCachedSpaceCatalog]);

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

  // Read last same-device IDB catalog in parallel with native-session auth when sync mirror is empty.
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

  const relaySocketLive = useCallback(
    (): boolean => relayPushConnectedRef.current && relaySocketRef.current?.readyState === WebSocket.OPEN,
    [relayPushConnectedRef, relaySocketRef],
  );
  const tailContiguity = useMemo(() => createTailContiguity(relaySocketLive), [relaySocketLive]);
  const [productTailCacheAdmissionInput, setProductTailCacheAdmissionInput] = useState(0);
  const [productTailCacheHydrationTick, setProductTailCacheHydrationTick] = useState(0);

  const [persistQueue] = useState(() => createProductTailCachePersistQueue({
    getStore: () => productTailCacheStoreRef.current,
    buildEntry: (channelId: string) => {
      const userId = productTailCacheUserIdRef.current;
      const channel = userId ? liveDepsRef.current.lookupChannel(channelId) : undefined;
      const cached = channel ? historyBook.snapshot(channelId) : undefined;
      if (!userId || !channel || !cached || cached.contentRevision === undefined) {
        return { ready: false, entry: null };
      }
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
          contentRevision: cached.contentRevision,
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
          contentRevision: cached.contentRevision,
        }),
      };
    },
    debounceMs: PRODUCT_TAIL_CACHE_PERSIST_DEBOUNCE_MS,
  }));

  const scheduleProductTailCachePersist = useCallback(
    (channelId: string) => persistQueue.schedule(channelId, selectedChannelIdRef.current === channelId),
    [persistQueue, selectedChannelIdRef],
  );
  const [postPaintPersistFlush] = useState(() => createPostPaintScheduler(() => persistQueue.flushPending()));
  const holdProductTailCachePersistForSwitch = useCallback(() => {
    if (persistQueue.holdTimersForPostPaintFlush()) postPaintPersistFlush.enqueue();
  }, [persistQueue, postPaintPersistFlush]);

  useLayoutEffect(() => {
    holdProductTailCachePersistForSwitch();
  }, [holdProductTailCachePersistForSwitch, selectedChannelId]);

  useEffect(() => () => postPaintPersistFlush.cancel(), [postPaintPersistFlush]);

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
    broadcastRef.current?.post({ type: "channel-upsert", channel: snapshotChannelForBroadcast(channel) });
  }, []);
  const broadcastChannelDelete = useCallback((channelId: string) => {
    broadcastRef.current?.post({ type: "channel-delete", channelId });
  }, []);
  const broadcastSpaceEvict = useCallback((spaceId: string) => {
    broadcastRef.current?.post({ type: "space-evict", spaceId });
  }, []);
  const broadcastOutgoingUpsert = useCallback((outgoing: OutgoingMessage) => {
    const userId = productTailCacheUserIdRef.current;
    if (userId) broadcastRef.current?.post({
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
    const maps = [
      productTailCacheCandidatesRef.current,
      productTailCachePageBundleCandidatesRef.current,
      productTailCacheHydratedStampsRef.current,
      productTailCacheGapRef.current,
    ];
    for (const map of maps) {
      if (channelId === undefined) map.clear();
      else map.delete(channelId);
    }
    persistQueue.purge(channelId);
  }, [persistQueue]);

  const evictCachedCatalogChannel = useCallback((channelId: string, spaceId?: string | null) => {
    if (!channelId) return;
    purgeProductTailCacheChannel(channelId);
    const removedRow = cachedCatalogChannelsRef.current.find((row) => row.id === channelId);
    const resolvedSpaceId = spaceId ?? removedRow?.spaceId ?? null;
    if (removedRow) setCachedCatalogChannels((current) => current.filter((row) => row.id !== channelId));
    historyBook.deleteProvisional(channelId);
    purgeProvisionalChannelSidecars(queryClient, productTailCacheUserIdRef.current, channelId, resolvedSpaceId);
    void productTailCacheStoreRef.current?.deleteCatalogChannel(channelId, resolvedSpaceId);
  }, [historyBook, purgeProductTailCacheChannel, queryClient]);

  useEffect(() => {
    const previousStore = productTailCacheStoreRef.current;
    const previousUserId = productTailCacheUserIdRef.current;
    const nextUserId = user?.id ?? null;
    if (previousStore && previousUserId && previousUserId !== nextUserId) {
      void previousStore.clearAll().finally(() => previousStore.close());
    } else {
      previousStore?.close();
    }
    if (previousUserId !== nextUserId) closeCachedPagePresentationStore();
    broadcastRef.current?.close();
    broadcastRef.current = null;
    productTailCacheStoreRef.current = null;
    productTailCacheCandidatesRef.current = new Map();
    productTailCachePageBundleCandidatesRef.current = new Map();
    productTailCacheHydratedStampsRef.current = new Map();
    productTailCacheGapRef.current = new Map();
    persistQueue.cancelTimers();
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
      const live = liveDepsRef.current;
      switch (event.type) {
        case "snapshot-request": {
          const channel = live.lookupChannel(event.channelId);
          if (!channel) return;
          const cached = historyBook.snapshot(event.channelId);
          broadcastRef.current?.post({
            type: "snapshot-reply",
            targetSenderId: event.senderId,
            requestId: event.requestId,
            channel: snapshotChannelForBroadcast(channel),
            contentRevision: cached?.contentRevision ?? null,
            messages: cached?.messages ?? [],
            hasOlderMessages: cached?.hasOlderMessages ?? false,
            outgoing: outgoingMessagesRef.current
              .filter((item) => item.channelId === event.channelId)
              .map((item) => outgoingToShared(userId, item)),
          });
          return;
        }
        case "snapshot-reply": {
          setChannels((current) => current.some((item) => item.id === event.channel.id)
            ? mergePeerBroadcastChannel(current, event.channel)
            : replaceChannel(current, event.channel));
          const localRev = historyBook.snapshot(event.channel.id)?.contentRevision;
          const peerRev = typeof event.contentRevision === "number" ? event.contentRevision : undefined;
          const peerSnapshotStale = localRev !== undefined && (peerRev === undefined || peerRev < localRev);
          if (event.messages.length > 0 && !peerSnapshotStale) {
            live.deps.onRemoteHistoryMessages?.(event.channel.id, event.messages, event.hasOlderMessages);
          }
          if (event.outgoing.length > 0) {
            const confirmedIds = new Set((historyBook.get(event.channel.id)?.messages ?? []).map((m) => m.messageId));
            const additions = event.outgoing
              .filter((row) => row.userId === userId && !confirmedIds.has(row.clientMessageId))
              .map(sharedToOutgoing);
            if (additions.length > 0) {
              setOutgoingMessages((current) => {
                const byId = new Map(current.map((item) => [item.clientMessageId, item]));
                for (const item of additions) if (!byId.has(item.clientMessageId)) byId.set(item.clientMessageId, item);
                return [...byId.values()];
              });
            }
          }
          return;
        }
        case "channel-upsert":
          setChannels((current) => mergePeerBroadcastChannel(current, event.channel));
          return;
        case "channel-delete":
          live.deps.onRemoteChannelDeleted?.(event.channelId);
          return;
        case "space-evict":
          live.deps.onRemoteSpaceEvicted?.(event.spaceId);
          return;
        case "page-evict":
          live.deps.onRemotePageEvicted?.(event.spaceId, event.pageId);
          return;
        case "history-messages":
          live.deps.onRemoteHistoryMessages?.(
            event.channelId,
            event.messages,
            Boolean(event.hasOlderMessages),
            event.clientMessageId,
          );
          return;
        case "outgoing-upsert": {
          if (event.message.userId !== userId) return;
          if (historyBook.get(event.message.channelId)?.messages.some((e) => e.messageId === event.message.clientMessageId)) {
            return;
          }
          const nextOutgoing = sharedToOutgoing(event.message);
          const rank = (status: OutgoingMessage["status"]): number =>
            status === "failed" ? 2 : status === "unconfirmed" ? 1 : 0;
          setOutgoingMessages((current) => {
            const existing = current.find((item) => item.clientMessageId === nextOutgoing.clientMessageId);
            if (!existing) return [...current, nextOutgoing];
            const mergedStatus = rank(existing.status) > rank(nextOutgoing.status) ? existing.status : nextOutgoing.status;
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
          return;
        }
        case "outgoing-remove":
          setOutgoingMessages((current) => current.filter((item) => item.clientMessageId !== event.clientMessageId));
          return;
        default:
          return;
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
        ?? liveDepsRef.current.deps.resolveOpeningChannelId?.(cachedCatalogChannelsRef.current)
        ?? null;
      const [activeEntry, cachedCatalog, requestedSpaceCatalog] = await Promise.all([
        activeChannelId ? store.read(activeChannelId) : Promise.resolve<ProductTailCacheEntry | null>(null),
        store.readCatalog(),
        requestedSpaceId ? store.readSpaceCatalog(requestedSpaceId) : Promise.resolve<ChannelSnapshot[]>([]),
      ]);
      if (life.signal.aborted) return;
      if (channelsRef.current.length > 0 && liveDepsRef.current.deps.hasAuthoritativeCatalog) {
        void store.putCatalog(channelsRef.current);
      } else if (requestedSpaceId && requestedSpaceCatalog.length > 0) {
        mergeCachedSpaceCatalog(requestedSpaceId, requestedSpaceCatalog);
      } else if (cachedCatalog.length > 0) {
        setCachedCatalogChannels((current) => (current.length > 0 ? current : sortChannels(cachedCatalog)));
      }
      const preloadEntryPageSnapshots = async (entry: ProductTailCacheEntry) => {
        if (!hasPersistedPageRefs(entry) || productTailCachePageBundleCandidatesRef.current.has(entry.channelId)) return;
        const bundle = entry.openBundle!;
        const pageSnapshots = await store.readPageBundleSnapshots(
          bundle.spaceId,
          bundle.pageDocIds ?? [],
          bundle.pageRevisionRefs ?? [],
          knownPageHeadsFromBundle(bundle.pageSummaries),
        );
        if (!life.signal.aborted) {
          productTailCachePageBundleCandidatesRef.current.set(entry.channelId, pageSnapshots);
        }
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
        .filter((entry) =>
          !historyBook.has(entry.channelId)
          && !productTailCachePageBundleCandidatesRef.current.has(entry.channelId)
          && hasPersistedPageRefs(entry),
        )
        .sort((left, right) => {
          if (left.channelId === currentSelectedId) return -1;
          if (right.channelId === currentSelectedId) return 1;
          return right.cachedAt - left.cachedAt;
        })
        .slice(0, 6);
      if (snapshotCandidates.length > 0) {
        await Promise.all(snapshotCandidates.map(preloadEntryPageSnapshots));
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

  useEffect(() => {
    const storeRef = productTailCacheStoreRef;
    return () => {
      persistQueue.cancelTimers();
      storeRef.current?.close();
      storeRef.current = null;
      closeCachedPagePresentationStore();
    };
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
        if (list) list.push(channel);
        else bySpace.set(channel.spaceId, [channel]);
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
      fallbackById ??= new Map(channels.map((candidate) => [candidate.id, candidate]));
      return fallbackById.get(channelId);
    };
    const isCurrentUser = () => productTailCacheUserIdRef.current === userId;

    let hydrated = false;
    const provisionalTargetId = selectedChannelId
      ?? openingChannelId
      ?? liveDepsRef.current.deps.resolveOpeningChannelId?.(cachedCatalogChannels)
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
        if (
          tryHydrateProvisionalTail({
            queryClient,
            historyBook,
            userId,
            channelId: provisionalTargetId,
            spaceId: cachedRow.spaceId,
            entry: candidate,
            preloadedPageSnapshots: productTailCachePageBundleCandidatesRef.current.get(provisionalTargetId),
            store,
            isCurrentUser,
            onPurge: () => {
              candidates.delete(provisionalTargetId);
              productTailCachePageBundleCandidatesRef.current.delete(provisionalTargetId);
              void store?.delete(provisionalTargetId);
            },
          })
        ) {
          hydrated = true;
        }
      }
    }

    if (channels.length > 0 && (hydratedStamps.size > 0 || candidates.size > 0)) {
      for (const [channelId, stamp] of Array.from(hydratedStamps)) {
        const channel = resolveChannel(channelId);
        const revision = channel ? channelCatalogContentRevision(channel) : undefined;
        if (channel && revision !== undefined && revision !== stamp.appliedContentRevision) {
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
        candidates.delete(channelId);
        const preloadedPageSnapshots = productTailCachePageBundleCandidatesRef.current.get(channelId);
        productTailCachePageBundleCandidatesRef.current.delete(channelId);
        if (admission.decision === "purge") {
          ProductTailCacheStore.deleteSyncStartupTail(userId, channelId);
          void store?.delete(channelId);
          if (historyBook.deleteProvisional(channelId)) {
            purgeProvisionalChannelSidecars(queryClient, userId, channelId, channel.spaceId);
            hydrated = true;
          }
          continue;
        }
        const existing = historyBook.get(channelId);
        if (existing && !existing.provisional) continue;

        const currentChannel = liveDepsRef.current.lookupChannel(channelId);
        const activeUserId = productTailCacheUserIdRef.current ?? user?.id ?? null;
        const currentRevision = currentChannel ? channelCatalogContentRevision(currentChannel) : undefined;
        if (
          activeUserId !== userId
          || !currentChannel
          || (currentRevision !== undefined && currentRevision !== entry.appliedContentRevision)
        ) {
          continue;
        }
        if (!existing?.provisional) {
          applyAdmittedDiskOpenBundle({
            queryClient,
            userId,
            entry: admission.entry,
            spaceId: currentChannel.spaceId,
            catalogRevision: currentRevision ?? entry.appliedContentRevision,
            catalogHeadSeq: typeof currentChannel.historyHeadSequence === "number"
              ? currentChannel.historyHeadSequence
              : admission.entry.tailSequence,
            preloadedPageSnapshots,
            store,
            isCurrentUser,
          });
        }
        if (!historyBook.hydrate(admission)) continue;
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
    if (!hydrated) return;
    const currentSelectedId = selectedChannelIdRef.current;
    if (
      currentSelectedId
      && (historyChannelIdRef.current === currentSelectedId || historyBook.get(currentSelectedId)?.provisional)
      && historyBook.messages(currentSelectedId).length > 0
    ) {
      setLoadingHistory(false);
    }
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
    recordHistoryTailBase: tailContiguity.record,
    beginHistoryTailRead: tailContiguity.begin,
    historyTailContiguous: tailContiguity.contiguous,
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
