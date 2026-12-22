"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CHANNEL_SWITCH_WAIT_MS,
  channelSwitchScaleOf,
  type ChannelAttachment,
  type ChannelMessage,
  type ChannelSnapshot,
  type ChannelSwitchCache,
  type LiveChannel,
  type ObservabilityEvent,
  type SerializedAgent,
  type SerializedMachineDaemon,
  type SerializedSpace,
  type SerializedWorkspace,
} from "@xmatrix/protocol";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  channelAppPath,
  exactChannelIdFromRouteKey,
  resolveCachedSpaceIdForRouteKey,
  resolveChannelRouteKey,
  resolveSpaceRouteKey,
  routeChannelTarget,
  spaceAppPath,
} from "@/components/dashboard/channel-links";
import {
  historyPageProvesSequenceHead,
  resolveEffectivePresentedHead,
  type HistoryPositionCursor,
} from "@/components/dashboard/channel-history";
import {
  accountId,
  channelKey,
  emptyDraft,
  hasAnyDraftAttachments,
} from "@/components/dashboard/composer-draft-algebra";
import { createComposerDraftAtom } from "@/components/dashboard/composer-draft-atom";
import { type AgentTraceHistorySync } from "@/components/dashboard/agent-trace-on-demand";
import { purgeAgentTraceReplicas, type AgentTraceReplica } from "@/components/dashboard/agent-trace-replica";
import { useAuth } from "@/lib/auth-context";
import { purgeAllClientDeviceData } from "@/lib/client-persistence-registry";
import { clearSharedHumanSocketUser, type HumanSocketTransport } from "@/lib/connectivity/human-socket-transport";
import { ReconnectingSocket, type SocketTransport } from "@/lib/connectivity/reconnecting-socket";
import {
  getDesktopBridge,
  type DesktopAgentPresetDiscovery,
  type DesktopBridge,
  type DesktopContext,
  type DesktopDaemonStatus,
  type DesktopRuntimeCheckResult,
  type DesktopSetupStatus,
  type DesktopUpdateStatus,
} from "@/lib/desktop/bridge";
import {
  announceEmbedChannelDisplayed,
  announceEmbedClearPageThread,
  announceEmbedPendingSends,
  isExtensionCompanion,
  isExtensionInlinePopover,
} from "@/lib/extension-embed";
import { useScopedEffect } from "@/lib/lifecycle/use-scope";
import { deleteCachedPageDocument, deleteCachedSpaceData } from "@/lib/pages/page-presentation-cache";
import { PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS, prefetchChannelPrivateConnectorResults } from "@/lib/private-connector-result";
import { isTransientFailure } from "@/lib/query/api-client";
import { untilCallerAborts } from "@/lib/query/caller-abort";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { removeRetiredBrowserReplica } from "@/lib/retired-browser-replica";
import { startWebBuildMonitor } from "@/lib/stale-build-reload";
import { reportChannelSwitchTiming } from "@/lib/startup-timing";
import { usePathname, useRouter } from "@/web/navigation";
import { sameValue } from "../../lib/same-value";
import { userErrorMessage } from "../../lib/user-facing-error";
import { NO_BUSY_INSTANCES } from "./agent-work-view";
import { announceCatalogChange } from "./channel-catalog-refresh";
import { createHistoryBook, historyRevisionFloor } from "./channel-history-book";
import {
  requireSnapshot,
  snapshotFields,
  type HistoryRemoval,
  type HistorySnapshot,
} from "./channel-history-input";
import { ChannelHistoryPreload } from "./channel-history-preload";
import {
  needsHistoryPrefix,
  startChannelHistoryRead,
  type ChannelHistoryReadContext,
} from "./channel-history-read";
import {
  channelCatalogContentRevision,
  channelCatalogHeadSequence,
  channelFrameHistoryVersion,
  channelFrameRequiredVersion,
  isCachedHistoryStaleForChannel,
} from "./channel-history-warmup";
import { createChannelLive } from "./channel-live";
import {
  advanceOpeningFrameVisit,
  applyChannelOpenBundleToCaches,
  hydrateMissingWindowLayoutDeps,
  invalidateChannelOpenBundleSidecars,
  needsMoreOpeningRows,
  prefetchMissingPageEditSnapshots,
  purgeProvisionalChannelSidecars,
  seedBundledPageEdits,
  seedEmptyConversationMemory,
  verifiedOpeningPageEdits,
  type PinnedOpeningFrameVisit,
} from "./channel-open-bundle-cache";
import { hasOpeningContext, hasOpeningMemory, openingEditIds } from "./channel-opening-context";
import { createChannelReadCounts } from "./channel-read-counts";
import { readCountsFromHub } from "./channel-read-sync";
import { createRecentFlowEditSyncPool, prefetchVerifiedOpeningPageEdits } from "./departed-flow-edits";
import { createFastChannelSwitchStore } from "./fast-channel-switch-stage";
import {
  flowOpeningTarget,
  latestHistoryEntry,
  previewTime,
  type FlowOpeningTarget,
} from "./flow-preview";
import { startHumanRelay } from "./human-relay";
import { createRealtimeChannels } from "./instance-store";
import { canPrefetchInBackground, isMobilePowerClient } from "./mobile-dock-policy";
import {
  OLDER_HISTORY_FETCH_TIMEOUT_MS,
  createOlderHistoryPrefetcher,
  isMessageBeforePositionCursor,
  olderHistoryQueryScopeKey,
} from "./older-history-prefetch";
import { createPresentedChannelTail } from "./presented-channel-tail";
import type { ChannelEventView } from "./realtime-channels";
import { createRealtimeCollection } from "./realtime-collection";
import { sendHumanChannelFocus } from "./send-human-channel-focus";
import { spaceLaunchTargetsQuery } from "./space-launch-targets-query";
import { useChannelHistoryWarmup } from "./use-channel-history-warmup";
import { useChannelLiveWatch } from "./use-channel-live";
import { useChannelPins } from "./use-channel-pins";
import { useChannelReconcile } from "./use-channel-reconcile";
import { useDesktopSidebarLayout } from "./use-desktop-sidebar-layout";
import { useHumanFocusHistoryHttpFallback, type ApplyFocusHistory } from "./use-human-focus-history-http-fallback";
import { useMachineDaemonLoad } from "./use-machine-daemon-load";
import { useMessageJump } from "./use-message-jump";
import type { MobileListTransitionDriver } from "./use-mobile-list-transition";
import type { WorkspaceSearchRerank } from "./use-search-rerank";
import { useSelectedChannelHeadCatchUp } from "./use-selected-channel-head-catch-up";
import { useShellDialogs } from "./use-shell-dialogs";
import { useShellLocationSync } from "./use-shell-location-sync";
import { useShellReadState } from "./use-shell-read-state";
import { useStartupBackgroundReady } from "./use-startup-background-ready";
import { nativeBackOwnsAnimation } from "./use-system-back";
import { useWorkingSpaceSync } from "./use-working-space-sync";
import { hydrateSyncStartupTailIfAdmitted, useWorkspaceShellTailCache } from "./use-workspace-shell-tail-cache";
import { rerankWorkspaceSearch, searchWorkspaceMessages } from "./workspace-message-search";
import {
  humanPushConnected,
  invalidateWorkspaceResources,
  type WorkspaceResourceChange,
} from "./workspace-resource-push";
import {
  CHANNEL_HISTORY_CACHE_MAX_AGE_MS,
  CHANNEL_HISTORY_CACHE_MAX_CHANNELS,
  CHANNEL_HISTORY_CACHE_MAX_MESSAGES,
  CHANNEL_ROW_INTENT_DWELL_MS,
  INITIAL_HISTORY_LIMIT,
} from "./workspace-shell-constants";
import { channelLastMessagePreviewFromEntry } from "./workspace-shell-formatters";
import {
  EMPTY_CHANNEL_HISTORY,
  EVENT_LIMIT,
  HISTORY_REFRESH_INTERVAL_MS,
  HUMAN_FOCUS_STABILITY_MS,
  OLDER_HISTORY_LIMIT,
  SPLIT_TOOL_VIEWS,
  adminViewPath,
  agentsProfileEditPath,
  appRouteInfo,
  appViewPath,
  conversationAddress,
  conversationViewOpen,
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
  latestSequence,
  loginPathWithNext,
  metadataString,
  pagesViewPath,
  pagesViewSelection,
  persistWorkingSpace,
  readChannelMentionClearedAt,
  readChannelReadCounts,
  readLastConversation,
  replaceBrowserPath,
  resolveCurrentSpaceId,
  resolveSelectedChannelIdAfterChannelListChange,
  selectedChannelIdAfterRouteChange,
  sortChannels,
  spacesAuthorityReady,
  timestampMs,
  updateChannelFreshInkReadState,
  useIsMobileViewport,
  viewSelectionPath,
  writeLastConversation,
  writeWorkingSpaceCache,
  type AgentConfigDialogState,
  type AgentConfigForm,
  type AgentTraceHistoryPanelState,
  type AgentTraceTarget,
  type AppView,
  type OutgoingMessage,
  type WorkspaceMessageSearch,
} from "./workspace-shell-modules";
import { isFleetView } from "./workspace-shell-navigation";
import { channelEventViews } from "./workspace-shell-presence";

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
  const desktopUpdateBridgeAvailable = Boolean(desktopBridge?.getUpdateStatus && desktopBridge?.onUpdateStatus);

  const knownDesktopEventIdsRef = useRef<Set<string>>(new Set());
  const nativeNotifiedMessageIdsRef = useRef<Set<string>>(new Set());
  const historyBook = useMemo(
    () => createHistoryBook({
      maxMessages: CHANNEL_HISTORY_CACHE_MAX_MESSAGES,
      maxChannels: CHANNEL_HISTORY_CACHE_MAX_CHANNELS,
      maxAgeMs: CHANNEL_HISTORY_CACHE_MAX_AGE_MS,
      accountId: authenticatedUserId,
    }),
    [authenticatedUserId],
  );
  useEffect(() => { void historyBook.recoverChanges(); }, [historyBook]);

  const relayPushConnectedRef = useRef(false);
  const relaySocketRef = useRef<SocketTransport | null>(null);
  const relayReconnectAttemptRef = useRef(0);
  const humanConnectionRef = useRef<ReconnectingSocket<HumanSocketTransport> | null>(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const hasToken = Boolean(token);
  const relaySocketProbeRef = useRef<(() => void) | null>(null);
  const reconcileUnconfirmedOnReconnectRef = useRef<(() => void) | null>(null);
  const lastHumanFocusRequestRef = useRef<{
    socket: SocketTransport;
    channelId: string | null;
    sentAt: number
  } | null>(null);
  const lastHumanHistoryResponseRef = useRef<{
    channelId: string;
    receivedAt: number
  } | null>(null);
  const workspaceErrorRef = useRef<string | null>(null);
  const selectedChannelIdRef = useRef<string | null>(null);
  const historyChannelIdRef = useRef<string | null>(null);
  const enteredChannelIdRef = useRef<string | null>(null);
  const viewRef = useRef<AppView>("messages");
  const eventsRef = useRef<ObservabilityEvent[]>([]);
  const agentTraceHistoryBootstrapRef = useRef<AgentTraceHistorySync | null>(null);
  const channelReadStateUserIdRef = useRef<string | null>(null);
  const desktopBridgeRef = useRef<DesktopBridge | null>(desktopBridge);
  const [realtimeChannels] = useState(() => createRealtimeChannels(mobileListFixture?.channels ?? []));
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
    const nextHead = Math.max(prev?.headSequence ?? 0, channelCatalogHeadSequence(channel), channelCatalogHeadSequence(realtime));
    const candidateRev = Math.max(channelCatalogContentRevision(channel) ?? 0, channelCatalogContentRevision(realtime) ?? 0);
    const nextRev = candidateRev > 0 ? Math.max(prev?.contentRevision ?? 0, candidateRev) : prev?.contentRevision;
    if (nextHead > (prev?.headSequence ?? 0) || (nextRev !== undefined && nextRev > (prev?.contentRevision ?? 0))) {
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
    if (touched && historyBook.has(channelId)) schedulePersistOnSidecarsRef.current?.(channelId);
    return spaceId;
  }, [authenticatedUserId, historyBook, queryClient]);

  const preloadChannelHistory = useCallback((channelId: string, priority: RequestInit["priority"] = "high") => {
    if (!token || !authenticatedUserId) return;
    const heldWindow = historyBook.get(channelId);
    const catalogVersion = mergeChannelHighWater(channelId, undefined);
    const windowUpToDate = Boolean(
      heldWindow && heldWindow.messages.length > 0 &&
      !isCachedHistoryStaleForChannel(heldWindow, catalogVersion) &&
      !(heldWindow.hasOlderMessages && needsMoreOpeningRows(heldWindow.messages)),
    );
    const channelSpaceId = realtimeChannels.get(channelId)?.spaceId ?? routeSpaceIdRef.current ?? "";
    const key = historyPreloadKey(token, channelId);
    if (
      windowUpToDate && heldWindow && !historyPreloadRef.current.isWarming(key) &&
      hasOpeningMemory(queryClient, authenticatedUserId, channelSpaceId, channelId, heldWindow)
    ) {
      const agentIds = openingEditIds(heldWindow);
      const edits = verifiedOpeningPageEdits(queryClient, authenticatedUserId, channelId, heldWindow.contentRevision, agentIds);
      if (edits) {
        prefetchMissingPageEditSnapshots(queryClient, authenticatedUserId, channelSpaceId, token, edits);
      } else if (heldWindow.contentRevision !== undefined) {
        prefetchVerifiedOpeningPageEdits({
          client: queryClient, userId: authenticatedUserId, spaceId: channelSpaceId, channelId,
          revision: heldWindow.contentRevision, ids: agentIds, token,
        });
      }
      void prefetchChannelPrivateConnectorResults(queryClient, {
        userId: authenticatedUserId, token, channelId, messages: heldWindow.messages,
      });
      return;
    }
    historyPreloadRef.current.start(key, async (signal, warmup) => {
      const page = warmup
        ? await untilCallerAborts(warmup, signal)
        : await fetchChannelHistory(token, channelId, {
          limit: INITIAL_HISTORY_LIMIT,
          priority,
          includeOpenBundle: true,
          signal,
        });
      signal.throwIfAborted();
      if (isCachedHistoryStaleForChannel(page, mergeChannelHighWater(channelId, undefined))) return page;
      const spaceId = applyFetchedChannelSidecars(channelId, page, realtimeChannels.get(channelId)?.spaceId ?? routeSpaceIdRef.current);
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
    if (headSequence > (authoritativeHistoryHeadRef.current.get(channelId) ?? 0)) {
      authoritativeHistoryHeadRef.current.set(channelId, headSequence);
    }
  }, []);
  const noteConsecutiveSequenceHead = useCallback((channelId: string, sequence: number | undefined) => {
    if (typeof sequence !== "number" || !Number.isSafeInteger(sequence) || sequence < 1) return;
    const prev = authoritativeHistoryHeadRef.current.get(channelId);
    if (prev !== undefined && sequence === prev + 1) authoritativeHistoryHeadRef.current.set(channelId, sequence);
  }, []);
  const getAuthoritativeHistoryHead = useCallback((channelId: string): number | undefined => authoritativeHistoryHeadRef.current.get(channelId), []);

  const olderHistoryPrefetcher = useMemo(() => createOlderHistoryPrefetcher(), []);
  useEffect(() => { olderHistoryPrefetcher.invalidateAll(); }, [authenticatedUserId, olderHistoryPrefetcher]);

  const fetchChannelHistoryQuery = useCallback<ChannelHistoryReadContext["fetchChannelHistoryQuery"]>(async (
    accessToken, channelId, { freshWindow, ...options },
  ) => {
    if (options.extendSnapshot) return fetchChannelHistory(accessToken, channelId, options);
    const channelSnapshot = realtimeChannels.get(channelId);
    const required = mergeChannelHighWater(channelId, channelSnapshot);
    const knownHead = channelCatalogHeadSequence(required);
    const contentRevision = Math.max(
      olderHistoryQueryScopeKey(historyBook.get(channelId)?.contentRevision),
      channelCatalogContentRevision(required) ?? 0,
    );
    const { signal: callerSignal, ...sharedOptions } = options;
    const isSequenceOlderQuery = options.beforeSequence !== undefined;
    const isPositionOlderQuery = options.beforePosition !== undefined;
    const isOlderPageQuery = isSequenceOlderQuery || isPositionOlderQuery;
    const isInitialTail = options.limit === INITIAL_HISTORY_LIMIT && options.before === undefined &&
      !isSequenceOlderQuery && !isPositionOlderQuery && options.afterSequence === undefined;
    const queryScopeHead = isSequenceOlderQuery ? 0 : isPositionOlderQuery ? contentRevision : knownHead;

    const data = await untilCallerAborts(queryClient.fetchInfiniteQuery({
      queryKey: xmatrixQueryKeys.domain(
        { userId: authenticatedUserId || "anonymous" },
        "message-history",
        [channelId, queryScopeHead, contentRevision, options.limit, options.before ?? null,
          options.beforeSequence ?? null, options.afterSequence ?? null, options.ifContentRevision ?? null,
          options.beforePosition ?? null, options.beforeMessageId ?? null, ...(freshWindow ? ["repair"] : [])],
      ),
      networkMode: "always",
      ...(isOlderPageQuery ? { retry: (failureCount: number, error: unknown) => failureCount < 1 && isTransientFailure(error) } : {}),
      queryFn: async ({ signal }) => {
        if (!freshWindow && isInitialTail) {
          const preloaded = await historyPreloadRef.current.take(
            historyPreloadKey(accessToken, channelId),
            () => mergeChannelHighWater(channelId, undefined),
          );
          if (preloaded) {
            void prefetchChannelPrivateConnectorResults(queryClient, {
              userId: authenticatedUserId, token: accessToken, channelId, messages: preloaded.messages,
              signal, timeoutMs: PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
            });
            return preloaded;
          }
        }
        const page = await fetchChannelHistory(accessToken, channelId, {
          ...sharedOptions,
          ...(isInitialTail ? { priority: "high" } : {}),
          ...(isOlderPageQuery && sharedOptions.timeoutMs === undefined ? { timeoutMs: OLDER_HISTORY_FETCH_TIMEOUT_MS } : {}),
          ...((isInitialTail || isPositionOlderQuery) ? { includeOpenBundle: true } : {}),
          signal,
        });
        const spaceId = applyFetchedChannelSidecars(channelId, page, channelSnapshot?.spaceId ?? routeSpaceIdRef.current);
        await hydrateMissingWindowLayoutDeps({
          queryClient, userId: authenticatedUserId, spaceId, channelId, token: accessToken,
          messages: page.messages, prepending: isOlderPageQuery, signal,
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
      !isOlderPageQuery && (options.afterSequence === undefined || page.replacesWindow) && options.before === undefined &&
      !authoritativeHistoryHeadRef.current.has(channelId) &&
      typeof page.historyHeadSequence === "number" && page.historyHeadSequence > 0 &&
      latestSequence(page.messages) >= page.historyHeadSequence
    ) {
      noteAuthoritativeHistoryHead(channelId, page.historyHeadSequence);
    }
    if (page.principalFreshInkReadState || page.principalAckedSequence !== undefined) {
      setChannelsRef.current?.((current) => updateChannelFreshInkReadState(
        current, channelId, page.principalFreshInkReadState, page.principalAckedSequence,
      ));
    }
    return page;
  }, [applyFetchedChannelSidecars, realtimeChannels, authenticatedUserId, historyBook, mergeChannelHighWater, historyPreloadKey, noteAuthoritativeHistoryHead, queryClient]);

  const timelineActiveRef = useRef(true);
  const timelinePinnedToBottomRef = useRef(true);
  const timelineScrollTopRef = useRef(0);
  const timelineBottomStickUntilRef = useRef(0);
  const timelineBottomStickCleanupRef = useRef<(() => void) | null>(null);
  const previousTimelineLengthRef = useRef(0);
  const lastTimelineScrollTargetRef = useRef<{
    channelId: string | null;
    itemId: string
  }>({
    channelId: null,
    itemId: "",
  });
  const pendingChannelScrollRef = useRef<{ channelId: string } | null>(null);
  const desktopCliSessionSyncTokenRef = useRef("");
  const desktopSetupAutoOpenRef = useRef(false);
  const previousRouteSelectionRef = useRef<{
    routeChannelId: string | null;
    routeSpaceId: string | null;
    view: AppView
  }>({
    routeChannelId: null, routeSpaceId: null, view: "messages",
  });

  const [composerDraftAtom] = useState(() => createComposerDraftAtom({
    accountId: authenticatedUserId ? accountId(authenticatedUserId) : null,
    label: "workspace-shell-drafts",
  }));
  const [view, setView] = useState<AppView>("messages");
  const [browserHash, setBrowserHash] = useState("");
  const channels = useSyncExternalStore(realtimeChannels.subscribeCatalog, realtimeChannels.getCatalogSnapshot, realtimeChannels.getCatalogSnapshot);
  const setChannels = realtimeChannels.set;
  setChannelsRef.current = setChannels;
  const [spaces, setSpaces] = useState<SerializedSpace[]>(() => mobileListFixture?.spaces ?? []);
  const [spacesLoadedUserId, setSpacesLoadedUserId] = useState<string | null>(null);
  const [projects, setProjects] = useState<SerializedWorkspace[]>([]);
  const [events, setEventsState] = useState<ObservabilityEvent[]>([]);
  const setEvents = useCallback(
    (next: ObservabilityEvent[] | ((current: ObservabilityEvent[]) => ObservabilityEvent[])) => {
      const resolved = typeof next === "function" ? next(eventsRef.current) : next;
      eventsRef.current = resolved;
      setEventsState(resolved);
    },
    [],
  );
  const [realtimeEventViews] = useState(() => createRealtimeCollection<ChannelEventView>());
  const [presentedChannelTail] = useState(createPresentedChannelTail);
  const [agentTraceReplicas, setAgentTraceReplicas] = useState<AgentTraceReplica[]>([]);
  const [realtimeAgents] = useState(() => createRealtimeCollection<SerializedAgent>([], (agent) => agent.name));
  const agents = useSyncExternalStore(realtimeAgents.subscribeCatalog, realtimeAgents.getCatalogSnapshot, realtimeAgents.getCatalogSnapshot);
  const [machineDaemons, setMachineDaemons] = useState<SerializedMachineDaemon[]>([]);
  const [channelReadCounts] = useState(() => createChannelReadCounts(mobileListFixture?.readCounts));
  const setChannelReadCounts = channelReadCounts.set;
  const [channelMentionClearedAt, setChannelMentionClearedAt] = useState<Record<string, number>>({});
  const [channelReadCountsBaselineReady, setChannelReadCountsBaselineReady] = useState(Boolean(mobileListFixture));

  const resolveOpeningChannelId = (catalog: ChannelSnapshot[]) => {
    const key = routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey;
    if (!key) return null;
    return resolveChannelRouteKey(catalog, key, resolveCachedSpaceIdForRouteKey(catalog, routeInfo.spaceKey))?.id ?? null;
  };
  const [syncStartupSeed] = useState(() => hydrateSyncStartupTailIfAdmitted({
    mobileListFixture,
    userId: user?.id,
    queryClient,
    historyBook,
    view: routeInfo.view,
    openingChannelId: exactRouteHistoryId,
    resolveOpeningChannelId,
  }));
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(syncStartupSeed.selectedChannelId);

  const {
    pendingMessageJumpRef, openingJumpTarget, messageJumpRevision, bumpMessageJumpRevision,
    highlightedMessageId, armMessageJumpHighlight, queueMessageJump, cancelMessageJump,
    beginMessageJumpSeek, finishMessageJumpSeek, timelineJumpRef, landMessageJump,
    isTimelineTailMessage, settleMessageJump,
  } = useMessageJump({ selectedChannelId, timelineScrollRef, setBrowserHash });

  const [selectedPageId, setSelectedPageId] = useState<string | null>(() => pagesViewSelection(currentBrowserLocation()).pageId);
  const selectedPageIdRef = useRef(selectedPageId);
  selectedPageIdRef.current = selectedPageId;
  const [pendingExplicitSpaceId, setPendingExplicitSpaceId] = useState<string | null>(null);
  const mobileListTransitionRef = useRef<MobileListTransitionDriver | null>(null);
  const runMobileScreenTransition = useCallback((direction: "forward" | "back", update: () => void) => {
    if (nativeBackOwnsAnimation() || !mobileListTransitionRef.current?.run(direction, update)) update();
  }, []);

  const [workingSpaceId, setWorkingSpaceId] = useState<string | null>(null);
  const [workingSpaceLoaded, setWorkingSpaceLoaded] = useState(false);
  const persistedWorkingSpaceRef = useRef<string | null>(null);
  const workingSpaceRedirectedRef = useRef(false);

  const history = useSyncExternalStore(
    historyBook.subscribe,
    () => historyBook.document(selectedChannelId)?.messages ?? EMPTY_CHANNEL_HISTORY,
    () => EMPTY_CHANNEL_HISTORY,
  );
  const hasOlderMessages = useSyncExternalStore(
    historyBook.subscribe,
    () => historyBook.get(selectedChannelId)?.hasOlderMessages ?? false,
    () => false,
  );
  const olderPositionCursor = useSyncExternalStore(
    historyBook.subscribe,
    () => historyBook.get(selectedChannelId)?.olderPositionCursor,
    () => undefined,
  );
  const presentedHistory = useCallback(() => historyBook.document(historyChannelIdRef.current)?.messages ?? EMPTY_CHANNEL_HISTORY, [historyBook]);

  const [historyCacheRevision, setHistoryCacheRevision] = useState(0);
  const [connectedSocket, setConnectedSocket] = useState<object | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(!mobileListFixture);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [olderLoadingChannelId, setOlderLoadingChannelId] = useState<string | null>(null);
  const olderLoading = Boolean(selectedChannelId && olderLoadingChannelId === selectedChannelId);
  const [olderErrorChannelId, setOlderErrorChannelId] = useState<string | null>(null);
  const olderLoadFailed = Boolean(selectedChannelId && olderErrorChannelId === selectedChannelId);
  const [stoppingAgentInstanceIds, setStoppingAgentInstanceIds] = useState<ReadonlySet<string>>(NO_BUSY_INSTANCES);
  const [reborningAgentInstanceIds, setReborningAgentInstanceIds] = useState<ReadonlySet<string>>(NO_BUSY_INSTANCES);
  const [renamingChannelId, setRenamingChannelId] = useState<string | null>(null);
  const [updatingChannelVisibilityId, setUpdatingChannelVisibilityId] = useState<string | null>(null);
  const [outgoingMessages, setOutgoingMessages] = useState<OutgoingMessage[]>([]);
  const outboundClientIdsByMessageIdRef = useRef(new Map<string, string>());
  const outboundPreviewByClientIdRef = useRef(new Map<string, {
    sentAt: string;
    attachments: ChannelAttachment[]
  }>());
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
  const [agentTraceTarget, setAgentTraceTarget] = useState<AgentTraceTarget | null>(null);
  const agentTraceTargetRef = useRef<AgentTraceTarget | null>(null);
  agentTraceTargetRef.current = agentTraceTarget;
  const [agentTraceHistoryPanelState, setAgentTraceHistoryPanelState] = useState<AgentTraceHistoryPanelState | null>(null);
  const [agentTraceHistoryBootstrapRevision, setAgentTraceHistoryBootstrapRevision] = useState(0);

  const cancelAgentTraceHistoryBootstrap = useCallback(() => {
    agentTraceHistoryBootstrapRef.current?.cancel();
    agentTraceHistoryBootstrapRef.current = null;
  }, []);

  const resetActiveAgentTrace = useCallback((action: "close" | "reload") => {
    cancelAgentTraceHistoryBootstrap();
    setAgentTraceHistoryPanelState(null);
    if (action === "close") setAgentTraceTarget(null);
    else setAgentTraceHistoryBootstrapRevision((current) => current + 1);
  }, [cancelAgentTraceHistoryBootstrap]);

  const reconcileAgentTraceChannelAccess = useCallback((nextChannels: ChannelSnapshot[], options: { revalidateAll?: boolean } = {}) => {
    const allowedChannelIds = new Set(nextChannels.map((channel) => channel.id));
    setAgentTraceReplicas((current) => options.revalidateAll ? [] : current.filter((replica) => allowedChannelIds.has(replica.scope.channelId)));
    const currentTarget = agentTraceTargetRef.current;
    if (currentTarget?.channelId && !allowedChannelIds.has(currentTarget.channelId)) resetActiveAgentTrace("close");
    else if (currentTarget && options.revalidateAll) resetActiveAgentTrace("reload");
  }, [resetActiveAgentTrace]);

  const invalidateAgentTraceChannels = useCallback((channelIds: readonly string[], currentTargetAction: "reload" | "close") => {
    const affected = new Set(channelIds);
    if (affected.size === 0) return;
    setAgentTraceReplicas((current) => purgeAgentTraceReplicas(current, { channelIds }));
    const currentTarget = agentTraceTargetRef.current;
    if (!currentTarget || (currentTarget.channelId && !affected.has(currentTarget.channelId))) return;
    resetActiveAgentTrace(currentTargetAction === "close" && currentTarget.channelId ? "close" : "reload");
  }, [resetActiveAgentTrace]);

  const [agentConfigDialog, setAgentConfigDialog] = useState<AgentConfigDialogState | null>(null);
  const [agentConfigForm, setAgentConfigForm] = useState<AgentConfigForm>(() => emptyAgentConfigForm());
  const [savingAgentConfig, setSavingAgentConfig] = useState(false);
  const [deletingAgentId, setDeletingAgentId] = useState<string | null>(null);
  const [composingConversation, setComposingConversation] = useState(false);
  const channelCreationsRef = useRef(new Map<string, Promise<ChannelSnapshot>>());
  const [creatingChannelIds, setCreatingChannelIds] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => { if (view !== "messages") setComposingConversation(false); }, [view]);

  const isMobileViewport = useIsMobileViewport();
  const isMobileViewportRef = useRef(isMobileViewport);
  useLayoutEffect(() => { isMobileViewportRef.current = isMobileViewport; }, [isMobileViewport]);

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

  const resetChannelReadCaches = useCallback((channelId?: string) => {
    if (channelId === undefined) {
      tailContiguity.forget();
      authoritativeHistoryHeadRef.current.clear();
      olderHistoryPrefetcher.invalidateAll();
    } else {
      tailContiguity.forget(channelId);
      authoritativeHistoryHeadRef.current.delete(channelId);
      olderHistoryPrefetcher.invalidateChannel(channelId);
    }
    queryClient.removeQueries({
      queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId || "anonymous" }, "message-history", channelId ? [channelId] : []),
    });
    purgeProductTailCacheChannel(channelId);
    // `tailContiguity` and `purgeProductTailCacheChannel` are declared in the tail cache hook below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticatedUserId, olderHistoryPrefetcher, queryClient]);

  const clearChannelHistory = useCallback((channelId?: string): void => {
    const hadWindow = channelId !== undefined && historyBook.has(channelId);
    resetChannelReadCaches(channelId);
    if (channelId === undefined) {
      historyBook.delete();
    } else {
      historyBook.delete(channelId);
      if (!hadWindow && selectedChannelIdRef.current === channelId) void openChannelRevalidation.request(channelId);
    }
  }, [historyBook, openChannelRevalidation, resetChannelReadCaches]);

  const invalidateStaleChannelHistory = useCallback((channelId: string, removal?: HistoryRemoval): void => {
    if (!historyBook.has(channelId) || (selectedChannelIdRef.current !== channelId && !historyBook.hasLocalChanges(channelId))) {
      clearChannelHistory(channelId);
      return;
    }
    resetChannelReadCaches(channelId);
    historyBook.invalidate(channelId, removal);
    if (selectedChannelIdRef.current === channelId) void openChannelRevalidation.request(channelId);
  }, [clearChannelHistory, historyBook, openChannelRevalidation, resetChannelReadCaches]);

  const syncChannelSummaryFromHistory = useCallback((channelId: string, messages: ChannelMessage[]) => {
    const messageCount = historyMessageCountEstimate(messages);
    const latestEntry = latestHistoryEntry(messages);
    const lastMessage = latestEntry ? channelLastMessagePreviewFromEntry(latestEntry) : undefined;
    const updatedAt = lastMessage?.editedAt ?? lastMessage?.sentAt;
    if (!messageCount && !updatedAt && !lastMessage) return;

    setChannels((current) => {
      let changed = false;
      const next = current.map((channel) => {
        if (channel.id !== channelId) return channel;
        const nextMessageCount = messageCount ? Math.max(channel.messageCount || 0, messageCount) : channel.messageCount;
        const nextUpdatedAt = updatedAt && timestampMs(updatedAt) > timestampMs(channel.updatedAt) ? updatedAt : channel.updatedAt;
        const nextLastMessage = lastMessage && (!channel.lastMessage || previewTime(lastMessage) >= previewTime(channel.lastMessage))
          ? (channel.lastMessage && sameValue(lastMessage, channel.lastMessage) ? channel.lastMessage : lastMessage)
          : channel.lastMessage;
        if (nextMessageCount === channel.messageCount && nextUpdatedAt === channel.updatedAt && nextLastMessage === channel.lastMessage) {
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

  const applyRemoteHistoryRef = useRef<((channelId: string, messages: ChannelMessage[], hasOlderMessages: boolean, clientMessageId?: string) => void) | null>(null);
  const applyRemoteDeleteRef = useRef<((channelId: string) => void) | null>(null);
  const applyRemoteSpaceEvictRef = useRef<((spaceId: string) => void) | null>(null);
  const [settledStartupCatalogKey, setSettledStartupCatalogKey] = useState<string | null>(null);

  const {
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
    cachedCatalogChannels,
    setCachedCatalogChannels,
    hydrateSpaceCatalog,
  } = useWorkspaceShellTailCache({
    user,
    token,
    queryClient,
    mobileListFixture,
    channels,
    channelsRef,
    getChannel: realtimeChannels.get,
    selectedChannelId,
    openingChannelId: exactRouteHistoryId,
    initialHydratedEntry: syncStartupSeed.hydratedEntry,
    resolveOpeningChannelId,
    hasAuthoritativeCatalog: settledStartupCatalogKey !== null,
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
    onRemoteHistoryMessages: (channelId, messages, hasOlder, clientMessageId) =>
      applyRemoteHistoryRef.current?.(channelId, messages, hasOlder, clientMessageId),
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

  const historyCacheIsShown = useCallback((channelId: string): boolean => {
    const selectedId = selectedChannelIdRef.current;
    if (!selectedId) return false;
    if (channelId === selectedId) return true;
    const channel = realtimeChannels.get(channelId);
    if (!channel) return false;
    if (isThreadChannel(channel)) return metadataString(channel.metadata, "threadRootChannelId") === selectedId;
    const selected = realtimeChannels.get(selectedId);
    return !selected || metadataString(selected.metadata, "threadRootChannelId") === channelId;
  }, [realtimeChannels]);

  const {
    noteReadStateAnswered, clearChannels,
    reconcileInstances,
    viewerReadsOf,
  } = useChannelReconcile({ user, realtimeChannels, setChannels, tokenRef, selectedChannelId });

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
    if (typeof contentRevision === "number" && held?.contentRevision !== undefined && contentRevision > held.contentRevision) {
      void openChannelRevalidation.request(channelId);
    }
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
      if (incoming[0]?.messageId) outboundClientIdsByMessageIdRef.current.set(incoming[0].messageId, clientMessageId);
      setOutgoingMessages((current) => current.filter((item) => item.clientMessageId !== clientMessageId));
    } else {
      const incomingIds = new Set(incoming.map((item) => item.messageId));
      setOutgoingMessages((current) => current.filter((item) => !incomingIds.has(item.clientMessageId)));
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
    if (typeof contentRevision !== "number" || typeof prevRevision !== "number" || contentRevision <= prevRevision) return;
    if (authenticatedUserId) invalidateChannelOpenBundleSidecars(queryClient, authenticatedUserId, channelId);
    void queryClient.invalidateQueries({
      predicate: (query) => Array.isArray(query.queryKey) && query.queryKey.includes("page-message-edits") && query.queryKey.includes(channelId),
    });
  }, [authenticatedUserId, queryClient]);

  const onChannelSwitchMessages = useCallback((channelId: string) => {
    const active = channelSwitchTimingRef.current;
    if (!active || active.channelId !== channelId || active.messagesMs !== undefined || typeof performance === "undefined") return;
    active.messagesMs = Math.max(0, performance.now() - active.startedAt);
  }, []);

  const applyChannelHistory = useCallback((
    snapshot: HistorySnapshot,
    mode: "merge" | "rebuild",
    base?: ReturnType<typeof historyBook.baseAtRead>,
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

  const routeSpaceId = useMemo(() => resolveSpaceRouteKey(spaces, routeInfo.spaceKey), [routeInfo.spaceKey, spaces]);
  const routeChannelKey = routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey;
  const routeChannelId = useMemo(
    () => resolveChannelRouteKey(channels, routeChannelKey, routeSpaceId)?.id || null,
    [channels, routeChannelKey, routeSpaceId],
  );
  const cachedRouteChannel = useMemo(() => {
    if (routeChannelId || !authenticatedUserId || !routeChannelKey) return null;
    const cachedSpaceId = routeSpaceId ?? resolveCachedSpaceIdForRouteKey(cachedCatalogChannels, routeInfo.spaceKey);
    return resolveChannelRouteKey(cachedCatalogChannels, routeChannelKey, cachedSpaceId);
  }, [authenticatedUserId, cachedCatalogChannels, routeChannelId, routeChannelKey, routeInfo.spaceKey, routeSpaceId]);

  const authoritativeSelectedChannel = useMemo(
    () => channels.find((channel) => channel.id === selectedChannelId) ?? (selectedChannelId ? realtimeChannels.get(selectedChannelId) ?? null : null),
    [channels, realtimeChannels, selectedChannelId],
  );
  const provisionalSelectedChannel = useMemo(
    () => (!authoritativeSelectedChannel && authenticatedUserId && selectedChannelId
      ? cachedCatalogChannels.find((channel) => channel.id === selectedChannelId) ?? null
      : null),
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
    if (existing?.channelId === channelId && !rowPress && now - existing.startedAt < 500) return;
    holdProductTailCachePersistForSwitch();
    const cachedHistory = historyBook.get(channelId);
    const listedRow = channelsRef.current.find((ch) => ch.id === channelId);
    const catalogVersion = mergeChannelHighWater(channelId, listedRow);
    const cachedStale = isCachedHistoryStaleForChannel(cachedHistory, catalogVersion);
    const underfilled = Boolean(cachedHistory?.hasOlderMessages && needsMoreOpeningRows(cachedHistory.messages));
    const channelSpaceId = realtimeChannels.get(channelId)?.spaceId ?? listedRow?.spaceId ?? routeSpaceIdRef.current ?? "";
    const cachedWindowReady = Boolean(
      !cachedStale && cachedHistory?.messages.length && !underfilled && authenticatedUserId &&
      hasOpeningContext(queryClient, authenticatedUserId, channelSpaceId, channelId, cachedHistory),
    );
    const preloadKey = token ? historyPreloadKey(token, channelId) : "";
    if (!cachedWindowReady && token && historyPreloadRef.current.isWarming(preloadKey)) preloadChannelHistory(channelId);
    const hasPriorPreload = Boolean(!cachedWindowReady && token && historyPreloadRef.current.has(preloadKey));
    let adoptedSettledPreload = false;
    if (hasPriorPreload && !historyBook.hasLocalChanges(channelId)) {
      const settledPreload = historyPreloadRef.current.peekResolved(preloadKey, () => catalogVersion);
      if (settledPreload) {
        const floor = historyRevisionFloor(historyBook.get(channelId));
        if (floor === undefined || (settledPreload.contentRevision !== undefined && settledPreload.contentRevision >= floor)) {
          applyChannelHistory(requireSnapshot(settledPreload), "merge", historyBook.baseAtRead(channelId, catalogVersion));
          adoptedSettledPreload = true;
        }
      }
    }
    const messagesAlreadyPresent = Boolean(!cachedStale && cachedHistory?.messages.length);
    const cache: ChannelSwitchCache = cachedWindowReady ? "hit" : hasPriorPreload ? "preload" : "miss";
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
    if (selectedChannelIdRef.current === channelId && !realtimeChannels.get(channelId) && !channelsRef.current.some((ch) => ch.id === channelId)) {
      setSelectedChannelId(null);
    }
  }, [broadcastChannelDelete, channelsRef, evictCachedCatalogChannel, realtimeChannels]);

  const reconcileSettledSpaceCatalog = useCallback((spaceId: string, authoritativeChannelIds: ReadonlySet<string>) => {
    if (!spaceId) return;
    for (const row of cachedCatalogChannels) {
      if (row.spaceId === spaceId && !authoritativeChannelIds.has(row.id) && !realtimeChannels.get(row.id)) {
        revokeProvisionalChannel(row.id, spaceId);
      }
    }
  }, [cachedCatalogChannels, realtimeChannels, revokeProvisionalChannel]);

  const spacesLoaded = spacesAuthorityReady(spacesLoadedUserId, authenticatedUserId);
  const resolvedSpaceId = resolveCurrentSpaceId({
    pendingExplicitSpaceId, routeSpaceId, workingSpaceId,
    selectedChannelSpaceId: selectedChannel?.spaceId ?? null,
    spaces, spacesLoaded,
  });
  const startupCatalogKey = token && authenticatedUserId ? JSON.stringify([authenticatedUserId, resolvedSpaceId]) : null;

  const requestedLiveChannelId = useMemo(() => {
    const raw = routeInfo.view === "messages" ? routeInfo.channelKey || routeInfo.legacyChannelId : routeInfo.conversationKey;
    return raw ? routeChannelTarget(raw)?.channelId ?? null : null;
  }, [routeInfo.channelKey, routeInfo.conversationKey, routeInfo.legacyChannelId, routeInfo.view]);
  const requestedLiveChannelIdRef = useRef<string | null>(requestedLiveChannelId);
  requestedLiveChannelIdRef.current = requestedLiveChannelId;

  useEffect(() => {
    if (!user?.id || !requestedLiveChannelId) return;
    const hasChannel = realtimeChannels.get(requestedLiveChannelId);
    const hasRows = Boolean(historyBook.get(requestedLiveChannelId)?.messages.length) ||
      outgoingMessagesRef.current.some((item) => item.channelId === requestedLiveChannelId);
    if (!hasChannel || !hasRows) requestLiveChannelSnapshot(requestedLiveChannelId);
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
      ? Boolean(mobileListFixture || spacesError || (spacesLoaded && (spaces.length === 0 || Boolean(resolvedSpaceId))))
      : isMessagesChannelRoute
        ? Boolean(historyError || (selectedChannelId === startupHistoryChannelId && !loadingHistory))
        : Boolean(
            mobileListFixture || spacesError || (spacesLoaded && spaces.length === 0) ||
            (resolvedSpaceId && startupCatalogKey && settledStartupCatalogKey === startupCatalogKey),
          ),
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
  useEffect(() => { if (pendingExplicitSpaceId && routeSpaceId === pendingExplicitSpaceId) setPendingExplicitSpaceId(null); }, [pendingExplicitSpaceId, routeSpaceId]);

  const [fastChannelSwitchStore] = useState(createFastChannelSwitchStore);
  const prewarmTimelineHandlerRef = useRef<((channelId: string, messages: readonly ChannelMessage[]) => void) | null>(null);
  const cancelFastChannelSwitch = useCallback(() => { fastChannelSwitchStore.cancel(); }, [fastChannelSwitchStore]);
  useEffect(() => () => fastChannelSwitchStore.cancel(), [fastChannelSwitchStore]);

  useShellLocationSync({
    setComposingConversation, setMobileChannelDetailsOpen, setPendingExplicitSpaceId,
    setBrowserPath, pathname, setBrowserHash, setSelectedPageId, timelineActiveRef,
    timelineScrollRef, timelinePinnedToBottomRef, timelineScrollTopRef, markSelectedChannelReadNow, messagesEndRef,
    onCancelFastSwitch: cancelFastChannelSwitch,
  });
  useWorkingSpaceSync({ user, token, setWorkingSpaceId, persistedWorkingSpaceRef, setWorkingSpaceLoaded });

  useEffect(() => { setView(routeInfo.view); }, [routeInfo.view]);
  viewRef.current = view;
  useEffect(() => { selectedChannelIdRef.current = selectedChannelId; }, [selectedChannelId]);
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
      book: historyBook, client: queryClient, userId: authenticatedUserId,
      token: () => tokenRef.current, onSynced: scheduleProductTailCachePersist,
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
    if (!prior || prior.book !== historyBook || prior.userId !== authenticatedUserId || prior.id === selectedChannelId) return;
    pool.onChannelChange(prior.id, selectedChannelId, (channelId) => realtimeChannels.get(channelId)?.spaceId ?? routeSpaceIdRef.current);
  }, [authenticatedUserId, historyBook, realtimeChannels, selectedChannelId]);

  useEffect(() => { if (view === "activity" && eventsRef.current !== events) setEventsState(eventsRef.current); }, [view, events]);

  useLayoutEffect(() => {
    timelineBottomStickCleanupRef.current?.();
    if (!selectedChannelId) {
      pendingChannelScrollRef.current = null;
      return;
    }
    queueChannelTimelineScroll(selectedChannelId);
    previousTimelineLengthRef.current = 0;
  }, [queueChannelTimelineScroll, selectedChannelId]);
  useEffect(() => () => timelineBottomStickCleanupRef.current?.(), []);

  useEffect(() => {
    historyBook.delete();
    tailContiguity.forget();
    authoritativeHistoryHeadRef.current.clear();
  }, [historyBook, tailContiguity, user?.id]);

  useEffect(() => { composerDraftAtom.setAccount(user?.id ? accountId(user.id) : null); }, [composerDraftAtom, user?.id]);
  useScopedEffect("app", "workspace-shell-draft-persistence", (scope) => { composerDraftAtom.attachWindowPersistence(scope); }, [composerDraftAtom]);

  useEffect(() => startWebBuildMonitor({
    canReloadOnStart: () => desktopBridge?.client !== "desktop" && !tokenRef.current,
    canReloadQuietly: () => outgoingMessagesRef.current.length === 0 && !historyBook.hasLocalChanges() && !hasAnyDraftAttachments(composerDraftAtom.getBook()),
    onBeforeReload: () => composerDraftAtom.flush(),
  }), [composerDraftAtom, desktopBridge, historyBook]);

  useEffect(() => {
    if (!loading && !user) router.replace(loginPathWithNext(currentLoginReturnPath(pathname || "/app")));
  }, [loading, pathname, router, user]);

  useEffect(() => { if (exactRouteHistoryId) preloadChannelHistory(exactRouteHistoryId); }, [exactRouteHistoryId, preloadChannelHistory]);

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
        if (channelSwitchTimingRef.current?.channelId === channelId && channelSwitchTimingRef.current.cache === "hit") return;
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
  useEffect(() => { hydrateSpaceCatalog(resolvedSpaceId); }, [hydrateSpaceCatalog, resolvedSpaceId]);

  for (const ch of channels) mergeChannelHighWater(ch.id, ch);
  const getCatalogChannelWithHighWater = useCallback((id: string) =>
    mergeChannelHighWater(id, channelsRef.current.find((ch) => ch.id === id)), [channelsRef, mergeChannelHighWater]);
  const observeCatalogHighWater = useCallback((channel: ChannelSnapshot) => {
    mergeChannelHighWater(channel.id, channel);
  }, [mergeChannelHighWater]);

  const handleChannelHistoryWarmed = useCallback((channelId: string) => {
    scheduleProductTailCachePersist(channelId);
    const held = historyBook.get(channelId);
    if (!held?.messages.length) return;
    onChannelSwitchMessages(channelId);
    if (selectedChannelIdRef.current !== channelId) prewarmTimelineHandlerRef.current?.(channelId, held.messages);
  }, [historyBook, onChannelSwitchMessages, scheduleProductTailCachePersist]);

  const { warmChannels, warmSearchResults } = useChannelHistoryWarmup({
    historyPreloadRef, historyPreloadKey, token, userId: authenticatedUserId, queryClient,
    ready: Boolean(authenticatedUserId && startupBackgroundReady), spaceId: resolvedSpaceId,
    channels, selectedChannelId, selectedChannelIdRef, historyBook,
    socketConnection: connectedSocket, socketLive: relaySocketLive, historyTailContiguous,
    beginHistoryTailRead, onWarmed: handleChannelHistoryWarmed, noteAuthoritativeHistoryHead,
    getCatalogChannel: getCatalogChannelWithHighWater,
  });

  useEffect(() => {
    realtimeAgents.set([]);
    setEvents([]);
    setAgentTraceReplicas([]);
    channelReadStateUserIdRef.current = null;
    resetChannelReadSync();
    viewportExposureRef.current = {};
    clearChannels();
    setChannelReadCountsBaselineReady(false);
    setChannelReadCounts(authenticatedUserId ? readChannelReadCounts(authenticatedUserId) : {});
    setChannelMentionClearedAt(authenticatedUserId ? readChannelMentionClearedAt(authenticatedUserId) : {});
  }, [viewportExposureRef, authenticatedUserId, clearChannels, resetChannelReadSync, realtimeAgents, setChannelReadCounts, setEvents]);

  const evictChannelLocalState = useCallback((channelId: string) => {
    historyBook.delete(channelId);
    tailContiguity.forget(channelId);
    composerDraftAtom.updateChannel(channelKey(channelId), () => emptyDraft(), { persist: "immediate" });
  }, [composerDraftAtom, historyBook, tailContiguity]);

  const clearSelectedIf = useCallback((matches: (selectedId: string) => boolean) => {
    if (selectedChannelIdRef.current && matches(selectedChannelIdRef.current)) {
      historyChannelIdRef.current = null;
      setSelectedChannelId(null);
      if (isExtensionCompanion()) announceEmbedClearPageThread();
    }
  }, []);

  const forgetDeletedChannel = useCallback((channelId: string, { broadcast = true } = {}) => {
    const spaceId = realtimeChannels.get(channelId)?.spaceId ?? cachedCatalogChannels.find((row) => row.id === channelId)?.spaceId ?? null;
    invalidateAgentTraceChannels([channelId], "close");
    evictChannelLocalState(channelId);
    evictCachedCatalogChannel(channelId, spaceId);
    if (broadcast) broadcastChannelDelete(channelId);
    setOutgoingMessages((current) => current.filter((item) => item.channelId !== channelId));
    setChannels((current) => current.filter((channel) => channel.id !== channelId));
    announceCatalogChange({ kind: "structure" });
    clearSelectedIf((selectedId) => selectedId === channelId);
    const route = appRouteInfo(currentBrowserLocation());
    const routeKey = route.channelKey || route.legacyChannelId;
    const named = resolveChannelRouteKey(channelsRef.current, routeKey, resolveSpaceRouteKey(spacesRef.current, route.spaceKey))?.id
      ?? exactChannelIdFromRouteKey(routeKey || "") ?? routeKey;
    if (named !== channelId) return;
    const list = spaceId ? `${spaceAppPath(spaceId, spacesRef.current)}/channels` : "/app";
    setHistoryError(null);
    replaceBrowserPath(list);
    setBrowserPath(list);
  }, [broadcastChannelDelete, cachedCatalogChannels, channelsRef, clearSelectedIf, evictCachedCatalogChannel, evictChannelLocalState, invalidateAgentTraceChannels, realtimeChannels, setChannels]);

  const purgeRevokedSpace = useCallback((spaceId: string, { broadcast = true } = {}) => {
    if (!spaceId) return;
    const affectedChannelIds = [...new Set([
      ...channelsRef.current.filter((channel) => channel.spaceId === spaceId).map((channel) => channel.id),
      ...cachedCatalogChannels.filter((channel) => channel.spaceId === spaceId).map((channel) => channel.id),
    ])];
    invalidateAgentTraceChannels(affectedChannelIds, "close");
    for (const channelId of affectedChannelIds) {
      evictChannelLocalState(channelId);
      purgeProductTailCacheChannel(channelId);
      purgeProvisionalChannelSidecars(queryClient, authenticatedUserId, channelId, spaceId);
    }
    setCachedCatalogChannels((current) => current.filter((row) => row.spaceId !== spaceId));
    setOutgoingMessages((current) => current.filter((item) => !affectedChannelIds.includes(item.channelId)));
    setChannels((current) => current.filter((channel) => channel.spaceId !== spaceId));
    setSpaces((current) => current.filter((space) => space.id !== spaceId));
    if (authenticatedUserId) {
      queryClient.removeQueries({ queryKey: xmatrixQueryKeys.channels({
        userId: authenticatedUserId,
        spaceId,
      }) });
      queryClient.removeQueries({
        queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId }, "page-tree", [spaceId]),
        exact: true,
      });
      queryClient.removeQueries({ queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId }, "page-document", [spaceId]) });
    }
    if (productTailCacheStoreRef.current) void productTailCacheStoreRef.current.deleteSpaceData(spaceId);
    else if (authenticatedUserId) void deleteCachedSpaceData(authenticatedUserId, spaceId);
    if (broadcast) broadcastSpaceEvict(spaceId);
    clearSelectedIf((selectedId) => affectedChannelIds.includes(selectedId));
    announceCatalogChange({ kind: "structure" });
  }, [authenticatedUserId, broadcastSpaceEvict, cachedCatalogChannels, channelsRef, clearSelectedIf, evictChannelLocalState, invalidateAgentTraceChannels, productTailCacheStoreRef, purgeProductTailCacheChannel, queryClient, setCachedCatalogChannels, setChannels]);

  applyRemoteDeleteRef.current = (channelId) => forgetDeletedChannel(channelId, { broadcast: false });
  applyRemoteSpaceEvictRef.current = (spaceId) => purgeRevokedSpace(spaceId, { broadcast: false });

  const onFocusHistoryApplied = useCallback((channelId: string) => {
    productTailCacheGapRef.current.delete(channelId);
    productTailCacheHydratedStampsRef.current.delete(channelId);
    onChannelSwitchMessages(channelId);
  }, [onChannelSwitchMessages, productTailCacheGapRef, productTailCacheHydratedStampsRef]);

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
    token, selectedChannelIdRef, historyChannelIdRef, channelsRef, historyBook,
    applyHistory: applyFocusHistory, recordTailBase: recordHistoryTailBase,
    onChannelNotFound: forgetDeletedChannel, setHistoryError, setLoadingHistory,
  });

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
    channelsRef, historyBook, viewerReadsOf, reconcileInstances, applyFocusHistory, cancelAgentTraceHistoryBootstrap,
    composerDraftAtom, clearChannelHistory, invalidateStaleChannelHistory, invalidateAgentTraceChannels,
    forgetDeletedChannel, purgeRevokedSpace, syncChannelSummaryFromHistory, mergeAndRememberChannelHistory,
    broadcastOutgoingRemove, noteAuthoritativeHistoryHead, getAuthoritativeHistoryHead, noteConsecutiveSequenceHead,
    observeChannelReadSequence, queueChannelTimelineScroll, recordHistoryTailBase, reconcileAgentTraceChannelAccess,
    humanHistoryFallback, tailContiguity, onFocusHistoryApplied, productTailCacheHydratedStampsRef, queryClient,
    realtimeAgents, realtimeChannels, observeCatalogHighWater, scheduleProductTailCachePersist, setChannels,
    hasToken, user, markNativeMessageNotified, channelLive,
  ]);

  useEffect(() => {
    if (token && !relayPushConnectedRef.current) humanConnectionRef.current?.replace();
  }, [token]);

  useEffect(() => {
    let connected = humanPushConnected();
    const onPush = (event: Event) => {
      const next = (event as CustomEvent<{ connected: boolean }>).detail.connected;
      if (next === connected) return;
      connected = next;
      void invalidateWorkspaceResources(queryClient);
    };
    const onResource = (event: Event) => {
      void invalidateWorkspaceResources(queryClient, (event as CustomEvent<WorkspaceResourceChange>).detail);
    };
    window.addEventListener("xmatrix:human-push", onPush);
    window.addEventListener("xmatrix:workspace-resource-changed", onResource);
    return () => {
      window.removeEventListener("xmatrix:human-push", onPush);
      window.removeEventListener("xmatrix:workspace-resource-changed", onResource);
    };
  }, [queryClient]);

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
      if (leavingFocusedChannel && relayPushConnectedRef.current && isMobilePowerClient()) {
        const now = Date.now();
        if (now - lastMobileLeaveReconcileAtRef.current >= 15_000) {
          lastMobileLeaveReconcileAtRef.current = now;
          void reconcileInstances();
        }
      }
    };
    if (focusedChannelId !== null) {
      dispatchFocus();
      return;
    }
    const timer = window.setTimeout(dispatchFocus, HUMAN_FOCUS_STABILITY_MS);
    return () => window.clearTimeout(timer);
  }, [channelLive, getAuthoritativeHistoryHead, historyBook, reconcileInstances, selectedChannelCreating, selectedChannelId, view]);

  const workspaceQueriesEnabled = Boolean(token && authenticatedUserId && !mobileListFixture);
  useQuery(spaceLaunchTargetsQuery(authenticatedUserId, token, resolvedSpaceId, workspaceQueriesEnabled && startupBackgroundReady));
  const workspaceRefetchInterval = () => (document.hidden || (relayPushConnectedRef.current && workspaceErrorRef.current === null) ? false : HISTORY_REFRESH_INTERVAL_MS);
  const sharedWorkspaceQueryOptions = {
    staleTime: 15_000,
    refetchInterval: workspaceRefetchInterval,
    refetchIntervalInBackground: false as const,
  };
  const queryUserScope = { userId: authenticatedUserId || "anonymous" };
  const spacesQuery = useQuery({
    queryKey: xmatrixQueryKeys.spaces(queryUserScope),
    queryFn: ({ signal }) => fetchSpacesForLanding(token!, signal),
    enabled: workspaceQueriesEnabled,
    ...sharedWorkspaceQueryOptions,
  });
  const projectsQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain(queryUserScope, "workspace-projects"),
    queryFn: ({ signal }) => fetchProjects(token!, signal),
    enabled: workspaceQueriesEnabled && startupBackgroundReady,
    ...sharedWorkspaceQueryOptions,
  });
  const eventsQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain(queryUserScope, "workspace-events", [EVENT_LIMIT]),
    queryFn: ({ signal }) => fetchEvents(token!, EVENT_LIMIT, signal),
    enabled: workspaceQueriesEnabled && startupBackgroundReady,
    ...sharedWorkspaceQueryOptions,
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
    setLoadingWorkspace(spacesQuery.isPending);
    const primaryError = spacesQuery.error ?? projectsQuery.error;
    if (primaryError) {
      const message = userErrorMessage(primaryError, "Couldn't load your Spaces");
      setError(message);
      setSpacesError(message);
      return;
    }
    if (projectsQuery.data) setProjects(projectsQuery.data);
    if (eventsQuery.data) setEvents(eventsQuery.data.filter((event) => !isLlmTraceEvent(event)));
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
    const requestedChannel = resolveChannelRouteKey(
      nextChannels,
      currentRoute.channelKey || currentRoute.legacyChannelId,
      resolveSpaceRouteKey(nextSpaces, currentRoute.spaceKey),
    );
    setSelectedChannelId((current) => resolveSelectedChannelIdAfterChannelListChange({
      channels: nextChannels, current, requestedChannelId: requestedChannel?.id || null,
    }));
  }, [
    channelsRef, clearChannels, authenticatedUserId, setChannels, setChannelReadCounts, setEvents,
    eventsQuery.data, mobileListFixture, projectsQuery.data, projectsQuery.error,
    reconcileAgentTraceChannelAccess, spacesQuery.data, spacesQuery.error, spacesQuery.isPending, token,
  ]);

  useLayoutEffect(() => {
    const prev = previousRouteSelectionRef.current;
    const routeSelectionChanged = prev.routeChannelId !== routeChannelId || prev.routeSpaceId !== routeSpaceId || prev.view !== routeInfo.view;
    previousRouteSelectionRef.current = { routeChannelId, routeSpaceId, view: routeInfo.view };
    if (routeSelectionChanged) setMobileChannelDetailsOpen(false);
    const effectiveChannels = routeChannelId || !cachedRouteChannel ? channels : [...channels, cachedRouteChannel];
    setSelectedChannelId((current) => selectedChannelIdAfterRouteChange({
      channels: effectiveChannels,
      current,
      routeChannelId: routeChannelId ?? cachedRouteChannel?.id ?? null,
      routeNamesChannel: Boolean(routeChannelKey),
      routeSelectionChanged: routeSelectionChanged || Boolean(!current && cachedRouteChannel),
    }));
  }, [cachedRouteChannel, channels, routeChannelId, routeChannelKey, routeInfo.view, routeSpaceId]);

  const observedChannelReadSeqRef = useRef<{
    userId: string | null;
    byChannel: Map<string, number>
  }>({
    userId: null,
    byChannel: new Map(),
  });
  useEffect(() => {
    if (!user || channels.length === 0 || channelReadStateUserIdRef.current !== user.id) return;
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
    updateChannelReadCounts((current) => readCountsFromHub(current, channels, readOnThisDevice));
    setChannelReadCountsBaselineReady(true);
  }, [channels, observeChannelReadSequence, readOnThisDevice, updateChannelReadCounts, user]);

  const selectedChannelAudience = selectedChannel ? `${selectedChannel.spaceId}:${selectedChannel.mode}` : null;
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
    channelId: null, visitId: 0, wasProvisional: false, pinned: { headSequence: null, contentRevision: null },
  });
  channelOpeningVisitRef.current = advanceOpeningFrameVisit(
    channelOpeningVisitRef.current, selectedChannelId, selectedChannelProvisional, liveRequiredFrameVersion,
  );
  const { headSequence: requiredHeadSequence, contentRevision: requiredContentRevision } = channelOpeningVisitRef.current.pinned;
  const enteringStaleCachedChannel = Boolean(
    selectedChannelId && !selectedChannelProvisional && enteredChannelIdRef.current !== selectedChannelId &&
    isCachedHistoryStaleForChannel(selectedHistoryWindow, mergeChannelHighWater(selectedChannelId, authoritativeSelectedChannel)),
  );
  const historyRenderAuthorized = Boolean(mobileListFixture || (user?.id && selectedChannelId && !enteringStaleCachedChannel));
  const renderableHistory = historyRenderAuthorized ? history : EMPTY_CHANNEL_HISTORY;
  const currentVisitId = channelOpeningVisitRef.current.visitId;
  const openingBundle = useMemo(() => {
    if (!token || !selectedChannelId || !historyBook.get(selectedChannelId)?.messages.length) return;
    return historyPreloadRef.current.openingBundle(historyPreloadKey(token, selectedChannelId));
  }, [historyBook, historyPreloadKey, selectedChannelId, token]);
  const awaitingBundle = useSyncExternalStore(
    openingBundle?.subscribe ?? noBundleSubscription, openingBundle?.pending ?? noPendingBundle, noPendingBundle,
  );
  const awaitingOpeningMemory = Boolean(
    awaitingBundle && authenticatedUserId && authoritativeSelectedChannel && selectedHistoryWindow?.messages.length &&
    !selectedHistoryWindow.provisional && !historyBook.hasLocalChanges(authoritativeSelectedChannel.id) &&
    !hasOpeningContext(queryClient, authenticatedUserId, authoritativeSelectedChannel.spaceId, authoritativeSelectedChannel.id, selectedHistoryWindow),
  );
  const switchScale = useCallback((channelId: string) => {
    const catalogRow = channelsRef.current.find((ch) => ch.id === channelId);
    const heldWindow = historyBook.get(channelId);
    return channelSwitchScaleOf(Math.max(
      catalogRow?.messageCount ?? -1,
      channelCatalogHeadSequence(catalogRow) ?? -1,
      heldWindow?.historyHeadSequence ?? -1,
      heldWindow ? heldWindow.messages.length : -1,
    ));
  }, [channelsRef, historyBook]);

  useEffect(() => {
    const active = channelSwitchTimingRef.current;
    if (!active || active.channelId !== selectedChannelId || active.checkpointClosed || view !== "messages" || !token || !authenticatedUserId) return;
    const close = () => { active.checkpointClosed = true; };
    if (document.hidden) { close(); return; }
    const wait = Math.max(0, CHANNEL_SWITCH_WAIT_MS - (performance.now() - active.startedAt));
    const timer = setTimeout(() => {
      if (active !== channelSwitchTimingRef.current || active.checkpointClosed || document.hidden) return;
      close();
      const scale = switchScale(active.channelId);
      if (!scale || scale === "empty") return;
      const row = channelsRef.current.find((ch) => ch.id === active.channelId);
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
      cache: active.cache, visibleMs: Math.max(0, performance.now() - active.startedAt),
      messagesMs: active.messagesMs, scale: switchScale(channelId),
    });
  }, [switchScale, token]);

  const buildOpeningFrameVersion = useCallback((
    channelId: string,
    visitId: number,
    required: { headSequence: number | null; contentRevision: number | null },
    historyVersion: ReturnType<typeof channelFrameHistoryVersion>,
  ) => ({
    visitId,
    refreshHistory: () => openChannelRevalidation.request(channelId),
    onVisible: () => completeChannelSwitchTiming(channelId),
    required,
    history: historyVersion,
  }), [completeChannelSwitchTiming, openChannelRevalidation]);

  const openingFrameVersion = useMemo(
    () => (selectedChannelId && !mobileListFixture
      ? buildOpeningFrameVersion(
          selectedChannelId,
          currentVisitId,
          { headSequence: requiredHeadSequence, contentRevision: requiredContentRevision },
          historyRenderAuthorized ? channelFrameHistoryVersion(selectedHistoryWindow) : null,
        )
      : undefined),
    [buildOpeningFrameVersion, currentVisitId, historyRenderAuthorized, mobileListFixture, requiredContentRevision, requiredHeadSequence, selectedChannelId, selectedHistoryWindow],
  );

  const prepareFastChannelSwitch = useCallback((
    channelId: string,
    targetChannel: ChannelSnapshot,
    pendingTarget: FlowOpeningTarget | null = null,
  ) => {
    if (mobileListFixture || !user?.id) return null;
    const heldWindow = historyBook.get(channelId);
    if (
      !heldWindow || heldWindow.messages.length === 0 ||
      !hasOpeningContext(queryClient, user.id, targetChannel.spaceId, channelId, heldWindow) ||
      isCachedHistoryStaleForChannel(heldWindow, getCatalogChannelWithHighWater(channelId))
    ) return null;
    const required = channelFrameRequiredVersion(mergeChannelHighWater(channelId, targetChannel));
    return {
      heldWindow,
      openingJumpTarget: flowOpeningTarget(pendingTarget, targetChannel, latestHistoryEntry(heldWindow.messages)),
      openingFrameVersion: buildOpeningFrameVersion(channelId, currentVisitId + 1, required, channelFrameHistoryVersion(heldWindow)),
    };
  }, [buildOpeningFrameVersion, currentVisitId, getCatalogChannelWithHighWater, historyBook, mergeChannelHighWater, mobileListFixture, queryClient, user?.id]);

  useMachineDaemonLoad({
    token, backgroundReady: startupBackgroundReady, relayPushConnectedRef,
    machinesViewOpen: isFleetView(view), setMachineDaemons,
  });

  const adoptIncrementalHistory = useCallback((
    channelId: string,
    messages: ChannelMessage[],
    markTailRead?: (channelId: string) => void,
  ) => {
    mergeAndRememberChannelHistory(channelId, messages);
    productTailCacheGapRef.current.delete(channelId);
    productTailCacheHydratedStampsRef.current.delete(channelId);
    if (markTailRead) markTailRead(channelId);
    else recordHistoryTailBase(channelId);
  }, [mergeAndRememberChannelHistory, productTailCacheGapRef, productTailCacheHydratedStampsRef, recordHistoryTailBase]);

  const selectedChannelKnown = Boolean(authoritativeSelectedChannel);
  useLayoutEffect(() => startChannelHistoryRead({
    mobileListFixture,
    selectedChannelId,
    historyChannelIdRef,
    historyBook,
    setHistoryError,
    setLoadingHistory,
    token,
    enteredChannelIdRef,
    tailContiguity,
    selectedChannelKnown,
    selectedChannelCreating,
    selectedSpaceId: authoritativeSelectedChannel?.spaceId,
    selectedChannelIdRef,
    queueChannelTimelineScroll,
    lastHumanFocusRequestRef,
    lastHumanHistoryResponseRef,
    relaySocketLive,
    viewRef,
    productTailCacheGapRef,
    historyPreloadRef,
    historyPreloadKey,
    historyTailContiguous,
    beginHistoryTailRead,
    fetchChannelHistoryQuery,
    adoptIncrementalHistory,
    applyChannelHistory,
    subscribeAuthoritativeRefresh: openChannelRevalidation.subscribe,
    getAuthoritativeHistoryHead,
    getCatalogChannel: getCatalogChannelWithHighWater,
    productTailCacheHydratedStampsRef,
    historyRefreshInFlightRef,
    preloadChannelHistory,
    queryClient,
    userId: authenticatedUserId,
    onChannelSwitchMessages,
    onChannelAccessDenied: forgetDeletedChannel,
  }), [
    forgetDeletedChannel, onChannelSwitchMessages, historyBook, adoptIncrementalHistory, applyChannelHistory,
    openChannelRevalidation, getAuthoritativeHistoryHead, getCatalogChannelWithHighWater, beginHistoryTailRead,
    queueChannelTimelineScroll, historyTailContiguous, productTailCacheHydrationTick, purgeProductTailCacheChannel,
    relaySocketLive, selectedChannelId, selectedChannelAudience, authoritativeSelectedChannel?.spaceId,
    syncChannelSummaryFromHistory, token, user?.id, fetchChannelHistoryQuery, historyPreloadKey,
    preloadChannelHistory, mobileListFixture, selectedChannelKnown, selectedChannelCreating, tailContiguity,
    productTailCacheGapRef, productTailCacheHydratedStampsRef, queryClient, authenticatedUserId,
  ]);

  const presentedHead = selectedChannelId && history.at(-1)?.channelId === selectedChannelId ? latestSequence(history) : 0;
  const effectivePresentedHead = selectedChannelId
    ? resolveEffectivePresentedHead(presentedHead, authoritativeHistoryHeadRef.current.get(selectedChannelId))
    : 0;
  const presentedEntry = useMemo(
    () => (selectedChannelId && history.at(-1)?.channelId === selectedChannelId ? latestHistoryEntry(history) : undefined),
    [history, selectedChannelId],
  );
  const openingTarget = useMemo(() => flowOpeningTarget(openingJumpTarget, selectedChannel, presentedEntry), [openingJumpTarget, selectedChannel, presentedEntry]);
  useLayoutEffect(() => {
    const preview = presentedEntry ? channelLastMessagePreviewFromEntry(presentedEntry) : undefined;
    presentedChannelTail.set(presentedEntry && preview ? {
      channelId: presentedEntry.channelId,
      sequence: presentedHead,
      preview,
    } : null);
  }, [presentedChannelTail, presentedEntry, presentedHead]);

  useSelectedChannelHeadCatchUp({
    channelId: token && authoritativeSelectedChannel ? selectedChannelId : null,
    knownHead: authoritativeSelectedChannel?.historyHeadSequence,
    presentedHead: effectivePresentedHead,
    knownContentRevision: authoritativeSelectedChannel ? channelCatalogContentRevision(authoritativeSelectedChannel) : undefined,
    presentedContentRevision: selectedChannelId ? historyBook.snapshot(selectedChannelId)?.contentRevision : undefined,
    catchUp: async (channelId, afterSequence, options) => {
      const accessToken = token;
      const stillOpen = () => selectedChannelIdRef.current === channelId && historyChannelIdRef.current === channelId;
      if (!accessToken || !stillOpen()) return { ok: false, found: 0 };
      const collected: ChannelMessage[] = [];
      let cursor = afterSequence;
      let stillHasMore = Boolean(options?.revisionDrift);
      const base = historyBook.baseAtRead(channelId);
      for (let pageIdx = 0; !stillHasMore && pageIdx < 5; pageIdx += 1) {
        const newerPage = await fetchChannelHistoryQuery(accessToken, channelId, {
          limit: OLDER_HISTORY_LIMIT,
          afterSequence: cursor,
        });
        if (!stillOpen()) return { ok: false, found: 0 };
        if (!base.acceptsDelta(newerPage)) {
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
        tailContiguity.forget(channelId);
        const latestPage = await fetchChannelHistoryQuery(accessToken, channelId, { limit: INITIAL_HISTORY_LIMIT });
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

  const prewarmBeforePosition = olderPositionCursor?.beforePosition;
  const prewarmBeforeMessageId = olderPositionCursor?.beforeMessageId;
  const selectedChannelContentRevision = olderHistoryQueryScopeKey(
    (selectedChannelId ? historyBook.get(selectedChannelId)?.contentRevision : undefined)
      ?? (typeof selectedChannel?.contentAuthority?.contentRevision === "number" ? selectedChannel.contentAuthority.contentRevision : undefined),
  );
  useEffect(() => {
    if (
      !token || !selectedChannelId || !conversationViewOpen(view) || loadingHistory || !hasOlderMessages ||
      !prewarmBeforePosition || !canPrefetchInBackground() || historyChannelIdRef.current !== selectedChannelId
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
  }, [fetchChannelHistoryQuery, hasOlderMessages, loadingHistory, olderHistoryPrefetcher, prewarmBeforeMessageId, prewarmBeforePosition, selectedChannelContentRevision, selectedChannelId, token, view]);

  const currentSpaceId = resolvedSpaceId;
  useEffect(() => { setSpaceCreateError(null); }, [view]);
  useEffect(() => { setSpacesError(null); }, [currentSpaceId]);
  const { channelPinState, toggleChannelPinned } = useChannelPins({
    token,
    userId: user?.id,
    spaceId: currentSpaceId,
  });
  const currentSpace = useMemo(() => spaces.find((space) => space.id === currentSpaceId) || null, [currentSpaceId, spaces]);

  const lastConversationCheckedRef = useRef(false);
  const reopenedConversationRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!authenticatedUserId || lastConversationCheckedRef.current) return;
    lastConversationCheckedRef.current = true;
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

  useEffect(() => {
    if (workingSpaceRedirectedRef.current || spaces.length === 0) return;
    const liveRoute = appRouteInfo(currentBrowserLocation());
    if (routeSpaceId || routeInfo.legacyChannelId || routeInfo.view !== "messages" || liveRoute.view !== "messages") {
      workingSpaceRedirectedRef.current = true;
      return;
    }
    if (!workingSpaceId && !workingSpaceLoaded) return;
    workingSpaceRedirectedRef.current = true;
    if (!workingSpaceId || !spaces.some((space) => space.id === workingSpaceId)) return;
    setView("messages");
    setSelectedChannelId(null);
    const nextPath = `${spaceAppPath(workingSpaceId, spaces)}/channels`;
    replaceBrowserPath(nextPath);
    setBrowserPath(nextPath);
  }, [routeInfo.legacyChannelId, routeInfo.view, routeSpaceId, spaces, workingSpaceId, workingSpaceLoaded]);

  useEffect(() => {
    if (!currentSpaceId || !user?.id || !token || persistedWorkingSpaceRef.current === currentSpaceId) return;
    persistedWorkingSpaceRef.current = currentSpaceId;
    setWorkingSpaceId(currentSpaceId);
    writeWorkingSpaceCache(user.id, currentSpaceId);
    void persistWorkingSpace(token, currentSpaceId, fetch);
  }, [currentSpaceId, fetch, token, user?.id]);

  useEffect(() => {
    if (!selectedChannel || view !== "messages") return;
    const locationRoute = appRouteInfo(currentBrowserLocation());
    const locationChannel = resolveChannelRouteKey(
      [selectedChannel],
      locationRoute.channelKey || locationRoute.legacyChannelId,
      resolveSpaceRouteKey(spaces, locationRoute.spaceKey),
    );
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
    const viewPath = appViewPath(selectedChannel, view, currentSpaceId, spaces);
    const preservesReturn = view === "admin" || view === "settings" || view === "apps" || view === "team" || view === "import";
    const location = preservesReturn ? currentLoginReturnPath() : currentBrowserLocation();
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
    if (!desktopBridge || !token || !desktopSetupStatus || desktopSetupStatus.completedAt || desktopSetupAutoOpenRef.current || !currentSpaceId) return;
    desktopSetupAutoOpenRef.current = true;
    setView("local");
    const nextPath = appViewPath(selectedChannel, "local", currentSpaceId, spaces);
    replaceBrowserPath(nextPath);
    setBrowserPath(nextPath);
  }, [currentSpaceId, desktopBridge, desktopSetupStatus, selectedChannel, spaces, token]);

  const humanMemberId = user ? `user:${user.id}` : "";
  useEffect(() => {
    if (!spacesLoaded) return;
    const authorizedSpaceIds = new Set(spaces.map((space) => space.id));
    if (selectedChannel && !authorizedSpaceIds.has(selectedChannel.spaceId)) {
      purgeRevokedSpace(selectedChannel.spaceId, { broadcast: false });
      return;
    }
    const revokedCachedSpaceIds = new Set(cachedCatalogChannels.map((row) => row.spaceId).filter((id): id is string => Boolean(id) && !authorizedSpaceIds.has(id)));
    for (const spaceId of revokedCachedSpaceIds) purgeRevokedSpace(spaceId, { broadcast: false });
  }, [cachedCatalogChannels, purgeRevokedSpace, selectedChannel, spaces, spacesLoaded]);

  const canUseSelectedChannel = Boolean(authoritativeSelectedChannel);
  const agentStatusEvents = useMemo(() => [...events, ...agentTraceReplicas.flatMap((replica) => replica.events)], [agentTraceReplicas, events]);
  useLayoutEffect(() => {
    const ids = new Set(["", ...agentStatusEvents.flatMap((event) => (event.channelId ? [event.channelId] : []))]);
    const previousRows = new Map(realtimeEventViews.getSnapshot().map((entry) => [entry.id, entry]));
    const previous = new Map([...previousRows].map(([id, entry]) => [id, entry.events]));
    const views = channelEventViews(agentStatusEvents, [...ids], previous);
    realtimeEventViews.set([...views].map(([id, nextEvents]) => {
      const before = previousRows.get(id);
      return before?.events === nextEvents ? before : { id, events: nextEvents };
    }), "live");
  }, [agentStatusEvents, realtimeEventViews]);

  const previousSharedSocketUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    const previous = previousSharedSocketUserIdRef.current;
    previousSharedSocketUserIdRef.current = authenticatedUserId;
    if (previous && previous !== authenticatedUserId && isExtensionCompanion()) clearSharedHumanSocketUser(previous);
  }, [authenticatedUserId]);

  const logoutAndClearDeviceData = useCallback(async () => {
    composerDraftAtom.setAccount(null);
    if (authenticatedUserId && isExtensionCompanion()) clearSharedHumanSocketUser(authenticatedUserId);
    setCachedCatalogChannels([]);
    await purgeAllClientDeviceData(authenticatedUserId, { activeStore: productTailCacheStoreRef.current });
    clearChannelHistory();
    await logout();
    router.push("/login");
  }, [authenticatedUserId, clearChannelHistory, composerDraftAtom, logout, productTailCacheStoreRef, router, setCachedCatalogChannels]);

  useEffect(() => { void removeRetiredBrowserReplica(); }, []);

  const messageSearch = useMemo<WorkspaceMessageSearch | undefined>(() => {
    if (!token || !currentSpaceId) return undefined;
    return (
      query,
      resumeToken,
      filters,
    ) => searchWorkspaceMessages({ token, spaceId: currentSpaceId, query, resumeToken, ...filters });
  }, [currentSpaceId, token]);
  const searchRerank = useMemo<WorkspaceSearchRerank | undefined>(() => {
    if (!token || !currentSpaceId) return undefined;
    return {
      spaceId: currentSpaceId,
      rerank: (
        query,
        candidates,
        signal,
      ) => rerankWorkspaceSearch({ token, spaceId: currentSpaceId, query, candidates, signal }),
    };
  }, [currentSpaceId, token]);

  const pendingSendCount = useMemo(
    () => creatingChannelIds.size + outgoingMessages.filter((item) => item.status === "pending").length,
    [creatingChannelIds.size, outgoingMessages],
  );
  useEffect(() => { if (isExtensionInlinePopover()) announceEmbedPendingSends(pendingSendCount); }, [pendingSendCount]);

  const selectedChannelHasDisplayedRows = Boolean(
    selectedChannel && (historyRenderAuthorized || history.length > 0 || outgoingMessages.some((item) => item.channelId === selectedChannel.id)),
  );
  useEffect(() => {
    if (!isExtensionCompanion() || isExtensionInlinePopover() || !selectedChannel || !selectedChannelHasDisplayedRows) return;
    announceEmbedChannelDisplayed(`/app/${encodeURIComponent(selectedChannel.spaceId)}/channels/${encodeURIComponent(selectedChannel.id)}`);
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
    warmChannels,
    warmSearchResults,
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
