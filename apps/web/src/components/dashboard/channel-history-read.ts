import type { QueryClient } from "@tanstack/react-query";
import { decideChannelSwitchRead } from "@xmatrix/core-mbt";
import type { TailContiguity } from "./tail-contiguity";
import {
  hasMissingPrivateConnectorResults,
  prefetchChannelPrivateConnectorResults,
} from "@/lib/private-connector-result";
import type { ChannelMessage } from "@xmatrix/protocol";
import type { OpeningChannelContext } from "./channel-opening-context";
import type { SocketTransport } from "@/lib/connectivity/reconnecting-socket";
import {
  earliestPositionCursor, resolveIncrementalCatchUpWatermark,
} from "./channel-history";
import { isMessageBeforePositionCursor } from "./older-history-prefetch";
import { requireSnapshot, snapshotFields, type HistorySnapshot } from "./channel-history-input";
import { historyRevisionFloor, type HistoryBook, type HistoryWindow } from "./channel-history-book";
import { channelCatalogContentRevision, type ChannelCatalogVersion, isCachedHistoryStaleForChannel } from "./channel-history-warmup";
import { hasOpeningContext } from "./channel-opening-context";
import { needsMoreOpeningRows, purgeStaleChannelPageEdits } from "./channel-open-bundle-cache";
import type { ChannelHistoryPreload } from "./channel-history-preload";
import type { ChannelHistoryPage, fetchChannelHistory } from "./workspace-admin-views";
import type { MobileListFixture } from "./workspace-shell-helpers";
import type { AppView } from "./workspace-shell-navigation";
import { resolveIosThermalPolicy } from "./mobile-dock-policy";
import { HISTORY_REFRESH_INTERVAL_MS, conversationViewOpen, HUMAN_SOCKET_HISTORY_PAINTED_GRACE_MS, latestSequence, OLDER_HISTORY_LIMIT } from "./workspace-shell-modules";
import { INITIAL_HISTORY_LIMIT } from "./workspace-shell-constants";
import { userErrorMessage } from "../../lib/user-facing-error";
import { isChannelRevokedOrMissingError } from "./use-channel-catalog-paging";
import { whilePageActive } from "@/lib/connectivity/connectivity";
import { listenForForegroundRefresh } from "./foreground-refresh";

const MAX_INCREMENTAL_CATCH_UP_PAGES = 5;

// A short, fully opened document may span several position pages when
// tool calls fold together. A newer tail is not proof the prefix was removed.
export function needsHistoryPrefix(held: HistoryWindow | undefined, snapshot: HistorySnapshot): boolean {
  const tail = snapshotFields(snapshot);
  const floor = historyRevisionFloor(held);
  if (!held || held.hasOlderMessages || !tail.hasMore || tail.historyHeadSequence === undefined
    || tail.contentRevision === undefined || floor === undefined || tail.contentRevision < floor
    || tail.contentRevision === held.contentRevision || held.messages.length > MAX_INCREMENTAL_CATCH_UP_PAGES * OLDER_HISTORY_LIMIT) return false;
  const cursor = earliestPositionCursor(tail.messages);
  return held.messages.some(row => isMessageBeforePositionCursor(row, cursor));
}

export interface ChannelHistoryReadContext {
  adoptIncrementalHistory: (channelId: string, messages: ChannelMessage[], markTailRead?: ((channelId: string) => void) | undefined) => void;
  applyChannelHistory: (input: HistorySnapshot, mode: "merge" | "rebuild", base?: ReturnType<HistoryBook["baseAtRead"]>) => void;
  subscribeAuthoritativeRefresh?: (listener: (channelId: string) => Promise<void> | void) => () => void;
  getAuthoritativeHistoryHead?: (channelId: string) => number | undefined;
  getCatalogChannel?: (channelId: string) => ChannelCatalogVersion | undefined;
  beginHistoryTailRead: () => (channelId: string) => void;
  enteredChannelIdRef: React.RefObject<string | null>;
  fetchChannelHistoryQuery: (accessToken: string, channelId: string, options: Parameters<typeof fetchChannelHistory>[2] & {
    /** A repair must not reuse the window that triggered it. */
    freshWindow?: boolean;
  }) => Promise<ChannelHistoryPage>;
  historyBook: HistoryBook;
  historyChannelIdRef: React.RefObject<string | null>;
  historyPreloadKey: (accessToken: string, channelId: string) => string;
  historyPreloadRef: React.RefObject<ChannelHistoryPreload<ChannelHistoryPage>>;
  historyRefreshInFlightRef: React.RefObject<boolean>;
  tailContiguity: TailContiguity;
  historyTailContiguous: (channelId: string) => boolean;
  lastHumanFocusRequestRef: React.RefObject<{ socket: SocketTransport; channelId: string | null; sentAt: number; } | null>;
  lastHumanHistoryResponseRef: React.RefObject<{ channelId: string; receivedAt: number; } | null>;
  mobileListFixture: MobileListFixture | null | undefined;
  preloadChannelHistory: (channelId: string) => void;
  productTailCacheGapRef: React.RefObject<Map<string, number>>;
  productTailCacheHydratedStampsRef: React.RefObject<Map<string, { appliedContentRevision: number; }>>;
  queryClient: QueryClient;
  queueChannelTimelineScroll: (channelId: string) => void;
  relaySocketLive: () => boolean;
  selectedChannelCreating: boolean;
  selectedChannelId: string | null;
  selectedChannelIdRef: React.RefObject<string | null>;
  selectedSpaceId: string | undefined;
  getOpeningContext?: (channelId: string) => OpeningChannelContext | undefined;
  selectedChannelKnown: boolean;
  setHistoryError: React.Dispatch<React.SetStateAction<string | null>>;
  setLoadingHistory: React.Dispatch<React.SetStateAction<boolean>>;
  token: string | null | undefined;
  userId: string | null | undefined;
  viewRef: React.RefObject<AppView>;
  onChannelSwitchMessages?: (channelId: string) => void;
  onChannelAccessDenied?: (channelId: string) => void;
}

/**
 * Reads the open conversation's latest window: shows what the book holds at once,
 * then asks the socket or the Hub for anything newer, and keeps reading on an
 * interval and when the page comes back. Returns its cleanup.
 */
export function startChannelHistoryRead(ctx: ChannelHistoryReadContext): (() => void) | undefined {
  const {
    adoptIncrementalHistory, applyChannelHistory, subscribeAuthoritativeRefresh, getAuthoritativeHistoryHead, getCatalogChannel,
    beginHistoryTailRead, enteredChannelIdRef,
    fetchChannelHistoryQuery, historyBook, historyChannelIdRef, historyPreloadKey, historyPreloadRef,
    historyRefreshInFlightRef, tailContiguity, historyTailContiguous, lastHumanFocusRequestRef,
    lastHumanHistoryResponseRef, mobileListFixture, preloadChannelHistory, productTailCacheGapRef,
    productTailCacheHydratedStampsRef, queryClient, queueChannelTimelineScroll, relaySocketLive, selectedChannelCreating,
    selectedChannelId, selectedChannelIdRef, selectedChannelKnown, setHistoryError, setLoadingHistory, token,
    userId, viewRef,
  } = ctx;
    if (mobileListFixture && selectedChannelId) {
      const fixtureHistory = mobileListFixture.history[selectedChannelId];
      if (fixtureHistory) {
        historyChannelIdRef.current = selectedChannelId;
        historyBook.merge(selectedChannelId, fixtureHistory, false);
        setHistoryError(null);
        setLoadingHistory(false);
        return;
      }
    }

    if (!token || !selectedChannelId) {
      historyChannelIdRef.current = null;
      enteredChannelIdRef.current = null;
      if (!token) {
        historyBook.delete();
        tailContiguity.forget();
        // The durable per-user store is NOT purged here: a transient token
        // refresh dip must not destroy restart bytes. Real sign-out clears it
        // in logout; user switches clear it on boot.
      }
      setHistoryError(null);
      setLoadingHistory(false);
      return;
    }
    if (selectedChannelCreating) {
      historyBook.delete(selectedChannelId);
      tailContiguity.forget(selectedChannelId);
      setHistoryError(null);
      setLoadingHistory(false);
      return;
    }
    if (!selectedChannelKnown) {
      // Keep any preloaded/broadcast history warm while the route channel finishes resolving.
      setHistoryError(null);
      setLoadingHistory(false);
      return;
    }

    const accessToken = token;
    const channelId = selectedChannelId;
    // A read belongs to the window it was started for: removing the window (a
    // deleted message) ends the read under way and starts another; leaving the
    // Channel ends it for good.
    let windowRead = new AbortController();
    const readStillCurrent = (read = windowRead.signal): boolean =>
      !read.aborted && selectedChannelIdRef.current === channelId;
    const cachedHistory = historyBook.get(channelId);
    // sendHumanChannelFocus stamps historyChannelIdRef before the socket
    // send, so it cannot say whether this read enters the Channel; the first
    // read of a selection does.
    const previousEnteredChannelId = enteredChannelIdRef.current;
    const enteringChannel = previousEnteredChannelId !== channelId;
    enteredChannelIdRef.current = channelId;
    historyChannelIdRef.current = channelId;
    const cachedStale = enteringChannel && isCachedHistoryStaleForChannel(cachedHistory, getCatalogChannel?.(channelId));
    const preserveEdits = cachedStale && historyBook.hasLocalChanges(channelId);
    if (enteringChannel) {
      queueChannelTimelineScroll(channelId);
      if (cachedStale) {
        if (!preserveEdits) historyBook.delete(channelId);
        purgeStaleChannelPageEdits(queryClient, userId, channelId, channelCatalogContentRevision(getCatalogChannel?.(channelId)));
      }
      if (!cachedHistory?.messages.length || cachedStale) {
        // Entering an uncached or catalog-stale Channel: hold loading state
        // immediately until the fresh tail lands so we never paint stale rows
        // (e.g. prewarmed before `channel_updated` advanced head/contentRevision).
        setHistoryError(null);
        setLoadingHistory(true);
      } else {
        setHistoryError(null);
        setLoadingHistory(false);
        if (hasMissingPrivateConnectorResults(queryClient, userId, channelId, cachedHistory.messages)) {
          void prefetchChannelPrivateConnectorResults(queryClient, {
            userId, token: accessToken, channelId, messages: cachedHistory.messages, signal: windowRead.signal,
          });
        }
      }
    }
    const held = () => historyBook.messages(channelId);
    // Read the latest window from the Hub. Any failure keeps the presented
    // rows and the loading state; the periodic and foreground reads retry.
    // Why the latest read last failed, until one succeeds.
    let historyFailure: unknown = null;
    let initialEntryPreloadEligible = enteringChannel;
    async function bridgeLatestHistoryOnline(forceRefresh = false, authoritativeRebuild = false): Promise<boolean> {
      const consumeEntryPreload = initialEntryPreloadEligible;
      initialEntryPreloadEligible = false;
      const read = windowRead.signal;
      const focusAnswered = (): boolean => {
        const focusRequest = lastHumanFocusRequestRef.current;
        const response = lastHumanHistoryResponseRef.current;
        const presented = historyChannelIdRef.current === channelId &&
          held().length > 0;
        return (
          focusRequest?.channelId === channelId &&
          focusRequest.socket.readyState === WebSocket.OPEN &&
          response?.channelId === channelId &&
          response.receivedAt >= focusRequest.sentAt &&
          performance.now() - response.receivedAt < HISTORY_REFRESH_INTERVAL_MS &&
          presented
        );
      };
      // The live socket is the primary source for this page: the debounced
      // focus effect makes the Hub push it. On channel entry that request may
      // not have been sent yet, so wait on the connected socket itself rather
      // than only on an already-sent request; the HTTP fetch below is the
      // fallback, not a parallel duplicate.
      const socketWillServe = (): boolean =>
        relaySocketLive() &&
        conversationViewOpen(viewRef.current) &&
        selectedChannelIdRef.current === channelId;
      // A hydrated tail-cache window is revision-proven up to its tail; fill
      // anything after it deterministically over HTTP (empty when fresh)
      // instead of waiting on a socket push that only covers the newest page.
      // A sparse window (e.g. 1-2 live WS messages received before the channel
      // was opened, while older messages exist) must NOT skip the full initial
      // page or stall behind the 900ms painted-window socket grace.
      const isSparseTail = (): boolean => {
        const current = historyBook.get(channelId);
        // A confirmed watermark can outlive its window (eviction, or a
        // catalog advance on entry). An incremental reply cannot restore
        // the discarded prefix, even when its content revision is current.
        return !current?.messages.length || (current.hasOlderMessages && needsMoreOpeningRows(current.messages));
      };
      const isStaleAgainstCatalog = (): boolean => (
        isCachedHistoryStaleForChannel(historyBook.get(channelId), getCatalogChannel?.(channelId))
      );
      const manifestGap = productTailCacheGapRef.current.get(channelId);
      const hasPreload = historyPreloadRef.current.has(historyPreloadKey(accessToken, channelId));
      const canAdoptIncompletePreload = consumeEntryPreload && !historyBook.hasLocalChanges(channelId);
      const preloadCompletesMemory = Boolean(
        hasPreload
        && canAdoptIncompletePreload
        && userId
        && !hasOpeningContext(queryClient, userId, ctx.selectedSpaceId ?? "", channelId, historyBook.get(channelId), ctx.getOpeningContext?.(channelId)),
      );
      const readPlan = decideChannelSwitchRead({
        forceRefresh,
        hasManifestGap: manifestGap !== undefined,
        focusAnswered: focusAnswered(),
        hasPreload,
        hasPaintedWindow: !isSparseTail() && !preloadCompletesMemory && !isStaleAgainstCatalog() && held().length > 0,
        socketWillServe: socketWillServe(),
      });
      if (readPlan === "skip_already_fresh") {
        // WebSocket `user_focus_channel` carries bare messages without `openBundle`.
        // Still promote any in-flight hover/pointerdown preload from `pending` into
        // `opening` so moving the pointer over another sidebar row cannot abort it
        // and collapse opening into standalone `page.links` / `page.read` waterfalls.
        if (hasPreload && typeof historyPreloadRef.current.take === "function") {
          const key = historyPreloadKey(accessToken, channelId);
          void historyPreloadRef.current.take(key, () => getCatalogChannel?.(channelId)).then((preloaded) => {
            if (!preloaded || !readStillCurrent(read)) return;
            if (hasMissingPrivateConnectorResults(queryClient, userId, channelId, preloaded.messages)) {
              void prefetchChannelPrivateConnectorResults(queryClient, {
                userId, token: accessToken, channelId, messages: preloaded.messages, signal: read,
              });
            }
            if (!canAdoptIncompletePreload || historyBook.hasLocalChanges(channelId) || !preloaded.snapshot) return;
            const floor = historyRevisionFloor(historyBook.get(channelId));
            if (floor !== undefined && (preloaded.contentRevision === undefined || preloaded.contentRevision < floor)) {
              return;
            }
            if (isSparseTail() || !historyBook.get(channelId)?.messages.length) {
              const snapshot = requireSnapshot(preloaded);
              const base = historyBook.baseAtRead(channelId, getCatalogChannel?.(channelId));
              applyChannelHistory(snapshot, "merge", base);
            }
          });
        }
        if (held().length > 0) {
          ctx.onChannelSwitchMessages?.(channelId);
        }
        return true;
      }
      if (readPlan === "wait_socket_painted_grace") {
        const deadline = performance.now() + HUMAN_SOCKET_HISTORY_PAINTED_GRACE_MS;
        while (readStillCurrent(read) && performance.now() < deadline && socketWillServe()) {
          if (focusAnswered()) return true;
          await new Promise((resolve) => window.setTimeout(resolve, 8));
        }
        if (focusAnswered()) return true;
        if (!readStillCurrent(read)) return false;
      }
      try {
        // Incremental `afterSequence` catch-up strictly requires an authoritative
        // confirmed watermark (`confirmedHead` or revision-verified `manifestGap`).
        // Never infer a watermark from `latestSequence(held())`: when no confirmed
        // watermark exists, rebuild an authoritative `order=position` window instead
        // of querying past an unretrieved mid-document insert.
        const sparseTail = isSparseTail();
        const heldWindow = historyBook.get(channelId);
        const base = historyBook.baseAtRead(channelId, getCatalogChannel?.(channelId));
        const needsPositionCursor = Boolean(heldWindow?.hasOlderMessages && !heldWindow.olderPositionCursor);
        const confirmedHead = getAuthoritativeHistoryHead?.(channelId);
        // The address may have started a complete authorized open while IDB
        // was reading. Consume that same window instead of racing it with a
        // second HTTP read. Only do this for the initial disk snapshot.
        const openingReplica = manifestGap !== undefined && productTailCacheHydratedStampsRef.current.has(channelId);
        const useOpeningWindow = hasPreload && (
          openingReplica || (canAdoptIncompletePreload && (sparseTail || preloadCompletesMemory))
        );
        const afterSequence = authoritativeRebuild || useOpeningWindow
          ? undefined
          : resolveIncrementalCatchUpWatermark({
              confirmedHead,
              manifestGap,
              sparseTail,
              forceRefresh,
              tailContiguous: historyTailContiguous(channelId),
            });
        let replacement: { page: ChannelHistoryPage; mark: (id: string) => void } | undefined;
        let caughtUpRows: ChannelMessage[] = [];
        let rebuildAuthoritativeWindow = Boolean((authoritativeRebuild || (openingReplica && hasPreload) || (forceRefresh && afterSequence === undefined)) && held().length > 0);
        if (afterSequence !== undefined && afterSequence > 0) {
          // The revision the held rows were read at: rows after the tail only
          // complete them while no held row has changed since.
          const heldRevision = heldWindow?.contentRevision;
          const diskRevision = productTailCacheHydratedStampsRef.current.get(channelId)?.appliedContentRevision;
          const conditional = openingReplica && !forceRefresh && !needsPositionCursor &&
            diskRevision !== undefined && diskRevision === heldRevision;
          // Capture socket generation BEFORE the HTTP request starts so a
          // disconnect/reconnect during the fetch cannot claim tail contiguity.
          const markIncrementalTailRead = beginHistoryTailRead();
          let cursor = afterSequence;
          let heldRowsChanged = false;
          let stillHasMore = false;
          for (let pageIdx = 0; pageIdx < MAX_INCREMENTAL_CATCH_UP_PAGES; pageIdx += 1) {
            const newerPage = await fetchChannelHistoryQuery(accessToken, channelId, {
              limit: OLDER_HISTORY_LIMIT,
              afterSequence: cursor,
              ...(conditional && pageIdx === 0 ? { ifContentRevision: diskRevision, includeOpenBundle: true } : {}),
            });
            if (!readStillCurrent(read)) return false;
            // An edit, deletion or overflow made a delta unsafe. The same
            // response already contains the replacement plus its sidecars.
            if (newerPage.replacesWindow) {
              replacement = { page: newerPage, mark: markIncrementalTailRead };
              heldRowsChanged = true;
              break;
            }
            if (!base.acceptsDelta(newerPage)) {
              heldRowsChanged = true;
              break;
            }
            if (newerPage.messages.length > 0) {
              caughtUpRows.push(...newerPage.messages);
            }
            stillHasMore = newerPage.hasMore;
            if (!stillHasMore) break;
            const nextCursor = latestSequence(newerPage.messages);
            if (nextCursor <= cursor) break;
            cursor = nextCursor;
          }
          if (!stillHasMore && !heldRowsChanged && !forceRefresh && !needsPositionCursor) {
            // Merging never shrinks the window, and passing false keeps the
            // current hasOlderMessages untouched.
            adoptIncrementalHistory(channelId, caughtUpRows, markIncrementalTailRead);
            ctx.onChannelSwitchMessages?.(channelId);
            return true;
          }
          if (stillHasMore || heldRowsChanged) {
            // Too many missed rows for incremental catch-up, or a held row was
            // edited/hard-deleted (contentRevision moved): drop the partial
            // incremental batch and rebuild a clean authoritative tail window
            // so deleted rows never linger in a merged window.
            caughtUpRows = [];
            rebuildAuthoritativeWindow = true;
          }
          // A full incremental page can hide more rows beyond it, and a moved
          // content revision means a held row was edited or withdrawn; either
          // way resync with a full latest page.
          tailContiguity.forget(channelId);
        }
        const markFullTailRead = replacement?.mark ?? beginHistoryTailRead();
        const releaseOpeningHold = !replacement && !authoritativeRebuild && hasPreload
          ? historyPreloadRef.current.holdOpening?.(historyPreloadKey(accessToken, channelId))
          : undefined;
        try {
          const onlinePage = replacement?.page ?? await fetchChannelHistoryQuery(accessToken, channelId, {
            limit: INITIAL_HISTORY_LIMIT,
            ...(authoritativeRebuild ? { freshWindow: true } : {}),
          });
          if (!readStillCurrent(read)) return false;
          // A rejected response cannot certify a contiguous tail or release the disk barrier.
          const floor = historyRevisionFloor(historyBook.get(channelId));
          if (floor !== undefined && (onlinePage.contentRevision === undefined || onlinePage.contentRevision < floor)) return false;
          if (!rebuildAuthoritativeWindow && caughtUpRows.length && base.acceptsDelta(onlinePage)) {
            adoptIncrementalHistory(channelId, caughtUpRows, markFullTailRead);
          }
          let snapshot = requireSnapshot(onlinePage);
          // Check the displayed window *after* the fetch. Prepending may have
          // reached the start while the network tail was still in flight.
          if (needsHistoryPrefix(historyBook.get(channelId), snapshot)) {
            for (let i = 0; i < MAX_INCREMENTAL_CATCH_UP_PAGES && snapshotFields(snapshot).hasMore; i++) {
              const cursor = earliestPositionCursor(snapshotFields(snapshot).messages);
              if (!cursor?.beforeMessageId) return false;
              const older = await fetchChannelHistoryQuery(accessToken, channelId, {
                limit: OLDER_HISTORY_LIMIT, ...cursor, extendSnapshot: snapshot, signal: read,
              });
              if (!readStillCurrent(read) || !older.snapshot) return false;
              // A socket edit or removal may have advanced the floor during pagination.
              const currentFloor = historyRevisionFloor(historyBook.get(channelId));
              if (currentFloor !== undefined && (onlinePage.contentRevision ?? -1) < currentFloor) return false;
              snapshot = older.snapshot;
            }
          }
          applyChannelHistory(snapshot, rebuildAuthoritativeWindow ? "rebuild" : "merge", base);
          ctx.onChannelSwitchMessages?.(channelId);
          productTailCacheGapRef.current.delete(channelId);
          // This window is now network-authoritative; the hydration stamp
          // barrier only guards windows still made of disk bytes.
          productTailCacheHydratedStampsRef.current.delete(channelId);
          markFullTailRead(channelId);
          historyFailure = null;
          return true;
        } finally {
          releaseOpeningHold?.();
        }
      } catch (error) {
        if (readStillCurrent(read)) historyFailure = error;
        return false;
      }
    }

    async function readLatestHistory(forceRefresh = false, authoritativeRebuild = false): Promise<void> {
      const read = windowRead.signal;
      historyRefreshInFlightRef.current = true;
      try {
        const bridged = await bridgeLatestHistoryOnline(forceRefresh, authoritativeRebuild);
        if (!readStillCurrent(read)) return;
        // Guardrail P0#1: an authoritative 401/403/404 from Hub must fail closed immediately
        // even if `HistoryBook` still holds older messages from cache.
        if (!bridged && isChannelRevokedOrMissingError(historyFailure)) {
          ctx.onChannelAccessDenied?.(channelId);
          setHistoryError(null);
          setLoadingHistory(false);
          return;
        }
        // A read that failed says so where the messages would be, instead of
        // a skeleton that never ends; the periodic read keeps retrying.
        const failure = bridged || held().length > 0 ? null : historyFailure;
        setHistoryError(failure ? userErrorMessage(failure, "Couldn't load the document") : null);
        setLoadingHistory(!bridged && !failure && held().length === 0);
      } finally {
        if (!read.aborted) {
          historyRefreshInFlightRef.current = false;
        }
      }
    }

    let foregroundRefreshRunning = false;
    const stopForegroundRefresh = listenForForegroundRefresh(() => {
      if (foregroundRefreshRunning || !readStillCurrent()) return;
      foregroundRefreshRunning = true;
      // A prior focus response cannot prove that nothing was missed during
      // suspension. Fetch an authorized latest page without waiting for ping
      // timeout or the periodic history read.
      void bridgeLatestHistoryOnline(true).then((refreshed) => {
        if (refreshed && readStillCurrent()) {
          setHistoryError(null);
          setLoadingHistory(false);
        }
      }).finally(() => { foregroundRefreshRunning = false; });
    });
    const missingOpeningContext = Boolean(
      enteringChannel
      && cachedHistory?.messages.length
      && !cachedStale
      && userId
      && !historyBook.hasLocalChanges(channelId)
      && !hasOpeningContext(
        queryClient, userId, ctx.selectedSpaceId ?? "", channelId, cachedHistory, ctx.getOpeningContext?.(channelId),
      ),
    );
    if (!cachedHistory || missingOpeningContext) {
      if (!cachedHistory) setLoadingHistory(true);
      // Read the Hub now rather than waiting out the socket's grace period or
      // collapsing a message-only /tails window into standalone Memory waterfalls.
      preloadChannelHistory(channelId);
    }
    void readLatestHistory(false, preserveEdits);
    const stopWindowWatch = historyBook.subscribe((changed: string | null) => {
      if ((changed !== channelId && changed !== null) || historyBook.has(channelId)) return;
      // If the active window was intentionally evicted (e.g. channel permission
      // or space change), enter loading state immediately instead of flashing
      // "No messages yet." while the replacement read is in flight.
      setLoadingHistory(true);
      windowRead.abort();
      windowRead = new AbortController();
      void readLatestHistory();
    });
    const stopRefreshWatch = subscribeAuthoritativeRefresh?.((targetChannelId: string) => {
      if (targetChannelId !== channelId || selectedChannelIdRef.current !== channelId) return;
      if (held().length === 0) setLoadingHistory(true);
      windowRead.abort();
      windowRead = new AbortController();
      return readLatestHistory(true, true);
    });
    // The relay publishes after updating its live socket ref. A retry while
    // disconnected must not delay the first fallback by another 30 seconds.
    const stopFallback = whilePageActive(() => {
      let timer: number | undefined;
      const poll = () => {
        if (!relaySocketLive() && !historyRefreshInFlightRef.current) void readLatestHistory();
      };
      const sync = () => {
        const allowed = resolveIosThermalPolicy({
          wsPushLive: relaySocketLive(),
          paneActive: true,
          requestedClockMs: HISTORY_REFRESH_INTERVAL_MS,
        }).allowHttpHistoryPoll;
        if (allowed) timer ??= window.setInterval(poll, HISTORY_REFRESH_INTERVAL_MS);
        else {
          window.clearInterval(timer);
          timer = undefined;
        }
      };
      window.addEventListener("xmatrix:human-push", sync);
      sync();
      return () => {
        window.removeEventListener("xmatrix:human-push", sync);
        window.clearInterval(timer);
      };
    });
    // historyHeadSequence / readSequence intentionally omitted from deps: realtime
    // sends and WS echoes advance those fields on every message. Live watermarks are
    // read from channelsRef; the 30s interval refreshes without canceling painted
    // history on each outbound/inbound message.
    return () => {
      stopWindowWatch();
      stopRefreshWatch?.();
      windowRead.abort();
      stopForegroundRefresh();
      stopFallback();
    };
}
