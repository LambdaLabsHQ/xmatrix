"use client";
import { announceCatalogChange } from "./channel-catalog-refresh";
import { sameValue } from "../../lib/same-value";
import { requireSnapshot, snapshotFields, type HistoryRemoval, type HistorySnapshot } from "./channel-history-input";
import { createHistoryBook, historyRevisionFloor } from "./channel-history-book";
import { startHumanRelay } from "./human-relay";
import { createChannelReadCounts } from "./channel-read-counts";
import { useShellReadState } from "./use-shell-read-state";
import { useChannelReconcile } from "./use-channel-reconcile";
import { useShellLocationSync } from "./use-shell-location-sync";
import { useWorkingSpaceSync } from "./use-working-space-sync";
import {
  channelCatalogContentRevision,
  channelCatalogHeadSequence,
  channelFrameHistoryVersion,
  channelFrameRequiredVersion,
  isCachedHistoryStaleForChannel,
} from "./channel-history-warmup";
import {
  createRecentFlowEditSyncPool,
  prefetchVerifiedOpeningPageEdits,
} from "./departed-flow-edits";
import { hasOpeningContext, hasOpeningMemory, openingEditIds } from "./channel-opening-context";
import { needsHistoryPrefix, startChannelHistoryRead, type ChannelHistoryReadContext } from "./channel-history-read";
import { channelEventViews } from "./workspace-shell-presence";
import type { ChannelEventView } from "./realtime-channels";
import { createRealtimeCollection } from "./realtime-collection";
import { createRealtimeChannels } from "./instance-store";
import { createPresentedChannelTail } from "./presented-channel-tail";
import { createFastChannelSwitchStore } from "./fast-channel-switch-stage";
import { useMachineDaemonLoad } from "./use-machine-daemon-load";

import {
  advanceOpeningFrameVisit,
  applyChannelOpenBundleToCaches,
  hasVerifiedOpeningPageEdits,
  hydrateMissingWindowLayoutDeps,
  invalidateChannelOpenBundleSidecars,
  needsMoreOpeningRows,
  seedBundledPageEdits,
  seedEmptyConversationMemory,
  type PinnedOpeningFrameVisit,
} from "./channel-open-bundle-cache";
import { ChannelHistoryPreload } from "./channel-history-preload";
import {
  PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
  prefetchChannelPrivateConnectorResults,
} from "@/lib/private-connector-result";
import { useStartupBackgroundReady } from "./use-startup-background-ready";
import { nativeBackOwnsAnimation } from "./use-system-back";
import type { MobileListTransitionDriver } from "./use-mobile-list-transition";

import type {
  DesktopAgentPresetDiscovery,
  DesktopBridge,
  DesktopContext,
  DesktopDaemonStatus,
  DesktopRuntimeCheckResult,
  DesktopSetupStatus,
  DesktopUpdateStatus,
} from "@/lib/desktop/bridge";
import {
  CHANNEL_HISTORY_CACHE_MAX_AGE_MS,
  CHANNEL_HISTORY_CACHE_MAX_CHANNELS,
  CHANNEL_HISTORY_CACHE_MAX_MESSAGES,
  CHANNEL_ROW_INTENT_DWELL_MS,
  INITIAL_HISTORY_LIMIT,
  } from "./workspace-shell-constants";
import { reportChannelSwitchTiming } from "@/lib/startup-timing";
import { CHANNEL_SWITCH_WAIT_MS, channelSwitchScaleOf, type ChannelSwitchCache } from "@xmatrix/protocol";
import { sendHumanChannelFocus } from "./send-human-channel-focus";
import { canPrefetchInBackground, isMobilePowerClient } from "./mobile-dock-policy";
import { createChannelLive } from "./channel-live";
import { useChannelLiveWatch } from "./use-channel-live";
import { useChannelHistoryWarmup } from "./use-channel-history-warmup";
import { ReconnectingSocket, type SocketTransport } from "@/lib/connectivity/reconnecting-socket";
import {
  clearSharedHumanSocketUser,
  type HumanSocketTransport,
} from "@/lib/connectivity/human-socket-transport";
import {
  channelLastMessagePreviewFromEntry,
} from "./workspace-shell-formatters";
import { useMessageJump } from "./use-message-jump";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { NO_BUSY_INSTANCES } from "./agent-work-view";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "@/web/navigation";
import { useAuth } from "@/lib/auth-context";
import {
  announceEmbedChannelDisplayed,
  announceEmbedClearPageThread,
  announceEmbedPendingSends,
  isExtensionCompanion,
  isExtensionInlinePopover,
} from "@/lib/extension-embed";
import { untilCallerAborts } from "@/lib/query/caller-abort";
import { userErrorMessage } from "../../lib/user-facing-error";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import {
  historyPageProvesSequenceHead,
  resolveEffectivePresentedHead,
  type HistoryPositionCursor,
} from "@/components/dashboard/channel-history";
import { isTransientFailure } from "@/lib/query/api-client";
import {
  createOlderHistoryPrefetcher,
  isMessageBeforePositionCursor,
  OLDER_HISTORY_FETCH_TIMEOUT_MS,
  olderHistoryQueryScopeKey,
} from "./older-history-prefetch";
import { useScopedEffect } from "@/lib/lifecycle/use-scope";
import {
  accountId,
  channelKey,
  emptyDraft,
  hasAnyDraftAttachments,
} from "@/components/dashboard/composer-draft-algebra";
import { createComposerDraftAtom } from "@/components/dashboard/composer-draft-atom";
import { startWebBuildMonitor } from "@/lib/stale-build-reload";
import {
  purgeAgentTraceReplicas,
  type AgentTraceReplica,
} from "@/components/dashboard/agent-trace-replica";
import {
  type AgentTraceHistorySync,
} from "@/components/dashboard/agent-trace-on-demand";
import {
  exactChannelIdFromRouteKey,
  channelAppPath,
  resolveCachedSpaceIdForRouteKey,
  resolveChannelRouteKey,
  resolveSpaceRouteKey,
  routeChannelTarget,
  spaceAppPath,
} from "@/components/dashboard/channel-links";
import { rerankWorkspaceSearch, searchWorkspaceMessages } from "./workspace-message-search";
import type { WorkspaceSearchRerank } from "./use-search-rerank";
import {
  hydrateSyncStartupTailIfAdmitted,
  useWorkspaceShellTailCache,
} from "./use-workspace-shell-tail-cache";
import { removeRetiredBrowserReplica } from "@/lib/retired-browser-replica";
import { useHumanFocusHistoryHttpFallback, type ApplyFocusHistory } from "./use-human-focus-history-http-fallback";
import { humanPushConnected, invalidateWorkspaceResources, type WorkspaceResourceChange } from "./workspace-resource-push";
import { useSelectedChannelHeadCatchUp } from "./use-selected-channel-head-catch-up";
import { purgeAllClientDeviceData } from "@/lib/client-persistence-registry";
import { deleteCachedPageDocument, deleteCachedSpaceData } from "@/lib/pages/page-presentation-cache";
import { purgeProvisionalChannelSidecars } from "./channel-open-bundle-cache";
import { flowOpeningTarget, latestHistoryEntry, previewTime, type FlowOpeningTarget } from "./flow-preview";
import { type LiveChannel } from "@xmatrix/protocol";
import type {
  ChannelAttachment,
  ChannelMessage,
  ObservabilityEvent,
  SerializedAgent,
  ChannelSnapshot,
  SerializedMachineDaemon,
  SerializedSpace,
  SerializedWorkspace,
} from "@xmatrix/protocol";

import {
  AgentConfigDialogState,
  AgentConfigForm,
  AgentTraceHistoryPanelState,
  AgentTraceTarget,
  AppView,
  EMPTY_CHANNEL_HISTORY,
  EVENT_LIMIT,
  HISTORY_REFRESH_INTERVAL_MS,
  HUMAN_FOCUS_STABILITY_MS,
  OLDER_HISTORY_LIMIT,
  OutgoingMessage,
  WorkspaceMessageSearch,
  appRouteInfo,
  appViewPath,
  conversationViewOpen,
  pagesViewPath,
  SPLIT_TOOL_VIEWS,
  adminViewPath,
  agentsProfileEditPath,
  viewSelectionPath,
  pagesViewSelection,
  createMobileListFixture,
  currentBrowserLocation,
  currentLoginReturnPath,
  emptyAgentConfigForm,
  fetchChannelHistory,
  fetchEvents,
  fetchProjects,
  fetchSpacesForLanding,
  historyMessageCountEstimate,
  isLlmTraceEvent,
  isThreadChannel,
  metadataString,
  latestSequence,
  loginPathWithNext,
  persistWorkingSpace,
  readChannelMentionClearedAt,
  readChannelReadCounts,
  conversationAddress,
  readLastConversation,
  writeLastConversation,
  resolveCurrentSpaceId,
  spacesAuthorityReady,
  replaceBrowserPath,
  resolveSelectedChannelIdAfterChannelListChange,
  selectedChannelIdAfterRouteChange,
  sortChannels,
  timestampMs,
  updateChannelFreshInkReadState,
  useIsMobileViewport,
  writeWorkingSpaceCache,
} from "./workspace-shell-modules";
import { isFleetView } from "./workspace-shell-navigation";

import { useDesktopSidebarLayout } from "./use-desktop-sidebar-layout";
import { useShellDialogs } from "./use-shell-dialogs";
import { useChannelPins } from "./use-channel-pins";
import { readCountsFromHub } from "./channel-read-sync";
import { spaceLaunchTargetsQuery } from "./space-launch-targets-query";


const noPendingBundle = () => false;
const noBundleSubscription = () => () => {};

export function useWorkspaceShellState({ children }: { children?: React.ReactNode }) {

  const router = useRouter();

  const pathname = usePathname();

  const { user, session, loading, logout } = useAuth();

  const token = session?.access_token;

  const authenticatedUserId = user?.id || null;
  const queryClient = useQueryClient();
  const fetch = useXMatrixQueryFetch(authenticatedUserId);

  const [mobileListFixture] = useState(() => createMobileListFixture(pathname));

  const [browserPath, setBrowserPath] = useState(pathname);

  const routeInfo = useMemo(() => appRouteInfo(browserPath), [browserPath]);

  const exactRouteHistoryId = routeInfo.view === "messages"
    ? exactChannelIdFromRouteKey(routeInfo.channelKey || "") || routeInfo.legacyChannelId
    : routeInfo.conversationKey;

  const desktopBridge = useMemo(() => getDesktopBridge(), []);

  const desktopUpdateBridgeAvailable = Boolean(
    desktopBridge?.getUpdateStatus && desktopBridge?.onUpdateStatus
  );

  const knownDesktopEventIdsRef = useRef<Set<string>>(new Set());

  const nativeNotifiedMessageIdsRef = useRef<Set<string>>(new Set());

  const historyBook = useMemo(() => createHistoryBook({ maxMessages: CHANNEL_HISTORY_CACHE_MAX_MESSAGES,
    maxChannels: CHANNEL_HISTORY_CACHE_MAX_CHANNELS, maxAgeMs: CHANNEL_HISTORY_CACHE_MAX_AGE_MS, accountId: authenticatedUserId }),
  // One book per account: another account's rows are never in the book being read.
  [authenticatedUserId]);
  useEffect(() => { void historyBook.recoverChanges(); }, [historyBook]);

  const relayPushConnectedRef = useRef(false);

  const relaySocketRef = useRef<SocketTransport | null>(null);
  const relayReconnectAttemptRef = useRef(0);
  const humanConnectionRef = useRef<ReconnectingSocket<HumanSocketTransport> | null>(null);
  // The Human socket reads the token when it dials: a renewal must not drop a
  // working socket (the Hub closes it with 4401 when it needs a new token).
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const hasToken = Boolean(token);

  /** Pings the live Human socket now; a dead one closes after the pong timeout. */
  const relaySocketProbeRef = useRef<(() => void) | null>(null);

  const reconcileUnconfirmedOnReconnectRef = useRef<(() => void) | null>(null);

  const lastHumanFocusRequestRef = useRef<{
    socket: SocketTransport;
    channelId: string | null;
    sentAt: number;
  } | null>(null);

  const lastHumanHistoryResponseRef = useRef<{
    channelId: string;
    receivedAt: number;
  } | null>(null);

  const workspaceErrorRef = useRef<string | null>(null);

  const selectedChannelIdRef = useRef<string | null>(null);

  const historyChannelIdRef = useRef<string | null>(null);
  /** The Channel the history read last entered: a new selection scrolls to its tail once. */
  const enteredChannelIdRef = useRef<string | null>(null);

  const viewRef = useRef<AppView>("messages");

  const eventsRef = useRef<ObservabilityEvent[]>([]);


  const agentTraceHistoryBootstrapRef = useRef<AgentTraceHistorySync | null>(null);

  const channelReadStateUserIdRef = useRef<string | null>(null);
  const desktopBridgeRef = useRef<DesktopBridge | null>(desktopBridge);
  const [realtimeChannels] = useState(() => createRealtimeChannels(mobileListFixture?.channels ?? []));
  // Command handlers need the latest live list at the point of use. A
  // status report on its own should never materialize the whole list.
  const [channelsRef] = useState(() => ({ get current() { return realtimeChannels.getSnapshot(); } }));
  const spacesRef = useRef<SerializedSpace[]>([]);

  const routeSpaceIdRef = useRef<string | null>(null);

  const historyRefreshInFlightRef = useRef(false);


  const timelineScrollRef = useRef<HTMLDivElement | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Monotonic per-channel catalog high-water mark (head sequence & contentRevision)
  // scoped to the active user so a late catalog refresh rolling rev 2 -> 1 never
  // tricks stale-cache detection or warmup into admitting an older prewarm window.
  const catalogHighWaterRef = useRef<{
    userId: string | null;
    byChannel: Map<string, { headSequence: number; contentRevision?: number }>;
  }>({ userId: null, byChannel: new Map() });
  if (catalogHighWaterRef.current.userId !== (authenticatedUserId ?? null)) {
    catalogHighWaterRef.current = { userId: authenticatedUserId ?? null, byChannel: new Map() };
  }
  const mergeChannelHighWater = useCallback((
    channelId: string,
    channel: ChannelSnapshot | null | undefined,
  ): {
    readonly historyHeadSequence?: number;
    readonly lastMessageSequence?: number;
    readonly contentAuthority?: { readonly contentRevision?: number };
  } | undefined => {
    const byChannel = catalogHighWaterRef.current.byChannel;
    const prev = byChannel.get(channelId);
    const realtime = realtimeChannels.get(channelId);
    const nextHead = Math.max(
      prev?.headSequence ?? 0,
      channelCatalogHeadSequence(channel),
      channelCatalogHeadSequence(realtime),
    );
    const candidateRev = Math.max(
      channelCatalogContentRevision(channel) ?? 0,
      channelCatalogContentRevision(realtime) ?? 0,
    );
    const nextRev = candidateRev > 0
      ? Math.max(prev?.contentRevision ?? 0, candidateRev)
      : prev?.contentRevision;
    if (
      nextHead > (prev?.headSequence ?? 0)
      || (nextRev !== undefined && nextRev > (prev?.contentRevision ?? 0))
    ) {
      byChannel.set(channelId, {
        headSequence: nextHead,
        ...(nextRev !== undefined ? { contentRevision: nextRev } : {}),
      });
    }
    if (!channel && !realtime && !prev) return undefined;
    return {
      historyHeadSequence: nextHead,
      lastMessageSequence: nextHead,
      ...(nextRev !== undefined ? { contentAuthority: { contentRevision: nextRev } } : {}),
    };
  }, [realtimeChannels]);

  const historyPreloadRef = useRef(new ChannelHistoryPreload<Awaited<ReturnType<typeof fetchChannelHistory>>>());
  const setChannelsRef = useRef<((updater: (current: LiveChannel[]) => LiveChannel[]) => void) | null>(null);
  const historyPreloadKey = useCallback((accessToken: string, channelId: string) =>
    JSON.stringify([authenticatedUserId, accessToken, channelId]), [authenticatedUserId]);

  const schedulePersistOnSidecarsRef = useRef<((channelId: string) => void) | null>(null);

  const applyFetchedChannelSidecars = useCallback((
    channelId: string,
    page: Awaited<ReturnType<typeof fetchChannelHistory>>,
    fallbackSpaceId: string | null | undefined,
  ): string | null | undefined => {
    const spaceId = page.openBundle?.spaceId ?? fallbackSpaceId;
    if (!authenticatedUserId) return spaceId;
    let touched = false;
    if (page.openBundle) {
      applyChannelOpenBundleToCaches(queryClient, authenticatedUserId, page.openBundle, page.contentRevision);
      touched = true;
    }
    if (page.emptyMemoryContext && spaceId) {
      seedEmptyConversationMemory(queryClient, authenticatedUserId, spaceId, channelId);
      touched = true;
    }
    if (page.pageEdits && typeof page.contentRevision === "number") {
      seedBundledPageEdits(queryClient, authenticatedUserId, channelId, page.pageEdits, undefined, page.contentRevision);
      touched = true;
    }
    if (touched && historyBook.has(channelId)) {
      schedulePersistOnSidecarsRef.current?.(channelId);
    }
    return spaceId;
  }, [authenticatedUserId, historyBook, queryClient]);

  /**
   * Starts reading a Channel's latest page before its timeline asks for it.
   * The history read takes this page instead of waiting on the socket, so an
   * uncached Channel paints one Hub round trip after the reader's intent.
   */
  const preloadChannelHistory = useCallback((channelId: string, priority: RequestInit["priority"] = "high") => {
    if (!token || !authenticatedUserId) return;
    const heldWindow = historyBook.get(channelId);
    const catalogVersion = mergeChannelHighWater(channelId, undefined);
    const windowUpToDate = Boolean(
      heldWindow
      && heldWindow.messages.length > 0
      && !isCachedHistoryStaleForChannel(heldWindow, catalogVersion)
      && !(heldWindow.hasOlderMessages && needsMoreOpeningRows(heldWindow.messages)),
    );
    const channelSpaceId = realtimeChannels.get(channelId)?.spaceId ?? routeSpaceIdRef.current ?? "";
    // Channels prewarmed by `/api/channels/tails` with `has_page_edits=true` or linked Memory
    // have messages cached but lack Memory links/trail/edits/revisions; let hover/pointerdown
    // fetch the single batched `openBundle` so clicking avoids a multi-wave browser waterfall.
    // Channels proven empty (`emptyMemoryContext=true`) or previously opened already have both
    // queries seeded in `queryClient` and keep their 0-RTT fast path.
    const hasMemoryContextCached = hasOpeningMemory(queryClient, authenticatedUserId, channelSpaceId, channelId);
    const key = historyPreloadKey(token, channelId);
    if (windowUpToDate && hasMemoryContextCached && !historyPreloadRef.current.isWarming(key)) {
      const heldMessages = heldWindow!.messages;
      const agentIds = openingEditIds(heldWindow!);
      if (
        heldWindow!.contentRevision !== undefined
        && !hasVerifiedOpeningPageEdits(queryClient, authenticatedUserId, channelId, heldWindow!.contentRevision, agentIds)
      ) {
        prefetchVerifiedOpeningPageEdits({
          client: queryClient,
          userId: authenticatedUserId,
          spaceId: channelSpaceId,
          channelId,
          revision: heldWindow!.contentRevision,
          ids: agentIds,
          token,
        });
      }
      void prefetchChannelPrivateConnectorResults(queryClient, {
        userId: authenticatedUserId, token, channelId, messages: heldMessages,
      });
      return;
    }
    historyPreloadRef.current.start(key, async (signal, warmup) => {
      // Both paths request the same initial position window with its full bundle.
      // Leaving a hover stops only this waiter, never the sidebar's read.
      const page = warmup
        ? await untilCallerAborts(warmup, signal)
        : await fetchChannelHistory(token, channelId, {
            limit: INITIAL_HISTORY_LIMIT, priority, includeOpenBundle: true, signal,
          });
      signal.throwIfAborted();
      // The catalog may have advanced since hover. Do not install an older
      // speculative bundle while the selected window is being rebuilt.
      if (isCachedHistoryStaleForChannel(page, mergeChannelHighWater(channelId, undefined))) return page;
      const spaceId = applyFetchedChannelSidecars(
        channelId,
        page,
        realtimeChannels.get(channelId)?.spaceId ?? routeSpaceIdRef.current,
      );
      await hydrateMissingWindowLayoutDeps({
        queryClient,
        userId: authenticatedUserId,
        spaceId,
        channelId,
        token,
        messages: page.messages,
        signal,
      });
      if (page.messages.length > 0 && selectedChannelIdRef.current !== channelId) {
        prewarmTimelineHandlerRef.current?.(channelId, page.messages);
      }
      return page;
    });
  }, [applyFetchedChannelSidecars, realtimeChannels, historyBook, authenticatedUserId, mergeChannelHighWater, historyPreloadKey, queryClient, token]);

  const authoritativeHistoryHeadRef = useRef<Map<string, number>>(new Map());
  const noteAuthoritativeHistoryHead = useCallback((channelId: string, headSequence: number | undefined) => {
    if (typeof headSequence !== "number" || !Number.isSafeInteger(headSequence) || headSequence < 0) return;
    const prev = authoritativeHistoryHeadRef.current.get(channelId) ?? 0;
    if (headSequence > prev) authoritativeHistoryHeadRef.current.set(channelId, headSequence);
  }, []);
  const noteConsecutiveSequenceHead = useCallback((channelId: string, sequence: number | undefined) => {
    if (typeof sequence !== "number" || !Number.isSafeInteger(sequence) || sequence < 1) return;
    const prev = authoritativeHistoryHeadRef.current.get(channelId);
    if (prev !== undefined && sequence === prev + 1) {
      authoritativeHistoryHeadRef.current.set(channelId, sequence);
    }
  }, []);
  const getAuthoritativeHistoryHead = useCallback((channelId: string): number | undefined => (
    authoritativeHistoryHeadRef.current.get(channelId)
  ), []);

  const olderHistoryPrefetcher = useMemo(() => createOlderHistoryPrefetcher(), []);
  useEffect(() => {
    olderHistoryPrefetcher.invalidateAll();
  }, [authenticatedUserId, olderHistoryPrefetcher]);

  const fetchChannelHistoryQuery = useCallback<ChannelHistoryReadContext["fetchChannelHistoryQuery"]>(async (
    accessToken, channelId, { freshWindow, ...options },
  ) => {
    // The usual older-page cache belongs to the displayed revision. This
    // continuation is bound to a pending tail, never cache it as a standalone page.
    if (options.extendSnapshot) return fetchChannelHistory(accessToken, channelId, options);
    const channelSnapshot = realtimeChannels.get(channelId);
    const required = mergeChannelHighWater(channelId, channelSnapshot);
    const knownHead = channelCatalogHeadSequence(required);
    // Use the same lower bounds as the frame gate, including an edit that
    // kept the head unchanged. The last HTTP page may still be older.
    const contentRevision = Math.max(
      olderHistoryQueryScopeKey(historyBook.get(channelId)?.contentRevision),
      channelCatalogContentRevision(required) ?? 0,
    );
    const { signal: callerSignal, ...sharedOptions } = options;
    const isSequenceOlderQuery = options.beforeSequence !== undefined;
    const isPositionOlderQuery = options.beforePosition !== undefined;
    const isOlderPageQuery = isSequenceOlderQuery || isPositionOlderQuery;
    const queryScopeHead = isSequenceOlderQuery
      ? 0
      : isPositionOlderQuery
        ? contentRevision
        : knownHead;
    const data = await untilCallerAborts(queryClient.fetchInfiniteQuery({
      queryKey: xmatrixQueryKeys.domain(
        { userId: authenticatedUserId || "anonymous" },
        "message-history",
        [channelId, queryScopeHead, contentRevision, options.limit, options.before ?? null,
          options.beforeSequence ?? null, options.afterSequence ?? null, options.ifContentRevision ?? null,
          options.beforePosition ?? null, options.beforeMessageId ?? null,
          // Concurrent repairs can share a read, never an earlier open or hover.
          ...(freshWindow ? ["repair"] : [])],
      ),
      networkMode: "always",
      ...(isOlderPageQuery
        ? { retry: (failureCount: number, error: unknown) => failureCount < 1 && isTransientFailure(error) }
        : {}),
      queryFn: async ({ signal }) => {
        if (!freshWindow && options.limit === INITIAL_HISTORY_LIMIT && options.before === undefined &&
            options.beforeSequence === undefined && options.beforePosition === undefined &&
            options.afterSequence === undefined) {
          const preloaded = await historyPreloadRef.current.take(
            historyPreloadKey(accessToken, channelId), () => mergeChannelHighWater(channelId, undefined),
          );
          if (preloaded) {
            void prefetchChannelPrivateConnectorResults(queryClient, {
              userId: authenticatedUserId, token: accessToken, channelId, messages: preloaded.messages,
              signal, timeoutMs: PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
            });
            return preloaded;
          }
        }
        const isInitialTail = options.limit === INITIAL_HISTORY_LIMIT && options.before === undefined &&
          options.beforeSequence === undefined && options.beforePosition === undefined &&
          options.afterSequence === undefined;
        const page = await fetchChannelHistory(accessToken, channelId, {
          ...sharedOptions,
          ...(isInitialTail ? { priority: "high" } : {}),
          ...(isOlderPageQuery && sharedOptions.timeoutMs === undefined
            ? { timeoutMs: OLDER_HISTORY_FETCH_TIMEOUT_MS }
            : {}),
          ...((isInitialTail || isPositionOlderQuery) ? { includeOpenBundle: true } : {}),
          signal,
        });
        const spaceId = applyFetchedChannelSidecars(
          channelId,
          page,
          channelSnapshot?.spaceId ?? routeSpaceIdRef.current,
        );
        await hydrateMissingWindowLayoutDeps({
          queryClient,
          userId: authenticatedUserId,
          spaceId,
          channelId,
          token: accessToken,
          messages: page.messages,
          prepending: isOlderPageQuery,
          signal,
        });
        return page;
      },
      initialPageParam: null,
      getNextPageParam: () => undefined,
      staleTime: freshWindow ? 0 : isOlderPageQuery ? 5 * 60_000 : 1_000,
    }), callerSignal);
    const page = data.pages[0];
    if (!page) throw new Error("Channel history query returned no page");
    const provesSequenceHead = historyPageProvesSequenceHead({
      hasMore: page.hasMore,
      afterSequence: page.replacesWindow ? undefined : options.afterSequence,
      beforeSequence: options.beforeSequence,
      beforePosition: options.beforePosition,
      before: options.before,
    });
    if (provesSequenceHead) {
      noteAuthoritativeHistoryHead(channelId, page.historyHeadSequence);
    } else if (
      options.beforeSequence === undefined &&
      options.beforePosition === undefined &&
      (options.afterSequence === undefined || page.replacesWindow) &&
      options.before === undefined &&
      !authoritativeHistoryHeadRef.current.has(channelId) &&
      typeof page.historyHeadSequence === "number" &&
      page.historyHeadSequence > 0 &&
      latestSequence(page.messages) >= page.historyHeadSequence
    ) {
      noteAuthoritativeHistoryHead(channelId, page.historyHeadSequence);
    }
    if (page.principalFreshInkReadState || page.principalAckedSequence !== undefined) {
      setChannelsRef.current?.((current) => updateChannelFreshInkReadState(
        current,
        channelId,
        page.principalFreshInkReadState,
        page.principalAckedSequence,
      ));
    }
    return page;
  }, [applyFetchedChannelSidecars, realtimeChannels, authenticatedUserId, historyBook, mergeChannelHighWater, historyPreloadKey, noteAuthoritativeHistoryHead, queryClient]);

  const timelineActiveRef = useRef(true);

  const timelinePinnedToBottomRef = useRef(true);

  const timelineScrollTopRef = useRef(0);

  const timelineBottomStickUntilRef = useRef(0);

  /** Disposer for the resize watcher that holds the bottom while a channel opens. */
  const timelineBottomStickCleanupRef = useRef<(() => void) | null>(null);

  const previousTimelineLengthRef = useRef(0);

  const lastTimelineScrollTargetRef = useRef<{ channelId: string | null; itemId: string }>({
    channelId: null,
    itemId: "",
  });

  const pendingChannelScrollRef = useRef<{
    channelId: string;
  } | null>(null);

  const desktopCliSessionSyncTokenRef = useRef("");

  const desktopSetupAutoOpenRef = useRef(false);

  const previousRouteSelectionRef = useRef<{
    routeChannelId: string | null;
    routeSpaceId: string | null;
    view: AppView;
  }>({ routeChannelId: null, routeSpaceId: null, view: "messages" });

  // Single functional source of truth for per-account, per-channel composer drafts.
  // Lifecycle events (mount/unmount/channel switch/view switch) never mutate draft state.
  const [composerDraftAtom] = useState(() =>
    createComposerDraftAtom({
      accountId: authenticatedUserId ? accountId(authenticatedUserId) : null,
      label: "workspace-shell-drafts",
    }),
  );

  const [view, setView] = useState<AppView>("messages");

  const [browserHash, setBrowserHash] = useState("");

  const channels = useSyncExternalStore(
    realtimeChannels.subscribeCatalog,
    realtimeChannels.getCatalogSnapshot,
    realtimeChannels.getCatalogSnapshot,
  );
  const setChannels = realtimeChannels.set;
  setChannelsRef.current = setChannels;
  const [spaces, setSpaces] = useState<SerializedSpace[]>(() => mobileListFixture?.spaces ?? []);

  // Who `spaces` is the answer for. An authoritative empty list is still an
  // answer, so `spaces.length` cannot express this — and the answer belongs to
  // the user, not to a JWT, so a token rotation must not retract it.
  const [spacesLoadedUserId, setSpacesLoadedUserId] = useState<string | null>(null);

  const [projects, setProjects] = useState<SerializedWorkspace[]>([]);

  const [events, setEventsState] = useState<ObservabilityEvent[]>([]);
  const setEvents = useCallback(
    (next: ObservabilityEvent[] | ((current: ObservabilityEvent[]) => ObservabilityEvent[])) => {
      if (typeof next === "function") {
        const resolved = next(eventsRef.current);
        eventsRef.current = resolved;
        setEventsState(resolved);
      } else {
        eventsRef.current = next;
        setEventsState(next);
      }
    },
    [],
  );
  const [realtimeEventViews] = useState(() => createRealtimeCollection<ChannelEventView>());
  const [presentedChannelTail] = useState(createPresentedChannelTail);

  const [agentTraceReplicas, setAgentTraceReplicas] = useState<AgentTraceReplica[]>([]);

  const [realtimeAgents] = useState(() => createRealtimeCollection<SerializedAgent>([], agent => agent.name));
  const agents = useSyncExternalStore(
    realtimeAgents.subscribeCatalog,
    realtimeAgents.getCatalogSnapshot,
    realtimeAgents.getCatalogSnapshot,
  );

  const [machineDaemons, setMachineDaemons] = useState<SerializedMachineDaemon[]>([]);

  const [channelReadCounts] = useState(() => createChannelReadCounts(mobileListFixture?.readCounts));
  const setChannelReadCounts = channelReadCounts.set;

  const [channelMentionClearedAt, setChannelMentionClearedAt] = useState<Record<string, number>>({});

  const [channelReadCountsBaselineReady, setChannelReadCountsBaselineReady] = useState(Boolean(mobileListFixture));

  const [syncStartupSeed] = useState(() =>
    hydrateSyncStartupTailIfAdmitted({
      mobileListFixture,
      userId: user?.id,
      queryClient,
      historyBook,
      view: routeInfo.view,
      openingChannelId: exactRouteHistoryId,
      resolveOpeningChannelId: (catalog) => {
        const channelKey = routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey;
        if (!channelKey) return null;
        const spaceId = resolveCachedSpaceIdForRouteKey(catalog, routeInfo.spaceKey);
        return resolveChannelRouteKey(catalog, channelKey, spaceId)?.id ?? null;
      },
    }),
  );
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(syncStartupSeed.selectedChannelId);

  const {
    pendingMessageJumpRef,
    openingJumpTarget,
    messageJumpRevision,
    bumpMessageJumpRevision,
    highlightedMessageId,
    armMessageJumpHighlight,
    queueMessageJump,
    cancelMessageJump,
    beginMessageJumpSeek,
    finishMessageJumpSeek,
    timelineJumpRef,
    landMessageJump,
    isTimelineTailMessage,
    settleMessageJump,
  } = useMessageJump({ selectedChannelId, timelineScrollRef, setBrowserHash });

  /** The page open in the Pages view; a shared page link names it with `?page=`. */
  const [selectedPageId, setSelectedPageId] = useState<string | null>(() => pagesViewSelection(currentBrowserLocation()).pageId);
  const selectedPageIdRef = useRef(selectedPageId);
  selectedPageIdRef.current = selectedPageId;

  const [pendingExplicitSpaceId, setPendingExplicitSpaceId] = useState<string | null>(null);

  /* Mobile is chat-first: the messages view lands on the full-screen channel
     list, so we must NOT auto-pick channels[0]. Desktop keeps the sidebar +
     auto-selection. Read via ref inside selection resolvers (no re-render). */
  /** A conversation and its channel list trade places in the shell's own motion (use-mobile-list-transition). */
  const mobileListTransitionRef = useRef<MobileListTransitionDriver | null>(null);

  /* A phone has no navigation stack: the one change that moves is a
     conversation and its channel list trading places, drawn in the page
     (use-mobile-list-transition); the dock tabs slide on their own
     (use-dock-tab-slide). Every other screen change (a search result, a link
     from one conversation to another) lands in place, with no page sliding in
     over the last. */
  const runMobileScreenTransition = useCallback((
    direction: "forward" | "back",
    update: () => void
  ) => {
    if (nativeBackOwnsAnimation()) {
      update();
      return;
    }
    const driver = mobileListTransitionRef.current;
    if (driver?.run(direction, update)) return;
    update();
  }, []);

  /* working workspace (last space the user was in): seeded synchronously from
     the localStorage mirror, reconciled from the cloud on mount. */
  const [workingSpaceId, setWorkingSpaceId] = useState<string | null>(null);

  const [workingSpaceLoaded, setWorkingSpaceLoaded] = useState(false);

  const persistedWorkingSpaceRef = useRef<string | null>(null);

  const workingSpaceRedirectedRef = useRef(false);

  // The open conversation's rows are its window in the book: there is no copy to keep in step.
  const history = useSyncExternalStore(historyBook.subscribe, () => historyBook.document(selectedChannelId)?.messages ?? EMPTY_CHANNEL_HISTORY,
    () => EMPTY_CHANNEL_HISTORY);
  const hasOlderMessages = useSyncExternalStore(historyBook.subscribe,
    () => historyBook.get(selectedChannelId)?.hasOlderMessages ?? false, () => false);
  const olderPositionCursor = useSyncExternalStore(historyBook.subscribe,
    () => historyBook.get(selectedChannelId)?.olderPositionCursor, () => undefined);
  /** The rows of the Channel the timeline presents. */
  const presentedHistory = useCallback(() => historyBook.document(historyChannelIdRef.current)?.messages ?? EMPTY_CHANNEL_HISTORY, [historyBook]);

  const [historyCacheRevision, setHistoryCacheRevision] = useState(0);

  /** The live socket's connection, as state: a new one may leave cached windows behind. */
  const [connectedSocket, setConnectedSocket] = useState<object | null>(null);


  const [loadingWorkspace, setLoadingWorkspace] = useState(!mobileListFixture);

  const [loadingHistory, setLoadingHistory] = useState(false);

  // Scoped by channelId so a slow older-page request on a departed channel
  // never shows a spinner or blocks pagination on the newly selected channel.
  const [olderLoadingChannelId, setOlderLoadingChannelId] = useState<string | null>(null);
  const olderLoading = Boolean(selectedChannelId && olderLoadingChannelId === selectedChannelId);
  const [olderErrorChannelId, setOlderErrorChannelId] = useState<string | null>(null);
  const olderLoadFailed = Boolean(selectedChannelId && olderErrorChannelId === selectedChannelId);


  // Lifecycle requests still being sent, by Instance: each Instance waits only
  // on its own request, so several can be stopped one after another.
  const [stoppingAgentInstanceIds, setStoppingAgentInstanceIds] = useState<ReadonlySet<string>>(NO_BUSY_INSTANCES);

  const [reborningAgentInstanceIds, setReborningAgentInstanceIds] = useState<ReadonlySet<string>>(NO_BUSY_INSTANCES);

  const [renamingChannelId, setRenamingChannelId] = useState<string | null>(null);

  const [updatingChannelVisibilityId, setUpdatingChannelVisibilityId] = useState<string | null>(null);

  const [outgoingMessages, setOutgoingMessages] = useState<OutgoingMessage[]>([]);

  /** messageId → clientMessageId so confirmed rows keep the same React key as the pending row. */
  const outboundClientIdsByMessageIdRef = useRef(new Map<string, string>());

  /** Stable preview for outbound rows (local sentAt + attachment data URLs) so confirm does not flash. */
  const outboundPreviewByClientIdRef = useRef(
    new Map<string, { sentAt: string; attachments: ChannelAttachment[] }>()
  );

  /** Deduplicate eager thread creation with a send that starts before it completes. */

  const outgoingMessagesRef = useRef<OutgoingMessage[]>([]);

  outgoingMessagesRef.current = outgoingMessages;

  const [error, setError] = useState<string | null>(null);

  workspaceErrorRef.current = error;

  const [historyError, setHistoryError] = useState<string | null>(null);

  const [agentsError, setAgentsError] = useState<string | null>(null);

  const [spacesError, setSpacesError] = useState<string | null>(null);

  const [spaceCreateError, setSpaceCreateError] = useState<{ text: string; code?: string } | null>(null);

  const [mobileChannelDetailsOpen, setMobileChannelDetailsOpen] = useState(false);

  const [desktopContext, setDesktopContext] = useState<DesktopContext | null>(null);

  const [desktopDaemonStatus, setDesktopDaemonStatus] = useState<DesktopDaemonStatus | null>(null);

  const [desktopUpdateStatus, setDesktopUpdateStatus] = useState<DesktopUpdateStatus | null>(null);

  const [desktopSetupStatus, setDesktopSetupStatus] = useState<DesktopSetupStatus | null>(null);

  const [agentPresetDiscoveries, setAgentPresetDiscoveries] = useState<DesktopAgentPresetDiscovery[]>([]);

  const [loadingAgentPresetDiscoveries, setLoadingAgentPresetDiscoveries] = useState(false);

  const [localActionBusy, setLocalActionBusy] = useState<string | null>(null);

  const [localActionError, setLocalActionError] = useState<string | null>(null);

  const [runtimeCheck, setRuntimeCheck] = useState<DesktopRuntimeCheckResult | { presetId: string } | null>(null);

  const [checkingDesktopUpdates, setCheckingDesktopUpdates] = useState(false);

  // Why a thread reply did not land, carried per root message so the draft that
  // sent it can say so. See ThreadDraftComposer.

  const [agentTraceTarget, setAgentTraceTarget] = useState<AgentTraceTarget | null>(null);

  const agentTraceTargetRef = useRef<AgentTraceTarget | null>(null);

  agentTraceTargetRef.current = agentTraceTarget;

  const [agentTraceHistoryPanelState, setAgentTraceHistoryPanelState] =
    useState<AgentTraceHistoryPanelState | null>(null);

  const [agentTraceHistoryBootstrapRevision, setAgentTraceHistoryBootstrapRevision] = useState(0);

  const cancelAgentTraceHistoryBootstrap = useCallback(() => {
    agentTraceHistoryBootstrapRef.current?.cancel();
    agentTraceHistoryBootstrapRef.current = null;
  }, []);

  const reconcileAgentTraceChannelAccess = useCallback((
    nextChannels: ChannelSnapshot[],
    options: { revalidateAll?: boolean } = {}
  ) => {
    const allowedChannelIds = new Set(nextChannels.map((channel) => channel.id));
    setAgentTraceReplicas((current) => options.revalidateAll
      ? []
      : current.filter((replica) => allowedChannelIds.has(replica.scope.channelId))
    );
    const currentTarget = agentTraceTargetRef.current;
    if (currentTarget?.channelId && !allowedChannelIds.has(currentTarget.channelId)) {
      cancelAgentTraceHistoryBootstrap();
      setAgentTraceHistoryPanelState(null);
      setAgentTraceTarget(null);
    } else if (currentTarget && options.revalidateAll) {
      cancelAgentTraceHistoryBootstrap();
      setAgentTraceHistoryPanelState(null);
      setAgentTraceHistoryBootstrapRevision((current) => current + 1);
    }
  }, [cancelAgentTraceHistoryBootstrap]);

  const invalidateAgentTraceChannels = useCallback((
    channelIds: readonly string[],
    currentTargetAction: "reload" | "close"
  ) => {
    const affected = new Set(channelIds);
    if (affected.size === 0) return;
    setAgentTraceReplicas((current) => purgeAgentTraceReplicas(current, { channelIds }));
    const currentTarget = agentTraceTargetRef.current;
    if (!currentTarget) return;
    if (currentTarget.channelId && !affected.has(currentTarget.channelId)) return;
    cancelAgentTraceHistoryBootstrap();
    setAgentTraceHistoryPanelState(null);
    if (currentTargetAction === "close" && currentTarget.channelId) {
      setAgentTraceTarget(null);
    } else {
      setAgentTraceHistoryBootstrapRevision((current) => current + 1);
    }
  }, [cancelAgentTraceHistoryBootstrap]);

  const [agentConfigDialog, setAgentConfigDialog] = useState<AgentConfigDialogState | null>(null);

  const [agentConfigForm, setAgentConfigForm] = useState<AgentConfigForm>(() => emptyAgentConfigForm());

  const [savingAgentConfig, setSavingAgentConfig] = useState(false);

  const [deletingAgentId, setDeletingAgentId] = useState<string | null>(null);

  // A new conversation starts from a composer: what should happen, sent.
  const [composingConversation, setComposingConversation] = useState(false);
  // Conversations shown and open while the Hub still creates them: their ids
  // are known before it answers, and what needs them to exist waits on these.
  const channelCreationsRef = useRef(new Map<string, Promise<ChannelSnapshot>>());
  const [creatingChannelIds, setCreatingChannelIds] = useState<ReadonlySet<string>>(() => new Set());
  // The draft belongs to Messages: any other destination (rail, route, Back)
  // drops it, so it neither covers that view nor comes back on return.
  useEffect(() => {
    if (view !== "messages") setComposingConversation(false);
  }, [view]);

  const isMobileViewport = useIsMobileViewport();
  const isMobileViewportRef = useRef(isMobileViewport);
  useLayoutEffect(() => {
    isMobileViewportRef.current = isMobileViewport;
  }, [isMobileViewport]);

  const {
    workspaceSearchOpen,
    workspaceSearchHere,
    setWorkspaceSearchOpen,
    openWorkspaceSearch,
  } = useShellDialogs(isMobileViewport);

  const [renamingSpaceId, setRenamingSpaceId] = useState<string | null>(null);

  const [newSpaceName, setNewSpaceName] = useState("");

  const [creatingSpace, setCreatingSpace] = useState(false);


  const {
    desktopSidebarWidth,
    resizingDesktopSidebar,
    startDesktopSidebarResize,
    handleDesktopSidebarResizeKey,
  } = useDesktopSidebarLayout();

  const openChannelRevalidation = useMemo(() => {
    type Listener = (channelId: string) => Promise<void> | void;
    const listeners = new Set<Listener>();
    return {
      async request(channelId: string) {
        await Promise.all(Array.from(listeners, (listener) => Promise.resolve(listener(channelId))));
      },
      subscribe(listener: Listener) {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
      },
    };
  }, []);

  const clearChannelHistory = useCallback((channelId?: string): void => {
    const hadWindow = channelId !== undefined && historyBook.has(channelId);
    // Clear stale watermarks, revisions, disk cache, and query entries BEFORE
    // `historyBook.delete(...)`, because `delete()` synchronously notifies
    // `stopWindowWatch` to start the replacement history read.
    if (channelId === undefined) {
      tailContiguity.forget();
      authoritativeHistoryHeadRef.current.clear();
      olderHistoryPrefetcher.invalidateAll();
      queryClient.removeQueries({
        queryKey: xmatrixQueryKeys.domain(
          { userId: authenticatedUserId || "anonymous" },
          "message-history",
          [],
        ),
      });
    } else {
      tailContiguity.forget(channelId);
      authoritativeHistoryHeadRef.current.delete(channelId);
      olderHistoryPrefetcher.invalidateChannel(channelId);
      queryClient.removeQueries({
        queryKey: xmatrixQueryKeys.domain(
          { userId: authenticatedUserId || "anonymous" },
          "message-history",
          [channelId],
        ),
      });
    }
    purgeProductTailCacheChannel(channelId);
    if (channelId === undefined) {
      historyBook.delete();
    } else {
      historyBook.delete(channelId);
      // When no window was held yet, `historyBook.delete` does not notify
      // `stopWindowWatch`. If `removeQueries` just cancelled the active
      // channel's in-flight initial read, trigger an authoritative replacement
      // so the cancelled query neither reports a defect nor stalls empty.
      if (!hadWindow && selectedChannelIdRef.current === channelId) {
        void openChannelRevalidation.request(channelId);
      }
    }
    // The tail cache below consumes this callback, so its generation map and
    // purge callback (both stable) are declared after it and cannot be listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticatedUserId, historyBook, openChannelRevalidation, queryClient]);

  const invalidateStaleChannelHistory = useCallback((
    channelId: string,
    removal?: HistoryRemoval,
  ): void => {
    if (!historyBook.has(channelId) || (selectedChannelIdRef.current !== channelId && !historyBook.hasLocalChanges(channelId))) {
      clearChannelHistory(channelId);
      return;
    }
    // Keep the open conversation's painted rows on screen while an authoritative
    // window rebuilds in place, instead of deleting `historyBook` and flashing
    // an empty timeline / "No messages yet." between invalidation and HTTP reply.
    tailContiguity.forget(channelId);
    authoritativeHistoryHeadRef.current.delete(channelId);
    olderHistoryPrefetcher.invalidateChannel(channelId);
    purgeProductTailCacheChannel(channelId);
    queryClient.removeQueries({
      queryKey: xmatrixQueryKeys.domain(
        { userId: authenticatedUserId || "anonymous" },
        "message-history",
        [channelId],
      ),
    });
    historyBook.invalidate(channelId, removal);
    if (selectedChannelIdRef.current === channelId) void openChannelRevalidation.request(channelId);
    // `tailContiguity` and `purgeProductTailCacheChannel` are declared in the tail
    // cache hook below (same stable closure pattern as `clearChannelHistory`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticatedUserId, clearChannelHistory, historyBook, openChannelRevalidation, queryClient]);

  const syncChannelSummaryFromHistory = useCallback((channelId: string, messages: ChannelMessage[]) => {
    const messageCount = historyMessageCountEstimate(messages);
    const latestEntry = latestHistoryEntry(messages);
    const lastMessage = latestEntry
      ? channelLastMessagePreviewFromEntry(latestEntry)
      : undefined;
    const updatedAt = lastMessage?.editedAt ?? lastMessage?.sentAt;
    if (!messageCount && !updatedAt && !lastMessage) return;

    setChannels((current) => {
      let changed = false;
      const next = current.map((channel) => {
        if (channel.id !== channelId) return channel;
        const nextMessageCount = messageCount
          ? Math.max(channel.messageCount || 0, messageCount)
          : channel.messageCount;
        const nextUpdatedAt = updatedAt && timestampMs(updatedAt) > timestampMs(channel.updatedAt)
          ? updatedAt
          : channel.updatedAt;
        const nextLastMessage = lastMessage && (
          !channel.lastMessage ||
          previewTime(lastMessage) >= previewTime(channel.lastMessage)
        )
          ? (channel.lastMessage && sameValue(lastMessage, channel.lastMessage) ? channel.lastMessage : lastMessage)
          : channel.lastMessage;
        if (
          nextMessageCount === channel.messageCount &&
          nextUpdatedAt === channel.updatedAt &&
          nextLastMessage === channel.lastMessage
        ) {
          return channel;
        }
        changed = true;
        return {
          ...channel,
          messageCount: nextMessageCount,
          updatedAt: nextUpdatedAt,
          ...(nextLastMessage ? { lastMessage: nextLastMessage } : {}),
        };
      });
      return changed ? sortChannels(next) : current;
    });
  }, [setChannels]);

  const applyRemoteHistoryRef = useRef<((
    channelId: string,
    messages: ChannelMessage[],
    hasOlderMessages: boolean,
    clientMessageId?: string,
  ) => void) | null>(null);
  const applyRemoteDeleteRef = useRef<((channelId: string) => void) | null>(null);
  const applyRemoteSpaceEvictRef = useRef<((spaceId: string) => void) | null>(null);
  const [settledStartupCatalogKey, setSettledStartupCatalogKey] = useState<string | null>(null);

  const {
    tailContiguity, productTailCacheGapRef,
    productTailCacheHydratedStampsRef, productTailCacheStoreRef,
    relaySocketLive, recordHistoryTailBase, beginHistoryTailRead, historyTailContiguous, productTailCacheHydrationTick,
    scheduleProductTailCachePersist, holdProductTailCachePersistForSwitch, requestLiveChannelSnapshot,
    broadcastChannelUpsert, broadcastChannelDelete, broadcastSpaceEvict,
    broadcastOutgoingUpsert, broadcastOutgoingRemove, broadcastHistoryMessages,
    purgeProductTailCacheChannel,
    evictCachedCatalogChannel,
    cachedCatalogChannels, setCachedCatalogChannels, hydrateSpaceCatalog,
  } = useWorkspaceShellTailCache({
    user, token, queryClient, mobileListFixture, channels, channelsRef,
    getChannel: realtimeChannels.get,
    selectedChannelId,
    openingChannelId: exactRouteHistoryId,
    initialHydratedEntry: syncStartupSeed.hydratedEntry,
    resolveOpeningChannelId: (catalog) => {
      const channelKey = routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey;
      if (!channelKey) return null;
      const spaceId = resolveCachedSpaceIdForRouteKey(catalog, routeInfo.spaceKey);
      return resolveChannelRouteKey(catalog, channelKey, spaceId)?.id ?? null;
    },
    hasAuthoritativeCatalog: settledStartupCatalogKey !== null,
    setChannels,
    outgoingMessagesRef, setOutgoingMessages,
    historyBook,
    selectedChannelIdRef,
    historyChannelIdRef,
    relayPushConnectedRef, relaySocketRef, setLoadingHistory,
    invalidateStaleChannelHistory, syncChannelSummaryFromHistory,
    onRemoteHistoryMessages: (channelId, messages, hasOlderMessages, clientMessageId) =>
      applyRemoteHistoryRef.current?.(channelId, messages, hasOlderMessages, clientMessageId),
    onRemoteChannelDeleted: (channelId) => applyRemoteDeleteRef.current?.(channelId),
    onRemoteSpaceEvicted: (spaceId) => applyRemoteSpaceEvictRef.current?.(spaceId),
    onRemotePageEvicted: (spaceId, pageId) => {
      if (!authenticatedUserId) return;
      queryClient.removeQueries({
        queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId }, "page-document", [spaceId, pageId]),
        exact: true,
      });
      queryClient.setQueryData<Array<{ pageId: string }>>(
        xmatrixQueryKeys.domain({ userId: authenticatedUserId }, "page-tree", [spaceId]),
        (existing) => (existing ? existing.filter((entry) => entry.pageId !== pageId) : existing),
      );
      void deleteCachedPageDocument(authenticatedUserId, spaceId, pageId);
    },
  });

  schedulePersistOnSidecarsRef.current = scheduleProductTailCachePersist;

  /* What is on screen reads the cache for the open conversation, its threads
     (their counts under the root rows) and, in a thread, its parent. A cached
     history nothing shows must not re-render the shell: with many Agents
     posting, that was one render of everything per message anywhere. */
  const historyCacheIsShown = useCallback((channelId: string): boolean => {
    const selectedId = selectedChannelIdRef.current;
    if (!selectedId) return false;
    if (channelId === selectedId) return true;
    const channel = realtimeChannels.get(channelId);
    // Not known yet: no row of the open conversation can name it. The catalog
    // change that brings it takes the cache as it is then.
    if (!channel) return false;
    if (isThreadChannel(channel)) return metadataString(channel.metadata, "threadRootChannelId") === selectedId;
    const selected = realtimeChannels.get(selectedId);
    return !selected || metadataString(selected.metadata, "threadRootChannelId") === channelId;
  }, [realtimeChannels]);

  /* Each reader's own reads of the Channels here (channel-message-summary.ts):
     a new reader starts with none. */
  const {
    noteReadStateAnswered, clearChannels, reconcileInstances, viewerReadsOf,
  } = useChannelReconcile({
    user, realtimeChannels, setChannels, tokenRef, selectedChannelId,
  });

  /* What is on screen reads the book for the open conversation, its threads and,
     in a thread, its parent; a window nothing shows does not re-render the shell. */
  useEffect(() => historyBook.subscribe((channelId) => {
    if (channelId === null || historyCacheIsShown(channelId)) setHistoryCacheRevision((current) => current + 1);
  }), [historyBook, historyCacheIsShown]);

  const mergeAndRememberChannelHistory = useCallback((
    channelId: string,
    incoming: ChannelMessage[],
    nextHasOlderMessages?: boolean,
    summarize = true,
    olderPositionCursor?: HistoryPositionCursor,
    contentRevision?: number | null,
    olderBoundaryUnverified?: boolean,
  ) => {
    const held = historyBook.get(channelId);
    // An older/seek page can fill holes but cannot certify the existing tail.
    if (typeof contentRevision === "number" && held?.contentRevision !== undefined
      && contentRevision > held.contentRevision) void openChannelRevalidation.request(channelId);
    const { messages } = historyBook.merge(channelId, incoming, nextHasOlderMessages, {
      olderPositionCursor, olderBoundaryUnverified, sourceRevision: contentRevision,
    });
    if (summarize) syncChannelSummaryFromHistory(channelId, messages);
    scheduleProductTailCachePersist(channelId);
    return messages;
  }, [historyBook, openChannelRevalidation, scheduleProductTailCachePersist, syncChannelSummaryFromHistory]);

  applyRemoteHistoryRef.current = (channelId, incoming, nextHasOlderMessages, clientMessageId) => {
    if (incoming.length === 0) return;
    if (clientMessageId) {
      const confirmed = incoming[0];
      if (confirmed?.messageId) {
        outboundClientIdsByMessageIdRef.current.set(confirmed.messageId, clientMessageId);
      }
      setOutgoingMessages((current) =>
        current.filter((item) => item.clientMessageId !== clientMessageId)
      );
    } else {
      const incomingIds = new Set(incoming.map((item) => item.messageId));
      setOutgoingMessages((current) =>
        current.filter((item) => !incomingIds.has(item.clientMessageId))
      );
    }
    const held = historyBook.get(channelId);
    const heldCursor = held?.olderPositionCursor;
    if (heldCursor && incoming.some((message) => isMessageBeforePositionCursor(message, heldCursor))) {
      olderHistoryPrefetcher.invalidateChannel(channelId);
    }
    const preview = historyBook.mergePeer(channelId, incoming, nextHasOlderMessages);
    if (preview && preview !== held) syncChannelSummaryFromHistory(channelId, preview.messages);
    if (user?.id && selectedChannelIdRef.current === channelId) {
      historyChannelIdRef.current = channelId;
      setLoadingHistory(false);
    }
  };

  const {
    markSelectedChannelReadNow, queueChannelTimelineScroll, resetChannelReadSync, viewportExposureRef,
    observeChannelReadSequence, updateChannelReadCounts, readOnThisDevice, markChannelResponded,
    markChannelReadToSequence, handleTimelineMessageExposed,
  } = useShellReadState({
    user, setChannelReadCounts, setChannelMentionClearedAt, eventsRef, pendingChannelScrollRef,
    timelinePinnedToBottomRef, timelineScrollTopRef, timelineBottomStickUntilRef, accessTokenRef: tokenRef, channelsRef,
    realtimeChannels, selectedChannelIdRef, timelineActiveRef, viewRef, setChannels, noteReadStateAnswered, presentedHistory,
  });

  const invalidateSidecarsOnRevisionAdvance = useCallback((
    channelId: string,
    prevRevision: number | undefined,
    contentRevision: number | null | undefined,
  ) => {
    if (
      typeof contentRevision === "number"
      && typeof prevRevision === "number"
      && contentRevision > prevRevision
    ) {
      if (authenticatedUserId) {
        invalidateChannelOpenBundleSidecars(queryClient, authenticatedUserId, channelId);
      }
      void queryClient.invalidateQueries({
        predicate: (query) =>
          Array.isArray(query.queryKey)
          && query.queryKey.includes("page-message-edits")
          && query.queryKey.includes(channelId),
      });
    }
  }, [authenticatedUserId, queryClient]);

  const onChannelSwitchMessages = useCallback((channelId: string) => {
    const active = channelSwitchTimingRef.current;
    if (!active || active.channelId !== channelId || active.messagesMs !== undefined || typeof performance === "undefined") return;
    active.messagesMs = Math.max(0, performance.now() - active.startedAt);
  }, []);

  const applyChannelHistory = useCallback((
    snapshot: HistorySnapshot, mode: "merge" | "rebuild", base?: ReturnType<typeof historyBook.baseAtRead>,
  ) => {
    const { channelId, hasMore } = snapshotFields(snapshot);
    const held = historyBook.get(channelId);
    const window = historyBook.applyPage(snapshot, mode, base);
    if (mode === "rebuild" && window !== held) {
      olderHistoryPrefetcher.invalidateChannel(channelId);
      if (hasMore) authoritativeHistoryHeadRef.current.delete(channelId);
    }
    invalidateSidecarsOnRevisionAdvance(channelId, held?.contentRevision, window.contentRevision);
    if (window.messages.length > 0) onChannelSwitchMessages(channelId);
    syncChannelSummaryFromHistory(channelId, window.messages);
    scheduleProductTailCachePersist(channelId);
    if (window.messages.length > 0 && selectedChannelIdRef.current !== channelId) {
      prewarmTimelineHandlerRef.current?.(channelId, window.messages);
    }
  }, [historyBook, invalidateSidecarsOnRevisionAdvance, olderHistoryPrefetcher, onChannelSwitchMessages, scheduleProductTailCachePersist, syncChannelSummaryFromHistory]);

  const routeSpaceId = useMemo(
    () => resolveSpaceRouteKey(spaces, routeInfo.spaceKey),
    [routeInfo.spaceKey, spaces]
  );

  const routeChannelId = useMemo(
    () =>
      resolveChannelRouteKey(
        channels,
        routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey,
        routeSpaceId
      )?.id || null,
    [channels, routeInfo.channelKey, routeInfo.conversationKey, routeInfo.legacyChannelId, routeSpaceId]
  );

  const cachedRouteChannel = useMemo(() => {
    if (routeChannelId || !authenticatedUserId) return null;
    const key = routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey;
    if (!key) return null;
    const cachedSpaceId = routeSpaceId ?? resolveCachedSpaceIdForRouteKey(cachedCatalogChannels, routeInfo.spaceKey);
    return resolveChannelRouteKey(cachedCatalogChannels, key, cachedSpaceId);
  }, [
    authenticatedUserId,
    cachedCatalogChannels,
    routeChannelId,
    routeInfo.channelKey,
    routeInfo.conversationKey,
    routeInfo.legacyChannelId,
    routeInfo.spaceKey,
    routeSpaceId,
  ]);

  const authoritativeSelectedChannel = useMemo(
    () =>
      channels.find(channel => channel.id === selectedChannelId)
      ?? (selectedChannelId ? realtimeChannels.get(selectedChannelId) ?? null : null),
    [channels, realtimeChannels, selectedChannelId],
  );
  const provisionalSelectedChannel = useMemo(
    () => (
      !authoritativeSelectedChannel && authenticatedUserId && selectedChannelId
        ? cachedCatalogChannels.find(channel => channel.id === selectedChannelId) ?? null
        : null
    ),
    [authenticatedUserId, authoritativeSelectedChannel, cachedCatalogChannels, selectedChannelId],
  );
  const selectedChannel = authoritativeSelectedChannel ?? provisionalSelectedChannel;
  const selectedChannelProvisional = Boolean(provisionalSelectedChannel);

  const channelSwitchTimingRef = useRef<{
    userId: string | null;
    channelId: string;
    cache: ChannelSwitchCache;
    startedAt: number;
    checkpointClosed?: boolean;
    messagesMs?: number;
  } | null>(null);
  if (channelSwitchTimingRef.current && channelSwitchTimingRef.current.userId !== (authenticatedUserId ?? null)) {
    channelSwitchTimingRef.current = null;
  }

  const noteChannelSwitchIntent = useCallback((channelId: string, rowPress = false) => {
    if (!channelId || typeof performance === "undefined") return;
    const currentId = selectedChannelIdRef.current;
    if ((!currentId && !rowPress) || currentId === channelId) return;
    const now = performance.now();
    const existing = channelSwitchTimingRef.current;
    if (existing?.channelId === channelId && !rowPress && now - existing.startedAt < 500) {
      return;
    }
    holdProductTailCachePersistForSwitch();
    const cachedHistory = historyBook.get(channelId);
    const catalogVersion = mergeChannelHighWater(channelId, channelsRef.current.find((ch) => ch.id === channelId));
    const cachedStale = isCachedHistoryStaleForChannel(cachedHistory, catalogVersion);
    const underfilled = Boolean(cachedHistory?.hasOlderMessages && needsMoreOpeningRows(cachedHistory.messages));
    const channelSpaceId = realtimeChannels.get(channelId)?.spaceId
      ?? channelsRef.current.find((ch) => ch.id === channelId)?.spaceId
      ?? routeSpaceIdRef.current
      ?? "";
    const cachedWindowReady = Boolean(
      !cachedStale && cachedHistory?.messages.length && !underfilled && authenticatedUserId
      && hasOpeningContext(queryClient, authenticatedUserId, channelSpaceId, channelId, cachedHistory),
    );
    const preloadKey = token ? historyPreloadKey(token, channelId) : "";
    // Keyboard and search selection may arrive without a preceding hover.
    if (!cachedWindowReady && token && historyPreloadRef.current.isWarming(preloadKey)) {
      preloadChannelHistory(channelId);
    }
    const hasPriorPreload = Boolean(
      !cachedWindowReady && token && historyPreloadRef.current.has(preloadKey),
    );
    let adoptedSettledPreload = false;
    if (hasPriorPreload && !historyBook.hasLocalChanges(channelId)) {
      const settledPreload = historyPreloadRef.current.peekResolved(preloadKey, () => catalogVersion);
      if (settledPreload) {
        const floor = historyRevisionFloor(historyBook.get(channelId));
        if (floor === undefined || (settledPreload.contentRevision !== undefined && settledPreload.contentRevision >= floor)) {
          applyChannelHistory(
            requireSnapshot(settledPreload),
            "merge",
            historyBook.baseAtRead(channelId, catalogVersion),
          );
          adoptedSettledPreload = true;
        }
      }
    }
    // Row coverage governs a full cache hit, not the arrival of the first
    // current messages. A short tail can fill the viewport before /open.
    const messagesAlreadyPresent = Boolean(!cachedStale && cachedHistory?.messages.length);
    const cache: ChannelSwitchCache = cachedWindowReady ? "hit" : (hasPriorPreload ? "preload" : "miss");
    channelSwitchTimingRef.current = {
      userId: authenticatedUserId ?? null,
      channelId,
      cache,
      startedAt: now,
      checkpointClosed: document.hidden,
      ...(cache === "hit" || adoptedSettledPreload || messagesAlreadyPresent ? { messagesMs: 0 } : {}),
    };
  }, [applyChannelHistory, authenticatedUserId, channelsRef, historyBook, historyPreloadKey, holdProductTailCachePersistForSwitch, mergeChannelHighWater, preloadChannelHistory, queryClient, realtimeChannels, token]);

  const openProvisionalChannel = useCallback((channelId: string) => {
    if (!channelId) return;
    noteChannelSwitchIntent(channelId);
    setView("messages");
    setComposingConversation(false);
    setMobileChannelDetailsOpen(false);
    setHistoryError(null);
    setLoadingHistory(!historyBook.has(channelId));
    setSelectedChannelId(channelId);
  }, [historyBook, noteChannelSwitchIntent]);

  const revokeProvisionalChannel = useCallback((channelId: string, spaceId?: string | null) => {
    if (!channelId) return;
    evictCachedCatalogChannel(channelId, spaceId);
    broadcastChannelDelete(channelId);
    if (
      selectedChannelIdRef.current === channelId
      && !realtimeChannels.get(channelId)
      && !channelsRef.current.some(channel => channel.id === channelId)
    ) {
      setSelectedChannelId(null);
    }
  }, [broadcastChannelDelete, channelsRef, evictCachedCatalogChannel, realtimeChannels]);

  /**
   * Guardrail P0#1: once a Space's complete authoritative root catalog settles (`nextCursor === null`),
   * revoke any provisional cached channel in that Space that was never confirmed by the Hub.
   */
  const reconcileSettledSpaceCatalog = useCallback((spaceId: string, authoritativeChannelIds: ReadonlySet<string>) => {
    if (!spaceId) return;
    const stale = cachedCatalogChannels.filter(
      (row) => row.spaceId === spaceId && !authoritativeChannelIds.has(row.id) && !realtimeChannels.get(row.id),
    );
    for (const row of stale) {
      revokeProvisionalChannel(row.id, spaceId);
    }
  }, [cachedCatalogChannels, realtimeChannels, revokeProvisionalChannel]);

  const resolvedSpaceId = resolveCurrentSpaceId({
    pendingExplicitSpaceId,
    routeSpaceId,
    workingSpaceId,
    selectedChannelSpaceId: selectedChannel?.spaceId ?? null,
    spaces,
    spacesLoaded: spacesAuthorityReady(spacesLoadedUserId, authenticatedUserId),
  });

  const startupCatalogKey = token && authenticatedUserId
    ? JSON.stringify([authenticatedUserId, resolvedSpaceId]) : null;

  // Ask any already-running same-origin view (e.g. an open floating card when the
  // side panel opens) for its live authenticated channel + messages + pending sends
  // right on mount, so the first screen paints from live peer state with zero Hub RTT.
  const requestedLiveChannelId = useMemo(() => {
    const raw = routeInfo.view === "messages"
      ? routeInfo.channelKey || routeInfo.legacyChannelId
      : routeInfo.conversationKey;
    return raw ? routeChannelTarget(raw)?.channelId ?? null : null;
  }, [routeInfo.channelKey, routeInfo.conversationKey, routeInfo.legacyChannelId, routeInfo.view]);
  const requestedLiveChannelIdRef = useRef<string | null>(requestedLiveChannelId);
  requestedLiveChannelIdRef.current = requestedLiveChannelId;

  useEffect(() => {
    if (!user?.id || !requestedLiveChannelId) return;
    const hasChannel = realtimeChannels.get(requestedLiveChannelId);
    const hasRows = Boolean(historyBook.get(requestedLiveChannelId)?.messages.length) ||
      outgoingMessagesRef.current.some((item) => item.channelId === requestedLiveChannelId);
    if (!hasChannel || !hasRows) {
      requestLiveChannelSnapshot(requestedLiveChannelId);
    }
  }, [realtimeChannels, historyBook, user?.id, requestedLiveChannelId, requestLiveChannelSnapshot]);
  const hasChannelRoute = Boolean(routeInfo.channelKey || routeInfo.legacyChannelId);
  const startupHistoryChannelId = exactRouteHistoryId || routeChannelId;
  const isMessagesChannelRoute = routeInfo.view === "messages" && hasChannelRoute;
  const startupGateKey = token && authenticatedUserId
    ? view === "messages"
      ? isMessagesChannelRoute
        ? JSON.stringify([authenticatedUserId, routeInfo.channelKey, routeInfo.legacyChannelId])
        : startupCatalogKey
      : view === "pages"
        ? JSON.stringify(["pages", authenticatedUserId, resolvedSpaceId ?? ""])
        : null
    : null;
  const startupBackgroundReady = useStartupBackgroundReady(
    startupGateKey,
    view === "pages"
      ? Boolean(
          mobileListFixture || spacesError ||
          (spacesAuthorityReady(spacesLoadedUserId, authenticatedUserId) && (spaces.length === 0 || Boolean(resolvedSpaceId))),
        )
      : isMessagesChannelRoute
        ? Boolean(historyError || (selectedChannelId === startupHistoryChannelId && !loadingHistory))
        : Boolean(mobileListFixture || spacesError ||
          (spacesAuthorityReady(spacesLoadedUserId, authenticatedUserId) && spaces.length === 0) ||
          (resolvedSpaceId && startupCatalogKey && settledStartupCatalogKey === startupCatalogKey)),
  );

  const markNativeMessageNotified = useCallback((messageId: string | null | undefined) => {
    if (!messageId) return;
    const notified = nativeNotifiedMessageIdsRef.current;
    notified.add(messageId);
    if (notified.size > 500) {
      const [oldest] = notified;
      if (oldest) notified.delete(oldest);
    }
  }, []);

  desktopBridgeRef.current = desktopBridge;

  spacesRef.current = spaces;

  routeSpaceIdRef.current = routeSpaceId;

  useEffect(() => {
    if (pendingExplicitSpaceId && routeSpaceId === pendingExplicitSpaceId) {
      setPendingExplicitSpaceId(null);
    }
  }, [pendingExplicitSpaceId, routeSpaceId]);


  const [fastChannelSwitchStore] = useState(createFastChannelSwitchStore);
  const prewarmTimelineHandlerRef = useRef<((channelId: string, messages: readonly ChannelMessage[]) => void) | null>(null);
  const cancelFastChannelSwitch = useCallback(() => {
    fastChannelSwitchStore.cancel();
  }, [fastChannelSwitchStore]);
  useEffect(() => () => fastChannelSwitchStore.cancel(), [fastChannelSwitchStore]);

  useShellLocationSync({
    setComposingConversation, setMobileChannelDetailsOpen, setPendingExplicitSpaceId,
    setBrowserPath, pathname, setBrowserHash, setSelectedPageId, timelineActiveRef,
    timelineScrollRef, timelinePinnedToBottomRef, timelineScrollTopRef, markSelectedChannelReadNow, messagesEndRef,
    onCancelFastSwitch: cancelFastChannelSwitch,
  });

  /* working workspace: seed instantly from the localStorage mirror, then
     reconcile from the cloud (authoritative, cross-device). */
  useWorkingSpaceSync({
    user, token, setWorkingSpaceId, persistedWorkingSpaceRef, setWorkingSpaceLoaded,
  });

  useEffect(() => {
    setView(routeInfo.view);
  }, [routeInfo.view]);

  viewRef.current = view;

  useEffect(() => {
    selectedChannelIdRef.current = selectedChannelId;
  }, [selectedChannelId]);

  // The window being read is kept whole and never evicted.
  useLayoutEffect(() => historyBook.pin(selectedChannelId), [historyBook, selectedChannelId]);

  const recentFlowSyncPoolRef = useRef<ReturnType<typeof createRecentFlowEditSyncPool> | null>(null);
  const previousFlowRef = useRef<{ book: typeof historyBook; userId: string; id: string | null } | null>(null);
  useEffect(() => {
    if (!authenticatedUserId) {
      recentFlowSyncPoolRef.current?.dispose();
      recentFlowSyncPoolRef.current = null;
      previousFlowRef.current = null;
      return;
    }
    const pool = createRecentFlowEditSyncPool({
      book: historyBook,
      client: queryClient,
      userId: authenticatedUserId,
      token: () => tokenRef.current,
      onSynced: scheduleProductTailCachePersist,
    });
    recentFlowSyncPoolRef.current = pool;
    previousFlowRef.current = { book: historyBook, userId: authenticatedUserId, id: selectedChannelIdRef.current };
    return () => {
      pool.dispose();
      if (recentFlowSyncPoolRef.current === pool) recentFlowSyncPoolRef.current = null;
    };
  }, [authenticatedUserId, historyBook, queryClient, scheduleProductTailCachePersist]);

  useEffect(() => {
    const pool = recentFlowSyncPoolRef.current;
    const prior = previousFlowRef.current;
    if (!authenticatedUserId || !pool) return;
    previousFlowRef.current = { book: historyBook, userId: authenticatedUserId, id: selectedChannelId };
    if (!prior || prior.book !== historyBook || prior.userId !== authenticatedUserId || prior.id === selectedChannelId) {
      return;
    }
    pool.onChannelChange(
      prior.id,
      selectedChannelId,
      (channelId) => realtimeChannels.get(channelId)?.spaceId ?? routeSpaceIdRef.current,
    );
  }, [authenticatedUserId, historyBook, realtimeChannels, selectedChannelId]);

  useEffect(() => {
    if (view === "activity" && eventsRef.current !== events) {
      setEventsState(eventsRef.current);
    }
  }, [view, events]);

  useLayoutEffect(() => {
    // The previous channel's landing must not keep watching a container that
    // now holds another conversation.
    timelineBottomStickCleanupRef.current?.();
    if (!selectedChannelId) {
      pendingChannelScrollRef.current = null;
      return;
    }

    queueChannelTimelineScroll(selectedChannelId);
    previousTimelineLengthRef.current = 0;
  }, [queueChannelTimelineScroll, selectedChannelId]);

  useEffect(() => () => timelineBottomStickCleanupRef.current?.(), []);

  // History is user-scoped. Only wipe the in-memory timeline when the signed-in
  // human changes — never purge the durable disk tail cache here (user switches
  // and logouts manage the disk partition explicitly).
  useEffect(() => {
    historyBook.delete();
    tailContiguity.forget();
    authoritativeHistoryHeadRef.current.clear();
  }, [historyBook, tailContiguity, user?.id]);

  // Account-scoped draft hydration & isolation: switching accounts constructs a
  // brand-new DraftBook solely from the next account's storage slot.
  useEffect(() => {
    composerDraftAtom.setAccount(user?.id ? accountId(user.id) : null);
  }, [composerDraftAtom, user?.id]);

  // Flush the latest keystroke to sessionStorage on pagehide / visibility hidden
  // and tear down listeners & pending debounce timers via RAII Scope.
  useScopedEffect(
    "app",
    "workspace-shell-draft-persistence",
    (scope) => {
      composerDraftAtom.attachWindowPersistence(scope);
    },
    [composerDraftAtom],
  );

  // Electron can finish a version check before its window is even shown.
  // Keep that navigation intact and adopt the update after resting hidden.
  // Other clients can refresh an inert shell until sign-in completes.
  useEffect(() => startWebBuildMonitor({
    canReloadOnStart: () => desktopBridge?.client !== "desktop" && !tokenRef.current,
    canReloadQuietly: () =>
      outgoingMessagesRef.current.length === 0 && !historyBook.hasLocalChanges() &&
      !hasAnyDraftAttachments(composerDraftAtom.getBook()),
    onBeforeReload: () => composerDraftAtom.flush(),
  }), [composerDraftAtom, desktopBridge, historyBook]);

  useEffect(() => {
    if (!loading && !user) {
      router.replace(loginPathWithNext(currentLoginReturnPath(pathname || "/app")));
    }
  }, [loading, pathname, router, user]);

  useEffect(() => {
    if (exactRouteHistoryId) preloadChannelHistory(exactRouteHistoryId);
  }, [exactRouteHistoryId, preloadChannelHistory]);

  // A reader resting on a Channel row is about to open it: read it now.
  useEffect(() => {
    let dwell: ReturnType<typeof setTimeout> | undefined;
    const rowChannelId = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return "";
      const row = target.closest("[data-channel-row-id], [data-mobile-channel-row-id]");
      return row?.getAttribute("data-channel-row-id") || row?.getAttribute("data-mobile-channel-row-id") || "";
    };
    const onPointerOver = (event: PointerEvent) => {
      clearTimeout(dwell);
      const channelId = rowChannelId(event.target);
      if (!channelId || event.pointerType !== "mouse") return;
      dwell = setTimeout(() => preloadChannelHistory(channelId, "auto"), CHANNEL_ROW_INTENT_DWELL_MS);
    };
    const onPointerDown = (event: PointerEvent) => {
      const channelId = rowChannelId(event.target);
      if (!channelId) return;
      if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
        noteChannelSwitchIntent(channelId, true);
        if (
          channelSwitchTimingRef.current?.channelId === channelId
          && channelSwitchTimingRef.current.cache === "hit"
        ) {
          return;
        }
      }
      preloadChannelHistory(channelId);
    };
    document.addEventListener("pointerover", onPointerOver);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      clearTimeout(dwell);
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [noteChannelSwitchIntent, preloadChannelHistory]);

  useEffect(() => {
    const preload = historyPreloadRef.current;
    return () => preload.clear();
  }, []);

  useEffect(() => {
    hydrateSpaceCatalog(resolvedSpaceId);
  }, [hydrateSpaceCatalog, resolvedSpaceId]);

  for (const ch of channels) {
    mergeChannelHighWater(ch.id, ch);
  }
  const getCatalogChannelWithHighWater = useCallback((id: string) => {
    const listed = channelsRef.current.find((ch) => ch.id === id);
    return mergeChannelHighWater(id, listed);
  }, [channelsRef, mergeChannelHighWater]);
  const observeCatalogHighWater = useCallback((channel: ChannelSnapshot) => {
    mergeChannelHighWater(channel.id, channel);
  }, [mergeChannelHighWater]);

  const handleChannelHistoryWarmed = useCallback((channelId: string) => {
    scheduleProductTailCachePersist(channelId);
    const held = historyBook.get(channelId);
    if (!held?.messages.length) return;
    if (selectedChannelIdRef.current === channelId) onChannelSwitchMessages(channelId);
    else prewarmTimelineHandlerRef.current?.(channelId, held.messages);
  }, [historyBook, onChannelSwitchMessages, scheduleProductTailCachePersist]);

  const { warmChannels, warmSearchResults } = useChannelHistoryWarmup({
    historyPreloadRef,
    historyPreloadKey,
    token,
    userId: authenticatedUserId,
    queryClient,
    ready: Boolean(authenticatedUserId && startupBackgroundReady),
    spaceId: resolvedSpaceId,
    channels,
    selectedChannelId,
    selectedChannelIdRef,
    historyBook,
    socketConnection: connectedSocket,
    socketLive: relaySocketLive,
    historyTailContiguous,
    beginHistoryTailRead,
    onWarmed: handleChannelHistoryWarmed,
    noteAuthoritativeHistoryHead,
    getCatalogChannel: getCatalogChannelWithHighWater,
  });

  useEffect(() => {
    realtimeAgents.set([]);
    setEvents([]);
    setAgentTraceReplicas([]);
    if (!authenticatedUserId) {
      channelReadStateUserIdRef.current = null;
      resetChannelReadSync();
      viewportExposureRef.current = {};
      clearChannels();
      setChannelReadCounts({});
      setChannelMentionClearedAt({});
      setChannelReadCountsBaselineReady(false);
      return;
    }

    channelReadStateUserIdRef.current = null;
    resetChannelReadSync();
    viewportExposureRef.current = {};
    clearChannels();
    setChannelReadCountsBaselineReady(false);
    setChannelReadCounts(readChannelReadCounts(authenticatedUserId));
    setChannelMentionClearedAt(readChannelMentionClearedAt(authenticatedUserId));
  }, [viewportExposureRef, authenticatedUserId, clearChannels, resetChannelReadSync, realtimeAgents, setChannelReadCounts, setEvents]);

  /* A deleted or revoked Channel leaves every place that still holds it: the list,
     its history, drafts, sidecars, IDB catalog/tail mirrors, and peer tabs. */
  const forgetDeletedChannel = useCallback((channelId: string, { broadcast = true } = {}) => {
    const spaceId = realtimeChannels.get(channelId)?.spaceId
      ?? cachedCatalogChannels.find((row) => row.id === channelId)?.spaceId
      ?? null;
    invalidateAgentTraceChannels([channelId], "close");
    historyBook.delete(channelId);
    tailContiguity.forget(channelId);
    composerDraftAtom.updateChannel(channelKey(channelId), () => emptyDraft(), { persist: "immediate" });
    evictCachedCatalogChannel(channelId, spaceId);
    if (broadcast) broadcastChannelDelete(channelId);
    setOutgoingMessages((current) => current.filter((item) => item.channelId !== channelId));
    setChannels((current) => current.filter((channel) => channel.id !== channelId));
    announceCatalogChange({ kind: "structure" });
    if (selectedChannelIdRef.current === channelId) {
      historyChannelIdRef.current = null;
      setSelectedChannelId(null);
      if (isExtensionCompanion()) announceEmbedClearPageThread();
    }
    const route = appRouteInfo(currentBrowserLocation());
    const routeKey = route.channelKey || route.legacyChannelId;
    const named = resolveChannelRouteKey(channelsRef.current, routeKey,
      resolveSpaceRouteKey(spacesRef.current, route.spaceKey))?.id ?? exactChannelIdFromRouteKey(routeKey || "") ?? routeKey;
    if (named !== channelId) return;
    const list = spaceId ? `${spaceAppPath(spaceId, spacesRef.current)}/channels` : "/app";
    setHistoryError(null);
    replaceBrowserPath(list);
    setBrowserPath(list);
  }, [cachedCatalogChannels, channelsRef, composerDraftAtom, evictCachedCatalogChannel, realtimeChannels, historyBook, broadcastChannelDelete, tailContiguity, invalidateAgentTraceChannels, setChannels]);

  /** Guardrail P0#1: fail-closed purge of a deleted or revoked Space across memory, RQ, IDB, mirrors & peer tabs. */
  const purgeRevokedSpace = useCallback((spaceId: string, { broadcast = true } = {}) => {
    if (!spaceId) return;
    const affectedChannelIds = [...new Set([
      ...channelsRef.current.filter((channel) => channel.spaceId === spaceId).map((channel) => channel.id),
      ...cachedCatalogChannels.filter((channel) => channel.spaceId === spaceId).map((channel) => channel.id),
    ])];
    invalidateAgentTraceChannels(affectedChannelIds, "close");
    for (const channelId of affectedChannelIds) {
      historyBook.delete(channelId);
      tailContiguity.forget(channelId);
      composerDraftAtom.updateChannel(channelKey(channelId), () => emptyDraft(), { persist: "immediate" });
      purgeProductTailCacheChannel(channelId);
      purgeProvisionalChannelSidecars(queryClient, authenticatedUserId, channelId, spaceId);
    }
    setCachedCatalogChannels((current) => current.filter((row) => row.spaceId !== spaceId));
    setOutgoingMessages((current) => current.filter((item) => !affectedChannelIds.includes(item.channelId)));
    setChannels((current) => current.filter((channel) => channel.spaceId !== spaceId));
    setSpaces((current) => current.filter((space) => space.id !== spaceId));
    if (authenticatedUserId) {
      queryClient.removeQueries({
        queryKey: xmatrixQueryKeys.channels({ userId: authenticatedUserId, spaceId }),
      });
      queryClient.removeQueries({
        queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId }, "page-tree", [spaceId]),
        exact: true,
      });
      queryClient.removeQueries({
        queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId }, "page-document", [spaceId]),
      });
    }
    if (productTailCacheStoreRef.current) {
      void productTailCacheStoreRef.current.deleteSpaceData(spaceId);
    } else if (authenticatedUserId) {
      void deleteCachedSpaceData(authenticatedUserId, spaceId);
    }
    if (broadcast) broadcastSpaceEvict(spaceId);
    if (selectedChannelIdRef.current && affectedChannelIds.includes(selectedChannelIdRef.current)) {
      historyChannelIdRef.current = null;
      setSelectedChannelId(null);
      if (isExtensionCompanion()) announceEmbedClearPageThread();
    }
    announceCatalogChange({ kind: "structure" });
  }, [authenticatedUserId, broadcastSpaceEvict, cachedCatalogChannels, channelsRef, composerDraftAtom, historyBook, invalidateAgentTraceChannels, productTailCacheStoreRef, purgeProductTailCacheChannel, queryClient, setCachedCatalogChannels, setChannels, tailContiguity]);

  applyRemoteDeleteRef.current = (channelId) => forgetDeletedChannel(channelId, { broadcast: false });
  applyRemoteSpaceEvictRef.current = (spaceId) => purgeRevokedSpace(spaceId, { broadcast: false });

  // A validated focus delta or full page can win the race with the HTTP
  // history read. Both retire the disk barrier and mark the same first arrival.
  const onFocusHistoryApplied = useCallback((channelId: string) => {
    productTailCacheGapRef.current.delete(channelId);
    productTailCacheHydratedStampsRef.current.delete(channelId);
    onChannelSwitchMessages(channelId);
  }, [onChannelSwitchMessages, productTailCacheGapRef, productTailCacheHydratedStampsRef]);

  // A full focus page at a newer revision supersedes the previous window.
  // Merging it would keep rows removed while the socket was away. Appends
  // after the page's sequence watermark still belong to the live window.
  const applyFocusHistory = useCallback<ApplyFocusHistory>((channelId, page, heldRevision) => {
    const snapshot = requireSnapshot(page);
    const { contentRevision } = snapshotFields(snapshot);
    if (needsHistoryPrefix(historyBook.get(channelId), snapshot)) {
      void openChannelRevalidation.request(channelId);
      return;
    }
    if (heldRevision !== undefined && contentRevision !== undefined && contentRevision > heldRevision) {
      void queryClient.invalidateQueries({
        queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId || "anonymous" }, "message-history", [channelId]),
      });
      applyChannelHistory(snapshot, "rebuild");
    } else {
      applyChannelHistory(snapshot, "merge");
    }
    onFocusHistoryApplied(channelId);
  }, [applyChannelHistory, authenticatedUserId, historyBook, onFocusHistoryApplied, openChannelRevalidation, queryClient]);

  const humanHistoryFallback = useHumanFocusHistoryHttpFallback({
    token,
    selectedChannelIdRef,
    historyChannelIdRef,
    channelsRef,
    historyBook,
    applyHistory: applyFocusHistory,
    recordTailBase: recordHistoryTailBase,
    onChannelNotFound: forgetDeletedChannel,
    setHistoryError,
    setLoadingHistory,
  });

  // What the open Channel's Agents are writing now: held for this shell only, and gone with its socket.
  const [channelLive] = useState(createChannelLive);
  useChannelLiveWatch(channelLive, selectedChannel, realtimeChannels);

  useEffect(() => startHumanRelay({
    onFocusHistoryApplied, productTailCacheHydratedStampsRef, channelLive,
    isWarmingFlow: (channelId) => recentFlowSyncPoolRef.current?.has(channelId) ?? false,
    hasToken, user, relayReconnectAttemptRef, queryClient, realtimeChannels, realtimeAgents,
    invalidateAgentTraceChannels, clearChannelHistory, invalidateStaleChannelHistory, eventsRef, viewRef, setEventsState, relayPushConnectedRef,
    humanHistoryFallback, setAgentTraceReplicas, agentTraceTargetRef, cancelAgentTraceHistoryBootstrap,
    setAgentTraceHistoryPanelState, setAgentTraceHistoryBootstrapRevision, setConnectedSocket,
    tailContiguity, reconcileInstances, reconcileUnconfirmedOnReconnectRef, selectedChannelIdRef,
    historyChannelIdRef, lastHumanFocusRequestRef, channelReadStateUserIdRef, observeCatalogHighWater, observeChannelReadSequence,
    viewerReadsOf, setChannels, channelsRef, historyBook, mergeAndRememberChannelHistory, syncChannelSummaryFromHistory,
    reconcileAgentTraceChannelAccess, setSpaces, setAgentTraceTarget, setAgentsError,
    outboundClientIdsByMessageIdRef, spacesRef, setView, setSelectedChannelId, setBrowserPath, forgetDeletedChannel,
    onSpaceRevoked: purgeRevokedSpace,
    applyFocusHistory, recordHistoryTailBase, setHistoryError, setLoadingHistory, lastHumanHistoryResponseRef,
    setOutgoingMessages, broadcastOutgoingRemove, outgoingMessagesRef, outboundPreviewByClientIdRef,
    nativeNotifiedMessageIdsRef, noteAuthoritativeHistoryHead, getAuthoritativeHistoryHead, noteConsecutiveSequenceHead, desktopBridgeRef, routeSpaceIdRef, markNativeMessageNotified,
    queueChannelTimelineScroll, composerDraftAtom, requestedLiveChannelIdRef, relaySocketRef, scheduleProductTailCachePersist, tokenRef,
    humanConnectionRef, relaySocketProbeRef,
  }), [
    channelsRef,
    historyBook,
    viewerReadsOf,
    reconcileInstances,
    applyFocusHistory,
    cancelAgentTraceHistoryBootstrap,
    composerDraftAtom,
    clearChannelHistory,
    invalidateStaleChannelHistory,
    invalidateAgentTraceChannels,
    forgetDeletedChannel,
    purgeRevokedSpace,
    syncChannelSummaryFromHistory,
    mergeAndRememberChannelHistory,
    broadcastOutgoingRemove,
    noteAuthoritativeHistoryHead,
    getAuthoritativeHistoryHead,
    noteConsecutiveSequenceHead,
    observeChannelReadSequence,
    queueChannelTimelineScroll,
    recordHistoryTailBase,
    reconcileAgentTraceChannelAccess,
    humanHistoryFallback,
    tailContiguity,
    onFocusHistoryApplied,
    productTailCacheHydratedStampsRef,
    queryClient,
    realtimeAgents,
    realtimeChannels,
    observeCatalogHighWater,
    scheduleProductTailCachePersist,
    setChannels,
    hasToken,
    user, markNativeMessageNotified, channelLive,
  ]);

  // A token renewed while the socket is down (the Hub refused the old one)
  // dials at once; a working socket keeps running on the token it signed in with.
  useEffect(() => {
    if (token && !relayPushConnectedRef.current) humanConnectionRef.current?.replace();
  }, [token]);

  // Catch up when the socket connects, and restart the fallback polls when it drops.
  // TanStack reads refetchInterval only after a fetch. A failed redial says only
  // that the socket is still down: nothing to catch up on, and the polls run.
  useEffect(() => {
    let connected = humanPushConnected();
    const onPush = (event: Event) => {
      const next = (event as CustomEvent<{ connected: boolean }>).detail.connected;
      if (next === connected) return;
      connected = next;
      void invalidateWorkspaceResources(queryClient);
    };
    const onResource = (event: Event) => {
      const detail = (event as CustomEvent<WorkspaceResourceChange>).detail;
      void invalidateWorkspaceResources(queryClient, detail);
    };
    window.addEventListener("xmatrix:human-push", onPush);
    window.addEventListener("xmatrix:workspace-resource-changed", onResource);
    return () => {
      window.removeEventListener("xmatrix:human-push", onPush);
      window.removeEventListener("xmatrix:workspace-resource-changed", onResource);
    };
  }, [queryClient]);

  // One still being created has no history and takes no focus yet; both follow once it exists.
  const selectedChannelCreating = Boolean(selectedChannelId && creatingChannelIds.has(selectedChannelId));
  const lastMobileLeaveReconcileAtRef = useRef(0);
  useEffect(() => {
    const focusedChannelId = conversationViewOpen(view) && !selectedChannelCreating ? selectedChannelId : null;
    const dispatchFocus = () => {
      const socket = relaySocketRef.current;
      const lastRequest = lastHumanFocusRequestRef.current;
      if (lastRequest?.socket === socket && lastRequest.channelId === focusedChannelId) return;
      const leavingFocusedChannel = lastRequest?.channelId !== null && lastRequest?.channelId !== undefined && focusedChannelId === null;
      sendHumanChannelFocus({
        channelId: focusedChannelId,
        socket,
        connected: relayPushConnectedRef.current,
        selectedChannelIdRef,
        historyChannelIdRef,
        lastHumanFocusRequestRef,
        channelLive,
        historyBook,
        getAuthoritativeHistoryHead,
      });
      // Mobile Hub sockets drop unfocused presence while inside a channel so the
      // radio stays silent; reconcile once (throttled) on mobile when returning to Flow list.
      // Desktop receives live unfocused digests over WS and needs zero HTTP reconcile here.
      if (leavingFocusedChannel && relayPushConnectedRef.current && isMobilePowerClient()) {
        const now = Date.now();
        if (now - lastMobileLeaveReconcileAtRef.current >= 15_000) {
          lastMobileLeaveReconcileAtRef.current = now;
          void reconcileInstances();
        }
      }
    };
    // Focus a channel immediately (0ms) so Hub replays collaborative cursors & history
    // on the very first turn; keep the short stability delay only when unfocusing (`null`).
    if (focusedChannelId !== null) {
      dispatchFocus();
      return;
    }
    const timer = window.setTimeout(dispatchFocus, HUMAN_FOCUS_STABILITY_MS);
    return () => window.clearTimeout(timer);
  }, [channelLive, getAuthoritativeHistoryHead, historyBook, reconcileInstances, selectedChannelCreating, selectedChannelId, view]);

  const workspaceQueriesEnabled = Boolean(token && authenticatedUserId && !mobileListFixture);
  useQuery(spaceLaunchTargetsQuery(authenticatedUserId, token, resolvedSpaceId, workspaceQueriesEnabled && startupBackgroundReady));
  const workspaceRefetchInterval = () => document.hidden ||
      (relayPushConnectedRef.current && workspaceErrorRef.current === null)
    ? false
    : HISTORY_REFRESH_INTERVAL_MS;
  const spacesQuery = useQuery({
    queryKey: xmatrixQueryKeys.spaces({ userId: authenticatedUserId || "anonymous" }),
    queryFn: ({ signal }) => fetchSpacesForLanding(token!, signal),
    enabled: workspaceQueriesEnabled,
    staleTime: 15_000,
    refetchInterval: workspaceRefetchInterval,
    refetchIntervalInBackground: false,
  });
  const projectsQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain(
      { userId: authenticatedUserId || "anonymous" }, "workspace-projects",
    ),
    queryFn: ({ signal }) => fetchProjects(token!, signal),
    enabled: workspaceQueriesEnabled && startupBackgroundReady,
    staleTime: 15_000,
    refetchInterval: workspaceRefetchInterval,
    refetchIntervalInBackground: false,
  });
  const eventsQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain(
      { userId: authenticatedUserId || "anonymous" }, "workspace-events", [EVENT_LIMIT],
    ),
    queryFn: ({ signal }) => fetchEvents(token!, EVENT_LIMIT, signal),
    enabled: workspaceQueriesEnabled && startupBackgroundReady,
    staleTime: 15_000,
    refetchInterval: workspaceRefetchInterval,
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    if (mobileListFixture) {
      channelReadStateUserIdRef.current = authenticatedUserId;
      setChannels(mobileListFixture.channels);
      setSpaces(mobileListFixture.spaces);
      setSpacesLoadedUserId(authenticatedUserId);
      setChannelReadCounts(mobileListFixture.readCounts);
      setChannelReadCountsBaselineReady(true);
      setLoadingWorkspace(false);
      setError(null);
      setSpacesError(null);
      return;
    }
    if (!token) {
      clearChannels();
      setSpaces([]);
      setSpacesLoadedUserId(null);
      setProjects([]);
      setEvents([]);
      setAgentTraceReplicas([]);
      setLoadingWorkspace(false);
      return;
    }
    // Project metadata is background work, not a prerequisite for Channels.
    setLoadingWorkspace(spacesQuery.isPending);
    const primaryError = spacesQuery.error ?? projectsQuery.error;
    if (primaryError) {
      const message = userErrorMessage(primaryError, "Couldn't load your Spaces");
      setError(message);
      setSpacesError(message);
      return;
    }
    if (projectsQuery.data) setProjects(projectsQuery.data);
    if (eventsQuery.data) {
      setEvents(eventsQuery.data.filter((event) => !isLlmTraceEvent(event)));
    }
    const nextSpaces = spacesQuery.data;
    if (!nextSpaces) return;
    setSpaces(nextSpaces);
    setSpacesLoadedUserId(authenticatedUserId);
    setError(null);
    setSpacesError(null);
    channelReadStateUserIdRef.current = authenticatedUserId;
    const nextChannels = channelsRef.current;
    reconcileAgentTraceChannelAccess(nextChannels);
    const currentRoute = appRouteInfo(currentBrowserLocation());
    const currentRouteSpaceId = resolveSpaceRouteKey(nextSpaces, currentRoute.spaceKey);
    const requestedChannel = resolveChannelRouteKey(
      nextChannels,
      currentRoute.channelKey || currentRoute.legacyChannelId,
      currentRouteSpaceId,
    );
    setSelectedChannelId((current) => resolveSelectedChannelIdAfterChannelListChange({
      channels: nextChannels,
      current,
      requestedChannelId: requestedChannel?.id || null,
    }));
  }, [
    channelsRef,
    clearChannels,
    authenticatedUserId,
    setChannels,
    setChannelReadCounts,
    setEvents,
    eventsQuery.data,
    mobileListFixture,
    projectsQuery.data,
    projectsQuery.error,
    reconcileAgentTraceChannelAccess,
    spacesQuery.data,
    spacesQuery.error,
    spacesQuery.isPending,
    token,
  ]);

  useLayoutEffect(() => {
    const previousRouteSelection = previousRouteSelectionRef.current;
    const routeSelectionChanged =
      previousRouteSelection.routeChannelId !== routeChannelId ||
      previousRouteSelection.routeSpaceId !== routeSpaceId ||
      previousRouteSelection.view !== routeInfo.view;
    previousRouteSelectionRef.current = { routeChannelId, routeSpaceId, view: routeInfo.view };
    const routeNamesChannel = Boolean(routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey);

    // Android versions that predate the native-to-Web Back bridge move through
    // WebView history directly. Route movement must still dismiss a details
    // overlay, otherwise its stale boolean reappears over the next Channel.
    if (routeSelectionChanged) setMobileChannelDetailsOpen(false);

    const effectiveRouteChannelId = routeChannelId ?? cachedRouteChannel?.id ?? null;
    const effectiveChannels = routeChannelId || !cachedRouteChannel
      ? channels
      : [...channels, cachedRouteChannel];
    setSelectedChannelId((current) => selectedChannelIdAfterRouteChange({
      channels: effectiveChannels,
      current,
      routeChannelId: effectiveRouteChannelId,
      routeNamesChannel,
      routeSelectionChanged: routeSelectionChanged || Boolean(!current && cachedRouteChannel),
    }));
  }, [
    cachedRouteChannel,
    channels,
    routeChannelId,
    routeInfo.channelKey,
    routeInfo.conversationKey,
    routeInfo.legacyChannelId,
    routeInfo.view,
    routeSpaceId,
  ]);

  const observedChannelReadSeqRef = useRef<{ userId: string | null; byChannel: Map<string, number> }>({
    userId: null,
    byChannel: new Map(),
  });
  useEffect(() => {
    if (!user || channels.length === 0) return;
    if (channelReadStateUserIdRef.current !== user.id) return;
    if (observedChannelReadSeqRef.current.userId !== user.id) {
      observedChannelReadSeqRef.current = { userId: user.id, byChannel: new Map() };
    }
    const observed = observedChannelReadSeqRef.current.byChannel;
    for (const channel of channels) {
      if (channel.readSequence !== undefined && observed.get(channel.id) !== channel.readSequence) {
        observed.set(channel.id, channel.readSequence);
        observeChannelReadSequence(channel.id, channel.readSequence);
      }
    }
    // Legacy/single-channel payloads can omit the user-scoped hydration: such a
    // Channel keeps the local first-sight baseline until an authoritative list
    // or realtime read update supplies readSequence.
    updateChannelReadCounts((current) => readCountsFromHub(current, channels, readOnThisDevice));
    setChannelReadCountsBaselineReady(true);
  }, [channels, observeChannelReadSequence, readOnThisDevice, updateChannelReadCounts, user]);

  // Who may read the selected Channel's history; a change re-reads it. The
  // Channel object itself changes on every message, so it is not a dependency.
  const selectedChannelAudience = selectedChannel
    ? `${selectedChannel.spaceId}:${selectedChannel.mode}`
    : null;

  // Rows render only for the user, Channel and history revision they were read for.
  // When entering a Channel whose cached prewarm window is already known to lag
  // behind the catalog's head sequence or `contentRevision`, withhold stale rows
  // before `startChannelHistoryRead` clears them so Frame 0 never shows old content.
  const selectedHistoryWindow = selectedChannelId ? historyBook.get(selectedChannelId) : undefined;
  const liveRequiredFrameVersion = selectedChannelId
    ? selectedChannelProvisional
      ? {
          headSequence: selectedHistoryWindow?.historyHeadSequence ?? null,
          contentRevision: selectedHistoryWindow?.provisionalContentRevision ?? null,
        }
      : channelFrameRequiredVersion(mergeChannelHighWater(selectedChannelId, authoritativeSelectedChannel))
    : { headSequence: null, contentRevision: null };
  const channelOpeningVisitRef = useRef<PinnedOpeningFrameVisit>({
    channelId: null,
    visitId: 0,
    wasProvisional: false,
    pinned: { headSequence: null, contentRevision: null },
  });
  channelOpeningVisitRef.current = advanceOpeningFrameVisit(
    channelOpeningVisitRef.current,
    selectedChannelId,
    selectedChannelProvisional,
    liveRequiredFrameVersion,
  );
  const requiredHeadSequence = channelOpeningVisitRef.current.pinned.headSequence;
  const requiredContentRevision = channelOpeningVisitRef.current.pinned.contentRevision;
  const enteringStaleCachedChannel = Boolean(
    selectedChannelId
    && !selectedChannelProvisional
    && enteredChannelIdRef.current !== selectedChannelId
    && isCachedHistoryStaleForChannel(
      selectedHistoryWindow,
      mergeChannelHighWater(selectedChannelId, authoritativeSelectedChannel),
    ),
  );
  const historyRenderAuthorized = Boolean(
    mobileListFixture || (user?.id && selectedChannelId && !enteringStaleCachedChannel),
  );
  const renderableHistory = historyRenderAuthorized ? history : EMPTY_CHANNEL_HISTORY;
  const currentVisitId = channelOpeningVisitRef.current.visitId;
  // Only defer mounting an incomplete window. A batch that wins the race
  // with complete Memory can still paint while the foreground read is held.
  const openingBundle = useMemo(() => {
    if (!token || !selectedChannelId || !historyBook.get(selectedChannelId)?.messages.length) return;
    return historyPreloadRef.current.openingBundle(historyPreloadKey(token, selectedChannelId));
  }, [historyBook, historyPreloadKey, selectedChannelId, token]);
  const awaitingBundle = useSyncExternalStore(
    openingBundle?.subscribe ?? noBundleSubscription, openingBundle?.pending ?? noPendingBundle, noPendingBundle,
  );
  const awaitingOpeningMemory = Boolean(
    awaitingBundle && authenticatedUserId && authoritativeSelectedChannel && selectedHistoryWindow?.messages.length
    && !selectedHistoryWindow.provisional && !historyBook.hasLocalChanges(authoritativeSelectedChannel.id)
    && !hasOpeningContext(queryClient, authenticatedUserId, authoritativeSelectedChannel.spaceId, authoritativeSelectedChannel.id, selectedHistoryWindow),
  );
  const switchScale = useCallback((channelId: string) => {
    const catalogRow = channelsRef.current.find((ch) => ch.id === channelId);
    const heldWindow = historyBook.get(channelId);
    const approxCount = Math.max(
      catalogRow?.messageCount ?? -1,
      channelCatalogHeadSequence(catalogRow) ?? -1,
      heldWindow?.historyHeadSequence ?? -1,
      heldWindow ? heldWindow.messages.length : -1,
    );
    return channelSwitchScaleOf(approxCount);
  }, [channelsRef, historyBook]);

  // Arm only after a selection commits. A hover, an empty thread, a
  // background tab or a superseded visit must not generate a stalled frame.
  useEffect(() => {
    const active = channelSwitchTimingRef.current;
    if (!active || active.channelId !== selectedChannelId || active.checkpointClosed
      || view !== "messages" || !token || !authenticatedUserId) return;
    const close = () => { active.checkpointClosed = true; };
    if (document.hidden) { close(); return; }
    const wait = Math.max(0, CHANNEL_SWITCH_WAIT_MS - (performance.now() - active.startedAt));
    const timer = setTimeout(() => {
      if (active !== channelSwitchTimingRef.current || active.checkpointClosed || document.hidden) return;
      close();
      const scale = switchScale(active.channelId);
      if (!scale || scale === "empty") return;
      const row = channelsRef.current.find(ch => ch.id === active.channelId);
      const stage = active.messagesMs === undefined ? "messages"
        : hasOpeningContext(queryClient, authenticatedUserId, row?.spaceId ?? "", active.channelId, historyBook.get(active.channelId))
          ? "frame" : "context";
      reportChannelSwitchTiming(token, {
        cache: active.cache, scale, stage, messagesMs: active.messagesMs,
        waitingMs: Math.round(performance.now() - active.startedAt),
      });
    }, Math.ceil(wait));
    document.addEventListener("visibilitychange", close, { once: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", close);
    };
  }, [authenticatedUserId, channelsRef, currentVisitId, historyBook, queryClient, selectedChannelId, switchScale, token, view]);

  const completeChannelSwitchTiming = useCallback((channelId: string) => {
    const active = channelSwitchTimingRef.current;
    if (!active || active.channelId !== channelId || typeof performance === "undefined") return;
    channelSwitchTimingRef.current = null;
    reportChannelSwitchTiming(token, {
      cache: active.cache,
      visibleMs: Math.max(0, performance.now() - active.startedAt),
      messagesMs: active.messagesMs,
      scale: switchScale(channelId),
    });
  }, [switchScale, token]);

  const openingFrameVersion = useMemo(() => {
    if (!selectedChannelId || mobileListFixture) return undefined;
    return {
      visitId: currentVisitId,
      refreshHistory: () => openChannelRevalidation.request(selectedChannelId),
      onVisible: () => completeChannelSwitchTiming(selectedChannelId),
      required: { headSequence: requiredHeadSequence, contentRevision: requiredContentRevision },
      history: historyRenderAuthorized ? channelFrameHistoryVersion(selectedHistoryWindow) : null,
    };
  }, [
    completeChannelSwitchTiming,
    currentVisitId,
    openChannelRevalidation,
    historyRenderAuthorized,
    mobileListFixture,
    requiredContentRevision,
    requiredHeadSequence,
    selectedChannelId,
    selectedHistoryWindow,
  ]);

  const prepareFastChannelSwitch = useCallback((
    channelId: string,
    targetChannel: ChannelSnapshot,
    pendingTarget: FlowOpeningTarget | null = null,
  ) => {
    if (mobileListFixture || !user?.id) return null;
    const heldWindow = historyBook.get(channelId);
    if (!heldWindow || heldWindow.messages.length === 0) return null;
    // A half-warmed preview would start standalone queries, then remount
    // them in the shell before its full Memory bundle has a chance to seed.
    if (!hasOpeningContext(queryClient, user.id, targetChannel.spaceId, channelId, heldWindow)) return null;
    if (isCachedHistoryStaleForChannel(heldWindow, getCatalogChannelWithHighWater(channelId))) {
      return null;
    }
    const required = channelFrameRequiredVersion(mergeChannelHighWater(channelId, targetChannel));
    const presented = latestHistoryEntry(heldWindow.messages);
    const previewOpeningTarget = flowOpeningTarget(pendingTarget, targetChannel, presented);
    return {
      heldWindow,
      openingJumpTarget: previewOpeningTarget,
      openingFrameVersion: {
        visitId: currentVisitId + 1,
        refreshHistory: () => openChannelRevalidation.request(channelId),
        onVisible: () => completeChannelSwitchTiming(channelId),
        required,
        history: channelFrameHistoryVersion(heldWindow),
      },
    };
  }, [
    completeChannelSwitchTiming,
    currentVisitId,
    getCatalogChannelWithHighWater,
    historyBook,
    mergeChannelHighWater,
    mobileListFixture,
    queryClient,
    openChannelRevalidation,
    user?.id,
  ]);

  useMachineDaemonLoad({
    token,
    backgroundReady: startupBackgroundReady,
    relayPushConnectedRef,
    machinesViewOpen: isFleetView(view),
    setMachineDaemons,
  });

  // Channel selection first renders with the previous history state. Resolve
  // the target cache and its scoped render authority before the browser paints
  // that intermediate frame, otherwise cached channel switches visibly flash
  // an empty timeline between the click and this effect.
  const adoptIncrementalHistory = useCallback((channelId: string, messages: ChannelMessage[],
    markTailRead?: (channelId: string) => void) => {
    mergeAndRememberChannelHistory(channelId, messages);
    productTailCacheGapRef.current.delete(channelId);
    // A network-authoritative tail no longer needs its disk hydration stamp.
    productTailCacheHydratedStampsRef.current.delete(channelId);
    if (markTailRead) markTailRead(channelId);
    else recordHistoryTailBase(channelId);
  }, [mergeAndRememberChannelHistory, productTailCacheGapRef,
    productTailCacheHydratedStampsRef, recordHistoryTailBase]);

  // Whether the authoritative catalog knows the selected channel; provisional
  // local snapshots stay read-only and do not issue history reads until Hub confirms.
  const selectedChannelKnown = Boolean(authoritativeSelectedChannel);
  useLayoutEffect(() => startChannelHistoryRead({
    mobileListFixture, selectedChannelId, historyChannelIdRef, historyBook, setHistoryError, setLoadingHistory,
    token, enteredChannelIdRef, tailContiguity, selectedChannelKnown, selectedChannelCreating,
    selectedSpaceId: authoritativeSelectedChannel?.spaceId,
    selectedChannelIdRef, queueChannelTimelineScroll, lastHumanFocusRequestRef,
    lastHumanHistoryResponseRef, relaySocketLive, viewRef, productTailCacheGapRef, historyPreloadRef,
    historyPreloadKey, historyTailContiguous, beginHistoryTailRead, fetchChannelHistoryQuery,
    adoptIncrementalHistory, applyChannelHistory,
    subscribeAuthoritativeRefresh: openChannelRevalidation.subscribe,
    getAuthoritativeHistoryHead,
    getCatalogChannel: getCatalogChannelWithHighWater,
    productTailCacheHydratedStampsRef, historyRefreshInFlightRef,
    preloadChannelHistory, queryClient, userId: authenticatedUserId,
    onChannelSwitchMessages,
    onChannelAccessDenied: forgetDeletedChannel,
  }), [
    forgetDeletedChannel,
    onChannelSwitchMessages,
    historyBook,
    adoptIncrementalHistory,
    applyChannelHistory,
    openChannelRevalidation,
    getAuthoritativeHistoryHead,
    getCatalogChannelWithHighWater,
    beginHistoryTailRead,
    queueChannelTimelineScroll,
    historyTailContiguous,
    productTailCacheHydrationTick,
    purgeProductTailCacheChannel,
    relaySocketLive,
    selectedChannelId,
    selectedChannelAudience,
    authoritativeSelectedChannel?.spaceId,
    syncChannelSummaryFromHistory,
    token,
    user?.id,
    fetchChannelHistoryQuery,
    historyPreloadKey,
    preloadChannelHistory,
    mobileListFixture,
    selectedChannelKnown,
    selectedChannelCreating,
    tailContiguity,
    productTailCacheGapRef,
    productTailCacheHydratedStampsRef,
    queryClient,
    authenticatedUserId,
  ]);

  const presentedHead = selectedChannelId && history.at(-1)?.channelId === selectedChannelId
    ? latestSequence(history)
    : 0;
  const effectivePresentedHead = selectedChannelId
    ? resolveEffectivePresentedHead(presentedHead, authoritativeHistoryHeadRef.current.get(selectedChannelId))
    : 0;
  // The open conversation's list row previews the timeline's newest message
  // (presented-channel-tail.ts). Published before paint, so the row and the
  // timeline change in the same frame.
  const presentedEntry = useMemo(() => selectedChannelId && history.at(-1)?.channelId === selectedChannelId
    ? latestHistoryEntry(history)
    : undefined, [history, selectedChannelId]);
  const openingTarget = useMemo(() => flowOpeningTarget(openingJumpTarget, selectedChannel, presentedEntry),
    [openingJumpTarget, selectedChannel, presentedEntry]);
  useLayoutEffect(() => {
    const preview = presentedEntry ? channelLastMessagePreviewFromEntry(presentedEntry) : undefined;
    presentedChannelTail.set(presentedEntry && preview
      ? { channelId: presentedEntry.channelId, sequence: presentedHead, preview }
      : null);
  }, [presentedChannelTail, presentedEntry, presentedHead]);
  useSelectedChannelHeadCatchUp({
    channelId: token && authoritativeSelectedChannel ? selectedChannelId : null,
    knownHead: authoritativeSelectedChannel?.historyHeadSequence,
    presentedHead: effectivePresentedHead,
    knownContentRevision: authoritativeSelectedChannel
      ? channelCatalogContentRevision(authoritativeSelectedChannel)
      : undefined,
    presentedContentRevision: selectedChannelId
      ? historyBook.snapshot(selectedChannelId)?.contentRevision
      : undefined,
    catchUp: async (channelId, afterSequence, options) => {
      const accessToken = token;
      const stillOpen = () => selectedChannelIdRef.current === channelId &&
        historyChannelIdRef.current === channelId;
      if (!accessToken || !stillOpen()) return { ok: false, found: 0 };
      const MAX_CATCH_UP_PAGES = 5;
      const collected: ChannelMessage[] = [];
      let cursor = afterSequence;
      let stillHasMore = Boolean(options?.revisionDrift);
      const base = historyBook.baseAtRead(channelId);
      for (let pageIdx = 0; !stillHasMore && pageIdx < MAX_CATCH_UP_PAGES; pageIdx += 1) {
        const newerPage = await fetchChannelHistoryQuery(accessToken, channelId, {
          limit: OLDER_HISTORY_LIMIT,
          afterSequence: cursor,
        });
        if (!stillOpen()) return { ok: false, found: 0 };
        if (!base.acceptsDelta(newerPage)) {
          // A sequence delta cannot recover an earlier edit or deletion.
          stillHasMore = true;
          break;
        }
        if (newerPage.messages.length > 0) collected.push(...newerPage.messages);
        stillHasMore = newerPage.hasMore;
        if (!stillHasMore) break;
        const nextCursor = latestSequence(newerPage.messages);
        if (nextCursor <= cursor) break;
        cursor = nextCursor;
      }
      if (stillHasMore) {
        // More rows than the bounded catch-up budget are missing: rebuild a
        // clean contiguous tail window from the server so no middle gap lingers.
        tailContiguity.forget(channelId);
        const latestPage = await fetchChannelHistoryQuery(accessToken, channelId, {
          limit: INITIAL_HISTORY_LIMIT,
        });
        if (!stillOpen()) return { ok: false, found: 0 };
        applyChannelHistory(requireSnapshot(latestPage), "rebuild", base);
      } else {
        mergeAndRememberChannelHistory(channelId, collected);
      }
      productTailCacheGapRef.current.delete(channelId);
      productTailCacheHydratedStampsRef.current.delete(channelId);
      recordHistoryTailBase(channelId);
      return { ok: true, found: collected.length };
    },
    onSocketMissedRows: () => relaySocketProbeRef.current?.(),
  });

  // Keep up to 2 older pages (100 messages) pre-staged in RAM ahead of the
  // open channel's authoritative contiguous `order=position` boundary so
  // scrolling up commits synchronously in microseconds with zero network wait
  // and zero loading-spinner flicker. Deliberately omits `olderLoading` from
  // dependencies so scrolling never aborts an already in-flight prefetch.
  const prewarmBeforePosition = olderPositionCursor?.beforePosition;
  const prewarmBeforeMessageId = olderPositionCursor?.beforeMessageId;
  const selectedChannelContentRevision = olderHistoryQueryScopeKey(
    (selectedChannelId ? historyBook.get(selectedChannelId)?.contentRevision : undefined)
      ?? (typeof selectedChannel?.contentAuthority?.contentRevision === "number"
        ? selectedChannel.contentAuthority.contentRevision
        : undefined),
  );
  useEffect(() => {
    if (
      !token ||
      !selectedChannelId ||
      !conversationViewOpen(view) ||
      loadingHistory ||
      !hasOlderMessages ||
      !prewarmBeforePosition ||
      !canPrefetchInBackground() ||
      historyChannelIdRef.current !== selectedChannelId
    ) return;
    const controller = new AbortController();
    const startCursor: HistoryPositionCursor = prewarmBeforeMessageId
      ? { beforePosition: prewarmBeforePosition, beforeMessageId: prewarmBeforeMessageId }
      : { beforePosition: prewarmBeforePosition };
    let timer: number | null = null;
    const raf = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        timer = null;
        if (controller.signal.aborted) return;
        void olderHistoryPrefetcher.warmAhead({
          channelId: selectedChannelId,
          startCursor,
          contentRevision: selectedChannelContentRevision,
          signal: controller.signal,
          fetcher: (cursor, signal) => fetchChannelHistoryQuery(token, selectedChannelId, {
            limit: OLDER_HISTORY_LIMIT,
            beforePosition: cursor.beforePosition,
            ...(cursor.beforeMessageId ? { beforeMessageId: cursor.beforeMessageId } : {}),
            includeOpenBundle: true,
            timeoutMs: OLDER_HISTORY_FETCH_TIMEOUT_MS,
            signal,
          }),
        }).catch(() => {});
      }, 0);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (timer !== null) window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    fetchChannelHistoryQuery,
    hasOlderMessages,
    loadingHistory,
    olderHistoryPrefetcher,
    prewarmBeforeMessageId,
    prewarmBeforePosition,
    selectedChannelContentRevision,
    selectedChannelId,
    token,
    view,
  ]);

  const currentSpaceId = resolvedSpaceId;
  useEffect(() => {
    setSpaceCreateError(null);
  }, [view]);
  useEffect(() => {
    setSpacesError(null);
  }, [currentSpaceId]);
  const { channelPinState, toggleChannelPinned } = useChannelPins({
    token,
    userId: user?.id,
    spaceId: currentSpaceId,
  });
  const currentSpace = useMemo(
    () => spaces.find((space) => space.id === currentSpaceId) || null,
    [currentSpaceId, spaces]
  );
  /* A launch on the bare app reopens the conversation this account last had
     open on this device, as soon as the account is known: its address names
     the conversation, so its history read starts with the first reads instead
     of after a click. If that conversation can no longer be read, the launch
     settles on its list instead. */
  const lastConversationCheckedRef = useRef(false);
  const reopenedConversationRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!authenticatedUserId || lastConversationCheckedRef.current) return;
    lastConversationCheckedRef.current = true;
    // Only the bare app: a notification's `/app?channel=` or a `?view=` names its own screen.
    if (currentBrowserLocation(browserPath) !== "/app") return;
    const address = readLastConversation(authenticatedUserId);
    if (!address) return;
    reopenedConversationRef.current = address;
    replaceBrowserPath(address);
    setBrowserPath(address);
  }, [authenticatedUserId, browserPath]);
  useEffect(() => {
    const address = conversationAddress(browserPath);
    if (authenticatedUserId && address) writeLastConversation(authenticatedUserId, address);
  }, [authenticatedUserId, browserPath]);
  useEffect(() => {
    const reopened = reopenedConversationRef.current;
    if (!reopened || !historyError || browserPath !== reopened) return;
    reopenedConversationRef.current = null;
    const list = reopened.slice(0, reopened.lastIndexOf("/"));
    setHistoryError(null);
    replaceBrowserPath(list);
    setBrowserPath(list);
  }, [browserPath, historyError]);

  /* On a bare entry (no space in the URL), land in the working workspace
     instead of spaces[0]. Explicit deep links (route already carries a space)
     are respected. Wait for the cloud read unless the local mirror already
     gave an answer, so a fresh device doesn't flash the wrong space. */
  useEffect(() => {
    if (workingSpaceRedirectedRef.current) return;
    if (spaces.length === 0) return;
    // `/app?channel=<id>`, what a tapped notification opens, names its
    // conversation without a space; that conversation decides the space.
    // Explicit space-less views (`/app?view=team`, `/app/team`, `/app?view=apps`)
    // must keep their destination instead of redirecting to Flow.
    const liveRoute = appRouteInfo(currentBrowserLocation());
    if (routeSpaceId || routeInfo.legacyChannelId || routeInfo.view !== "messages" || liveRoute.view !== "messages") {
      workingSpaceRedirectedRef.current = true;
      return;
    }
    if (!workingSpaceId && !workingSpaceLoaded) return;
    workingSpaceRedirectedRef.current = true;
    const target =
      workingSpaceId && spaces.some((space) => space.id === workingSpaceId)
        ? workingSpaceId
        : null;
    if (!target) return;
    setView("messages");
    setSelectedChannelId(null);
    const nextPath = `${spaceAppPath(target, spaces)}/channels`;
    replaceBrowserPath(nextPath);
    setBrowserPath(nextPath);
  }, [routeInfo.legacyChannelId, routeInfo.view, routeSpaceId, spaces, workingSpaceId, workingSpaceLoaded]);

  /* Persist the working workspace whenever the user settles in a space
     (explicit switch or channel deep-link), write-through to local + cloud. */
  useEffect(() => {
    if (!currentSpaceId || !user?.id || !token) return;
    if (persistedWorkingSpaceRef.current === currentSpaceId) return;
    persistedWorkingSpaceRef.current = currentSpaceId;
    setWorkingSpaceId(currentSpaceId);
    writeWorkingSpaceCache(user.id, currentSpaceId);
    void persistWorkingSpace(token, currentSpaceId, fetch);
  }, [currentSpaceId, fetch, token, user?.id]);

  useEffect(() => {
    if (!selectedChannel || view !== "messages") return;
    // Browser navigation wins over metadata hydration for the old selection.
    const locationRoute = appRouteInfo(currentBrowserLocation());
    const locationChannel = resolveChannelRouteKey([selectedChannel],
      locationRoute.channelKey || locationRoute.legacyChannelId,
      resolveSpaceRouteKey(spaces, locationRoute.spaceKey));
    if (locationRoute.view !== "messages" || locationChannel?.id !== selectedChannel.id) return;
    const canonicalPath = channelAppPath(selectedChannel, spaces);
    if (currentBrowserLocation() !== canonicalPath) {
      const liveHash = typeof window !== "undefined" ? window.location.hash : "";
      replaceBrowserPath(`${canonicalPath}${liveHash}`, { preserveMeta: true });
      setBrowserPath(canonicalPath);
    }
  }, [selectedChannel, spaces, view]);

  useEffect(() => {
    if (view === "messages" || !currentSpaceId) return;
    // The Pages view's URL also names the open page and the conversation open
    // beside it, so the pair can be shared.
    const viewPath = appViewPath(selectedChannel, view, currentSpaceId, spaces);
    const preservesReturn = view === "admin" || view === "settings" || view === "apps" || view === "team" || view === "import";
    const location = preservesReturn ? currentLoginReturnPath() : currentBrowserLocation();
    // Beside a page, the address is what names the conversation: opening and
    // closing one change it, and the selection follows it (also on Back).
    // A list destination's address names its open item the same way.
    const canonicalPath = view === "pages"
      ? pagesViewPath(viewPath, selectedPageId, routeInfo.conversationKey)
      : preservesReturn ? adminViewPath(viewPath, location)
      : view === "agents" ? agentsProfileEditPath(viewPath, currentBrowserLocation())
      : SPLIT_TOOL_VIEWS.includes(view) ? viewSelectionPath(viewPath, currentBrowserLocation()) : viewPath;
    if (location !== canonicalPath) {
      const liveHash = view === "pages" && typeof window !== "undefined" ? window.location.hash : "";
      replaceBrowserPath(`${canonicalPath}${liveHash}`, { preserveMeta: true });
      setBrowserPath(canonicalPath);
    }
  }, [currentSpaceId, routeInfo.conversationKey, selectedChannel, selectedPageId, spaces, view]);

  useEffect(() => {
    if (
      !desktopBridge ||
      !token ||
      !desktopSetupStatus ||
      desktopSetupStatus.completedAt ||
      desktopSetupAutoOpenRef.current ||
      !currentSpaceId
    ) {
      return;
    }

    desktopSetupAutoOpenRef.current = true;
    setView("local");
    const nextPath = appViewPath(selectedChannel, "local", currentSpaceId, spaces);
    replaceBrowserPath(nextPath);
    setBrowserPath(nextPath);
  }, [currentSpaceId, desktopBridge, desktopSetupStatus, selectedChannel, spaces, token]);

  const humanMemberId = user ? `user:${user.id}` : "";
  const spacesLoaded = spacesAuthorityReady(spacesLoadedUserId, authenticatedUserId);
  useEffect(() => {
    if (!spacesLoaded) return;
    const authorizedSpaceIds = new Set(spaces.map((space) => space.id));
    if (selectedChannel && !authorizedSpaceIds.has(selectedChannel.spaceId)) {
      purgeRevokedSpace(selectedChannel.spaceId, { broadcast: false });
      return;
    }
    const revokedCachedSpaceIds = new Set<string>();
    for (const row of cachedCatalogChannels) {
      if (row.spaceId && !authorizedSpaceIds.has(row.spaceId)) revokedCachedSpaceIds.add(row.spaceId);
    }
    for (const spaceId of revokedCachedSpaceIds) {
      purgeRevokedSpace(spaceId, { broadcast: false });
    }
  }, [cachedCatalogChannels, purgeRevokedSpace, selectedChannel, spaces, spacesLoaded]);
  // Provisional local snapshots and archived channels stay non-writable until
  // the Hub confirms membership and current revision.
  const canUseSelectedChannel = Boolean(authoritativeSelectedChannel);
  const agentStatusEvents = useMemo(
    () => [...events, ...agentTraceReplicas.flatMap((replica) => replica.events)],
    [agentTraceReplicas, events]
  );
  useLayoutEffect(() => {
    const ids = new Set(["", ...agentStatusEvents.flatMap(event => event.channelId ? [event.channelId] : [])]);
    const previousRows = new Map(realtimeEventViews.getSnapshot().map(view => [view.id, view]));
    const previous = new Map([...previousRows].map(([id, view]) => [id, view.events]));
    const views = channelEventViews(agentStatusEvents, [...ids], previous);
    realtimeEventViews.set([...views].map(([id, events]) => {
      const before = previousRows.get(id);
      return before?.events === events ? before : { id, events };
    }), "live");
  }, [agentStatusEvents, realtimeEventViews]);


  const previousSharedSocketUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    const previous = previousSharedSocketUserIdRef.current;
    previousSharedSocketUserIdRef.current = authenticatedUserId;
    if (previous && previous !== authenticatedUserId && isExtensionCompanion()) {
      clearSharedHumanSocketUser(previous);
    }
  }, [authenticatedUserId]);

  const logoutAndClearDeviceData = useCallback(async () => {
    composerDraftAtom.setAccount(null);
    if (authenticatedUserId && isExtensionCompanion()) {
      clearSharedHumanSocketUser(authenticatedUserId);
    }
    setCachedCatalogChannels([]);
    await purgeAllClientDeviceData(authenticatedUserId, {
      activeStore: productTailCacheStoreRef.current,
    });
    clearChannelHistory();
    await logout();
    router.push("/login");
  }, [authenticatedUserId, clearChannelHistory, composerDraftAtom, logout, productTailCacheStoreRef, router, setCachedCatalogChannels]);

  useEffect(() => {
    void removeRetiredBrowserReplica();
  }, []);

  // Message search runs on the Hub over every Channel the reader may read.
  const messageSearch = useMemo<WorkspaceMessageSearch | undefined>(() => {
    if (!token || !currentSpaceId) return undefined;
    return (query, resumeToken, filters) => searchWorkspaceMessages({
      token, spaceId: currentSpaceId, query, resumeToken, ...filters,
    });
  }, [currentSpaceId, token]);
  const searchRerank = useMemo<WorkspaceSearchRerank | undefined>(() => {
    if (!token || !currentSpaceId) return undefined;
    return { spaceId: currentSpaceId, rerank: (query, candidates, signal) => rerankWorkspaceSearch({
      token, spaceId: currentSpaceId, query, candidates, signal,
    }) };
  }, [currentSpaceId, token]);

  const pendingSendCount = useMemo(
    () => creatingChannelIds.size + outgoingMessages.filter((item) => item.status === "pending").length,
    [creatingChannelIds.size, outgoingMessages],
  );
  useEffect(() => {
    if (!isExtensionInlinePopover()) return;
    announceEmbedPendingSends(pendingSendCount);
  }, [pendingSendCount]);

  const selectedChannelHasDisplayedRows = Boolean(
    selectedChannel && (
      historyRenderAuthorized ||
      history.length > 0 ||
      outgoingMessages.some((item) => item.channelId === selectedChannel.id)
    )
  );
  useEffect(() => {
    if (!isExtensionCompanion() || isExtensionInlinePopover() || !selectedChannel || !selectedChannelHasDisplayedRows) {
      return;
    }
    announceEmbedChannelDisplayed(
      `/app/${encodeURIComponent(selectedChannel.spaceId)}/channels/${encodeURIComponent(selectedChannel.id)}`
    );
  }, [selectedChannel, selectedChannelHasDisplayedRows]);

  return {
    children,
    channelLive,
    fetchChannelHistoryQuery,
    user,
    loading,
    token,
    authenticatedUserId,
    mobileListFixture,
    setBrowserPath,
    routeInfo,
    desktopBridge,
    desktopUpdateBridgeAvailable,
    knownDesktopEventIdsRef,
    nativeNotifiedMessageIdsRef,
    historyBook,
    relayPushConnectedRef,
    relaySocketRef,
    reconcileUnconfirmedOnReconnectRef,
    lastHumanFocusRequestRef,
    selectedChannelIdRef,
    historyChannelIdRef,
    viewRef,
    agentTraceHistoryBootstrapRef,
    accessTokenRef: tokenRef,
    channelsRef,
    spacesRef,
    historyRefreshInFlightRef,
    timelineScrollRef,
    messagesEndRef,
    timelineActiveRef,
    timelinePinnedToBottomRef,
    timelineScrollTopRef,
    timelineBottomStickUntilRef,
    timelineBottomStickCleanupRef,
    previousTimelineLengthRef,
    lastTimelineScrollTargetRef,
    pendingChannelScrollRef,
    pendingMessageJumpRef,
    openingJumpTarget: openingTarget,
    messageJumpRevision,
    bumpMessageJumpRevision,
    beginMessageJumpSeek,
    finishMessageJumpSeek,
    desktopCliSessionSyncTokenRef,
    composerDraftAtom,
    view,
    setView,
    browserHash,
    setBrowserHash,
    timelineJumpRef,
    landMessageJump,
    isTimelineTailMessage,
    settleMessageJump,
    highlightedMessageId,
    armMessageJumpHighlight,
    queueMessageJump,
    cancelMessageJump,
    channels,
    realtimeChannels,
    viewerReadsOf,
    realtimeAgents,
    realtimeEventViews,
    presentedChannelTail,
    setChannels,
    spaces,
    setSpaces,
    projects,
    setProjects,
    events,
    setEvents,
    agentTraceReplicas,
    setAgentTraceReplicas,
    agents,
    machineDaemons,
    channelReadCounts,
    setChannelReadCounts,
    channelMentionClearedAt,
    channelPinState,
    channelReadCountsBaselineReady,
    setChannelReadCountsBaselineReady,
    selectedChannelId,
    setSelectedChannelId,
    forgetDeletedChannel,
    selectedPageId,
    setSelectedPageId,
    setPendingExplicitSpaceId,
    isMobileViewportRef,
    toggleChannelPinned,
    markChannelResponded,
    runMobileScreenTransition,
    mobileListTransitionRef,
    setWorkingSpaceId,
    history,
    historyCacheRevision,
    loadingWorkspace,
    setLoadingWorkspace,
    loadingHistory,
    setLoadingHistory,
    olderLoading,
    setOlderLoadingChannelId,
    olderLoadFailed,
    setOlderErrorChannelId,
    olderHistoryPrefetcher,
    hasOlderMessages,
    stoppingAgentInstanceIds,
    setStoppingAgentInstanceIds,
    reborningAgentInstanceIds,
    setReborningAgentInstanceIds,
    renamingChannelId,
    setRenamingChannelId,
    updatingChannelVisibilityId,
    setUpdatingChannelVisibilityId,
    outgoingMessages,
    setOutgoingMessages,
    outboundClientIdsByMessageIdRef,
    outboundPreviewByClientIdRef,
    outgoingMessagesRef,
    error,
    setError,
    historyError,
    setHistoryError,
    agentsError,
    setAgentsError,
    spacesError,
    setSpacesError,
    spaceCreateError,
    setSpaceCreateError,
    mobileChannelDetailsOpen,
    setMobileChannelDetailsOpen,
    desktopContext,
    setDesktopContext,
    desktopDaemonStatus,
    setDesktopDaemonStatus,
    desktopUpdateStatus,
    setDesktopUpdateStatus,
    desktopSetupStatus,
    setDesktopSetupStatus,
    agentPresetDiscoveries,
    setAgentPresetDiscoveries,
    loadingAgentPresetDiscoveries,
    setLoadingAgentPresetDiscoveries,
    localActionBusy,
    setLocalActionBusy,
    localActionError,
    setLocalActionError,
    runtimeCheck,
    setRuntimeCheck,
    checkingDesktopUpdates,
    setCheckingDesktopUpdates,
    agentTraceTarget,
    setAgentTraceTarget,
    agentTraceHistoryPanelState,
    setAgentTraceHistoryPanelState,
    agentTraceHistoryBootstrapRevision,
    cancelAgentTraceHistoryBootstrap,
    reconcileAgentTraceChannelAccess,
    reconcileInstances,
    agentConfigDialog,
    setAgentConfigDialog,
    agentConfigForm,
    setAgentConfigForm,
    savingAgentConfig,
    setSavingAgentConfig,
    deletingAgentId,
    setDeletingAgentId,
    composingConversation,
    setComposingConversation,
    channelCreationsRef,
    setCreatingChannelIds,
    workspaceSearchOpen,
    workspaceSearchHere,
    setWorkspaceSearchOpen,
    isMobileViewport,
    renamingSpaceId,
    setRenamingSpaceId,
    newSpaceName,
    setNewSpaceName,
    creatingSpace,
    setCreatingSpace,
    desktopSidebarWidth,
    resizingDesktopSidebar,
    startDesktopSidebarResize,
    handleDesktopSidebarResizeKey,
    mergeAndRememberChannelHistory,
    invalidateStaleChannelHistory,
    queueChannelTimelineScroll,
    markChannelReadToSequence,
    handleTimelineMessageExposed,
    applyChannelHistory,
    preloadChannelHistory,
    noteChannelSwitchIntent,
    warmChannels, warmSearchResults,
    noteAuthoritativeHistoryHead,
    getAuthoritativeHistoryHead,
    selectedChannelCreating,
    cachedCatalogChannels,
    requestLiveChannelSnapshot,
    broadcastChannelUpsert,
    broadcastChannelDelete,
    broadcastOutgoingUpsert,
    broadcastOutgoingRemove,
    broadcastHistoryMessages,
    recordHistoryTailBase,
    routeSpaceId,
    routeChannelId,
    markNativeMessageNotified,
    openWorkspaceSearch,
    selectedChannel,
    selectedChannelProvisional,
    openProvisionalChannel,
    revokeProvisionalChannel,
    purgeRevokedSpace,
    reconcileSettledSpaceCatalog,
    historyRenderAuthorized,
    awaitingOpeningMemory,
    openingFrameVersion,
    fastChannelSwitchStore,
    prepareFastChannelSwitch,
    prewarmTimelineHandlerRef,
    startupBackgroundReady,
    startupCatalogKey,
    setSettledStartupCatalogKey,
    renderableHistory,
    currentSpaceId,
    currentSpace,
    spacesLoaded,
    humanMemberId,
    canUseSelectedChannel,
    agentStatusEvents,
    logoutAndClearDeviceData,
    messageSearch,
    searchRerank,
  };
}
export type WorkspaceShellState = ReturnType<typeof useWorkspaceShellState>;
