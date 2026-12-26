"use client";
import * as ss from "#mbt/shell_state";
import { announceCatalogChange } from "./channel-catalog-refresh";
import { sameValue } from "../../lib/same-value";
import {
  requireSnapshot, snapshotFields, type HistoryRemoval, type HistorySnapshot,
} from "./channel-history-input";
import { createHistoryBook, historyRevisionFloor } from "./channel-history-book";
import { startHumanRelay } from "./human-relay";
import { createChannelReadCounts } from "./channel-read-counts";
import { useShellReadState } from "./use-shell-read-state";
import { useChannelReconcile } from "./use-channel-reconcile";
import { useShellLocationSync } from "./use-shell-location-sync";
import { useWorkingSpaceSync } from "./use-working-space-sync";
import {
  channelCatalogContentRevision, channelCatalogHeadSequence, channelFrameHistoryVersion,
  channelFrameRequiredVersion, isCachedHistoryStaleForChannel,
} from "./channel-history-warmup";
import { createRecentFlowEditSyncPool } from "./departed-flow-edits";
import {
  hasOpeningContext, hasOpeningMemory, openingContextStatus,
  openingInlineDiffBaselines, openingInlineLinkedPageIds, openingTailEdits,
} from "./channel-opening-context";
import {
  needsHistoryPrefix, startChannelHistoryRead, type ChannelHistoryReadContext,
} from "./channel-history-read";
import { channelEventViews } from "./workspace-shell-presence";
import type { ChannelEventView } from "./realtime-channels";
import { createRealtimeCollection } from "./realtime-collection";
import { createRealtimeChannels } from "./instance-store";
import { createPresentedChannelTail } from "./presented-channel-tail";
import { createFastChannelSwitchStore } from "./fast-channel-switch-stage";
import { useMachineDaemonLoad } from "./use-machine-daemon-load";
import {
  advanceOpeningFrameVisit, applyChannelOpenBundleToCaches, applyOlderRegionOpenBundleToCaches,
  completeOpeningContextDependencies,
  hydrateMissingWindowLayoutDeps, invalidateChannelOpenBundleSidecars, isStalePageMessageEditsQuery,
  needsMoreOpeningRows, seedBundledPageEdits, seedEmptyConversationMemory, purgeProvisionalChannelSidecars,
  type PinnedOpeningFrameVisit,
} from "./channel-open-bundle-cache";
import { ChannelHistoryPreload } from "./channel-history-preload";
import {
  PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS, prefetchChannelPrivateConnectorResults,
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
  CHANNEL_HISTORY_CACHE_MAX_AGE_MS, CHANNEL_HISTORY_CACHE_MAX_CHANNELS, CHANNEL_HISTORY_CACHE_MAX_MESSAGES,
  CHANNEL_ROW_INTENT_DWELL_MS, INITIAL_HISTORY_LIMIT,
} from "./workspace-shell-constants";
import { reportChannelSwitchTiming } from "@/lib/startup-timing";
import {
  CHANNEL_SWITCH_WAIT_MS, channelSwitchScaleOf, type ChannelAttachment, type ChannelMessage, type ChannelSnapshot,
  type ChannelSwitchCache, type LiveChannel, type ObservabilityEvent, type SerializedAgent,
  type SerializedMachineDaemon, type SerializedSpace, type SerializedWorkspace,
} from "@xmatrix/protocol";
import { sendHumanChannelFocus } from "./send-human-channel-focus";
import { canPrefetchInBackground, isMobilePowerClient } from "./mobile-dock-policy";
import { createChannelLive } from "./channel-live";
import { useChannelLiveWatch } from "./use-channel-live";
import { useChannelHistoryWarmup } from "./use-channel-history-warmup";
import { ReconnectingSocket, type SocketTransport } from "@/lib/connectivity/reconnecting-socket";
import { clearSharedHumanSocketUser, type HumanSocketTransport } from "@/lib/connectivity/human-socket-transport";
import { channelLastMessagePreviewFromEntry } from "./workspace-shell-formatters";
import { useMessageJump } from "./use-message-jump";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { NO_BUSY_INSTANCES } from "./agent-work-view";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "@/web/navigation";
import { useAuth } from "@/lib/auth-context";
import {
  announceEmbedChannelDisplayed, announceEmbedClearPageThread, announceEmbedPendingSends, isExtensionCompanion,
  isExtensionInlinePopover,
} from "@/lib/extension-embed";
import { untilCallerAborts } from "@/lib/query/caller-abort";
import { userErrorMessage } from "../../lib/user-facing-error";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import {
  historyPageProvesSequenceHead, resolveEffectivePresentedHead, type HistoryPositionCursor,
} from "@/components/dashboard/channel-history";
import { isTransientFailure } from "@/lib/query/api-client";
import {
  createOlderHistoryPrefetcher, isMessageBeforePositionCursor, OLDER_HISTORY_FETCH_TIMEOUT_MS,
  olderHistoryQueryScopeKey,
} from "./older-history-prefetch";
import { useScopedEffect } from "@/lib/lifecycle/use-scope";
import {
  accountId, channelKey, emptyDraft, hasAnyDraftAttachments,
} from "@/components/dashboard/composer-draft-algebra";
import { createComposerDraftAtom } from "@/components/dashboard/composer-draft-atom";
import { startWebBuildMonitor } from "@/lib/stale-build-reload";
import { purgeAgentTraceReplicas, type AgentTraceReplica } from "@/components/dashboard/agent-trace-replica";
import { type AgentTraceHistorySync } from "@/components/dashboard/agent-trace-on-demand";
import {
  exactChannelIdFromRouteKey, channelAppPath, resolveCachedSpaceIdForRouteKey, resolveChannelRouteKey,
  resolveSpaceRouteKey, routeChannelTarget, spaceAppPath,
} from "@/components/dashboard/channel-links";
import { rerankWorkspaceSearch, searchWorkspaceMessages } from "./workspace-message-search";
import type { WorkspaceSearchRerank } from "./use-search-rerank";
import { hydrateSyncStartupTailIfAdmitted, useWorkspaceShellTailCache } from "./use-workspace-shell-tail-cache";
import { removeRetiredBrowserReplica } from "@/lib/retired-browser-replica";
import { useHumanFocusHistoryHttpFallback, type ApplyFocusHistory } from "./use-human-focus-history-http-fallback";
import {
  humanPushConnected, invalidateWorkspaceResources, type WorkspaceResourceChange,
} from "./workspace-resource-push";
import { useSelectedChannelHeadCatchUp } from "./use-selected-channel-head-catch-up";
import { purgeAllClientDeviceData } from "@/lib/client-persistence-registry";
import { deleteCachedPageDocument, deleteCachedSpaceData } from "@/lib/pages/page-presentation-cache";
import { flowOpeningTarget, latestHistoryEntry, previewTime, type FlowOpeningTarget } from "./flow-preview";
import {
  AgentConfigDialogState, AgentConfigForm, AgentTraceHistoryPanelState, AgentTraceTarget, AppView,
  EMPTY_CHANNEL_HISTORY, EVENT_LIMIT, HISTORY_REFRESH_INTERVAL_MS, HUMAN_FOCUS_STABILITY_MS, OLDER_HISTORY_LIMIT,
  OutgoingMessage, WorkspaceMessageSearch, appRouteInfo, appViewPath, conversationViewOpen, pagesViewPath,
  SPLIT_TOOL_VIEWS, adminViewPath, agentsProfileEditPath, viewSelectionPath, pagesViewSelection,
  createMobileListFixture, currentBrowserLocation, currentLoginReturnPath, emptyAgentConfigForm,
  fetchChannelHistory, fetchEvents, fetchProjects, fetchSpacesForLanding, historyMessageCountEstimate,
  isLlmTraceEvent, isThreadChannel, metadataString, latestSequence, loginPathWithNext, persistWorkingSpace,
  readChannelMentionClearedAt, readChannelReadCounts, conversationAddress, readLastConversation,
  writeLastConversation, resolveCurrentSpaceId, spacesAuthorityReady, replaceBrowserPath,
  resolveSelectedChannelIdAfterChannelListChange, selectedChannelIdAfterRouteChange, sortChannels, timestampMs,
  updateChannelFreshInkReadState, useIsMobileViewport, writeWorkingSpaceCache,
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
  const desktopUpdateBridgeAvailable = Boolean(desktopBridge?.getUpdateStatus && desktopBridge?.onUpdateStatus);
  const knownDesktopEventIdsRef = useRef<Set<string>>(new Set());
  const nativeNotifiedMessageIdsRef = useRef<Set<string>>(new Set());

  const historyBook = useMemo(() => createHistoryBook({
    maxMessages: CHANNEL_HISTORY_CACHE_MAX_MESSAGES,
    maxChannels: CHANNEL_HISTORY_CACHE_MAX_CHANNELS,
    maxAgeMs: CHANNEL_HISTORY_CACHE_MAX_AGE_MS,
    accountId: authenticatedUserId,
  }), [authenticatedUserId]);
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
  const lastHumanFocusRequestRef = useRef<{ socket: SocketTransport; channelId: string | null; sentAt: number } | null>(null);
  const lastHumanHistoryResponseRef = useRef<{ channelId: string; receivedAt: number } | null>(null);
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
    const chRev = channelCatalogContentRevision(channel);
    const rtRev = channelCatalogContentRevision(realtime);
    const merged = ss.ssMergeChannelHighWater({
      hasPrev: Boolean(prev), prevHeadSequence: prev?.headSequence ?? 0,
      hasPrevRevision: prev?.contentRevision !== undefined, prevContentRevision: prev?.contentRevision ?? 0,
      hasChannel: Boolean(channel), channelHeadSequence: channelCatalogHeadSequence(channel),
      hasChannelRevision: chRev !== undefined, channelContentRevision: chRev ?? 0, hasRealtime: Boolean(realtime),
      realtimeHeadSequence: channelCatalogHeadSequence(realtime), hasRealtimeRevision: rtRev !== undefined,
      realtimeContentRevision: rtRev ?? 0,
    });
    if (merged.shouldStore) {
      byChannel.set(channelId, {
        headSequence: merged.nextHeadSequence,
        ...(merged.hasNextRevision ? { contentRevision: merged.nextContentRevision } : {}),
      });
    }
    if (!merged.hasResult) return undefined;
    return {
      historyHeadSequence: merged.nextHeadSequence,
      lastMessageSequence: merged.nextHeadSequence,
      ...(merged.hasNextRevision ? { contentAuthority: { contentRevision: merged.nextContentRevision } } : {}),
    };
  }, [realtimeChannels]);

  const historyPreloadRef = useRef(new ChannelHistoryPreload<Awaited<ReturnType<typeof fetchChannelHistory>>>());
  const [selectedOpeningPreloadTick, setSelectedOpeningPreloadTick] = useState(0);
  const setChannelsRef = useRef<((updater: (current: LiveChannel[]) => LiveChannel[]) => void) | null>(null);
  const historyPreloadKey = useCallback(
    (accessToken: string, channelId: string) => ss.ssBuildHistoryPreloadKey(authenticatedUserId ?? undefined, accessToken, channelId),
    [authenticatedUserId],
  );
  const schedulePersistOnSidecarsRef = useRef<((channelId: string) => void) | null>(null);

  const applyFetchedChannelSidecars = useCallback((
    channelId: string,
    page: Awaited<ReturnType<typeof fetchChannelHistory>>,
    fallbackSpaceId: string | null | undefined,
    isOlderRegion = false,
  ): string | null | undefined => {
    const plan = ss.ssPlanSidecarApplication({
      hasUserId: Boolean(authenticatedUserId), openBundleSpaceId: page.openBundle?.spaceId,
      fallbackSpaceId: fallbackSpaceId ?? undefined, hasOpenBundle: Boolean(page.openBundle),
      emptyMemoryContext: Boolean(page.emptyMemoryContext), hasPageEdits: Boolean(page.pageEdits),
      hasContentRevision: typeof page.contentRevision === "number", historyBookHasChannel: historyBook.has(channelId),
      isOlderRegion,
    });
    if (authenticatedUserId) {
      if (plan.applyOlderRegionBundle && page.openBundle) {
        applyOlderRegionOpenBundleToCaches(
          queryClient,
          authenticatedUserId,
          page.openBundle,
          page.contentRevision,
          historyBook.get(channelId)?.contentRevision,
        );
      } else if (plan.applyOpenBundle && page.openBundle) {
        applyChannelOpenBundleToCaches(queryClient, authenticatedUserId, page.openBundle, page.contentRevision);
      }
      if (plan.seedEmptyMemory && plan.resolvedSpaceId) {
        seedEmptyConversationMemory(queryClient, authenticatedUserId, plan.resolvedSpaceId, channelId);
      }
      if (plan.seedBundledPageEdits && page.pageEdits && typeof page.contentRevision === "number") {
        seedBundledPageEdits(queryClient, authenticatedUserId, channelId, page.pageEdits, undefined, page.contentRevision);
      }
      if (plan.schedulePersist) schedulePersistOnSidecarsRef.current?.(channelId);
    }
    return plan.resolvedSpaceId ?? null;
  }, [authenticatedUserId, historyBook, queryClient]);

  const openingContextForChannel = useCallback((
    channelId: string,
    explicitChannel?: Pick<ChannelSnapshot, "id" | "spaceId" | "metadata"> | null,
  ) => {
    const channel = explicitChannel
      ?? realtimeChannels.get(channelId)
      ?? channelsRef.current.find((ch) => ch.id === channelId)
      ?? null;
    const targetSpaceId = channel?.spaceId ?? routeSpaceIdRef.current ?? null;
    const spaceMetadata = targetSpaceId
      ? (spacesRef.current.find((sp) => sp.id === targetSpaceId)?.metadata ?? null)
      : null;
    return { channel, spaceMetadata };
  }, [channelsRef, realtimeChannels]);

  const prefetchOpenBundleFollowUps = useCallback((
    channelId: string,
    page: Awaited<ReturnType<typeof fetchChannelHistory>>,
    spaceId: string | null | undefined,
    accessToken: string,
    latestContext: ReturnType<typeof openingContextForChannel>,
    signal?: AbortSignal,
    continueLane?: () => boolean,
  ) => {
    if (!authenticatedUserId || !spaceId || page.messages.length === 0 || historyBook.get(channelId)?.provisional) return;
    const edits = page.contentRevision !== undefined && page.openBundle?.pageEdits?.spaceId === spaceId
      ? openingTailEdits(queryClient, authenticatedUserId, channelId, page, latestContext)
      : undefined;
    void completeOpeningContextDependencies({
      queryClient,
      userId: authenticatedUserId,
      spaceId,
      token: accessToken,
      edits,
      linkedPageIds: openingInlineLinkedPageIds(queryClient, authenticatedUserId, spaceId, channelId, page, latestContext),
      getDiffBaselines: () => openingInlineDiffBaselines(queryClient, authenticatedUserId, spaceId, channelId, page, latestContext),
      signal,
      continueLane,
    });
  }, [authenticatedUserId, historyBook, queryClient]);

  const preloadChannelHistory = useCallback((channelId: string, priority: RequestInit["priority"] = "high") => {
    const heldWindow = historyBook.get(channelId);
    const catalogVersion = mergeChannelHighWater(channelId, undefined);
    const channelSpaceId = realtimeChannels.get(channelId)?.spaceId ?? routeSpaceIdRef.current ?? "";
    const openingContext = openingContextForChannel(channelId);
    const key = token ? historyPreloadKey(token, channelId) : "";
    const edits = heldWindow && authenticatedUserId
      ? openingTailEdits(queryClient, authenticatedUserId, channelId, heldWindow, openingContext)
      : undefined;
    const plan = ss.ssPlanPreloadChannelHistory({
      hasToken: Boolean(token), hasUserId: Boolean(authenticatedUserId), hasHeldWindow: Boolean(heldWindow),
      heldMessageCount: heldWindow?.messages.length ?? 0,
      heldIsStale: isCachedHistoryStaleForChannel(heldWindow, catalogVersion),
      heldHasOlderMessages: Boolean(heldWindow?.hasOlderMessages),
      heldNeedsMoreOpeningRows: Boolean(heldWindow && needsMoreOpeningRows(heldWindow.messages)),
      isWarming: Boolean(key && historyPreloadRef.current.isWarming(key)),
      hasOpeningMemory: Boolean(heldWindow && authenticatedUserId && hasOpeningMemory(queryClient, authenticatedUserId, channelSpaceId, channelId, heldWindow, openingContext)),
      hasVerifiedEdits: Boolean(edits), hasHeldContentRevision: heldWindow?.contentRevision !== undefined,
    });
    if (plan.action === "skip" || !token || !authenticatedUserId) return;
    if (plan.action === "warm_from_held" && heldWindow) {
      if (plan.prefetchPrivateConnectors) {
        void prefetchChannelPrivateConnectorResults(queryClient, {
          userId: authenticatedUserId, token, channelId, messages: heldWindow.messages,
        });
      }
      void completeOpeningContextDependencies({
        queryClient,
        userId: authenticatedUserId,
        spaceId: channelSpaceId,
        token,
        edits: plan.prefetchMissingEdits ? edits : undefined,
        linkedPageIds: openingInlineLinkedPageIds(queryClient, authenticatedUserId, channelSpaceId, channelId, heldWindow, openingContext),
        getDiffBaselines: () => openingInlineDiffBaselines(queryClient, authenticatedUserId, channelSpaceId, channelId, heldWindow, openingContext),
      });
      return;
    }
    const started = historyPreloadRef.current.start(key, async (signal, warmup) => {
      const page = warmup
        ? await untilCallerAborts(warmup, signal)
        : await fetchChannelHistory(token, channelId, { limit: INITIAL_HISTORY_LIMIT, priority, includeOpenBundle: true, signal });
      signal.throwIfAborted();
      if (isCachedHistoryStaleForChannel(page, mergeChannelHighWater(channelId, undefined))) return page;
      const spaceId = applyFetchedChannelSidecars(channelId, page, realtimeChannels.get(channelId)?.spaceId ?? routeSpaceIdRef.current);
      const latestContext = openingContextForChannel(channelId);
      await hydrateMissingWindowLayoutDeps({
        queryClient, userId: authenticatedUserId, spaceId, channelId, token, messages: page.messages,
        channel: latestContext.channel, spaceMetadata: latestContext.spaceMetadata, signal,
      });
      const keepBackgroundWarming = () => canPrefetchInBackground() && selectedChannelIdRef.current !== channelId
        && !historyBook.hasLocalChanges(channelId) && !isCachedHistoryStaleForChannel(page, mergeChannelHighWater(channelId, undefined));
      if (selectedChannelIdRef.current === channelId || priority !== "auto") {
        prefetchOpenBundleFollowUps(channelId, page, spaceId, token, latestContext, signal);
      } else if (!warmup) {
        prefetchOpenBundleFollowUps(channelId, page, spaceId, token, latestContext, signal, keepBackgroundWarming);
      }
      if (page.messages.length > 0 && selectedChannelIdRef.current !== channelId) {
        prewarmTimelineHandlerRef.current?.(channelId, page.messages);
      }
      return page;
    });
    if (
      started
      && selectedChannelIdRef.current === channelId
      && !hasOpeningContext(queryClient, authenticatedUserId, channelSpaceId, channelId, heldWindow, openingContext)
    ) {
      setSelectedOpeningPreloadTick((tick) => tick + 1);
    }
  }, [applyFetchedChannelSidecars, realtimeChannels, historyBook, authenticatedUserId, mergeChannelHighWater, historyPreloadKey, openingContextForChannel, prefetchOpenBundleFollowUps, queryClient, token]);

  const authoritativeHistoryHeadRef = useRef<Map<string, number>>(new Map());
  const noteAuthoritativeHistoryHead = useCallback((channelId: string, headSequence: number | undefined) => {
    const prev = authoritativeHistoryHeadRef.current.get(channelId);
    const res = ss.ssPlanAuthoritativeHeadUpdate({
      hasPrev: prev !== undefined, prevHead: prev ?? 0, hasCandidate: typeof headSequence === "number",
      candidateHead: typeof headSequence === "number" ? headSequence : -1, consecutiveOnly: false,
    });
    if (res.shouldUpdate) authoritativeHistoryHeadRef.current.set(channelId, res.nextHead);
  }, []);
  const noteConsecutiveSequenceHead = useCallback((channelId: string, sequence: number | undefined) => {
    const prev = authoritativeHistoryHeadRef.current.get(channelId);
    const res = ss.ssPlanAuthoritativeHeadUpdate({
      hasPrev: prev !== undefined, prevHead: prev ?? 0, hasCandidate: typeof sequence === "number",
      candidateHead: typeof sequence === "number" ? sequence : -1, consecutiveOnly: true,
    });
    if (res.shouldUpdate) authoritativeHistoryHeadRef.current.set(channelId, res.nextHead);
  }, []);
  const getAuthoritativeHistoryHead = useCallback((channelId: string): number | undefined => (
    authoritativeHistoryHeadRef.current.get(channelId)
  ), []);

  const olderHistoryPrefetcher = useMemo(() => createOlderHistoryPrefetcher(), []);
  useEffect(() => { olderHistoryPrefetcher.invalidateAll(); }, [authenticatedUserId, olderHistoryPrefetcher]);

  const fetchChannelHistoryQuery = useCallback<ChannelHistoryReadContext["fetchChannelHistoryQuery"]>(async (
    accessToken, channelId, { freshWindow, ...options },
  ) => {
    const channelSnapshot = realtimeChannels.get(channelId);
    const required = mergeChannelHighWater(channelId, channelSnapshot);
    const scope = ss.ssPlanHistoryQueryScope({
      extendSnapshot: Boolean(options.extendSnapshot), freshWindow: Boolean(freshWindow), limit: options.limit ?? 0,
      initialHistoryLimit: INITIAL_HISTORY_LIMIT, hasBefore: options.before !== undefined,
      hasBeforeSequence: options.beforeSequence !== undefined,
      hasBeforePosition: options.beforePosition !== undefined, hasAfterSequence: options.afterSequence !== undefined,
      hasCustomTimeout: options.timeoutMs !== undefined, knownHead: channelCatalogHeadSequence(required),
      heldContentRevisionScope: olderHistoryQueryScopeKey(historyBook.get(channelId)?.contentRevision),
      catalogContentRevision: channelCatalogContentRevision(required) ?? 0,
      olderHistoryFetchTimeoutMs: OLDER_HISTORY_FETCH_TIMEOUT_MS,
    });
    if (scope.bypassCache) return fetchChannelHistory(accessToken, channelId, options);
    const { signal: callerSignal, ...sharedOptions } = options;
    const data = await untilCallerAborts(queryClient.fetchInfiniteQuery({
      queryKey: xmatrixQueryKeys.domain(
        { userId: authenticatedUserId || "anonymous" },
        "message-history",
        [channelId, scope.queryScopeHead, scope.contentRevision, options.limit, options.before ?? null,
          options.beforeSequence ?? null, options.afterSequence ?? null, options.ifContentRevision ?? null,
          options.beforePosition ?? null, options.beforeMessageId ?? null, ...(freshWindow ? ["repair"] : [])],
      ),
      networkMode: "always",
      ...(scope.enableOlderRetry ? { retry: (failureCount: number, err: unknown) => failureCount < 1 && isTransientFailure(err) } : {}),
      queryFn: async ({ signal }) => {
        const preloadKey = historyPreloadKey(accessToken, channelId);
        if (scope.tryTakePreload) {
          const preloaded = await historyPreloadRef.current.take(
            preloadKey, () => mergeChannelHighWater(channelId, undefined),
          );
          if (preloaded) {
            void prefetchChannelPrivateConnectorResults(queryClient, {
              userId: authenticatedUserId, token: accessToken, channelId, messages: preloaded.messages,
              signal, timeoutMs: PRIVATE_CONNECTOR_RESULT_PREFETCH_TIMEOUT_MS,
            });
            return preloaded;
          }
        }
        const readPage = async () => {
          const page = await fetchChannelHistory(accessToken, channelId, {
            ...sharedOptions,
            ...(scope.highPriority ? { priority: "high" } : {}),
            ...(scope.useOlderTimeout ? { timeoutMs: scope.timeoutMs } : {}),
            ...(scope.includeOpenBundle ? { includeOpenBundle: true } : {}),
            signal,
          });
          const spaceId = applyFetchedChannelSidecars(
            channelId,
            page,
            channelSnapshot?.spaceId ?? routeSpaceIdRef.current,
            scope.isOlderPageQuery,
          );
          const latestContext = openingContextForChannel(channelId);
          await hydrateMissingWindowLayoutDeps({
            queryClient, userId: authenticatedUserId, spaceId, channelId, token: accessToken,
            messages: page.messages, channel: latestContext.channel, spaceMetadata: latestContext.spaceMetadata,
            prepending: scope.isOlderPageQuery && channelSwitchTimingRef.current?.channelId !== channelId, signal,
          });
          if (!scope.isOlderPageQuery) {
            prefetchOpenBundleFollowUps(channelId, page, spaceId, accessToken, latestContext, signal);
          }
          return page;
        };
        if (!scope.isOlderPageQuery && scope.includeOpenBundle && authenticatedUserId) {
          const pagePromise = readPage();
          const tracked = historyPreloadRef.current.trackOpening(preloadKey, pagePromise, signal);
          if (
            tracked
            && selectedChannelIdRef.current === channelId
            && !hasOpeningContext(
              queryClient,
              authenticatedUserId,
              channelSnapshot?.spaceId ?? routeSpaceIdRef.current ?? "",
              channelId,
              historyBook.get(channelId),
              openingContextForChannel(channelId),
            )
          ) {
            setSelectedOpeningPreloadTick((tick) => tick + 1);
          }
          return await pagePromise;
        }
        return await readPage();
      },
      initialPageParam: null,
      getNextPageParam: () => undefined,
      staleTime: scope.staleTimeMs,
    }), callerSignal);
    const page = data.pages[0];
    if (!page) throw new Error("Channel history query returned no page");
    const post = ss.ssPlanHistoryPagePostProcess({
      provesSequenceHead: historyPageProvesSequenceHead({
        hasMore: page.hasMore,
        afterSequence: page.replacesWindow ? undefined : options.afterSequence,
        beforeSequence: options.beforeSequence,
        beforePosition: options.beforePosition,
        before: options.before,
      }),
      hasBeforeSequence: options.beforeSequence !== undefined,
      hasBeforePosition: options.beforePosition !== undefined,
      hasAfterSequence: options.afterSequence !== undefined,
      replacesWindow: Boolean(page.replacesWindow),
      hasBefore: options.before !== undefined,
      alreadyHasAuthoritativeHead: authoritativeHistoryHeadRef.current.has(channelId),
      hasPageHistoryHead: typeof page.historyHeadSequence === "number",
      pageHistoryHead: page.historyHeadSequence ?? 0,
      latestPageSequence: latestSequence(page.messages),
      hasFreshInkReadState: Boolean(page.principalFreshInkReadState),
      hasPrincipalAckedSequence: page.principalAckedSequence !== undefined,
    });
    if (post.shouldNoteAuthoritativeHead) noteAuthoritativeHistoryHead(channelId, page.historyHeadSequence);
    if (post.shouldUpdateFreshInk) {
      setChannelsRef.current?.((current) => updateChannelFreshInkReadState(
        current, channelId, page.principalFreshInkReadState, page.principalAckedSequence,
      ));
    }
    return page;
  }, [applyFetchedChannelSidecars, realtimeChannels, authenticatedUserId, historyBook, mergeChannelHighWater, historyPreloadKey, noteAuthoritativeHistoryHead, openingContextForChannel, prefetchOpenBundleFollowUps, queryClient]);

  const timelineActiveRef = useRef(true);
  const timelinePinnedToBottomRef = useRef(true);
  const timelineScrollTopRef = useRef(0);
  const timelineBottomStickUntilRef = useRef(0);
  const timelineBottomStickCleanupRef = useRef<(() => void) | null>(null);
  const previousTimelineLengthRef = useRef(0);
  const lastTimelineScrollTargetRef = useRef<{ channelId: string | null; itemId: string }>({ channelId: null, itemId: "" });
  const pendingChannelScrollRef = useRef<{ channelId: string } | null>(null);
  const earlyScrollGestureChannelIdRef = useRef<string | null>(null);
  const desktopCliSessionSyncTokenRef = useRef("");
  const previousRouteSelectionRef = useRef<{ routeChannelId: string | null; routeSpaceId: string | null; view: AppView }>({
    routeChannelId: null, routeSpaceId: null, view: "messages",
  });

  const [composerDraftAtom] = useState(() => createComposerDraftAtom({
    accountId: authenticatedUserId ? accountId(authenticatedUserId) : null,
    label: "workspace-shell-drafts",
  }));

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
    if (nativeBackOwnsAnimation()) { update(); return; }
    if (mobileListTransitionRef.current?.run(direction, update)) return;
    update();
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
    historyBook.subscribe, () => historyBook.get(selectedChannelId)?.hasOlderMessages ?? false, () => false,
  );
  const olderPositionCursor = useSyncExternalStore(
    historyBook.subscribe, () => historyBook.get(selectedChannelId)?.olderPositionCursor, () => undefined,
  );
  const presentedHistory = useCallback(
    () => historyBook.document(historyChannelIdRef.current)?.messages ?? EMPTY_CHANNEL_HISTORY,
    [historyBook],
  );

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
  const outboundPreviewByClientIdRef = useRef(new Map<string, { sentAt: string; attachments: ChannelAttachment[] }>());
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

  const applyAgentTraceTargetPlan = useCallback((plan: {
    readonly cancelBootstrap: boolean;
    readonly clearPanelState: boolean;
    readonly closeTarget: boolean;
    readonly bumpRevision: boolean;
  }) => {
    if (plan.cancelBootstrap) cancelAgentTraceHistoryBootstrap();
    if (plan.clearPanelState) setAgentTraceHistoryPanelState(null);
    if (plan.closeTarget) setAgentTraceTarget(null);
    if (plan.bumpRevision) setAgentTraceHistoryBootstrapRevision((c) => c + 1);
  }, [cancelAgentTraceHistoryBootstrap]);

  const reconcileAgentTraceChannelAccess = useCallback((
    nextChannels: ChannelSnapshot[],
    options: { revalidateAll?: boolean } = {},
  ) => {
    const allowedIds = nextChannels.map((c) => c.id);
    const allowedSet = new Set(allowedIds);
    const plan = ss.ssPlanAgentTraceChannelReconcile({
      allowedChannelIds: allowedIds, revalidateAll: Boolean(options.revalidateAll),
      hasCurrentTarget: Boolean(agentTraceTargetRef.current), targetChannelId: agentTraceTargetRef.current?.channelId,
    });
    setAgentTraceReplicas((current) => plan.clearAllReplicas ? [] : current.filter((r) => allowedSet.has(r.scope.channelId)));
    applyAgentTraceTargetPlan(plan);
  }, [applyAgentTraceTargetPlan]);

  const invalidateAgentTraceChannels = useCallback((
    channelIds: readonly string[],
    currentTargetAction: "reload" | "close",
  ) => {
    const plan = ss.ssPlanAgentTraceInvalidate({
      affectedChannelIds: [...channelIds], currentTargetAction,
      hasCurrentTarget: Boolean(agentTraceTargetRef.current), targetChannelId: agentTraceTargetRef.current?.channelId,
    });
    if (!plan.shouldPurgeReplicas) return;
    setAgentTraceReplicas((current) => purgeAgentTraceReplicas(current, { channelIds }));
    applyAgentTraceTargetPlan(plan);
  }, [applyAgentTraceTargetPlan]);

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
  const { workspaceSearchOpen, workspaceSearchHere, setWorkspaceSearchOpen, openWorkspaceSearch } = useShellDialogs(isMobileViewport);
  const [renamingSpaceId, setRenamingSpaceId] = useState<string | null>(null);
  const [newSpaceName, setNewSpaceName] = useState("");
  const [creatingSpace, setCreatingSpace] = useState(false);
  const { desktopSidebarWidth, resizingDesktopSidebar, startDesktopSidebarResize, handleDesktopSidebarResizeKey } = useDesktopSidebarLayout();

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
    const plan = ss.ssPlanHistoryClearOrInvalidate({
      mode: "clear", hasChannelId: channelId !== undefined, channelId: channelId ?? "",
      bookHasChannel: channelId !== undefined && historyBook.has(channelId),
      isSelectedChannel: channelId !== undefined && selectedChannelIdRef.current === channelId,
      hasLocalChanges: false,
    });
    if (plan.action === "clear_all") {
      tailContiguity.forget();
      authoritativeHistoryHeadRef.current.clear();
      olderHistoryPrefetcher.invalidateAll();
      queryClient.removeQueries({ queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId || "anonymous" }, "message-history", []) });
      purgeProductTailCacheChannel(undefined);
      historyBook.delete();
      return;
    }
    tailContiguity.forget(channelId);
    authoritativeHistoryHeadRef.current.delete(channelId!);
    olderHistoryPrefetcher.invalidateChannel(channelId!);
    queryClient.removeQueries({ queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId || "anonymous" }, "message-history", [channelId!]) });
    purgeProductTailCacheChannel(channelId);
    historyBook.delete(channelId);
    if (plan.requestRevalidation) void openChannelRevalidation.request(channelId!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticatedUserId, historyBook, openChannelRevalidation, queryClient]);

  const invalidateStaleChannelHistory = useCallback((channelId: string, removal?: HistoryRemoval): void => {
    const plan = ss.ssPlanHistoryClearOrInvalidate({
      mode: "invalidate", hasChannelId: true, channelId, bookHasChannel: historyBook.has(channelId),
      isSelectedChannel: selectedChannelIdRef.current === channelId,
      hasLocalChanges: historyBook.hasLocalChanges(channelId),
    });
    if (plan.action === "clear_channel") { clearChannelHistory(channelId); return; }
    tailContiguity.forget(channelId);
    authoritativeHistoryHeadRef.current.delete(channelId);
    olderHistoryPrefetcher.invalidateChannel(channelId);
    purgeProductTailCacheChannel(channelId);
    queryClient.removeQueries({ queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId || "anonymous" }, "message-history", [channelId]) });
    historyBook.invalidate(channelId, removal);
    if (plan.requestRevalidation) void openChannelRevalidation.request(channelId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticatedUserId, clearChannelHistory, historyBook, openChannelRevalidation, queryClient]);

  const syncChannelSummaryFromHistory = useCallback((channelId: string, messages: ChannelMessage[]) => {
    const messageCount = historyMessageCountEstimate(messages);
    const latestEntry = latestHistoryEntry(messages);
    const lastMessage = latestEntry ? channelLastMessagePreviewFromEntry(latestEntry) : undefined;
    const updatedAt = lastMessage?.editedAt ?? lastMessage?.sentAt;
    const removedIds = new Set(messages.filter((m) => Boolean(m.recalledAt || m.deletedAt)).map((m) => m.messageId));
    if (!messageCount && !updatedAt && !lastMessage && removedIds.size === 0) return;
    setChannels((current) => {
      let changed = false;
      const next = current.map((channel) => {
        if (channel.id !== channelId) return channel;
        const currentLastMessageRemoved = Boolean(
          channel.lastMessage && (channel.lastMessage.recalledAt || removedIds.has(channel.lastMessage.messageId)),
        );
        const plan = ss.ssPlanChannelSummarySync({
          hasMessageCount: Boolean(messageCount), incomingMessageCount: messageCount ?? 0,
          currentMessageCount: channel.messageCount || 0, hasUpdatedAt: Boolean(updatedAt),
          incomingUpdatedAtMs: updatedAt ? timestampMs(updatedAt) : 0,
          currentUpdatedAtMs: timestampMs(channel.updatedAt), hasLastMessage: Boolean(lastMessage),
          incomingPreviewTimeMs: lastMessage ? previewTime(lastMessage) : 0,
          hasCurrentLastMessage: Boolean(channel.lastMessage),
          currentPreviewTimeMs: channel.lastMessage ? previewTime(channel.lastMessage) : 0,
          lastMessageSameValue: Boolean(lastMessage && channel.lastMessage && sameValue(lastMessage, channel.lastMessage)),
          currentLastMessageRemoved,
        });
        if (!plan.changed) return channel;
        changed = true;
        const nextLastMessage = plan.clearLastMessage
          ? undefined
          : (plan.useIncomingLastMessage ? lastMessage : channel.lastMessage);
        const { lastMessage: _prevLastMessage, ...channelWithoutLastMessage } = channel;
        return {
          ...channelWithoutLastMessage,
          messageCount: plan.nextMessageCount,
          updatedAt: plan.useIncomingUpdatedAt && updatedAt ? updatedAt : channel.updatedAt,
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
    tailContiguity, productTailCacheGapRef,
    productTailCacheHydratedStampsRef, productTailCacheStoreRef,
    relaySocketLive, recordHistoryTailBase, beginHistoryTailRead, historyTailContiguous, productTailCacheHydrationTick,
    scheduleProductTailCachePersist, holdProductTailCachePersistForSwitch, requestLiveChannelSnapshot,
    broadcastChannelUpsert, broadcastChannelDelete, broadcastSpaceEvict,
    broadcastOutgoingUpsert, broadcastOutgoingRemove, broadcastHistoryMessages,
    purgeProductTailCacheChannel, evictCachedCatalogChannel,
    cachedCatalogChannels, setCachedCatalogChannels, hydrateSpaceCatalog,
  } = useWorkspaceShellTailCache({
    user, token, queryClient, mobileListFixture, channels, channelsRef,
    getChannel: realtimeChannels.get,
    selectedChannelId,
    openingChannelId: exactRouteHistoryId,
    initialHydratedEntry: syncStartupSeed.hydratedEntry,
    resolveOpeningChannelId,
    hasAuthoritativeCatalog: settledStartupCatalogKey !== null,
    setChannels, outgoingMessagesRef, setOutgoingMessages, historyBook, selectedChannelIdRef, historyChannelIdRef,
    relayPushConnectedRef, relaySocketRef, setLoadingHistory, invalidateStaleChannelHistory, syncChannelSummaryFromHistory,
    onRemoteHistoryMessages: (channelId, messages, hasOlder, clientMessageId) =>
      applyRemoteHistoryRef.current?.(channelId, messages, hasOlder, clientMessageId),
    onRemoteChannelDeleted: (channelId) => applyRemoteDeleteRef.current?.(channelId),
    onRemoteSpaceEvicted: (spaceId) => applyRemoteSpaceEvictRef.current?.(spaceId),
    onRemotePageEvicted: (spaceId, pageId) => {
      if (!authenticatedUserId) return;
      queryClient.removeQueries({ queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId }, "page-document", [spaceId, pageId]), exact: true });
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
    const channel = realtimeChannels.get(channelId);
    const selected = selectedId ? realtimeChannels.get(selectedId) : undefined;
    return ss.ssIsHistoryCacheShown({
      channelId, selectedChannelId: selectedId ?? undefined, hasChannel: Boolean(channel),
      channelIsThread: Boolean(channel && isThreadChannel(channel)),
      channelThreadRootId: channel ? metadataString(channel.metadata, "threadRootChannelId") : undefined,
      hasSelectedChannel: Boolean(selected),
      selectedThreadRootId: selected ? metadataString(selected.metadata, "threadRootChannelId") : undefined,
    });
  }, [realtimeChannels]);

  const {
    noteReadStateAnswered, clearChannels, reconcileInstances, viewerReadsOf,
  } = useChannelReconcile({ user, realtimeChannels, setChannels, tokenRef, selectedChannelId });

  useEffect(() => historyBook.subscribe((channelId) => {
    if (channelId === null || historyCacheIsShown(channelId)) setHistoryCacheRevision((current) => current + 1);
  }), [historyBook, historyCacheIsShown]);

  const mergeAndRememberChannelHistory = useCallback((
    channelId: string,
    incoming: ChannelMessage[],
    nextHasOlderMessages?: boolean,
    summarize = true,
    olderPositionCursorArg?: HistoryPositionCursor,
    contentRevision?: number | null,
    olderBoundaryUnverified?: boolean,
  ) => {
    const held = historyBook.get(channelId);
    if (ss.ssShouldRevalidateOnMergeRevision({
      hasIncomingRevision: typeof contentRevision === "number",
      incomingRevision: typeof contentRevision === "number" ? contentRevision : 0,
      hasHeldRevision: held?.contentRevision !== undefined, heldRevision: held?.contentRevision ?? 0,
    })) {
      void openChannelRevalidation.request(channelId);
    }
    const { messages } = historyBook.merge(channelId, incoming, nextHasOlderMessages, {
      olderPositionCursor: olderPositionCursorArg, olderBoundaryUnverified, sourceRevision: contentRevision,
    });
    if (summarize) syncChannelSummaryFromHistory(channelId, messages);
    scheduleProductTailCachePersist(channelId);
    return messages;
  }, [historyBook, openChannelRevalidation, scheduleProductTailCachePersist, syncChannelSummaryFromHistory]);

  applyRemoteHistoryRef.current = (channelId, incoming, nextHasOlderMessages, clientMessageId) => {
    const held = historyBook.get(channelId);
    const heldCursor = held?.olderPositionCursor;
    const plan = ss.ssPlanRemoteHistoryApply({
      incomingCount: incoming.length, hasClientMessageId: Boolean(clientMessageId),
      hasFirstConfirmedId: Boolean(incoming[0]?.messageId), hasUserId: Boolean(user?.id),
      isSelectedChannel: selectedChannelIdRef.current === channelId,
      anyBeforeHeldCursor: Boolean(heldCursor && incoming.some((m) => isMessageBeforePositionCursor(m, heldCursor))),
    });
    if (!plan.shouldApply) return;
    if (plan.mapClientMessageId && clientMessageId && incoming[0]?.messageId) {
      outboundClientIdsByMessageIdRef.current.set(incoming[0].messageId, clientMessageId);
    }
    if (plan.filterOutgoingByClientId && clientMessageId) {
      setOutgoingMessages((current) => current.filter((item) => item.clientMessageId !== clientMessageId));
    } else {
      const incomingIds = new Set(incoming.map((item) => item.messageId));
      setOutgoingMessages((current) => current.filter((item) => !incomingIds.has(item.clientMessageId)));
    }
    if (plan.invalidateOlderPrefetcher) olderHistoryPrefetcher.invalidateChannel(channelId);
    const preview = historyBook.mergePeer(channelId, incoming, nextHasOlderMessages);
    if (preview && preview !== held) syncChannelSummaryFromHistory(channelId, preview.messages);
    if (plan.setHistoryChannelAndStopLoading) {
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
    channelId: string, prevRevision: number | undefined, contentRevision: number | null | undefined,
  ) => {
    const plan = ss.ssPlanSidecarInvalidationOnRevision({
      hasUserId: Boolean(authenticatedUserId), hasPrevRevision: typeof prevRevision === "number",
      prevRevision: prevRevision ?? 0, hasNextRevision: typeof contentRevision === "number",
      nextRevision: typeof contentRevision === "number" ? contentRevision : 0,
    });
    const staleBelowRevision = typeof contentRevision === "number" ? contentRevision : undefined;
    if (plan.invalidateOpenBundle && authenticatedUserId) {
      invalidateChannelOpenBundleSidecars(queryClient, authenticatedUserId, channelId, staleBelowRevision);
    }
    if (plan.invalidatePageMessageEdits) {
      void queryClient.invalidateQueries({
        predicate: (query) => Array.isArray(query.queryKey) && isStalePageMessageEditsQuery(query.queryKey, channelId, staleBelowRevision),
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
    const win = historyBook.applyPage(snapshot, mode, base);
    const plan = ss.ssPlanApplyChannelHistory({
      mode, windowChanged: win !== held, hasMore, hasUserId: Boolean(authenticatedUserId),
      hasPrevRevision: typeof held?.contentRevision === "number", prevRevision: held?.contentRevision ?? 0,
      hasNextRevision: typeof win.contentRevision === "number", nextRevision: win.contentRevision ?? 0,
      messageCount: win.messages.length, isSelectedChannel: selectedChannelIdRef.current === channelId,
    });
    if (plan.invalidateOlderPrefetch) olderHistoryPrefetcher.invalidateChannel(channelId);
    if (plan.deleteAuthoritativeHead) authoritativeHistoryHeadRef.current.delete(channelId);
    if (plan.invalidateOpenBundle || plan.invalidatePageMessageEdits) {
      invalidateSidecarsOnRevisionAdvance(channelId, held?.contentRevision, win.contentRevision);
    }
    if (plan.recordSwitchMessages) onChannelSwitchMessages(channelId);
    syncChannelSummaryFromHistory(channelId, win.messages);
    scheduleProductTailCachePersist(channelId);
    if (plan.prewarmTimeline) prewarmTimelineHandlerRef.current?.(channelId, win.messages);
  }, [authenticatedUserId, historyBook, invalidateSidecarsOnRevisionAdvance, olderHistoryPrefetcher, onChannelSwitchMessages, scheduleProductTailCachePersist, syncChannelSummaryFromHistory]);

  const routeSpaceId = useMemo(() => resolveSpaceRouteKey(spaces, routeInfo.spaceKey), [routeInfo.spaceKey, spaces]);
  const routeChannelId = useMemo(
    () => resolveChannelRouteKey(channels, routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey, routeSpaceId)?.id || null,
    [channels, routeInfo.channelKey, routeInfo.conversationKey, routeInfo.legacyChannelId, routeSpaceId],
  );
  const cachedRouteChannel = useMemo(() => {
    if (routeChannelId || !authenticatedUserId) return null;
    const key = routeInfo.channelKey || routeInfo.legacyChannelId || routeInfo.conversationKey;
    if (!key) return null;
    const cachedSpaceId = routeSpaceId ?? resolveCachedSpaceIdForRouteKey(cachedCatalogChannels, routeInfo.spaceKey);
    return resolveChannelRouteKey(cachedCatalogChannels, key, cachedSpaceId);
  }, [authenticatedUserId, cachedCatalogChannels, routeChannelId, routeInfo.channelKey, routeInfo.conversationKey, routeInfo.legacyChannelId, routeInfo.spaceKey, routeSpaceId]);

  const authoritativeSelectedChannel = useMemo(
    () => channels.find(c => c.id === selectedChannelId) ?? (selectedChannelId ? realtimeChannels.get(selectedChannelId) ?? null : null),
    [channels, realtimeChannels, selectedChannelId],
  );
  const provisionalSelectedChannel = useMemo(
    () => (!authoritativeSelectedChannel && authenticatedUserId && selectedChannelId
      ? cachedCatalogChannels.find(c => c.id === selectedChannelId) ?? null : null),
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
    const hasPerf = typeof performance !== "undefined";
    const now = hasPerf ? performance.now() : 0;
    const existing = channelSwitchTimingRef.current;
    const cachedHistory = historyBook.get(channelId);
    const catalogVersion = mergeChannelHighWater(channelId, channelsRef.current.find((ch) => ch.id === channelId));
    const cachedStale = isCachedHistoryStaleForChannel(cachedHistory, catalogVersion);
    const channelSpaceId = realtimeChannels.get(channelId)?.spaceId
      ?? channelsRef.current.find((ch) => ch.id === channelId)?.spaceId
      ?? routeSpaceIdRef.current ?? "";
    const preloadKey = token ? historyPreloadKey(token, channelId) : "";
    const settledPreload = preloadKey && !historyBook.hasLocalChanges(channelId)
      ? historyPreloadRef.current.peekResolved(preloadKey, () => catalogVersion)
      : undefined;
    const floor = historyRevisionFloor(cachedHistory);
    const context = authenticatedUserId && !cachedStale
      ? openingContextStatus(queryClient, authenticatedUserId, channelSpaceId, channelId, cachedHistory, openingContextForChannel(channelId))
      : "missing";
    const plan = ss.ssPlanChannelSwitchIntent({
      channelId, hasPerf, currentSelectedId: selectedChannelIdRef.current ?? undefined, rowPress, nowMs: now,
      hasExistingTiming: Boolean(existing), existingChannelId: existing?.channelId ?? "",
      existingStartedAtMs: existing?.startedAt ?? 0, cachedStale,
      cachedMessageCount: cachedHistory?.messages.length ?? 0,
      underfilled: Boolean(cachedHistory?.hasOlderMessages && needsMoreOpeningRows(cachedHistory.messages)),
      hasUserId: Boolean(authenticatedUserId),
      hasOpeningContext: context === "ready",
      hasToken: Boolean(token), isWarming: Boolean(preloadKey && historyPreloadRef.current.isWarming(preloadKey)),
      hasPriorPreload: context === "pending" || Boolean(preloadKey && historyPreloadRef.current.has(preloadKey)),
      hasLocalChanges: historyBook.hasLocalChanges(channelId), hasSettledPreload: Boolean(settledPreload),
      hasRevisionFloor: floor !== undefined, revisionFloor: floor ?? 0,
      hasSettledRevision: settledPreload?.contentRevision !== undefined,
      settledRevision: settledPreload?.contentRevision ?? 0,
      documentHidden: typeof document !== "undefined" && document.hidden,
    });
    if (!plan.shouldAct) return;
    if (plan.holdPersist) holdProductTailCachePersistForSwitch();
    if (plan.triggerPreload) preloadChannelHistory(channelId);
    if (plan.adoptSettledPreload && settledPreload) {
      applyChannelHistory(requireSnapshot(settledPreload), "merge", historyBook.baseAtRead(channelId, catalogVersion));
    }
    if (plan.recordTiming) {
      channelSwitchTimingRef.current = {
        userId: authenticatedUserId ?? null,
        channelId,
        cache: plan.cache as ChannelSwitchCache,
        startedAt: now,
        checkpointClosed: plan.checkpointClosed,
        ...(plan.hasMessagesMsZero ? { messagesMs: 0 } : {}),
      };
    } else {
      channelSwitchTimingRef.current = null;
    }
    return plan.cache as ChannelSwitchCache;
  }, [applyChannelHistory, authenticatedUserId, channelsRef, historyBook, historyPreloadKey, holdProductTailCachePersistForSwitch, mergeChannelHighWater, openingContextForChannel, preloadChannelHistory, queryClient, realtimeChannels, token]);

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
    if (ss.ssShouldClearSelectionOnProvisionalRevoke({
      channelId, selectedChannelId: selectedChannelIdRef.current ?? undefined,
      inRealtime: Boolean(realtimeChannels.get(channelId)),
      inChannelsList: channelsRef.current.some(c => c.id === channelId),
    })) {
      setSelectedChannelId(null);
    }
  }, [broadcastChannelDelete, channelsRef, evictCachedCatalogChannel, realtimeChannels]);

  const reconcileSettledSpaceCatalog = useCallback((spaceId: string, authoritativeChannelIds: ReadonlySet<string>) => {
    const staleIds = ss.ssFindStaleProvisionalChannels(
      spaceId,
      cachedCatalogChannels.map((row) => ({ channelId: row.id, spaceId: row.spaceId, inRealtime: Boolean(realtimeChannels.get(row.id)) })),
      [...authoritativeChannelIds],
    );
    for (const id of staleIds) revokeProvisionalChannel(id, spaceId);
  }, [cachedCatalogChannels, realtimeChannels, revokeProvisionalChannel]);

  const resolvedSpaceId = resolveCurrentSpaceId({
    pendingExplicitSpaceId,
    routeSpaceId,
    workingSpaceId,
    selectedChannelSpaceId: selectedChannel?.spaceId ?? null,
    spaces,
    spacesLoaded: spacesAuthorityReady(spacesLoadedUserId, authenticatedUserId),
  });

  const requestedLiveChannelId = useMemo(() => {
    const raw = routeInfo.view === "messages" ? routeInfo.channelKey || routeInfo.legacyChannelId : routeInfo.conversationKey;
    return raw ? routeChannelTarget(raw)?.channelId ?? null : null;
  }, [routeInfo.channelKey, routeInfo.conversationKey, routeInfo.legacyChannelId, routeInfo.view]);
  const requestedLiveChannelIdRef = useRef<string | null>(requestedLiveChannelId);
  requestedLiveChannelIdRef.current = requestedLiveChannelId;

  useEffect(() => {
    if (ss.ssShouldRequestLiveChannelSnapshot({
      hasUserId: Boolean(user?.id), hasRequestedChannelId: Boolean(requestedLiveChannelId),
      hasChannel: Boolean(requestedLiveChannelId && realtimeChannels.get(requestedLiveChannelId)),
      hasHistoryRows: Boolean(requestedLiveChannelId && historyBook.get(requestedLiveChannelId)?.messages.length),
      hasOutgoingForChannel: Boolean(requestedLiveChannelId && outgoingMessagesRef.current.some((item) => item.channelId === requestedLiveChannelId)),
    }) && requestedLiveChannelId) {
      requestLiveChannelSnapshot(requestedLiveChannelId);
    }
  }, [realtimeChannels, historyBook, user?.id, requestedLiveChannelId, requestLiveChannelSnapshot]);

  const startupPlan = ss.ssPlanStartupGate({
    hasToken, userId: authenticatedUserId ?? undefined, view, routeView: routeInfo.view,
    channelKey: routeInfo.channelKey ?? undefined, legacyChannelId: routeInfo.legacyChannelId ?? undefined,
    exactRouteHistoryId: exactRouteHistoryId ?? undefined, routeChannelId: routeChannelId ?? undefined,
    resolvedSpaceId: resolvedSpaceId ?? undefined, settledStartupCatalogKey: settledStartupCatalogKey ?? undefined,
    hasMobileFixture: Boolean(mobileListFixture), hasSpacesError: Boolean(spacesError),
    spacesAuthorityReady: spacesAuthorityReady(spacesLoadedUserId, authenticatedUserId), spaceCount: spaces.length,
    hasHistoryError: Boolean(historyError), selectedChannelId: selectedChannelId ?? undefined, loadingHistory,
  });
  const startupCatalogKey = startupPlan.startupCatalogKey ?? null;
  const startupBackgroundReady = useStartupBackgroundReady(startupPlan.startupGateKey ?? null, startupPlan.startupBackgroundReady);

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
    if (pendingExplicitSpaceId && routeSpaceId === pendingExplicitSpaceId) setPendingExplicitSpaceId(null);
  }, [pendingExplicitSpaceId, routeSpaceId]);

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
    return () => { pool.dispose(); if (recentFlowSyncPoolRef.current === pool) recentFlowSyncPoolRef.current = null; };
  }, [authenticatedUserId, historyBook, queryClient, scheduleProductTailCachePersist]);

  useEffect(() => {
    const pool = recentFlowSyncPoolRef.current;
    const prior = previousFlowRef.current;
    if (!authenticatedUserId || !pool) return;
    previousFlowRef.current = { book: historyBook, userId: authenticatedUserId, id: selectedChannelId };
    if (!prior || prior.book !== historyBook || prior.userId !== authenticatedUserId || prior.id === selectedChannelId) return;
    pool.onChannelChange(
      prior.id,
      selectedChannelId,
      (channelId) => realtimeChannels.get(channelId)?.spaceId ?? routeSpaceIdRef.current,
      openingContextForChannel,
    );
  }, [authenticatedUserId, historyBook, openingContextForChannel, realtimeChannels, selectedChannelId]);

  useEffect(() => { if (view === "activity" && eventsRef.current !== events) setEventsState(eventsRef.current); }, [view, events]);
  useLayoutEffect(() => {
    timelineBottomStickCleanupRef.current?.();
    if (!selectedChannelId) {
      pendingChannelScrollRef.current = null;
      earlyScrollGestureChannelIdRef.current = null;
      return;
    }
    if (earlyScrollGestureChannelIdRef.current === selectedChannelId) {
      earlyScrollGestureChannelIdRef.current = null;
      pendingChannelScrollRef.current = null;
      timelineBottomStickUntilRef.current = 0;
      previousTimelineLengthRef.current = 0;
      return;
    }
    earlyScrollGestureChannelIdRef.current = null;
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
      const channelId = rowChannelId(event.target);
      const plan = ss.ssPlanPointerRowIntent({
        eventKind: "over", channelId, pointerType: event.pointerType,
        button: event.button, metaKey: event.metaKey, ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, altKey: event.altKey,
        isRowAction: false, switchTimingIsHitForChannel: false,
      });
      if (plan.clearDwell) clearTimeout(dwell);
      if (plan.scheduleDwellPreload) dwell = setTimeout(() => preloadChannelHistory(channelId, "auto"), CHANNEL_ROW_INTENT_DWELL_MS);
    };
    const onPointerDown = (event: PointerEvent) => {
      const channelId = rowChannelId(event.target);
      if (!channelId) return;
      const isRowAction = event.target instanceof Element && Boolean(event.target.closest("[data-channel-row-action='true']"));
      const prePlan = ss.ssPlanPointerRowIntent({
        eventKind: "down", channelId, pointerType: event.pointerType,
        button: event.button, metaKey: event.metaKey, ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, altKey: event.altKey,
        isRowAction, switchTimingIsHitForChannel: false,
      });
      const intentCache = prePlan.noteSwitchIntent ? noteChannelSwitchIntent(channelId, true) : undefined;
      const isHit = intentCache === "hit"
        || (channelSwitchTimingRef.current?.channelId === channelId && channelSwitchTimingRef.current.cache === "hit");
      const postPlan = ss.ssPlanPointerRowIntent({
        eventKind: "down", channelId, pointerType: event.pointerType,
        button: event.button, metaKey: event.metaKey, ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, altKey: event.altKey,
        isRowAction, switchTimingIsHitForChannel: isHit,
      });
      if (postPlan.preloadImmediately) preloadChannelHistory(channelId);
    };
    document.addEventListener("pointerover", onPointerOver);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      clearTimeout(dwell);
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [noteChannelSwitchIntent, preloadChannelHistory]);

  useEffect(() => { const preload = historyPreloadRef.current; return () => preload.clear(); }, []);
  useEffect(() => { hydrateSpaceCatalog(resolvedSpaceId); }, [hydrateSpaceCatalog, resolvedSpaceId]);

  for (const ch of channels) mergeChannelHighWater(ch.id, ch);
  const getCatalogChannelWithHighWater = useCallback(
    (id: string) => mergeChannelHighWater(id, channelsRef.current.find((ch) => ch.id === id)),
    [channelsRef, mergeChannelHighWater],
  );
  const observeCatalogHighWater = useCallback((channel: ChannelSnapshot) => { mergeChannelHighWater(channel.id, channel); }, [mergeChannelHighWater]);

  const handleChannelHistoryWarmed = useCallback((channelId: string) => {
    scheduleProductTailCachePersist(channelId);
    const held = historyBook.get(channelId);
    if (!held?.messages.length) return;
    onChannelSwitchMessages(channelId);
    if (selectedChannelIdRef.current !== channelId) prewarmTimelineHandlerRef.current?.(channelId, held.messages);
  }, [historyBook, onChannelSwitchMessages, scheduleProductTailCachePersist]);

  const resolvedSpaceMetadata = useMemo(
    () => (resolvedSpaceId ? (spaces.find((sp) => sp.id === resolvedSpaceId)?.metadata ?? null) : null),
    [resolvedSpaceId, spaces],
  );
  const { warmChannels, warmSearchResults } = useChannelHistoryWarmup({
    historyPreloadRef, historyPreloadKey, token, userId: authenticatedUserId, queryClient,
    ready: Boolean(authenticatedUserId && startupBackgroundReady), spaceId: resolvedSpaceId,
    spaceMetadata: resolvedSpaceMetadata,
    channels, selectedChannelId, selectedChannelIdRef, historyBook, socketConnection: connectedSocket,
    socketLive: relaySocketLive, historyTailContiguous, beginHistoryTailRead, onWarmed: handleChannelHistoryWarmed,
    noteAuthoritativeHistoryHead, getCatalogChannel: getCatalogChannelWithHighWater,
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
    if (!authenticatedUserId) {
      setChannelReadCounts({});
      setChannelMentionClearedAt({});
      return;
    }
    setChannelReadCounts(readChannelReadCounts(authenticatedUserId));
    setChannelMentionClearedAt(readChannelMentionClearedAt(authenticatedUserId));
  }, [viewportExposureRef, authenticatedUserId, clearChannels, resetChannelReadSync, realtimeAgents, setChannelReadCounts, setEvents]);

  const forgetDeletedChannel = useCallback((channelId: string, { broadcast = true } = {}) => {
    const spaceId = realtimeChannels.get(channelId)?.spaceId ?? cachedCatalogChannels.find((row) => row.id === channelId)?.spaceId ?? null;
    invalidateAgentTraceChannels([channelId], "close");
    historyBook.delete(channelId);
    tailContiguity.forget(channelId);
    composerDraftAtom.updateChannel(channelKey(channelId), () => emptyDraft(), { persist: "immediate" });
    evictCachedCatalogChannel(channelId, spaceId);
    if (broadcast) broadcastChannelDelete(channelId);
    setOutgoingMessages((current) => current.filter((item) => item.channelId !== channelId));
    setChannels((current) => current.filter((channel) => channel.id !== channelId));
    announceCatalogChange({ kind: "structure" });
    const route = appRouteInfo(currentBrowserLocation());
    const routeKey = route.channelKey || route.legacyChannelId;
    const named = resolveChannelRouteKey(channelsRef.current, routeKey, resolveSpaceRouteKey(spacesRef.current, route.spaceKey))?.id
      ?? exactChannelIdFromRouteKey(routeKey || "") ?? routeKey;
    const plan = ss.ssPlanForgetDeletedChannel({
      channelId, selectedChannelId: selectedChannelIdRef.current ?? undefined,
      isExtensionCompanion: isExtensionCompanion(), routeNamedChannelId: named ?? undefined,
      spaceAppPath: spaceId ? spaceAppPath(spaceId, spacesRef.current) : undefined,
    });
    if (plan.clearSelection) {
      historyChannelIdRef.current = null;
      setSelectedChannelId(null);
      if (plan.announceEmbedClear) announceEmbedClearPageThread();
    }
    if (plan.redirectRoute) {
      setHistoryError(null);
      replaceBrowserPath(plan.redirectPath);
      setBrowserPath(plan.redirectPath);
    }
  }, [cachedCatalogChannels, channelsRef, composerDraftAtom, evictCachedCatalogChannel, realtimeChannels, historyBook, broadcastChannelDelete, tailContiguity, invalidateAgentTraceChannels, setChannels]);

  const purgeRevokedSpace = useCallback((spaceId: string, { broadcast = true } = {}) => {
    const plan = ss.ssPlanPurgeRevokedSpace({
      spaceId, channelIdsInSpace: channelsRef.current.filter((c) => c.spaceId === spaceId).map((c) => c.id),
      cachedChannelIdsInSpace: cachedCatalogChannels.filter((c) => c.spaceId === spaceId).map((c) => c.id),
      selectedChannelId: selectedChannelIdRef.current ?? undefined, isExtensionCompanion: isExtensionCompanion(),
      hasUserId: Boolean(authenticatedUserId), hasActiveTailStore: Boolean(productTailCacheStoreRef.current),
      broadcast,
    });
    if (!plan.shouldPurge) return;
    invalidateAgentTraceChannels(plan.affectedChannelIds, "close");
    for (const channelId of plan.affectedChannelIds) {
      historyBook.delete(channelId);
      tailContiguity.forget(channelId);
      composerDraftAtom.updateChannel(channelKey(channelId), () => emptyDraft(), { persist: "immediate" });
      purgeProductTailCacheChannel(channelId);
      purgeProvisionalChannelSidecars(queryClient, authenticatedUserId, channelId, spaceId);
    }
    const affectedSet = new Set(plan.affectedChannelIds);
    setCachedCatalogChannels((current) => current.filter((row) => row.spaceId !== spaceId));
    setOutgoingMessages((current) => current.filter((item) => !affectedSet.has(item.channelId)));
    setChannels((current) => current.filter((channel) => channel.spaceId !== spaceId));
    setSpaces((current) => current.filter((space) => space.id !== spaceId));
    if (plan.removeUserQueries && authenticatedUserId) {
      queryClient.removeQueries({ queryKey: xmatrixQueryKeys.channels({ userId: authenticatedUserId, spaceId }) });
      queryClient.removeQueries({ queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId }, "page-tree", [spaceId]), exact: true });
      queryClient.removeQueries({ queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId }, "page-document", [spaceId]) });
    }
    if (plan.useTailStoreDelete) void productTailCacheStoreRef.current?.deleteSpaceData(spaceId);
    else if (plan.useDirectSpaceCacheDelete && authenticatedUserId) void deleteCachedSpaceData(authenticatedUserId, spaceId);
    if (plan.shouldBroadcast) broadcastSpaceEvict(spaceId);
    if (plan.clearSelection) {
      historyChannelIdRef.current = null;
      setSelectedChannelId(null);
      if (plan.announceEmbedClear) announceEmbedClearPageThread();
    }
    announceCatalogChange({ kind: "structure" });
  }, [authenticatedUserId, broadcastSpaceEvict, cachedCatalogChannels, channelsRef, composerDraftAtom, historyBook, invalidateAgentTraceChannels, productTailCacheStoreRef, purgeProductTailCacheChannel, queryClient, setCachedCatalogChannels, setChannels, tailContiguity]);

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
    const plan = ss.ssPlanApplyFocusHistory({
      needsPrefix: needsHistoryPrefix(historyBook.get(channelId), snapshot),
      hasHeldRevision: heldRevision !== undefined, heldRevision: heldRevision ?? 0,
      hasContentRevision: contentRevision !== undefined, contentRevision: contentRevision ?? 0,
    });
    if (plan.action === "revalidate") { void openChannelRevalidation.request(channelId); return; }
    if (plan.invalidateMessageHistoryQueries) {
      void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId || "anonymous" }, "message-history", [channelId]) });
    }
    applyChannelHistory(snapshot, plan.action === "rebuild" ? "rebuild" : "merge");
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
    hasPendingOpeningBundle: (channelId) => Boolean(tokenRef.current && historyPreloadRef.current.hasPendingBundle(historyPreloadKey(tokenRef.current, channelId))),
    hasToken, user, relayReconnectAttemptRef, queryClient, realtimeChannels, realtimeAgents,
    invalidateAgentTraceChannels, clearChannelHistory, invalidateStaleChannelHistory, eventsRef, viewRef, setEventsState, relayPushConnectedRef,
    humanHistoryFallback, setAgentTraceReplicas, agentTraceTargetRef, cancelAgentTraceHistoryBootstrap,
    setAgentTraceHistoryPanelState, setAgentTraceHistoryBootstrapRevision, setConnectedSocket,
    tailContiguity, reconcileInstances, reconcileUnconfirmedOnReconnectRef, selectedChannelIdRef,
    historyChannelIdRef, lastHumanFocusRequestRef, channelReadStateUserIdRef, observeCatalogHighWater, observeChannelReadSequence,
    viewerReadsOf, setChannels, channelsRef, historyBook, mergeAndRememberChannelHistory, syncChannelSummaryFromHistory,
    reconcileAgentTraceChannelAccess, setSpaces, setAgentTraceTarget, setAgentsError,
    outboundClientIdsByMessageIdRef, spacesRef, setView, setSelectedChannelId, setBrowserPath, forgetDeletedChannel,
    onSpaceRevoked: purgeRevokedSpace, applyFocusHistory, recordHistoryTailBase, setHistoryError, setLoadingHistory, lastHumanHistoryResponseRef,
    setOutgoingMessages, broadcastOutgoingRemove, outgoingMessagesRef, outboundPreviewByClientIdRef,
    nativeNotifiedMessageIdsRef, noteAuthoritativeHistoryHead, getAuthoritativeHistoryHead, noteConsecutiveSequenceHead, desktopBridgeRef, routeSpaceIdRef, markNativeMessageNotified,
    queueChannelTimelineScroll, composerDraftAtom, requestedLiveChannelIdRef, relaySocketRef, scheduleProductTailCachePersist, tokenRef,
    humanConnectionRef, relaySocketProbeRef,
  }), [
    channelsRef, historyBook, viewerReadsOf, reconcileInstances, applyFocusHistory, cancelAgentTraceHistoryBootstrap,
    composerDraftAtom, clearChannelHistory, invalidateStaleChannelHistory, invalidateAgentTraceChannels, forgetDeletedChannel,
    purgeRevokedSpace, syncChannelSummaryFromHistory, mergeAndRememberChannelHistory, broadcastOutgoingRemove,
    noteAuthoritativeHistoryHead, getAuthoritativeHistoryHead, noteConsecutiveSequenceHead, observeChannelReadSequence,
    queueChannelTimelineScroll, recordHistoryTailBase, reconcileAgentTraceChannelAccess, humanHistoryFallback, tailContiguity,
    onFocusHistoryApplied, productTailCacheHydratedStampsRef, queryClient, realtimeAgents, realtimeChannels,
    observeCatalogHighWater, scheduleProductTailCachePersist, setChannels, hasToken, historyPreloadKey, user, markNativeMessageNotified, channelLive,
  ]);

  useEffect(() => { if (token && !relayPushConnectedRef.current) humanConnectionRef.current?.replace(); }, [token]);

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
    const prePlan = ss.ssPlanFocusDispatch({
      conversationViewOpen: conversationViewOpen(view), selectedChannelCreating,
      selectedChannelId: selectedChannelId ?? undefined, sameSocket: false, hasLastRequest: false,
      lastRequestChannelId: undefined, relayConnected: relayPushConnectedRef.current, isMobilePowerClient: false,
      nowMs: 0, lastMobileLeaveReconcileAtMs: lastMobileLeaveReconcileAtRef.current,
    });
    const focusedChannelId = prePlan.focusedChannelId ?? null;
    const dispatchFocus = () => {
      const socket = relaySocketRef.current;
      const lastRequest = lastHumanFocusRequestRef.current;
      const now = Date.now();
      const plan = ss.ssPlanFocusDispatch({
        conversationViewOpen: conversationViewOpen(view), selectedChannelCreating,
        selectedChannelId: selectedChannelId ?? undefined, sameSocket: lastRequest?.socket === socket,
        hasLastRequest: Boolean(lastRequest), lastRequestChannelId: lastRequest?.channelId ?? undefined,
        relayConnected: relayPushConnectedRef.current, isMobilePowerClient: isMobilePowerClient(), nowMs: now,
        lastMobileLeaveReconcileAtMs: lastMobileLeaveReconcileAtRef.current,
      });
      if (plan.skipDuplicate) return;
      const leavingFocusedChannel = plan.leavingFocusedChannel;
      sendHumanChannelFocus({
        channelId: focusedChannelId, socket, connected: relayPushConnectedRef.current,
        selectedChannelIdRef, historyChannelIdRef, lastHumanFocusRequestRef,
        channelLive, historyBook, getAuthoritativeHistoryHead,
      });
      if (leavingFocusedChannel && relayPushConnectedRef.current && isMobilePowerClient() && plan.shouldMobileLeaveReconcile) {
        lastMobileLeaveReconcileAtRef.current = now;
        void reconcileInstances();
      }
    };
    if (prePlan.immediateDispatch) { dispatchFocus(); return; }
    const timer = window.setTimeout(dispatchFocus, HUMAN_FOCUS_STABILITY_MS);
    return () => window.clearTimeout(timer);
  }, [channelLive, getAuthoritativeHistoryHead, historyBook, reconcileInstances, selectedChannelCreating, selectedChannelId, view]);

  const workspaceQueriesEnabled = Boolean(token && authenticatedUserId && !mobileListFixture);
  useQuery(spaceLaunchTargetsQuery(authenticatedUserId, token, resolvedSpaceId, workspaceQueriesEnabled && startupBackgroundReady));
  const workspaceRefetchInterval = () => {
    const res = ss.ssPlanWorkspaceRefetchInterval({
      documentHidden: document.hidden, relayPushConnected: relayPushConnectedRef.current,
      hasWorkspaceError: workspaceErrorRef.current !== null, refreshIntervalMs: HISTORY_REFRESH_INTERVAL_MS,
    });
    return res.enabled ? res.intervalMs : false;
  };
  const spacesQuery = useQuery({
    queryKey: xmatrixQueryKeys.spaces({ userId: authenticatedUserId || "anonymous" }),
    queryFn: ({ signal }) => fetchSpacesForLanding(token!, signal),
    enabled: workspaceQueriesEnabled, staleTime: 15_000, refetchInterval: workspaceRefetchInterval, refetchIntervalInBackground: false,
  });
  const projectsQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId || "anonymous" }, "workspace-projects"),
    queryFn: ({ signal }) => fetchProjects(token!, signal),
    enabled: workspaceQueriesEnabled && startupBackgroundReady, staleTime: 15_000, refetchInterval: workspaceRefetchInterval, refetchIntervalInBackground: false,
  });
  const eventsQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: authenticatedUserId || "anonymous" }, "workspace-events", [EVENT_LIMIT]),
    queryFn: ({ signal }) => fetchEvents(token!, EVENT_LIMIT, signal),
    enabled: workspaceQueriesEnabled && startupBackgroundReady, staleTime: 15_000, refetchInterval: workspaceRefetchInterval, refetchIntervalInBackground: false,
  });

  useEffect(() => {
    const primaryError = spacesQuery.error ?? projectsQuery.error;
    const plan = ss.ssPlanWorkspaceLoad({
      hasMobileFixture: Boolean(mobileListFixture), hasToken: Boolean(token), spacesPending: spacesQuery.isPending,
      hasPrimaryError: Boolean(primaryError), hasProjectsData: Boolean(projectsQuery.data),
      hasEventsData: Boolean(eventsQuery.data), hasSpacesData: Boolean(spacesQuery.data),
    });
    setLoadingWorkspace(plan.loadingWorkspace);
    if (plan.mode === "mobile_fixture" && mobileListFixture) {
      channelReadStateUserIdRef.current = authenticatedUserId;
      setChannels(mobileListFixture.channels);
      setSpaces(mobileListFixture.spaces);
      setSpacesLoadedUserId(authenticatedUserId);
      setChannelReadCounts(mobileListFixture.readCounts);
      setChannelReadCountsBaselineReady(true);
      setError(null);
      setSpacesError(null);
      return;
    }
    if (plan.mode === "signed_out") {
      clearChannels(); setSpaces([]); setSpacesLoadedUserId(null); setProjects([]); setEvents([]); setAgentTraceReplicas([]);
      return;
    }
    if (plan.mode === "error") {
      const message = userErrorMessage(primaryError, "Couldn't load your Spaces");
      setError(message); setSpacesError(message);
      return;
    }
    if (plan.applyProjects && projectsQuery.data) setProjects(projectsQuery.data);
    if (plan.applyEvents && eventsQuery.data) setEvents(eventsQuery.data.filter((event) => !isLlmTraceEvent(event)));
    if (!plan.applySpaces || !spacesQuery.data) return;
    const nextSpaces = spacesQuery.data;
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
    const plan = ss.ssPlanRouteSelectionChange({
      prevChannelId: prev.routeChannelId ?? undefined, prevSpaceId: prev.routeSpaceId ?? undefined,
      prevView: prev.view, nextChannelId: routeChannelId ?? undefined, nextSpaceId: routeSpaceId ?? undefined,
      nextView: routeInfo.view, hasChannelKey: Boolean(routeInfo.channelKey),
      hasLegacyChannelId: Boolean(routeInfo.legacyChannelId), hasConversationKey: Boolean(routeInfo.conversationKey),
      hasCachedRouteChannel: Boolean(cachedRouteChannel), cachedRouteChannelId: cachedRouteChannel?.id,
    });
    previousRouteSelectionRef.current = { routeChannelId, routeSpaceId, view: routeInfo.view };
    if (plan.closeMobileDetails) setMobileChannelDetailsOpen(false);
    const effectiveChannels = plan.appendCachedChannel && cachedRouteChannel ? [...channels, cachedRouteChannel] : channels;
    setSelectedChannelId((current) => selectedChannelIdAfterRouteChange({
      channels: effectiveChannels,
      current,
      routeChannelId: plan.effectiveRouteChannelId ?? null,
      routeNamesChannel: plan.routeNamesChannel,
      routeSelectionChanged: plan.routeSelectionChanged || Boolean(!current && cachedRouteChannel),
    }));
  }, [cachedRouteChannel, channels, routeChannelId, routeInfo.channelKey, routeInfo.conversationKey, routeInfo.legacyChannelId, routeInfo.view, routeSpaceId]);

  const observedChannelReadSeqRef = useRef<{ userId: string | null; byChannel: Map<string, number> }>({ userId: null, byChannel: new Map() });
  useEffect(() => {
    if (!user || channels.length === 0 || channelReadStateUserIdRef.current !== user.id) return;
    if (observedChannelReadSeqRef.current.userId !== user.id) {
      observedChannelReadSeqRef.current = { userId: user.id, byChannel: new Map() };
    }
    const observed = observedChannelReadSeqRef.current.byChannel;
    const updates = ss.ssDiffObservedChannelReadSequences(
      channels.map((c) => ({ channelId: c.id, hasReadSequence: c.readSequence !== undefined, readSequence: c.readSequence ?? 0 })),
      Array.from(observed, ([channelId, readSequence]) => ({ channelId, readSequence })),
    );
    for (const u of updates) {
      observed.set(u.channelId, u.readSequence);
      observeChannelReadSequence(u.channelId, u.readSequence);
    }
    updateChannelReadCounts((current) => readCountsFromHub(current, channels, readOnThisDevice));
    setChannelReadCountsBaselineReady(true);
  }, [channels, observeChannelReadSequence, readOnThisDevice, updateChannelReadCounts, user]);

  const selectedChannelAudience = selectedChannel ? `${selectedChannel.spaceId}:${selectedChannel.mode}` : null;
  const selectedHistoryWindow = selectedChannelId ? historyBook.get(selectedChannelId) : undefined;
  const liveRequiredFrameVersion = selectedChannelId
    ? selectedChannelProvisional
      ? { headSequence: selectedHistoryWindow?.historyHeadSequence ?? null, contentRevision: selectedHistoryWindow?.provisionalContentRevision ?? null }
      : channelFrameRequiredVersion(mergeChannelHighWater(selectedChannelId, authoritativeSelectedChannel))
    : { headSequence: null, contentRevision: null };
  const channelOpeningVisitRef = useRef<PinnedOpeningFrameVisit>({
    channelId: null, visitId: 0, wasProvisional: false, pinned: { headSequence: null, contentRevision: null },
  });
  channelOpeningVisitRef.current = advanceOpeningFrameVisit(
    channelOpeningVisitRef.current, selectedChannelId, selectedChannelProvisional, liveRequiredFrameVersion,
  );
  const requiredHeadSequence = channelOpeningVisitRef.current.pinned.headSequence;
  const requiredContentRevision = channelOpeningVisitRef.current.pinned.contentRevision;
  const currentVisitId = channelOpeningVisitRef.current.visitId;
  const openingBundle = useMemo(() => {
    if (!token || !selectedChannelId) return;
    return historyPreloadRef.current.openingBundle(historyPreloadKey(token, selectedChannelId));
  // `selectedOpeningPreloadTick` only bumps when an active channel missing opening
  // context starts its initial `/open` in `useEffect`. Attaching at entry even when
  // `heldMessageCount === 0` prevents standalone `page.links` / `memory-cursor-trail`
  // waterfalls from racing an in-flight `/open` during cold `miss` switches.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyPreloadKey, selectedChannelId, selectedOpeningPreloadTick, token]);
  const awaitingBundle = useSyncExternalStore(
    openingBundle?.subscribe ?? noBundleSubscription, openingBundle?.pending ?? noPendingBundle, noPendingBundle,
  );
  const openingState = ss.ssDeriveOpeningFrameState({
    hasSelectedChannelId: Boolean(selectedChannelId), selectedChannelId: selectedChannelId ?? "",
    hasAuthoritativeChannel: Boolean(authoritativeSelectedChannel), hasProvisionalChannel: selectedChannelProvisional,
    hasMobileFixture: Boolean(mobileListFixture), hasUserId: Boolean(authenticatedUserId),
    enteredChannelId: enteredChannelIdRef.current ?? undefined,
    cachedWindowStale: Boolean(selectedChannelId && isCachedHistoryStaleForChannel(selectedHistoryWindow, mergeChannelHighWater(selectedChannelId, authoritativeSelectedChannel))),
    awaitingBundle, heldMessageCount: selectedHistoryWindow?.messages.length ?? 0,
    heldIsProvisional: Boolean(selectedHistoryWindow?.provisional),
    hasLocalChanges: Boolean(authoritativeSelectedChannel && historyBook.hasLocalChanges(authoritativeSelectedChannel.id)),
    hasOpeningContext: Boolean(
      authenticatedUserId
      && authoritativeSelectedChannel
      && selectedHistoryWindow
      && hasOpeningContext(
        queryClient,
        authenticatedUserId,
        authoritativeSelectedChannel.spaceId,
        authoritativeSelectedChannel.id,
        selectedHistoryWindow,
        openingContextForChannel(authoritativeSelectedChannel.id, authoritativeSelectedChannel),
      ),
    ),
  });
  const historyRenderAuthorized = openingState.historyRenderAuthorized;
  const renderableHistory = historyRenderAuthorized ? history : EMPTY_CHANNEL_HISTORY;
  const awaitingOpeningMemory = openingState.awaitingOpeningMemory;
  const selectedChannelKnown = openingState.selectedChannelKnown;

  const switchScale = useCallback((channelId: string) => {
    const catalogRow = channelsRef.current.find((ch) => ch.id === channelId);
    const heldWindow = historyBook.get(channelId);
    const catalogHead = channelCatalogHeadSequence(catalogRow);
    const approxCount = ss.ssComputeSwitchApproxCount({
      hasCatalogMessageCount: catalogRow?.messageCount !== undefined,
      catalogMessageCount: catalogRow?.messageCount ?? -1, hasCatalogHead: catalogHead !== undefined,
      catalogHead: catalogHead ?? -1, hasHeldHead: heldWindow?.historyHeadSequence !== undefined,
      heldHead: heldWindow?.historyHeadSequence ?? -1, hasHeldWindow: Boolean(heldWindow),
      heldMessageCount: heldWindow ? heldWindow.messages.length : -1,
    });
    return channelSwitchScaleOf(approxCount);
  }, [channelsRef, historyBook]);

  const cancelActiveChannelSwitchTiming = useCallback(() => {
    const active = channelSwitchTimingRef.current;
    if (!active) return;
    active.checkpointClosed = true;
    channelSwitchTimingRef.current = null;
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) cancelActiveChannelSwitchTiming();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", cancelActiveChannelSwitchTiming);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", cancelActiveChannelSwitchTiming);
    };
  }, [cancelActiveChannelSwitchTiming]);

  useEffect(() => {
    if (view !== "messages") cancelActiveChannelSwitchTiming();
  }, [cancelActiveChannelSwitchTiming, view]);

  useEffect(() => {
    const active = channelSwitchTimingRef.current;
    const plan = ss.ssPlanSwitchCheckpointArm({
      hasActive: Boolean(active), activeChannelId: active?.channelId ?? "",
      selectedChannelId: selectedChannelId ?? undefined, checkpointClosed: Boolean(active?.checkpointClosed), view,
      hasToken, hasUserId: Boolean(authenticatedUserId), documentHidden: document.hidden,
      nowMs: typeof performance !== "undefined" ? performance.now() : 0, startedAtMs: active?.startedAt ?? 0,
      switchWaitMs: CHANNEL_SWITCH_WAIT_MS,
    });
    if (plan.action === "skip" || !active || !token || !authenticatedUserId) return;
    const close = () => { active.checkpointClosed = true; };
    if (plan.action === "close_immediately") { cancelActiveChannelSwitchTiming(); return; }
    const timer = setTimeout(() => {
      if (active !== channelSwitchTimingRef.current || active.checkpointClosed || document.hidden) return;
      close();
      const scale = switchScale(active.channelId);
      if (!scale || scale === "empty") return;
      const row = channelsRef.current.find(ch => ch.id === active.channelId);
      const stalled = ss.ssPlanSwitchStalledStage({
        hasMessagesMs: active.messagesMs !== undefined,
        hasOpeningContext: hasOpeningContext(
          queryClient,
          authenticatedUserId,
          row?.spaceId ?? "",
          active.channelId,
          historyBook.get(active.channelId),
          openingContextForChannel(active.channelId, row),
        ),
        nowMs: performance.now(), startedAtMs: active.startedAt,
      });
      reportChannelSwitchTiming(token, {
        cache: active.cache, scale, stage: stalled.stage as "messages" | "context" | "frame",
        messagesMs: active.messagesMs, waitingMs: stalled.waitingMs,
      });
    }, plan.waitMs);
    return () => { clearTimeout(timer); };
  }, [authenticatedUserId, cancelActiveChannelSwitchTiming, channelsRef, currentVisitId, hasToken, historyBook, openingContextForChannel, queryClient, selectedChannelId, switchScale, token, view]);

  const completeChannelSwitchTiming = useCallback((channelId: string) => {
    const active = channelSwitchTimingRef.current;
    const hasPerf = typeof performance !== "undefined";
    const plan = ss.ssPlanChannelSwitchComplete({
      hasActive: Boolean(active),
      activeChannelId: active?.channelId ?? "",
      targetChannelId: channelId,
      hasPerf,
      documentHidden: typeof document !== "undefined" && document.hidden,
      view: viewRef.current,
      nowMs: hasPerf ? performance.now() : 0,
      startedAtMs: active?.startedAt ?? 0,
    });
    if (!plan.shouldClear || !active) return;
    channelSwitchTimingRef.current = null;
    if (!plan.shouldReport) return;
    reportChannelSwitchTiming(token, {
      cache: active.cache, visibleMs: plan.visibleMs,
      messagesMs: active.messagesMs, scale: switchScale(channelId),
    });
  }, [switchScale, token, viewRef]);

  const [visibleOpeningVisit, setVisibleOpeningVisit] = useState<{
    readonly channelId: string;
    readonly visitId: number;
  } | null>(null);
  const markOpeningVisitVisible = useCallback((channelId: string, visitId: number) => {
    completeChannelSwitchTiming(channelId);
    setVisibleOpeningVisit((current) =>
      current && current.channelId === channelId && current.visitId === visitId
        ? current
        : { channelId, visitId },
    );
  }, [completeChannelSwitchTiming]);

  const openingFrameVersion = useMemo(() => {
    if (!selectedChannelId || mobileListFixture) return undefined;
    return {
      visitId: currentVisitId,
      refreshHistory: () => openChannelRevalidation.request(selectedChannelId),
      onVisible: () => markOpeningVisitVisible(selectedChannelId, currentVisitId),
      required: { headSequence: requiredHeadSequence, contentRevision: requiredContentRevision },
      history: historyRenderAuthorized ? channelFrameHistoryVersion(selectedHistoryWindow) : null,
    };
  }, [currentVisitId, markOpeningVisitVisible, openChannelRevalidation, historyRenderAuthorized, mobileListFixture, requiredContentRevision, requiredHeadSequence, selectedChannelId, selectedHistoryWindow]);

  const prepareFastChannelSwitch = useCallback((
    channelId: string, targetChannel: ChannelSnapshot, pendingTarget: FlowOpeningTarget | null = null,
  ) => {
    const heldWindow = historyBook.get(channelId);
    if (!ss.ssCanPrepareFastChannelSwitch({
      hasMobileFixture: Boolean(mobileListFixture), hasUserId: Boolean(user?.id), hasHeldWindow: Boolean(heldWindow),
      heldMessageCount: heldWindow?.messages.length ?? 0,
      hasOpeningContext: Boolean(
        user?.id
        && heldWindow
        && hasOpeningContext(
          queryClient,
          user.id,
          targetChannel.spaceId,
          channelId,
          heldWindow,
          openingContextForChannel(channelId, targetChannel),
        ),
      ),
      cachedStale: isCachedHistoryStaleForChannel(heldWindow, getCatalogChannelWithHighWater(channelId)),
    }) || !heldWindow) return null;
    const nextVisitId = currentVisitId + 1;
    return {
      heldWindow,
      openingJumpTarget: flowOpeningTarget(pendingTarget, targetChannel, latestHistoryEntry(heldWindow.messages)),
      openingFrameVersion: {
        visitId: nextVisitId,
        refreshHistory: () => openChannelRevalidation.request(channelId),
        onVisible: () => markOpeningVisitVisible(channelId, nextVisitId),
        required: channelFrameRequiredVersion(mergeChannelHighWater(channelId, targetChannel)),
        history: channelFrameHistoryVersion(heldWindow),
      },
    };
  }, [currentVisitId, getCatalogChannelWithHighWater, historyBook, markOpeningVisitVisible, mergeChannelHighWater, mobileListFixture, openingContextForChannel, queryClient, openChannelRevalidation, user?.id]);

  useMachineDaemonLoad({
    token, backgroundReady: startupBackgroundReady, relayPushConnectedRef,
    machinesViewOpen: isFleetView(view), setMachineDaemons,
  });

  const adoptIncrementalHistory = useCallback((channelId: string, messages: ChannelMessage[], markTailRead?: (channelId: string) => void) => {
    mergeAndRememberChannelHistory(channelId, messages);
    productTailCacheGapRef.current.delete(channelId);
    productTailCacheHydratedStampsRef.current.delete(channelId);
    if (markTailRead) markTailRead(channelId);
    else recordHistoryTailBase(channelId);
  }, [mergeAndRememberChannelHistory, productTailCacheGapRef, productTailCacheHydratedStampsRef, recordHistoryTailBase]);

  useLayoutEffect(() => startChannelHistoryRead({
    mobileListFixture, selectedChannelId, historyChannelIdRef, historyBook, setHistoryError, setLoadingHistory,
    token, enteredChannelIdRef, tailContiguity, selectedChannelKnown, selectedChannelCreating,
    selectedSpaceId: authoritativeSelectedChannel?.spaceId,
    getOpeningContext: openingContextForChannel,
    selectedChannelIdRef, queueChannelTimelineScroll, lastHumanFocusRequestRef,
    lastHumanHistoryResponseRef, relaySocketLive, viewRef, productTailCacheGapRef, historyPreloadRef,
    historyPreloadKey, historyTailContiguous, beginHistoryTailRead, fetchChannelHistoryQuery,
    adoptIncrementalHistory, applyChannelHistory, subscribeAuthoritativeRefresh: openChannelRevalidation.subscribe,
    getAuthoritativeHistoryHead, getCatalogChannel: getCatalogChannelWithHighWater,
    productTailCacheHydratedStampsRef, historyRefreshInFlightRef, preloadChannelHistory, queryClient,
    userId: authenticatedUserId, onChannelSwitchMessages, onChannelAccessDenied: forgetDeletedChannel,
  }), [
    forgetDeletedChannel, onChannelSwitchMessages, historyBook, adoptIncrementalHistory, applyChannelHistory,
    openChannelRevalidation, getAuthoritativeHistoryHead, getCatalogChannelWithHighWater, beginHistoryTailRead,
    queueChannelTimelineScroll, historyTailContiguous, productTailCacheHydrationTick, purgeProductTailCacheChannel,
    relaySocketLive, selectedChannelId, selectedChannelAudience, authoritativeSelectedChannel?.spaceId,
    syncChannelSummaryFromHistory, token, user?.id, fetchChannelHistoryQuery, historyPreloadKey, preloadChannelHistory,
    mobileListFixture, selectedChannelKnown, selectedChannelCreating, tailContiguity, productTailCacheGapRef,
    productTailCacheHydratedStampsRef, queryClient, authenticatedUserId, openingContextForChannel,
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
    presentedChannelTail.set(presentedEntry && preview ? { channelId: presentedEntry.channelId, sequence: presentedHead, preview } : null);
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
      const MAX_CATCH_UP_PAGES = 5;
      const collected: ChannelMessage[] = [];
      let cursor = afterSequence;
      let needsRebuild = Boolean(options?.revisionDrift);
      const base = historyBook.baseAtRead(channelId);
      for (let pageIdx = 0; !needsRebuild && pageIdx < MAX_CATCH_UP_PAGES; pageIdx += 1) {
        const newerPage = await fetchChannelHistoryQuery(accessToken, channelId, { limit: OLDER_HISTORY_LIMIT, afterSequence: cursor });
        const step = ss.ssPlanHeadCatchUpStep({
          stillOpen: stillOpen(), pageIndex: pageIdx, maxPages: MAX_CATCH_UP_PAGES,
          deltaAccepted: base.acceptsDelta(newerPage), hasMore: newerPage.hasMore,
          messageCount: newerPage.messages.length, cursor, latestPageSequence: latestSequence(newerPage.messages),
        });
        if (step.action === "abort") return { ok: false, found: 0 };
        if (step.collectMessages) collected.push(...newerPage.messages);
        if (step.action === "rebuild") { needsRebuild = true; break; }
        if (step.action === "done") break;
        cursor = step.nextCursor;
      }
      if (needsRebuild) {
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
  const selectedOpeningVisible = Boolean(
    selectedChannelId
    && visibleOpeningVisit?.channelId === selectedChannelId
    && visibleOpeningVisit.visitId === currentVisitId,
  );
  const selectedOpeningProvisional = Boolean(selectedChannelProvisional || selectedHistoryWindow?.provisional);
  useEffect(() => {
    if (!ss.ssCanPrewarmOlderHistory({
      hasToken: Boolean(token), hasSelectedChannelId: Boolean(selectedChannelId),
      conversationViewOpen: conversationViewOpen(view), loadingHistory, hasOlderMessages,
      hasBeforePosition: Boolean(prewarmBeforePosition), canPrefetchInBackground: canPrefetchInBackground(),
      historyChannelMatchesSelected: historyChannelIdRef.current === selectedChannelId,
      openingVisible: selectedOpeningVisible,
      provisional: selectedOpeningProvisional,
      awaitingOpeningMemory,
    }) || !token || !selectedChannelId || !prewarmBeforePosition) return;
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
          channelId: selectedChannelId, startCursor, contentRevision: selectedChannelContentRevision, signal: controller.signal,
          fetcher: (cursor, signal) => fetchChannelHistoryQuery(token, selectedChannelId, {
            limit: OLDER_HISTORY_LIMIT,
            beforePosition: cursor.beforePosition,
            ...(cursor.beforeMessageId ? { beforeMessageId: cursor.beforeMessageId } : {}),
            includeOpenBundle: true, timeoutMs: OLDER_HISTORY_FETCH_TIMEOUT_MS, signal,
          }),
        }).catch(() => {});
      }, 0);
    });
    return () => { window.cancelAnimationFrame(raf); if (timer !== null) window.clearTimeout(timer); controller.abort(); };
  }, [awaitingOpeningMemory, fetchChannelHistoryQuery, hasOlderMessages, loadingHistory, olderHistoryPrefetcher, prewarmBeforeMessageId, prewarmBeforePosition, selectedChannelContentRevision, selectedChannelId, selectedOpeningProvisional, selectedOpeningVisible, token, view]);

  const currentSpaceId = resolvedSpaceId;
  useEffect(() => { setSpaceCreateError(null); }, [view]);
  useEffect(() => { setSpacesError(null); }, [currentSpaceId]);
  const { channelPinState, toggleChannelPinned } = useChannelPins({ token, userId: user?.id, spaceId: currentSpaceId });
  const currentSpace = useMemo(() => spaces.find((space) => space.id === currentSpaceId) || null, [currentSpaceId, spaces]);

  const lastConversationCheckedRef = useRef(false);
  const reopenedConversationRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    const plan = ss.ssPlanLastConversationReopen({
      hasUserId: Boolean(authenticatedUserId), alreadyChecked: lastConversationCheckedRef.current,
      currentLocation: currentBrowserLocation(browserPath),
      savedAddress: authenticatedUserId ? readLastConversation(authenticatedUserId) ?? undefined : undefined,
    });
    if (plan.markChecked) lastConversationCheckedRef.current = true;
    if (!plan.shouldReopen) return;
    reopenedConversationRef.current = plan.reopenAddress;
    replaceBrowserPath(plan.reopenAddress);
    setBrowserPath(plan.reopenAddress);
  }, [authenticatedUserId, browserPath]);
  useEffect(() => {
    const address = conversationAddress(browserPath);
    if (authenticatedUserId && address) writeLastConversation(authenticatedUserId, address);
  }, [authenticatedUserId, browserPath]);
  useEffect(() => {
    const plan = ss.ssPlanReopenedConversationFallback({
      reopenedAddress: reopenedConversationRef.current ?? undefined, hasHistoryError: Boolean(historyError),
      browserPath,
    });
    if (!plan.shouldFallback) return;
    reopenedConversationRef.current = null;
    setHistoryError(null);
    replaceBrowserPath(plan.listPath);
    setBrowserPath(plan.listPath);
  }, [browserPath, historyError]);

  useEffect(() => {
    const plan = ss.ssPlanWorkingSpaceRedirect({
      alreadyRedirected: workingSpaceRedirectedRef.current, spaceIds: spaces.map((s) => s.id),
      hasRouteSpaceId: Boolean(routeSpaceId), hasLegacyChannelId: Boolean(routeInfo.legacyChannelId),
      routeView: routeInfo.view, liveRouteView: appRouteInfo(currentBrowserLocation()).view,
      workingSpaceId: workingSpaceId ?? undefined, workingSpaceLoaded,
    });
    if (plan.markRedirected) workingSpaceRedirectedRef.current = true;
    if (!plan.shouldRedirect) return;
    setView("messages");
    setSelectedChannelId(null);
    const nextPath = `${spaceAppPath(plan.targetSpaceId, spaces)}/channels`;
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
    const location = currentBrowserLocation();
    const locationRoute = appRouteInfo(location);
    const locationChannel = resolveChannelRouteKey([selectedChannel], locationRoute.channelKey || locationRoute.legacyChannelId, resolveSpaceRouteKey(spaces, locationRoute.spaceKey));
    if (locationRoute.view !== "messages" || locationChannel?.id !== selectedChannel.id) return;
    const plan = ss.ssPlanCanonicalPathSync({
      view, hasCurrentSpaceId: true, location, canonicalPath: channelAppPath(selectedChannel, spaces),
      liveHash: typeof window !== "undefined" ? window.location.hash : "", includeHash: true,
    });
    if (plan.shouldReplace) { replaceBrowserPath(plan.replaceTarget, { preserveMeta: true }); setBrowserPath(plan.browserPath); }
  }, [selectedChannel, spaces, view]);

  useEffect(() => {
    if (view === "messages" || !currentSpaceId) return;
    const viewPath = appViewPath(selectedChannel, view, currentSpaceId, spaces);
    const preservesReturn = ss.ssViewPreservesReturnLocation(view);
    const location = preservesReturn ? currentLoginReturnPath() : currentBrowserLocation();
    const canonicalPath = view === "pages"
      ? pagesViewPath(viewPath, selectedPageId, routeInfo.conversationKey)
      : preservesReturn ? adminViewPath(viewPath, location)
      : view === "agents" ? agentsProfileEditPath(viewPath, currentBrowserLocation())
      : SPLIT_TOOL_VIEWS.includes(view) ? viewSelectionPath(viewPath, currentBrowserLocation()) : viewPath;
    const plan = ss.ssPlanCanonicalPathSync({
      view, hasCurrentSpaceId: true, location, canonicalPath,
      liveHash: typeof window !== "undefined" ? window.location.hash : "", includeHash: view === "pages",
    });
    if (plan.shouldReplace) { replaceBrowserPath(plan.replaceTarget, { preserveMeta: true }); setBrowserPath(plan.browserPath); }
  }, [currentSpaceId, routeInfo.conversationKey, selectedChannel, selectedPageId, spaces, view]);

  const humanMemberId = user ? `user:${user.id}` : "";
  const spacesLoaded = spacesAuthorityReady(spacesLoadedUserId, authenticatedUserId);
  useEffect(() => {
    const audit = ss.ssAuditRevokedSpaces({
      spacesLoaded, authorizedSpaceIds: spaces.map((s) => s.id), selectedChannelSpaceId: selectedChannel?.spaceId,
      cachedChannelSpaceIds: cachedCatalogChannels.map((r) => r.spaceId),
    });
    if (audit.hasUnauthorizedSelectedSpace) { purgeRevokedSpace(audit.unauthorizedSelectedSpaceId, { broadcast: false }); return; }
    for (const spaceId of audit.revokedCachedSpaceIds) purgeRevokedSpace(spaceId, { broadcast: false });
  }, [cachedCatalogChannels, purgeRevokedSpace, selectedChannel, spaces, spacesLoaded]);

  const canUseSelectedChannel = Boolean(authoritativeSelectedChannel);
  const agentStatusEvents = useMemo(
    () => [...events, ...agentTraceReplicas.flatMap((replica) => replica.events)],
    [agentTraceReplicas, events],
  );
  useLayoutEffect(() => {
    const ids = ss.ssCollectEventViewChannelIds(agentStatusEvents.map((e) => e.channelId ?? ""));
    const previousRows = new Map(realtimeEventViews.getSnapshot().map(v => [v.id, v]));
    const previous = new Map([...previousRows].map(([id, v]) => [id, v.events]));
    const views = channelEventViews(agentStatusEvents, [...ids], previous);
    realtimeEventViews.set([...views].map(([id, evs]) => {
      const before = previousRows.get(id);
      return before?.events === evs ? before : { id, events: evs };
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
    return (query, resumeToken, filters) => searchWorkspaceMessages({ token, spaceId: currentSpaceId, query, resumeToken, ...filters });
  }, [currentSpaceId, token]);
  const searchRerank = useMemo<WorkspaceSearchRerank | undefined>(() => {
    if (!token || !currentSpaceId) return undefined;
    return { spaceId: currentSpaceId, rerank: (query, candidates, signal) => rerankWorkspaceSearch({ token, spaceId: currentSpaceId, query, candidates, signal }) };
  }, [currentSpaceId, token]);

  const embedDisplay = ss.ssDeriveEmbedDisplayState({
    isExtensionCompanion: isExtensionCompanion(), isExtensionInlinePopover: isExtensionInlinePopover(),
    hasSelectedChannel: Boolean(selectedChannel), historyRenderAuthorized, historyLength: history.length,
    hasOutgoingForSelected: Boolean(selectedChannel && outgoingMessages.some((item) => item.channelId === selectedChannel.id)),
    creatingChannelCount: creatingChannelIds.size,
    pendingOutgoingCount: outgoingMessages.filter((item) => item.status === "pending").length,
  });
  useEffect(() => {
    if (embedDisplay.announcePendingSends) announceEmbedPendingSends(embedDisplay.pendingSendCount);
  }, [embedDisplay.announcePendingSends, embedDisplay.pendingSendCount]);
  useEffect(() => {
    if (!embedDisplay.announceChannelDisplayed || !selectedChannel) return;
    announceEmbedChannelDisplayed(ss.ssBuildEmbedChannelPath(selectedChannel.spaceId, selectedChannel.id));
  }, [embedDisplay.announceChannelDisplayed, selectedChannel]);

  return {
    children, channelLive, fetchChannelHistoryQuery, user, loading, token, authenticatedUserId, mobileListFixture,
    setBrowserPath, routeInfo, desktopBridge, desktopUpdateBridgeAvailable, knownDesktopEventIdsRef, nativeNotifiedMessageIdsRef,
    historyBook, relayPushConnectedRef, relaySocketRef, reconcileUnconfirmedOnReconnectRef, lastHumanFocusRequestRef,
    selectedChannelIdRef, historyChannelIdRef, viewRef, agentTraceHistoryBootstrapRef, accessTokenRef: tokenRef,
    channelsRef, spacesRef, historyRefreshInFlightRef, timelineScrollRef, messagesEndRef, timelineActiveRef,
    timelinePinnedToBottomRef, timelineScrollTopRef, timelineBottomStickUntilRef, timelineBottomStickCleanupRef,
    previousTimelineLengthRef, lastTimelineScrollTargetRef, pendingChannelScrollRef, earlyScrollGestureChannelIdRef, pendingMessageJumpRef,
    openingJumpTarget: openingTarget, messageJumpRevision, bumpMessageJumpRevision, beginMessageJumpSeek, finishMessageJumpSeek,
    desktopCliSessionSyncTokenRef, composerDraftAtom, view, setView, browserHash, setBrowserHash, timelineJumpRef,
    landMessageJump, isTimelineTailMessage, settleMessageJump, highlightedMessageId, armMessageJumpHighlight,
    queueMessageJump, cancelMessageJump, channels, realtimeChannels, viewerReadsOf, realtimeAgents, realtimeEventViews,
    presentedChannelTail, setChannels, spaces, setSpaces, projects, setProjects, events, setEvents,
    agentTraceReplicas, setAgentTraceReplicas, agents, machineDaemons, channelReadCounts, setChannelReadCounts,
    channelMentionClearedAt, channelPinState, channelReadCountsBaselineReady, setChannelReadCountsBaselineReady,
    selectedChannelId, setSelectedChannelId, forgetDeletedChannel, selectedPageId, setSelectedPageId,
    setPendingExplicitSpaceId, isMobileViewportRef, toggleChannelPinned, markChannelResponded,
    runMobileScreenTransition, mobileListTransitionRef, setWorkingSpaceId, history, historyCacheRevision,
    loadingWorkspace, setLoadingWorkspace, loadingHistory, setLoadingHistory, olderLoading, setOlderLoadingChannelId,
    olderLoadFailed, setOlderErrorChannelId, olderHistoryPrefetcher, hasOlderMessages,
    stoppingAgentInstanceIds, setStoppingAgentInstanceIds, reborningAgentInstanceIds, setReborningAgentInstanceIds,
    renamingChannelId, setRenamingChannelId, updatingChannelVisibilityId, setUpdatingChannelVisibilityId,
    outgoingMessages, setOutgoingMessages, outboundClientIdsByMessageIdRef, outboundPreviewByClientIdRef, outgoingMessagesRef,
    error, setError, historyError, setHistoryError, agentsError, setAgentsError, spacesError, setSpacesError,
    spaceCreateError, setSpaceCreateError, mobileChannelDetailsOpen, setMobileChannelDetailsOpen,
    desktopContext, setDesktopContext, desktopDaemonStatus, setDesktopDaemonStatus, desktopUpdateStatus, setDesktopUpdateStatus,
    desktopSetupStatus, setDesktopSetupStatus, agentPresetDiscoveries, setAgentPresetDiscoveries,
    loadingAgentPresetDiscoveries, setLoadingAgentPresetDiscoveries, localActionBusy, setLocalActionBusy,
    localActionError, setLocalActionError, runtimeCheck, setRuntimeCheck, checkingDesktopUpdates, setCheckingDesktopUpdates,
    agentTraceTarget, setAgentTraceTarget, agentTraceHistoryPanelState, setAgentTraceHistoryPanelState,
    agentTraceHistoryBootstrapRevision, cancelAgentTraceHistoryBootstrap, reconcileAgentTraceChannelAccess,
    reconcileInstances,
    agentConfigDialog, setAgentConfigDialog, agentConfigForm, setAgentConfigForm, savingAgentConfig, setSavingAgentConfig,
    deletingAgentId, setDeletingAgentId, composingConversation, setComposingConversation, channelCreationsRef, setCreatingChannelIds,
    workspaceSearchOpen, workspaceSearchHere, setWorkspaceSearchOpen, isMobileViewport, renamingSpaceId, setRenamingSpaceId,
    newSpaceName, setNewSpaceName, creatingSpace, setCreatingSpace, desktopSidebarWidth, resizingDesktopSidebar,
    startDesktopSidebarResize, handleDesktopSidebarResizeKey, mergeAndRememberChannelHistory, invalidateStaleChannelHistory,
    queueChannelTimelineScroll, markChannelReadToSequence, handleTimelineMessageExposed, applyChannelHistory,
    preloadChannelHistory, noteChannelSwitchIntent, warmChannels, warmSearchResults,
    noteAuthoritativeHistoryHead, getAuthoritativeHistoryHead, selectedChannelCreating, cachedCatalogChannels,
    requestLiveChannelSnapshot, broadcastChannelUpsert, broadcastChannelDelete, broadcastOutgoingUpsert, broadcastOutgoingRemove,
    broadcastHistoryMessages, recordHistoryTailBase, routeSpaceId, routeChannelId, markNativeMessageNotified,
    openWorkspaceSearch, selectedChannel, selectedChannelProvisional, openProvisionalChannel, revokeProvisionalChannel,
    purgeRevokedSpace, reconcileSettledSpaceCatalog, historyRenderAuthorized, awaitingOpeningMemory, openingFrameVersion,
    // The details rail can mount behind a skeleton. Only the timeline knows
    // when this particular visit has painted, including a fast preview.
    canLoadChannelOutline: historyRenderAuthorized && hasOlderMessages && !selectedOpeningProvisional && selectedOpeningVisible,
    fastChannelSwitchStore, prepareFastChannelSwitch, prewarmTimelineHandlerRef, startupBackgroundReady, startupCatalogKey,
    setSettledStartupCatalogKey, renderableHistory, currentSpaceId, currentSpace, spacesLoaded, humanMemberId,
    canUseSelectedChannel, agentStatusEvents, logoutAndClearDeviceData, messageSearch, searchRerank,
  };
}
export type WorkspaceShellState = ReturnType<typeof useWorkspaceShellState>;
