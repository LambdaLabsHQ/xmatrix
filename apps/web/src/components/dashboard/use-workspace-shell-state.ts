"use client";
import { createChannelPresenceRepair } from "./channel-presence-repair";
import { decodeChannelFrame, type ChannelSnapshotFrame } from "./channel-frame-codec";
import { channelEventViews } from "./workspace-shell-presence";
import type { ChannelEventView } from "./realtime-channels";
import { channelAfterMessage, createViewerReads, type ChannelMessageArrival, type ViewerReads } from "./channel-message-summary";
import { createRealtimeCollection } from "./realtime-collection";
import { createRealtimeChannels } from "./instance-store";
import { fetchChannelCatalogResolve } from "./channel-catalog-query";
import { createPresentedChannelTail } from "./presented-channel-tail";
import { useMachineDaemonLoad } from "./use-machine-daemon-load";

import type { ComposerInvocationDraft } from "./composer-invocation-bindings";

import { ChannelHistoryPreload } from "./channel-history-preload";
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
  CHANNEL_ROW_INTENT_DWELL_MS,
  INITIAL_HISTORY_LIMIT,
  TIMELINE_BOTTOM_STICK_MS,
} from "./workspace-shell-constants";
import { sendHumanChannelFocus } from "./send-human-channel-focus";
import { useChannelHistoryWarmup } from "./use-channel-history-warmup";
import { ReconnectingSocket, type SocketTransport } from "@/lib/connectivity/reconnecting-socket";
import {
  clearSharedHumanSocketUser,
  createHumanSocketOpener,
  isSharedHumanSocketEnabled,
  type HumanSocketTransport,
} from "@/lib/connectivity/human-socket-transport";
import { listenForForegroundRefresh } from "./foreground-refresh";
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
import { usePathname, useRouter } from "next/navigation";
import { AUTH_TOKEN_REJECTED_EVENT, useAuth } from "@/lib/auth-context";
import {
  announceEmbedChannelDisplayed,
  announceEmbedClearPageThread,
  announceEmbedOutboxAck,
  announceEmbedPendingSends,
  forwardEmbedBrowserRead,
  isExtensionCompanion,
  isExtensionInlinePopover,
} from "@/lib/extension-embed";
import { untilCallerAborts } from "@/lib/query/caller-abort";
import { userErrorMessage } from "../../lib/user-facing-error";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { applyChannelReadStateToCatalog } from "./channel-catalog-read-state";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { admittedHumanSocketUrl, humanSocketCloseDecision } from "@/lib/app-client-compatibility";
import { applyMemberReadEvent } from "./mention-read-state";
import {
  filterHistoryForChannel,
  mergeChannelHistory,
  sortChannelHistory,
  commandResultHistoryMessage,
  editedHistoryMessage,
} from "@/components/dashboard/channel-history";
import { clearChannelContentRevision, latestChannelContentRevision } from "@/lib/relay-v2/channel-content-revision";
import { sameValue } from "../../lib/same-value";
import {
  hasChannelComposerAttachments,
  hydrateChannelComposerDrafts,
  persistChannelComposerDrafts,
  readChannelComposerDraft,
  writeChannelComposerDraft,
  type ChannelComposerDraft,
} from "@/components/dashboard/channel-composer-drafts";
import { NEW_PAGE_ID } from "@/components/pages/page-creation";
import { startWebBuildMonitor } from "@/lib/stale-build-reload";
import type { DiscussionQuote } from "@/components/dashboard/selection-discussion";
import {
  purgeAgentTraceReplicas,
  purgeThirdPartyAgentTraceReplicas,
  type AgentTraceReplica,
} from "@/components/dashboard/agent-trace-replica";
import {
  type AgentTraceHistorySync,
} from "@/components/dashboard/agent-trace-on-demand";
import {
  exactChannelIdFromRouteKey,
  channelAppPath,
  resolveChannelRouteKey,
  resolveSpaceRouteKey,
  routeChannelTarget,
  spaceAppPath,
} from "@/components/dashboard/channel-links";
import { rerankWorkspaceSearch, searchWorkspaceMessages } from "./workspace-message-search";
import type { WorkspaceSearchRerank } from "./use-search-rerank";
import { useWorkspaceShellTailCache } from "./use-workspace-shell-tail-cache";
import { removeRetiredBrowserReplica } from "@/lib/retired-browser-replica";
import { maybePushRecipientScopedNativeMessageNotification } from "./recipient-scoped-native-message-notification";
import { noteAgentAnswered } from "@/lib/star-prompt";
import { useHumanFocusHistoryHttpFallback } from "./use-human-focus-history-http-fallback";
import { humanPushConnected, invalidateWorkspaceResources, markHumanPushRetrying, setHumanPushConnected, type WorkspaceResourceChange } from "./workspace-resource-push";
import { useSelectedChannelHeadCatchUp } from "./use-selected-channel-head-catch-up";
import { clearProductMessageAttachmentMediaCache } from "@/lib/relay-v2/product-message-attachment-media";
import { releaseMessageAttachmentMediaStores } from "./message-attachment-media-store";
import { ChannelPresenceConflict, decodeChannelAgentPresence, isLiveChannel, type LiveChannel, presenceInstanceId, channelActivityOf, isAgentInstruction, isNornAskProgramMessage, DEFAULT_HUB_URL, HUMAN_AUTH_INVALID_FAILURE_CODE, HUMAN_AUTH_REQUIRED_CLOSE_CODE, HUMAN_CLIENT_BROWSER_READ, HUMAN_CLIENT_INSTANCE_RECORDS, HUMAN_CLIENT_PRESENCE_COVERAGE, HUMAN_CLIENT_PRESENCE_DIGEST, normalizeHubUrl, parseHumanChannelCatalogChangedMessage, parseHumanWorkspaceResourceChangedMessage } from "@xmatrix/protocol";
import type {
  ChannelAttachment,
  ChannelMessage,
  ObservabilityEvent,
  SerializedAgent,
  ChannelSnapshot,
  InstanceRecord,
  ChannelPresence,
  SerializedMachineDaemon,
  SerializedSpace,
  SerializedWorkspace,
  HumanServerMessage,
} from "@xmatrix/protocol";

import {
  AgentConfigDialogState,
  AgentConfigForm,
  AgentTraceHistoryPanelState,
  AgentTraceTarget,
  AppView,
  ChannelHistoryCacheEntry,
  ComposerAutoFocusRequest,
  ComposerMentionInsertPayload,
  ComposerMentionInsertRequest,
  EMPTY_CHANNEL_HISTORY,
  EVENT_LIMIT,
  HISTORY_REFRESH_INTERVAL_MS,
  HUMAN_FOCUS_STABILITY_MS,
  HUMAN_SOCKET_HISTORY_GRACE_MS,
  HUMAN_SOCKET_HISTORY_PAINTED_GRACE_MS,
  OLDER_HISTORY_LIMIT,
  HistoryRenderAuthority,
  OutgoingMessage,
  HUMAN_HEARTBEAT_PING,
  RELAY_PUSH_PING_INTERVAL_MS,
  RELAY_PUSH_PONG_TIMEOUT_MS,
  TRACE_EVENT_LIMIT,
  TimelineItem,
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
  attentionSummaryFromEvent,
  browserDevicePresence,
  channelReadSequenceFromEvent,
  claimOutgoingClientIdForEntry,
  compactChannelHistoryCacheInPlace,
  createMobileListFixture,
  currentBrowserLocation,
  currentLoginReturnPath,
  emptyAgentConfigForm,
  fetchChannelHistory,
  fetchEvents,
  fetchProjects,
  fetchSpacesForLanding,
  fetchWorkingSpace,
  historyMessageCountEstimate,
  isLlmTraceEvent,
  isMobileChannelDetailsLocation,
  isOwnChannelMessage,
  isThreadChannel,
  isTimelineNearBottom,
  metadataString,
  isValidChannelMessage,
  latestChannelMentionTimestampMs,
  latestHistoryEntry,
  latestHistorySentAt,
  latestSequence,
  loginPathWithNext,
  mergeObservabilityEvents,
  patchChannelAgentPresenceFromMessage,
  createChannelPresenceBatch,
  persistWorkingSpace,
  pushBrowserPath,
  readChannelMentionClearedAt,
  readChannelReadCounts,
  readWorkingSpaceCache,
  conversationAddress,
  readLastConversation,
  writeLastConversation,
  resolveCurrentSpaceId,
  spacesAuthorityReady,
  channelsAfterAgentInstanceOffline,
  channelsWithAgentPresence,
  agentPresenceEndsWaits,
  sameChannelCatalogState,
  replaceBrowserPath,
  placeChannel,
  replaceChannel,
  replaceSpace,
  resolveSelectedChannelIdAfterChannelListChange,
  selectedChannelIdAfterRouteChange,
  scrollTimelineToBottom,
  mergeChannelListSnapshot,
  sortChannels,
  timestampMs,
  updateChannelReadState,
  useIsMobileViewport,
  writeChannelMentionClearedAt,
  writeChannelReadCounts,
  writeWorkingSpaceCache,
} from "./workspace-shell-modules";
import { isFleetView } from "./workspace-shell-navigation";

import { useDesktopSidebarLayout } from "./use-desktop-sidebar-layout";
import { useShellDialogs } from "./use-shell-dialogs";
import { useChannelPins } from "./use-channel-pins";
import { readCountsFromHub } from "./channel-read-sync";
import { useChannelReadSync } from "./use-channel-read-sync";
import { createRealtimeFrameBatcher, humanFrameBatchKey } from "./realtime-frame-batcher";
import { patchChannelsRegistrationQuota } from "./registration-quota-patch";
import { spaceLaunchTargetsQuery } from "./space-launch-targets-query";

/* How long a report of an Instance its Channel does not hold yet waits for
   the Channel the Hub sends right behind it before the Channel is read again. */
const UNPLACED_PRESENCE_GRACE_MS = 250;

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

  const desktopBridge = useMemo(() => getDesktopBridge(), []);

  const desktopUpdateBridgeAvailable = Boolean(
    desktopBridge?.getUpdateStatus && desktopBridge?.onUpdateStatus
  );

  const knownDesktopEventIdsRef = useRef<Set<string>>(new Set());

  const nativeNotifiedMessageIdsRef = useRef<Set<string>>(new Set());

  const latestHistorySequenceRef = useRef(0);

  const historyCacheRef = useRef<Map<string, ChannelHistoryCacheEntry>>(new Map());

  const historyRenderAuthoritiesRef = useRef<Map<string, HistoryRenderAuthority>>(new Map());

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

  const viewRef = useRef<AppView>("messages");

  const historyRef = useRef<ChannelMessage[]>([]);

  const hasOlderMessagesRef = useRef(false);

  const eventsRef = useRef<ObservabilityEvent[]>([]);


  const agentTraceHistoryBootstrapRef = useRef<AgentTraceHistorySync | null>(null);

  const accessTokenRef = useRef<string | undefined>(token);
  const channelReadStateUserIdRef = useRef<string | null>(null);
  const desktopBridgeRef = useRef<DesktopBridge | null>(desktopBridge);
  const channelsRef = useRef<LiveChannel[]>([]);
  const spacesRef = useRef<SerializedSpace[]>([]);

  const routeSpaceIdRef = useRef<string | null>(null);

  const historyRefreshInFlightRef = useRef(false);


  const timelineScrollRef = useRef<HTMLDivElement | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const historyPreloadRef = useRef(new ChannelHistoryPreload<Awaited<ReturnType<typeof fetchChannelHistory>>>());
  const historyPreloadKey = useCallback((accessToken: string, channelId: string) =>
    JSON.stringify([authenticatedUserId, accessToken, channelId]), [authenticatedUserId]);

  /**
   * Starts reading a Channel's latest page before its timeline asks for it.
   * The history read takes this page instead of waiting on the socket, so an
   * uncached Channel paints one Hub round trip after the reader's intent.
   */
  const preloadChannelHistory = useCallback((channelId: string) => {
    if (!token || !authenticatedUserId || historyCacheRef.current.has(channelId)) return;
    historyPreloadRef.current.start(historyPreloadKey(token, channelId), (signal) =>
      fetchChannelHistory(token, channelId, { limit: INITIAL_HISTORY_LIMIT, signal }));
  }, [authenticatedUserId, historyPreloadKey, token]);

  const fetchChannelHistoryQuery = useCallback(async (
    accessToken: string,
    channelId: string,
    options: Parameters<typeof fetchChannelHistory>[2],
  ) => {
    const knownHead = channelsRef.current.find((channel) => channel.id === channelId)
      ?.historyHeadSequence ?? 0;
    const { signal: callerSignal, ...sharedOptions } = options;
    const data = await untilCallerAborts(queryClient.fetchInfiniteQuery({
      queryKey: xmatrixQueryKeys.domain(
        { userId: authenticatedUserId || "anonymous" },
        "message-history",
        [channelId, knownHead, options.limit, options.before ?? null,
          options.beforeSequence ?? null, options.afterSequence ?? null],
      ),
      queryFn: async ({ signal }) => {
        if (options.limit === INITIAL_HISTORY_LIMIT && options.before === undefined &&
            options.beforeSequence === undefined && options.afterSequence === undefined) {
          const preloaded = await historyPreloadRef.current.take(
            historyPreloadKey(accessToken, channelId), knownHead,
          );
          if (preloaded) return preloaded;
        }
        return fetchChannelHistory(accessToken, channelId, {
          ...sharedOptions,
          signal,
        });
      },
      initialPageParam: null,
      getNextPageParam: () => undefined,
      staleTime: 1_000,
    }), callerSignal);
    const page = data.pages[0];
    if (!page) throw new Error("Channel history query returned no page");
    return page;
  }, [authenticatedUserId, historyPreloadKey, queryClient]);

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

  const channelComposerDraftsRef = useRef<Map<string, ChannelComposerDraft<ChannelAttachment>>>(
    new Map()
  );

  // Track which channel owns the live composer state so switches can save/restore drafts.
  const draftChannelIdRef = useRef<string | null>(null);
  const draftUserIdRef = useRef<string | null>(null);
  const draftPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const draftWorkspaceTargetValueRef = useRef<string | null>(null);

  const [view, setView] = useState<AppView>("messages");

  const [browserHash, setBrowserHash] = useState("");

  /* The jump intent state machine lives in its own module: arm, reach, land,
     consume. It only needs the scroll container and the hash setter; it never
     reaches into channel or history authority. */
  const {
    pendingMessageJumpRef,
    messageJumpSeekInFlightRef,
    messageJumpSeekAttemptedRef,
    messageJumpRevision,
    bumpMessageJumpRevision,
    highlightedMessageId,
    armMessageJumpHighlight,
    queueMessageJump,
    timelineJumpRef,
    landMessageJump,
    settleMessageJump,
  } = useMessageJump({ timelineScrollRef, setBrowserHash });

  const [realtimeChannels] = useState(() => createRealtimeChannels(mobileListFixture?.channels ?? []));
  const channels = useSyncExternalStore(
    view === "messages" || view === "pages" ? realtimeChannels.subscribeCatalog : realtimeChannels.subscribe,
    view === "messages" || view === "pages" ? realtimeChannels.getCatalogSnapshot : realtimeChannels.getSnapshot,
    realtimeChannels.getCatalogSnapshot,
  );
  const setChannels = realtimeChannels.set;
  const [spaces, setSpaces] = useState<SerializedSpace[]>(() => mobileListFixture?.spaces ?? []);

  // Who `spaces` is the answer for. An authoritative empty list is still an
  // answer, so `spaces.length` cannot express this — and the answer belongs to
  // the user, not to a JWT, so a token rotation must not retract it.
  const [spacesLoadedUserId, setSpacesLoadedUserId] = useState<string | null>(null);

  const [projects, setProjects] = useState<SerializedWorkspace[]>([]);

  const [events, setEvents] = useState<ObservabilityEvent[]>([]);
  const [realtimeEventViews] = useState(() => createRealtimeCollection<ChannelEventView>());
  const [presentedChannelTail] = useState(createPresentedChannelTail);

  const [agentTraceReplicas, setAgentTraceReplicas] = useState<AgentTraceReplica[]>([]);

  const [realtimeAgents] = useState(() => createRealtimeCollection<SerializedAgent>([], agent => agent.name));
  const agents = useSyncExternalStore(
    view === "messages" || view === "pages" ? realtimeAgents.subscribeCatalog : realtimeAgents.subscribe,
    view === "messages" || view === "pages" ? realtimeAgents.getCatalogSnapshot : realtimeAgents.getSnapshot,
    realtimeAgents.getCatalogSnapshot,
  );

  const [machineDaemons, setMachineDaemons] = useState<SerializedMachineDaemon[]>([]);

  const [channelReadCounts, setChannelReadCounts] = useState<Record<string, number>>(
    () => mobileListFixture?.readCounts ?? {}
  );

  const [channelMentionClearedAt, setChannelMentionClearedAt] = useState<Record<string, number>>({});

  const [channelReadCountsBaselineReady, setChannelReadCountsBaselineReady] = useState(Boolean(mobileListFixture));

  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);

  /** The page open in the Pages view; a shared page link names it with `?page=`. */
  const [selectedPageId, setSelectedPageId] = useState<string | null>(() => pagesViewSelection(currentBrowserLocation()).pageId);
  const selectedPageIdRef = useRef(selectedPageId);
  selectedPageIdRef.current = selectedPageId;

  const [pendingExplicitSpaceId, setPendingExplicitSpaceId] = useState<string | null>(null);

  /* Mobile is chat-first: the messages view lands on the full-screen channel
     list, so we must NOT auto-pick channels[0]. Desktop keeps the sidebar +
     auto-selection. Read via ref inside selection resolvers (no re-render). */
  const isMobileViewportRef = useRef(false);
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

  const [history, setHistory] = useState<ChannelMessage[]>([]);

  const [historyCacheRevision, setHistoryCacheRevision] = useState(0);

  /** The live socket's connection, as state: a new one may leave cached windows behind. */
  const [connectedSocketGeneration, setConnectedSocketGeneration] = useState(0);

  const [historyRevision, setHistoryRevision] = useState(0);

  const historyRevisionRef = useRef(0);

  const [historyRenderAuthority, setHistoryRenderAuthority] =
    useState<HistoryRenderAuthority | null>(null);

  const historyRenderAuthorityRef = useRef<HistoryRenderAuthority | null>(null);

  const [loadingWorkspace, setLoadingWorkspace] = useState(!mobileListFixture);

  const [loadingHistory, setLoadingHistory] = useState(false);

  const [olderLoading, setOlderLoading] = useState(false);

  const [hasOlderMessages, setHasOlderMessages] = useState(false);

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

  const [mobileChannelDetailsOpen, setMobileChannelDetailsOpen] = useState(false);

  const [desktopContext, setDesktopContext] = useState<DesktopContext | null>(null);

  const [desktopDaemonStatus, setDesktopDaemonStatus] = useState<DesktopDaemonStatus | null>(null);

  const [desktopUpdateStatus, setDesktopUpdateStatus] = useState<DesktopUpdateStatus | null>(null);

  const [desktopSetupStatus, setDesktopSetupStatus] = useState<DesktopSetupStatus | null>(null);

  const [agentPresetDiscoveries, setAgentPresetDiscoveries] = useState<DesktopAgentPresetDiscovery[]>([]);

  const [loadingAgentPresetDiscoveries, setLoadingAgentPresetDiscoveries] = useState(false);

  const [localActionBusy, setLocalActionBusy] = useState<string | null>(null);

  const [localActionError, setLocalActionError] = useState<string | null>(null);

  const [runtimeCheck, setRuntimeCheck] = useState<DesktopRuntimeCheckResult | null>(null);

  const [checkingDesktopUpdates, setCheckingDesktopUpdates] = useState(false);

  // `draft` is only updated for external seeds (channel restore, send clear, role inject).
  // Keystrokes update draftRef + Composer local state so typing does not re-render the shell.
  // `composerDraftSeedRevision` forces Composer localDraft resync even when the seed text
  // is unchanged (empty→empty after send, or same restored text across channels).
  const [draft, setDraft] = useState("");

  const [composerDraftSeedRevision, setComposerDraftSeedRevision] = useState(0);

  const [mentionInsertRequest, setMentionInsertRequest] =
    useState<ComposerMentionInsertRequest | null>(null);

  const [composerAutoFocusRequest, setComposerAutoFocusRequest] =
    useState<ComposerAutoFocusRequest | null>(null);

  const nextMentionInsertRequestIdRef = useRef(0);
  const nextAutoFocusRequestIdRef = useRef(0);

  const queueMentionInsertRequest = useCallback((request: ComposerMentionInsertPayload) => {
    nextMentionInsertRequestIdRef.current += 1;
    setMentionInsertRequest({ ...request, id: nextMentionInsertRequestIdRef.current });
  }, []);

  const consumeMentionInsertRequest = useCallback((id: number) => {
    setMentionInsertRequest((current) => (current?.id === id ? null : current));
  }, []);

  const clearMentionInsertRequestForChannel = useCallback((channelId: string) => {
    setMentionInsertRequest((current) => (current?.channelId === channelId ? null : current));
  }, []);

  const requestComposerAutoFocus = useCallback((scope: string) => {
    nextAutoFocusRequestIdRef.current += 1;
    setComposerAutoFocusRequest({ id: nextAutoFocusRequestIdRef.current, scope });
  }, []);

  const consumeComposerAutoFocusRequest = useCallback((id: number) => {
    setComposerAutoFocusRequest((current) => (current?.id === id ? null : current));
  }, []);

  const [draftWorkspaceTarget, setDraftWorkspaceTarget] = useState<string | null>(null);

  const [draftAttachments, setDraftAttachments] = useState<ChannelAttachment[]>([]);

  const [replyTarget, setReplyTarget] = useState<TimelineItem | null>(null);

  // The passage each discussion's composer holds until its first message carries it (selection-discussion.ts).
  const [discussionQuotes, setDiscussionQuotes] = useState<ReadonlyMap<string, DiscussionQuote>>(() => new Map());

  const draftRef = useRef(draft);

  const draftAttachmentsRef = useRef(draftAttachments);

  const replyTargetRef = useRef(replyTarget);

  const replyTargetHistoryRevisionRef = useRef(-1);

  draftWorkspaceTargetValueRef.current = draftWorkspaceTarget;

  draftAttachmentsRef.current = draftAttachments;

  replyTargetRef.current = replyTarget;

  const seedComposerDraftText = useCallback((text: string) => {
    draftRef.current = text;
    setDraft(text);
    setComposerDraftSeedRevision((value) => value + 1);
  }, []);

  // Typing never updates `draft`, so a composer that leaves the screen and comes back in the same conversation
  // (New conversation, Pages) would open on the last seed and hide what was typed since. When it leaves, the
  // seed catches up with the text.
  const syncComposerDraftSeed = useCallback(() => {
    setDraft(draftRef.current);
  }, []);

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

  const clearReplyTarget = useCallback((): void => {
    replyTargetRef.current = null;
    replyTargetHistoryRevisionRef.current = -1;
    setReplyTarget(null);
  }, []);

  const invalidateHistoryRenderAuthority = useCallback((): void => {
    const channelId = historyRenderAuthorityRef.current?.channelId;
    if (channelId) historyRenderAuthoritiesRef.current.delete(channelId);
    historyRenderAuthorityRef.current = null;
    setHistoryRenderAuthority(null);
    clearReplyTarget();
  }, [clearReplyTarget]);

  const deactivateHistoryRenderAuthority = useCallback((): void => {
    historyRenderAuthorityRef.current = null;
    setHistoryRenderAuthority(null);
    clearReplyTarget();
  }, [clearReplyTarget]);

  const authorizeHistoryRender = useCallback((authority: HistoryRenderAuthority): void => {
    historyRenderAuthoritiesRef.current.set(authority.channelId, authority);
    historyRenderAuthorityRef.current = authority;
    setHistoryRenderAuthority(authority);
  }, []);

  const bumpHistoryRevision = useCallback((): void => {
    const next = historyRevisionRef.current + 1;
    historyRevisionRef.current = next;
    setHistoryRevision(next);
  }, []);

  const clearChannelHistory = useCallback((channelId?: string): void => {
    if (channelId === undefined) {
      historyCacheRef.current.clear();
      historyRenderAuthoritiesRef.current.clear();
      historyTailBaseGenerationRef.current.clear();
    } else {
      historyCacheRef.current.delete(channelId);
      historyRenderAuthoritiesRef.current.delete(channelId);
      historyTailBaseGenerationRef.current.delete(channelId);
    }
    purgeProductTailCacheChannel(channelId);
    clearChannelContentRevision(channelId);
    if (channelId !== undefined && historyChannelIdRef.current !== channelId) return;
    invalidateHistoryRenderAuthority();
    historyRef.current = [];
    hasOlderMessagesRef.current = false;
    latestHistorySequenceRef.current = 0;
    setHistory([]);
    setHasOlderMessages(false);
    // The tail cache below consumes this callback, so its generation map and
    // purge callback (both stable) are declared after it and cannot be listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invalidateHistoryRenderAuthority]);

  const syncChannelSummaryFromHistory = useCallback((channelId: string, messages: ChannelMessage[]) => {
    const messageCount = historyMessageCountEstimate(messages);
    const updatedAt = latestHistorySentAt(messages);
    const latestEntry = latestHistoryEntry(messages);
    const lastMessage = latestEntry
      ? channelLastMessagePreviewFromEntry(latestEntry)
      : undefined;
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
          timestampMs(lastMessage.sentAt) >= timestampMs(channel.lastMessage.sentAt)
        )
          ? lastMessage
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

  const bumpHistoryCacheRevision = useCallback(() => {
    setHistoryCacheRevision((current) => current + 1);
  }, []);

  const applyRemoteHistoryRef = useRef<((
    channelId: string,
    messages: ChannelMessage[],
    hasOlderMessages: boolean,
    clientMessageId?: string,
  ) => void) | null>(null);
  const applyRemoteDeleteRef = useRef<((channelId: string) => void) | null>(null);
  const [settledStartupCatalogKey, setSettledStartupCatalogKey] = useState<string | null>(null);

  const {
    relaySocketGenerationRef, historyTailBaseGenerationRef, productTailCacheGapRef,
    productTailCacheHydratedStampsRef, productTailCacheStoreRef,
    relaySocketLive, recordHistoryTailBase, beginHistoryTailRead, historyTailContiguous, productTailCacheHydrationTick,
    scheduleProductTailCachePersist, requestLiveChannelSnapshot,
    broadcastChannelUpsert, broadcastChannelDelete,
    broadcastOutgoingUpsert, broadcastOutgoingRemove, broadcastHistoryMessages,
    purgeProductTailCacheChannel,
    cachedCatalogChannels, setCachedCatalogChannels,
  } = useWorkspaceShellTailCache({
    user, mobileListFixture, channels, channelsRef,
    hasAuthoritativeCatalog: settledStartupCatalogKey !== null,
    setChannels,
    outgoingMessagesRef, setOutgoingMessages,
    historyCacheRef,
    historyRenderAuthoritiesRef, historyRevisionRef, selectedChannelIdRef,
    historyChannelIdRef, historyRef, hasOlderMessagesRef, latestHistorySequenceRef,
    relayPushConnectedRef, relaySocketRef, setHistory, setHasOlderMessages, setLoadingHistory,
    authorizeHistoryRender, bumpHistoryCacheRevision, clearChannelHistory, syncChannelSummaryFromHistory,
    onRemoteHistoryMessages: (channelId, messages, hasOlderMessages, clientMessageId) =>
      applyRemoteHistoryRef.current?.(channelId, messages, hasOlderMessages, clientMessageId),
    onRemoteChannelDeleted: (channelId) => applyRemoteDeleteRef.current?.(channelId),
  });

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
  const viewerReadsRef = useRef<{ userId: string; reads: ViewerReads } | null>(null);
  const viewerReadsOf = useCallback((userId: string): ViewerReads => {
    if (viewerReadsRef.current?.userId !== userId) {
      viewerReadsRef.current = {
        userId,
        reads: createViewerReads((channel, arrival: ChannelMessageArrival) => {
          const summarized = channelAfterMessage(channel, arrival);
          // A replay says nothing new about its sender either.
          // Only a Channel that carries its Instances has one to mark busy.
          return arrival.known || !isLiveChannel(summarized) ? summarized
            : patchChannelAgentPresenceFromMessage(summarized, arrival.entry);
        }),
      };
    }
    return viewerReadsRef.current.reads;
  }, []);

  const viewerUserId = user?.id;
  const noteReadStateAnswered = useCallback((channelId: string) => {
    if (viewerUserId) viewerReadsOf(viewerUserId).answered(channelId);
  }, [viewerReadsOf, viewerUserId]);

  /* Emptying the entity table ends what the reader's reads had brought: the
     Channels are gone, and so is the claim that their read state is known. */
  const clearChannels = useCallback(() => {
    viewerReadsRef.current = null;
    realtimeChannels.instances.clear();
    setChannels([]);
  }, [setChannels, realtimeChannels]);

  // Exact reads reconcile held facts after a transport gap. Window reads never
  // imply deletion; a miss may remove only the observation actually requested.
  const reconcileInstances = useCallback(async (onlyChannelId?: string) => {
    const requestToken = tokenRef.current;
    if (!requestToken) return;
    const groups = new Map<string, string[]>();
    for (const record of realtimeChannels.instances.getSnapshot()) {
      if (onlyChannelId && record.channelId !== onlyChannelId) continue;
      const spaceId = realtimeChannels.get(record.channelId)?.spaceId;
      if (spaceId) groups.set(spaceId, [...groups.get(spaceId) ?? [], record.id]);
    }
    for (const [spaceId, ids] of groups) {
      for (let offset = 0; offset < ids.length; offset += 100) {
        if (tokenRef.current !== requestToken) return;
        const knownInstanceIds = ids.slice(offset, offset + 100);
        const asked = new Map(knownInstanceIds.flatMap(id => {
          const record = realtimeChannels.instances.get(id);
          return record ? [[id, record] as const] : [];
        }));
        const channelIds = [...new Set([...asked.values()].map(record => record.channelId))];
        if (!channelIds.length) continue;
        try {
          const result = await fetchChannelCatalogResolve({ token: requestToken, spaceId, channelIds,
            knownInstanceIds, includeParticipants: true, signal: AbortSignal.timeout(20_000) });
          if (tokenRef.current !== requestToken) return;
          for (const channel of result.channels) {
            if (!realtimeChannels.get(channel.id)) continue;
            if (channel.instanceRecords) realtimeChannels.instances.receive(channel.instanceRecords, channel.id);
            if (channel.missingInstanceIds) realtimeChannels.instances.reconcileMissing(channel.missingInstanceIds, asked);
          }
        } catch {
          // Retain known facts on an unanswered read. Reconnect/focus retries;
          // a network failure is never evidence that an Instance ended.
        }
      }
    }
  }, [realtimeChannels]);

  useEffect(() => {
    void reconcileInstances(selectedChannelId ?? undefined);
    return listenForForegroundRefresh(() => { void reconcileInstances(selectedChannelId ?? undefined); });
  }, [selectedChannelId, reconcileInstances]);

  const rememberChannelHistory = useCallback((
    channelId: string,
    messages: ChannelMessage[],
    nextHasOlderMessages = historyCacheRef.current.get(channelId)?.hasOlderMessages || false,
    // An arriving message writes its Channel's line itself, once.
    summarize = true,
  ) => {
    const channelMessages = sortChannelHistory(filterHistoryForChannel(channelId, messages));
    historyCacheRef.current.set(channelId, {
      messages: channelMessages,
      hasOlderMessages: nextHasOlderMessages,
      cachedAt: Date.now(),
    });
    compactChannelHistoryCacheInPlace(historyCacheRef.current);
    if (historyCacheIsShown(channelId)) bumpHistoryCacheRevision();
    if (summarize) syncChannelSummaryFromHistory(channelId, channelMessages);
    scheduleProductTailCachePersist(channelId);
  }, [bumpHistoryCacheRevision, historyCacheIsShown, scheduleProductTailCachePersist, syncChannelSummaryFromHistory]);

  const commitChannelHistory = useCallback((
    channelId: string,
    messages: ChannelMessage[],
    nextHasOlderMessages: boolean,
    summarize = true,
  ) => {
    const channelMessages = sortChannelHistory(filterHistoryForChannel(channelId, messages));
    // A later empty refresh must not replace a focus page that already
    // landed. Click-delayed effect work used to win this race and paint
    // "No messages yet." after user_focus_channel had already answered.
    // Focus stamps the target ref before its page arrives; retained rows
    // still belong to the previous Channel until they are actually replaced.
    if (
      channelMessages.length === 0 &&
      historyRef.current.length > 0 &&
      historyRef.current.every((entry) => entry.channelId === channelId) &&
      selectedChannelIdRef.current === channelId &&
      historyChannelIdRef.current === channelId
    ) {
      return historyRef.current;
    }
    rememberChannelHistory(channelId, channelMessages, nextHasOlderMessages, summarize);
    if (
      selectedChannelIdRef.current !== channelId ||
      historyChannelIdRef.current !== channelId
    ) {
      return channelMessages;
    }
    // A refresh that converges on the identical window must not visibly
    // re-render the timeline. Identical means every message says the same: a
    // reaction, an answered card or a thread's replies change no id or marker.
    if (
      sameValue(historyRef.current, channelMessages) &&
      hasOlderMessagesRef.current === nextHasOlderMessages
    ) {
      return channelMessages;
    }
    historyRef.current = channelMessages;
    hasOlderMessagesRef.current = nextHasOlderMessages;
    setHistory(channelMessages);
    setHasOlderMessages(nextHasOlderMessages);
    return channelMessages;
  }, [rememberChannelHistory]);

  /** The window held for a Channel: its presented rows when selected, else its cache. */
  const heldChannelWindow = useCallback((channelId: string, absentHasOlder: boolean) => {
    if (selectedChannelIdRef.current === channelId && historyChannelIdRef.current === channelId &&
        historyRef.current.every((entry) => entry.channelId === channelId)) {
      return { messages: historyRef.current, hasOlder: hasOlderMessagesRef.current };
    }
    const cached = historyCacheRef.current.get(channelId);
    return { messages: cached?.messages || [], hasOlder: cached?.hasOlderMessages ?? absentHasOlder };
  }, []);

  const mergeAndRememberChannelHistory = useCallback((
    channelId: string,
    incoming: ChannelMessage[],
    nextHasOlderMessages?: boolean,
    summarize = true,
  ) => {
    const held = heldChannelWindow(channelId, true);
    return commitChannelHistory(
      channelId,
      mergeChannelHistory(channelId, held.messages, incoming),
      nextHasOlderMessages ?? held.hasOlder,
      summarize,
    );
  }, [commitChannelHistory, heldChannelWindow]);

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
    mergeAndRememberChannelHistory(channelId, incoming, nextHasOlderMessages || undefined, true);
    if (user?.id && selectedChannelIdRef.current === channelId) {
      if (historyChannelIdRef.current !== channelId) {
        historyChannelIdRef.current = channelId;
        const cached = historyCacheRef.current.get(channelId);
        if (cached) {
          historyRef.current = cached.messages;
          hasOlderMessagesRef.current = cached.hasOlderMessages;
          latestHistorySequenceRef.current = latestSequence(cached.messages);
          setHistory(cached.messages);
          setHasOlderMessages(cached.hasOlderMessages);
        }
      }
      setLoadingHistory(false);
      authorizeHistoryRender({
        userId: user.id,
        channelId,
        historyRevision: historyRevisionRef.current,
      });
    }
  };

  const updateChannelReadCounts = useCallback((
    updater: (current: Record<string, number>) => Record<string, number>
  ) => {
    if (!user?.id) return;
    setChannelReadCounts((current) => {
      const next = updater(current);
      if (next === current) return current;
      writeChannelReadCounts(user.id, next);
      return next;
    });
  }, [user?.id]);

  const updateChannelMentionClearedAt = useCallback((
    updater: (current: Record<string, number>) => Record<string, number>
  ) => {
    if (!user?.id) return;
    setChannelMentionClearedAt((current) => {
      const next = updater(current);
      if (next === current) return current;
      writeChannelMentionClearedAt(user.id, next);
      return next;
    });
  }, [user?.id]);

  const markChannelMentionsSeen = useCallback((channelId: string) => {
    const latestMentionAt = latestChannelMentionTimestampMs(channelId, eventsRef.current);
    if (latestMentionAt <= 0) return;
    // Keep clear timestamps ahead of slightly skewed server event clocks.
    const seenAt = Math.max(Date.now(), latestMentionAt);
    updateChannelMentionClearedAt((current) => {
      if ((current[channelId] || 0) >= latestMentionAt) return current;
      return {
        ...current,
        [channelId]: seenAt,
      };
    });
  }, [updateChannelMentionClearedAt]);

  const queueChannelTimelineScroll = useCallback((channelId: string) => {
    pendingChannelScrollRef.current = {
      channelId,
    };
    timelinePinnedToBottomRef.current = true;
    timelineScrollTopRef.current = 0;
    timelineBottomStickUntilRef.current = Date.now() + TIMELINE_BOTTOM_STICK_MS;
  }, []);

  // Hub read authority stays separate from the first-paint device mirror.
  // The hook coalesces viewport signals before they become mutations.
  const {
    markChannelResponded,
    markChannelReadToSequence,
    observeChannelReadSequence,
    readOnThisDevice,
    resetChannelReadSync,
  } = useChannelReadSync({
    accessTokenRef,
    userId: user?.id,
    channelsRef,
    selectedChannelIdRef,
    timelineActiveRef,
    viewRef,
    setChannels,
    updateChannelReadCounts,
    onReadStateAnswered: noteReadStateAnswered,
  });

  const selectedChannelIsReadableNow = useCallback((channelId: string) => (
    selectedChannelIdRef.current === channelId &&
    conversationViewOpen(viewRef.current) &&
    timelineActiveRef.current &&
    !document.hidden &&
    document.hasFocus()
  ), []);

  // Highest message sequence that has actually been rendered inside the
  // timeline viewport, per channel. Read state only ever advances to this
  // high-water mark: a focused-but-unscrolled channel no longer counts as
  // having read messages that stayed above or below the fold.
  const viewportExposureRef = useRef<Record<string, number>>({});

  const handleTimelineMessageExposed = useCallback((channelId: string, sequence: number) => {
    if (!Number.isFinite(sequence) || sequence <= 0) return;
    const seen = viewportExposureRef.current[channelId] || 0;
    if (sequence > seen) viewportExposureRef.current[channelId] = sequence;
    const highWater = viewportExposureRef.current[channelId];
    markChannelReadToSequence(channelId, highWater);
    if (
      selectedChannelIdRef.current === channelId &&
      highWater >= latestSequence(historyRef.current)
    ) {
      markChannelMentionsSeen(channelId);
    }
  }, [markChannelMentionsSeen, markChannelReadToSequence]);

  const markSelectedChannelReadNow = useCallback(() => {
    const channelId = selectedChannelIdRef.current;
    if (!channelId || !selectedChannelIsReadableNow(channelId)) return;
    const exposed = viewportExposureRef.current[channelId] || 0;
    if (exposed <= 0) return;
    markChannelReadToSequence(channelId, exposed);
    if (exposed >= latestSequence(historyRef.current)) {
      markChannelMentionsSeen(channelId);
    }
  }, [markChannelMentionsSeen, markChannelReadToSequence, selectedChannelIsReadableNow]);

  /** Merges a Hub page into the Channel's window; a page never shrinks it. */
  const applyChannelHistory = useCallback((
    channelId: string,
    messages: ChannelMessage[],
    nextHasOlderMessages: boolean,
  ) => {
    const held = heldChannelWindow(channelId, false);
    commitChannelHistory(
      channelId,
      mergeChannelHistory(channelId, held.messages, messages),
      // A sparse realtime/cache tail does not prove that this complete
      // history page has reached the beginning of the channel. Preserve
      // either source's older-page evidence so pagination can fill every
      // unseen middle range.
      held.hasOlder || nextHasOlderMessages,
    );
  }, [commitChannelHistory, heldChannelWindow]);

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

  const exactRouteHistoryId = routeInfo.view === "messages"
    ? exactChannelIdFromRouteKey(routeInfo.channelKey || "") || routeInfo.legacyChannelId
    : routeInfo.conversationKey;

  const selectedChannel = useMemo(
    () => channels.find(channel => channel.id === selectedChannelId) ?? null,
    [channels, selectedChannelId],
  );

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
    const hasChannel = channelsRef.current.some((item) => item.id === requestedLiveChannelId);
    const hasRows = Boolean(historyCacheRef.current.get(requestedLiveChannelId)?.messages.length) ||
      outgoingMessagesRef.current.some((item) => item.channelId === requestedLiveChannelId);
    if (!hasChannel || !hasRows) {
      requestLiveChannelSnapshot(requestedLiveChannelId);
    }
  }, [user?.id, requestedLiveChannelId, requestLiveChannelSnapshot]);
  const hasChannelRoute = Boolean(routeInfo.channelKey || routeInfo.legacyChannelId);
  const startupHistoryChannelId = exactRouteHistoryId || routeChannelId;
  const startupBackgroundReady = useStartupBackgroundReady(
    token && authenticatedUserId && routeInfo.view === "messages"
      ? hasChannelRoute
        ? JSON.stringify([authenticatedUserId, routeInfo.channelKey, routeInfo.legacyChannelId])
        : startupCatalogKey
      : null,
    hasChannelRoute
      ? Boolean(historyError || (historyRenderAuthority?.userId === authenticatedUserId &&
        historyRenderAuthority?.channelId === startupHistoryChannelId && !loadingHistory))
      : Boolean(mobileListFixture || spacesError ||
        (spacesAuthorityReady(spacesLoadedUserId, authenticatedUserId) && spaces.length === 0) ||
        (startupCatalogKey && settledStartupCatalogKey === startupCatalogKey)),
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

  useEffect(() => {
    desktopBridgeRef.current = desktopBridge;
  }, [desktopBridge]);

  useEffect(() => {
    const sync = () => { channelsRef.current = realtimeChannels.getSnapshot(); };
    sync();
    return realtimeChannels.subscribe(sync);
  }, [realtimeChannels]);

  useEffect(() => {
    spacesRef.current = spaces;
  }, [spaces]);

  useEffect(() => {
    routeSpaceIdRef.current = routeSpaceId;
  }, [routeSpaceId]);

  useEffect(() => {
    if (pendingExplicitSpaceId && routeSpaceId === pendingExplicitSpaceId) {
      setPendingExplicitSpaceId(null);
    }
  }, [pendingExplicitSpaceId, routeSpaceId]);

  useEffect(() => {
    setBrowserPath(currentBrowserLocation(pathname));
  }, [pathname]);

  useEffect(() => {
    const syncDetailsFromLocation = () => {
      setMobileChannelDetailsOpen(isMobileChannelDetailsLocation(window.location.hash));
    };
    const handlePopState = () => {
      setBrowserPath(currentBrowserLocation(pathname));
      setBrowserHash(window.location.hash);
      // Back and forward between pages restore the page the URL names.
      setSelectedPageId(pagesViewSelection(currentBrowserLocation()).pageId);
      // Summary / channel-info is a hash + history-state overlay on the same
      // channel route. Swipe-back must close it here; the pathname did not change.
      syncDetailsFromLocation();
    };
    const handleHashChange = () => {
      setBrowserHash(window.location.hash);
      syncDetailsFromLocation();
    };
    setBrowserHash(window.location.hash);
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("hashchange", handleHashChange);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, [pathname]);

  useEffect(() => {
    const markInactive = () => {
      timelineActiveRef.current = false;
      const scrollContainer = timelineScrollRef.current;
      if (!scrollContainer) return;
      timelinePinnedToBottomRef.current = isTimelineNearBottom(scrollContainer);
      timelineScrollTopRef.current = scrollContainer.scrollTop;
    };
    const markActive = () => {
      timelineActiveRef.current = true;
      markSelectedChannelReadNow();
      if (timelinePinnedToBottomRef.current) {
        window.requestAnimationFrame(() => {
          scrollTimelineToBottom(timelineScrollRef.current, messagesEndRef.current);
          timelinePinnedToBottomRef.current = true;
        });
      }
    };
    const handleVisibilityChange = () => {
      if (document.hidden) {
        markInactive();
      } else {
        markActive();
      }
    };

    window.addEventListener("blur", markInactive);
    window.addEventListener("focus", markActive);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.removeEventListener("blur", markInactive);
      window.removeEventListener("focus", markActive);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [markSelectedChannelReadNow]);

  useEffect(() => {
    if (isExtensionCompanion()) {
      isMobileViewportRef.current = false;
      return;
    }
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => {
      isMobileViewportRef.current = query.matches;
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  /* working workspace: seed instantly from the localStorage mirror, then
     reconcile from the cloud (authoritative, cross-device). */
  const workingSpaceQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain(
      { userId: user?.id ?? "anonymous" }, "working-space",
    ),
    queryFn: ({ signal }) => fetchWorkingSpace(token!, signal),
    enabled: Boolean(token && user?.id),
    staleTime: 30_000,
  });
  useEffect(() => {
    if (!user?.id) return;
    const cached = readWorkingSpaceCache(user.id);
    if (cached) {
      setWorkingSpaceId(cached);
      persistedWorkingSpaceRef.current = cached;
    }
    if (workingSpaceQuery.data) {
      setWorkingSpaceId(workingSpaceQuery.data);
      persistedWorkingSpaceRef.current = workingSpaceQuery.data;
      writeWorkingSpaceCache(user.id, workingSpaceQuery.data);
    }
    if (workingSpaceQuery.isFetched) setWorkingSpaceLoaded(true);
  }, [user?.id, workingSpaceQuery.data, workingSpaceQuery.isFetched]);

  useEffect(() => {
    setView(routeInfo.view);
  }, [routeInfo.view]);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    selectedChannelIdRef.current = selectedChannelId;
  }, [selectedChannelId]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    hasOlderMessagesRef.current = hasOlderMessages;
  }, [hasOlderMessages]);

  useEffect(() => {
    eventsRef.current = events;
  }, [events]);

  useEffect(() => {
    accessTokenRef.current = token;
  }, [token]);

  useLayoutEffect(() => {
    // The previous channel's landing must not keep watching a container that
    // now holds another conversation.
    timelineBottomStickCleanupRef.current?.();
    if (!selectedChannelId) {
      pendingChannelScrollRef.current = null;
      // Drop in-app evidence jumps when the conversation is closed so a later
      // open of the same channel is not stolen by a stale follow-up target.
      pendingMessageJumpRef.current = null;
      return;
    }

    queueChannelTimelineScroll(selectedChannelId);
    previousTimelineLengthRef.current = 0;
  }, [queueChannelTimelineScroll, selectedChannelId, pendingMessageJumpRef]);

  useEffect(() => () => timelineBottomStickCleanupRef.current?.(), []);

  // History is user-scoped. Only wipe the in-memory timeline when the signed-in
  // human changes — never on a same-user token refresh.
  useEffect(() => {
    clearChannelHistory();
  }, [clearChannelHistory, user?.id]);

  const flushComposerDrafts = useCallback(() => {
    if (draftPersistTimerRef.current !== null) {
      clearTimeout(draftPersistTimerRef.current);
      draftPersistTimerRef.current = null;
    }
    if (draftChannelIdRef.current) {
      writeChannelComposerDraft(channelComposerDraftsRef.current, draftChannelIdRef.current, {
        text: draftRef.current,
        workspaceTarget: draftWorkspaceTargetValueRef.current,
        attachments: draftAttachmentsRef.current,
      });
    }
    persistChannelComposerDrafts(channelComposerDraftsRef.current, draftUserIdRef.current);
  }, []);

  const schedulePersistComposerDrafts = useCallback(() => {
    if (draftPersistTimerRef.current !== null) clearTimeout(draftPersistTimerRef.current);
    draftPersistTimerRef.current = setTimeout(() => {
      draftPersistTimerRef.current = null;
      persistChannelComposerDrafts(channelComposerDraftsRef.current, draftUserIdRef.current);
    }, 250);
  }, []);

  // Account-scoped draft hydration: restore session-saved text drafts on mount/reload
  // and clear in-memory drafts if the signed-in account changes.
  useEffect(() => {
    const nextUserId = user?.id ?? null;
    const previousUserId = draftUserIdRef.current;
    if (previousUserId && previousUserId !== nextUserId) {
      channelComposerDraftsRef.current.clear();
      draftWorkspaceTargetValueRef.current = null;
      draftAttachmentsRef.current = [];
      seedComposerDraftText("");
      setDraftWorkspaceTarget(null);
      setDraftAttachments([]);
      setMentionInsertRequest(null);
      setComposerAutoFocusRequest(null);
      // A passage waiting for a discussion's first message was the previous account's to send.
      setDiscussionQuotes(new Map());
    }
    draftUserIdRef.current = nextUserId;
    if (!nextUserId) return;
    hydrateChannelComposerDrafts(channelComposerDraftsRef.current, nextUserId);
    const activeChannelId = draftChannelIdRef.current;
    if (
      activeChannelId &&
      draftRef.current.length === 0 &&
      draftWorkspaceTargetValueRef.current === null &&
      draftAttachmentsRef.current.length === 0
    ) {
      const restored = readChannelComposerDraft(channelComposerDraftsRef.current, activeChannelId);
      if (restored.text.length > 0 || restored.workspaceTarget !== null) {
        draftWorkspaceTargetValueRef.current = restored.workspaceTarget;
        seedComposerDraftText(restored.text);
        setDraftWorkspaceTarget(restored.workspaceTarget);
      }
    }
  }, [seedComposerDraftText, user?.id]);

  // Flush the latest keystroke to sessionStorage before pagehide/hide so reloads keep unsent drafts.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushComposerDrafts();
    };
    window.addEventListener("pagehide", flushComposerDrafts);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flushComposerDrafts);
      document.removeEventListener("visibilitychange", onVisibility);
      flushComposerDrafts();
    };
  }, [flushComposerDrafts]);

  // Quietly refresh deployed Web builds while the tab rests in the background with nothing unsafe in flight.
  useEffect(() => startWebBuildMonitor({
    canReloadQuietly: () =>
      outgoingMessagesRef.current.length === 0 &&
      draftAttachmentsRef.current.length === 0 &&
      !hasChannelComposerAttachments(channelComposerDraftsRef.current) &&
      selectedPageIdRef.current !== NEW_PAGE_ID,
    onBeforeReload: flushComposerDrafts,
  }), [flushComposerDrafts]);

  useEffect(() => {
    const previousChannelId = draftChannelIdRef.current;
    if (previousChannelId && previousChannelId !== selectedChannelId) {
      writeChannelComposerDraft(channelComposerDraftsRef.current, previousChannelId, {
        text: draftRef.current,
        workspaceTarget: draftWorkspaceTargetValueRef.current,
        attachments: draftAttachmentsRef.current,
      });
      persistChannelComposerDrafts(channelComposerDraftsRef.current, draftUserIdRef.current);
    }

    draftChannelIdRef.current = selectedChannelId;
    const restored = readChannelComposerDraft(channelComposerDraftsRef.current, selectedChannelId);
    draftWorkspaceTargetValueRef.current = restored.workspaceTarget;
    draftAttachmentsRef.current = restored.attachments;
    replyTargetRef.current = null;
    replyTargetHistoryRevisionRef.current = -1;
    seedComposerDraftText(restored.text);
    setDraftWorkspaceTarget(restored.workspaceTarget);
    setDraftAttachments(restored.attachments);
    // Reply targets and one-shot composer requests are channel-scoped UI state,
    // never carried across a channel switch.
    setReplyTarget(null);
    setMentionInsertRequest((current) => (current && current.channelId !== selectedChannelId ? null : current));
    setComposerAutoFocusRequest((current) => (current && current.scope && current.scope !== selectedChannelId ? null : current));
  }, [seedComposerDraftText, selectedChannelId]);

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
    const rowChannelId = (target: EventTarget | null) => target instanceof Element
      ? target.closest("[data-channel-row-id]")?.getAttribute("data-channel-row-id") || ""
      : "";
    const onPointerOver = (event: PointerEvent) => {
      clearTimeout(dwell);
      const channelId = rowChannelId(event.target);
      if (!channelId) return;
      if (event.pointerType !== "mouse") {
        preloadChannelHistory(channelId);
        return;
      }
      dwell = setTimeout(() => preloadChannelHistory(channelId), CHANNEL_ROW_INTENT_DWELL_MS);
    };
    const onPointerDown = (event: PointerEvent) => {
      const channelId = rowChannelId(event.target);
      if (channelId) preloadChannelHistory(channelId);
    };
    document.addEventListener("pointerover", onPointerOver);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      clearTimeout(dwell);
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [preloadChannelHistory]);

  useEffect(() => {
    const preload = historyPreloadRef.current;
    return () => preload.clear();
  }, []);

  useChannelHistoryWarmup({
    token,
    ready: Boolean(authenticatedUserId && startupBackgroundReady),
    spaceId: resolvedSpaceId,
    channels,
    selectedChannelId,
    selectedChannelIdRef,
    historyCacheRef,
    socketGeneration: connectedSocketGeneration,
    socketLive: relaySocketLive,
    historyTailContiguous,
    beginHistoryTailRead,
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
  }, [authenticatedUserId, clearChannels, resetChannelReadSync, realtimeAgents]);

  /* A deleted Channel leaves every place that still holds it: the list, its
     history, and the address. An address left naming it kept the reader on a
     Channel that no longer exists, so the deletion read as having failed. */
  const forgetDeletedChannel = useCallback((channelId: string, { broadcast = true } = {}) => {
    const spaceId = channelsRef.current.find((channel) => channel.id === channelId)?.spaceId;
    invalidateAgentTraceChannels([channelId], "close");
    historyCacheRef.current.delete(channelId);
    historyTailBaseGenerationRef.current.delete(channelId);
    purgeProductTailCacheChannel(channelId);
    if (broadcast) broadcastChannelDelete(channelId);
    setOutgoingMessages((current) => current.filter((item) => item.channelId !== channelId));
    setChannels((current) => current.filter((channel) => channel.id !== channelId));
    window.dispatchEvent(new CustomEvent("xmatrix:channel-catalog-change", {
      detail: { kind: "structure" },
    }));
    if (selectedChannelIdRef.current === channelId) {
      historyChannelIdRef.current = null;
      historyRef.current = [];
      hasOlderMessagesRef.current = false;
      setHistory([]);
      setHasOlderMessages(false);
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
  }, [broadcastChannelDelete, historyTailBaseGenerationRef, invalidateAgentTraceChannels, purgeProductTailCacheChannel, setChannels]);

  applyRemoteDeleteRef.current = (channelId) => forgetDeletedChannel(channelId, { broadcast: false });

  const humanHistoryFallback = useHumanFocusHistoryHttpFallback({ token, selectedChannelIdRef, historyChannelIdRef, channelsRef, applyHistory: (channelId, messages, hasOlderMessages) => applyChannelHistory(channelId, messages, hasOlderMessages), recordTailBase: recordHistoryTailBase, authorizeOnlineHistory: (channelId) => { if (user?.id) authorizeHistoryRender({ userId: user.id, channelId, historyRevision: historyRevisionRef.current }); }, onChannelNotFound: forgetDeletedChannel, setHistoryError, setLoadingHistory });

  useEffect(() => {
    if (!hasToken || !user) return;
    const userId = user.id;

    // Survives a token renewal re-running this effect, so a renewed token the Hub
    // still refuses backs off too; only an accepted connect resets it.
    const reconnectAttempt = relayReconnectAttemptRef;
    let connectedBefore = false;

    function relayUrl() {
      const hubUrl = normalizeHubUrl(
        process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL
      );
      return admittedHumanSocketUrl(hubUrl, userId);
    }

    /**
     * The Hub refused this token. It holds the socket open before closing it, to
     * slow clients that only redial on close; this one renews the token now.
     */
    function refuseSocket() {
      if (!connection.current) return;
      window.dispatchEvent(new Event(AUTH_TOKEN_REJECTED_EVENT));
      connection.backOff();
    }

    const refreshEndedWaits = (held: LiveChannel | undefined, presence: ChannelPresence | undefined) => {
      if (!held || !presence || !agentPresenceEndsWaits(held.presence, presence)) return;
      void queryClient.invalidateQueries({ exact: true,
        queryKey: xmatrixQueryKeys.channelCatalogCounts({ userId, spaceId: held.spaceId }) });
      void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.channels({ userId, spaceId: held.spaceId }),
        predicate: query => query.queryKey[5] === "catalog" && query.queryKey[7] === "unread" });
    };
    const receiveInstanceRecords = (records: readonly InstanceRecord[], channelId?: string) => {
      const before = new Map(records.map(record => [record.channelId, realtimeChannels.get(record.channelId)]));
      realtimeChannels.instances.receive(records, channelId);
      for (const [id, held] of before) refreshEndedWaits(held, realtimeChannels.get(id)?.presence);
    };

    const repairPresenceConflict = createChannelPresenceRepair(channelId => {
      const channel = realtimeChannels.get(channelId);
      if (!channel) return;
      window.dispatchEvent(new CustomEvent("xmatrix:channel-catalog-change", {
        detail: { kind: "presence", spaceId: channel.spaceId, channelId: channel.id },
      }));
    });

    /* A busy page can take the Channel that places a joining Instance in the
       next flush window rather than its card's: it is read again only if that
       Channel has not come by then. */
    const repairUnplacedPresence = (error: unknown) => {
      if (!(error instanceof ChannelPresenceConflict) || !error.instanceId) {
        repairPresenceConflict(error);
        return;
      }
      const { channelId, instanceId } = error;
      window.setTimeout(() => {
        if (!realtimeChannels.get(channelId)?.presence?.instances.has(presenceInstanceId(instanceId))) repairPresenceConflict(error);
      }, UNPLACED_PRESENCE_GRACE_MS);
    };

    // Presence and activity from many working Agents land as one commit per
    // flush window instead of one per frame (realtime-frame-batcher.ts).
    let routedBatch: ReturnType<typeof createChannelPresenceBatch> | undefined;
    const relayFrames = createRealtimeFrameBatcher<ChannelSnapshotFrame>({
      batchKey: humanFrameBatchKey,
      apply: (frames) => {
        let channelBatch: ReturnType<typeof createChannelPresenceBatch> | null = null;
        let agents: SerializedAgent[] = [];
        let presence: SerializedAgent[] = [];
        const events: ObservabilityEvent[] = [];
        const channels = () => {
          if (channelBatch) return channelBatch;
          const previous = routedBatch;
          routedBatch = undefined;
          const current = realtimeChannels.getSnapshot();
          return channelBatch = createChannelPresenceBatch(current, previous?.takeRouting(current));
        };
        /* Reports of an Instance its Channel does not hold yet. An Instance
           that joins is reported by its card just ahead of the Channel that
           now holds it, so a report waits for the rest of its batch; only one
           that still has no place after it makes the Channel be read again. */
        let unplaced: SerializedAgent[] = [];
        const flushPresence = () => {
          const incoming = presence;
          presence = [];
          for (const agent of incoming) {
            try { channels().applyPresence([agent]); }
            catch (error) {
              if (error instanceof ChannelPresenceConflict) unplaced.push(agent);
              else repairPresenceConflict(error);
            }
          }
        };
        const placeUnplaced = (last: boolean) => {
          const waiting = unplaced;
          unplaced = [];
          for (const agent of waiting) {
            try { channels().applyPresence([agent]); }
            catch (error) {
              if (last) repairUnplacedPresence(error);
              else unplaced.push(agent);
            }
          }
        };
        const flushState = (kind: "live" | "catalog" = "live") => {
          flushPresence();
          const incomingAgents = agents;
          agents = [];
          if (incomingAgents.length) realtimeAgents.receive(incomingAgents);
          const completed = channelBatch;
          channelBatch = null;
          if (completed) {
            const liveUpdates = kind === "live" ? completed.getLiveUpdates() : undefined;
            if (liveUpdates) realtimeChannels.receive(liveUpdates, completed.acceptLiveSnapshot);
            else realtimeChannels.commit(completed.getCommit(), kind);
            routedBatch = completed;
          }
        };
        for (const frame of frames) {
          try {
            if (frame.type === "presence" || frame.type === "enhanced_presence" || frame.type === "presence_digest") {
              const incoming = (frame.type === "presence_digest" ? frame.agents : [frame.agent])
                .filter(agent => typeof agent?.id === "string" && agent.id.length > 0);
              agents.push(...incoming);
              // Legacy cards cannot overwrite or repair the modern Instance table.
              presence.push(...incoming.filter(agent => !(agent.instances ?? []).some(instance =>
                instance.channelId && realtimeChannels.instances.hasChannel(instance.channelId))));
            } else if (frame.type === "channel_updated") {
              flushPresence();
              let presenceOnly = false;
              const { previous, updated } = channels().applyChannel(frame.channel, (previous, updated) => {
                const catalogPrevious = realtimeChannels.getCatalog(frame.channel.id);
                presenceOnly = Boolean(previous && sameChannelCatalogState(previous, updated) &&
                  (!catalogPrevious || sameChannelCatalogState(catalogPrevious, updated)));
                if (!presenceOnly) invalidateAgentTraceChannels([frame.channel.id], "reload");
                if (previous && (previous.mode !== updated.mode || previous.spaceId !== updated.spaceId)) {
                  clearChannelHistory(frame.channel.id);
                }
              });
              // Roster/access/catalog transitions publish before their side
              // effects. Ordinary state pairs share one collection publication.
              // An unloaded snapshot hydrates its live key, never the catalog.
              placeUnplaced(false);
              if (previous && !presenceOnly) flushState("catalog");
              if (previous && (previous.spaceId !== updated.spaceId || previous.name !== updated.name ||
                  previous.mode !== updated.mode || previous.metadata?.kind !== updated.metadata?.kind)) {
                window.dispatchEvent(new CustomEvent("xmatrix:channel-catalog-change", {
                  detail: { kind: "structure", spaceId: updated.spaceId },
                }));
              }
            } else {
              // Every message, lifecycle note, history and access/control frame
              // observes the preceding reports, including channelsRef readers.
              flushState();
              if (frame.type === "observable_event" && !isLlmTraceEvent(frame.event)) events.push(frame.event);
              handleRelayMessage(frame);
            }
          } catch (error) {
            repairPresenceConflict(error);
            // One bad frame must not drop the rest of its batch.
          }
        }
        flushPresence();
        placeUnplaced(true);
        flushState();
        if (events.length) setEvents(current => mergeObservabilityEvents(current, events, TRACE_EVENT_LIMIT));
      },
    });

    function handleRelayMessage(message: ChannelSnapshotFrame) {
      switch (message.type) {
        case "instance_activity":
          realtimeChannels.instances.receiveActivity(message.activities);
          break;
        case "instance_records":
          receiveInstanceRecords(message.records);
          break;
        case "error":
          if (message.requestId === "web-subscribe" && !relayPushConnectedRef.current &&
              message.failure?.code === HUMAN_AUTH_INVALID_FAILURE_CODE) {
            refuseSocket();
            break;
          }
          humanHistoryFallback.recoverFromSocketError(message.requestId, message.message);
          break;
        case "human_connected":
          {
            setAgentTraceReplicas((current) =>
              purgeThirdPartyAgentTraceReplicas(current, userId)
            );
            const currentTarget = agentTraceTargetRef.current;
            if (currentTarget && currentTarget.ownerUserId !== userId) {
              cancelAgentTraceHistoryBootstrap();
              setAgentTraceHistoryPanelState(null);
              setAgentTraceHistoryBootstrapRevision((current) => current + 1);
            }
          }
          relayPushConnectedRef.current = true;
          setHumanPushConnected(true);
          setConnectedSocketGeneration(relaySocketGenerationRef.current);
          connection.markHealthy();
          if (connectedBefore) {
            // Frames pushed while the socket was down are gone, and polling
            // stays off while it is up: read what they would have changed.
            const identity = { userId };
            void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.spaces(identity) });
            void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "workspace-projects") });
            void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain(identity, "workspace-events") });
            invalidateWorkspaceResources(queryClient);
            void queryClient.invalidateQueries({ queryKey: ["agent-launches"] });
          }
          void reconcileInstances();
          connectedBefore = true;
          reconcileUnconfirmedOnReconnectRef.current?.();
          sendHumanChannelFocus({
            channelId: conversationViewOpen(viewRef.current) ? selectedChannelIdRef.current : null,
            socket: connection.current,
            connected: true,
            selectedChannelIdRef,
            historyChannelIdRef,
            lastHumanFocusRequestRef,
          });
          window.dispatchEvent(new CustomEvent("xmatrix:channel-catalog-change", {
            detail: { kind: "reconnect" },
          }));
          break;
        case "space_channel_catalog_changed":
          window.dispatchEvent(new CustomEvent("xmatrix:channel-catalog-change", {
            detail: {
              kind: "revision",
              spaceId: message.spaceId,
              revision: message.revision,
            },
          }));
          break;
        case "workspace_resource_changed":
          window.dispatchEvent(new CustomEvent("xmatrix:workspace-resource-changed", {
            detail: {
              spaceId: message.spaceId,
              resource: message.resource,
              revision: message.revision,
              ...(message.channelId ? { channelId: message.channelId } : {}),
            },
          }));
          break;
        case "observable_event":
          // Trace history is read directly from the exact Agent host only
          // when its detail is opened. Never turn a realtime relay event into
          // an alternate trace source.
          if (message.event.type === "channel_attention_updated" && message.event.channelId) {
            const attention = attentionSummaryFromEvent(message.event);
            const readSequence = channelReadSequenceFromEvent(message.event);
            if (readSequence !== undefined) {
              channelReadStateUserIdRef.current = userId;
              observeChannelReadSequence(message.event.channelId, readSequence);
            }
            if (attention || readSequence !== undefined) {
              viewerReadsOf(userId).answered(message.event.channelId);
              setChannels((current) => updateChannelReadState(
                current,
                message.event.channelId!,
                { attention, readSequence }
              ));
              // The sidebar badges the paged catalog, which this event would
              // otherwise never reach: reading on another device has to put
              // this one's badge out too.
              if (userId) {
                applyChannelReadStateToCatalog({
                  client: queryClient,
                  prefix: xmatrixQueryKeys.all({ userId }),
                  readStates: new Map([[message.event.channelId, { attention, readSequence }]]),
                });
              }
            }
          }
          // Another member's cursor moved: mention read state at the `@`
          // updates in place, without refetching the channel.
          if (message.event.type === "channel_member_read_updated") {
            setChannels((current) => applyMemberReadEvent(current, message.event));
          }
          // A launch, stop, continuation, execution or launch choice moved: the
          // chips of the messages shown re-read their records. Nothing polls.
          if (message.event.type === "channel_invocations_changed" && message.event.channelId) {
            void queryClient.invalidateQueries({ queryKey: ["agent-launches", message.event.channelId] });
          }
          // An Instance went to rest, woke, waits for its machine or was
          // stopped: the push carries how the Channel's Agents now stand, and
          // they are merged in place. Only an older Hub's empty push leaves the
          // Channel to be read again.
          if (message.event.type === "presence_updated" && message.event.channelId) {
            const channelId = message.event.channelId;
            const records = message.event.metadata?.instanceRecords;
            if (Array.isArray(records)) {
              receiveInstanceRecords(records, channelId);
              break;
            }
            if (realtimeChannels.instances.hasChannel(channelId)) break;
            const agents = message.event.metadata?.presenceCoverage === "agents"
              ? decodeChannelAgentPresence(channelId, message.event.metadata.memberPresence) : undefined;
            if (agents) {
              const held = channelsRef.current.find((channel) => channel.id === channelId);
              setChannels((current) => channelsWithAgentPresence(current, channelId, agents));
              refreshEndedWaits(held, agents);
            } else {
              const spaceId = channelsRef.current.find((channel) => channel.id === channelId)?.spaceId;
              if (spaceId) window.dispatchEvent(new CustomEvent("xmatrix:channel-catalog-change", {
                detail: { kind: "presence", spaceId, channelId },
              }));
            }
          }
          // The Hub recorded what a message's command came to: its chip answers now.
          if (message.event.type === "channel_message_interactions_updated" && message.event.channelId) {
            const channelId = message.event.channelId;
            const answered = commandResultHistoryMessage(
              heldChannelWindow(channelId, false).messages, message.event.metadata);
            if (answered) mergeAndRememberChannelHistory(channelId, [answered], undefined, false);
          }
          if (message.event.type === "agent_disconnected") {
            const instanceId = message.event.metadata?.instanceId;
            // Whether it rests arrives with the push its daemon's exit report makes.
            setChannels((current) => channelsAfterAgentInstanceOffline(current, {
              channelId: message.event.channelId,
              agentId: message.event.agentId,
              instanceId: typeof instanceId === "string" ? instanceId : undefined,
            }));
          }
          break;
        case "agent_lifecycle":
          if (message.status === "offline") {
            setChannels((current) => channelsAfterAgentInstanceOffline(current, message));
          }
          break;
        case "channel_list":
          channelReadStateUserIdRef.current = userId;
          reconcileAgentTraceChannelAccess(message.channels, { revalidateAll: true });
          // The reader's own list: each Channel in it comes with their read state.
          setChannels((current) => {
            const reads = viewerReadsOf(userId);
            const merged = mergeChannelListSnapshot(current, message.channels);
            const settled = merged.map((channel) => reads.settle(channel));
            return settled.some((channel, index) => channel !== merged[index]) ? sortChannels(settled) : merged;
          });
          // Intentionally do NOT clear the workspace `error` here: a channel_list
          // push only restores channels, not spaces/projects. Clearing the error
          // would let the refresh guard re-suppress background polling (relay push
          // connected) and leave spaces/projects stuck empty. The guard change in
          // the workspace refresh keeps polling alive while error is sticky, so the
          // full workspace self-heals and clears the error only on a complete load.
          break;
        case "space_created":
          setSpaces((current) => replaceSpace(current, message.space));
          break;
        case "space_updated":
        case "space_member_upserted":
        case "space_member_removed": {
          // A cached candidate list must follow current Space membership too.
          if (message.type !== "space_updated") void queryClient.resetQueries({
            queryKey: xmatrixQueryKeys.domain({ userId }, "space-launch-targets", [message.space.id]), exact: true });
          const affectedChannelIds = channelsRef.current
            .filter((channel) => channel.spaceId === message.space.id)
            .map((channel) => channel.id);
          const retainsAccess =
            message.space.ownerId === userId ||
            message.space.members.some((member) => member.userId === userId);
          invalidateAgentTraceChannels(
            affectedChannelIds,
            retainsAccess ? "reload" : "close"
          );
          if (agentTraceTargetRef.current && !agentTraceTargetRef.current.channelId) {
            cancelAgentTraceHistoryBootstrap();
            setAgentTraceHistoryPanelState(null);
            if (retainsAccess) {
              setAgentTraceHistoryBootstrapRevision((current) => current + 1);
            } else {
              setAgentTraceTarget(null);
            }
          }
          setSpaces((current) => replaceSpace(current, message.space));
          break;
        }
        case "space_deleted": {
          const affectedChannelIds = channelsRef.current
            .filter((channel) => channel.spaceId === message.spaceId)
            .map((channel) => channel.id);
          invalidateAgentTraceChannels(affectedChannelIds, "close");
          setSpaces((current) => current.filter((space) => space.id !== message.spaceId));
          break;
        }
        case "agent_list":
          realtimeAgents.set(message.agents);
          setAgentsError(null);
          break;
        case "browser_read_requested":
          // The extension's side panel reads the page; any other client of the person leaves it.
          forwardEmbedBrowserRead({ requestId: message.requestId, channelId: message.channelId,
            target: message.target, agentName: message.agentName });
          break;
        case "registration_quota":
          realtimeChannels.instances.receiveQuota(message.registration, message.usage);
          setChannels((current) => patchChannelsRegistrationQuota(current, message.registration, message.usage));
          // The Agents page shows the same reading: read its catalog again.
          // That read asks no provider; only opening the page does.
          void queryClient.invalidateQueries({
            queryKey: xmatrixQueryKeys.domain({ userId }, "agent-registration-catalog") });
          break;
        case "channel_created":
          setChannels((current) => replaceChannel(current, message.channel));
          window.dispatchEvent(new CustomEvent("xmatrix:channel-catalog-change", {
            detail: { kind: "structure", spaceId: message.channel.spaceId },
          }));
          break;
        case "app_connector_result_channels": {
          setChannels((current) =>
            message.channels.reduce<readonly ChannelSnapshot[]>(
              (nextChannels, resultChannel) => replaceChannel(nextChannels, resultChannel),
              current,
            ),
          );
          // Result-channel events are broadcast to every authorized Human in
          // the source Channel. Only the browser that originated this exact
          // committed message should preserve send-time auto-navigation.
          if (!outboundClientIdsByMessageIdRef.current.has(message.sourceMessageId)) {
            break;
          }
          const targetThread =
            message.channels.find((resultChannel) => isThreadChannel(resultChannel)) ||
            message.channels[0];
          if (targetThread) {
            const nextPath = channelAppPath(targetThread, spacesRef.current);
            setView("messages");
            setSelectedChannelId(targetThread.id);
            pushBrowserPath(nextPath);
            setBrowserPath(nextPath);
          }
          break;
        }
        case "channel_deleted":
          forgetDeletedChannel(message.channelId);
          break;
        case "channel_topic_updated":
          setChannels((current) =>
            sortChannels(
              current.map((channel) =>
                channel.id === message.channelId
                  ? { ...channel, topic: message.topic, updatedAt: message.updatedAt }
                  : channel
              )
            )
          );
          window.dispatchEvent(new CustomEvent("xmatrix:channel-catalog-change", {
            detail: {
              kind: "structure",
              spaceId: channelsRef.current.find((channel) => channel.id === message.channelId)?.spaceId,
            },
          }));
          break;
        case "channel_history": {
          const requestedFocus = lastHumanFocusRequestRef.current;
          const isRequestedFocusPage = Boolean(
            requestedFocus &&
            requestedFocus.channelId === message.channelId &&
            requestedFocus.socket.readyState === WebSocket.OPEN
          );
          // A focus page can land before React commits the route. Keep it if
          // this is the channel we already asked for, even when the layout
          // effect has not yet copied the id into historyChannelIdRef.
          if (
            selectedChannelIdRef.current !== message.channelId &&
            !isRequestedFocusPage
          ) {
            break;
          }
          if (historyChannelIdRef.current !== message.channelId) {
            historyChannelIdRef.current = message.channelId;
          }
          const onlineMessages = filterHistoryForChannel(
            message.channelId,
            message.messages.filter(isValidChannelMessage),
          );
          if (humanHistoryFallback.recoverFromSocketPage({ channelId: message.channelId, hasMore: message.hasMore, receivedMessages: onlineMessages, rawMessageCount: message.messages.length })) break;
          applyChannelHistory(
            message.channelId,
            onlineMessages,
            message.hasMore,
          );
          recordHistoryTailBase(message.channelId);
          authorizeHistoryRender({
            userId,
            channelId: message.channelId,
            historyRevision: historyRevisionRef.current,
          });
          setHistoryError(null);
          setLoadingHistory(false);
          // Count the focus response only after validation and merge. A
          // sparse cache can paint a realtime tail, but it must never turn a
          // complete socket page into an acknowledged no-op.
          lastHumanHistoryResponseRef.current = {
            channelId: message.channelId,
            receivedAt: performance.now(),
          };
          break;
        }
        case "channel_message_received": {
          // The frame carries the message verbatim. Nothing is re-listed here:
          // a field this client forgets to copy is exactly how attachments and
          // rich metadata went missing from live delivery before.
          const entry = message.message;
          if (!isValidChannelMessage(entry)) {
            break;
          }
          // An Agent's answer to a program's request is posted as `norn-answer:<ref>:…` once the request has ended,
          // so the request it answers is read again now instead of on its next poll.
          const answeredRequest = /^norn-answer:([^:]+):/u.exec(entry.messageId)?.[1];
          if (answeredRequest) {
            void queryClient.invalidateQueries({ predicate: (query) =>
              query.queryKey.includes("norn-request") && query.queryKey.at(-1) === answeredRequest });
          }
          if (message.clientMessageId && isOwnChannelMessage(entry, userId)) {
            // The realtime event normally arrives before the POST response.
            // Reconcile here so the pending row is updated in place instead of
            // briefly rendering a second confirmed row with a different key.
            outboundClientIdsByMessageIdRef.current.set(entry.messageId, message.clientMessageId);
            setOutgoingMessages((current) =>
              current.filter((outgoing) => outgoing.clientMessageId !== message.clientMessageId)
            );
            broadcastOutgoingRemove(entry.channelId, message.clientMessageId);
            announceEmbedOutboxAck(message.clientMessageId);
          }
          const cached = historyCacheRef.current.get(entry.channelId);
          const selected = selectedChannelIdRef.current === entry.channelId &&
            historyChannelIdRef.current === entry.channelId;
          const currentMessages = selected ? historyRef.current : (cached?.messages || []);
          const alreadyCached = currentMessages.some(
            (cachedMessage) => cachedMessage.messageId === entry.messageId
          );
          // If this is our own outbound still in the local queue, bind its client id now so the
          // WS echo reuses the pending row key instead of mounting a second message and flashing.
          let claimedOutboundClientId: string | undefined;
          if (isOwnChannelMessage(entry, userId)) {
            claimedOutboundClientId = claimOutgoingClientIdForEntry(
              entry,
              outgoingMessagesRef.current,
              outboundClientIdsByMessageIdRef.current,
              outboundPreviewByClientIdRef.current
            );
            if (claimedOutboundClientId) {
              setOutgoingMessages((current) =>
                current.filter((item) => item.clientMessageId !== claimedOutboundClientId)
              );
              broadcastOutgoingRemove(entry.channelId, claimedOutboundClientId);
              announceEmbedOutboxAck(claimedOutboundClientId);
            }
          }
          const merged = mergeAndRememberChannelHistory(entry.channelId, [entry], undefined, false);
          if (message.notification?.attention) {
            viewerReadsOf(userId).answered(entry.channelId);
            setChannels((current) => updateChannelReadState(current, entry.channelId, {
              attention: message.notification!.attention,
              readSequence: undefined,
            }));
          }
          maybePushRecipientScopedNativeMessageNotification({
            entry,
            alreadyCached,
            notification: message.notification,
            userId,
            notifiedMessageIds: nativeNotifiedMessageIdsRef.current,
            bridge: desktopBridgeRef.current,
            channels: channelsRef.current,
            spaces: spacesRef.current,
            routeSpaceId: routeSpaceIdRef.current,
            markNotified: markNativeMessageNotified,
          });
          // An Agent's message that notified this person is the product having
          // done something for them, which is what the star ask counts.
          if (!alreadyCached && message.notification && entry.from.kind === "agent") noteAgentAnswered();
          if (selectedChannelIdRef.current === entry.channelId) {
            // Already visible as a pending row at the bottom — do not force a scroll jump.
            if (isOwnChannelMessage(entry, userId) && !claimedOutboundClientId) {
              queueChannelTimelineScroll(entry.channelId);
            }
          }
          /* The message's Channel moves in the list; no other Channel is
             touched or sorted again. The open conversation's readers hear it
             now. For any other, the rows that show it do, and the shell is
             told when the catalog window below reorders the list, instead of
             once per message (use-channel-catalog-paging.ts). */
          // An instruction to one Agent Instance neither previews nor needs reading, nor does the program or end
          // of a question an Agent asked with a command: its card is what a person reads.
          const instruction = isAgentInstruction(entry.metadata) || isNornAskProgramMessage(entry.messageId);
          const arrival = {
            entry,
            preview: instruction ? undefined : channelLastMessagePreviewFromEntry(entry),
            known: alreadyCached,
            historyCount: historyMessageCountEstimate(merged),
            activity: instruction || channelActivityOf(entry.metadata) !== undefined,
          };
          // No read of this reader's has brought the Channel yet: the one on
          // its way may be older than this message, which is applied to it then.
          const viewerReads = viewerReadsOf(userId);
          if (!viewerReads.has(entry.channelId)) viewerReads.hold(arrival);
          setChannels((current) => {
            const index = current.findIndex((channel) => channel.id === entry.channelId);
            if (index < 0) return current;
            const summarized = channelAfterMessage(current[index]!, arrival);
            // A replay says nothing new about its sender either.
            const next = alreadyCached ? summarized : patchChannelAgentPresenceFromMessage(summarized, entry);
            return next === current[index] ? current : placeChannel(current, index, next);
          }, selected ? "catalog" : "live");
          window.dispatchEvent(new CustomEvent("xmatrix:channel-catalog-change", {
            detail: {
              kind: "message",
              channelId: entry.channelId,
              spaceId: realtimeChannels.get(entry.channelId)?.spaceId,
              at: entry.sentAt,
            },
          }));
          break;
        }
        case "channel_message_updated": {
          if (!isValidChannelMessage(message.message)) {
            break;
          }
          if (replyTargetRef.current?.messageId === message.message.messageId) {
            clearReplyTarget();
          }
          if (message.message.deletedAt || message.message.recalledAt) {
            // Clearing a window and the shared revision both drop the reply being written. It answers another
            // message, which is still there, so it is kept and stamped with the new revision.
            const replyKept = replyTargetRef.current;
            clearChannelHistory(message.channelId);
            bumpHistoryRevision();
            if (replyKept) {
              replyTargetRef.current = replyKept;
              replyTargetHistoryRevisionRef.current = historyRevisionRef.current;
              setReplyTarget(replyKept);
            }
            window.dispatchEvent(new CustomEvent("xmatrix:channel-catalog-change", {
              detail: { kind: "content", channelId: message.channelId },
            }));
            break;
          }
          // An edit (a person's, or the Hub's to its own note) replaces the text
          // of the copy this reader holds; a message not held is read with its window.
          const cached = historyCacheRef.current.get(message.channelId);
          const selected = selectedChannelIdRef.current === message.channelId &&
            historyChannelIdRef.current === message.channelId;
          const edited = editedHistoryMessage(selected ? historyRef.current : (cached?.messages || []),
            message.message);
          if (edited) mergeAndRememberChannelHistory(message.channelId, [edited]);
          break;
        }
      }
    }

    const openHumanSocket = createHumanSocketOpener({
      shared: isSharedHumanSocketEnabled(isExtensionCompanion()),
      userId,
      focusChannelId: () => {
        if (selectedChannelIdRef.current) return selectedChannelIdRef.current;
        if (requestedLiveChannelIdRef.current) return requestedLiveChannelIdRef.current;
        const route = appRouteInfo(currentBrowserLocation());
        const raw = route.view === "messages"
          ? route.channelKey || route.legacyChannelId
          : route.conversationKey;
        return raw ? routeChannelTarget(raw)?.channelId ?? null : null;
      },
      clientRole: isExtensionInlinePopover() ? "inline" : isExtensionCompanion() ? "panel" : "app",
    });
    const connection = new ReconnectingSocket<HumanSocketTransport>({
      open: async () => openHumanSocket(relayUrl()),
      onOpen: (live) => {
        relaySocketRef.current = live;
        relayPushConnectedRef.current = false;
        live.send(JSON.stringify({
          type: "human_connect",
          token: tokenRef.current,
          requestId: "web-subscribe",
          // Presence for conversations not on screen may come as a once-a-second
          // digest, and a Channel snapshot may speak for its Agents alone.
          device: { ...browserDevicePresence(desktopBridgeRef.current),
            capabilities: [HUMAN_CLIENT_INSTANCE_RECORDS, HUMAN_CLIENT_PRESENCE_DIGEST, HUMAN_CLIENT_PRESENCE_COVERAGE,
              // Only the extension's side panel reads pages for the person's Agents (`xmatrix browse`).
              ...(isExtensionCompanion() ? [HUMAN_CLIENT_BROWSER_READ] : [])] },
        }));
      },
      onPacket: (_live, frames) => {
        for (const frame of frames) {
          try {
            const decoded = frame.kind === "json" ? frame.value : JSON.parse(String(frame.data)) as unknown;
            const catalogChanged = parseHumanChannelCatalogChangedMessage(decoded);
            const workspaceChanged = parseHumanWorkspaceResourceChangedMessage(decoded);
            const claimedType = decoded !== null && typeof decoded === "object" && !Array.isArray(decoded)
              ? (decoded as { type?: unknown }).type : undefined;
            if ((claimedType === "space_channel_catalog_changed" && !catalogChanged) ||
                (claimedType === "workspace_resource_changed" && !workspaceChanged)) continue;
            relayFrames.push(decodeChannelFrame(workspaceChanged ?? catalogChanged ?? decoded as HumanServerMessage));
          } catch (error) {
            repairPresenceConflict(error);
            // A malformed frame cannot discard good neighbors in its packet.
          }
        }
        // Transport already waited its one window. Apply now; message/history
        // and control frames still flush preceding state inside push().
        relayFrames.flush();
      },
      onDown: () => {
        relaySocketRef.current = null;
        relayPushConnectedRef.current = false;
        setHumanPushConnected(false);
        relaySocketGenerationRef.current += 1;
      },
      onClose: (event) => {
        // The renewed token reaches the next dial; the Hub decides when it is needed.
        if (event.code === HUMAN_AUTH_REQUIRED_CLOSE_CODE) window.dispatchEvent(new Event(AUTH_TOKEN_REJECTED_EVENT));
        return humanSocketCloseDecision(event.code);
      },
      onRetry: markHumanPushRetrying,
      heartbeat: {
        intervalMs: RELAY_PUSH_PING_INTERVAL_MS,
        timeoutMs: RELAY_PUSH_PONG_TIMEOUT_MS,
        ping: (live) => live.send(HUMAN_HEARTBEAT_PING),
      },
      attempts: reconnectAttempt,
    });
    humanConnectionRef.current = connection;
    relaySocketProbeRef.current = () => connection.probe();
    connection.start();
    return () => {
      connection.stop();
      if (humanConnectionRef.current === connection) humanConnectionRef.current = null;
      relayFrames.dispose();
      relayPushConnectedRef.current = false;
      relaySocketGenerationRef.current += 1;
      setHumanPushConnected(false);
      relaySocketProbeRef.current = null;
    };
  }, [
    viewerReadsOf,
    reconcileInstances,
    applyChannelHistory,
    heldChannelWindow,
    authorizeHistoryRender,
    bumpHistoryRevision,
    cancelAgentTraceHistoryBootstrap,
    clearReplyTarget,
    clearChannelHistory,
    invalidateAgentTraceChannels,
    forgetDeletedChannel,
    commitChannelHistory,
    mergeAndRememberChannelHistory,
    broadcastOutgoingRemove,
    observeChannelReadSequence,
    queueChannelTimelineScroll,
    recordHistoryTailBase,
    reconcileAgentTraceChannelAccess,
    humanHistoryFallback,
    relaySocketGenerationRef,
    historyTailBaseGenerationRef,
    queryClient,
    realtimeAgents,
    realtimeChannels,
    setChannels,
    hasToken,
    user, markNativeMessageNotified,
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
      invalidateWorkspaceResources(queryClient, detail);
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
  useEffect(() => {
    const focusedChannelId = conversationViewOpen(view) && !selectedChannelCreating ? selectedChannelId : null;
    const timer = window.setTimeout(() => {
      const socket = relaySocketRef.current;
      const lastRequest = lastHumanFocusRequestRef.current;
      if (lastRequest?.socket === socket && lastRequest.channelId === focusedChannelId) return;
      sendHumanChannelFocus({
        channelId: focusedChannelId,
        socket,
        connected: relayPushConnectedRef.current,
        selectedChannelIdRef,
        historyChannelIdRef,
        lastHumanFocusRequestRef,
      });
    }, HUMAN_FOCUS_STABILITY_MS);
    return () => window.clearTimeout(timer);
  }, [selectedChannelCreating, selectedChannelId, view]);

  const workspaceQueriesEnabled = Boolean(token && authenticatedUserId && !mobileListFixture);
  useQuery(spaceLaunchTargetsQuery(authenticatedUserId, token, resolvedSpaceId, workspaceQueriesEnabled));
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
    clearChannels,
    authenticatedUserId,
    setChannels,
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

  useEffect(() => {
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

    setSelectedChannelId((current) => selectedChannelIdAfterRouteChange({
      channels,
      current,
      routeChannelId,
      routeNamesChannel,
      routeSelectionChanged,
    }));
  }, [
    channels,
    routeChannelId,
    routeInfo.channelKey,
    routeInfo.conversationKey,
    routeInfo.legacyChannelId,
    routeInfo.view,
    routeSpaceId,
  ]);

  useEffect(() => {
    if (!user || channels.length === 0) return;
    if (channelReadStateUserIdRef.current !== user.id) return;

    for (const channel of channels) {
      if (channel.readSequence !== undefined) observeChannelReadSequence(channel.id, channel.readSequence);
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
  const historyRenderAuthorized = Boolean(
    mobileListFixture ||
    (historyRenderAuthority && user?.id && selectedChannelId &&
      historyRenderAuthority.userId === user.id &&
      historyRenderAuthority.channelId === selectedChannelId &&
      historyRenderAuthority.historyRevision === historyRevision)
  );

  const renderableHistory = historyRenderAuthorized ? history : EMPTY_CHANNEL_HISTORY;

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
    renderAuthority: HistoryRenderAuthority | null, markTailRead?: (channelId: string) => void) => {
    applyChannelHistory(channelId, messages, false);
    productTailCacheGapRef.current.delete(channelId);
    // A network-authoritative tail no longer needs its disk hydration stamp.
    productTailCacheHydratedStampsRef.current.delete(channelId);
    if (markTailRead) markTailRead(channelId);
    else recordHistoryTailBase(channelId);
    if (renderAuthority) authorizeHistoryRender(renderAuthority);
  }, [applyChannelHistory, authorizeHistoryRender, productTailCacheGapRef,
    productTailCacheHydratedStampsRef, recordHistoryTailBase]);

  // Whether the catalog knows the selected channel; the read below needs only
  // that, not every catalog update to the channel's row.
  const selectedChannelKnown = Boolean(selectedChannel);
  useLayoutEffect(() => {
    if (mobileListFixture && selectedChannelId) {
      const fixtureHistory = mobileListFixture.history[selectedChannelId];
      if (fixtureHistory) {
        historyChannelIdRef.current = selectedChannelId;
        historyRef.current = fixtureHistory;
        hasOlderMessagesRef.current = false;
        latestHistorySequenceRef.current = latestSequence(fixtureHistory);
        historyCacheRef.current.set(selectedChannelId, {
          messages: fixtureHistory,
          hasOlderMessages: false,
          cachedAt: Date.now(),
        });
        setHistory(fixtureHistory);
        setHistoryError(null);
        setHasOlderMessages(false);
        setLoadingHistory(false);
        return;
      }
    }

    if (!token || !selectedChannelId) {
      deactivateHistoryRenderAuthority();
      historyChannelIdRef.current = null;
      historyRef.current = [];
      hasOlderMessagesRef.current = false;
      latestHistorySequenceRef.current = 0;
      if (!token) {
        historyCacheRef.current.clear();
        historyRenderAuthoritiesRef.current.clear();
        historyTailBaseGenerationRef.current.clear();
        // The durable per-user store is NOT purged here: a transient token
        // refresh dip must not destroy restart bytes. Real sign-out clears it
        // in logout; user switches clear it on boot.
      }
      setHistory([]);
      setHistoryError(null);
      setHasOlderMessages(false);
      setLoadingHistory(false);
      return;
    }
    if (!selectedChannelKnown || selectedChannelCreating) {
      clearChannelHistory(selectedChannelId);
      setHistoryError(null);
      setLoadingHistory(false);
      return;
    }

    let cancelled = false;
    const accessToken = token;
    const channelId = selectedChannelId;
    const readStillCurrent = (): boolean =>
      !cancelled && historyRevisionRef.current === historyRevision &&
      selectedChannelIdRef.current === channelId;
    const renderAuthority: HistoryRenderAuthority | null = user?.id
      ? { userId: user.id, channelId, historyRevision }
      : null;
    const cachedHistory = historyCacheRef.current.get(channelId);
    // sendHumanChannelFocus stamps historyChannelIdRef before the socket
    // send, so "ref !== id" is no longer a reliable enter signal. Hydrate
    // from cache only when the presented rows are not already this channel —
    // otherwise a late setHistory([]) clobbers the socket page that just landed.
    const presentedBelongsToChannel = historyRef.current.length > 0 &&
      historyRef.current.every((entry) => entry.channelId === channelId);
    const enteringChannel = !presentedBelongsToChannel;
    if (historyChannelIdRef.current !== channelId) {
      historyChannelIdRef.current = channelId;
    }
    if (enteringChannel) {
      queueChannelTimelineScroll(channelId);
      const liveFocus = lastHumanFocusRequestRef.current;
      const liveResponse = lastHumanHistoryResponseRef.current;
      const waitingForFocusPage = Boolean(
        liveFocus &&
        liveFocus.channelId === channelId &&
        liveFocus.socket.readyState === WebSocket.OPEN &&
        (!liveResponse ||
          liveResponse.channelId !== channelId ||
          liveResponse.receivedAt < liveFocus.sentAt)
      );
      const initialMessages = cachedHistory?.messages || [];
      const initialHasOlderMessages = cachedHistory?.hasOlderMessages || false;
      if (initialMessages.length === 0 && waitingForFocusPage) {
        // A focus page is already in flight. Do not paint an empty window
        // that can flush after that page and look like "No messages yet."
        setLoadingHistory(true);
      } else {
        historyRef.current = initialMessages;
        hasOlderMessagesRef.current = initialHasOlderMessages;
        latestHistorySequenceRef.current = latestSequence(initialMessages);
        setHistory(initialMessages);
        setHasOlderMessages(initialHasOlderMessages);
        setHistoryError(null);
        setLoadingHistory(false);
        // Previously-opened channels keep an authenticated in-memory page. Authorize
        // it before the async refresh so reopen does not sit on a skeleton for a
        // full Hub RTT (~1–2s).
        if (cachedHistory && renderAuthority && cachedHistory.messages.length > 0) {
          authorizeHistoryRender(renderAuthority);
        }
      }
    } else {
      latestHistorySequenceRef.current = latestSequence(historyRef.current);
    }
    // Read the latest window from the Hub. Any failure keeps the presented
    // rows and the loading state; the periodic and foreground reads retry.
    // Why the latest read last failed, until one succeeds.
    let historyFailure: unknown = null;
    async function bridgeLatestHistoryOnline(forceRefresh = false): Promise<boolean> {
      const focusAnswered = (): boolean => {
        const focusRequest = lastHumanFocusRequestRef.current;
        const response = lastHumanHistoryResponseRef.current;
        const presented = historyChannelIdRef.current === channelId &&
          (historyRef.current.length > 0 || Boolean(historyCacheRef.current.get(channelId)?.messages.length));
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
      const manifestGap = productTailCacheGapRef.current.get(channelId);
      if (!forceRefresh && manifestGap === undefined && focusAnswered()) return true;
      if (!forceRefresh && manifestGap === undefined && socketWillServe() &&
          !historyPreloadRef.current.has(historyPreloadKey(accessToken, channelId))) {
        const deadline = performance.now() + (
          historyRef.current.length > 0
            ? HUMAN_SOCKET_HISTORY_PAINTED_GRACE_MS
            : HUMAN_SOCKET_HISTORY_GRACE_MS
        );
        while (readStillCurrent() && performance.now() < deadline && socketWillServe()) {
          if (focusAnswered()) return true;
          await new Promise((resolve) => window.setTimeout(resolve, 8));
        }
        if (focusAnswered()) return true;
        if (!readStillCurrent()) return false;
      }
      try {
        // A tail-contiguous painted window only needs rows after its latest
        // sequence; anything else re-pulls a full latest page.
        const contiguousAfter =
          historyTailContiguous(channelId) &&
          historyRef.current.length > 0 &&
          latestHistorySequenceRef.current > 0
            ? latestHistorySequenceRef.current
            : undefined;
        const afterSequence = forceRefresh ? undefined : manifestGap !== undefined
          ? Math.max(manifestGap, latestHistorySequenceRef.current)
          : contiguousAfter;
        if (afterSequence !== undefined && afterSequence > 0) {
          // The revision the held rows were read at: rows after the tail only
          // complete them while no held row has changed since.
          const heldRevision = latestChannelContentRevision(channelId);
          // Capture socket generation BEFORE the HTTP request starts so a
          // disconnect/reconnect during the fetch cannot claim tail contiguity.
          const markIncrementalTailRead = beginHistoryTailRead();
          const newerPage = await fetchChannelHistoryQuery(accessToken, channelId, {
            limit: OLDER_HISTORY_LIMIT,
            afterSequence,
          });
          if (!readStillCurrent()) return false;
          const heldRowsChanged = heldRevision !== undefined && newerPage.contentRevision !== undefined &&
            newerPage.contentRevision !== heldRevision;
          if (!newerPage.hasMore && !heldRowsChanged) {
            // Merging never shrinks the window, and passing false keeps the
            // current hasOlderMessages untouched.
            adoptIncrementalHistory(channelId, newerPage.messages, renderAuthority, markIncrementalTailRead);
            return true;
          }
          // A full incremental page can hide more rows beyond it, and a moved
          // content revision means a held row was edited or withdrawn; either
          // way resync with a full latest page.
          historyTailBaseGenerationRef.current.delete(channelId);
        }
        const markFullTailRead = beginHistoryTailRead();
        const onlinePage = await fetchChannelHistoryQuery(accessToken, channelId, {
          limit: INITIAL_HISTORY_LIMIT,
        });
        if (!readStillCurrent()) return false;
        applyChannelHistory(
          channelId,
          onlinePage.messages,
          onlinePage.hasMore,
        );
        productTailCacheGapRef.current.delete(channelId);
        // This window is now network-authoritative; the hydration stamp
        // barrier only guards windows still made of disk bytes.
        productTailCacheHydratedStampsRef.current.delete(channelId);
        markFullTailRead(channelId);
        if (renderAuthority) authorizeHistoryRender(renderAuthority);
        historyFailure = null;
        return true;
      } catch (error) {
        historyFailure = error;
        return false;
      }
    }

    async function readLatestHistory(): Promise<void> {
      historyRefreshInFlightRef.current = true;
      try {
        const bridged = await bridgeLatestHistoryOnline();
        if (!readStillCurrent()) return;
        // A read that failed says so where the messages would be, instead of
        // a skeleton that never ends; the periodic read keeps retrying.
        const failure = bridged || historyRef.current.length > 0 ? null : historyFailure;
        setHistoryError(failure ? userErrorMessage(failure, "Couldn't load messages") : null);
        setLoadingHistory(!bridged && !failure);
      } finally {
        historyRefreshInFlightRef.current = false;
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
    if (!cachedHistory) {
      setLoadingHistory(true);
      // Read the Hub now rather than waiting out the socket's grace period.
      preloadChannelHistory(channelId);
    }
    void readLatestHistory();
    const interval = window.setInterval(() => {
      if (!document.hidden && !historyRefreshInFlightRef.current) void readLatestHistory();
    }, HISTORY_REFRESH_INTERVAL_MS);
    // historyHeadSequence / readSequence intentionally omitted from deps: realtime
    // sends and WS echoes advance those fields on every message. Live watermarks are
    // read from channelsRef; the 30s interval refreshes without canceling painted
    // history on each outbound/inbound message.
    return () => {
      cancelled = true;
      stopForegroundRefresh();
      window.clearInterval(interval);
    };
  }, [
    adoptIncrementalHistory,
    applyChannelHistory,
    authorizeHistoryRender,
    beginHistoryTailRead,
    bumpHistoryCacheRevision,
    queueChannelTimelineScroll,
    clearChannelHistory,
    deactivateHistoryRenderAuthority,
    historyTailContiguous,
    productTailCacheHydrationTick,
    purgeProductTailCacheChannel,
    relaySocketLive,
    historyRevision,
    rememberChannelHistory,
    selectedChannelId,
    selectedChannelAudience,
    syncChannelSummaryFromHistory,
    token,
    user?.id,
    fetchChannelHistoryQuery,
    historyPreloadKey,
    preloadChannelHistory,
    mobileListFixture,
    selectedChannelKnown,
    selectedChannelCreating,
    historyTailBaseGenerationRef,
    productTailCacheGapRef,
    productTailCacheHydratedStampsRef,
  ]);

  const presentedHead = selectedChannelId && history.at(-1)?.channelId === selectedChannelId
    ? latestSequence(history)
    : 0;
  // The open conversation's list row previews the timeline's newest message
  // (presented-channel-tail.ts). Published before paint, so the row and the
  // timeline change in the same frame.
  const presentedEntry = selectedChannelId && history.at(-1)?.channelId === selectedChannelId
    ? latestHistoryEntry(history.filter((message) => !isAgentInstruction(message.metadata) && !isNornAskProgramMessage(message.messageId)))
    : undefined;
  useLayoutEffect(() => {
    const preview = presentedEntry ? channelLastMessagePreviewFromEntry(presentedEntry) : undefined;
    presentedChannelTail.set(presentedEntry && preview
      ? { channelId: presentedEntry.channelId, sequence: presentedHead, preview }
      : null);
  }, [presentedChannelTail, presentedEntry, presentedHead]);
  useSelectedChannelHeadCatchUp({
    channelId: token ? selectedChannelId : null,
    knownHead: selectedChannel?.historyHeadSequence,
    presentedHead,
    catchUp: async (channelId, afterSequence) => {
      const accessToken = token;
      const stillOpen = () => selectedChannelIdRef.current === channelId &&
        historyChannelIdRef.current === channelId;
      if (!accessToken || !stillOpen()) return { ok: false, found: 0 };
      const newerPage = await fetchChannelHistoryQuery(accessToken, channelId, {
        limit: OLDER_HISTORY_LIMIT,
        afterSequence,
      });
      if (!stillOpen()) return { ok: false, found: 0 };
      if (newerPage.hasMore) {
        // More rows than one page are missing: replace the tail with the latest page.
        historyTailBaseGenerationRef.current.delete(channelId);
        const latestPage = await fetchChannelHistoryQuery(accessToken, channelId, {
          limit: INITIAL_HISTORY_LIMIT,
        });
        if (!stillOpen()) return { ok: false, found: 0 };
        applyChannelHistory(channelId, latestPage.messages, latestPage.hasMore);
      } else {
        applyChannelHistory(channelId, newerPage.messages, false);
      }
      productTailCacheGapRef.current.delete(channelId);
      productTailCacheHydratedStampsRef.current.delete(channelId);
      recordHistoryTailBase(channelId);
      if (user?.id) {
        authorizeHistoryRender({ userId: user.id, channelId, historyRevision: historyRevisionRef.current });
      }
      return { ok: true, found: newerPage.messages.length };
    },
    onSocketMissedRows: () => relaySocketProbeRef.current?.(),
  });

  const currentSpaceId = resolvedSpaceId;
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
  useEffect(() => {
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
    if (routeSpaceId || routeInfo.legacyChannelId) {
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
  }, [routeInfo.legacyChannelId, routeSpaceId, spaces, workingSpaceId, workingSpaceLoaded]);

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
      replaceBrowserPath(canonicalPath);
      setBrowserPath(canonicalPath);
    }
  }, [selectedChannel, spaces, view]);

  useEffect(() => {
    if (view === "messages" || !currentSpaceId) return;
    // The Pages view's URL also names the open page and the conversation open
    // beside it, so the pair can be shared.
    const viewPath = appViewPath(selectedChannel, view, currentSpaceId, spaces);
    const preservesReturn = view === "admin" || view === "settings" || view === "apps";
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
      replaceBrowserPath(canonicalPath);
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
  // Authority rejects writes on archived channels; keep the composer non-writable.
  const canUseSelectedChannel = Boolean(selectedChannel);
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
    if (authenticatedUserId && isExtensionCompanion()) {
      clearSharedHumanSocketUser(authenticatedUserId);
    }
    setCachedCatalogChannels([]);
    await productTailCacheStoreRef.current?.clearAll();
    await clearProductMessageAttachmentMediaCache();
    releaseMessageAttachmentMediaStores();
    clearChannelHistory();
    await logout();
    router.push("/login");
  }, [authenticatedUserId, clearChannelHistory, logout, productTailCacheStoreRef, router, setCachedCatalogChannels]);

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

  const persistComposerDraftSnapshot = useCallback((text: string, invocationDraft?: ComposerInvocationDraft) => {
    draftRef.current = text;
    writeChannelComposerDraft(channelComposerDraftsRef.current, draftChannelIdRef.current, {
      text,
      invocationDraft,
      workspaceTarget: draftWorkspaceTargetValueRef.current,
      attachments: draftAttachmentsRef.current,
    });
    schedulePersistComposerDrafts();
  }, [schedulePersistComposerDrafts]);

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
    fetchChannelHistoryQuery,
    user,
    loading,
    token,
    authenticatedUserId,
    mobileListFixture,
    browserPath,
    setBrowserPath,
    routeInfo,
    desktopBridge,
    desktopUpdateBridgeAvailable,
    knownDesktopEventIdsRef,
    nativeNotifiedMessageIdsRef,
    latestHistorySequenceRef,
    historyCacheRef,
    relayPushConnectedRef,
    relaySocketRef,
    reconcileUnconfirmedOnReconnectRef,
    lastHumanFocusRequestRef,
    selectedChannelIdRef,
    historyChannelIdRef,
    viewRef,
    historyRef,
    hasOlderMessagesRef,
    agentTraceHistoryBootstrapRef,
    accessTokenRef,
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
    messageJumpSeekInFlightRef,
    messageJumpSeekAttemptedRef,
    messageJumpRevision,
    bumpMessageJumpRevision,
    desktopCliSessionSyncTokenRef,
    channelComposerDraftsRef,
    draftChannelIdRef,
    draftWorkspaceTargetValueRef,
    view,
    setView,
    browserHash,
    setBrowserHash,
    timelineJumpRef,
    landMessageJump,
    settleMessageJump,
    highlightedMessageId,
    armMessageJumpHighlight,
    queueMessageJump,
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
    historyRevision,
    loadingWorkspace,
    setLoadingWorkspace,
    loadingHistory,
    setLoadingHistory,
    olderLoading,
    setOlderLoading,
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
    draft,
    composerDraftSeedRevision,
    mentionInsertRequest,
    queueMentionInsertRequest,
    consumeMentionInsertRequest,
    clearMentionInsertRequestForChannel,
    composerAutoFocusRequest,
    requestComposerAutoFocus,
    consumeComposerAutoFocusRequest,
    draftWorkspaceTarget,
    setDraftWorkspaceTarget,
    draftAttachments,
    setDraftAttachments,
    replyTarget,
    setReplyTarget,
    discussionQuotes,
    setDiscussionQuotes,
    draftRef,
    draftAttachmentsRef,
    replyTargetRef,
    replyTargetHistoryRevisionRef,
    seedComposerDraftText,
    syncComposerDraftSeed,
    agentTraceTarget,
    setAgentTraceTarget,
    agentTraceHistoryPanelState,
    setAgentTraceHistoryPanelState,
    agentTraceHistoryBootstrapRevision,
    cancelAgentTraceHistoryBootstrap,
    reconcileAgentTraceChannelAccess,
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
    creatingChannelIds,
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
    authorizeHistoryRender,
    mergeAndRememberChannelHistory,
    queueChannelTimelineScroll,
    markChannelReadToSequence,
    handleTimelineMessageExposed,
    applyChannelHistory,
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
    historyRenderAuthorized,
    startupBackgroundReady,
    startupCatalogKey,
    setSettledStartupCatalogKey,
    renderableHistory,
    currentSpaceId,
    currentSpace,
    humanMemberId,
    canUseSelectedChannel,
    agentStatusEvents,
    logoutAndClearDeviceData,
    messageSearch,
    searchRerank,
    persistComposerDraftSnapshot,
  };
}
export type WorkspaceShellState = ReturnType<typeof useWorkspaceShellState>;
