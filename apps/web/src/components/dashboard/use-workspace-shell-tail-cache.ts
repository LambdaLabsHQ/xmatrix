import type { QueryClient } from "@tanstack/react-query";
import type { HistoryBook } from "./channel-history-book";
import {
  hasMissingPrivateConnectorResults,
  prefetchChannelPrivateConnectorResults,
} from "@/lib/private-connector-result";
import { createTailContiguity } from "./tail-contiguity";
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
  clearChannelContentRevision,
  latestChannelContentRevision,
  noteChannelContentRevision,
} from "@/lib/relay-v2/channel-content-revision";
import {
  applyChannelOpenBundleToCaches,
  buildAdmittedOpenBundleFromDisk,
  snapshotPersistedOpenBundleFromCaches,
} from "./channel-open-bundle-cache";
import { APP_CONNECTORS } from "@/lib/app-connectors";
import { parseAppMentions } from "./mention-complete";
import { replaceChannel } from "./workspace-admin-views";
import {
  browserTailCacheNamespace,
  readWorkingSpaceCache,
  sortChannels,
  PRODUCT_TAIL_CACHE_PERSIST_DEBOUNCE_MS,
  type OutgoingMessage,
} from "./workspace-shell-modules";
import type { ChannelMessage, ChannelSnapshot, PageDocument } from "@xmatrix/protocol";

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
  } = deps;

  const onRemoteHistoryMessagesRef = useRef(onRemoteHistoryMessages);
  onRemoteHistoryMessagesRef.current = onRemoteHistoryMessages;
  const onRemoteChannelDeletedRef = useRef(onRemoteChannelDeleted);
  onRemoteChannelDeletedRef.current = onRemoteChannelDeleted;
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
  const openingChannelIdRef = useRef(deps.openingChannelId);
  useLayoutEffect(() => {
    openingChannelIdRef.current = deps.openingChannelId;
  }, [deps.openingChannelId]);
  const requestedSpaceIdRef = useRef<string | null>(null);

  const lookupChannel = useCallback((channelId: string): ChannelSnapshot | undefined => {
    if (getChannel) return getChannel(channelId);
    return channelsRef.current.find((candidate) => candidate.id === channelId);
  }, [channelsRef, getChannel]);
  const lookupChannelRef = useRef(lookupChannel);
  lookupChannelRef.current = lookupChannel;
  // Presentation-only cold-start & per-Space switch catalog (disk rows shown before live catalog resolves).
  const [cachedCatalogChannels, setCachedCatalogChannels] = useState<ChannelSnapshot[]>([]);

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
      const cached = historyBook.get(channelId);
      if (!channel || !cached) return { ready: false, entry: null };
      const contentRevision = latestChannelContentRevision(channelId) ??
        channelCatalogContentRevision(channel);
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
  // multi-channel IDB transaction per debounce window and flush immediately on
  // Flow switch, tab hide, or pagehide.
  const scheduleProductTailCachePersist = useCallback((channelId: string) => {
    persistQueue.schedule(channelId, selectedChannelIdRef.current === channelId);
  }, [persistQueue, selectedChannelIdRef]);

  useEffect(() => () => {
    persistQueue.flushPending();
  }, [persistQueue, selectedChannelId]);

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
    const channel = lookupChannel(channelId);
    const contentRevision = latestChannelContentRevision(channelId) ??
      (channel ? channelCatalogContentRevision(channel) : undefined);
    broadcastRef.current?.post({
      type: "history-messages",
      channelId,
      messages,
      ...(hasOlderMessages !== undefined ? { hasOlderMessages } : {}),
      ...(contentRevision !== undefined ? { contentRevision } : {}),
      ...(clientMessageId ? { clientMessageId } : {}),
    });
  }, [lookupChannel]);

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
      clearChannelContentRevision();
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
        const cached = historyBook.get(event.channelId);
        const messages = cached?.messages ?? [];
        const hasOlderMessages = cached?.hasOlderMessages ?? false;
        const outgoing = outgoingMessagesRef.current
          .filter((item) => item.channelId === event.channelId)
          .map((item) => outgoingToShared(userId, item));
        const contentRevision = latestChannelContentRevision(event.channelId) ??
          channelCatalogContentRevision(channel);
        broadcastRef.current?.post({
          type: "snapshot-reply",
          targetSenderId: event.senderId,
          requestId: event.requestId,
          channel: snapshotChannelForBroadcast(channel),
          messages,
          hasOlderMessages,
          ...(contentRevision !== undefined ? { contentRevision } : {}),
          outgoing,
        });
      } else if (event.type === "snapshot-reply") {
        setChannels((current) => replaceChannel(current, event.channel));
        if (event.contentRevision !== undefined) {
          noteChannelContentRevision(event.channel.id, event.contentRevision);
        }
        if (event.messages.length > 0) {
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
        setChannels((current) => replaceChannel(current, event.channel));
      } else if (event.type === "channel-delete") {
        onRemoteChannelDeletedRef.current?.(event.channelId);
      } else if (event.type === "history-messages") {
        if (event.contentRevision !== undefined) {
          noteChannelContentRevision(event.channelId, event.contentRevision);
        }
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
        setOutgoingMessages((current) => {
          const exists = current.some((item) => item.clientMessageId === nextOutgoing.clientMessageId);
          return exists
            ? current.map((item) => (item.clientMessageId === nextOutgoing.clientMessageId ? nextOutgoing : item))
            : [...current, nextOutgoing];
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
      const activeChannelId = openingChannelIdRef.current ?? selectedChannelIdRef.current;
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
        const knownHeads: Record<string, number> = {};
        for (const [pageId, summary] of Object.entries(persistedBundle.pageSummaries ?? {})) {
          if (typeof summary?.headRevision === "number") knownHeads[pageId] = summary.headRevision;
        }
        const pageSnapshots = await store.readPageBundleSnapshots(
          persistedBundle.spaceId,
          persistedBundle.pageDocIds ?? [],
          persistedBundle.pageRevisionRefs ?? [],
          knownHeads,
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
  }, [channels, hasAuthoritativeCatalog]);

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
    const userId = productTailCacheUserIdRef.current;
    if (!store || !userId || channels.length === 0) return;
    const hydratedStamps = productTailCacheHydratedStampsRef.current;
    const candidates = productTailCacheCandidatesRef.current;
    if (hydratedStamps.size === 0 && candidates.size === 0) return;
    let fallbackById: Map<string, ChannelSnapshot> | null = null;
    const resolveChannel = (channelId: string): ChannelSnapshot | undefined => {
      if (getChannel) return getChannel(channelId);
      fallbackById ??= new Map(channels.map((candidate) => [candidate.id, candidate]));
      return fallbackById.get(channelId);
    };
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
    let hydrated = false;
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
        void store.delete(channelId);
        continue;
      }
      if (historyBook.has(channelId)) {
        productTailCachePageBundleCandidatesRef.current.delete(channelId);
        continue;
      }
      const messages = admission.entry.messages as unknown as ChannelMessage[];
      const preloadedPageSnapshots = productTailCachePageBundleCandidatesRef.current.get(channelId);
      productTailCachePageBundleCandidatesRef.current.delete(channelId);
      const commitHydrated = () => {
        if (historyBook.has(channelId) || productTailCacheUserIdRef.current !== userId) return false;
        const currentChannel = lookupChannelRef.current(channelId);
        const currentRevision = currentChannel ? channelCatalogContentRevision(currentChannel) : undefined;
        if (!currentChannel || (currentRevision !== undefined && currentRevision !== entry.appliedContentRevision)) {
          return false;
        }
        const persistedBundle = admission.entry.openBundle;
        const catalogRevision = currentRevision ?? entry.appliedContentRevision;
        const catalogHeadSeq = typeof currentChannel.historyHeadSequence === "number"
          ? currentChannel.historyHeadSequence
          : admission.entry.tailSequence;
        if (persistedBundle) {
          const admittedBundle = buildAdmittedOpenBundleFromDisk({
            userId,
            entryUserId: admission.entry.userId,
            channelId,
            entryChannelId: admission.entry.channelId,
            spaceId: currentChannel.spaceId,
            entryRevision: admission.entry.appliedContentRevision,
            catalogRevision,
            entryTailSeq: admission.entry.tailSequence,
            catalogHeadSeq,
            persisted: persistedBundle,
            pageDocuments: preloadedPageSnapshots?.pageDocuments,
            pageRevisions: preloadedPageSnapshots?.pageRevisions,
          });
          if (admittedBundle) {
            applyChannelOpenBundleToCaches(queryClient, userId, admittedBundle, admission.entry.appliedContentRevision);
            if (
              !preloadedPageSnapshots
              && ((persistedBundle.pageDocIds?.length ?? 0) > 0 || (persistedBundle.pageRevisionRefs?.length ?? 0) > 0)
            ) {
              const knownHeads: Record<string, number> = {};
              for (const [pageId, summary] of Object.entries(persistedBundle.pageSummaries ?? {})) {
                if (typeof summary?.headRevision === "number") knownHeads[pageId] = summary.headRevision;
              }
              void store.readPageBundleSnapshots(
                currentChannel.spaceId,
                persistedBundle.pageDocIds ?? [],
                persistedBundle.pageRevisionRefs ?? [],
                knownHeads,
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
                    channelId,
                    spaceId: currentChannel.spaceId,
                    pageDocuments: snapshots.pageDocuments,
                    pageRevisions: snapshots.pageRevisions,
                  },
                  admission.entry.appliedContentRevision,
                );
              });
            }
          }
        }
        // Preserve persisted authoritative `olderPositionCursor` and exact
        // `historyHeadSequence` when the disk entry was not budget-trimmed,
        // avoiding a second serial position-order history fetch or stale-head hold.
        historyBook.set(
          channelId,
          messages,
          admission.entry.hasOlderMessages,
          admission.entry.cachedAt,
          {
            ...(admission.entry.olderPositionCursor
              ? { olderPositionCursor: admission.entry.olderPositionCursor }
              : {}),
            contentRevision: entry.appliedContentRevision,
            historyHeadSequence: admission.entry.tailSequence,
          },
        );
        productTailCacheHydratedStampsRef.current.set(channelId, {
          appliedContentRevision: entry.appliedContentRevision,
        });
        // These bytes now ARE the applied revision; later persists inherit it
        // even when the session never fetches this channel's history over HTTP.
        noteChannelContentRevision(channelId, entry.appliedContentRevision);
        // Appends never move the watermark, so an admitted window always
        // revalidates its tail with one afterSequence fetch (empty when fresh).
        productTailCacheGapRef.current.set(channelId, admission.revalidateAfterSequence);
        syncChannelSummaryFromHistory(channelId, messages);
        return true;
      };
      const needsPrivatePrefetch = Boolean(
        token && hasMissingPrivateConnectorResults(queryClient, userId, channelId, messages),
      );
      if (commitHydrated()) {
        hydrated = true;
        if (needsPrivatePrefetch) {
          void prefetchChannelPrivateConnectorResults(queryClient, {
            userId, token, channelId, messages,
          });
        }
      }
    }
    if (!hydrated) return;
    const selectedChannelId = selectedChannelIdRef.current;
    if (selectedChannelId && historyChannelIdRef.current === selectedChannelId &&
        historyBook.messages(selectedChannelId).length > 0) setLoadingHistory(false);
    setProductTailCacheHydrationTick((current) => current + 1);
  }, [
    channels,
    getChannel,
    invalidateStaleChannelHistory,
    historyBook,
    historyChannelIdRef,
    productTailCacheAdmissionInput,
    queryClient,
    selectedChannelIdRef,
    setLoadingHistory,
    syncChannelSummaryFromHistory,
    token,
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
    requestLiveChannelSnapshot,
    broadcastChannelUpsert,
    broadcastChannelDelete,
    broadcastOutgoingUpsert,
    broadcastOutgoingRemove,
    broadcastHistoryMessages,
    purgeProductTailCacheChannel,
    hydrateSpaceCatalog,
  };
}
