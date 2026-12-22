"use client";

import {
  ccpDedupResolveIds,
  ccpIsRevokedStatus,
  ccpPlanCatalogChangeTargets,
  ccpPlanCatalogPageDiff,
  ccpPlanLoadAction,
  ccpPlanQueryCacheEvent,
  ccpPlanRouteOutcome,
  ccpPlanRouteResolve,
} from "#mbt/component_engines";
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

export interface SpaceChannelCatalog {
  spaceId: string | null;
  subscribe(notify: () => void): () => void;
  page(query: ChannelCatalogQuery): ChannelCatalogClientPage;
  load(query: ChannelCatalogQuery, options?: { append?: boolean; force?: boolean }): Promise<void>;
  resolve(channelIds: string[], routeToken?: string): Promise<ChannelSnapshotCatalogResolveResult>;
}

export interface ChannelCatalogPagingModel {
  spaceIds: readonly string[];
  forSpace(spaceId: string | null): SpaceChannelCatalog;
  roots: ReactNode;
}

const RESOLVE_LIMIT = 200;
const EMPTY_PAGE: ChannelCatalogClientPage = Object.freeze({
  rows: [], nextCursor: null, counts: null, loading: false, loaded: false, error: null,
});
const INERT_SPACE_CATALOG: SpaceChannelCatalog = Object.freeze({
  spaceId: null,
  subscribe: () => () => {},
  page: () => EMPTY_PAGE,
  load: async () => undefined,
  resolve: async () => ({ protocolVersion: 1 as const, channels: [], pathsByChannelId: {} }),
});

type SettleViewerRead = (channel: ChannelSnapshot) => ChannelSnapshot;
type OutdatedViewerRead = (channel: ChannelSnapshot) => boolean;

function aheadOfRead(live: ChannelSnapshot, read: ChannelSnapshot, outdated = false): ChannelSnapshot {
  const messageCount = (live.messageCount ?? 0) > (read.messageCount ?? 0) ? live.messageCount : read.messageCount;
  const historyHeadSequence = (live.historyHeadSequence ?? 0) > (read.historyHeadSequence ?? 0) ? live.historyHeadSequence : read.historyHeadSequence;
  const updatedAt = Date.parse(live.updatedAt) > Date.parse(read.updatedAt) ? live.updatedAt : read.updatedAt;
  const behind = outdated || (live.readSequence !== undefined && (read.readSequence ?? 0) < live.readSequence);
  const readSequence = behind && (live.readSequence ?? 0) > (read.readSequence ?? 0) ? live.readSequence : read.readSequence;
  const attention = behind && (read.attention?.lastMessageSequence ?? 0) <= (live.readSequence ?? 0) ? live.attention : read.attention;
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
    attention, updatedAt,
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
    const read = settle(mergeChannelListHydratedFields(prior, channel, "partial", { monotonicProgress: false }));
    const merged = prior ? aheadOfRead(prior, read, outdated(channel)) : read;
    if (prior && (merged === prior || sameValue(prior, merged))) continue;
    changed = true;
    byId.set(channel.id, merged);
  }
  return changed ? [...byId.values()] : current;
}

function commitCatalogChannels(
  current: ChannelSnapshot[],
  incoming: readonly ChannelSnapshot[],
  unapplied: ReadonlySet<ChannelSnapshot>,
  settle?: SettleViewerRead,
  outdated?: OutdatedViewerRead,
): ChannelSnapshot[] {
  const present = new Set(current.map((channel) => channel.id));
  const held = new Set(current);
  const next = incoming.filter((channel) => !held.has(channel) && (unapplied.has(channel) || !present.has(channel.id)));
  return next.length > 0 ? mergeChannels(current, next, settle, outdated) : current;
}

function catalogOptions(input: {
  getToken: () => string;
  userId: string;
  spaceId: string;
  query: NormalizedChannelCatalogQuery;
}) {
  return infiniteQueryOptions({
    queryKey: xmatrixQueryKeys.channelCatalog({ userId: input.userId, spaceId: input.spaceId, ...input.query }) as QueryKey,
    queryFn: async ({ pageParam, signal }) => {
      const asked = readAskedNow();
      const page = await fetchChannelCatalogPage({ token: input.getToken(), spaceId: input.spaceId, query: input.query, cursor: pageParam, signal });
      for (const row of page.rows) asked(row.channel);
      return page;
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: 60_000,
    ...(input.query.view === "search" ? { gcTime: 60_000 } : {}),
    structuralSharing: (held, next) => shareCatalogRows(
      held as InfiniteData<ChannelSnapshotCatalogPage, string | null> | undefined,
      next as InfiniteData<ChannelSnapshotCatalogPage, string | null>,
    ),
  });
}

function pageFromCache(client: QueryClient, queryKey: QueryKey): ChannelCatalogClientPage {
  const state = client.getQueryState<InfiniteData<ChannelSnapshotCatalogPage, string | null>>(queryKey);
  const data = state?.data;
  return {
    rows: rowsFromData(data),
    nextCursor: data?.pages.at(-1)?.nextCursor ?? null,
    counts: data?.pages[0]?.counts ?? null,
    loading: state?.fetchStatus === "fetching",
    loaded: Boolean(data?.pages.length),
    error: state?.status === "error" ? userErrorMessage(state.error, "Couldn't load channels") : null,
  };
}

export const CONVERSATION_QUERY = { view: "flat", filter: "all" } as const;
export const INTAKE_QUERY = { view: "intake", filter: "all" } as const;

export function useCatalogPage(catalog: SpaceChannelCatalog, query: ChannelCatalogQuery) {
  const read = () => catalog.page(query);
  return useSyncExternalStore(catalog.subscribe, read, read);
}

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

export function isChannelRevokedOrMissingError(error: unknown): boolean {
  return error instanceof XMatrixApiError && ccpIsRevokedStatus(error.status);
}

function SpaceCatalogRoot({ token, userId, spaceId, onData, onAccessDenied, onCompleteCatalog, enabled }: {
  enabled: boolean; token: string; userId: string; spaceId: string;
  onData: (data: InfiniteData<ChannelSnapshotCatalogPage, unknown>) => void;
  onAccessDenied?: (spaceId: string) => void;
  onCompleteCatalog?: (spaceId: string, channelIds: ReadonlySet<string>) => void;
}): null {
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const rootQuery = useMemo(() => normalizeChannelCatalogQuery(CONVERSATION_QUERY), []);
  const rootCatalog = useInfiniteQuery({ ...catalogOptions({ getToken: () => tokenRef.current, userId, spaceId, query: rootQuery }), enabled });
  useQuery({
    queryKey: xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId }),
    queryFn: ({ signal }) => fetchChannelCatalogCounts({ token: tokenRef.current, spaceId, signal }),
    enabled: rootCatalog.isSuccess && enabled,
    staleTime: 60_000,
  });
  const data = rootCatalog.data;
  useEffect(() => {
    if (!data) return;
    onData(data);
    if (data.pages.length > 0 && data.pages.at(-1)?.nextCursor === null && onCompleteCatalog) {
      const ids = new Set<string>();
      for (const page of data.pages) for (const row of page.rows) ids.add(row.channel.id);
      onCompleteCatalog(spaceId, ids);
    }
  }, [data, onCompleteCatalog, onData, spaceId]);
  useEffect(() => {
    if (rootCatalog.isError && isChannelRevokedOrMissingError(rootCatalog.error)) onAccessDenied?.(spaceId);
  }, [onAccessDenied, rootCatalog.error, rootCatalog.isError, spaceId]);
  return null;
}

export function useChannelCatalogPaging(input: {
  token?: string;
  backgroundReady?: boolean;
  spaceIds: readonly string[];
  routeSpaceId?: string | null;
  routeChannelId?: string | null;
  routeChannelKey?: string | null;
  channels: ChannelSnapshot[];
  setChannels: (update: SetStateAction<ChannelSnapshot[]>, kind?: "catalog" | "live") => void;
  liveChannel?: (channelId: string) => ChannelSnapshot | undefined;
  promoteCatalog?: () => void;
  viewerReads?: (userId: string) => { has(channelId: string): boolean; settle: SettleViewerRead; outdated: OutdatedViewerRead };
  setSelectedChannelId: Dispatch<SetStateAction<string | null>>;
  onRouteChannelMissing?: (channelId: string, spaceId?: string | null) => void;
  onSpaceCatalogDenied?: (spaceId: string) => void;
  onSpaceCatalogSettled?: (spaceId: string, channelIds: ReadonlySet<string>) => void;
}): ChannelCatalogPagingModel {
  const {
    token, backgroundReady = true, spaceIds, routeSpaceId, routeChannelId, routeChannelKey,
    channels, setChannels, liveChannel, promoteCatalog, viewerReads, setSelectedChannelId,
    onRouteChannelMissing, onSpaceCatalogDenied, onSpaceCatalogSettled,
  } = input;
  const auth = useAuth();
  const userId = auth.user?.id ?? "";
  const client = useQueryClient();
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const spaceIdKey = [...spaceIds].join("\u0000");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const loadedSpaceIds = useMemo(() => (token && userId ? spaceIds.filter(Boolean) : []), [spaceIdKey, token, userId]);
  const session = xmatrixQueryKeys.all({ userId }).join("\u0000");
  const readers = useMemo(() => new Map(loadedSpaceIds.map((id) => {
    const listeners = new Set<() => void>();
    return [id, { subscribe(notify: () => void) { listeners.add(notify); return () => { listeners.delete(notify); }; }, publish() { for (const notify of listeners) notify(); } }];
  })), [loadedSpaceIds]);
  const leasesRef = useRef(NO_CATALOG_LEASES);
  const leases = useMemo(() => (leasesRef.current = nextCatalogLeases(leasesRef.current, session, loadedSpaceIds)), [loadedSpaceIds, session]);
  const leaseOf = useCallback((spaceId: string) => leasesRef.current.bySpace.get(spaceId), []);
  const settleViewerRead = useCallback<SettleViewerRead>((c) => (userId && viewerReads ? viewerReads(userId).settle(c) : c), [userId, viewerReads]);
  const outdatedViewerRead = useCallback<OutdatedViewerRead>((c) => Boolean(userId && viewerReads?.(userId).outdated(c)), [userId, viewerReads]);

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
        if (live === row.channel) applied.add(row.channel);
        else if (!applied.has(row.channel)) hasUnapplied = true;
      }
    }
    if (!hasUnapplied && liveChannel && !hasMissingLive) return;
    const incoming = rowsFromData(data).map((row) => row.channel);
    const unapplied = new Set<ChannelSnapshot>();
    for (const channel of incoming) if (!applied.has(channel)) { unapplied.add(channel); applied.add(channel); }
    setChannels((current) => commitCatalogChannels(current, incoming, unapplied, settleViewerRead, outdatedViewerRead));
  }, [liveChannel, outdatedViewerRead, setChannels, settleViewerRead]);

  const roots = useMemo(() => createElement(
    Fragment, null,
    ...loadedSpaceIds.map((id) => createElement(SpaceCatalogRoot, {
      key: id, token: token ?? "", userId, spaceId: id, onData: commitCatalogData,
      onAccessDenied: onSpaceCatalogDenied, onCompleteCatalog: onSpaceCatalogSettled, enabled: backgroundReady,
    })),
  ), [backgroundReady, commitCatalogData, loadedSpaceIds, onSpaceCatalogDenied, onSpaceCatalogSettled, token, userId]);

  useEffect(() => client.getQueryCache().subscribe((event) => {
    const key = event.query.queryKey;
    const plan = JSON.parse(ccpPlanQueryCacheEvent(JSON.stringify({
      eventType: event.type, k0: String(key[0] ?? ""), k1: String(key[1] ?? ""), k2: String(key[2] ?? ""),
      k3: String(key[3] ?? ""), k4: typeof key[4] === "string" ? key[4] : "", k5: String(key[5] ?? ""),
      session, readerSpaceIds: [...readers.keys()],
    }))) as { accept: boolean; spaceId: string; isCatalog: boolean };
    if (!plan.accept) return;
    const data = event.query.state.data as InfiniteData<ChannelSnapshotCatalogPage, string | null> | undefined;
    if (plan.isCatalog && data) {
      commitCatalogData(data);
      for (const page of data.pages) {
        observeSpaceCatalogRevision({
          client, spaceId: plan.spaceId,
          prefix: xmatrixQueryKeys.channels({ userId, spaceId: plan.spaceId }),
          countsKey: xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId: plan.spaceId }),
          revision: page.catalogRevision, sourceQueryKey: key, sourceQueryHash: event.query.queryHash,
        });
      }
    }
    readers.get(plan.spaceId)?.publish();
  }), [client, commitCatalogData, readers, session, userId]);

  const queryKey = useCallback((spaceId: string, query: ChannelCatalogQuery) =>
    spaceId && userId ? xmatrixQueryKeys.channelCatalog({ userId, spaceId, ...normalizeChannelCatalogQuery(query) }) : null, [userId]);

  const load = useCallback(async (spaceId: string, rawQuery: ChannelCatalogQuery, request: { append?: boolean; force?: boolean } = {}) => {
    const query = normalizeChannelCatalogQuery(rawQuery);
    const options = catalogOptions({ getToken: () => tokenRef.current ?? "", userId, spaceId, query });
    const current = client.getQueryData<InfiniteData<ChannelSnapshotCatalogPage, string | null>>(options.queryKey);
    const plan = JSON.parse(ccpPlanLoadAction(JSON.stringify({
      hasToken: Boolean(token), spaceId, userId, append: Boolean(request.append), force: Boolean(request.force),
      hasCurrent: Boolean(current), hasNextCursor: Boolean(current?.pages.at(-1)?.nextCursor),
    }))) as { action: "noop" | "invalidate" | "prefetch" | "fetch_next"; cancelFirst: boolean };
    if (plan.cancelFirst) await client.cancelQueries({ queryKey: options.queryKey, exact: true });
    if (plan.action === "invalidate") await client.invalidateQueries({ queryKey: options.queryKey, exact: true, refetchType: "all" }).catch(() => undefined);
    else if (plan.action === "prefetch") await client.prefetchInfiniteQuery(options);
    else if (plan.action === "fetch_next") await new InfiniteQueryObserver(client, options).fetchNextPage();
  }, [client, token, userId]);

  const resolve = useCallback(async (spaceId: string, channelIds: string[], routeToken?: string, fresh = false, commitKind: "catalog" | "live" = "catalog") => {
    if (!token || !spaceId || !userId) return { protocolVersion: 1 as const, channels: [], pathsByChannelId: {} };
    const ids = ccpDedupResolveIds(channelIds, RESOLVE_LIMIT);
    const lease = leases.bySpace.get(spaceId);
    return readChannelsIntoStore({
      authorized: () => lease !== undefined && leaseOf(spaceId) === lease,
      read: () => client.fetchQuery(leasedResolveQuery({
        queryKey: xmatrixQueryKeys.channelResolve({ userId, spaceId, channelIds: ids, routeToken, includeParticipants: true }),
        lease, channelIds: ids, fresh, asked: readAskedNow,
        read: (signal) => fetchChannelCatalogResolve({ token, spaceId, channelIds: ids, routeToken, includeParticipants: true, signal }),
      })),
      commit: (resolved) => {
        for (const channel of resolved) appliedChannelsRef.current.add(channel);
        setChannels((current) => mergeChannels(current, resolved, settleViewerRead, outdatedViewerRead), commitKind);
      },
    });
  }, [client, leaseOf, leases, outdatedViewerRead, setChannels, settleViewerRead, token, userId]);

  const resolvedRouteKeyRef = useRef<string | null>(null);
  const resolvedParticipantsRef = useRef<Set<string>>(new Set());
  const catalogKnownRef = useRef<(spaceId: string, channelId: string) => boolean>(() => false);
  catalogKnownRef.current = (spaceId, channelId) => {
    const found = liveChannel ? liveChannel(channelId) : channels.find((c) => c.id === channelId);
    return Boolean(found && found.spaceId === spaceId);
  };
  const onRouteChannelMissingRef = useRef(onRouteChannelMissing);
  onRouteChannelMissingRef.current = onRouteChannelMissing;

  useEffect(() => (userId && token ? listenForForegroundRefresh(() => announceCatalogChange({ kind: "resume" })) : undefined), [userId, token]);

  useEffect(() => {
    const target = routeChannelTarget(routeChannelKey?.trim() || "");
    const reqIdGuess = routeChannelId?.trim() || target?.channelId || "";
    const pKeyGuess = reqIdGuess && !(routeChannelId?.trim() ? null : target?.routeToken) && routeSpaceId
      ? `${session}\u0000${routeSpaceId}\u0000${reqIdGuess}` : "";
    const plan = JSON.parse(ccpPlanRouteResolve(JSON.stringify({
      routeChannelId: routeChannelId ?? "", routeChannelKey: routeChannelKey ?? "",
      targetChannelId: target?.channelId ?? "", targetRouteToken: target?.routeToken ?? "",
      hasToken: Boolean(token), userId, routeSpaceId: routeSpaceId ?? "", session,
      lastResolveKey: resolvedRouteKeyRef.current ?? "",
      alreadyInCatalog: Boolean(reqIdGuess && routeSpaceId && catalogKnownRef.current(routeSpaceId, reqIdGuess)),
      hasResolvedParticipants: Boolean(pKeyGuess && resolvedParticipantsRef.current.has(pKeyGuess)),
      hasWindow: typeof window !== "undefined",
    }))) as { action: "noop" | "noop_record" | "select_only" | "defer_resolve" | "resolve_now"; resolveKey?: string; participantKey?: string; requestedChannelId?: string; routeToken?: string };
    if (plan.action === "noop") return;
    resolvedRouteKeyRef.current = plan.resolveKey!;
    if (plan.action === "noop_record") return;
    if (plan.action === "select_only") { setSelectedChannelId(plan.requestedChannelId!); return; }
    let active = true;
    let raf = 0;
    let timer = 0;
    const runResolve = () => {
      void resolve(routeSpaceId!, plan.requestedChannelId ? [plan.requestedChannelId] : [], plan.routeToken || undefined).then((result) => {
        const path = plan.requestedChannelId ? result.pathsByChannelId[plan.requestedChannelId] : result.pathsByRouteToken?.[plan.routeToken!];
        const out = JSON.parse(ccpPlanRouteOutcome(JSON.stringify({
          active, requestedChannelId: plan.requestedChannelId ?? "", resolvedChannelId: path?.at(-1) ?? "",
          participantKey: plan.participantKey ?? "", inResultChannels: Boolean(plan.requestedChannelId && result.channels.some((c) => c.id === plan.requestedChannelId)),
        }))) as { action: "noop" | "select" | "missing"; channelId?: string; recordParticipantKey?: boolean };
        if (out.action === "select") {
          if (out.recordParticipantKey && plan.participantKey) resolvedParticipantsRef.current.add(plan.participantKey);
          setSelectedChannelId(out.channelId!);
        } else if (out.action === "missing") {
          onRouteChannelMissingRef.current?.(out.channelId!, routeSpaceId);
        }
      }).catch((error: unknown) => {
        if (active && plan.requestedChannelId && isChannelRevokedOrMissingError(error)) {
          onRouteChannelMissingRef.current?.(plan.requestedChannelId, routeSpaceId);
        }
      });
    };
    if (plan.action === "defer_resolve") {
      raf = window.requestAnimationFrame(() => { timer = window.setTimeout(() => { if (active) runResolve(); }, 0); });
    } else runResolve();
    return () => {
      active = false;
      if (raf && typeof window !== "undefined") window.cancelAnimationFrame(raf);
      if (timer && typeof window !== "undefined") window.clearTimeout(timer);
      if (resolvedRouteKeyRef.current === plan.resolveKey) resolvedRouteKeyRef.current = null;
    };
  }, [resolve, routeChannelId, routeChannelKey, routeSpaceId, session, setSelectedChannelId, token, userId]);

  const refreshCatalogRef = useRef<(spaceId: string, details: ChannelCatalogChangeDetail[]) => void>(() => {});
  useEffect(() => {
    refreshCatalogRef.current = (spaceId, details) => {
      if (!userId) return;
      promoteCatalog?.();
      const lists = {
        client, spaceId,
        prefix: xmatrixQueryKeys.channels({ userId, spaceId }),
        countsKey: xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId }),
        hasChannel: (channelId: string) => (liveChannel ? liveChannel(channelId) !== undefined : channels.some((c) => c.id === channelId)) && (!viewerReads || viewerReads(userId).has(channelId)),
        channel: liveChannel, viewerId: userId,
        resolveChannel: (targetSpaceId: string, channelId: string, fresh?: boolean) => { void resolve(targetSpaceId, [channelId], undefined, fresh).catch(() => undefined); },
      };
      const lease = leases.bySpace.get(spaceId);
      refreshSpaceCatalogForMessages({
        ...lists, details,
        resolveMessageChannels: (targetSpaceId, unknown) => {
          void resolveWindowChannels({
            ...lists, spaceId: targetSpaceId, unknown, limit: RESOLVE_LIMIT,
            authorized: () => lease !== undefined && targetSpaceId === spaceId && leaseOf(targetSpaceId) === lease,
            resolve: async (channelIds) => (await resolve(targetSpaceId, channelIds, undefined, true, routeChannelId && channelIds.includes(routeChannelId) ? "catalog" : "live")).channels,
          });
        },
      });
      for (const detail of details) if (!(detail.kind === "message" && detail.channelId)) refreshSpaceCatalogForEvent({ ...lists, detail });
    };
  }, [channels, client, leaseOf, leases, liveChannel, promoteCatalog, resolve, routeChannelId, userId, viewerReads]);

  useEffect(() => {
    const throttle = createCatalogRefreshThrottle((spaceId, details) => refreshCatalogRef.current(spaceId, details));
    const onChange = (raw: Event) => {
      if (!userId) return;
      const detail = (raw as CustomEvent<ChannelCatalogChangeDetail>).detail;
      for (const spaceId of ccpPlanCatalogChangeTargets(detail?.spaceId ?? "", [...readers.keys()], loadedSpaceIds)) {
        throttle.push(spaceId, detail);
      }
    };
    window.addEventListener("xmatrix:channel-catalog-change", onChange);
    return () => { window.removeEventListener("xmatrix:channel-catalog-change", onChange); throttle.dispose(); };
  }, [readers, loadedSpaceIds, userId]);

  const channelsSnapshotRef = useRef(channels);
  const publishedChannelsRef = useRef(channels);
  const channelsByIdCacheRef = useRef<{ channels: ChannelSnapshot[]; byId: ReadonlyMap<string, ChannelSnapshot> } | null>(null);
  if (channelsSnapshotRef.current !== channels) { channelsSnapshotRef.current = channels; channelsByIdCacheRef.current = null; }
  useLayoutEffect(() => {
    if (publishedChannelsRef.current === channels) return;
    publishedChannelsRef.current = channels;
    for (const reader of readers.values()) reader.publish();
  }, [channels, readers]);

  return useMemo(() => {
    const getChannelsById = (): ReadonlyMap<string, ChannelSnapshot> => {
      const current = channelsSnapshotRef.current;
      if (channelsByIdCacheRef.current?.channels === current) return channelsByIdCacheRef.current.byId;
      const byId = new Map(current.map((c) => [c.id, c]));
      channelsByIdCacheRef.current = { channels: current, byId };
      return byId;
    };
    const catalogFor = (spaceId: string): SpaceChannelCatalog => {
      const countsKey = xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId });
      const pageCache = new Map<string, { state: ReturnType<QueryClient["getQueryState"]>; counts: ChannelSnapshotCatalogPage["counts"] | undefined; channels: ChannelSnapshot[]; rowsById: ReadonlyMap<string, ChannelSnapshotCatalogPageRow>; page: ChannelCatalogClientPage }>();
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
          if (cached && cached.state === state && cached.counts === counts && cached.channels === currentChannels) return cached.page;
          const rawPage = pageFromCache(client, key);
          const byId = getChannelsById();
          const prevRowsById = cached?.rowsById;
          const resolvedChannels = rawPage.rows.map((r) => byId.get(r.channel.id) ?? liveChannel?.(r.channel.id) ?? r.channel);
          const resolvedCounts = counts ?? rawPage.counts;
          const diff = JSON.parse(ccpPlanCatalogPageDiff(JSON.stringify({
            hasCached: Boolean(cached), prevRowCount: cached?.page.rows.length ?? -1,
            metaSame: Boolean(cached && cached.page.nextCursor === rawPage.nextCursor && cached.page.counts === resolvedCounts && cached.page.loading === rawPage.loading && cached.page.loaded === rawPage.loaded && cached.page.error === rawPage.error),
            rows: rawPage.rows.map((rawRow, i) => {
              const rc = resolvedChannels[i]!;
              const prevRow = prevRowsById?.get(rawRow.channel.id);
              const reusePrev = Boolean(prevRow && prevRow.channel === rc && prevRow.ownActivityAt === rawRow.ownActivityAt);
              const sameAsRaw = rc === rawRow.channel;
              const chosen = reusePrev ? prevRow : sameAsRaw ? rawRow : null;
              return { reusePrev, sameAsRaw, sameAtIndex: Boolean(cached && chosen && cached.page.rows[i] === chosen) };
            }),
          }))) as { reusePage: boolean; actions: ("prev" | "raw" | "wrap")[] };
          const nextRowsById = new Map<string, ChannelSnapshotCatalogPageRow>();
          const nextRows = rawPage.rows.map((rawRow, i) => {
            const act = diff.actions[i]!;
            const row = act === "prev" ? prevRowsById!.get(rawRow.channel.id)! : act === "raw" ? rawRow : { ...rawRow, channel: resolvedChannels[i]! };
            nextRowsById.set(rawRow.channel.id, row);
            return row;
          });
          const result = diff.reusePage ? cached!.page : { ...rawPage, counts: resolvedCounts, rows: nextRows };
          pageCache.set(cacheId, { state, counts, channels: currentChannels, rowsById: diff.reusePage ? (prevRowsById ?? nextRowsById) : nextRowsById, page: result });
          return result;
        },
        load: (query, options) => load(spaceId, query, options),
        resolve: (channelIds, routeToken) => resolve(spaceId, channelIds, routeToken),
      };
    };
    const catalogs = new Map(loadedSpaceIds.map((id) => [id, catalogFor(id)]));
    return { spaceIds: loadedSpaceIds, forSpace: (spaceId: string | null) => (spaceId ? catalogs.get(spaceId) : undefined) ?? INERT_SPACE_CATALOG, roots };
  }, [client, liveChannel, load, loadedSpaceIds, queryKey, readers, resolve, roots, userId]);
}
