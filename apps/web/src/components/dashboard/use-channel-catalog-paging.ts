"use client";

import {
  InfiniteQueryObserver,
  infiniteQueryOptions,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import {
  createElement, Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore,
  type Dispatch, type ReactNode, type SetStateAction,
} from "react";
import {
  mergeChannelFreshInkReadState,
  sameChannelFreshInkReadState,
  type ChannelSnapshotCatalogPage,
  type ChannelCatalogPageFilter,
  type ChannelSnapshotCatalogPageRow,
  type ChannelCatalogPageView,
  type ChannelSnapshotCatalogResolveResult,
  type ChannelSnapshot,
} from "@xmatrix/protocol";

import { useAuth } from "@/lib/auth-context";
import { XMatrixApiError } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import {
  fetchChannelCatalogPage,
  fetchChannelCatalogCounts,
  fetchChannelCatalogResolve,
  normalizeChannelCatalogQuery,
  type NormalizedChannelCatalogQuery,
} from "./channel-catalog-query";
import {
  NO_CATALOG_LEASES,
  createCatalogRefreshThrottle,
  leasedResolveQuery,
  nextCatalogLeases,
  observeSpaceCatalogRevision,
  readChannelsIntoStore,
  resolveWindowChannels,
  refreshSpaceCatalogForEvent,
  refreshSpaceCatalogForMessages,
  rowsFromData,
  shareCatalogRows,
  type ChannelCatalogChangeDetail,
  announceCatalogChange,
} from "./channel-catalog-refresh";
import { routeChannelTarget } from "./channel-links";
import { readAskedNow } from "./channel-message-summary";
import { mergeChannelListHydratedFields } from "./workspace-admin-views";
import { listenForForegroundRefresh } from "./foreground-refresh";
import { sameValue } from "../../lib/same-value";
import { userErrorMessage } from "../../lib/user-facing-error";

export interface ChannelCatalogQuery {
  view: ChannelCatalogPageView;
  filter?: ChannelCatalogPageFilter;
  scopeChannelId?: string | null;
  query?: string;
}

export interface ChannelCatalogClientPage {
  rows: ChannelSnapshotCatalogPageRow[];
  nextCursor: string | null;
  counts: ChannelSnapshotCatalogPage["counts"] | null;
  loading: boolean;
  loaded: boolean;
  error: string | null;
}

/**
 * The catalog of one named Space. Every read and load is bound to the Space it
 * was asked for, so nothing here inherits an ambient "current" Space: a view
 * showing two Spaces holds two of these instead of switching one.
 */
export interface SpaceChannelCatalog {
  spaceId: string | null;
  subscribe(notify: () => void): () => void;
  page(query: ChannelCatalogQuery): ChannelCatalogClientPage;
  load(query: ChannelCatalogQuery, options?: { append?: boolean; force?: boolean }): Promise<void>;
  resolve(channelIds: string[], routeToken?: string): Promise<ChannelSnapshotCatalogResolveResult>;
}

export interface ChannelCatalogPagingModel {
  /** Every Space this shell is loading, in the order it was asked for. */
  spaceIds: readonly string[];
  /**
   * The catalog of one Space. An id outside `spaceIds` — or null — answers an
   * inert catalog rather than throwing, so a view can render before the Space
   * list resolves.
   */
  forSpace(spaceId: string | null): SpaceChannelCatalog;
  /**
   * Live root subscriptions, one per Space, for the shell to render. They are
   * elements rather than hooks because the Space count is dynamic and each
   * Space needs its own `useInfiniteQuery`: a catalog cursor is bound to that
   * Space's Durable Object, and TanStack Query cannot hold N infinite queries
   * in one `useQueries`. Dropping the observer instead was the other option and
   * a worse one — an unobserved root is garbage collected at `gcTime` and the
   * sidebar empties until something reloads it.
   */
  roots: ReactNode;
}

/** The most Channels one resolve asks the Hub for. */
const RESOLVE_LIMIT = 200;

const EMPTY_PAGE: ChannelCatalogClientPage = Object.freeze({
  rows: [], nextCursor: null, counts: null, loading: false, loaded: false, error: null,
});

/** Answers for a Space this shell is not loading: every read empty, every write a no-op. */
const INERT_SPACE_CATALOG: SpaceChannelCatalog = Object.freeze({
  spaceId: null,
  subscribe: () => () => {},
  page: () => EMPTY_PAGE,
  load: async () => undefined,
  resolve: async () => ({ protocolVersion: 1 as const, channels: [], pathsByChannelId: {} }),
});

/** What a read for this reader does to a Channel once merged (`ViewerReads.settle`). */
type SettleViewerRead = (channel: ChannelSnapshot) => ChannelSnapshot;
/** Whether a copy of a Channel was read before the Hub last answered the reader's read state (`ViewerReads.outdated`). */
type OutdatedViewerRead = (channel: ChannelSnapshot) => boolean;

/**
 * A catalog read answers as of when the Hub made it. What the socket has said
 * of the Channel since stays: its count, its head and its activity time only
 * move forward.
 */
function aheadOfRead(live: ChannelSnapshot, read: ChannelSnapshot, outdated = false): ChannelSnapshot {
  const messageCount = (live.messageCount ?? 0) > (read.messageCount ?? 0) ? live.messageCount : read.messageCount;
  const historyHeadSequence = (live.historyHeadSequence ?? 0) > (read.historyHeadSequence ?? 0)
    ? live.historyHeadSequence : read.historyHeadSequence;
  const updatedAt = Date.parse(live.updatedAt) > Date.parse(read.updatedAt) ? live.updatedAt : read.updatedAt;
  // The reader's own cursor only moves forward as well. A read from before it
  // moved, or asked before the Hub last answered what they have read
  // (`outdated`: their Done clears what waits on them without moving the
  // cursor), says nothing newer about what waits on them either, unless it
  // names a message past where they have read: what an acknowledgement
  // cleared stays cleared, and a later mention still shows.
  const behind = outdated || (live.readSequence !== undefined && (read.readSequence ?? 0) < live.readSequence);
  const readSequence = behind && (live.readSequence ?? 0) > (read.readSequence ?? 0) ? live.readSequence : read.readSequence;
  const attention = behind && (read.attention?.lastMessageSequence ?? 0) <= (live.readSequence ?? 0)
    ? live.attention : read.attention;
  const freshInkReadState = mergeChannelFreshInkReadState(live.freshInkReadState, read.freshInkReadState);
  if (messageCount === read.messageCount && historyHeadSequence === read.historyHeadSequence &&
      updatedAt === read.updatedAt && readSequence === read.readSequence && attention === read.attention &&
      sameChannelFreshInkReadState(freshInkReadState, read.freshInkReadState)) {
    return read;
  }
  return {
    ...read,
    ...(messageCount !== undefined ? { messageCount } : {}),
    ...(historyHeadSequence !== undefined ? { historyHeadSequence } : {}),
    ...(readSequence !== undefined ? { readSequence } : {}),
    ...(freshInkReadState ? { freshInkReadState } : {}),
    attention,
    updatedAt,
  };
}

function mergeChannels(
  current: ChannelSnapshot[],
  incoming: readonly ChannelSnapshot[],
  settle: SettleViewerRead = (channel) => channel,
  outdated: OutdatedViewerRead = () => false,
) {
  const byId = new Map(current.map((channel) => [channel.id, channel]));
  let changed = false;
  for (const channel of incoming) {
    const prior = byId.get(channel.id);
    // Page/resolve responses race live presence just like channel_updated.
    // Use its merge contract rather than replacing a hydrated instance with
    // a sparse or older catalog row (and losing tags and busy status).
    // They race live messages too: the ones that got ahead of this read are
    // applied to what it says, in the order they came.
    const read = settle(mergeChannelListHydratedFields(prior, channel, "partial", { monotonicProgress: false }));
    const merged = prior ? aheadOfRead(prior, read, outdated(channel)) : read;
    if (prior && (merged === prior || sameValue(prior, merged))) continue;
    changed = true;
    byId.set(channel.id, merged);
  }
  return changed ? [...byId.values()] : current;
}

/** Merges catalog Channels not applied before, and any the entity table lost since. */
function commitCatalogChannels(
  current: ChannelSnapshot[],
  incoming: readonly ChannelSnapshot[],
  unapplied: ReadonlySet<ChannelSnapshot>,
  settle?: SettleViewerRead,
  outdated?: OutdatedViewerRead,
): ChannelSnapshot[] {
  const present = new Set(current.map((channel) => channel.id));
  // A row made from the entity table's own Channel (a conversation a message
  // brought into the list) says nothing the table does not hold already.
  const held = new Set(current);
  const next = incoming.filter((channel) => !held.has(channel) &&
    (unapplied.has(channel) || !present.has(channel.id)));
  return next.length > 0 ? mergeChannels(current, next, settle, outdated) : current;
}

function catalogOptions(input: {
  getToken: () => string;
  userId: string;
  spaceId: string;
  query: NormalizedChannelCatalogQuery;
}) {
  return infiniteQueryOptions({
    queryKey: xmatrixQueryKeys.channelCatalog({
      userId: input.userId, spaceId: input.spaceId, ...input.query,
    }) as QueryKey,
    queryFn: async ({ pageParam, signal }) => {
      // Each row's Channel is as old as when this page was asked for.
      const asked = readAskedNow();
      const page = await fetchChannelCatalogPage({
        token: input.getToken(), spaceId: input.spaceId, query: input.query,
        cursor: pageParam, signal,
      });
      for (const row of page.rows) asked(row.channel);
      return page;
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: 60_000,
    ...(input.query.view === "search" ? { gcTime: 60_000 } : {}),
    // A row is the same row wherever it stands in the list (shareCatalogRows).
    structuralSharing: (held, next) => shareCatalogRows(
      held as InfiniteData<ChannelSnapshotCatalogPage, string | null> | undefined,
      next as InfiniteData<ChannelSnapshotCatalogPage, string | null>,
    ),
  });
}

function pageFromCache(client: QueryClient, queryKey: QueryKey): ChannelCatalogClientPage {
  const state = client.getQueryState<InfiniteData<ChannelSnapshotCatalogPage, string | null>>(queryKey);
  const data = state?.data;
  const last = data?.pages.at(-1);
  return {
    rows: rowsFromData(data),
    nextCursor: last?.nextCursor ?? null,
    counts: data?.pages[0]?.counts ?? null,
    loading: state?.fetchStatus === "fetching",
    loaded: Boolean(data?.pages.length),
    error: state?.status === "error"
      ? userErrorMessage(state.error, "Couldn't load channels")
      : null,
  };
}

/** The one list every Channel view reads: every conversation, most recently active first. */
export const CONVERSATION_QUERY = { view: "flat", filter: "all" } as const;
/** An open project's intake (open-project-governance.md §3). */
export const INTAKE_QUERY = { view: "intake", filter: "all" } as const;

/** Ordering, paging and badge changes belong to the list showing them. */
export function useCatalogPage(catalog: SpaceChannelCatalog, query: ChannelCatalogQuery) {
  const read = () => catalog.page(query);
  return useSyncExternalStore(catalog.subscribe, read, read);
}

// The first answered page (even an empty one) settles startup. Background
// fetches and pagination belong to the list and must not unmount onboarding.
function catalogStatusReader(catalog: SpaceChannelCatalog) {
  let held: { loaded: boolean; error: string | null; hasRows: boolean; complete: boolean } | undefined;
  return () => {
    const { loaded, error, rows, nextCursor } = catalog.page(CONVERSATION_QUERY);
    const hasRows = rows.length > 0;
    const complete = loaded && !error && nextCursor === null;
    if (held && held.loaded === loaded && held.error === error && held.hasRows === hasRows && held.complete === complete) return held;
    held = { loaded, error, hasRows, complete };
    return held;
  };
}

export function useConversationCatalogStatus(catalog: SpaceChannelCatalog) {
  const read = useMemo(() => catalogStatusReader(catalog), [catalog]);
  return useSyncExternalStore(catalog.subscribe, read, read);
}

/** True when a channel resolve HTTP error indicates missing access or removal (401/403/404). */
export function isChannelRevokedOrMissingError(error: unknown): boolean {
  return error instanceof XMatrixApiError
    && (error.status === 401 || error.status === 403 || error.status === 404);
}

/**
 * Holds one Space's conversation list and counts open. Rendering nothing is the point:
 * it exists so each Space has its own live QueryObserver. Counts land in the
 * query cache rather than in state so the model can read them for any Space
 * without this component having to report upward.
 */
function SpaceCatalogRoot({ token, userId, spaceId, onData, onAccessDenied, onCompleteCatalog, enabled }: {
  enabled: boolean;
  token: string;
  userId: string;
  spaceId: string;
  onData: (data: InfiniteData<ChannelSnapshotCatalogPage, unknown>) => void;
  onAccessDenied?: (spaceId: string) => void;
  onCompleteCatalog?: (spaceId: string, channelIds: ReadonlySet<string>) => void;
}): null {
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const rootQuery = useMemo(() => normalizeChannelCatalogQuery(CONVERSATION_QUERY), []);
  const rootCatalog = useInfiniteQuery({
    ...catalogOptions({ getToken: () => tokenRef.current, userId, spaceId, query: rootQuery }),
    enabled,
  });
  useQuery({
    queryKey: xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId }),
    queryFn: ({ signal }) => fetchChannelCatalogCounts({ token: tokenRef.current, spaceId, signal }),
    enabled: rootCatalog.isSuccess && enabled,
    staleTime: 60_000,
  });

  // A memory-speed response (tests, service worker, warm browser cache) can
  // settle before the query-cache subscription effect is installed. Project the
  // observed result too so the entity table cannot miss that first success.
  const data = rootCatalog.data;
  useEffect(() => {
    if (!data) return;
    onData(data);
    if (data.pages.length > 0 && data.pages.at(-1)?.nextCursor === null && onCompleteCatalog) {
      const ids = new Set<string>();
      for (const page of data.pages) {
        for (const row of page.rows) ids.add(row.channel.id);
      }
      onCompleteCatalog(spaceId, ids);
    }
  }, [data, onCompleteCatalog, onData, spaceId]);
  useEffect(() => {
    if (rootCatalog.isError && isChannelRevokedOrMissingError(rootCatalog.error)) {
      onAccessDenied?.(spaceId);
    }
  }, [onAccessDenied, rootCatalog.error, rootCatalog.isError, spaceId]);
  return null;
}

export function useChannelCatalogPaging(input: {
  token?: string;
  backgroundReady?: boolean;
  /** Every Space to load. One entry is the ordinary shell; more is a multi-Space view. */
  spaceIds: readonly string[];
  /** The Space named by the URL, which owns route channel resolution. */
  routeSpaceId?: string | null;
  routeChannelId?: string | null;
  routeChannelKey?: string | null;
  channels: ChannelSnapshot[];
  setChannels: (update: SetStateAction<ChannelSnapshot[]>, kind?: "catalog" | "live") => void;
  /** The entity table's Channel as live reports have it, ahead of `channels`. */
  liveChannel?: (channelId: string) => ChannelSnapshot | undefined;
  /** Tells `channels`' readers what live reports changed since they last heard. */
  promoteCatalog?: () => void;
  /** What reads made for a reader have brought them (channel-message-summary.ts). */
  viewerReads?: (userId: string) => { has(channelId: string): boolean; settle: SettleViewerRead; outdated: OutdatedViewerRead };
  setSelectedChannelId: Dispatch<SetStateAction<string | null>>;
  /** Called when an explicit route-channel resolve confirms the channel is missing or unauthorized (401/403/404). */
  onRouteChannelMissing?: (channelId: string, spaceId?: string | null) => void;
  /** Called when a Space's root catalog request fails with 401/403/404. */
  onSpaceCatalogDenied?: (spaceId: string) => void;
  /** Called when a Space's complete root catalog (`nextCursor === null`) settles. */
  onSpaceCatalogSettled?: (spaceId: string, channelIds: ReadonlySet<string>) => void;
}): ChannelCatalogPagingModel {
  const {
    token,
    backgroundReady = true,
    spaceIds,
    routeSpaceId,
    routeChannelId,
    routeChannelKey,
    channels,
    setChannels,
    liveChannel,
    promoteCatalog,
    viewerReads,
    setSelectedChannelId,
    onRouteChannelMissing,
    onSpaceCatalogDenied,
    onSpaceCatalogSettled,
  } = input;
  const auth = useAuth();
  const userId = auth.user?.id ?? "";
  const client = useQueryClient();
  const tokenRef = useRef(token);
  tokenRef.current = token;
  // Identity, not just contents: a new array of the same ids must not remount
  // every Space's root subscription and refetch its whole tree.
  const spaceIdKey = [...spaceIds].join("\u0000");
  const loadedSpaceIds = useMemo(
    () => (token && userId ? spaceIds.filter(Boolean) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spaceIdKey, token, userId],
  );
  /* A read is good for the authorization it was asked under: this account, on
     this Hub, with this Space loaded. Losing it ends every read asked before,
     for good. The same token and Space coming back are a new authorization,
     and an answer to the old one must not rebuild its list or its read state
     in the new. A token renewed without a gap keeps its reads. */
  const session = xmatrixQueryKeys.all({ userId }).join("\u0000");
  const readers = useMemo(() => new Map(loadedSpaceIds.map((id) => {
    const listeners = new Set<() => void>();
    return [id, {
      subscribe(notify: () => void) {
        listeners.add(notify);
        return () => { listeners.delete(notify); };
      },
      publish() { for (const notify of listeners) notify(); },
    }];
  })), [loadedSpaceIds]);
  const leasesRef = useRef(NO_CATALOG_LEASES);
  const leases = useMemo(
    () => (leasesRef.current = nextCatalogLeases(leasesRef.current, session, loadedSpaceIds)),
    [loadedSpaceIds, session],
  );
  const leaseOf = useCallback((spaceId: string) => leasesRef.current.bySpace.get(spaceId), []);
  // Asked for at each merge: emptying the entity table starts the reader's reads over.
  const settleViewerRead = useCallback<SettleViewerRead>(
    (channel) => (userId && viewerReads ? viewerReads(userId).settle(channel) : channel),
    [userId, viewerReads],
  );
  const outdatedViewerRead = useCallback<OutdatedViewerRead>(
    (channel) => Boolean(userId && viewerReads?.(userId).outdated(channel)),
    [userId, viewerReads],
  );

  // Every cache write hands over all of a Space's cached rows, and a message
  // only moves its row, keeping the Channel it was read with. Applying such a
  // row again would roll its presence back to that read, dropping an Instance
  // that connected since. A row is applied once, unless it is the only copy.
  const appliedChannelsRef = useRef(new WeakSet<ChannelSnapshot>());
  const committedCatalogDataRef = useRef(new WeakSet<InfiniteData<ChannelSnapshotCatalogPage, unknown>>());
  const commitCatalogData = useCallback((data: InfiniteData<ChannelSnapshotCatalogPage, unknown>) => {
    if (committedCatalogDataRef.current.has(data)) return;
    committedCatalogDataRef.current.add(data);
    const applied = appliedChannelsRef.current;
    let hasUnapplied = false;
    let hasMissingLive = false;
    for (const page of data.pages) {
      for (const row of page.rows) {
        const live = liveChannel ? liveChannel(row.channel.id) : undefined;
        if (liveChannel && live === undefined) hasMissingLive = true;
        if (live === row.channel) {
          applied.add(row.channel);
        } else if (!applied.has(row.channel)) {
          hasUnapplied = true;
        }
      }
    }
    // Pure in-place row reorders (`withRowsFirst`) reuse already-applied Channel objects
    // that are still resident in the entity table: skip rebuilding Sets/Maps when nothing is new.
    if (!hasUnapplied && liveChannel && !hasMissingLive) return;
    const rows = rowsFromData(data);
    const incoming = rows.map((row) => row.channel);
    const unapplied = new Set<ChannelSnapshot>();
    for (const channel of incoming) {
      if (!applied.has(channel)) {
        unapplied.add(channel);
        applied.add(channel);
      }
    }
    setChannels((current) => commitCatalogChannels(current, incoming, unapplied, settleViewerRead, outdatedViewerRead));
  }, [liveChannel, outdatedViewerRead, setChannels, settleViewerRead]);

  const roots = useMemo(() => createElement(
    Fragment,
    null,
    ...loadedSpaceIds.map((id) => createElement(SpaceCatalogRoot, {
      key: id,
      token: token ?? "",
      userId,
      spaceId: id,
      onData: commitCatalogData,
      onAccessDenied: onSpaceCatalogDenied,
      onCompleteCatalog: onSpaceCatalogSettled,
      enabled: backgroundReady,
    })),
  ), [backgroundReady, commitCatalogData, loadedSpaceIds, onSpaceCatalogDenied, onSpaceCatalogSettled, token, userId]);

  useEffect(() => client.getQueryCache().subscribe((event) => {
    if (event.type !== "added" && event.type !== "removed" && event.type !== "updated") return;
    const key = event.query.queryKey;
    if (key[0] !== "xmatrix" || key[3] !== "channels") return;
    if (typeof key[4] !== "string" || !readers.has(key[4])) return;
    // Another account's or Hub's cache entry for the same Space is not this reader's.
    if (`${key[0]}\u0000${String(key[1])}\u0000${String(key[2])}` !== session) return;
    // The model below reads the lists and their counts from the cache. A
    // resolve answers its caller, and a speculative page is read by nobody
    // here: neither is a reason to render the shell again.
    if (key[5] !== "catalog" && key[5] !== "catalog-counts") return;
    const data = event.query.state.data as InfiniteData<ChannelSnapshotCatalogPage, string | null> | undefined;
    if (key[5] === "catalog" && data) {
      commitCatalogData(data);
      for (const page of data.pages) {
        observeSpaceCatalogRevision({
          client,
          spaceId: key[4],
          prefix: xmatrixQueryKeys.channels({ userId, spaceId: key[4] }),
          countsKey: xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId: key[4] }),
          revision: page.catalogRevision,
          sourceQueryKey: key,
          sourceQueryHash: event.query.queryHash,
        });
      }
    }
    readers.get(key[4])?.publish();
  }), [client, commitCatalogData, readers, session, userId]);

  const queryKey = useCallback((spaceId: string, query: ChannelCatalogQuery) => {
    if (!spaceId || !userId) return null;
    return xmatrixQueryKeys.channelCatalog({
      userId, spaceId, ...normalizeChannelCatalogQuery(query),
    });
  }, [userId]);

  const load = useCallback(async (
    spaceId: string,
    rawQuery: ChannelCatalogQuery,
    request: { append?: boolean; force?: boolean } = {},
  ) => {
    if (!token || !spaceId || !userId) return;
    const query = normalizeChannelCatalogQuery(rawQuery);
    const options = catalogOptions({ getToken: () => tokenRef.current ?? "", userId, spaceId, query });
    const current = client.getQueryData<InfiniteData<ChannelSnapshotCatalogPage, string | null>>(options.queryKey);
    if (request.force) await client.cancelQueries({ queryKey: options.queryKey, exact: true });
    if (!request.append) {
      if (current && !request.force) return;
      // Retry keeps the rows on screen. resetQueries would drop them and the
      // list would flash a skeleton until the same catalog came back.
      if (request.force && current) {
        await client.invalidateQueries({
          queryKey: options.queryKey,
          exact: true,
          refetchType: "all",
        }).catch(() => undefined);
        return;
      }
      // Every caller fires and forgets: the list reads the cache, and a failure
      // stays in the query's state. A fetch would reject when its last observer
      // unmounts mid-request (CancelledError), and nobody would catch it.
      await client.prefetchInfiniteQuery(options);
      return;
    }
    // The next page extends the same infinite query, so the cache holds one
    // shape and a continuation requests only the page after the last one.
    if (!current?.pages.at(-1)?.nextCursor) return;
    await new InfiniteQueryObserver(client, options).fetchNextPage();
  }, [client, token, userId]);

  const resolve = useCallback(async (
    spaceId: string,
    channelIds: string[],
    routeToken?: string,
    fresh = false,
    commitKind: "catalog" | "live" = "catalog",
  ) => {
    if (!token || !spaceId || !userId) {
      return { protocolVersion: 1 as const, channels: [], pathsByChannelId: {} };
    }
    const ids = [...new Set(channelIds)].slice(0, RESOLVE_LIMIT);
    const lease = leases.bySpace.get(spaceId);
    return readChannelsIntoStore({
      authorized: () => lease !== undefined && leaseOf(spaceId) === lease,
      read: () => client.fetchQuery(leasedResolveQuery({
        queryKey: xmatrixQueryKeys.channelResolve({
          userId, spaceId, channelIds: ids, routeToken, includeParticipants: true,
        }),
        lease,
        channelIds: ids,
        fresh,
        asked: readAskedNow,
        read: (signal) => fetchChannelCatalogResolve({
          token, spaceId, channelIds: ids, routeToken, includeParticipants: true, signal,
        }),
      })),
      commit: (resolved) => {
        for (const channel of resolved) appliedChannelsRef.current.add(channel);
        setChannels(
          (current) => mergeChannels(current, resolved, settleViewerRead, outdatedViewerRead),
          commitKind,
        );
      },
    });
  }, [client, leaseOf, leases, outdatedViewerRead, setChannels, settleViewerRead, token, userId]);

  const resolvedRouteKeyRef = useRef<string | null>(null);
  const resolvedParticipantsRef = useRef<Set<string>>(new Set());
  const catalogKnownRef = useRef<{
    hasKnownChannel: (spaceId: string, channelId: string) => boolean;
  }>({ hasKnownChannel: () => false });
  catalogKnownRef.current = {
    hasKnownChannel: (spaceId: string, channelId: string) => {
      const found = liveChannel
        ? liveChannel(channelId)
        : channels.find((candidate) => candidate.id === channelId);
      return Boolean(found && found.spaceId === spaceId);
    },
  };
  const onRouteChannelMissingRef = useRef(onRouteChannelMissing);
  onRouteChannelMissingRef.current = onRouteChannelMissing;

  useEffect(() => {
    if (!userId || !token) return;
    return listenForForegroundRefresh(() => {
      announceCatalogChange({ kind: "resume" });
    });
  }, [userId, token]);

  useEffect(() => {
    const routeKey = routeChannelKey?.trim() || "";
    const target = routeChannelTarget(routeKey);
    const routeToken = routeChannelId?.trim() ? null : target?.routeToken ?? null;
    const requestedChannelId = routeChannelId?.trim() || target?.channelId || null;
    if ((!requestedChannelId && !routeToken) || !token || !userId || !routeSpaceId) return;
    const resolveKey = `${userId}\u0000${routeSpaceId}\u0000${routeKey}`;
    if (resolvedRouteKeyRef.current === resolveKey) return;
    resolvedRouteKeyRef.current = resolveKey;
    const participantKey = requestedChannelId && !routeToken
      ? `${session}\u0000${routeSpaceId}\u0000${requestedChannelId}`
      : null;
    const alreadyInCatalog = Boolean(
      requestedChannelId
      && !routeToken
      && catalogKnownRef.current.hasKnownChannel(routeSpaceId, requestedChannelId),
    );
    if (alreadyInCatalog && participantKey && resolvedParticipantsRef.current.has(participantKey)) {
      if (routeChannelId !== requestedChannelId) {
        setSelectedChannelId(requestedChannelId!);
      }
      return;
    }
    let active = true;
    let raf = 0;
    let timer = 0;
    const runResolve = () => {
      void resolve(routeSpaceId, requestedChannelId ? [requestedChannelId] : [],
        routeToken ?? undefined).then((result) => {
        const path = requestedChannelId
          ? result.pathsByChannelId[requestedChannelId]
          : result.pathsByRouteToken?.[routeToken!];
        const resolvedChannelId = path?.at(-1);
        if (!active) return;
        if (resolvedChannelId) {
          if (participantKey && resolvedChannelId === requestedChannelId) {
            resolvedParticipantsRef.current.add(participantKey);
          }
          setSelectedChannelId(resolvedChannelId);
        } else if (requestedChannelId && !result.channels.some((c) => c.id === requestedChannelId)) {
          onRouteChannelMissingRef.current?.(requestedChannelId, routeSpaceId);
        }
      }).catch((error: unknown) => {
        if (active && requestedChannelId && isChannelRevokedOrMissingError(error)) {
          onRouteChannelMissingRef.current?.(requestedChannelId, routeSpaceId);
        }
      });
    };
    if (alreadyInCatalog && routeChannelId === requestedChannelId && typeof window !== "undefined") {
      raf = window.requestAnimationFrame(() => {
        timer = window.setTimeout(() => {
          if (active) runResolve();
        }, 0);
      });
    } else {
      runResolve();
    }
    return () => {
      active = false;
      if (raf && typeof window !== "undefined") window.cancelAnimationFrame(raf);
      if (timer && typeof window !== "undefined") window.clearTimeout(timer);
      if (resolvedRouteKeyRef.current === resolveKey) resolvedRouteKeyRef.current = null;
    };
  }, [resolve, routeChannelId, routeChannelKey, routeSpaceId, session, setSelectedChannelId, token, userId]);

  const refreshCatalogRef = useRef<(spaceId: string, details: ChannelCatalogChangeDetail[]) => void>(() => {});
  useEffect(() => {
    refreshCatalogRef.current = (spaceId, details) => {
      if (!userId) return;
      // Messages change their own rows as they arrive; `channels` hears of
      // them here, in the same render that reorders the list.
      promoteCatalog?.();
      const lists = {
        client,
        spaceId,
        prefix: xmatrixQueryKeys.channels({ userId, spaceId }),
        countsKey: xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId }),
        hasChannel: (channelId: string) => (liveChannel
          ? liveChannel(channelId) !== undefined
          : channels.some((channel) => channel.id === channelId)) &&
          (!viewerReads || viewerReads(userId).has(channelId)),
        channel: liveChannel,
        viewerId: userId,
        resolveChannel: (targetSpaceId: string, channelId: string, fresh?: boolean) => {
          void resolve(targetSpaceId, [channelId], undefined, fresh).catch(() => undefined);
        },
      };
      // The reads, the rows they bring and the fallback all stand on the one authorization.
      const lease = leases.bySpace.get(spaceId);
      const resolveMessageChannels = (targetSpaceId: string, unknown: ChannelCatalogChangeDetail[]) => {
        void resolveWindowChannels({
          ...lists,
          spaceId: targetSpaceId,
          unknown,
          limit: RESOLVE_LIMIT,
          authorized: () => lease !== undefined && targetSpaceId === spaceId && leaseOf(targetSpaceId) === lease,
          // A message names these Channels now: an answer asked before it cannot speak for them.
          // Background message channels resolve into the live table first so the root shell does
          // not re-render outside the 500 ms catalog promotion window unless resolving the route target.
          resolve: async (channelIds) => {
            const kind = routeChannelId && channelIds.includes(routeChannelId) ? "catalog" : "live";
            return (await resolve(targetSpaceId, channelIds, undefined, true, kind)).channels;
          },
        });
      };
      refreshSpaceCatalogForMessages({ ...lists, details, resolveMessageChannels });
      for (const detail of details) {
        if (detail.kind === "message" && detail.channelId) continue;
        refreshSpaceCatalogForEvent({ ...lists, detail });
      }
    };
  }, [channels, client, leaseOf, leases, liveChannel, promoteCatalog, resolve, routeChannelId, userId, viewerReads]);

  useEffect(() => {
    // Busy Spaces change their catalog many times a second; the reads are
    // merged per Space instead of restarted per change.
    const throttle = createCatalogRefreshThrottle((spaceId, details) => refreshCatalogRef.current(spaceId, details));
    const onChange = (raw: Event) => {
      const detail = (raw as CustomEvent<ChannelCatalogChangeDetail>).detail;
      if (!userId) return;
      // An event that names a Space refreshes that one; an unnamed event cannot
      // say which Space moved, so every loaded Space has to re-read.
      const targets = detail?.spaceId
        ? (readers.has(detail.spaceId) ? [detail.spaceId] : [])
        : loadedSpaceIds;
      for (const spaceId of targets) throttle.push(spaceId, detail);
    };
    window.addEventListener("xmatrix:channel-catalog-change", onChange);
    return () => {
      window.removeEventListener("xmatrix:channel-catalog-change", onChange);
      throttle.dispose();
    };
  }, [readers, loadedSpaceIds, userId]);

  // Keep the latest durable `channels` snapshot accessible to stable per-Space
  // `SpaceChannelCatalog` handles so updating `channels` does not recreate
  // `SpaceChannelCatalog` objects (which would break `ChannelSidebar`'s memo and
  // re-run `catalogPaging.load()` effects on every incoming message).
  const channelsSnapshotRef = useRef(channels);
  const publishedChannelsRef = useRef(channels);
  const channelsByIdCacheRef = useRef<{
    channels: ChannelSnapshot[];
    byId: ReadonlyMap<string, ChannelSnapshot>;
  } | null>(null);
  if (channelsSnapshotRef.current !== channels) {
    channelsSnapshotRef.current = channels;
    channelsByIdCacheRef.current = null;
  }
  useLayoutEffect(() => {
    if (publishedChannelsRef.current === channels) return;
    publishedChannelsRef.current = channels;
    for (const reader of readers.values()) reader.publish();
  }, [channels, readers]);

  return useMemo(() => {
    const getChannelsById = (): ReadonlyMap<string, ChannelSnapshot> => {
      const current = channelsSnapshotRef.current;
      const held = channelsByIdCacheRef.current;
      if (held && held.channels === current) return held.byId;
      const byId = new Map(current.map((channel) => [channel.id, channel]));
      channelsByIdCacheRef.current = { channels: current, byId };
      return byId;
    };

    const catalogFor = (spaceId: string): SpaceChannelCatalog => {
      const countsKey = xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId });
      // React may read a snapshot before the first subscription and again
      // after a write. Cache by the actual Query state, counts, and channels snapshot.
      const pageCache = new Map<string, {
        state: ReturnType<QueryClient["getQueryState"]>;
        counts: ChannelSnapshotCatalogPage["counts"] | undefined;
        channels: ChannelSnapshot[];
        rowsById: ReadonlyMap<string, ChannelSnapshotCatalogPageRow>;
        page: ChannelCatalogClientPage;
      }>();
      return {
        spaceId,
        subscribe: readers.get(spaceId)!.subscribe,
        page: (query: ChannelCatalogQuery) => {
          const key = queryKey(spaceId, query);
          if (!key) return EMPTY_PAGE;
          const cacheId = JSON.stringify(key);
          const cached = pageCache.get(cacheId);
          const state = client.getQueryState(key);
          const counts = client.getQueryData<ChannelSnapshotCatalogPage["counts"]>(countsKey);
          const currentChannels = channelsSnapshotRef.current;
          if (
            cached
            && cached.state === state
            && cached.counts === counts
            && cached.channels === currentChannels
          ) {
            return cached.page;
          }
          const rawPage = pageFromCache(client, key);
          const byId = getChannelsById();
          const prevRowsById = cached?.rowsById;
          const nextRowsById = new Map<string, ChannelSnapshotCatalogPageRow>();
          let rowsChanged = !cached || cached.page.rows.length !== rawPage.rows.length;
          const nextRows: ChannelSnapshotCatalogPageRow[] = [];
          for (let i = 0; i < rawPage.rows.length; i += 1) {
            const rawRow = rawPage.rows[i]!;
            const resolvedChannel = byId.get(rawRow.channel.id) ?? liveChannel?.(rawRow.channel.id) ?? rawRow.channel;
            const prevRow = prevRowsById?.get(rawRow.channel.id);
            const row = prevRow
              && prevRow.channel === resolvedChannel
              && prevRow.ownActivityAt === rawRow.ownActivityAt
              ? prevRow
              : resolvedChannel === rawRow.channel
                ? rawRow
                : { ...rawRow, channel: resolvedChannel };
            nextRows.push(row);
            nextRowsById.set(rawRow.channel.id, row);
            if (!rowsChanged && cached!.page.rows[i] !== row) rowsChanged = true;
          }
          const resolvedCounts = counts ?? rawPage.counts;
          if (
            cached
            && !rowsChanged
            && cached.page.nextCursor === rawPage.nextCursor
            && cached.page.counts === resolvedCounts
            && cached.page.loading === rawPage.loading
            && cached.page.loaded === rawPage.loaded
            && cached.page.error === rawPage.error
          ) {
            pageCache.set(cacheId, {
              state,
              counts,
              channels: currentChannels,
              rowsById: prevRowsById ?? nextRowsById,
              page: cached.page,
            });
            return cached.page;
          }
          const result: ChannelCatalogClientPage = {
            ...rawPage,
            counts: resolvedCounts,
            rows: nextRows,
          };
          pageCache.set(cacheId, {
            state,
            counts,
            channels: currentChannels,
            rowsById: nextRowsById,
            page: result,
          });
          return result;
        },
        load: (query, options) => load(spaceId, query, options),
        resolve: (channelIds, routeToken) => resolve(spaceId, channelIds, routeToken),
      };
    };

    const catalogs = new Map(loadedSpaceIds.map((id) => [id, catalogFor(id)]));
    return {
      spaceIds: loadedSpaceIds,
      forSpace: (spaceId: string | null) =>
        (spaceId ? catalogs.get(spaceId) : undefined) ?? INERT_SPACE_CATALOG,
      roots,
    };
  }, [client, liveChannel, load, loadedSpaceIds, queryKey, readers, resolve, roots, userId]);
}
