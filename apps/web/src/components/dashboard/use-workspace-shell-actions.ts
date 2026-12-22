"use client";
import { useQueryClient } from "@tanstack/react-query";
import {
  AGENT_PRESETS,
  HUB_ROUTES,
  WEB_PROXY_ROUTES,
  agentLaunchExecutable,
  appViewSelectionQuery,
  browserPageMetadata,
  canonicalRegistrationHarness,
  channelVisibilityScope,
  crossChannelReplyRelay,
  decodeChannelSnapshot,
  formatChannelDocumentHash,
  isAppSelectionView,
  parseNaturalInstanceId,
  presenceInstanceId,
  resolveChannelSectionAddress,
  type AgentRegistrationDetails,
  type BlockFold,
  type ChannelAttachment,
  type ChannelDocumentFragment,
  type ChannelMessage,
  type ChannelOutlineResponse,
  type ChannelSnapshot,
  type ChannelStandbyCollaboratorHint,
  type CollaboratorReconcileResponse,
  type ProblemLocale,
  type QuestionnaireState,
  type SerializedAgentInstance,
  type SerializedChannel,
  type SerializedSpace,
  type SerializedWorkspace,
  type SpaceMemberPermissions,
} from "@xmatrix/protocol";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { resolveAgentTraceTargetOwner } from "@/components/dashboard/agent-trace-target";
import { workspaceKey } from "@/components/dashboard/agent-workspaces";
import {
  absoluteChannelUrl,
  channelAppPath,
  channelTitle,
  parseInternalChannelLink,
  resolveChannelRouteKey,
  resolveSpaceRouteKey,
  spaceAppPath,
} from "@/components/dashboard/channel-links";
import { channelKey, commitSent, patchDraft } from "@/components/dashboard/composer-draft-algebra";
import { localMentionContextFromDaemon, parseAppMentions } from "@/components/dashboard/mention-complete";
import { createSpaceInviteCodeRequest, type SpaceInviteCodeOptions } from "@/components/dashboard/space-invite-codes";
import { useAgentTraceHistorySync } from "@/components/dashboard/use-agent-trace-history-sync";
import { appAddressHref, appAddressOrigin } from "@/lib/app-address";
import { openAppUpgradeWall } from "@/lib/app-client-compatibility";
import { APP_CONNECTORS } from "@/lib/app-connectors";
import { reportDesktopDaemonFailure } from "@/lib/desktop-daemon-failure-report";
import type {
  DesktopAgentPresetDiscovery,
  DesktopUpdateStatus,
  DesktopWorkspaceCandidate,
} from "@/lib/desktop/bridge";
import { localSetupMachine, rejoinDesktopMachine } from "@/lib/desktop/rejoin-machine";
import { trackDesktopSessionSync } from "@/lib/desktop/session-exchange";
import {
  desktopUpdaterNeedsManualReinstall,
  desktopUpdaterNeedsQuietProbe,
  safeCheckDesktopUpdates,
  usesDesktopUpdater,
} from "@/lib/desktop/updater-recovery";
import { useDesktopFullScreen } from "@/lib/desktop/use-desktop-full-screen";
import {
  announceEmbedClearPageThread,
  announceEmbedOutboxAck,
  announceEmbedOutboxRegister,
  announceEmbedPageThread,
  announceEmbedReady,
  announceEmbedSpace,
  embedBrowserPage,
  isExtensionCompanion,
  subscribeEmbedOpen,
  subscribeEmbedStartConversation,
  type EmbedOutboxChannelCreate,
  type EmbedPendingMessage,
  type EmbedStartConversation,
} from "@/lib/extension-embed";
import { recordOnboardingStep } from "@/lib/onboarding-funnel";
import { pageApi } from "@/lib/pages/page-client";
import {
  XMatrixApiError,
  errorFromResponse,
  requireResponseOk,
  unexpectedResponse,
  xmatrixApiRequest,
  xmatrixRawResponse,
} from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { commitMessageAttachmentRefs } from "@/lib/relay-v2/message-attachment-upload-client";
import { isMessageSendDeadlineError } from "@/lib/relay-v2/message-send-deadline";
import { sameValue, shareByKey } from "../../lib/same-value";
import { UserFacingProblem, describeError, userErrorMessage } from "../../lib/user-facing-error";
import { confirmAccessForAdd } from "./agent-access";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { agentHarnessSelectionId } from "./agent-list-groups";
import { collectDismissibleProblemMessageIds, collectDismissibleQuotaRetryIds } from "./agent-problem-rows";
import { withBusyInstance } from "./agent-work-view";
import { fetchChannelCatalogResolve } from "./channel-catalog-query";
import { announceCatalogChange } from "./channel-catalog-refresh";
import { earliestPositionCursor } from "./channel-history";
import { requireSnapshot } from "./channel-history-input";
import { channelCatalogHeadSequence } from "./channel-history-warmup";
import { applyChannelOpenBundleToCaches, channelOutlineQueryKey } from "./channel-open-bundle-cache";
import { useChannelReadCounts } from "./channel-read-counts";
import { mergeChannelOutlineEntries } from "./document-heading-outline-model";
import { flowFailure, rebaseFlowBody, type FlowChange } from "./flow-edit-memory";
import {
  formatHandoffError,
  stripInstanceOrdinalSuffix,
  type HandoffActionResult,
} from "./handoff-candidates";
import { channelMediaUrl, sentPictures } from "./inline-attachments";
import type { LiveBlockOpeningReceipt } from "./live-block-editor";
import { isSupersededPreviewTarget } from "./live-redex-index";
import { blockStreamNewMessages } from "./live-reply-rows";
import { seedChannelAttachmentMedia } from "./message-attachment-media-store";
import { MESSAGE_SEND_FAILED_FALLBACK, type UnsentMessageAction } from "./message-unsent-notice";
import { createMobileChannelHistoryNavigation } from "./mobile-channel-history-navigation";
import {
  OLDER_HISTORY_FETCH_TIMEOUT_MS,
  olderHistoryQueryScopeKey,
  olderPageAdvancedCursor,
} from "./older-history-prefetch";
import { pageShellActions, parseInternalPageLink } from "./page-shell-actions";
import type { QuestionnaireAnswer } from "./questionnaire-card";
import { createSenderDirectory, useRealtimeChannelValue } from "./realtime-channels";
import {
  commitReconciledOutgoing,
  createUnconfirmedSendReconciler,
  reconnectableUnconfirmedSends,
} from "./reconcile-unconfirmed-send";
import { registrationSpaceCommand } from "./registration-space-command";
import type { DiscussionQuote } from "./selection-discussion";
import { sendHumanChannelFocus } from "./send-human-channel-focus";
import { SentUploadFailed, settleSentUploads } from "./sent-upload";
import { checkLocalHarness } from "./space-agent-setup";
import { refreshSpaceAllowanceAfterRefusal } from "./space-allowance-notice";
import { spaceMemberCanCreate } from "./space-member-permissions";
import {
  createConversation,
  plannedConversation,
  type ConversationRequest,
} from "./start-conversation";
import { getPrecomputedTimelineBase, hasRichMessageRowsToPrewarm } from "./timeline-precompute-cache";
import { SCROLLING_MOVES_NO_ROWS, timelineScrollRest } from "./timeline-scroll-rest";
import { TIMELINE_HEIGHT_PROBE_ATTRIBUTE } from "./timeline-send-rise";
import { useBlockStreamNewBlocks } from "./use-channel-live";
import { useHumanProfileViewState } from "./use-human-profile-view-state";
import {
  promoteLocationHashJump,
  promoteLocationHashSectionJump,
  shouldHighlightMessageJump,
  type TimelineJumpTarget,
} from "./use-message-jump";
import type { WorkspaceShellState } from "./use-workspace-shell-state";
import { createPersonalSpaceForStart } from "./workspace-admin-views";
import { INITIAL_HISTORY_LIMIT, TIMELINE_BOTTOM_STICK_MS } from "./workspace-shell-constants";
import { messageAttachmentBindings } from "./workspace-shell-message-model";
import {
  DESKTOP_SETUP_VERSION,
  EVENT_LIMIT,
  OLDER_HISTORY_LIMIT,
  agentBusyTraceStaleActivity,
  agentInstanceTargetAddress,
  agentPresetOrCustom,
  appLinkDocumentAddressFromHash,
  appLinkMessageIdFromHash,
  appViewPath,
  appendChannelMessageWithAttachments,
  appendOutgoingTimelineItems,
  attachChannelMessageAttachments,
  buildLocalManagedAgents,
  buildMachineSummaries,
  buildTimeline,
  canInviteToSpace,
  claimOutgoingClientIdForEntry,
  copyTextToClipboard,
  daemonStatusNeedsSessionSync,
  defaultAgentName,
  deleteWorkspace,
  desktopDaemonNeedsFirstSession,
  desktopUpdateErrorStatus,
  earliestPositiveSequence,
  emptyAgentConfigForm,
  eventLabel,
  exchangeDesktopCliSession,
  fetchChannels,
  fetchEvents,
  fetchProjects,
  fetchSpaces,
  followTimelineBottom,
  isLlmTraceEvent,
  isNativeNotificationEvent,
  isThreadChannel,
  isTimelineNearBottom,
  isValidChannelMessage,
  localWorkspacesForDesktop,
  metadataString,
  nativeNotificationEventMessageId,
  nativeNotificationEventMessageIdWasHandled,
  notificationPathForEvent,
  observeTimelineContentResize,
  optimisticDesktopUpdateInstallStatus,
  parseConfigList,
  pushBrowserPath,
  reactToChannelMessage,
  rebornTargetForMessageSender,
  recallChannelMessage,
  registerWorkspace,
  replaceBrowserPath,
  replaceChannel,
  replaceSpace,
  replaceWorkspace,
  replyPreviewSequence,
  restoreTimelineScrollTop,
  scrollTimelineToBottom,
  sortProjects,
  threadChannelForMessage,
  timelineBelongsToChannel,
  timelineStandsWhereLanded,
  updateChannelMessage,
  useStableCallback,
  viewLabels,
  type AgentConfigForm,
  type AgentTraceTarget,
  type AppView,
  type ChannelCreateMode,
  type ChannelHistoryCacheEntry,
  type ChannelMessageEditReceipt,
  type ComposerSendSnapshot,
  type LocalManagedAgent,
  type OutgoingMessage,
  type SpaceInviteResult,
  type SpaceInviteRole,
  type SpaceMemberActionResult,
  type TimelineItem,
} from "./workspace-shell-modules";
import { appRouteInfo, clearBrowserHash } from "./workspace-shell-navigation";

const EMPTY_REFERENCED_CHANNELS: ChannelSnapshot[] = [];
const EMPTY_TIMELINE_READ_COUNTS: Record<string, number> = {};

function snapshotChannelReadCounts(counts: WorkspaceShellState["channelReadCounts"]): Record<string, number> {
  return counts.getSnapshot();
}

function resolveReferencedChannelsForMessages(
  targetId: string | undefined,
  messages: readonly ChannelMessage[],
  allChannels: readonly ChannelSnapshot[],
): ChannelSnapshot[] {
  let linkOriginIds: Set<string> | null = null;
  for (const message of messages) {
    if (message.from.kind === "agent" && message.from.originChannelId && message.from.originChannelId !== targetId) {
      (linkOriginIds ??= new Set()).add(message.from.originChannelId);
    }
    const relayed = crossChannelReplyRelay(message.metadata);
    if (relayed && relayed.sourceChannelId !== targetId) {
      (linkOriginIds ??= new Set()).add(relayed.sourceChannelId);
    }
  }
  let matched: ChannelSnapshot[] | null = null;
  for (const candidate of allChannels) {
    if (
      (targetId && candidate.metadata?.kind === "thread" && metadataString(candidate.metadata, "threadRootChannelId") === targetId) ||
      Boolean(linkOriginIds?.has(candidate.id))
    ) {
      (matched ??= []).push(candidate);
    }
  }
  return matched ?? EMPTY_REFERENCED_CHANNELS;
}

type EditMessageOptions = {
  readonly afterMerge?: Promise<boolean>;
  baseBody?: string;
  attachments?: readonly ChannelAttachment[];
  attachmentsOnly?: boolean;
  recoveryOpIds?: readonly string[];
  fold?: BlockFold | null;
};

type RecallMessageOptions = {
  readonly afterMerge?: Promise<boolean>;
  readonly crdtFlushed?: boolean;
  readonly settled?: Promise<void>;
  readonly commandId?: string;
  readonly expectedEntityVersion?: number;
};

export function useWorkspaceShellActions(s: WorkspaceShellState) {
  const fetch = useXMatrixQueryFetch(s.authenticatedUserId);
  const queryClient = useQueryClient();
  const { profileUserId, setProfileUserId } = useHumanProfileViewState();
  const {
    setBrowserPath,
    bumpMessageJumpRevision,
    setView,
    setBrowserHash,
    landMessageJump,
    isTimelineTailMessage,
    settleMessageJump,
    armMessageJumpHighlight,
    queueMessageJump,
    cancelMessageJump,
    beginMessageJumpSeek,
    finishMessageJumpSeek,
    setChannels,
    setSpaces,
    setProjects,
    setEvents,
    setChannelReadCounts,
    setChannelReadCountsBaselineReady,
    setSelectedChannelId,
    setPendingExplicitSpaceId,
    runMobileScreenTransition,
    setWorkingSpaceId,
    setLoadingWorkspace,
    setLoadingHistory,
    setOlderLoadingChannelId,
    setOlderErrorChannelId,
    olderHistoryPrefetcher,
    setReborningAgentInstanceIds,
    setRenamingChannelId,
    setUpdatingChannelVisibilityId,
    setOutgoingMessages,
    setError,
    setHistoryError,
    setAgentsError,
    setSpacesError,
    setSpaceCreateError,
    setMobileChannelDetailsOpen,
    setDesktopContext,
    setDesktopDaemonStatus,
    setDesktopUpdateStatus,
    setDesktopSetupStatus,
    setAgentPresetDiscoveries,
    setLoadingAgentPresetDiscoveries,
    setLocalActionBusy,
    setLocalActionError,
    setRuntimeCheck,
    setCheckingDesktopUpdates,
    composerDraftAtom,
    setAgentTraceTarget,
    setAgentTraceHistoryPanelState,
    cancelAgentTraceHistoryBootstrap,
    reconcileAgentTraceChannelAccess,
    setAgentConfigDialog,
    setAgentConfigForm,
    setSavingAgentConfig,
    setDeletingAgentId,
    setComposingConversation,
    setWorkspaceSearchOpen,
    setRenamingSpaceId,
    setNewSpaceName,
    setCreatingSpace,
    mergeAndRememberChannelHistory,
    queueChannelTimelineScroll,
    markChannelReadToSequence,
    applyChannelHistory,
    recordHistoryTailBase,
    markNativeMessageNotified,
    fetchChannelHistoryQuery: fetchChannelHistory,
  } = s;

  const olderHistoryInFlightChannelRef = useRef<string | null>(null);
  const olderHistoryAbortRef = useRef<AbortController | null>(null);
  const olderHistoryGenerationRef = useRef(0);
  useLayoutEffect(() => {
    const cancelOlder = () => {
      olderHistoryGenerationRef.current += 1;
      olderHistoryAbortRef.current?.abort();
      olderHistoryAbortRef.current = null;
      olderHistoryInFlightChannelRef.current = null;
    };
    if (olderHistoryInFlightChannelRef.current !== s.selectedChannelId) {
      cancelOlder();
      setOlderLoadingChannelId(null);
    }
    setOlderErrorChannelId(null);
    return cancelOlder;
  }, [s.selectedChannelId, setOlderErrorChannelId, setOlderLoadingChannelId]);

  const stopBottomStick = useCallback(() => {
    s.timelineBottomStickUntilRef.current = 0;
    s.timelineBottomStickCleanupRef.current?.();
  }, [s.timelineBottomStickCleanupRef, s.timelineBottomStickUntilRef]);

  // Stable timeline handlers so MessageTimeline memo can skip when only draft-unrelated shell state churns.
  const handleTimelineScrollPositionChange = useStableCallback((pinned: boolean, scrollTop: number) => {
    if (!s.timelineActiveRef.current) return;
    if (!pinned && timelineStandsWhereLanded(s.timelineScrollRef.current, scrollTop)) return;
    if (s.pendingChannelScrollRef.current || Date.now() <= s.timelineBottomStickUntilRef.current) {
      if (pinned) return;
      stopBottomStick();
      s.pendingChannelScrollRef.current = null;
    } else if (!pinned) {
      s.timelineBottomStickCleanupRef.current?.();
    }
    s.timelinePinnedToBottomRef.current = pinned;
    s.timelineScrollTopRef.current = scrollTop;
  });

  const handleTimelineScrollGesture = useStableCallback(() => {
    if (!s.timelineScrollRef.current) return;
    stopBottomStick();
    s.pendingChannelScrollRef.current = null;
    cancelMessageJump();
    s.timelinePinnedToBottomRef.current = isTimelineNearBottom(s.timelineScrollRef.current);
  });

  const handleTimelineNearTop = useStableCallback(() => { if (!s.pendingChannelScrollRef.current) void loadOlderMessages(); });
  const handleTimelineLoadOlder = useStableCallback(() => {
    stopBottomStick();
    void loadOlderMessages();
  });
  const handleConsumePrefetchedOlder = useStableCallback((): boolean => {
    if (!s.selectedChannel || s.history.length === 0 || !s.hasOlderMessages) return false;
    const channelId = s.selectedChannel.id;
    const { olderCursor, contentRevision, stagedPage } = resolveOlderHistoryPrefetch(s.selectedChannel);
    if (stagedPage) {
      commitOlderHistoryPage(channelId, olderCursor, stagedPage);
      return true;
    }
    if (olderCursor && olderHistoryPrefetcher.hasInFlight(channelId, olderCursor, contentRevision)) {
      void loadOlderMessages();
      return true;
    }
    return false;
  });
  const handleTimelineSeekForJump = useStableCallback((
    channelId: string,
    messageId: string,
    sequence: number,
    requestId: number,
  ) => {
    void seekHistoryForMessageJump(channelId, messageId, sequence, requestId);
  });
  const handleTimelineReact = useStableCallback((message: TimelineItem, emoji: string) => { void toggleMessageReaction(message, emoji); });
  const handleTimelineEdit = useStableCallback((
    message: TimelineItem,
    body: string,
    options?: EditMessageOptions,
  ) => editMessage(message, body, options));
  const handleTimelineRecall = useStableCallback((message: TimelineItem, options?: RecallMessageOptions) => { void recallMessage(message, options); });
  const handleTimelineDismissProblem = useStableCallback((message: TimelineItem) => dismissProblemMessage(message));
  const handleTimelineUnsentAction = useStableCallback((message: TimelineItem, action: UnsentMessageAction) => {
    if (message.localSave && message.channelId && message.messageId) {
      const change = s.historyBook.localChange(message.channelId, message.messageId);
      if (change?.status !== "failed" || (change.failure === "merge" && action !== "discard")) return;
      if (action === "discard") s.historyBook.discardChange(change);
      else if (change.recalledAt) void recallMessage(message, {
        commandId: change.commandId,
        expectedEntityVersion: change.expectedEntityVersion,
      });
      else void editMessage(message, message.body, {
        baseBody: change.baseBody,
        recoveryOpIds: change.recoveryOpIds,
      }).catch(() => undefined);
      return;
    }
    resolveUnsentMessage(message, action);
  });
  const handleTimelineJumpToMessage = useStableCallback((
    messageId: string,
    sequence?: number,
    actorKey?: string,
    target?: TimelineJumpTarget,
  ) => {
    const channelId = s.selectedChannelIdRef.current;
    if (channelId && messageId) queueMessageJump(channelId, messageId, sequence, actorKey, target);
  });
  const handleTimelineOpenThread = useStableCallback((message: TimelineItem) => { void openMessageThread(message); });
  const handleTimelineRebornSender = useStableCallback((message: TimelineItem) => { void rebornMessageSender(message); });
  const handleTimelineQuestionnaireAnswer = useStableCallback((message: TimelineItem, answer: QuestionnaireAnswer) => sendQuestionnaireAnswer(message, answer));
  const handleTimelineOpenInternalAppLink = useStableCallback((href: string) => openInternalAppLink(href));

  useEffect(
    () => s.desktopBridge?.onOpenAppLink?.(handleTimelineOpenInternalAppLink),
    [handleTimelineOpenInternalAppLink, s.desktopBridge],
  );

  const renderableHistoryCache = useMemo(() => {
    if (!s.historyRenderAuthorized || !s.selectedChannelId || s.historyCacheRevision < 0 || !s.channels) {
      return new Map<string, ChannelHistoryCacheEntry>();
    }
    return new Map(s.historyBook.channelIds().map((id) => [id, s.historyBook.document(id)!]));
  }, [s.channels, s.historyBook, s.historyCacheRevision, s.historyRenderAuthorized, s.selectedChannelId]);

  const renderableOutgoingMessages = useMemo(() => {
    const authorizedById = new Map(s.renderableHistory.map((message) => [message.messageId, message]));
    return s.outgoingMessages.filter((message) => !authorizedById.has(message.clientMessageId)).map((message) => {
      if (!message.replyToMessageId) return message;
      const target = authorizedById.get(message.replyToMessageId);
      return {
        ...message,
        replyTo: target
          ? {
              messageId: target.messageId,
              author: target.from.label,
              body: target.recalledAt ? "Message recalled" : target.body,
              ...replyPreviewSequence(target.sequence),
            }
          : undefined,
      };
    });
  }, [s.outgoingMessages, s.renderableHistory]);

  const [senderDirectory] = useState(createSenderDirectory);
  const agentSenderIds = useMemo(
    () => [...new Set(s.renderableHistory.flatMap((m) => (m.from.kind === "agent" && m.from.instanceId ? [m.from.instanceId] : [])))],
    [s.renderableHistory],
  );
  const selectedChannelId = s.selectedChannel?.id;
  const lateSenders = useRealtimeChannelValue(
    s.selectedChannel,
    useCallback((live) => (!live || !selectedChannelId
      ? ""
      : agentSenderIds.filter((id) => live.presence?.instances.has(presenceInstanceId(id)) && !senderDirectory.knows(selectedChannelId, id)).join("\n")),
    [agentSenderIds, selectedChannelId, senderDirectory]),
    s.realtimeChannels,
  );
  const previousTimelineRef = useRef<readonly TimelineItem[]>([]);
  const previousTimelineChannelIdRef = useRef<string | undefined>(undefined);
  const timelineReferencedChannelsRef = useRef<ChannelSnapshot[]>(EMPTY_REFERENCED_CHANNELS);
  const timelineReferencedChannels = useMemo(() => {
    const next = resolveReferencedChannelsForMessages(s.selectedChannel?.id, s.renderableHistory, s.channels);
    if (next.length === 0) {
      timelineReferencedChannelsRef.current = EMPTY_REFERENCED_CHANNELS;
      return EMPTY_REFERENCED_CHANNELS;
    }
    const prev = timelineReferencedChannelsRef.current;
    if (prev.length === next.length && prev.every((item, index) => item === next[index])) return prev;
    timelineReferencedChannelsRef.current = next;
    return next;
  }, [s.channels, s.renderableHistory, s.selectedChannel?.id]);

  const prewarmQueueRef = useRef<Map<string, readonly ChannelMessage[]>>(new Map());
  const prewarmTimerRef = useRef(0);
  const prewarmStateRef = useRef({
    user: s.user,
    readCounts: s.channelReadCounts,
    spaceMembers: s.currentSpace?.members,
  });
  prewarmStateRef.current = {
    user: s.user,
    readCounts: s.channelReadCounts,
    spaceMembers: s.currentSpace?.members,
  };

  const buildSnapshotTimeline = useCallback((
    channelId: string,
    catalogChannel: ChannelSnapshot,
    messages: readonly ChannelMessage[],
    user: WorkspaceShellState["user"],
    readCounts: WorkspaceShellState["channelReadCounts"],
    spaceMembers: SerializedSpace["members"] | undefined,
  ) => {
    const tlChannel = senderDirectory.read(catalogChannel, s.realtimeChannels.get(channelId));
    const rawRefs = resolveReferencedChannelsForMessages(channelId, messages, s.channelsRef.current);
    const needsReads = messages.some((m) => m.mentionReadStatuses?.length);
    return buildTimeline(
      messages as ChannelMessage[],
      tlChannel,
      rawRefs.length === 0 ? EMPTY_REFERENCED_CHANNELS : rawRefs,
      user,
      needsReads ? snapshotChannelReadCounts(readCounts) : EMPTY_TIMELINE_READ_COUNTS,
      undefined,
      undefined,
      undefined,
      spaceMembers,
    );
  }, [s.channelsRef, s.realtimeChannels, senderDirectory]);

  useEffect(() => {
    const prewarmHandlerRef = s.prewarmTimelineHandlerRef;
    const prewarmQueue = prewarmQueueRef.current;
    const drainOne = () => {
      prewarmTimerRef.current = 0;
      const first = prewarmQueue.entries().next();
      if (first.done) return;
      const [cid, msgs] = first.value;
      prewarmQueue.delete(cid);
      const catalogCh = s.channelsRef.current.find((ch) => ch.id === cid) ?? s.realtimeChannels.get(cid);
      if (catalogCh && !isThreadChannel(catalogCh) && msgs.length > 0 && s.selectedChannelIdRef.current !== cid) {
        const built = buildSnapshotTimeline(
          cid, catalogCh, msgs, prewarmStateRef.current.user, prewarmStateRef.current.readCounts, prewarmStateRef.current.spaceMembers,
        );
        const base = getPrecomputedTimelineBase(built);
        if (hasRichMessageRowsToPrewarm(base.restingRows)) {
          void import("./workspace-shell-rich-message")
            .then((m) => m.prewarmRichMessageBodies(base.restingRows, handleTimelineOpenInternalAppLink))
            .catch(() => undefined);
        }
      }
      if (prewarmQueue.size > 0 && typeof window !== "undefined") prewarmTimerRef.current = window.setTimeout(drainOne, 0);
    };
    prewarmHandlerRef.current = (cid, msgs) => {
      if (typeof window === "undefined" || msgs.length === 0) return;
      prewarmQueue.set(cid, msgs);
      if (!prewarmTimerRef.current) prewarmTimerRef.current = window.setTimeout(drainOne, 0);
    };
    return () => {
      prewarmHandlerRef.current = null;
      prewarmQueue.clear();
      if (prewarmTimerRef.current && typeof window !== "undefined") {
        window.clearTimeout(prewarmTimerRef.current);
        prewarmTimerRef.current = 0;
      }
    };
  }, [buildSnapshotTimeline, handleTimelineOpenInternalAppLink, s.channelsRef, s.prewarmTimelineHandlerRef, s.realtimeChannels, s.selectedChannelIdRef]);

  const blockStreamNew = useBlockStreamNewBlocks(s.channelLive.blockStream);
  const showsReadReceipts = useMemo(
    () => Boolean(s.selectedChannel && isThreadChannel(s.selectedChannel)) || s.renderableHistory.some((m) => m.mentionReadStatuses?.length),
    [s.renderableHistory, s.selectedChannel],
  );
  const timelineReadCounts = useChannelReadCounts(s.channelReadCounts, showsReadReceipts);
  const timeline = useMemo(() => {
    void lateSenders;
    const liveChannel = s.selectedChannel ? s.realtimeChannels.get(s.selectedChannel.id) : undefined;
    const timelineChannel = senderDirectory.read(s.selectedChannel, liveChannel);
    const provisional = s.historyRenderAuthorized
      ? blockStreamNewMessages(blockStreamNew, s.selectedChannel?.id, s.renderableHistory, liveChannel?.presence?.instances)
      : [];
    const provisionalRowIds = new Set(provisional.map((message) => message.messageId));
    const writingIds = new Set(blockStreamNew.filter((row) => row.writing && provisionalRowIds.has(row.blockId)).map((row) => row.blockId));
    const built = buildTimeline(
      provisional.length ? [...s.renderableHistory, ...provisional] : s.renderableHistory,
      timelineChannel,
      timelineReferencedChannels,
      s.user,
      timelineReadCounts,
      renderableHistoryCache,
      s.outboundClientIdsByMessageIdRef.current,
      s.outboundPreviewByClientIdRef.current,
      s.currentSpace?.members,
    );
    const openChannelId = s.selectedChannel?.id;
    const hasLocalEdits = Boolean(openChannelId && s.historyBook.hasLocalChanges(openChannelId));
    const hasChannelOutgoing = Boolean(openChannelId && renderableOutgoingMessages.some((item) => item.channelId === openChannelId));
    if (!hasLocalEdits && writingIds.size === 0 && !hasChannelOutgoing) {
      if (previousTimelineChannelIdRef.current !== openChannelId) {
        previousTimelineChannelIdRef.current = openChannelId;
        previousTimelineRef.current = built;
        return built;
      }
      if (previousTimelineRef.current === built) return built;
      const sharedClean = previousTimelineRef.current.length === 0 ? built : shareByKey(previousTimelineRef.current, built, (item) => item.id);
      previousTimelineRef.current = sharedClean;
      return sharedClean;
    }
    previousTimelineChannelIdRef.current = openChannelId;
    const shared = shareByKey(
      previousTimelineRef.current,
      appendOutgoingTimelineItems(
        built.map((item) => {
          if (!item.messageId || !item.channelId) return item;
          const local = s.historyBook.localChange(item.channelId, item.messageId);
          if (local) {
            const base = s.historyBook.messages(item.channelId).find((row) => row.messageId === item.messageId);
            const conflict = local.status === "failed" && base && (
              local.failure === "unconfirmed" || local.failure === "conflict" || rebaseFlowBody(local, base.body).conflict
            );
            return {
              ...item,
              localSave: local.flushId && local.status === "saving" ? ("flushing" as const) : local.status,
              localFailure: local.failure,
              conflictingBody: conflict ? base.body : undefined,
            };
          }
          return writingIds.has(item.messageId) ? { ...item, writing: true as const } : item;
        }),
        renderableOutgoingMessages,
        openChannelId,
        s.user,
      ),
      (item) => item.id,
    );
    previousTimelineRef.current = shared;
    return shared;
  }, [
    blockStreamNew, s.historyRenderAuthorized, s.historyBook, s.currentSpace?.members, timelineReadCounts,
    timelineReferencedChannels, renderableHistoryCache, renderableOutgoingMessages, senderDirectory, lateSenders,
    s.selectedChannel, s.realtimeChannels, s.renderableHistory, s.user, s.outboundPreviewByClientIdRef, s.outboundClientIdsByMessageIdRef,
  ]);

  const threadRootRef = useRef<TimelineItem | undefined>(undefined);
  const [threadSenderDirectory] = useState(createSenderDirectory);
  const selectedThreadRootContext = useMemo(() => {
    if (!s.selectedChannel || !isThreadChannel(s.selectedChannel)) return null;
    const parentChannelId = metadataString(s.selectedChannel.metadata, "threadRootChannelId");
    const rootMessageId = metadataString(s.selectedChannel.metadata, "threadRootMessageId");
    const rootCopyMessageId = metadataString(s.selectedChannel.metadata, "threadRootCopyMessageId");
    if (!parentChannelId || !rootMessageId) return null;
    if (renderableHistoryCache.get(s.selectedChannel.id)?.messages.some((item) => item.messageId === rootCopyMessageId || item.messageId === rootMessageId)) {
      return null;
    }
    const parentCatalog = s.channels.find((item) => item.id === parentChannelId);
    const parentChannel = parentCatalog ? threadSenderDirectory.read(parentCatalog, s.realtimeChannels.get(parentChannelId)) ?? undefined : undefined;
    const rootMessage = renderableHistoryCache.get(parentChannelId)?.messages.find((item) => item.messageId === rootMessageId);
    if (!parentChannel || !rootMessage) return null;
    const message = buildTimeline(
      [rootMessage], parentChannel, s.channels, s.user, timelineReadCounts, renderableHistoryCache,
      s.outboundClientIdsByMessageIdRef.current, s.outboundPreviewByClientIdRef.current, s.currentSpace?.members,
    )[0];
    if (!message) return null;
    const held = threadRootRef.current;
    return { message: (threadRootRef.current = held && sameValue(held, message) ? held : message), channel: parentChannel };
  }, [
    threadSenderDirectory, s.realtimeChannels, s.currentSpace?.members, timelineReadCounts, s.channels,
    renderableHistoryCache, s.selectedChannel, s.user, s.outboundClientIdsByMessageIdRef, s.outboundPreviewByClientIdRef,
  ]);

  const latestTimelineItemId = timeline[timeline.length - 1]?.id || "";

  const settleTimelineBottom = useCallback((channelId: string, hash: string, opening = true) => {
    const stillHoldingBottom = () => {
      const root = s.timelineScrollRef.current;
      if (!root || root.hasAttribute("data-editor-above-replies")) return false;
      const underfilledSpacer = root.querySelector<HTMLElement>('[data-testid="timeline-underfilled-top-spacer"]');
      if (underfilledSpacer && underfilledSpacer.getBoundingClientRect().height > 0.5) return false;
      return (
        s.selectedChannelIdRef.current === channelId &&
        !hash &&
        !s.pendingMessageJumpRef.current &&
        !appLinkDocumentAddressFromHash(typeof window !== "undefined" ? window.location.hash : "") &&
        s.timelinePinnedToBottomRef.current
      );
    };
    const scrollIfStillSticky = () => {
      if (!stillHoldingBottom() || Date.now() > s.timelineBottomStickUntilRef.current) return;
      if (s.timelineScrollRef.current?.querySelector(`[${TIMELINE_HEIGHT_PROBE_ATTRIBUTE}]`)) return;
      scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
    };
    let frame = 0;
    let timer = 0;
    if (opening) {
      frame = window.requestAnimationFrame(() => {
        scrollIfStillSticky();
        frame = window.requestAnimationFrame(scrollIfStillSticky);
      });
      timer = window.setTimeout(scrollIfStillSticky, 120);
    }
    s.timelineBottomStickCleanupRef.current?.();
    const stopObservingResize = observeTimelineContentResize(s.timelineScrollRef.current, () => {
      if (!stillHoldingBottom()) return;
      if (Date.now() <= s.timelineBottomStickUntilRef.current) scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
      else followTimelineBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
    });
    s.timelineBottomStickCleanupRef.current = () => {
      s.timelineBottomStickCleanupRef.current = null;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      stopObservingResize();
    };
  }, [s.timelineScrollRef, s.messagesEndRef, s.timelinePinnedToBottomRef, s.timelineBottomStickUntilRef, s.selectedChannelIdRef, s.timelineBottomStickCleanupRef, s.pendingMessageJumpRef]);

  const timelineForSectionJumpRef = useRef(timeline);
  timelineForSectionJumpRef.current = timeline;

  useEffect(() => {
    const channelId = s.selectedChannelId;
    if (!channelId) return;
    const liveHash = typeof window !== "undefined" ? window.location.hash : s.browserHash;
    const promoted = promoteLocationHashJump(channelId, liveHash, s.pendingMessageJumpRef.current);
    if (promoted) {
      queueMessageJump(channelId, promoted.blockId, undefined, undefined, promoted.target);
      return;
    }
    const sectionTarget = promoteLocationHashSectionJump(channelId, liveHash, s.pendingMessageJumpRef.current);
    if (!sectionTarget) return;
    const resolveSection = (entries?: ChannelOutlineResponse["entries"]) => {
      const rows = timelineForSectionJumpRef.current;
      const outline = mergeChannelOutlineEntries(entries, timelineBelongsToChannel(rows, channelId) ? rows : []);
      const match = resolveChannelSectionAddress(outline, sectionTarget);
      if (!match?.messageId) return false;
      queueMessageJump(channelId, match.messageId, match.sequence, undefined, {
        kind: "heading",
        headingIndexInMessage: match.headingIndexInMessage ?? 0,
      });
      return true;
    };
    if (!s.hasOlderMessages && !s.loadingHistory && resolveSection()) return;
    let cancelled = false;
    void queryClient.fetchQuery({
      queryKey: channelOutlineQueryKey(s.authenticatedUserId ?? "anonymous", channelId),
      staleTime: 60_000,
      queryFn: ({ signal }) => xmatrixHubRead<ChannelOutlineResponse>({
        hubPath: HUB_ROUTES.channel_outline(channelId),
        webUrl: WEB_PROXY_ROUTES.channel_outline(channelId),
        token: s.token ?? "",
        signal,
      }).then((result) => (Array.isArray(result?.entries) ? result.entries : [])),
    }).catch(() => []).then((serverEntries) => {
      if (cancelled || s.selectedChannelIdRef.current !== channelId || window.location.hash !== liveHash || s.pendingMessageJumpRef.current) return;
      if (resolveSection(serverEntries)) return;
      clearBrowserHash();
      setBrowserHash("");
    });
    return () => { cancelled = true; };
  }, [queryClient, s.authenticatedUserId, s.browserHash, s.hasOlderMessages, s.loadingHistory, s.pendingMessageJumpRef, queueMessageJump, s.selectedChannelId, s.selectedChannelIdRef, s.token, setBrowserHash]);

  useLayoutEffect(() => {
    const previousTimelineLength = s.previousTimelineLengthRef.current;
    s.previousTimelineLengthRef.current = timeline.length;
    if (!s.selectedChannelId) return;

    const pendingChannelScroll = s.pendingChannelScrollRef.current;
    const pendingMessageJump = s.pendingMessageJumpRef.current;
    const pendingJumpForChannel = pendingMessageJump?.channelId === s.selectedChannelId ? pendingMessageJump : null;
    const liveHash = typeof window !== "undefined" ? window.location.hash : s.browserHash;
    const liveDocAddress = appLinkDocumentAddressFromHash(liveHash);
    if (!pendingJumpForChannel && liveDocAddress?.kind === "section") return;

    const editId = s.openingJumpTarget?.messageId;
    const editSequence = s.openingJumpTarget?.sequence;
    if (
      pendingChannelScroll?.channelId === s.selectedChannelId && !liveDocAddress &&
      s.openingJumpTarget?.editedAt && editId && editSequence && s.hasOlderMessages &&
      pendingJumpForChannel?.messageId !== editId && !timeline.some((row) => row.messageId === editId)
    ) {
      queueMessageJump(s.selectedChannelId, editId, editSequence, undefined, undefined, "preview");
      return;
    }
    const jumpHash = pendingJumpForChannel
      ? formatChannelDocumentHash(
          pendingJumpForChannel.target.kind === "heading"
            ? {
              kind: "heading",
              blockId: pendingJumpForChannel.messageId,
              headingIndex: pendingJumpForChannel.target.headingIndexInMessage,
            }
            : { kind: "block", blockId: pendingJumpForChannel.messageId },
        )
      : liveHash;
    if (
      pendingChannelScroll?.channelId === s.selectedChannelId &&
      (s.loadingWorkspace || s.loadingHistory || timeline.length === 0 || !s.timelineScrollRef.current || !timelineBelongsToChannel(timeline, s.selectedChannelId))
    ) return;
    if (!latestTimelineItemId) return;

    const lastTarget = s.lastTimelineScrollTargetRef.current;
    const channelChanged = lastTarget.channelId !== s.selectedChannelId;
    const tailChanged = channelChanged || lastTarget.itemId !== latestTimelineItemId;
    const timelineRehydrated = previousTimelineLength === 0 && timeline.length > 0;
    s.lastTimelineScrollTargetRef.current = { channelId: s.selectedChannelId, itemId: latestTimelineItemId };

    const jumpTargetMessageId = pendingJumpForChannel?.messageId || appLinkMessageIdFromHash(jumpHash);
    const previewTargetRow = pendingJumpForChannel?.source === "preview"
      ? timeline.find((item) => item.messageId === pendingJumpForChannel.messageId || item.id === pendingJumpForChannel.messageId)
      : undefined;
    if (
      pendingJumpForChannel?.source === "preview" &&
      pendingChannelScroll?.channelId === s.selectedChannelId &&
      (s.timelineScrollRef.current?.hasAttribute("data-opening-edit") ||
        isTimelineTailMessage(pendingJumpForChannel.messageId) ||
        isSupersededPreviewTarget(previewTargetRow, timeline[timeline.length - 1]))
    ) {
      cancelMessageJump();
    } else {
      const jumpTargetKind = pendingJumpForChannel?.target ?? (
        liveDocAddress?.kind === "heading" ? {
          kind: "heading" as const,
          headingIndexInMessage: liveDocAddress.headingIndex,
        } : undefined
      );
      const jumpOutcome = landMessageJump(jumpHash, jumpTargetMessageId, {
        target: jumpTargetKind,
        requestId: pendingJumpForChannel?.requestId,
        source: pendingJumpForChannel?.source,
      });
      if (jumpOutcome === "opening") return;
      if (jumpOutcome === "settling") {
        if (pendingJumpForChannel) settleMessageJump(pendingJumpForChannel.requestId);
        return;
      }
      if (jumpOutcome === "landed") {
        if (pendingChannelScroll?.channelId === s.selectedChannelId) s.pendingChannelScrollRef.current = null;
        if (!pendingJumpForChannel || s.pendingMessageJumpRef.current?.requestId === pendingJumpForChannel.requestId) cancelMessageJump();
        s.timelinePinnedToBottomRef.current = false;
        if (jumpTargetMessageId && shouldHighlightMessageJump(pendingJumpForChannel) && jumpTargetKind?.kind !== "heading") {
          armMessageJumpHighlight(jumpTargetMessageId);
        }
        return;
      }
      if (pendingJumpForChannel) {
        const targetIsLoaded = timeline.some((item) => item.messageId === pendingJumpForChannel.messageId || item.id === pendingJumpForChannel.messageId);
        if (!targetIsLoaded) {
          const evidenceSequence = pendingJumpForChannel.sequence;
          const earliestLoaded = earliestPositiveSequence(s.history);
          const canSeekBySequence = typeof evidenceSequence === "number" && evidenceSequence > 0 &&
            (pendingJumpForChannel.source === "preview" || earliestLoaded === undefined || evidenceSequence < earliestLoaded);
          if (canSeekBySequence && pendingJumpForChannel.seekState !== "attempted" && pendingJumpForChannel.seekState !== "in_flight") {
            handleTimelineSeekForJump(pendingJumpForChannel.channelId, pendingJumpForChannel.messageId, evidenceSequence, pendingJumpForChannel.requestId);
            return;
          }
          if (canSeekBySequence && pendingJumpForChannel.seekState === "in_flight") return;
          if (s.hasOlderMessages) {
            if (!s.olderLoading && !s.olderLoadFailed) handleTimelineLoadOlder();
            return;
          }
          if (s.loadingHistory || s.loadingWorkspace || s.olderLoading || s.historyRefreshInFlightRef.current || timeline.length === 0) return;
          cancelMessageJump();
          return;
        }
        if (!s.loadingHistory && !s.loadingWorkspace && !s.olderLoading && !s.historyRefreshInFlightRef.current) {
          settleMessageJump(pendingJumpForChannel.requestId);
        }
        return;
      }
    }

    if (s.timelineScrollRef.current?.matches("[data-opening-focus], [data-editor-above-replies]")) {
      s.pendingChannelScrollRef.current = null;
      s.timelinePinnedToBottomRef.current = false;
      stopBottomStick();
      return;
    }

    const channelOpenStillOwnsScroll = Date.now() <= s.timelineBottomStickUntilRef.current;
    if (pendingChannelScroll?.channelId === s.selectedChannelId) {
      scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
      s.timelinePinnedToBottomRef.current = true;
      s.pendingChannelScrollRef.current = null;
      s.timelineBottomStickUntilRef.current = Date.now() + TIMELINE_BOTTOM_STICK_MS;
      settleTimelineBottom(s.selectedChannelId, liveHash);
      return;
    }
    if ((tailChanged || timelineRehydrated || channelOpenStillOwnsScroll) && s.timelinePinnedToBottomRef.current) {
      const liveAppend = tailChanged && !channelChanged && !timelineRehydrated;
      if (!liveAppend) {
        scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
        s.timelineBottomStickUntilRef.current = Date.now() + TIMELINE_BOTTOM_STICK_MS;
      } else {
        s.timelineBottomStickUntilRef.current = 0;
      }
      settleTimelineBottom(s.selectedChannelId, liveHash, !liveAppend);
    } else if (timelineRehydrated) {
      restoreTimelineScrollTop(s.timelineScrollRef.current, s.timelineScrollTopRef.current);
    }
  }, [
    armMessageJumpHighlight, queueMessageJump, s.openingJumpTarget?.editedAt, s.openingJumpTarget?.messageId,
    s.openingJumpTarget?.sequence, s.browserHash, cancelMessageJump, handleTimelineLoadOlder, handleTimelineSeekForJump,
    s.hasOlderMessages, s.history, isTimelineTailMessage, landMessageJump, latestTimelineItemId, settleMessageJump,
    s.loadingHistory, s.loadingWorkspace, s.messageJumpRevision, s.olderLoadFailed, s.olderLoading, s.selectedChannelId,
    settleTimelineBottom, stopBottomStick, s.timelineBottomStickCleanupRef, timeline, timeline.length, s.messagesEndRef,
    s.pendingMessageJumpRef, s.previousTimelineLengthRef, s.pendingChannelScrollRef, s.lastTimelineScrollTargetRef,
    s.timelinePinnedToBottomRef, s.timelineScrollRef, s.historyRefreshInFlightRef, s.timelineBottomStickUntilRef, s.timelineScrollTopRef,
  ]);

  const liveTraceActivity = useStableCallback((target: AgentTraceTarget) => {
    const channel = target.channelId ? s.realtimeChannels.get(target.channelId) : undefined;
    const instance = target.instanceId ? channel?.presence?.instances.get(presenceInstanceId(target.instanceId)) : undefined;
    if (instance) {
      return agentBusyTraceStaleActivity({
        agentId: target.id,
        channelId: target.channelId,
        events: s.agentStatusEvents,
        instance,
        name: target.name,
      }) || instance.activity || (instance.status === "busy" ? "Processing" : undefined);
    }
    return target.instanceId ? "Instance is no longer live" : undefined;
  });

  const openAgentTrace = useCallback((target: AgentTraceTarget) => {
    cancelAgentTraceHistoryBootstrap();
    setAgentTraceHistoryPanelState(null);
    setAgentTraceTarget(resolveAgentTraceTargetOwner({
      ...target,
      activity: target.activity ?? liveTraceActivity(target),
    }, s.realtimeAgents.getSnapshot()));
  }, [s.realtimeAgents, liveTraceActivity, cancelAgentTraceHistoryBootstrap, setAgentTraceHistoryPanelState, setAgentTraceTarget]);

  const closeAgentTrace = useCallback(() => {
    cancelAgentTraceHistoryBootstrap();
    setAgentTraceHistoryPanelState(null);
    setAgentTraceTarget(null);
  }, [cancelAgentTraceHistoryBootstrap, setAgentTraceHistoryPanelState, setAgentTraceTarget]);

  const { targetKey: agentTraceHistoryTargetKey, loadOlder: loadOlderAgentTrace } = useAgentTraceHistorySync({
    target: s.agentTraceTarget, token: s.token, revision: s.agentTraceHistoryBootstrapRevision,
    cancel: cancelAgentTraceHistoryBootstrap, syncRef: s.agentTraceHistoryBootstrapRef,
    setReplicas: s.setAgentTraceReplicas, setPanelState: setAgentTraceHistoryPanelState,
  });

  const localMentionContext = useMemo(() => localMentionContextFromDaemon(s.machineDaemons, s.desktopContext), [s.desktopContext, s.machineDaemons]);
  const localWorkspaces = useMemo(() => localWorkspacesForDesktop(s.projects, s.desktopContext), [s.desktopContext, s.projects]);
  const registrationCatalog = useAgentRegistrationCatalog(s.currentSpaceId ?? "", s.token ?? "", Boolean(s.currentSpaceId && s.token));
  const localManagedAgents = useMemo(() => buildLocalManagedAgents(registrationCatalog.data?.registrations ?? [], s.desktopContext), [s.desktopContext, registrationCatalog.data]);

  const [localMachineName, setLocalMachineName] = useState<string | null>();
  const readLocalMachineName = useCallback(async (machineId: string): Promise<string | null> => {
    if (!s.token) throw new UserFacingProblem("Sign in to name this machine.");
    const result = await xmatrixApiRequest<{ machineId: string; name: string | null }>({
      url: WEB_PROXY_ROUTES.machine_name(machineId), token: s.token,
    });
    if (result.machineId !== machineId) throw new UserFacingProblem("Could not verify this machine's name.");
    return result.name;
  }, [s.token]);

  useEffect(() => {
    setLocalMachineName(undefined);
    if (!s.token || !s.desktopContext?.machineId) return;
    let cancelled = false;
    void readLocalMachineName(s.desktopContext.machineId)
      .then((name) => { if (!cancelled) setLocalMachineName(name); })
      .catch((error) => { if (!cancelled) setLocalActionError(userErrorMessage(error, "Couldn't read this machine's name")); });
    return () => { cancelled = true; };
  }, [s.token, s.desktopContext?.machineId, readLocalMachineName, setLocalActionError]);

  /** Shared runner for desktop/local mutations with busy-key locking and consistent error reporting. */
  async function runLocalAction<T>(
    busyKey: string,
    fallbackError: Parameters<typeof userErrorMessage>[1] | ((err: unknown) => string | null),
    task: () => Promise<T>,
    onErrorReturn?: T,
  ): Promise<T | undefined> {
    setLocalActionBusy(busyKey);
    setLocalActionError(null);
    try {
      return await task();
    } catch (err) {
      setLocalActionError(typeof fallbackError === "function" ? fallbackError(err) : userErrorMessage(err, fallbackError));
      return onErrorReturn;
    } finally {
      setLocalActionBusy(null);
    }
  }

  async function saveLocalMachineName(machineId: string, name: string) {
    const result = await xmatrixApiRequest<{ machineId: string; name: string }>({
      url: WEB_PROXY_ROUTES.machine_name(machineId), token: s.token!, method: "POST", body: { name: name.trim() },
    });
    if (result.machineId !== machineId || !result.name) throw new UserFacingProblem("Could not confirm this machine's name.");
    setLocalMachineName(result.name);
  }

  async function nameLocalMachine(name: string) {
    if (!s.token || !s.desktopContext?.machineId || s.localActionBusy) return;
    const machineId = s.desktopContext.machineId;
    await runLocalAction("machine:name", "Couldn't name this machine", async () => {
      await saveLocalMachineName(machineId, name);
      const status = await s.desktopBridge?.startDaemon?.();
      if (status) setDesktopDaemonStatus(status);
    });
  }

  const localSetupReady = Boolean(s.user && localMachineName && s.desktopDaemonStatus?.state === "running" && localWorkspaces.length > 0 && localManagedAgents.length > 0);
  const machines = useMemo(() => buildMachineSummaries(s.machineDaemons, s.projects, s.desktopContext), [s.desktopContext, s.machineDaemons, s.projects]);

  const refreshLocalDesktopState = useCallback(async () => {
    const setup = await s.desktopBridge?.getSetupStatus?.().catch(() => null);
    if (setup) setDesktopSetupStatus(setup);
  }, [s.desktopBridge, setDesktopSetupStatus]);

  const refreshAgentPresetDiscoveries = useCallback(async () => {
    if (!s.desktopBridge?.discoverAgentPresets) return;
    setLoadingAgentPresetDiscoveries(true);
    setLocalActionError(null);
    try {
      setAgentPresetDiscoveries(await s.desktopBridge.discoverAgentPresets(AGENT_PRESETS));
    } catch (err) {
      setLocalActionError(userErrorMessage(err, "Couldn't discover local agents"));
    } finally {
      setLoadingAgentPresetDiscoveries(false);
    }
  }, [s.desktopBridge, setLocalActionError, setAgentPresetDiscoveries, setLoadingAgentPresetDiscoveries]);

  useEffect(() => {
    if (!s.desktopBridge?.discoverAgentPresets) {
      setAgentPresetDiscoveries([]);
      return;
    }
    void refreshAgentPresetDiscoveries();
  }, [s.desktopBridge, refreshAgentPresetDiscoveries, setAgentPresetDiscoveries]);

  const totalChannelMentionCount = useMemo(
    () => s.channels.reduce((total, channel) => total + (channel.attention?.unreadAttentionCount || 0), 0),
    [s.channels],
  );
  const windowTitle = `${s.view === "messages" && s.selectedChannel ? `#${channelTitle(s.selectedChannel)}` : viewLabels[s.view]} - xMatrix`;

  useEffect(() => {
    if (!s.desktopBridge) return;
    void s.desktopBridge.setTitle(windowTitle);
    document.title = windowTitle;
  }, [s.desktopBridge, windowTitle]);

  useEffect(() => {
    if (s.desktopBridge) void s.desktopBridge.setBadge({ mentionCount: totalChannelMentionCount });
  }, [s.desktopBridge, totalChannelMentionCount]);

  useEffect(() => s.desktopBridge?.onNotificationReply?.(({ channelId, body }) => {
    const currentToken = s.accessTokenRef.current;
    if (!currentToken || !channelId || !body.trim()) return;
    void fetch(WEB_PROXY_ROUTES.channel_messages(channelId), {
      method: "POST",
      headers: { Authorization: `Bearer ${currentToken}`, "content-type": "application/json" },
      body: JSON.stringify({ body, launch: true }),
      cache: "no-store",
    }).then(async (res) => {
      if (!res.ok) return;
      const payload = (await res.json().catch(() => ({}))) as { message?: unknown };
      if (!isValidChannelMessage(payload.message)) return;
      mergeAndRememberChannelHistory(channelId, [payload.message]);
      markChannelReadToSequence(channelId, payload.message.sequence);
    }).catch(() => undefined);
  }), [s.desktopBridge, fetch, markChannelReadToSequence, mergeAndRememberChannelHistory, s.accessTokenRef]);

  useEffect(() => {
    if (!s.desktopBridge) return;
    const knownIds = s.knownDesktopEventIdsRef.current;
    const newEvents = s.events.filter((event) => !knownIds.has(event.id));
    s.knownDesktopEventIdsRef.current = new Set(s.events.map((event) => event.id));
    if (knownIds.size === 0 || newEvents.length === 0 || (!document.hidden && document.hasFocus())) return;
    const visibleEvents = newEvents.filter((event) =>
      isNativeNotificationEvent(event) &&
      !nativeNotificationEventMessageIdWasHandled(event, s.nativeNotifiedMessageIdsRef.current) &&
      (event.type === "channel_mention" || event.channelId !== s.selectedChannelId),
    );
    if (visibleEvents.length === 0) return;
    const latest = visibleEvents[visibleEvents.length - 1];
    const latestChannel = latest.channelId ? s.channels.find((item) => item.id === latest.channelId) : undefined;
    markNativeMessageNotified(nativeNotificationEventMessageId(latest));
    void s.desktopBridge.notify({
      title: latestChannel ? channelTitle(latestChannel) : "xMatrix activity",
      body: latest.agentName ? `${latest.agentName} ${eventLabel(latest)}` : eventLabel(latest),
      url: notificationPathForEvent(latest, s.channels, s.spaces, s.routeSpaceId),
      channelId: latest.channelId,
    });
  }, [s.channels, s.desktopBridge, s.events, s.routeSpaceId, s.selectedChannelId, s.spaces, s.knownDesktopEventIdsRef, markNativeMessageNotified, s.nativeNotifiedMessageIdsRef]);

  useEffect(() => {
    const desktopBridge = s.desktopBridge;
    const firstSession = desktopDaemonNeedsFirstSession(s.desktopDaemonStatus, Boolean(desktopBridge?.installCli));
    if (
      !desktopBridge?.saveCliSession || !desktopBridge.startDaemon || !s.token ||
      !(firstSession || daemonStatusNeedsSessionSync(s.desktopDaemonStatus)) ||
      s.desktopCliSessionSyncTokenRef.current === s.token
    ) return;
    s.desktopCliSessionSyncTokenRef.current = s.token;

    let cancelled = false;
    const token = s.token;
    void trackDesktopSessionSync(
      () => exchangeDesktopCliSession(token).then((cliSession) => desktopBridge.saveCliSession?.(cliSession)),
      (err) => userErrorMessage(err, "Couldn't refresh the local daemon session") ?? "Couldn't refresh the local daemon session",
    ).then(async (saved) => {
      if (saved?.daemon === "owner-busy" || saved?.daemon === "restarting") {
        const context = await desktopBridge.getContext();
        if (!cancelled) setDesktopContext(context);
        return undefined;
      }
      if (firstSession) return desktopBridge.startDaemon?.();
      const context = await desktopBridge.getContext();
      if (cancelled) return undefined;
      setDesktopContext(context);
      if (!context.machineId) throw new UserFacingProblem("Update xMatrix to finish setting up this machine.");
      const name = await readLocalMachineName(context.machineId);
      if (cancelled) return undefined;
      setLocalMachineName(name);
      if (!name) {
        setDesktopDaemonStatus({
          state: "stopped",
          message: "Name this machine to continue setup.",
          updatedAt: new Date().toISOString(),
        });
        return undefined;
      }
      return desktopBridge.startDaemon?.();
    }).then((status) => {
      if (!cancelled && status) setDesktopDaemonStatus(status);
    }).catch((nextError) => {
      if (!cancelled) {
        setDesktopDaemonStatus({
          state: "error",
          message: userErrorMessage(nextError, "Couldn't refresh the local daemon session") ?? "",
          updatedAt: new Date().toISOString(),
        });
      }
    });
    return () => { cancelled = true; };
  }, [s.desktopBridge, s.desktopDaemonStatus, s.token, setDesktopContext, s.desktopCliSessionSyncTokenRef, setDesktopDaemonStatus, readLocalMachineName]);

  const daemonFailure = s.desktopDaemonStatus?.state === "running" ? undefined : s.desktopDaemonStatus?.failure;
  useEffect(() => {
    if (daemonFailure && s.desktopContext) reportDesktopDaemonFailure(s.token, daemonFailure, s.desktopContext);
  }, [daemonFailure, s.desktopContext, s.token]);

  useEffect(() => {
    if (!s.desktopBridge) return;
    let cancelled = false;
    const refreshDesktopContext = () => {
      void s.desktopBridge?.getContext().then((context) => { if (!cancelled) setDesktopContext(context); }).catch(() => undefined);
    };
    const handleUpdateStatus = (status: DesktopUpdateStatus | null | undefined) => {
      if (!status) return;
      setDesktopUpdateStatus(status);
      if (usesDesktopUpdater(s.desktopBridge?.platform) && desktopUpdaterNeedsManualReinstall({
        version: s.desktopBridge?.version,
        status,
      })) {
        openAppUpgradeWall();
      }
    };
    refreshDesktopContext();
    void refreshLocalDesktopState();
    void s.desktopBridge.getUpdateStatus?.().then((status) => {
      if (cancelled) return;
      handleUpdateStatus(status);
      if (
        status && usesDesktopUpdater(s.desktopBridge?.platform) &&
        desktopUpdaterNeedsQuietProbe({ version: s.desktopBridge?.version, status }) &&
        s.desktopBridge?.checkForUpdatesQuietly
      ) {
        void s.desktopBridge.checkForUpdatesQuietly().then((probed) => { if (!cancelled && probed) handleUpdateStatus(probed); }).catch(() => undefined);
      }
    }).catch(() => undefined);
    void s.desktopBridge.getDaemonStatus?.().then((status) => { if (!cancelled) setDesktopDaemonStatus(status); }).catch(() => undefined);
    const unsubscribeUpdate = s.desktopBridge.onUpdateStatus?.(handleUpdateStatus) || (() => undefined);
    const unsubscribeDaemon = s.desktopBridge.onDaemonStatus?.((status) => {
      setDesktopDaemonStatus(status);
      if (status.state === "running") refreshDesktopContext();
    }) || (() => undefined);
    return () => {
      cancelled = true;
      unsubscribeUpdate();
      unsubscribeDaemon();
    };
  }, [s.desktopBridge, refreshLocalDesktopState, setDesktopDaemonStatus, setDesktopContext, setDesktopUpdateStatus]);

  async function checkDesktopUpdates() {
    if (!s.desktopBridge || s.checkingDesktopUpdates) return;
    setCheckingDesktopUpdates(true);
    try {
      await safeCheckDesktopUpdates({
        bridge: s.desktopBridge,
        version: s.desktopContext?.version || s.desktopBridge.version || s.desktopUpdateStatus?.currentVersion,
        platform: s.desktopContext?.platform || s.desktopBridge.platform,
        currentStatus: s.desktopUpdateStatus,
        onStatus: setDesktopUpdateStatus,
      });
    } finally {
      setCheckingDesktopUpdates(false);
    }
  }

  async function installDesktopUpdate() {
    if (!s.desktopBridge?.installUpdate) return;
    setDesktopUpdateStatus((current) => optimisticDesktopUpdateInstallStatus(current));
    try {
      setDesktopUpdateStatus(await s.desktopBridge.installUpdate());
    } catch (error) {
      setDesktopUpdateStatus((current) => desktopUpdateErrorStatus(current, error));
    }
  }

  async function reconnectDesktopMachine(action: "connect" | "restart") {
    const bridge = s.desktopBridge;
    const start = action === "restart" ? bridge?.restartDaemon : bridge?.startDaemon;
    if (!bridge?.saveCliSession || !bridge.startDaemon || !start || !s.token || !s.user || s.localActionBusy) return false;
    return (await runLocalAction("machine:connect", "Couldn't refresh the local daemon session", async () => {
      const session = await exchangeDesktopCliSession(s.token!);
      const checkAccount = () => {
        if (session.user.id !== s.user?.id || (s.accessTokenRef.current && s.accessTokenRef.current !== s.token)) {
          throw new UserFacingProblem("Your account changed. Sign in again.");
        }
      };
      checkAccount();
      const contextBefore = await bridge.getContext();
      const localId = localSetupMachine(contextBefore, session.user.id);
      checkAccount();
      if (action === "connect" && localId && bridge.restartDaemon &&
        await rejoinDesktopMachine(bridge, s.token!, session.user.id, localId, () => {
          checkAccount();
          return true;
        })) return true;
      const switching = action === "restart" && contextBefore.sessionHandoff?.userId === session.user.id && contextBefore.sessionHandoff.daemon === "owner-busy";
      const payload = switching ? { ...session, forceReplaceOwner: true } : session;
      const saved = await bridge.saveCliSession!(payload);
      const context = await bridge.getContext();
      checkAccount();
      setDesktopContext(context);
      if (saved.daemon === "owner-busy") return false;
      const machineId = context.machineId;
      if (!saved.ok || !machineId || (saved.machineId && saved.machineId !== machineId)) {
        throw new UserFacingProblem("Update xMatrix to connect this computer.");
      }
      const name = await readLocalMachineName(machineId);
      checkAccount();
      if (name) {
        setLocalMachineName(name);
      } else {
        const hostname = context.hostname?.trim() || context.hostName?.trim();
        if (!hostname || saved.machineId !== machineId) throw new UserFacingProblem("Update xMatrix to finish setting up this machine.");
        await saveLocalMachineName(machineId, hostname);
        checkAccount();
        const retry = await bridge.saveCliSession!(payload);
        if (!retry.ok || retry.machineId !== machineId) throw new UserFacingProblem("The computer changed. Try again.");
      }
      const current = await bridge.getContext();
      checkAccount();
      if (current.machineId !== machineId) throw new UserFacingProblem("The computer changed. Try again.");
      if (saved.daemon !== "restarting") setDesktopDaemonStatus(await start());
      return true;
    }, false)) ?? false;
  }

  async function runDaemonControl(kind: "start" | "stop" | "restart") {
    const method = kind === "start" ? s.desktopBridge?.startDaemon : kind === "stop" ? s.desktopBridge?.stopDaemon : s.desktopBridge?.restartDaemon;
    if (!method) return;
    if (kind !== "stop" && !localMachineName) {
      setLocalActionError("Name this machine before starting the daemon.");
      return;
    }
    setDesktopDaemonStatus(await method());
  }
  const startDesktopDaemon = () => runDaemonControl("start");
  const stopDesktopDaemon = () => runDaemonControl("stop");
  const restartDesktopDaemon = () => runDaemonControl("restart");

  async function installDesktopCli() {
    if (!s.desktopBridge) return;
    if (!s.desktopBridge.installCli) {
      await s.desktopBridge.openCliInstall();
      return;
    }
    setDesktopDaemonStatus({
      state: "starting",
      message: "Installing the xMatrix CLI from this App...",
      updatedAt: new Date().toISOString(),
    });
    const result = await s.desktopBridge.installCli();
    if (!result.ok) {
      if (result.reason === "no-seed") await s.desktopBridge.openCliInstall();
      setDesktopDaemonStatus({
        state: "missing",
        message: result.message,
        updatedAt: new Date().toISOString(),
      });
      return;
    }
    const status = await s.desktopBridge.getDaemonStatus?.();
    if (status) setDesktopDaemonStatus(status);
  }

  async function addLocalWorkspace() {
    if (!s.token) {
      setLocalActionError("Sign in before adding a local directory.");
      return;
    }
    if (!s.desktopBridge?.chooseWorkspaceDirectory) {
      setLocalActionError("Update the desktop app to add local directories from this screen.");
      return;
    }
    await runLocalAction("workspace:add", "Couldn't add local directory", async () => {
      const candidate = await s.desktopBridge!.chooseWorkspaceDirectory!();
      if (!candidate) return;
      const workspace = await registerWorkspace(s.token!, candidate);
      setProjects((current) => sortProjects(replaceWorkspace(current, workspace)));
    });
  }

  async function importDiscoveredWorkspace(candidate: DesktopWorkspaceCandidate) {
    if (!s.token || s.localActionBusy) return;
    await runLocalAction(`workspace:import:${candidate.canonicalCwd}`, "Couldn't import workspace", async () => {
      const workspace = await registerWorkspace(s.token!, candidate);
      setProjects((current) => sortProjects(replaceWorkspace(current, workspace)));
    });
  }

  async function importDiscoveredAgent(discovery: DesktopAgentPresetDiscovery) {
    if (!s.token || s.localActionBusy) return;
    const preset = agentPresetOrCustom(discovery.presetId);
    setAgentConfigForm({
      ...emptyAgentConfigForm(),
      spaceId: s.currentSpaceId || "",
      presetId: preset.id,
      name: defaultAgentName(preset),
      runtime: preset.runtime || discovery.runtime,
      argsText: preset.defaultArgs.join("\n"),
    } as AgentConfigForm);
    setAgentConfigDialog({ source: "local-discovery" });
    setLocalActionError(null);
  }

  async function removeLocalWorkspace(workspace: SerializedWorkspace) {
    if (!s.token || s.localActionBusy || !window.confirm(`Remove local directory ${workspace.displayName}?`)) return;
    const key = workspaceKey(workspace);
    await runLocalAction(`workspace:remove:${key}`, "Couldn't remove local directory", async () => {
      await deleteWorkspace(s.token!, workspace);
      setProjects((current) => current.filter((item) => workspaceKey(item) !== key));
    });
  }

  async function revealLocalWorkspace(workspace: SerializedWorkspace) {
    if (!s.desktopBridge?.revealPath) return;
    setLocalActionError(null);
    if (!await s.desktopBridge.revealPath(workspace.canonicalCwd)) {
      setLocalActionError("Could not reveal the local directory path on this machine.");
    }
  }

  async function checkLocalRuntime(runtime: string) {
    if (!s.desktopBridge || s.localActionBusy || s.loadingAgentPresetDiscoveries) return;
    setRuntimeCheck(null);
    await runLocalAction(
      `runtime:${runtime}`,
      () => "The desktop app could not complete the check. Try scanning again.",
      async () => {
        const result = await checkLocalHarness(s.desktopBridge!, runtime);
        if ("presetId" in result) {
          setAgentPresetDiscoveries((rows) => rows.some((row) => row.presetId === result.presetId)
            ? rows.map((row) => (row.presetId === result.presetId ? result : row))
            : [...rows, result]);
          setRuntimeCheck({ presetId: result.presetId });
        } else {
          setRuntimeCheck(result);
        }
      },
    );
  }

  async function completeDesktopSetup() {
    if (!s.desktopBridge?.saveSetupStatus || !localSetupReady) return;
    await runLocalAction("setup:complete", "Couldn't save setup status", async () => {
      setDesktopSetupStatus(await s.desktopBridge!.saveSetupStatus!({
        setupVersion: DESKTOP_SETUP_VERSION,
        completedAt: new Date().toISOString(),
      }));
    });
  }

  function navigateWorkspacePath(nextPath: string, options: {
    view: AppView;
    spaceId?: string | null;
    pendingSpaceId?: string | null;
    channelId?: string | null;
    keepChannel?: boolean;
    clearPage?: boolean;
    clearHash?: boolean;
    replace?: boolean;
  }) {
    if (options.pendingSpaceId !== undefined) setPendingExplicitSpaceId(options.pendingSpaceId);
    if (options.spaceId !== undefined) setWorkingSpaceId(options.spaceId);
    setView(options.view);
    if (options.clearPage) s.setSelectedPageId(null);
    if (!options.keepChannel) {
      setSelectedChannelId(options.channelId ?? null);
      setMobileChannelDetailsOpen(false);
    }
    if (options.replace) replaceBrowserPath(nextPath);
    else pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
    if (options.clearHash) setBrowserHash("");
  }

  function openLocalAgentDiscovery() {
    const nextPath = appViewPath(s.selectedChannel, "local", s.currentSpaceId, s.spaces);
    navigateWorkspacePath(nextPath, { view: "local", keepChannel: true });
    void refreshAgentPresetDiscoveries();
  }

  function changeAppView(nextView: AppView, selection?: string, extra?: Readonly<Record<string, string>>) {
    const keepSelectedChannel = nextView === "messages" && s.view === "messages" && !s.selectedPageId;
    const keepSelectedPage = !s.isMobileViewportRef.current && nextView !== "messages";
    const viewPath = appViewPath(keepSelectedChannel ? s.selectedChannel : null, nextView, s.currentSpaceId, s.spaces);
    const nextPath = selection && isAppSelectionView(nextView)
      ? `${viewPath}?${appViewSelectionQuery(nextView, selection, extra)}`
      : viewPath;
    navigateWorkspacePath(nextPath, {
      view: nextView,
      keepChannel: keepSelectedChannel,
      clearPage: !keepSelectedPage,
    });
  }

  function openHarnessProfile(harness: string) {
    changeAppView("agents", agentHarnessSelectionId(harness), { edit: "profile" });
  }

  function openHumanProfile(userId?: string, spaceId?: string) {
    setProfileUserId(userId && userId !== s.user?.id ? userId : null);
    if (!spaceId || spaceId === s.currentSpaceId) {
      changeAppView("profile");
      return;
    }
    navigateWorkspacePath(appViewPath(null, "profile", spaceId, s.spaces), {
      view: "profile",
      spaceId,
      pendingSpaceId: spaceId,
    });
  }

  function openAppsForSpace(spaceId: string) {
    navigateWorkspacePath(appViewPath(null, "apps", spaceId, s.spaces), {
      view: "apps",
      spaceId,
      pendingSpaceId: spaceId,
    });
  }

  function backToMore() {
    navigateWorkspacePath(appViewPath(null, "more", s.currentSpaceId, s.spaces), {
      view: "more",
      replace: true,
    });
  }

  function selectSpace(spaceId: string) {
    s.fastChannelSwitchStore.cancel();
    navigateWorkspacePath(`${spaceAppPath(spaceId, s.spaces)}/channels`, {
      view: "messages", spaceId, pendingSpaceId: spaceId, clearHash: true,
    });
  }

  function openMigratedSpacePages(space: SerializedSpace) {
    const nextSpaces = replaceSpace(s.spaces, space);
    s.spacesRef.current = nextSpaces;
    setSpaces((current) => replaceSpace(current, space));
    const userId = s.authenticatedUserId || "anonymous";
    const spacesKey = xmatrixQueryKeys.spaces({ userId });
    queryClient.setQueryData<SerializedSpace[]>(spacesKey, (current) => replaceSpace(current ?? [], space));
    void queryClient.invalidateQueries({ queryKey: spacesKey });
    for (const domain of ["page-tree", "page-document", "page-links"] as const) {
      void queryClient.invalidateQueries({
        queryKey: xmatrixQueryKeys.domain({ userId }, domain, [space.id]),
        refetchType: "all",
      });
    }
    const nextPath = `${spaceAppPath(space.id, nextSpaces)}/pages`;
    const nextRouteSpaceId = resolveSpaceRouteKey(nextSpaces, appRouteInfo(nextPath).spaceKey);
    navigateWorkspacePath(nextPath, {
      view: "pages",
      spaceId: space.id,
      pendingSpaceId: nextRouteSpaceId === space.id ? null : space.id,
      clearPage: true,
      clearHash: true,
    });
  }

  const { openMobileChannelDetails, closeMobileChannelDetails, backToChannelList } = createMobileChannelHistoryNavigation({
    mobileChannelDetailsOpen: s.mobileChannelDetailsOpen,
    setMobileChannelDetailsOpen,
    selectedChannel: s.selectedChannel,
    selectedChannelIdRef: s.selectedChannelIdRef,
    currentSpaceId: s.currentSpaceId,
    spaces: s.spaces,
    setSelectedChannelId,
    setBrowserPath,
    setBrowserHash,
    runMobileScreenTransition,
  });

  function navigateToChannel(
    channelId: string,
    messageId?: string,
    sequence?: number,
    documentAddress?: ChannelDocumentFragment,
    options?: { readonly includeUrlHash?: boolean },
  ) {
    const channelInState = s.realtimeChannels.get(channelId);
    const channel = channelInState || s.channelsRef.current.find((current) => current.id === channelId);
    if (!channel) return;
    const resolvedAddress: ChannelDocumentFragment | undefined = documentAddress ?? (messageId ? {
      kind: "block",
      blockId: messageId,
    } : undefined);
    const hasDocumentTarget = Boolean(resolvedAddress);
    const includeUrlHash = options?.includeUrlHash ?? true;
    if (s.composingConversation) setComposingConversation(false);
    const changingChannel = s.selectedChannelIdRef.current !== channelId;
    if (changingChannel) s.noteChannelSwitchIntent(channelId);
    const navigationSpaces = channelInState ? s.spaces : s.spacesRef.current;
    const nextHash = resolvedAddress && includeUrlHash ? formatChannelDocumentHash(resolvedAddress) : "";
    const nextPath = `${channelAppPath(channel, navigationSpaces)}${nextHash}`;

    const commitNavigation = () => {
      sendHumanChannelFocus({
        channelId, socket: s.relaySocketRef.current, connected: s.relayPushConnectedRef.current,
        selectedChannelIdRef: s.selectedChannelIdRef, historyChannelIdRef: s.historyChannelIdRef,
        lastHumanFocusRequestRef: s.lastHumanFocusRequestRef, channelLive: s.channelLive,
        historyBook: s.historyBook, getAuthoritativeHistoryHead: s.getAuthoritativeHistoryHead,
      });
      const hasImmediateHistory = Boolean(s.mobileListFixture?.history[channelId] || s.historyBook.has(channelId));
      const nextRouteSpaceId = resolveSpaceRouteKey(navigationSpaces, appRouteInfo(nextPath).spaceKey);
      setView("messages");
      setComposingConversation(false);
      setMobileChannelDetailsOpen(false);
      setPendingExplicitSpaceId(nextRouteSpaceId === channel.spaceId ? null : channel.spaceId);
      setWorkingSpaceId(channel.spaceId);
      setHistoryError(null);
      setLoadingHistory(!hasImmediateHistory);
      setSelectedChannelId(channelId);
      s.viewRef.current = "messages";
      s.selectedChannelIdRef.current = channelId;
      setWorkspaceSearchOpen(false);
      pushBrowserPath(nextPath, {});
      setBrowserPath(nextPath);
      if (nextHash) setBrowserHash(nextHash);
      if (resolvedAddress?.kind === "heading") {
        queueMessageJump(channelId, resolvedAddress.blockId, sequence, undefined, {
          kind: "heading",
          headingIndexInMessage: resolvedAddress.headingIndex,
        });
      } else if (resolvedAddress?.kind === "block") {
        const channelHead = channelCatalogHeadSequence(channel);
        const stalePreviewTarget = !includeUrlHash && resolvedAddress.blockId !== channel.lastMessage?.messageId &&
          typeof sequence === "number" && typeof channelHead === "number" && sequence < channelHead;
        if (stalePreviewTarget) cancelMessageJump();
        else queueMessageJump(channelId, resolvedAddress.blockId, sequence, undefined, undefined, includeUrlHash ? "explicit" : "preview");
      } else if (resolvedAddress?.kind === "section") {
        s.pendingMessageJumpRef.current = null;
        s.pendingChannelScrollRef.current = null;
      } else {
        cancelMessageJump();
      }
    };

    if (changingChannel) {
      const existingTargetDraft = !hasDocumentTarget && !s.isMobileViewportRef.current ? composerDraftAtom.read(channelKey(channelId)) : null;
      const hasExistingTargetDraft = Boolean(
        existingTargetDraft && (existingTargetDraft.text.length > 0 || existingTargetDraft.attachments.length > 0 || existingTargetDraft.replyTarget !== null || existingTargetDraft.discussionQuote !== null),
      );
      const nextRouteSpaceIdForSwitch = resolveSpaceRouteKey(navigationSpaces, appRouteInfo(nextPath).spaceKey);
      const isCleanPreviewBlockTarget = !hasDocumentTarget || (!includeUrlHash && resolvedAddress?.kind === "block");
      const canStageFastFrame0Switch = Boolean(
        channelInState && !s.isMobileViewportRef.current && !s.mobileListFixture && !isExtensionCompanion() &&
        s.viewRef.current === "messages" && !s.composingConversation && s.selectedPageId === null &&
        channel.spaceId === s.currentSpaceId && nextRouteSpaceIdForSwitch === channel.spaceId &&
        isCleanPreviewBlockTarget && !nextHash && !hasExistingTargetDraft &&
        !isThreadChannel(channel) && !(s.selectedChannel && isThreadChannel(s.selectedChannel)) &&
        !s.historyBook.hasLocalChanges(channelId),
      );
      if (canStageFastFrame0Switch) {
        const pendingPreviewTarget = !includeUrlHash && resolvedAddress?.kind === "block"
          ? {
            messageId: resolvedAddress.blockId,
            ...(sequence !== undefined ? { sequence } : {}),
            source: "preview" as const,
          }
          : null;
        const prepared = s.prepareFastChannelSwitch(channelId, channelInState!, pendingPreviewTarget);
        const tailMsgId = prepared?.heldWindow.messages[prepared.heldWindow.messages.length - 1]?.messageId;
        const effectiveTargetId = prepared?.openingJumpTarget?.messageId;
        if (
          prepared &&
          (!hasDocumentTarget || (resolvedAddress?.kind === "block" && resolvedAddress.blockId === tailMsgId)) &&
          (!effectiveTargetId || effectiveTargetId === tailMsgId)
        ) {
          if (prewarmTimerRef.current && typeof window !== "undefined") {
            window.clearTimeout(prewarmTimerRef.current);
            prewarmTimerRef.current = 0;
          }
          s.selectedChannelIdRef.current = channelId;
          s.fastChannelSwitchStore.stage(
            {
              channel: channelInState!,
              timeline: buildSnapshotTimeline(channelId, channelInState!, prepared.heldWindow.messages, s.user, s.channelReadCounts, s.currentSpace?.members),
              hasOlderMessages: prepared.heldWindow.hasOlderMessages,
              openingFrameVersion: prepared.openingFrameVersion,
              openingJumpTarget: prepared.openingJumpTarget ?? undefined,
            },
            commitNavigation,
          );
          return;
        }
      }
      s.fastChannelSwitchStore.cancel();
      runMobileScreenTransition("forward", commitNavigation);
    } else {
      if (s.fastChannelSwitchStore.getSnapshot()?.channel.id === channelId) {
        s.fastChannelSwitchStore.flush();
        return;
      }
      s.fastChannelSwitchStore.cancel();
      commitNavigation();
    }
  }

  const copyChannelLink = useCallback(async (channel: ChannelSnapshot): Promise<void> => {
    await copyTextToClipboard(absoluteChannelUrl(channel, s.spacesRef.current));
  }, [s.spacesRef]);

  const retryChannelCreateRef = useRef(new Map<string, (token: string) => Promise<ChannelSnapshot>>());
  const pendingEmbedChannelCreateRef = useRef<Map<string, EmbedOutboxChannelCreate>>(new Map());
  const isPermanentOutboxRefusal = (err: unknown): boolean => (
    err instanceof XMatrixApiError && err.status >= 400 && err.status < 500 && ![401, 408, 429].includes(err.status)
  );

  async function beginConversation(
    request: ConversationRequest,
    options?: { requestKey?: string },
  ): Promise<{ channel: ChannelSnapshot; created: Promise<ChannelSnapshot> }> {
    const token = s.token;
    const userId = s.user?.id;
    if (!token || !userId) throw new UserFacingProblem("Sign in again to start a conversation");
    const requestKey = options?.requestKey || crypto.randomUUID();
    const channel = await plannedConversation({ ...request, userId, requestKey });
    const releaseCreatingChannel = () => {
      s.setCreatingChannelIds((current) => {
        const next = new Set(current);
        next.delete(channel.id);
        return next;
      });
    };
    if (isExtensionCompanion()) {
      pendingEmbedChannelCreateRef.current.set(channel.id, {
        requestKey, spaceId: request.spaceId, memberName: request.memberName, mode: request.mode,
        ...("name" in request ? {
          name: request.name,
          metadata: request.metadata,
        } : {
          body: request.body,
          ...(request.metadata ? { metadata: request.metadata } : {}),
        }),
      });
    }
    setChannels((current) => (current.some((item) => item.id === channel.id) ? current : replaceChannel(current, channel)));
    const createOrRecover = (attemptToken: string): Promise<ChannelSnapshot> => {
      const active = s.channelCreationsRef.current.get(channel.id);
      if (active) return active;
      const created = createConversation({ ...request, token: attemptToken, requestKey }).catch(async (error: unknown) => {
        const result = await fetchChannelCatalogResolve({
          token: attemptToken,
          spaceId: channel.spaceId,
          channelIds: [channel.id],
          includeParticipants: false,
          signal: AbortSignal.timeout(5_000),
        }).catch(() => null);
        const confirmed = result?.channels.find((item) => item.id === channel.id);
        if (confirmed) return confirmed;
        if (result && isPermanentOutboxRefusal(error)) {
          retryChannelCreateRef.current.delete(channel.id);
          pendingEmbedChannelCreateRef.current.delete(channel.id);
          setChannels((current) => current.filter((item) => item.id !== channel.id));
          if (s.selectedChannelIdRef.current === channel.id) setSelectedChannelId(null);
          releaseCreatingChannel();
        }
        throw error;
      }).then((committed) => {
        if (committed.historyHeadSequence === 0 && !s.historyBook.has(committed.id)) {
          s.historyBook.merge(committed.id, [], false);
          recordHistoryTailBase(committed.id);
          applyChannelOpenBundleToCaches(queryClient, userId, {
            channelId: committed.id, spaceId: committed.spaceId, evaluationTraces: [],
            pendingCrossSpaceReads: [], connectorActionRequests: [], outline: { entries: [] },
          });
        }
        s.noteAuthoritativeHistoryHead(committed.id, committed.historyHeadSequence ?? 0);
        setChannels((current) => replaceChannel(current, committed));
        s.broadcastChannelUpsert(committed);
        retryChannelCreateRef.current.delete(channel.id);
        pendingEmbedChannelCreateRef.current.delete(channel.id);
        releaseCreatingChannel();
        announceCatalogChange({ kind: "structure", spaceId: committed.spaceId });
        return committed;
      }).finally(() => s.channelCreationsRef.current.delete(channel.id));
      s.channelCreationsRef.current.set(channel.id, created);
      s.setCreatingChannelIds((current) => new Set(current).add(channel.id));
      return created;
    };
    retryChannelCreateRef.current.set(channel.id, createOrRecover);
    return { channel, created: createOrRecover(token) };
  }

  const sendInConversation = async (channel: ChannelSnapshot, body: string) =>
    deliverOutgoingMessage(channel, { body, attachments: [], appMentions: parseAppMentions(body, APP_CONNECTORS) });

  function seedComposer(conversationId: string, seed: { quote?: DiscussionQuote }) {
    if (seed.quote) {
      composerDraftAtom.updateChannel(channelKey(conversationId), (draft) => patchDraft(draft, { discussionQuote: seed.quote }), { persist: "none" });
    }
  }

  const {
    openPage,
    closePage,
    startPageConversation,
    openPageConversation,
    closePageConversation,
  } = pageShellActions({
    token: s.token,
    user: s.user,
    view: s.view,
    beginConversation,
    selectedPageId: s.selectedPageId,
    selectedChannelId: s.selectedChannelId,
    currentSpaceId: s.currentSpaceId,
    spaces: s.spaces,
    setView,
    setSelectedPageId: s.setSelectedPageId,
    setSelectedChannelId,
    setBrowserPath,
    setBrowserHash,
    setWorkingSpaceId,
    setPendingExplicitSpaceId,
    focusComposer: () => {},
    seedComposer,
    jumpToMessage: queueMessageJump,
    runMobileScreenTransition: s.runMobileScreenTransition,
    deliver: sendInConversation,
  });

  const pendingEmbedStartRef = useRef<EmbedStartConversation | null>(null);
  const rawComposerBodyByClientIdRef = useRef(new Map<string, string>());

  const handleEmbedStartConversation = useStableCallback(async (start: EmbedStartConversation) => {
    const claimKey = ["embed-start-claimed", start.id] as const;
    if (queryClient.getQueryData<boolean>(claimKey)) return;
    const targetSpaceId = start.spaceId || s.currentSpaceId;
    if (!s.token || !s.user || !targetSpaceId) {
      pendingEmbedStartRef.current = start;
      return;
    }
    queryClient.setQueryData(claimKey, true);
    pendingEmbedStartRef.current = null;
    const reportEmbedFailure = (err: unknown) => {
      if (start.clientMessageId && isPermanentOutboxRefusal(err)) announceEmbedOutboxAck(start.clientMessageId);
      announceEmbedClearPageThread({
        draft: start.rawQuestion || start.body,
        error: userErrorMessage(err, "Couldn't start the conversation") ?? undefined,
      });
    };
    try {
      const embedRequest: ConversationRequest = start.title
        ? {
          spaceId: targetSpaceId,
          memberName: s.user.name || s.user.email || "Human",
          name: start.title,
          mode: "open",
          metadata: { autoName: true, createdBy: "chrome-extension" },
        }
        : {
          spaceId: targetSpaceId,
          memberName: s.user.name || s.user.email || "Human",
          body: start.body,
          mode: "open",
          metadata: { createdBy: "chrome-extension" },
        };
      const { channel, created } = await beginConversation(embedRequest, start.requestKey ? { requestKey: start.requestKey } : undefined);
      const announceThread = (ch: ChannelSnapshot) => announceEmbedPageThread({
        path: `/app/${ch.spaceId}/channels/${ch.id}`,
        title: ch.name || start.title || "",
        href: start.href ?? "",
        recordRecent: true,
      });
      announceThread(channel);
      created.then(announceThread).catch(reportEmbedFailure);
      await sendNewConversationMessage(
        channel,
        {
          body: start.body,
          attachments: [],
          ...(start.launch === false ? { launch: false } : {}),
          invocationSelections: start.invocationSelections,
        },
        start.clientMessageId ? { clientMessageId: start.clientMessageId } : undefined,
      );
    } catch (err) {
      reportEmbedFailure(err);
    }
  });

  useEffect(() => { announceEmbedReady(); }, []);
  useEffect(() => subscribeEmbedStartConversation((start) => void handleEmbedStartConversation(start)), [handleEmbedStartConversation]);
  useEffect(() => {
    const queued = pendingEmbedStartRef.current;
    if (!queued || !s.token || !s.user || !(queued.spaceId || s.currentSpaceId)) return;
    pendingEmbedStartRef.current = null;
    void handleEmbedStartConversation(queued);
  }, [s.token, s.user, s.currentSpaceId, handleEmbedStartConversation]);

  const shownSpaceId = s.currentSpace?.id;
  const shownSpaceName = s.currentSpace?.name;
  useEffect(() => {
    if (shownSpaceId && shownSpaceName) announceEmbedSpace({ id: shownSpaceId, name: shownSpaceName });
  }, [shownSpaceId, shownSpaceName]);

  const handleEmbedOpen = useStableCallback((
    path: string,
    channel?: SerializedChannel,
    pending?: EmbedPendingMessage,
  ) => {
    if (path === "/app/new" || path === "/app") {
      openNewConversation();
      return true;
    }
    if (channel && !s.realtimeChannels.get(channel.id)) {
      const opened = decodeChannelSnapshot(channel);
      setChannels((current) => (current.some((item) => item.id === opened.id) ? current : [opened, ...current]));
    }
    const shown = openInternalAppLink(new URL(path, appAddressOrigin()).toString());
    const channelId = path.split("#")[0]?.split("/channels/")[1];
    if (pending && channelId) showExtensionPendingMessage(decodeURIComponent(channelId), pending);
    return shown;
  });

  function showExtensionPendingMessage(channelId: string, pending: EmbedPendingMessage) {
    const { clientMessageId, body, metadata } = pending;
    if (
      s.outgoingMessagesRef.current.some((item) => item.clientMessageId === clientMessageId) ||
      [...s.outboundClientIdsByMessageIdRef.current.values()].includes(clientMessageId) ||
      s.historyBook.get(channelId)?.messages.some((message) => message.messageId === clientMessageId)
    ) return;
    const outgoing: OutgoingMessage = {
      clientMessageId, channelId, body, attachments: [], appMentions: parseAppMentions(body, APP_CONNECTORS),
      ...(metadata ? { metadata } : {}), sentAt: new Date().toISOString(), status: "pending",
    };
    setOutgoingMessages((current) => [...current, outgoing]);
    void reconcileUnconfirmedSend(channelId, clientMessageId);
    setTimeout(() => {
      setOutgoingMessages((current) => current.map((item) =>
        item.clientMessageId === clientMessageId && item.status === "pending"
          ? { ...item, status: "failed", error: "The question did not reach xMatrix" }
          : item));
    }, 45_000);
  }
  useEffect(() => subscribeEmbedOpen(handleEmbedOpen), [handleEmbedOpen]);

  function openInternalAppLink(href: string): boolean {
    const pageLink = parseInternalPageLink(href, appAddressHref());
    if (pageLink) {
      if (pageLink.pageId) {
        const spaceId = resolveSpaceRouteKey(s.spacesRef.current, pageLink.spaceKey);
        openPage(pageLink.pageId, {
          ...(spaceId ? { spaceId } : {}),
          ...(pageLink.hash ? { hash: pageLink.hash } : {}),
        });
        return true;
      }
      if (pageLink.publicId) {
        void openInternalShortPageLink(pageLink.publicId, pageLink.hash, href);
        return true;
      }
    }
    const internalLink = parseInternalChannelLink(href, appAddressHref());
    if (internalLink) {
      void openInternalChannelLink(internalLink, href);
      return true;
    }
    return false;
  }

  async function openInternalShortPageLink(
    publicId: string,
    hash: string | undefined,
    fallbackHref: string,
  ): Promise<void> {
    if (!s.token) {
      window.open(fallbackHref, "_blank", "noopener,noreferrer");
      return;
    }
    try {
      const { target } = await pageApi.resolveShare("page", publicId, s.token);
      if (target.audience === "member") {
        setHistoryError(null);
        openPage(target.targetId, { spaceId: target.spaceId, ...(hash ? { hash } : {}) });
        return;
      }
      window.open(new URL(`/p/${encodeURIComponent(publicId)}${hash ?? ""}`, appAddressOrigin()).toString(), "_blank", "noopener,noreferrer");
    } catch (error) {
      setHistoryError(error instanceof XMatrixApiError && error.status === 404
        ? "This page does not exist or you do not have access to it."
        : userErrorMessage(error, "Couldn't open this page link"));
    }
  }

  async function openInternalChannelLink(link: {
    spaceKey: string | null;
    channelKey: string;
    publicId?: string;
    documentAddress?: ChannelDocumentFragment;
    messageId?: string;
  }, fallbackHref?: string): Promise<void> {
    const currentSpaceId = resolveSpaceRouteKey(s.spacesRef.current, link.spaceKey);
    const currentChannel = resolveChannelRouteKey(s.channelsRef.current, link.publicId || link.channelKey, currentSpaceId);
    if (currentChannel) {
      setHistoryError(null);
      navigateToChannel(currentChannel.id, link.messageId, undefined, link.documentAddress);
      return;
    }
    if (!s.token) {
      if (fallbackHref && link.publicId) window.open(fallbackHref, "_blank", "noopener,noreferrer");
      else setHistoryError("Sign in to open this channel link.");
      return;
    }
    try {
      const openResolvedChannel = (resolvedChannel: ChannelSnapshot) => {
        setChannels((current) => replaceChannel(current, resolvedChannel));
        setHistoryError(null);
        navigateToChannel(resolvedChannel.id, link.messageId, undefined, link.documentAddress);
      };
      const commitRefreshedCatalogTarget = (
        nextChannels: ChannelSnapshot[],
        nextSpaces: SerializedSpace[],
        found: ChannelSnapshot | null,
      ) => {
        if (!found) {
          setHistoryError("This channel does not exist or you do not have access to it.");
          return;
        }
        setChannels(nextChannels);
        s.spacesRef.current = nextSpaces;
        setSpaces(nextSpaces);
        setHistoryError(null);
        navigateToChannel(found.id, link.messageId, undefined, link.documentAddress);
      };

      if (link.publicId) {
        const { target } = await pageApi.resolveShare("channel", link.publicId, s.token);
        if (target.audience !== "member") {
          const hash = link.documentAddress ? formatChannelDocumentHash(link.documentAddress) : "";
          window.open(new URL(`/f/${encodeURIComponent(link.publicId)}${hash}`, appAddressOrigin()).toString(), "_blank", "noopener,noreferrer");
          return;
        }
        s.preloadChannelHistory(target.targetId);
        const resolved = await fetchChannelCatalogResolve({
          token: s.token, spaceId: target.spaceId, channelIds: [target.targetId], includeParticipants: true,
        }).catch(() => null);
        const found = resolved?.channels.find((ch) => ch.id === target.targetId) ?? null;
        if (found) {
          openResolvedChannel(found);
          return;
        }
        const [nextChannels, nextSpaces] = await Promise.all([fetchChannels(s.token), fetchSpaces(s.token)]);
        commitRefreshedCatalogTarget(nextChannels, nextSpaces, nextChannels.find((ch) => ch.id === target.targetId) ?? null);
        return;
      }

      if (currentSpaceId) {
        const isExactChannelId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(link.channelKey);
        if (isExactChannelId) s.preloadChannelHistory(link.channelKey);
        const resolved = await fetchChannelCatalogResolve({
          token: s.token, spaceId: currentSpaceId, channelIds: isExactChannelId ? [link.channelKey] : [],
          ...(isExactChannelId ? {} : { routeToken: link.channelKey }), includeParticipants: true,
        }).catch(() => null);
        const found = resolved ? resolveChannelRouteKey(resolved.channels, link.channelKey, currentSpaceId) : null;
        if (found) {
          openResolvedChannel(found);
          return;
        }
      }
      const [nextChannels, nextSpaces] = await Promise.all([fetchChannels(s.token), fetchSpaces(s.token)]);
      const nextSpaceId = resolveSpaceRouteKey(nextSpaces, link.spaceKey);
      commitRefreshedCatalogTarget(nextChannels, nextSpaces, resolveChannelRouteKey(nextChannels, link.channelKey, nextSpaceId));
    } catch (error) {
      setHistoryError(error instanceof XMatrixApiError && error.status === 404
        ? "This channel does not exist or you do not have access to it."
        : userErrorMessage(error, "Couldn't open this channel link"));
    }
  }

  async function requestHub<T extends object>(
    url: string,
    request: { method: "POST" | "PATCH" | "DELETE"; body?: unknown },
    complete: (payload: T) => boolean = () => true,
  ): Promise<T> {
    const res = await fetch(url, {
      method: request.method,
      headers: {
        Authorization: `Bearer ${s.token}`,
        ...(request.body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
      cache: "no-store",
    });
    if (!res.ok) throw await errorFromResponse(res);
    const payload = (await res.json().catch(() => ({}))) as T;
    if (!complete(payload)) throw unexpectedResponse("The result");
    return payload;
  }

  async function applySpaceChange(url: string, request: {
    method: "POST" | "PATCH" | "DELETE";
    body?: unknown
  }): Promise<SerializedSpace> {
    const { space } = await requestHub<{ space?: SerializedSpace }>(url, request, (payload) => Boolean(payload.space));
    setSpaces((current) => replaceSpace(current, space!));
    return space!;
  }

  async function updateSpacePreferredLanguage(spaceId: string, language: "zh" | "en" | "") {
    if (!s.token) throw new UserFacingProblem("Sign in before updating the space");
    const space = s.spaces.find((item) => item.id === spaceId);
    if (!space) throw new UserFacingProblem("Space not found");
    const metadata = { ...space.metadata };
    if (language) {
      metadata.locale = {
        defaultLocale: language === "zh" ? "zh-CN" : "en",
        supportedLocales: ["zh-CN", "en"],
      };
      metadata.preferredLanguage = language;
    } else {
      delete metadata.locale;
      delete metadata.preferredLanguage;
    }
    await applySpaceChange(WEB_PROXY_ROUTES.space(spaceId), { method: "PATCH", body: { metadata } });
  }

  async function updateSpaceMemberPermissions(spaceId: string, patch: Partial<SpaceMemberPermissions>): Promise<void> {
    if (!s.token) throw new UserFacingProblem("Sign in before updating Space member permissions");
    await applySpaceChange(WEB_PROXY_ROUTES.space_member_permissions(spaceId), {
      method: "PATCH",
      body: patch,
    });
  }

  async function renameSpace(spaceId: string, name: string) {
    if (!s.token || s.renamingSpaceId) return;
    const nextName = name.trim();
    if (!nextName) {
      setSpacesError("Workspace name cannot be empty");
      return;
    }
    setRenamingSpaceId(spaceId);
    setSpacesError(null);
    try {
      const space = await applySpaceChange(WEB_PROXY_ROUTES.space(spaceId), {
        method: "PATCH",
        body: { name: nextName },
      });
      if (s.currentSpaceId === space.id) {
        const nextPath = appViewPath(s.selectedChannel, s.view, space.id, replaceSpace(s.spaces, space));
        pushBrowserPath(nextPath);
        setBrowserPath(nextPath);
      }
    } catch (err) {
      setSpacesError(userErrorMessage(err, "Couldn't rename the Space"));
    } finally {
      setRenamingSpaceId(null);
    }
  }

  async function deleteSpace(spaceId: string): Promise<{ purgeAfter: string }> {
    if (!s.token) throw new UserFacingProblem("Sign in before deleting a Space");
    const { deletion } = await requestHub<{ deletion?: { purgeAfter?: unknown } }>(
      WEB_PROXY_ROUTES.space(spaceId), { method: "DELETE" }, (payload) => typeof payload.deletion?.purgeAfter === "string",
    );
    const remaining = s.spaces.filter((space) => space.id !== spaceId);
    setSpaces(remaining);
    if (s.currentSpaceId === spaceId) {
      const nextPath = appViewPath(null, s.view, remaining[0]?.id ?? null, remaining);
      pushBrowserPath(nextPath);
      setBrowserPath(nextPath);
    }
    return { purgeAfter: deletion!.purgeAfter as string };
  }

  async function restoreSpace(spaceId: string): Promise<void> {
    if (!s.token) throw new UserFacingProblem("Sign in before restoring a Space");
    await requireResponseOk(await fetch(WEB_PROXY_ROUTES.space_restore(spaceId), {
      method: "POST", headers: { Authorization: `Bearer ${s.token}` }, cache: "no-store",
    }));
    await refreshWorkspace();
  }

  async function refreshWorkspace() {
    if (s.mobileListFixture) {
      setChannels(s.mobileListFixture.channels);
      setSpaces(s.mobileListFixture.spaces);
      setChannelReadCounts(s.mobileListFixture.readCounts);
      setChannelReadCountsBaselineReady(true);
      setLoadingWorkspace(false);
      setError(null);
      setSpacesError(null);
      return;
    }
    if (!s.token) return;
    setLoadingWorkspace(true);
    try {
      const [nextChannels, nextEvents, nextSpaces, nextProjects] = await Promise.all([
        fetchChannels(s.token), fetchEvents(s.token, EVENT_LIMIT), fetchSpaces(s.token), fetchProjects(s.token),
      ]);
      reconcileAgentTraceChannelAccess(nextChannels);
      setChannels(nextChannels);
      setSpaces(nextSpaces);
      setProjects(nextProjects);
      setEvents(nextEvents.filter((event) => !isLlmTraceEvent(event)));
      setError(null);
      setSpacesError(null);
    } catch (err) {
      setError(userErrorMessage(err, "Couldn't load your workspace"));
    } finally {
      setLoadingWorkspace(false);
    }
  }

  function openNewConversation() {
    setComposingConversation(true);
    setView("messages");
  }

  async function createNewConversation(
    body: string,
    mode: "open" | "closed",
    failed?: (error: unknown) => void,
    customName?: string,
    standbyCollaborator?: ChannelStandbyCollaboratorHint,
  ) {
    if (!s.token || !s.user || !s.currentSpaceId) throw new UserFacingProblem("Choose a Space first");
    const explicitName = customName?.trim() || "";
    const extraMeta: Record<string, unknown> = {
      ...(isExtensionCompanion() ? { createdBy: "chrome-extension" } : {}),
      ...(standbyCollaborator ? { standbyCollaborator } : {}),
    };
    const { channel, created } = await beginConversation({
      spaceId: s.currentSpaceId,
      memberName: s.user.name || s.user.email || "Human",
      mode,
      ...(explicitName ? {
        name: explicitName,
        metadata: extraMeta,
      } : {
        body,
        ...(Object.keys(extraMeta).length ? { metadata: extraMeta } : {}),
      }),
    });
    created.catch((error: unknown) => {
      if (!retryChannelCreateRef.current.has(channel.id)) failed?.(error);
    });
    return channel;
  }

  function activateCreatedConversation(channel: ChannelSnapshot) {
    setChannels((current) => (current.some((item) => item.id === channel.id) ? current : replaceChannel(current, channel)));
    setComposingConversation(false);
    navigateWorkspacePath(channelAppPath(channel, s.spaces), {
      view: "messages", spaceId: channel.spaceId, pendingSpaceId: channel.spaceId, channelId: channel.id,
    });
  }

  async function sendNewConversationMessage(
    channel: ChannelSnapshot,
    snapshot: ComposerSendSnapshot,
    options?: {
      clientMessageId?: string;
      deferChannelSwitch?: boolean;
      silentPending?: boolean;
      onFailure?: (message: string | undefined, error: unknown) => void;
    },
  ) {
    if (!s.token) throw new UserFacingProblem("Sign in again to send");
    if (!options?.deferChannelSwitch) activateCreatedConversation(channel);
    return deliverOutgoingMessage(
      channel,
      {
        body: snapshot.body, attachments: snapshot.attachments, uploads: snapshot.uploads,
        invocationSelections: snapshot.invocationSelections,
        ...(snapshot.launch === false ? { launch: false } : {}),
        appMentions: parseAppMentions(snapshot.body, APP_CONNECTORS),
      },
      undefined,
      {
        ...(options?.clientMessageId ? { clientMessageId: options.clientMessageId } : {}),
        ...(options?.silentPending ? { silentPending: true } : {}),
        ...(options?.onFailure ? { onFailure: options.onFailure } : {}),
      },
    );
  }

  async function updateChannelVisibility(channel: ChannelSnapshot, mode: ChannelCreateMode) {
    if (!s.token || s.updatingChannelVisibilityId || channel.mode === mode) return;
    setUpdatingChannelVisibilityId(channel.id);
    try {
      const res = await fetch(WEB_PROXY_ROUTES.channel(channel.id), {
        method: "PATCH",
        headers: { Authorization: `Bearer ${s.token}`, "content-type": "application/json" },
        body: JSON.stringify({ mode }),
        cache: "no-store",
      });
      const payload = (await res.json().catch(() => ({}))) as {
        channel?: ChannelSnapshot;
        message?: unknown
      };
      if (!res.ok) {
        if (isValidChannelMessage(payload.message)) {
          mergeAndRememberChannelHistory(channel.id, [payload.message]);
          if (s.selectedChannelIdRef.current === channel.id) queueChannelTimelineScroll(channel.id);
          markChannelReadToSequence(channel.id, payload.message.sequence);
        }
        return;
      }
      if (payload.channel) setChannels((current) => replaceChannel(current, payload.channel!));
    } catch (err) {
      console.warn("Failed to update channel visibility before Hub could record the result", {
        channelId: channel.id,
        error: err,
      });
    } finally {
      setUpdatingChannelVisibilityId(null);
    }
  }

  function adoptCreatedSpace(space: SerializedSpace, select?: boolean) {
    setSpaces((current) => replaceSpace(current, space));
    if (!select) return;
    navigateWorkspacePath(`${spaceAppPath(space.id, replaceSpace(s.spaces, space))}/channels`, {
      view: "messages", spaceId: space.id, pendingSpaceId: space.id, clearHash: true,
    });
  }

  async function createSpace(nameOverride?: string, options?: { select?: boolean }) {
    if (!s.token || s.creatingSpace) return;
    const name = (nameOverride ?? s.newSpaceName).trim();
    if (!name) {
      setSpaceCreateError({ text: "Workspace name is required." });
      return;
    }
    setCreatingSpace(true);
    setSpaceCreateError(null);
    try {
      const res = await fetch(WEB_PROXY_ROUTES.spaces, {
        method: "POST",
        headers: { Authorization: `Bearer ${s.token}`, "content-type": "application/json" },
        body: JSON.stringify({ name }),
        cache: "no-store",
      });
      await requireResponseOk(res);
      const payload = (await res.json()) as { space?: SerializedSpace };
      if (payload.space) adoptCreatedSpace(payload.space, options?.select);
      if (!nameOverride) setNewSpaceName("");
      return payload.space;
    } catch (err) {
      const failure = describeError(err, "Couldn't create the Space");
      setSpaceCreateError(failure ? { text: failure.message, code: failure.reference } : null);
    } finally {
      setCreatingSpace(false);
    }
  }

  async function startBlankSpace(nameOverride?: string) {
    if (!s.token || s.creatingSpace) return undefined;
    const trimmed = nameOverride?.trim();
    if (trimmed) {
      const created = await createSpace(trimmed, { select: true });
      if (created) recordOnboardingStep(s.token, { step: "space_ready", surface: "shell" });
      return created;
    }
    setCreatingSpace(true);
    setSpaceCreateError(null);
    try {
      const created = await createPersonalSpaceForStart(s.token);
      if (created) adoptCreatedSpace(created, true);
      else setSpaceCreateError({ text: "Enter a workspace name to create a new Space." });
      return created ?? undefined;
    } catch (err) {
      const failure = describeError(err, "Couldn't create the Space");
      setSpaceCreateError(failure ? { text: failure.message, code: failure.reference } : null);
      return undefined;
    } finally {
      setCreatingSpace(false);
    }
  }

  const createSpaceInviteCode = (spaceId: string, options: SpaceInviteCodeOptions) =>
    createSpaceInviteCodeRequest({ token: s.token, userId: s.user?.id, spaces: s.spaces, spaceId, options });

  async function inviteSpaceMembers(spaceId: string, emails: string[]): Promise<SpaceInviteResult> {
    if (!s.token || !s.user) throw new UserFacingProblem("Sign in before inviting members");
    const space = s.spaces.find((item) => item.id === spaceId);
    if (!space || !canInviteToSpace(space, s.user.id)) throw new UserFacingProblem("Only workspace owners and admins can invite members");
    return requestHub<SpaceInviteResult>(WEB_PROXY_ROUTES.space_invite_emails(spaceId), {
      method: "POST", body: { emails, role: "member", workspaceName: space.name },
    });
  }

  function administeredMember(spaceId: string, memberUserId: string, ownerRefusal: string) {
    if (!s.token || !s.user) throw new UserFacingProblem("Sign in before managing members");
    const space = s.spaces.find((item) => item.id === spaceId);
    if (!space || !canInviteToSpace(space, s.user.id)) throw new UserFacingProblem("Only workspace owners and admins can manage members");
    const member = space.members.find((item) => item.userId === memberUserId);
    if (!member) throw new UserFacingProblem("Member not found");
    if (member.role === "owner") throw new UserFacingProblem(ownerRefusal);
    return member;
  }

  async function updateSpaceMemberRole(
    spaceId: string,
    memberUserId: string,
    role: SpaceInviteRole,
  ): Promise<SpaceMemberActionResult> {
    const member = administeredMember(spaceId, memberUserId, "The owner role cannot be changed");
    const space = await applySpaceChange(WEB_PROXY_ROUTES.space_members(spaceId), {
      method: "POST", body: { userId: member.userId, email: member.email, name: member.name, role },
    });
    return { space };
  }

  async function removeSpaceMember(spaceId: string, memberUserId: string): Promise<SpaceMemberActionResult> {
    administeredMember(spaceId, memberUserId, "The owner cannot be removed");
    const space = await applySpaceChange(WEB_PROXY_ROUTES.space_member(spaceId, memberUserId), { method: "DELETE" });
    return { space };
  }

  const reconcileUnconfirmedSend = createUnconfirmedSendReconciler({
    delaysMs: [1_500, 4_000, 10_000],
    probeDeadlineMs: 10_000,
    currentToken: () => s.accessTokenRef.current ?? s.token ?? null,
    isStillOutstanding: (id) => s.outgoingMessagesRef.current.some((item) => item.clientMessageId === id),
    fetchPage: (
      probeToken,
      channelId,
      signal,
    ) => fetchChannelHistory(probeToken, channelId, { limit: 30, signal }),
    commitCommitted: (committed: ChannelMessage, channelId) => commitReconciledOutgoing({
      committed,
      outgoing: s.outgoingMessagesRef.current,
      claim: (entry, outgoing) => claimOutgoingClientIdForEntry(
        entry, outgoing as OutgoingMessage[], s.outboundClientIdsByMessageIdRef.current, s.outboundPreviewByClientIdRef.current,
      ),
      merge: (entry) => mergeAndRememberChannelHistory(channelId, [entry]),
      remove: (claimed) => setOutgoingMessages((current) => current.filter((item) => item.clientMessageId !== claimed)),
    }),
  });

  s.reconcileUnconfirmedOnReconnectRef.current = () => {
    for (const { outgoing } of reconnectableUnconfirmedSends(s.outgoingMessagesRef.current, s.channelsRef.current)) {
      void reconcileUnconfirmedSend(outgoing.channelId, outgoing.clientMessageId);
    }
  };

  async function refreshSelectedHistory() {
    if (!s.selectedChannel || !s.token) return;
    const channelId = s.selectedChannel.id;
    if (s.historyBook.messages(channelId).length === 0) setLoadingHistory(true);
    try {
      const onlinePage = await fetchChannelHistory(s.token, channelId, { limit: INITIAL_HISTORY_LIMIT });
      if (s.selectedChannelIdRef.current !== channelId) return;
      applyChannelHistory(requireSnapshot(onlinePage), "merge");
      recordHistoryTailBase(channelId);
      setHistoryError(null);
    } catch (err) {
      if (s.historyBook.messages(channelId).length === 0) setHistoryError(userErrorMessage(err, "Couldn't load messages"));
    } finally {
      setLoadingHistory(false);
    }
  }

  async function seekHistoryForMessageJump(
    channelId: string,
    messageId: string,
    sequence: number,
    requestId: number,
  ) {
    if (!s.token || !s.selectedChannel || s.selectedChannel.id !== channelId) return;
    const pendingJump = s.pendingMessageJumpRef.current;
    if (!pendingJump || pendingJump.requestId !== requestId || pendingJump.channelId !== channelId || pendingJump.messageId !== messageId) return;
    const seekSignal = beginMessageJumpSeek(requestId);
    if (!seekSignal) return;
    try {
      const seekPage = await fetchChannelHistory(s.token, channelId, {
        limit: OLDER_HISTORY_LIMIT,
        beforeSequence: sequence + 1,
        signal: seekSignal,
      });
      if (seekSignal.aborted || s.selectedChannelIdRef.current !== channelId || s.pendingMessageJumpRef.current?.requestId !== requestId || seekPage.messages.length === 0) {
        return;
      }
      mergeAndRememberChannelHistory(
        channelId, seekPage.messages, Boolean(s.historyBook.get(channelId)?.hasOlderMessages) || seekPage.hasMore,
        true, undefined, seekPage.contentRevision,
      );
      setHistoryError(null);
    } catch {
      // Leave the jump armed so layout effect may page older or wait.
    } finally {
      finishMessageJumpSeek(requestId);
      if (s.pendingMessageJumpRef.current?.requestId === requestId) bumpMessageJumpRevision();
    }
  }

  function commitOlderHistoryPage(
    channelId: string,
    olderCursor: Parameters<typeof olderHistoryPrefetcher.takeReady>[1] | undefined,
    page: NonNullable<ReturnType<typeof olderHistoryPrefetcher.takeReady>> | Awaited<ReturnType<typeof fetchChannelHistory>>,
  ) {
    const rev = "serverContentRevision" in page ? page.serverContentRevision : page.contentRevision;
    if ("openBundle" in page && page.openBundle && s.authenticatedUserId) {
      applyChannelOpenBundleToCaches(queryClient, s.authenticatedUserId, page.openBundle, rev);
    }
    const nextCursor = "nextCursor" in page ? page.nextCursor : earliestPositionCursor(page.messages);
    const noProgress = Boolean(olderCursor && page.hasMore && !olderPageAdvancedCursor(olderCursor, nextCursor));
    mergeAndRememberChannelHistory(channelId, [...page.messages], page.hasMore, true, nextCursor, rev, rev === undefined);
    setHistoryError(null);
    setOlderErrorChannelId(noProgress ? channelId : null);
  }

  function resolveOlderHistoryPrefetch(channel: NonNullable<typeof s.selectedChannel>) {
    const channelId = channel.id;
    const olderCursor = s.historyBook.get(channelId)?.olderPositionCursor;
    const contentRevision = olderHistoryQueryScopeKey(
      s.historyBook.get(channelId)?.contentRevision
        ?? (typeof channel.contentAuthority?.contentRevision === "number" ? channel.contentAuthority.contentRevision : undefined),
    );
    return {
      olderCursor,
      contentRevision,
      stagedPage: olderCursor ? olderHistoryPrefetcher.takeReady(channelId, olderCursor, contentRevision) : undefined,
    };
  }

  async function loadOlderMessages() {
    if (!s.token || !s.selectedChannel || s.history.length === 0 || !s.hasOlderMessages) return;
    const channelId = s.selectedChannel.id;
    const accessToken = s.token;
    if (olderHistoryInFlightChannelRef.current === channelId) return;

    const { olderCursor, contentRevision, stagedPage } = resolveOlderHistoryPrefetch(s.selectedChannel);
    if (stagedPage && (!SCROLLING_MOVES_NO_ROWS || !s.timelineScrollRef.current)) {
      commitOlderHistoryPage(channelId, olderCursor, stagedPage);
      return;
    }

    const generation = olderHistoryGenerationRef.current + 1;
    olderHistoryGenerationRef.current = generation;
    olderHistoryAbortRef.current?.abort();
    const controller = new AbortController();
    olderHistoryAbortRef.current = controller;
    olderHistoryInFlightChannelRef.current = channelId;
    if (s.olderLoadFailed) setHistoryError(null);
    setOlderErrorChannelId((current) => (current === channelId ? null : current));
    if (!stagedPage) setOlderLoadingChannelId(channelId);
    const isStale = () => controller.signal.aborted || olderHistoryGenerationRef.current !== generation || s.selectedChannelIdRef.current !== channelId;

    try {
      const olderPage = stagedPage
        ? stagedPage
        : olderCursor
          ? await olderHistoryPrefetcher.getOrFetch(
              channelId, olderCursor, contentRevision,
              (cursor, fetchSignal) => fetchChannelHistory(accessToken, channelId, {
                limit: OLDER_HISTORY_LIMIT, beforePosition: cursor.beforePosition,
                ...(cursor.beforeMessageId ? { beforeMessageId: cursor.beforeMessageId } : {}),
                includeOpenBundle: true, timeoutMs: OLDER_HISTORY_FETCH_TIMEOUT_MS, signal: fetchSignal,
              }),
              controller.signal,
            )
          : await fetchChannelHistory(accessToken, channelId, {
            limit: OLDER_HISTORY_LIMIT,
            includeOpenBundle: true,
            timeoutMs: OLDER_HISTORY_FETCH_TIMEOUT_MS,
            signal: controller.signal,
          });
      if ("openBundle" in olderPage && olderPage.openBundle && s.authenticatedUserId) {
        const bundleRev = "serverContentRevision" in olderPage ? olderPage.serverContentRevision : olderPage.contentRevision;
        applyChannelOpenBundleToCaches(queryClient, s.authenticatedUserId, olderPage.openBundle, bundleRev);
      }
      if (isStale()) return;
      if (SCROLLING_MOVES_NO_ROWS && s.timelineScrollRef.current) {
        await timelineScrollRest(s.timelineScrollRef.current, controller.signal);
        if (isStale()) return;
      }
      commitOlderHistoryPage(channelId, olderCursor, olderPage);
    } catch (err) {
      if (isStale()) return;
      setHistoryError(userErrorMessage(err, "Couldn't load earlier messages"));
      setOlderErrorChannelId(channelId);
    } finally {
      if (olderHistoryGenerationRef.current === generation) {
        olderHistoryInFlightChannelRef.current = null;
        if (olderHistoryAbortRef.current === controller) olderHistoryAbortRef.current = null;
        setOlderLoadingChannelId((current) => (current === channelId ? null : current));
      }
    }
  }

  function setLifecycleError(message: string | null) {
    setAgentsError(message);
    setHistoryError(message);
  }

  function lifecycleRequestInFlight(instanceId: string): boolean {
    return s.stoppingAgentInstanceIds.has(instanceId) || s.reborningAgentInstanceIds.has(instanceId);
  }

  function lifecycleControlBlocked(instanceId: string): boolean {
    return !s.token || !s.selectedChannel || !s.canUseSelectedChannel || lifecycleRequestInFlight(instanceId);
  }

  function lifecycleMentionName(agentId: string, agentLabel: string): string {
    return stripInstanceOrdinalSuffix(s.realtimeAgents.get(agentId)?.name || agentLabel);
  }

  function parsePositiveOrdinal(value: string | undefined): number | undefined {
    const trimmed = value?.trim();
    return trimmed && /^[1-9]\d*$/u.test(trimmed) ? Number(trimmed) : undefined;
  }

  async function runDeclarativeCollaboratorAction(
    action: Record<string, unknown>,
    busyKey: string,
    setBusy: Dispatch<SetStateAction<ReadonlySet<string>>> | null,
    fallbackError: Parameters<typeof userErrorMessage>[1] = "Couldn't send the request to the Agent",
    channelIdOverride?: string,
  ): Promise<HandoffActionResult> {
    const channelId = channelIdOverride?.trim() || s.selectedChannelIdRef.current;
    if (!s.token || !channelId) return {
      ok: false,
      error: "Select a conversation before updating its Agent.",
    };
    setBusy?.((busy) => withBusyInstance(busy, busyKey, true));
    setLifecycleError(null);
    try {
      const payload = await xmatrixApiRequest<CollaboratorReconcileResponse>({
        url: WEB_PROXY_ROUTES.channel_collaborators_reconcile(channelId),
        token: s.token,
        method: "POST",
        body: { action, ...(action.kind === "reborn" ? { requestId: crypto.randomUUID() } : {}) },
      });
      if (!payload.ok) {
        const failedEntry = payload.applied?.find((entry) => entry.status === "error");
        const firstError = failedEntry?.detail || payload.errors?.[0]?.message || fallbackError;
        setLifecycleError(firstError);
        return { ok: false, error: firstError, ...(failedEntry?.code ? { code: failedEntry.code } : {}) };
      }
      const appliedEntry = payload.applied?.[0];
      if (
        (action.kind === "stop" || action.kind === "stop_all") &&
        (payload.applied.length === 0 || payload.applied.some((entry) => entry.status === "skipped"))
      ) {
        void s.reconcileInstances?.(channelId);
      }
      return { ok: true, ...(appliedEntry?.detail ? { agentName: appliedEntry.detail } : {}) };
    } catch (err) {
      const message = userErrorMessage(err, fallbackError);
      setLifecycleError(message);
      return {
        ok: false,
        ...(message ? { error: message } : {}),
        ...(err instanceof XMatrixApiError && err.code ? { code: err.code } : {}),
      };
    } finally {
      setBusy?.((busy) => withBusyInstance(busy, busyKey, false));
    }
  }

  function stopAgentInstance(agentId: string, instance: SerializedAgentInstance, agentLabel?: string) {
    if (lifecycleControlBlocked(instance.id)) return;
    const target = agentInstanceTargetAddress(s.realtimeAgents.get(agentId), instance, agentLabel);
    if (!target) {
      setLifecycleError("This instance has no channel address to stop.");
      return;
    }
    const ordinal = parsePositiveOrdinal(instance.channelInstanceId);
    void runDeclarativeCollaboratorAction(
      { kind: "stop", target, ...(ordinal !== undefined ? { ordinal } : {}), instanceId: instance.id },
      instance.id, s.setStoppingAgentInstanceIds,
    );
  }

  async function interruptAgentInstance(target: string, instanceId?: string, ordinal?: number) {
    if (!s.token || !s.selectedChannel || !s.canUseSelectedChannel) return;
    const cleanTarget = target.trim().replace(/^[@＠]+/u, "");
    if (!cleanTarget && !instanceId) return;
    await runDeclarativeCollaboratorAction(
      {
        kind: "interrupt",
        target: cleanTarget,
        ...(ordinal !== undefined ? { ordinal } : {}),
        ...(instanceId ? { instanceId } : {}),
      },
      instanceId || cleanTarget, null,
    );
  }

  async function rebornAgentInstance(agentId: string, instance: SerializedAgentInstance, agentLabel: string) {
    if (lifecycleControlBlocked(instance.id)) return;
    const ordinal = parsePositiveOrdinal(instance.channelInstanceId);
    if (ordinal === undefined) {
      setLifecycleError("This instance has no channel instance number to reborn.");
      return;
    }
    const mentionName = lifecycleMentionName(agentId, agentLabel);
    if (!mentionName || mentionName.toLowerCase() === "xmatrix") {
      setLifecycleError("This agent cannot be reborn from the work controls.");
      return;
    }
    await runDeclarativeCollaboratorAction(
      { kind: "reborn", target: `${mentionName}:${ordinal}`, ordinal, instanceId: instance.id },
      instance.id, setReborningAgentInstanceIds, "Couldn't restart the Agent",
    );
  }

  async function handoffAgentInstance(
    agentId: string,
    instance: SerializedAgentInstance,
    agentLabel: string,
    options?: { readonly successorAgent?: string; readonly channelId?: string },
  ): Promise<HandoffActionResult> {
    const channelIdOverride = options?.channelId?.trim();
    if (!s.token || !(channelIdOverride || (s.selectedChannel && s.canUseSelectedChannel)) || lifecycleRequestInFlight(instance.id)) {
      return { ok: false, error: "This instance is already busy with another lifecycle action." };
    }
    const parsedNatural = parseNaturalInstanceId(instance.id);
    const ordinal = parsePositiveOrdinal(instance.channelInstanceId || parsedNatural?.channelInstanceId);
    const mentionName = lifecycleMentionName(agentId, agentLabel);
    if (ordinal === undefined || !mentionName || mentionName.toLowerCase() === "xmatrix") {
      const error = "This instance cannot be handed off from the work controls.";
      setLifecycleError(error);
      return { ok: false, error };
    }
    const successorAgent = options?.successorAgent?.trim().replace(/^[@＠]+/u, "") || "auto";
    const targetChannelId = channelIdOverride || parsedNatural?.channelId || s.selectedChannelIdRef.current || undefined;
    const outcome = await runDeclarativeCollaboratorAction(
      {
        kind: "handoff",
        target: `${mentionName}:${ordinal}`,
        ordinal,
        instanceId: instance.id,
        to: { agent: successorAgent, ordinal },
      },
      instance.id, setReborningAgentInstanceIds, "Couldn't send the request to the Agent", targetChannelId,
    );
    if (outcome.ok) {
      s.setAgentTraceTarget(null);
      return outcome;
    }
    const locale: ProblemLocale = typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("zh") ? "zh" : "en";
    const formatted = formatHandoffError({
      code: outcome.code,
      detail: outcome.error,
      sourceLabel: `${mentionName}:${ordinal}`,
      successorAgent,
      locale,
    });
    setLifecycleError(formatted);
    return { ...outcome, error: formatted };
  }

  async function rebornMessageSender(message: TimelineItem) {
    if (!s.token || !s.selectedChannel || !s.canUseSelectedChannel) return;
    const instance = message.senderInstanceId
      ? s.realtimeChannels.get(message.channelId ?? "")?.presence?.instances.get(presenceInstanceId(message.senderInstanceId))
      : undefined;
    const target = rebornTargetForMessageSender(message, instance?.rest || instance?.offlineReason ? undefined : instance?.status);
    if (!target) {
      setLifecycleError("This message sender cannot be reborn.");
      return;
    }
    const busyKey = message.senderInstanceId || message.senderMention || message.messageId || message.author;
    if (lifecycleRequestInFlight(busyKey)) return;
    const ordMatch = /:([1-9]\d*)$/u.exec(target);
    await runDeclarativeCollaboratorAction(
      {
        kind: "reborn",
        target,
        ...(ordMatch ? { ordinal: Number(ordMatch[1]) } : {}),
        ...(message.senderInstanceId ? { instanceId: message.senderInstanceId } : {}),
      },
      busyKey, setReborningAgentInstanceIds, "Couldn't restart the Agent",
    );
  }

  function openAgentCreate() {
    if (!s.user || !spaceMemberCanCreate(s.currentSpace, s.user.id, "agentCreation")) {
      setAgentsError(s.currentSpace ? `Only owners and admins can add Agents to ${s.currentSpace.name}.` : "Choose a Space before adding an agent.");
      return;
    }
    setAgentConfigDialog({});
    setAgentConfigForm({
      ...emptyAgentConfigForm(),
      spaceId: s.currentSpaceId || "",
      name: defaultAgentName(agentPresetOrCustom("codex")),
    });
    setAgentsError(null);
  }

  const openLocalManagedAgentEdit = () => changeAppView("agents");

  async function renameChannel(channelId: string, name: string) {
    if (!s.token || s.renamingChannelId) return;
    const nextName = name.trim().replace(/^#+/, "").trim();
    if (!nextName) {
      setHistoryError("Channel name is required");
      return;
    }
    setRenamingChannelId(channelId);
    setHistoryError(null);
    try {
      const { channel } = await requestHub<{ channel?: ChannelSnapshot }>(
        WEB_PROXY_ROUTES.channel(channelId), {
          method: "PATCH",
          body: { name: nextName },
        }, (payload) => Boolean(payload.channel),
      ) as { channel: ChannelSnapshot };
      setChannels((current) => replaceChannel(current, channel));
      if (s.selectedChannelIdRef.current === channel.id) {
        const nextPath = channelAppPath(channel, s.spaces);
        pushBrowserPath(nextPath);
        setBrowserPath(nextPath);
      }
    } catch (err) {
      setHistoryError(userErrorMessage(err, "Couldn't rename the channel"));
    } finally {
      setRenamingChannelId(null);
    }
  }

  async function saveAgentConfig() {
    if (!s.agentConfigDialog || s.savingAgentConfig) return;
    const name = s.agentConfigForm.name.trim();
    const preset = agentPresetOrCustom(s.agentConfigForm.presetId);
    const runtime = s.agentConfigForm.runtime.trim() || preset.runtime;
    const targetSpace = s.spaces.find((space) => space.id === s.agentConfigForm.spaceId);
    if (!name) {
      setAgentsError("Name the agent");
      return;
    }
    if (!runtime) {
      setAgentsError("Choose how this agent runs");
      return;
    }
    if (!targetSpace || !s.user || !spaceMemberCanCreate(targetSpace, s.user.id, "agentCreation")) {
      setAgentsError("Only Space owners and admins can add Agents to this Space.");
      return;
    }
    const machineId = s.desktopContext?.machineId;
    if (!s.token || !machineId) {
      setAgentsError("Add an agent from the xMatrix desktop app on the machine it runs on.");
      return;
    }
    setSavingAgentConfig(true);
    setAgentsError(null);
    try {
      const routing = s.agentConfigForm.routing;
      const harness = canonicalRegistrationHarness(preset.id === "custom" ? runtime : preset.id);
      const confirmed = await confirmAccessForAdd(s.token, [{
        key: { ownerUserId: s.user.id, machineId, harness },
        name: preset.id === "custom" ? name : preset.displayName,
      }]);
      if (!confirmed) return;
      await xmatrixApiRequest({
        url: WEB_PROXY_ROUTES.space_agent_registration_command(targetSpace.id),
        token: s.token,
        method: "POST",
        body: {
          action: "create",
          commandId: `registration-create:${crypto.randomUUID()}`,
          key: { spaceId: targetSpace.id, ownerUserId: s.user.id, machineId, harness },
          displayName: name,
          environment: {
            schemaVersion: 1, enabled: true,
            models: routing?.models ?? [], description: routing?.description ?? "",
            availability: routing?.availability ?? "unknown", capabilities: routing?.capabilities ?? [],
            launch: {
              runtime: agentLaunchExecutable(runtime),
              runtimeArgs: parseConfigList(s.agentConfigForm.argsText),
              ...(preset.backend ? { backend: preset.backend } : {}),
              ...(confirmed.get(harness) ? { access: confirmed.get(harness) } : {}),
            },
          },
          ...(routing?.defaultWorkspace ? { defaultWorkspace: routing.defaultWorkspace } : {}),
        },
      });
      await registrationCatalog.refetch();
      setAgentConfigDialog(null);
    } catch (err) {
      setAgentsError(userErrorMessage(err, "Couldn't add the agent to this Space"));
    } finally {
      setSavingAgentConfig(false);
    }
  }

  async function deleteAgent(agent: LocalManagedAgent) {
    if (!s.token || s.deletingAgentId || !s.currentSpaceId) return;
    if (!window.confirm(`Disable ${agent.name}? Its running work here stops.`)) return;
    setDeletingAgentId(agent.id);
    setAgentsError(null);
    try {
      const current = await xmatrixApiRequest<AgentRegistrationDetails>({
        url: WEB_PROXY_ROUTES.space_agent_registration_query(s.currentSpaceId),
        token: s.token,
        method: "POST",
        body: agent.registration.key,
      });
      await xmatrixApiRequest({
        url: WEB_PROXY_ROUTES.space_agent_registration_command(s.currentSpaceId),
        token: s.token,
        method: "POST",
        body: {
          ...registrationSpaceCommand(agent.registration.key, current, { kind: "space-disable" }),
          commandId: `registration-ui:${crypto.randomUUID()}`,
        },
      });
      await registrationCatalog.refetch();
    } catch (err) {
      setAgentsError(userErrorMessage(err, "Couldn't disable the agent"));
    } finally {
      setDeletingAgentId(null);
    }
  }

  function registerEmbedOutboxIfEligible(channel: ChannelSnapshot, outgoing: OutgoingMessage, href?: string) {
    if (!isExtensionCompanion() || outgoing.attachments.length > 0 || outgoing.uploads?.length) return;
    const pendingCreate = pendingEmbedChannelCreateRef.current.get(channel.id);
    announceEmbedOutboxRegister({
      clientMessageId: outgoing.clientMessageId,
      ...(s.user?.id ? { userId: s.user.id } : {}),
      channelId: channel.id,
      spaceId: channel.spaceId,
      ...(pendingCreate ? { channelCreate: pendingCreate } : {}),
      body: outgoing.body,
      ...(outgoing.invocationSelections ? { invocationSelections: outgoing.invocationSelections } : {}),
      ...(outgoing.metadata ? { metadata: outgoing.metadata } : {}),
      ...(outgoing.replyToMessageId ? { replyToMessageId: outgoing.replyToMessageId } : {}),
      ...(outgoing.appMentions.length > 0 ? { appMentions: outgoing.appMentions } : {}),
      ...(channel.name ? { title: channel.name } : {}),
      ...(href ? { href } : {}),
    });
  }

  async function sendChannelMessage(summon?: { body?: string }, composerSnapshot?: ComposerSendSnapshot) {
    const explicitChannel = composerSnapshot?.channelId ? s.channelsRef.current.find((c) => c.id === composerSnapshot.channelId) : undefined;
    const channel = explicitChannel ?? s.selectedChannel;
    const canUseTarget = explicitChannel ? (explicitChannel.id === s.selectedChannel?.id ? s.canUseSelectedChannel : true) : s.canUseSelectedChannel;
    if (!s.token || !channel || !canUseTarget) return;

    const fromComposer = !summon?.body;
    const targetKey = channelKey(composerSnapshot?.draftIdentity ?? channel.id);
    const currentDraft = composerDraftAtom.read(targetKey);
    const body = summon?.body ?? composerSnapshot?.body ?? currentDraft.text;
    const sentRawText = composerSnapshot?.rawText ?? currentDraft.text;
    const attachments = fromComposer ? (composerSnapshot?.attachments ?? [...currentDraft.attachments]) : [];
    const uploads = fromComposer ? composerSnapshot?.uploads : undefined;
    const afterMessageId = fromComposer ? composerSnapshot?.afterMessageId : undefined;
    const replySnapshot = fromComposer && s.historyRenderAuthorized
      ? (composerSnapshot?.replyTarget !== undefined ? composerSnapshot.replyTarget : currentDraft.replyTarget)
      : null;
    if (!body.trim() && attachments.length === 0 && !uploads?.length) return;

    const underMessageId = fromComposer
      ? (composerSnapshot?.underMessageId ?? (currentDraft.writeTargetMode === "under" ? replySnapshot?.messageId : undefined))
      : undefined;
    const replyToMessageId = underMessageId || afterMessageId ? undefined : replySnapshot?.messageId;
    const replyTo = replyToMessageId && replySnapshot
      ? {
        messageId: replyToMessageId,
        author: replySnapshot.author,
        body: replySnapshot.body,
        ...replyPreviewSequence(replySnapshot.sequence),
      }
      : undefined;
    if (fromComposer) {
      composerDraftAtom.updateChannel(
        targetKey,
        (draft) => commitSent(draft, { text: sentRawText, attachmentIds: attachments.map((a) => a.id) }),
        { persist: "immediate" },
      );
    }
    const deliveryOptions = fromComposer && (composerSnapshot?.silentPending || composerSnapshot?.clientMessageId)
      ? {
          ...(composerSnapshot.clientMessageId ? { clientMessageId: composerSnapshot.clientMessageId } : {}),
          ...(composerSnapshot.silentPending ? { silentPending: true } : {}),
        }
      : undefined;
    return deliverOutgoingMessage(
      channel,
      {
        body,
        invocationSelections: fromComposer ? composerSnapshot?.invocationSelections : undefined,
        ...(fromComposer && composerSnapshot?.launch === false ? { launch: false } : {}),
        ...(afterMessageId ? { afterMessageId } : {}),
        ...(underMessageId ? { underMessageId } : {}),
        attachments, uploads, replyToMessageId, replyTo,
        appMentions: parseAppMentions(body, APP_CONNECTORS),
      },
      fromComposer ? body : undefined,
      deliveryOptions,
    );
  }

  async function deliverOutgoingMessage(
    channel: ChannelSnapshot,
    { body, invocationSelections, launch, attachments, uploads, replyToMessageId, replyTo, afterMessageId, underMessageId, appMentions }:
      Pick<OutgoingMessage, "body" | "invocationSelections" | "launch" | "attachments" | "uploads" | "replyToMessageId" | "replyTo" | "afterMessageId" | "underMessageId" | "appMentions">,
    rawComposerBody?: string,
    options?: {
      clientMessageId?: string;
      silentPending?: boolean;
      onFailure?: (message: string | undefined, error: unknown) => void;
    },
  ): Promise<string | null> {
    if (!s.token) return null;
    const channelId = channel.id;
    const clientMessageId = options?.clientMessageId || (
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `out-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    );
    if (rawComposerBody) rawComposerBodyByClientIdRef.current.set(clientMessageId, rawComposerBody);
    const sentAt = new Date().toISOString();
    const browserPage = embedBrowserPage();
    setHistoryError(null);
    if (afterMessageId || underMessageId) {
      s.timelinePinnedToBottomRef.current = false;
      stopBottomStick();
    } else if (!options?.silentPending) {
      queueChannelTimelineScroll(channelId);
    }

    const outgoing: OutgoingMessage = {
      clientMessageId, channelId, body, invocationSelections,
      ...(launch === false ? { launch: false } : {}),
      attachments,
      ...(uploads?.length ? { uploads } : {}),
      replyToMessageId, replyTo,
      ...(afterMessageId ? { afterMessageId } : {}),
      ...(underMessageId ? { underMessageId } : {}),
      appMentions,
      ...(browserPage ? { metadata: browserPageMetadata(browserPage) } : {}),
      sentAt,
      status: "pending",
    };
    s.outboundPreviewByClientIdRef.current.set(clientMessageId, { sentAt, attachments });
    if (attachments.length > 0 && s.user?.id) {
      seedChannelAttachmentMedia({
        channelId,
        viewerId: `user:${s.user.id}`,
        authenticated: true,
      }, attachments);
    }
    registerEmbedOutboxIfEligible(channel, outgoing, browserPage?.href);
    setOutgoingMessages((current) =>
      current.some((item) => item.clientMessageId === clientMessageId)
        ? current.map((item) => (item.clientMessageId === clientMessageId ? outgoing : item))
        : [...current, outgoing],
    );
    if (!options?.silentPending) s.broadcastOutgoingUpsert(outgoing);
    return attemptOutgoingSend(
      s.token, channel, outgoing,
      options?.silentPending || options?.onFailure
        ? {
          ...(options.silentPending ? { silentPending: true } : {}),
          ...(options.onFailure ? { onFailure: options.onFailure } : {}),
        }
        : undefined,
    );
  }

  async function attemptOutgoingSend(
    token: string,
    channel: ChannelSnapshot,
    outgoing: OutgoingMessage,
    options?: { silentPending?: boolean; onFailure?: (message: string | undefined, error: unknown) => void },
  ): Promise<string | null> {
    const {
      clientMessageId,
      replyToMessageId,
      afterMessageId,
      underMessageId,
      sentAt,
      uploads,
      metadata,
      body,
      invocationSelections,
      launch,
      appMentions,
    } = outgoing;
    let { attachments } = outgoing;
    const channelId = channel.id;
    try {
      const [, settledAttachments] = await Promise.all([
        s.channelCreationsRef.current.get(channelId) ?? retryChannelCreateRef.current.get(channelId)?.(token),
        uploads?.length ? settleSentUploads(attachments, uploads) : Promise.resolve(attachments),
      ]);
      if (!options?.silentPending && uploads?.length && !s.outgoingMessagesRef.current.some((item) => item.clientMessageId === clientMessageId)) return null;
      if (uploads?.length) {
        attachments = settledAttachments;
        for (const upload of uploads) upload.release();
        s.outboundPreviewByClientIdRef.current.set(clientMessageId, { sentAt, attachments });
        const nextAttachments = attachments;
        setOutgoingMessages((current) => current.map((item) =>
          item.clientMessageId === clientMessageId ? {
            ...item,
            attachments: nextAttachments,
            uploads: undefined,
          } : item));
      }
      const payload = await appendChannelMessageWithAttachments({
        token, channel, clientMessageId, body, invocationSelections,
        ...(launch === false ? { launch: false } : {}),
        attachments, replyToMessageId,
        ...(afterMessageId ? { afterMessageId } : {}),
        ...(underMessageId ? { underMessageId } : {}),
        appMentions, metadata,
      });
      if (isValidChannelMessage(payload.message)) {
        rawComposerBodyByClientIdRef.current.delete(clientMessageId);
        s.outboundClientIdsByMessageIdRef.current.set(payload.message.messageId, clientMessageId);
        s.outboundPreviewByClientIdRef.current.set(clientMessageId, { sentAt, attachments });
        if (attachments.length > 0 && s.user?.id) {
          seedChannelAttachmentMedia({
            channelId,
            viewerId: `user:${s.user.id}`,
            authenticated: true,
          }, attachments, payload.message.attachments);
        }
        mergeAndRememberChannelHistory(channelId, [payload.message]);
        markChannelReadToSequence(channelId, payload.message.sequence);
        if (payload.message.sequence) {
          const confirmedSequence = payload.message.sequence;
          let updatedRow: ChannelSnapshot | null = null;
          setChannels((current) => current.map((item) => {
            if (item.id !== channelId) return item;
            updatedRow = {
              ...item,
              messageCount: Math.max(item.messageCount || 0, confirmedSequence),
              historyHeadSequence: Math.max(item.historyHeadSequence || 0, confirmedSequence),
            };
            return updatedRow;
          }));
          if (updatedRow) s.broadcastChannelUpsert(updatedRow);
        }
        s.broadcastHistoryMessages(channelId, [payload.message], undefined, clientMessageId);
      } else if (payload.message) {
        void refreshSelectedHistory();
      }
      setOutgoingMessages((current) => current.filter((message) => message.clientMessageId !== clientMessageId));
      s.broadcastOutgoingRemove(channelId, clientMessageId);
      announceEmbedOutboxAck(clientMessageId);
      if (payload.channel) {
        setChannels((current) => replaceChannel(current, payload.channel!));
        s.broadcastChannelUpsert(payload.channel);
      }
      if (payload.appConnectorResultChannels?.length) {
        setChannels((current) => payload.appConnectorResultChannels!.reduce<readonly ChannelSnapshot[]>(
          (nextChannels, resultChannel) => replaceChannel(nextChannels, resultChannel), current,
        ));
        const targetThread = payload.appConnectorResultChannels.find((c) => isThreadChannel(c)) || payload.appConnectorResultChannels[0];
        if (targetThread) {
          navigateWorkspacePath(channelAppPath(targetThread, s.spaces), {
            view: "messages",
            channelId: targetThread.id,
          });
        }
      }
      return isValidChannelMessage(payload.message) ? payload.message.messageId : null;
    } catch (err) {
      if (!options?.silentPending && !s.outgoingMessagesRef.current.some((item) => item.clientMessageId === clientMessageId)) return null;
      const unknownResult = isMessageSendDeadlineError(err);
      const message = unknownResult
        ? "Result unconfirmed"
        : err instanceof SentUploadFailed
          ? userErrorMessage(err.reason, "Couldn't upload the file", `Couldn't upload ${err.fileName}`) ?? "Upload cancelled."
          : userErrorMessage(err, MESSAGE_SEND_FAILED_FALLBACK) ?? undefined;
      if (isPermanentOutboxRefusal(err)) announceEmbedOutboxAck(clientMessageId);
      const failedOutgoing: OutgoingMessage = {
        ...outgoing,
        status: unknownResult ? "unconfirmed" : "failed",
        error: message,
      };
      setOutgoingMessages((current) =>
        current.some((item) => item.clientMessageId === clientMessageId)
          ? current.map((item) => (item.clientMessageId === clientMessageId ? failedOutgoing : item))
          : [...current, failedOutgoing],
      );
      s.broadcastOutgoingUpsert(failedOutgoing);
      if (unknownResult) {
        void reconcileUnconfirmedSend(channelId, clientMessageId);
      } else {
        setHistoryError(message ?? null);
        refreshSpaceAllowanceAfterRefusal(queryClient, s.user?.id, channel.spaceId, err);
        if (isExtensionCompanion() && err instanceof XMatrixApiError && err.status === 404) {
          const rawDraft = rawComposerBodyByClientIdRef.current.get(clientMessageId);
          rawComposerBodyByClientIdRef.current.delete(clientMessageId);
          announceEmbedClearPageThread({ draft: rawDraft });
        }
      }
      options?.onFailure?.(message, err);
      return null;
    }
  }

  function resolveUnsentMessage(message: TimelineItem, action: UnsentMessageAction) {
    const outgoing = s.outgoingMessagesRef.current.find((item) => item.clientMessageId === message.clientMessageId);
    if (!outgoing || outgoing.status === "pending") return;
    if (action === "discard") {
      for (const upload of outgoing.uploads ?? []) {
        upload.cancel();
        upload.release();
      }
      s.outboundPreviewByClientIdRef.current.delete(outgoing.clientMessageId);
      setOutgoingMessages((current) => current.filter((item) => item.clientMessageId !== outgoing.clientMessageId));
      s.broadcastOutgoingRemove(outgoing.channelId, outgoing.clientMessageId);
      announceEmbedOutboxAck(outgoing.clientMessageId);
      setHistoryError(null);
      return;
    }
    const channel = s.channelsRef.current.find((candidate) => candidate.id === outgoing.channelId);
    if (!channel || !s.token) return;
    for (const upload of outgoing.uploads ?? []) if (!upload.replacesId) upload.retry();
    const retried: OutgoingMessage = { ...outgoing, status: "pending", error: undefined };
    setHistoryError(null);
    registerEmbedOutboxIfEligible(channel, retried);
    setOutgoingMessages((current) => current.map((item) => (item.clientMessageId === retried.clientMessageId ? retried : item)));
    s.broadcastOutgoingUpsert(retried);
    void attemptOutgoingSend(s.token, channel, retried);
  }

  async function sendQuestionnaireAnswer(message: TimelineItem, answer: QuestionnaireAnswer): Promise<boolean> {
    const { channelId, messageId } = message;
    if (!s.token || !channelId || !messageId) return false;
    setHistoryError(null);
    try {
      const res = await fetch(WEB_PROXY_ROUTES.channel_block_answer(channelId, messageId), {
        method: "POST",
        headers: { Authorization: `Bearer ${s.token}`, "content-type": "application/json" },
        body: JSON.stringify(answer),
        cache: "no-store",
      });
      await requireResponseOk(res);
      const { questionnaireState } = (await res.json()) as { questionnaireState: QuestionnaireState };
      const held = s.historyBook.get(channelId)?.messages.find((entry) => entry.messageId === messageId);
      if (held && !held.recalledAt && !held.questionnaireState) {
        mergeAndRememberChannelHistory(channelId, [{ ...held, questionnaireState }], undefined, false);
      }
      return true;
    } catch (err) {
      setHistoryError(userErrorMessage(err, "Couldn't send your answer"));
      void refreshSelectedHistory();
      return false;
    }
  }

  async function findMessageThreadChannel(parentChannel: ChannelSnapshot | null, message: TimelineItem): Promise<ChannelSnapshot | null> {
    if (!s.token || !parentChannel || !message.messageId) return null;
    const known = message.threadChannel ?? threadChannelForMessage(s.channels, parentChannel.id, message.messageId);
    if (known || !message.threadChannelId) return known ?? null;
    const result = await fetchChannelCatalogResolve({
      token: s.token,
      spaceId: parentChannel.spaceId,
      channelIds: [message.threadChannelId],
    });
    const resolved = result.channels.find((channel) => channel.id === message.threadChannelId) ?? null;
    if (resolved) setChannels((current) => replaceChannel(current, resolved));
    return resolved;
  }

  async function openMessageThread(message: TimelineItem) {
    try {
      const threadChannel = await findMessageThreadChannel(s.selectedChannel, message);
      if (threadChannel) navigateWorkspacePath(channelAppPath(threadChannel, s.spaces), {
        view: "messages",
        channelId: threadChannel.id,
      });
    } catch (err) {
      setHistoryError(userErrorMessage(err, "Couldn't open the thread"));
    }
  }

  async function changeMessageInSelectedChannel<T extends ChannelMessage>(
    message: TimelineItem,
    change: (accessToken: string, channelId: string, messageId: string, publish: (intent: FlowChange) => Promise<() => boolean>) => Promise<T>,
    options?: { readonly rethrow?: boolean; readonly afterMerge?: Promise<boolean> },
  ): Promise<T | undefined> {
    const targetChannelId = message.channelId || s.selectedChannel?.id;
    if (!s.token || !targetChannelId || !message.messageId || message.isEvent || (targetChannelId === s.selectedChannel?.id && !s.canUseSelectedChannel)) {
      if (options?.rethrow) throw new Error("Couldn't update the message because its conversation isn't ready yet");
      return undefined;
    }
    let saving: ReturnType<typeof s.historyBook.beginChange> | undefined;
    try {
      const updatedMessage = await change(s.token, targetChannelId, message.messageId, async (intent) => {
        saving = s.historyBook.beginChange({ ...intent, waitsForMerge: Boolean(options?.afterMerge) });
        if (options?.afterMerge && !(await options.afterMerge)) {
          saving.fail("merge");
          throw new Error("Merge not confirmed");
        }
        return saving.current;
      });
      if (saving && !saving.current()) return undefined;
      mergeAndRememberChannelHistory(targetChannelId, [updatedMessage]);
      saving?.acknowledge();
      setHistoryError(null);
      return updatedMessage;
    } catch (err) {
      if (saving && !saving.current()) return undefined;
      if (saving) saving.fail(err instanceof XMatrixApiError ? flowFailure(err.status, err.code) : "temporary");
      else setHistoryError(userErrorMessage(err, "Couldn't update the message"));
      if (options?.rethrow) throw err;
      return undefined;
    }
  }

  const toggleMessageReaction = (message: TimelineItem, emoji: string) =>
    changeMessageInSelectedChannel(message, (
      accessToken,
      channelId,
      messageId,
    ) => reactToChannelMessage(accessToken, channelId, messageId, emoji));

  async function editMessage(
    message: TimelineItem,
    body: string,
    options?: EditMessageOptions,
  ): Promise<LiveBlockOpeningReceipt | void> {
    const targetChannelId = message.channelId || s.selectedChannel?.id;
    const channel = (targetChannelId ? s.channelsRef.current.find((c) => c.id === targetChannelId) : undefined)
      ?? (s.selectedChannel?.id === targetChannelId ? s.selectedChannel : null);
    const committed = await changeMessageInSelectedChannel<ChannelMessageEditReceipt>(
      message,
      async (accessToken, channelId, messageId, publish) => {
        const previousHeld = s.historyBook.get(channelId)?.messages.find((entry) => entry.messageId === messageId);
        const prior = s.historyBook.localChange(channelId, messageId);
        const existingAttachments = previousHeld?.attachments ?? (prior ? [] : message.attachments ?? []);
        const newAttachments = [...(prior?.addedFiles ?? []), ...(options?.attachments ?? [])].filter(
          (file, index, files) => files.findIndex((item) => item.id === file.id) === index &&
            !existingAttachments.some((item) => item.id === file.id || (file.contentHash && item.contentHash === file.contentHash)),
        );
        const baseBody = prior && previousHeld && prior.baseBody !== previousHeld.body
          ? previousHeld.body
          : prior?.baseBody ?? options?.baseBody ?? previousHeld?.body;
        const allAttachments = [...existingAttachments, ...newAttachments];
        const normalized = newAttachments.length > 0 || body.includes("](attachment:")
          ? sentPictures({ body, selections: [] }, (ref) => {
              if (/^[1-9][0-9]*$/u.test(ref)) {
                const idx = Number(ref);
                if (allAttachments.length === 0) return idx;
                return idx <= allAttachments.length ? channelMediaUrl(allAttachments[idx - 1]) ?? idx : undefined;
              }
              const at = allAttachments.findIndex((item) => item.id === ref);
              return at < 0 ? undefined : channelMediaUrl(allAttachments[at]) ?? at + 1;
            })
          : { body };
        const attachmentsOnly = options?.attachmentsOnly === true;
        const repeat = prior?.status === "failed" && prior.failure === "temporary" &&
          prior.body === normalized.body && prior.baseBody === baseBody && prior.recoveryOpIds === options?.recoveryOpIds;
        const commandId = (repeat && prior.commandId) || crypto.randomUUID();
        const current = !attachmentsOnly && !previousHeld?.recalledAt && !previousHeld?.deletedAt
          ? await publish({
            channelId,
            messageId,
            commandId,
            body: normalized.body,
            baseBody: baseBody ?? message.body,
            recoveryOpIds: options?.recoveryOpIds,
            ...(newAttachments.length ? { addedFiles: newAttachments } : {}),
          })
          : undefined;
        const seedMedia = (files?: readonly ChannelAttachment[]) => {
          if (newAttachments.length && s.user?.id) {
            seedChannelAttachmentMedia({
              channelId,
              viewerId: `user:${s.user.id}`,
              authenticated: true,
            }, newAttachments, files);
          }
        };
        seedMedia(allAttachments);
        let resolvedAttachments = allAttachments;
        if (newAttachments.length && channel) {
          const committedRefs = await commitMessageAttachmentRefs({
            token: accessToken, messageId,
            visibilityScopeId: channelVisibilityScope({
              mode: channel.mode,
              channelId: channel.id,
              spaceId: channel.spaceId,
            }),
            attachments: messageAttachmentBindings(newAttachments),
          });
          await attachChannelMessageAttachments(accessToken, channelId, messageId, committedRefs);
          const reconciledNew = newAttachments.map((item) => {
            const matched = committedRefs.find((entry) => entry.attachmentId === item.id || (Boolean(item.contentHash) && entry.contentHash === item.contentHash));
            return {
              ...item,
              id: matched?.attachmentId ?? item.id,
              version: Number.isSafeInteger(item.version) && (item.version ?? 0) >= 1 ? item.version! : 1,
            };
          });
          resolvedAttachments = [...existingAttachments, ...reconciledNew];
          seedMedia(resolvedAttachments);
        }
        if (attachmentsOnly) {
          const latestHeld = s.historyBook.get(channelId)?.messages.find((entry) => entry.messageId === messageId) ?? previousHeld;
          if (latestHeld && !latestHeld.recalledAt && newAttachments.length > 0) {
            const merged = { ...latestHeld, attachments: resolvedAttachments };
            mergeAndRememberChannelHistory(channelId, [merged], undefined, false);
            return merged;
          }
          if (previousHeld) return { ...previousHeld, attachments: resolvedAttachments };
          return {
            messageId, channelId, body: message.body, sentAt: message.sentAt,
            from: { kind: "user", id: message.senderId ?? `user:${s.user?.id ?? ""}`, label: message.author },
            attachments: resolvedAttachments,
          } as unknown as ChannelMessage;
        }
        const updated = await updateChannelMessage(accessToken, channelId, messageId, normalized.body, {
          commandId, current,
          ...(baseBody !== undefined ? { baseBody } : {}),
          ...(options?.recoveryOpIds?.length ? { recoveryOpIds: options.recoveryOpIds } : {}),
          ...(options?.fold !== undefined ? { fold: options.fold } : {}),
        });
        const mergedAttachments = updated.attachments?.length ? updated.attachments : (resolvedAttachments.length ? resolvedAttachments : updated.attachments);
        const resolvedUpdated = mergedAttachments !== updated.attachments ? {
          ...updated,
          attachments: mergedAttachments,
        } : updated;
        seedMedia(resolvedUpdated.attachments);
        return resolvedUpdated;
      },
      { rethrow: true, afterMerge: options?.afterMerge },
    );
    if (!committed) return undefined;
    return {
      blockId: committed.messageId, body: committed.body, attachments: committed.attachments ?? [],
      ...(committed.settledRecoveryOpIds?.length ? { settledRecoveryOpIds: committed.settledRecoveryOpIds } : {}),
    };
  }

  async function recallMessage(message: TimelineItem, options?: RecallMessageOptions) {
    await changeMessageInSelectedChannel(
      message,
      async (accessToken, channelId, messageId, publish) => {
        const previousHeld = s.historyBook.get(channelId)?.messages.find((entry) => entry.messageId === messageId);
        const recalledAt = new Date().toISOString();
        const commandId = options?.commandId ?? crypto.randomUUID();
        const expectedEntityVersion = options?.expectedEntityVersion ?? previousHeld?.entityVersion;
        const current = await publish({
          channelId,
          messageId,
          body: "",
          baseBody: previousHeld?.body ?? message.body,
          recalledAt,
          commandId,
          expectedEntityVersion,
        });
        if (options?.crdtFlushed) {
          try {
            await options.settled;
            return previousHeld
              ? { ...previousHeld, body: "", recalledAt }
              : ({
                  messageId, channelId, body: "", sentAt: message.sentAt, recalledAt,
                  from: { kind: "user", id: message.senderId ?? `user:${s.user?.id ?? ""}`, label: message.author },
                } as unknown as ChannelMessage);
          } catch (err) {
            if (!(err instanceof Error && err.message === "tombstone_unconfirmed")) throw err;
          }
        }
        return recallChannelMessage(accessToken, channelId, messageId, { commandId, expectedEntityVersion, current });
      },
      { afterMerge: options?.afterMerge },
    );
  }

  async function dismissProblemMessage(message: TimelineItem): Promise<void> {
    const targetChannelId = message.channelId || s.selectedChannel?.id;
    const accessToken = s.token;
    const targetIds = collectDismissibleProblemMessageIds(message);
    if (!targetChannelId || !accessToken || !targetIds.length) return;
    const retryIds = collectDismissibleQuotaRetryIds(message);
    if (retryIds.length) {
      await Promise.allSettled(retryIds.map((retryId) => xmatrixRawResponse(WEB_PROXY_ROUTES.channel_quota_retry(targetChannelId, retryId), {
        method: "POST", cache: "no-store",
        headers: { Authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      })));
    }
    try {
      for (const targetId of targetIds) {
        try {
          await recallChannelMessage(accessToken, targetChannelId, targetId, { permanent: true });
        } catch (err) {
          if (!(err instanceof XMatrixApiError && err.status === 404)) throw err;
        }
      }
      s.invalidateStaleChannelHistory(targetChannelId);
      setHistoryError(null);
    } catch (err) {
      setHistoryError(userErrorMessage(err, "Couldn't update the message"));
    }
  }

  const desktopPlatform = s.desktopContext?.platform || s.desktopBridge?.platform;
  const desktopFullScreen = useDesktopFullScreen(s.desktopBridge);
  const desktopFrameClass = desktopPlatform === "darwin"
    ? (desktopFullScreen ? "xmatrix-desktop-macos xmatrix-desktop-fullscreen" : "xmatrix-desktop-macos")
    : desktopPlatform === "win32"
      ? "xmatrix-desktop-windows"
      : undefined;

  return {
    ...s,
    handleTimelineScrollPositionChange,
    handleTimelineScrollGesture,
    handleTimelineNearTop,
    handleTimelineLoadOlder,
    handleConsumePrefetchedOlder,
    handleTimelineReact,
    handleTimelineEdit,
    handleTimelineRecall,
    handleTimelineDismissProblem,
    handleTimelineUnsentAction,
    handleTimelineJumpToMessage,
    handleTimelineOpenThread,
    desktopFrameClass,
    handleTimelineRebornSender,
    handleTimelineQuestionnaireAnswer,
    handleTimelineOpenInternalAppLink,
    timeline,
    selectedThreadRootContext,
    openAgentTrace,
    closeAgentTrace,
    agentTraceHistoryTargetKey,
    loadOlderAgentTrace,
    localMentionContext,
    localWorkspaces,
    localManagedAgents,
    localSetupReady,
    localMachineName,
    nameLocalMachine,
    machines,
    refreshAgentPresetDiscoveries,
    checkDesktopUpdates,
    installDesktopUpdate,
    startDesktopDaemon,
    reconnectDesktopMachine,
    installDesktopCli,
    stopDesktopDaemon,
    restartDesktopDaemon,
    addLocalWorkspace,
    importDiscoveredWorkspace,
    importDiscoveredAgent,
    removeLocalWorkspace,
    revealLocalWorkspace,
    checkLocalRuntime,
    completeDesktopSetup,
    openLocalAgentDiscovery,
    changeAppView,
    openHarnessProfile,
    openHumanProfile,
    profileUserId,
    openAppsForSpace,
    backToMore,
    selectSpace,
    openMigratedSpacePages,
    openMobileChannelDetails,
    closeMobileChannelDetails,
    backToChannelList,
    navigateToChannel,
    copyChannelLink,
    startPageConversation,
    sendInConversation,
    openPage,
    closePage,
    openPageConversation,
    closePageConversation,
    updateSpaceMemberPermissions,
    updateSpacePreferredLanguage,
    renameSpace,
    deleteSpace,
    restoreSpace,
    openNewConversation,
    createNewConversation,
    activateCreatedConversation,
    sendNewConversationMessage,
    updateChannelVisibility,
    createSpace,
    startBlankSpace,
    createSpaceInviteCode,
    inviteSpaceMembers,
    updateSpaceMemberRole,
    removeSpaceMember,
    stopAgentInstance,
    interruptAgentInstance,
    rebornAgentInstance,
    handoffAgentInstance,
    openAgentCreate,
    openLocalManagedAgentEdit,
    renameChannel,
    saveAgentConfig,
    deleteAgent,
    sendChannelMessage,
  };
}
export type WorkspaceShellModel = ReturnType<typeof useWorkspaceShellActions>;
