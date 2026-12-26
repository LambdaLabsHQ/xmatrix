"use client";
import * as ss from "#mbt/shell_state";
import { requireSnapshot } from "./channel-history-input";
import { collectDismissibleProblemMessageIds, collectDismissibleQuotaRetryIds } from "./agent-problem-rows";
import { TIMELINE_HEIGHT_PROBE_ATTRIBUTE } from "./timeline-send-rise";
import { useChannelReadCounts } from "./channel-read-counts";
import { announceCatalogChange } from "./channel-catalog-refresh";
import { useQueryClient } from "@tanstack/react-query";
import {
  AGENT_PRESETS, HUB_ROUTES, WEB_PROXY_ROUTES, agentLaunchExecutable, appViewSelectionQuery, browserPageMetadata,
  canonicalRegistrationHarness, channelVisibilityScope, crossChannelReplyRelay, decodeChannelSnapshot,
  formatChannelDocumentHash, isAppSelectionView, parseChannelDocumentHash, parseNaturalInstanceId, presenceInstanceId,
  resolveChannelSectionAddress, type AgentRegistrationDetails, type ChannelAttachment,
  type ChannelDocumentFragment, type ChannelMessage, type ChannelOutlineResponse, type ChannelSnapshot,
  type CollaboratorReconcileResponse, type ProblemLocale, type QuestionnaireState, type SerializedAgentInstance,
  type SerializedChannel, type SerializedSpace, type SerializedWorkspace, type SpaceMemberPermissions,
} from "@xmatrix/protocol";
import { formatHandoffError, stripInstanceOrdinalSuffix, type HandoffActionResult } from "./handoff-candidates";
import { commitMessageAttachmentRefs } from "@/lib/relay-v2/message-attachment-upload-client";
import { messageAttachmentBindings } from "./workspace-shell-message-model";
import { pageShellActions, parseInternalPageLink } from "./page-shell-actions";
import { CONNECTOR_EMBED_SCHEME, parseConnectorEmbedHref } from "./flow-inline-embeds-model";
import { pageApi } from "@/lib/pages/page-client";
import { openAppUpgradeWall } from "@/lib/app-client-compatibility";
import { useDesktopFullScreen } from "@/lib/desktop/use-desktop-full-screen";
import {
  desktopUpdaterNeedsManualReinstall, desktopUpdaterNeedsQuietProbe, usesDesktopUpdater, safeCheckDesktopUpdates,
} from "@/lib/desktop/updater-recovery";
import { reportDesktopDaemonFailure } from "@/lib/desktop-daemon-failure-report";
import { localSetupMachine, rejoinDesktopMachine } from "@/lib/desktop/rejoin-machine";
import { trackDesktopSessionSync } from "@/lib/desktop/session-exchange";
import { type DiscussionQuote } from "./selection-discussion";
import type { LiveBlockOpeningReceipt } from "./live-block-editor";
import {
  announceEmbedClearPageThread, announceEmbedOutboxAck, announceEmbedOutboxRegister, announceEmbedPageThread,
  announceEmbedReady, announceEmbedSpace, embedBrowserPage, isExtensionCompanion, subscribeEmbedOpen,
  subscribeEmbedStartConversation, type EmbedOutboxChannelCreate, type EmbedPendingMessage,
  type EmbedStartConversation,
} from "@/lib/extension-embed";
import {
  errorFromResponse, requireResponseOk, unexpectedResponse, XMatrixApiError, xmatrixApiRequest, xmatrixRawResponse,
} from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { appAddressHref, appAddressOrigin } from "@/lib/app-address";
import { createConversation, plannedConversation, type ConversationRequest } from "./start-conversation";
import { isMessageSendDeadlineError } from "@/lib/relay-v2/message-send-deadline";
import { applyChannelOpenBundleToCaches, applyOlderRegionOpenBundleToCaches, channelOutlineQueryKey } from "./channel-open-bundle-cache";
import { channelCatalogHeadSequence } from "./channel-history-warmup";
import { isSupersededPreviewTarget } from "./live-redex-index";
import { fetchChannelCatalogResolve } from "./channel-catalog-query";
import { useHumanProfileViewState } from "./use-human-profile-view-state";
import {
  commitReconciledOutgoing, createUnconfirmedSendReconciler, reconnectableUnconfirmedSends,
} from "./reconcile-unconfirmed-send";
import type { DesktopAgentPresetDiscovery, DesktopUpdateStatus, DesktopWorkspaceCandidate } from "@/lib/desktop/bridge";
import { flowFailure, rebaseFlowBody, type FlowChange } from "./flow-edit-memory";
import { useFlowAutoSync } from "./use-flow-auto-sync";
import { earliestPositionCursor } from "./channel-history";
import { INITIAL_HISTORY_LIMIT, TIMELINE_BOTTOM_STICK_MS } from "./workspace-shell-constants";
import { createMobileChannelHistoryNavigation } from "./mobile-channel-history-navigation";
import { sendHumanChannelFocus } from "./send-human-channel-focus";
import { agentHarnessSelectionId } from "./agent-list-groups";
import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction,
} from "react";
import { withBusyInstance } from "./agent-work-view";
import { channelMediaUrl, sentPictures } from "./inline-attachments";
import { seedChannelAttachmentMedia } from "./message-attachment-media-store";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import { localMentionContextFromDaemon, parseAppMentions } from "@/components/dashboard/mention-complete";
import { channelKey, commitSent, patchDraft } from "@/components/dashboard/composer-draft-algebra";
import { useAgentTraceHistorySync } from "@/components/dashboard/use-agent-trace-history-sync";
import { resolveAgentTraceTargetOwner } from "@/components/dashboard/agent-trace-target";
import { workspaceKey } from "@/components/dashboard/agent-workspaces";
import {
  absoluteChannelUrl, channelAppPath, channelTitle, parseInternalChannelLink, resolveChannelRouteKey,
  resolveSpaceRouteKey, spaceAppPath,
} from "@/components/dashboard/channel-links";
import { APP_CONNECTORS } from "@/lib/app-connectors";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { checkLocalHarness } from "./space-agent-setup";
import { recordOnboardingStep } from "@/lib/onboarding-funnel";
import { mergeChannelOutlineEntries } from "./document-heading-outline-model";
import { createPersonalSpaceForStart } from "./workspace-admin-views";
import { appRouteInfo, clearBrowserHash } from "./workspace-shell-navigation";
import {
  createSpaceInviteCodeRequest, type SpaceInviteCodeOptions,
} from "@/components/dashboard/space-invite-codes";
import {
  AgentConfigForm, AgentTraceTarget, AppView, ChannelCreateMode, ChannelHistoryCacheEntry, ComposerSendSnapshot,
  DESKTOP_SETUP_VERSION, EVENT_LIMIT, LocalManagedAgent, OLDER_HISTORY_LIMIT, OutgoingMessage, SpaceInviteResult,
  SpaceInviteRole, SpaceMemberActionResult, TimelineItem, agentInstanceTargetAddress, agentPresetOrCustom,
  appLinkDocumentAddressFromHash, appLinkMessageIdFromHash, appViewPath, appendChannelMessageWithAttachments,
  claimOutgoingClientIdForEntry, appendOutgoingTimelineItems, buildLocalManagedAgents, buildMachineSummaries,
  buildTimeline, agentBusyTraceStaleActivity, canInviteToSpace, copyTextToClipboard, daemonStatusNeedsSessionSync,
  desktopDaemonNeedsFirstSession, defaultAgentName, parseConfigList, deleteWorkspace, desktopUpdateErrorStatus,
  earliestPositiveSequence, emptyAgentConfigForm, eventLabel, exchangeDesktopCliSession, fetchChannels,
  fetchEvents, fetchProjects, fetchSpaces, isLlmTraceEvent, isNativeNotificationEvent, isThreadChannel,
  isTimelineNearBottom, isValidChannelMessage, localWorkspacesForDesktop, metadataString,
  nativeNotificationEventMessageId, nativeNotificationEventMessageIdWasHandled, notificationPathForEvent,
  optimisticDesktopUpdateInstallStatus, pushBrowserPath, reactToChannelMessage, rebornTargetForMessageSender,
  recallChannelMessage, registerWorkspace, replaceBrowserPath, replaceChannel, replaceSpace, replaceWorkspace,
  replyPreviewSequence, followTimelineBottom, observeTimelineContentResize, restoreTimelineScrollTop,
  scrollTimelineToBottom, timelineStandsWhereLanded, sortProjects, threadChannelForMessage,
  timelineBelongsToChannel, attachChannelMessageAttachments, type ChannelMessageEditReceipt, updateChannelMessage,
  useStableCallback, viewLabels,
} from "./workspace-shell-modules";
import { MESSAGE_SEND_FAILED_FALLBACK, type UnsentMessageAction } from "./message-unsent-notice";
import { refreshSpaceAllowanceAfterRefusal } from "./space-allowance-notice";
import { sameValue, shareByKey } from "../../lib/same-value";
import { blockStreamNewMessages } from "./live-reply-rows";
import { useBlockStreamNewBlocks } from "./use-channel-live";
import { createSenderDirectory, useRealtimeChannelValue } from "./realtime-channels";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { registrationSpaceCommand } from "./registration-space-command";
import { describeError, UserFacingProblem, userErrorMessage } from "../../lib/user-facing-error";
import { confirmAccessForAdd } from "./agent-access";
import type { WorkspaceShellState } from "./use-workspace-shell-state";
import { spaceMemberCanCreate } from "./space-member-permissions";
import type { QuestionnaireAnswer } from "./questionnaire-card";
import { SCROLLING_MOVES_NO_ROWS, timelineScrollRest } from "./timeline-scroll-rest";
import {
  OLDER_HISTORY_FETCH_TIMEOUT_MS, olderHistoryQueryScopeKey, olderPageAdvancedCursor,
} from "./older-history-prefetch";
import { SentUploadFailed, settleSentUploads } from "./sent-upload";
import { getPrecomputedTimelineBase, hasRichMessageRowsToPrewarm } from "./timeline-precompute-cache";
import {
  promoteLocationHashJump, promoteLocationHashSectionJump, shouldHighlightMessageJump, type TimelineJumpTarget,
} from "./use-message-jump";

const EMPTY_REFERENCED_CHANNELS: ChannelSnapshot[] = [];
const EMPTY_TIMELINE_READ_COUNTS: Record<string, number> = {};

function snapshotChannelReadCounts(counts: WorkspaceShellState["channelReadCounts"]): Record<string, number> {
  return counts.getSnapshot();
}

const referencedChannelsCache = new WeakMap<
  readonly ChannelMessage[],
  WeakMap<readonly ChannelSnapshot[], Map<string, ChannelSnapshot[]>>
>();

const lastReferencedChannelsByMessages = new WeakMap<readonly ChannelMessage[], Map<string, ChannelSnapshot[]>>();

function resolveReferencedChannelsForMessages(
  targetId: string | undefined,
  messages: readonly ChannelMessage[],
  allChannels: readonly ChannelSnapshot[],
): ChannelSnapshot[] {
  let byCatalog = referencedChannelsCache.get(messages);
  if (!byCatalog) {
    byCatalog = new WeakMap();
    referencedChannelsCache.set(messages, byCatalog);
  }
  let byTarget = byCatalog.get(allChannels);
  if (!byTarget) {
    byTarget = new Map();
    byCatalog.set(allChannels, byTarget);
  }
  const cacheKey = targetId ?? "";
  const cached = byTarget.get(cacheKey);
  if (cached) return cached;

  const indices = ss.ssResolveReferencedChannelIndices(
    targetId,
    messages.map((m) => ({
      isAgent: m.from.kind === "agent",
      originChannelId: m.from.kind === "agent" ? m.from.originChannelId : undefined,
      relaySourceChannelId: crossChannelReplyRelay(m.metadata)?.sourceChannelId,
    })),
    allChannels.map((c) => ({
      id: c.id,
      isThread: c.metadata?.kind === "thread",
      threadRootChannelId: metadataString(c.metadata, "threadRootChannelId"),
    })),
  );
  let resolved = indices.length === 0 ? EMPTY_REFERENCED_CHANNELS : indices.map((idx) => allChannels[idx]!);
  if (resolved.length > 0) {
    let lastByTarget = lastReferencedChannelsByMessages.get(messages);
    if (!lastByTarget) {
      lastByTarget = new Map();
      lastReferencedChannelsByMessages.set(messages, lastByTarget);
    }
    const prev = lastByTarget.get(cacheKey);
    if (prev && prev.length === resolved.length && prev.every((item, i) => item === resolved[i])) {
      resolved = prev;
    } else {
      lastByTarget.set(cacheKey, resolved);
    }
  }
  byTarget.set(cacheKey, resolved);
  return resolved;
}

export function useWorkspaceShellActions(s: WorkspaceShellState) {
  const fetch = useXMatrixQueryFetch(s.authenticatedUserId);
  const queryClient = useQueryClient();
  const { profileUserId, setProfileUserId } = useHumanProfileViewState();
  const {
    setBrowserPath, bumpMessageJumpRevision, setView, setBrowserHash, landMessageJump, isTimelineTailMessage,
    settleMessageJump, armMessageJumpHighlight, queueMessageJump, cancelMessageJump, beginMessageJumpSeek,
    finishMessageJumpSeek, setChannels, setSpaces, setProjects, setEvents, setChannelReadCounts,
    setChannelReadCountsBaselineReady, setSelectedChannelId, setPendingExplicitSpaceId, runMobileScreenTransition,
    setWorkingSpaceId, setLoadingWorkspace, setLoadingHistory, setOlderLoadingChannelId, setOlderErrorChannelId,
    olderHistoryPrefetcher, setReborningAgentInstanceIds, setRenamingChannelId, setUpdatingChannelVisibilityId,
    setOutgoingMessages, setError, setHistoryError, setAgentsError, setSpacesError, setSpaceCreateError,
    setMobileChannelDetailsOpen, setDesktopContext, setDesktopDaemonStatus, setDesktopUpdateStatus,
    setDesktopSetupStatus, setAgentPresetDiscoveries, setLoadingAgentPresetDiscoveries, setLocalActionBusy,
    setLocalActionError, setRuntimeCheck, setCheckingDesktopUpdates, composerDraftAtom, setAgentTraceTarget,
    setAgentTraceHistoryPanelState, cancelAgentTraceHistoryBootstrap, reconcileAgentTraceChannelAccess,
    setAgentConfigDialog, setAgentConfigForm, setSavingAgentConfig, setDeletingAgentId, setComposingConversation,
    setWorkspaceSearchOpen, setRenamingSpaceId, setNewSpaceName, setCreatingSpace, mergeAndRememberChannelHistory,
    queueChannelTimelineScroll, markChannelReadToSequence, applyChannelHistory, recordHistoryTailBase,
    markNativeMessageNotified,
  } = s;

  const fetchChannelHistory = s.fetchChannelHistoryQuery;
  const olderHistoryInFlightChannelRef = useRef<string | null>(null);
  const olderHistoryAbortRef = useRef<AbortController | null>(null);
  const olderHistoryGenerationRef = useRef(0);
  useLayoutEffect(() => {
    const activeChannelId = s.selectedChannelId;
    if (olderHistoryInFlightChannelRef.current !== activeChannelId) {
      olderHistoryGenerationRef.current += 1;
      olderHistoryAbortRef.current?.abort();
      olderHistoryAbortRef.current = null;
      olderHistoryInFlightChannelRef.current = null;
      setOlderLoadingChannelId(null);
    }
    setOlderErrorChannelId(null);
    return () => {
      olderHistoryGenerationRef.current += 1;
      olderHistoryAbortRef.current?.abort();
      olderHistoryAbortRef.current = null;
      olderHistoryInFlightChannelRef.current = null;
    };
  }, [s.selectedChannelId, setOlderErrorChannelId, setOlderLoadingChannelId]);

  const handleTimelineScrollPositionChange = useStableCallback((pinned: boolean, scrollTop: number) => {
    const plan = ss.ssPlanTimelineScrollPositionChange({
      timelineActive: s.timelineActiveRef.current, pinned,
      standsWhereLanded: !pinned && timelineStandsWhereLanded(s.timelineScrollRef.current, scrollTop),
      hasPendingChannelScroll: Boolean(s.pendingChannelScrollRef.current), nowMs: Date.now(),
      bottomStickUntilMs: s.timelineBottomStickUntilRef.current,
    });
    if (plan.ignore) return;
    if (plan.clearBottomStick) s.timelineBottomStickUntilRef.current = 0;
    if (plan.runStickCleanup) s.timelineBottomStickCleanupRef.current?.();
    if (plan.clearPendingChannelScroll) s.pendingChannelScrollRef.current = null;
    if (plan.updatePinnedAndTop) {
      s.timelinePinnedToBottomRef.current = pinned;
      s.timelineScrollTopRef.current = scrollTop;
    }
  });

  const handleTimelineScrollGesture = useStableCallback(() => {
    if (!s.timelineScrollRef.current) return;
    const stagedChannelId = s.fastChannelSwitchStore.getSnapshot()?.channel.id ?? null;
    if (stagedChannelId) s.earlyScrollGestureChannelIdRef.current = stagedChannelId;
    s.timelineBottomStickUntilRef.current = 0;
    s.timelineBottomStickCleanupRef.current?.();
    s.pendingChannelScrollRef.current = null;
    cancelMessageJump();
    s.timelinePinnedToBottomRef.current = isTimelineNearBottom(s.timelineScrollRef.current);
  });

  const handleTimelineNearTop = useStableCallback(() => {
    if (s.pendingChannelScrollRef.current) return;
    void loadOlderMessages();
  });

  const handleTimelineLoadOlder = useStableCallback(() => {
    s.timelineBottomStickUntilRef.current = 0;
    s.timelineBottomStickCleanupRef.current?.();
    void loadOlderMessages();
  });

  const handleConsumePrefetchedOlder = useStableCallback((): boolean => {
    if (!s.selectedChannel || s.history.length === 0 || !s.hasOlderMessages) return false;
    const channelId = s.selectedChannel.id;
    const { olderCursor, contentRevision, stagedPage } = resolveOlderHistoryPrefetch(s.selectedChannel);
    if (stagedPage) { commitStagedOlderPage(channelId, olderCursor, stagedPage); return true; }
    if (olderCursor && olderHistoryPrefetcher.hasInFlight(channelId, olderCursor, contentRevision)) {
      void loadOlderMessages();
      return true;
    }
    return false;
  });

  const handleTimelineSeekForJump = useStableCallback((channelId: string, messageId: string, sequence: number, requestId: number) => {
    void seekHistoryForMessageJump(channelId, messageId, sequence, requestId);
  });
  const handleTimelineReact = useStableCallback((message: TimelineItem, emoji: string) => { void toggleMessageReaction(message, emoji); });

  type EditMessageOptions = {
    readonly afterMerge?: Promise<boolean>;
    baseBody?: string;
    attachments?: readonly ChannelAttachment[];
    attachmentsOnly?: boolean;
    recoveryOpIds?: readonly string[];
    fold?: import("@xmatrix/protocol").BlockFold | null;
  };
  const handleTimelineEdit = useStableCallback((message: TimelineItem, body: string, options?: EditMessageOptions) => editMessage(message, body, options));

  type RecallMessageOptions = {
    readonly afterMerge?: Promise<boolean>;
    readonly crdtFlushed?: boolean;
    readonly settled?: Promise<void>;
    readonly commandId?: string;
    readonly expectedEntityVersion?: number;
  };
  const handleTimelineRecall = useStableCallback((message: TimelineItem, options?: RecallMessageOptions) => { void recallMessage(message, options); });
  const handleTimelineDismissProblem = useStableCallback((message: TimelineItem) => dismissProblemMessage(message));

  const handleTimelineUnsentAction = useStableCallback((message: TimelineItem, action: UnsentMessageAction) => {
    const change = message.localSave && message.channelId && message.messageId
      ? s.historyBook.localChange(message.channelId, message.messageId)
      : undefined;
    const plan = ss.ssPlanTimelineUnsentAction({
      hasLocalSave: Boolean(message.localSave), hasChannelId: Boolean(message.channelId),
      hasMessageId: Boolean(message.messageId), action, localStatus: change?.status ?? "",
      localFailure: change?.failure ?? "", hasRecalledAt: Boolean(change?.recalledAt),
    });
    if (plan.route === "ignore") return;
    if (plan.route === "discard_local" && change) { s.historyBook.discardChange(change); return; }
    if (plan.route === "retry_local_recall" && change) {
      void recallMessage(message, { commandId: change.commandId, expectedEntityVersion: change.expectedEntityVersion });
      return;
    }
    if (plan.route === "retry_local_edit" && change) {
      void editMessage(message, message.body, { baseBody: change.baseBody, recoveryOpIds: change.recoveryOpIds }).catch(() => undefined);
      return;
    }
    resolveUnsentMessage(message, action);
  });

  const handleTimelineJumpToMessage = useStableCallback((messageId: string, sequence?: number, actorKey?: string, target?: TimelineJumpTarget) => {
    const channelId = s.selectedChannelIdRef.current;
    if (!channelId || !messageId) return;
    queueMessageJump(channelId, messageId, sequence, actorKey, target);
  });
  const handleTimelineOpenThread = useStableCallback((message: TimelineItem) => { void openMessageThread(message); });
  const handleTimelineRebornSender = useStableCallback((message: TimelineItem) => { void rebornMessageSender(message); });
  const handleTimelineQuestionnaireAnswer = useStableCallback((message: TimelineItem, answer: QuestionnaireAnswer) => sendQuestionnaireAnswer(message, answer));
  const handleTimelineOpenInternalAppLink = useStableCallback((href: string) => openInternalAppLink(href));
  useEffect(() => s.desktopBridge?.onOpenAppLink?.(handleTimelineOpenInternalAppLink), [handleTimelineOpenInternalAppLink, s.desktopBridge]);

  const renderableHistoryCache = useMemo(() => {
    if (!s.historyRenderAuthorized || !s.selectedChannelId || s.historyCacheRevision < 0 || !s.channels) {
      return new Map<string, ChannelHistoryCacheEntry>();
    }
    return new Map(s.historyBook.channelIds().map((id) => [id, s.historyBook.document(id)!]));
  }, [s.channels, s.historyBook, s.historyCacheRevision, s.historyRenderAuthorized, s.selectedChannelId]);

  const renderableOutgoingMessages = useMemo(() => {
    const matches = ss.ssProjectRenderableOutgoing(
      s.outgoingMessages.map((m) => ({ clientMessageId: m.clientMessageId, replyToMessageId: m.replyToMessageId })),
      s.renderableHistory.map((m) => ({
        messageId: m.messageId,
        authorLabel: m.from.label,
        body: m.body,
        recalled: Boolean(m.recalledAt),
        hasSequence: typeof m.sequence === "number",
        sequence: m.sequence ?? 0,
      })),
    );
    return matches.map((match) => {
      const msg = s.outgoingMessages[match.outgoingIndex]!;
      if (!msg.replyToMessageId) return msg;
      return {
        ...msg,
        replyTo: match.hasReplyTarget
          ? {
              messageId: match.replyMessageId,
              author: match.replyAuthor,
              body: match.replyBody,
              ...replyPreviewSequence(match.hasReplySequence ? match.replySequence : undefined),
            }
          : undefined,
      };
    });
  }, [s.outgoingMessages, s.renderableHistory]);

  const [senderDirectory] = useState(createSenderDirectory);
  const agentSenderIds = useMemo(
    () => ss.ssCollectAgentSenderIds(s.renderableHistory.map((m) => (m.from.kind === "agent" && m.from.instanceId ? m.from.instanceId : ""))),
    [s.renderableHistory],
  );
  const selectedChannelId = s.selectedChannel?.id;
  const lateSenders = useRealtimeChannelValue(
    s.selectedChannel,
    useCallback((live) => !live || !selectedChannelId ? "" : agentSenderIds.filter((id) => live.presence?.instances.has(presenceInstanceId(id)) && !senderDirectory.knows(selectedChannelId, id)).join("\n"), [agentSenderIds, selectedChannelId, senderDirectory]),
    s.realtimeChannels,
  );
  const previousTimelineRef = useRef<readonly TimelineItem[]>([]);
  const previousTimelineChannelIdRef = useRef<string | undefined>(undefined);
  const timelineReferencedChannelsRef = useRef<ChannelSnapshot[]>(EMPTY_REFERENCED_CHANNELS);
  const timelineReferencedChannels = useMemo(() => {
    const next = resolveReferencedChannelsForMessages(s.selectedChannel?.id, s.renderableHistory, s.channels);
    if (next.length === 0) { timelineReferencedChannelsRef.current = EMPTY_REFERENCED_CHANNELS; return EMPTY_REFERENCED_CHANNELS; }
    const prev = timelineReferencedChannelsRef.current;
    if (prev.length === next.length && prev.every((item, index) => item === next[index])) return prev;
    timelineReferencedChannelsRef.current = next;
    return next;
  }, [s.channels, s.renderableHistory, s.selectedChannel?.id]);

  const prewarmQueueRef = useRef<Map<string, readonly ChannelMessage[]>>(new Map());
  const prewarmTimerRef = useRef(0);
  const prewarmStateRef = useRef({ user: s.user, readCounts: s.channelReadCounts, spaceMembers: s.currentSpace?.members });
  prewarmStateRef.current = { user: s.user, readCounts: s.channelReadCounts, spaceMembers: s.currentSpace?.members };
  useEffect(() => {
    const prewarmHandlerRef = s.prewarmTimelineHandlerRef;
    const prewarmQueue = prewarmQueueRef.current;
    const drainOne = () => {
      prewarmTimerRef.current = 0;
      const first = prewarmQueueRef.current.entries().next();
      if (first.done) return;
      const [cid, msgs] = first.value;
      prewarmQueueRef.current.delete(cid);
      const catalogCh = s.channelsRef.current.find((ch) => ch.id === cid) ?? s.realtimeChannels.get(cid);
      const liveCh = s.realtimeChannels.get(cid) ?? catalogCh;
      if (catalogCh && !isThreadChannel(catalogCh) && msgs.length > 0 && s.selectedChannelIdRef.current !== cid) {
        const tlChannel = senderDirectory.read(catalogCh, liveCh);
        const refs = resolveReferencedChannelsForMessages(cid, msgs, s.channelsRef.current);
        const needsReads = msgs.some((m) => m.mentionReadStatuses?.length);
        const built = buildTimeline(
          msgs as ChannelMessage[], tlChannel, refs, prewarmStateRef.current.user,
          needsReads ? snapshotChannelReadCounts(prewarmStateRef.current.readCounts) : EMPTY_TIMELINE_READ_COUNTS,
          undefined, undefined, undefined, prewarmStateRef.current.spaceMembers,
        );
        const base = getPrecomputedTimelineBase(built);
        if (hasRichMessageRowsToPrewarm(base.restingRows)) {
          void import("./workspace-shell-rich-message")
            .then((m) => m.prewarmRichMessageBodies(base.restingRows, handleTimelineOpenInternalAppLink))
            .catch(() => undefined);
        }
      }
      if (prewarmQueueRef.current.size > 0 && typeof window !== "undefined") prewarmTimerRef.current = window.setTimeout(drainOne, 0);
    };
    prewarmHandlerRef.current = (cid, msgs) => {
      if (typeof window === "undefined" || msgs.length === 0) return;
      prewarmQueue.set(cid, msgs);
      if (!prewarmTimerRef.current) prewarmTimerRef.current = window.setTimeout(drainOne, 0);
    };
    return () => {
      prewarmHandlerRef.current = null;
      prewarmQueue.clear();
      if (prewarmTimerRef.current && typeof window !== "undefined") { window.clearTimeout(prewarmTimerRef.current); prewarmTimerRef.current = 0; }
    };
  }, [handleTimelineOpenInternalAppLink, s.channelsRef, s.prewarmTimelineHandlerRef, s.realtimeChannels, s.selectedChannelIdRef, senderDirectory]);

  const blockStreamNew = useBlockStreamNewBlocks(s.channelLive.blockStream);
  const showsReadReceipts = useMemo(() =>
    Boolean(s.selectedChannel && isThreadChannel(s.selectedChannel)) || s.renderableHistory.some((message) => message.mentionReadStatuses?.length),
  [s.renderableHistory, s.selectedChannel]);
  const timelineReadCounts = useChannelReadCounts(s.channelReadCounts, showsReadReceipts);

  const timeline = useMemo(() => {
    void lateSenders;
    const liveChannel = s.selectedChannel ? s.realtimeChannels.get(s.selectedChannel.id) : undefined;
    const timelineChannel = senderDirectory.read(s.selectedChannel, liveChannel);
    const provisional = s.historyRenderAuthorized
      ? blockStreamNewMessages(blockStreamNew, s.selectedChannel?.id, s.renderableHistory, liveChannel?.presence?.instances) : [];
    const provisionalRowIds = new Set(provisional.map((message) => message.messageId));
    const writingIds = new Set(blockStreamNew.filter((row) => row.writing && provisionalRowIds.has(row.blockId)).map((row) => row.blockId));
    const built = buildTimeline(
      provisional.length ? [...s.renderableHistory, ...provisional] : s.renderableHistory,
      timelineChannel, timelineReferencedChannels, s.user, timelineReadCounts, renderableHistoryCache,
      s.outboundClientIdsByMessageIdRef.current, s.outboundPreviewByClientIdRef.current, s.currentSpace?.members,
    );
    const openChannelId = s.selectedChannel?.id;
    const assembly = ss.ssPlanTimelineAssemblyMode({
      hasLocalEdits: Boolean(openChannelId && s.historyBook.hasLocalChanges(openChannelId)),
      writingCount: writingIds.size,
      hasChannelOutgoing: Boolean(openChannelId && renderableOutgoingMessages.some((item) => item.channelId === openChannelId)),
      channelChanged: previousTimelineChannelIdRef.current !== openChannelId,
      previousSameRef: previousTimelineRef.current === built, previousEmpty: previousTimelineRef.current.length === 0,
    });
    previousTimelineChannelIdRef.current = openChannelId;
    if (assembly.mode === "clean_same_ref") return built;
    if (assembly.mode === "clean_reset") { previousTimelineRef.current = built; return built; }
    if (assembly.mode === "clean_share") {
      const sharedClean = shareByKey(previousTimelineRef.current, built, (item) => item.id);
      previousTimelineRef.current = sharedClean;
      return sharedClean;
    }
    const shared = shareByKey(previousTimelineRef.current, appendOutgoingTimelineItems(
      built.map((item) => {
        if (!item.messageId || !item.channelId) return item;
        const local = s.historyBook.localChange(item.channelId, item.messageId);
        const base = local ? s.historyBook.messages(item.channelId).find(row => row.messageId === item.messageId) : undefined;
        const overlay = ss.ssPlanTimelineRowOverlay({
          hasLocal: Boolean(local), hasFlushId: Boolean(local?.flushId), localStatus: local?.status ?? "",
          localFailure: local?.failure ?? "", hasBaseBody: Boolean(base),
          rebaseConflict: Boolean(local && base && rebaseFlowBody(local, base.body).conflict),
          isWriting: writingIds.has(item.messageId),
        });
        if (overlay.mode === "local" && local) {
          return {
            ...item,
            localSave: overlay.localSave as "saving" | "failed" | "flushing",
            localFailure: local.failure,
            conflictingBody: overlay.showConflictingBody ? base?.body : undefined,
          };
        }
        return overlay.mode === "writing" ? { ...item, writing: true as const } : item;
      }),
      renderableOutgoingMessages, openChannelId, s.user,
    ), (item) => item.id);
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
    const parentId = s.selectedChannel ? metadataString(s.selectedChannel.metadata, "threadRootChannelId") : undefined;
    const rootId = s.selectedChannel ? metadataString(s.selectedChannel.metadata, "threadRootMessageId") : undefined;
    const rootCopyId = s.selectedChannel ? metadataString(s.selectedChannel.metadata, "threadRootCopyMessageId") : undefined;
    const guard = ss.ssPlanThreadRootContext({
      hasSelectedChannel: Boolean(s.selectedChannel),
      selectedIsThread: Boolean(s.selectedChannel && isThreadChannel(s.selectedChannel)),
      parentChannelId: parentId,
      rootMessageId: rootId,
      rootAlreadyInThreadHistory: Boolean(
        s.selectedChannel && renderableHistoryCache.get(s.selectedChannel.id)?.messages.some((item) => item.messageId === rootCopyId || item.messageId === rootId),
      ),
    });
    if (!guard.shouldBuild) return null;
    const parentCatalog = s.channels.find((item) => item.id === guard.parentChannelId);
    const parentChannel = parentCatalog ? threadSenderDirectory.read(parentCatalog, s.realtimeChannels.get(guard.parentChannelId)) ?? undefined : undefined;
    const rootMessage = renderableHistoryCache.get(guard.parentChannelId)?.messages.find((item) => item.messageId === guard.rootMessageId);
    if (!parentChannel || !rootMessage) return null;
    const message = buildTimeline(
      [rootMessage], parentChannel, s.channels, s.user, timelineReadCounts, renderableHistoryCache,
      s.outboundClientIdsByMessageIdRef.current, s.outboundPreviewByClientIdRef.current, s.currentSpace?.members,
    )[0];
    if (!message) return null;
    const held = threadRootRef.current;
    return { message: (threadRootRef.current = held && sameValue(held, message) ? held : message), channel: parentChannel };
  }, [threadSenderDirectory, s.realtimeChannels, s.currentSpace?.members, timelineReadCounts, s.channels, renderableHistoryCache, s.selectedChannel, s.user, s.outboundClientIdsByMessageIdRef, s.outboundPreviewByClientIdRef]);

  const latestTimelineItemId = timeline[timeline.length - 1]?.id || "";

  const settleTimelineBottom = useCallback((channelId: string, hash: string, opening = true) => {
    const stillHoldingBottom = () => {
      const root = s.timelineScrollRef.current;
      const spacer = root?.querySelector<HTMLElement>('[data-testid="timeline-underfilled-top-spacer"]');
      return ss.ssShouldHoldTimelineBottom({
        hasRoot: Boolean(root), hasEditorAboveReplies: Boolean(root?.hasAttribute("data-editor-above-replies")),
        underfilledSpacerHeight: spacer ? spacer.getBoundingClientRect().height : 0,
        selectedChannelMatches: s.selectedChannelIdRef.current === channelId, hasHash: Boolean(hash),
        hasPendingJump: Boolean(s.pendingMessageJumpRef.current),
        hasLiveDocAddress: Boolean(appLinkDocumentAddressFromHash(typeof window !== "undefined" ? window.location.hash : "")),
        pinnedToBottom: s.timelinePinnedToBottomRef.current,
      });
    };
    const scrollIfStillSticky = () => {
      if (!stillHoldingBottom() || Date.now() > s.timelineBottomStickUntilRef.current) return;
      if (s.timelineScrollRef.current?.querySelector(`[${TIMELINE_HEIGHT_PROBE_ATTRIBUTE}]`)) return;
      scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
    };
    let frame = 0;
    let timer = 0;
    if (opening) {
      frame = window.requestAnimationFrame(() => { scrollIfStillSticky(); frame = window.requestAnimationFrame(scrollIfStillSticky); });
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
    if (promoted) { queueMessageJump(channelId, promoted.blockId, undefined, undefined, promoted.target); return; }
    const sectionTarget = promoteLocationHashSectionJump(channelId, liveHash, s.pendingMessageJumpRef.current);
    if (!sectionTarget) return;
    const resolveSection = (entries?: ChannelOutlineResponse["entries"]) => {
      const rows = timelineForSectionJumpRef.current;
      const outline = mergeChannelOutlineEntries(entries, timelineBelongsToChannel(rows, channelId) ? rows : []);
      const match = resolveChannelSectionAddress(outline, sectionTarget);
      if (!match?.messageId) return false;
      queueMessageJump(channelId, match.messageId, match.sequence, undefined, { kind: "heading", headingIndexInMessage: match.headingIndexInMessage ?? 0 });
      return true;
    };
    if (!s.hasOlderMessages && !s.loadingHistory && resolveSection()) return;
    let cancelled = false;
    void queryClient.fetchQuery({
      queryKey: channelOutlineQueryKey(s.authenticatedUserId ?? "anonymous", channelId),
      staleTime: 60_000,
      queryFn: ({ signal }) => xmatrixHubRead<ChannelOutlineResponse>({
        hubPath: HUB_ROUTES.channel_outline(channelId), webUrl: WEB_PROXY_ROUTES.channel_outline(channelId), token: s.token ?? "", signal,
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
    const pendingChannelScroll = s.pendingChannelScrollRef.current;
    const pendingMessageJump = s.pendingMessageJumpRef.current;
    const pendingJumpForChannel = pendingMessageJump && pendingMessageJump.channelId === s.selectedChannelId ? pendingMessageJump : null;
    const liveHash = typeof window !== "undefined" ? window.location.hash : s.browserHash;
    const liveDocAddress = appLinkDocumentAddressFromHash(liveHash);
    const editId = s.openingJumpTarget?.messageId;
    const editSequence = s.openingJumpTarget?.sequence;
    const previewTargetRow = pendingJumpForChannel?.source === "preview"
      ? timeline.find((item) => item.messageId === pendingJumpForChannel.messageId || item.id === pendingJumpForChannel.messageId)
      : undefined;
    const preJump = ss.ssPlanTimelineLayoutPreJump({
      hasSelectedChannelId: Boolean(s.selectedChannelId), selectedChannelId: s.selectedChannelId ?? "",
      pendingChannelScrollChannelId: pendingChannelScroll?.channelId,
      hasPendingJumpForChannel: Boolean(pendingJumpForChannel),
      pendingJumpMessageId: pendingJumpForChannel?.messageId ?? "",
      pendingJumpSource: pendingJumpForChannel?.source ?? "", liveDocAddressKind: liveDocAddress?.kind ?? "none",
      hasOpeningEditTarget: Boolean(s.openingJumpTarget?.editedAt && editId), openingEditMessageId: editId ?? "",
      hasOpeningEditSequence: Boolean(editSequence), hasOlderMessages: s.hasOlderMessages,
      openingEditInTimeline: Boolean(editId && timeline.some((row) => row.messageId === editId)),
      loadingWorkspace: s.loadingWorkspace, loadingHistory: s.loadingHistory, timelineLength: timeline.length,
      hasScrollRoot: Boolean(s.timelineScrollRef.current),
      timelineBelongsToSelected: Boolean(s.selectedChannelId && timelineBelongsToChannel(timeline, s.selectedChannelId)),
      hasLatestTimelineItemId: Boolean(latestTimelineItemId),
      lastTargetChannelId: s.lastTimelineScrollTargetRef.current.channelId ?? undefined,
      lastTargetItemId: s.lastTimelineScrollTargetRef.current.itemId, latestTimelineItemId, previousTimelineLength,
      hasOpeningEditAttr: Boolean(s.timelineScrollRef.current?.hasAttribute("data-opening-edit")),
      isTailMessage: Boolean(pendingJumpForChannel && isTimelineTailMessage(pendingJumpForChannel.messageId)),
      isSupersededPreview: Boolean(pendingJumpForChannel?.source === "preview" && isSupersededPreviewTarget(previewTargetRow, timeline[timeline.length - 1])),
    });
    if (preJump.action === "return_early" || !s.selectedChannelId) return;
    if (preJump.action === "queue_preview_edit" && editId && editSequence) {
      queueMessageJump(s.selectedChannelId, editId, editSequence, undefined, undefined, "preview");
      return;
    }
    if (preJump.updateLastTarget) {
      s.lastTimelineScrollTargetRef.current = { channelId: s.selectedChannelId, itemId: latestTimelineItemId };
    }
    const scrollMatchesSelected = pendingChannelScroll?.channelId === s.selectedChannelId;
    if (preJump.action === "cancel_preview_and_continue") {
      cancelMessageJump();
    } else {
      const jumpHash = pendingJumpForChannel
        ? formatChannelDocumentHash(
            pendingJumpForChannel.target.kind === "heading"
              ? { kind: "heading", blockId: pendingJumpForChannel.messageId, headingIndex: pendingJumpForChannel.target.headingIndexInMessage }
              : { kind: "block", blockId: pendingJumpForChannel.messageId },
          )
        : liveHash;
      const jumpTargetMessageId = pendingJumpForChannel?.messageId || appLinkMessageIdFromHash(jumpHash);
      const jumpTargetKind = pendingJumpForChannel?.target
        ?? (liveDocAddress?.kind === "heading" ? { kind: "heading" as const, headingIndexInMessage: liveDocAddress.headingIndex } : undefined);
      const jumpOutcome = landMessageJump(jumpHash, jumpTargetMessageId, {
        target: jumpTargetKind, requestId: pendingJumpForChannel?.requestId, source: pendingJumpForChannel?.source,
      });
      const earliestLoaded = earliestPositiveSequence(s.history);
      const jumpPlan = ss.ssPlanTimelineJumpOutcome({
        jumpOutcome, hasPendingJumpForChannel: Boolean(pendingJumpForChannel),
        pendingJumpMatchesCurrent: s.pendingMessageJumpRef.current?.requestId === pendingJumpForChannel?.requestId,
        scrollMatchesSelected, hasJumpTargetMessageId: Boolean(jumpTargetMessageId),
        shouldHighlight: shouldHighlightMessageJump(pendingJumpForChannel),
        isHeadingTarget: jumpTargetKind?.kind === "heading",
        targetIsLoaded: Boolean(pendingJumpForChannel && timeline.some((item) => item.messageId === pendingJumpForChannel.messageId || item.id === pendingJumpForChannel.messageId)),
        hasEvidenceSequence: typeof pendingJumpForChannel?.sequence === "number",
        evidenceSequence: pendingJumpForChannel?.sequence ?? 0, hasEarliestLoaded: earliestLoaded !== undefined,
        earliestLoaded: earliestLoaded ?? 0, pendingJumpSource: pendingJumpForChannel?.source ?? "",
        seekState: pendingJumpForChannel?.seekState ?? "none", hasOlderMessages: s.hasOlderMessages,
        olderLoading: s.olderLoading, olderLoadFailed: s.olderLoadFailed, loadingHistory: s.loadingHistory,
        loadingWorkspace: s.loadingWorkspace, historyRefreshInFlight: s.historyRefreshInFlightRef.current,
        timelineLength: timeline.length,
      });
      if (jumpPlan.action === "return_early") return;
      if (jumpPlan.action === "settle_jump" && pendingJumpForChannel) { settleMessageJump(pendingJumpForChannel.requestId); return; }
      if (jumpPlan.action === "landed") {
        if (jumpPlan.clearPendingChannelScroll) s.pendingChannelScrollRef.current = null;
        if (jumpPlan.cancelJump) cancelMessageJump();
        s.timelinePinnedToBottomRef.current = false;
        if (jumpPlan.armHighlight && jumpTargetMessageId) armMessageJumpHighlight(jumpTargetMessageId);
        return;
      }
      if (jumpPlan.action === "seek_sequence" && pendingJumpForChannel && typeof pendingJumpForChannel.sequence === "number") {
        handleTimelineSeekForJump(pendingJumpForChannel.channelId, pendingJumpForChannel.messageId, pendingJumpForChannel.sequence, pendingJumpForChannel.requestId);
        return;
      }
      if (jumpPlan.action === "load_older") { handleTimelineLoadOlder(); return; }
      if (jumpPlan.action === "abandon_jump") { cancelMessageJump(); return; }
    }
    const tailPlan = ss.ssPlanTimelineTailScroll({
      matchesOpeningFocusOrEditorAbove: Boolean(s.timelineScrollRef.current?.matches("[data-opening-focus], [data-editor-above-replies]")),
      nowMs: Date.now(), bottomStickUntilMs: s.timelineBottomStickUntilRef.current, scrollMatchesSelected,
      tailChanged: preJump.tailChanged, channelChanged: preJump.channelChanged,
      timelineRehydrated: preJump.timelineRehydrated, pinnedToBottom: s.timelinePinnedToBottomRef.current,
      bottomStickMs: TIMELINE_BOTTOM_STICK_MS,
    });
    if (tailPlan.action === "yield_to_editor") {
      s.pendingChannelScrollRef.current = null;
      s.timelinePinnedToBottomRef.current = false;
      s.timelineBottomStickUntilRef.current = 0;
      s.timelineBottomStickCleanupRef.current?.();
      return;
    }
    if (tailPlan.action === "land_pending_open") {
      scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
      s.timelinePinnedToBottomRef.current = true;
      s.pendingChannelScrollRef.current = null;
      s.timelineBottomStickUntilRef.current = tailPlan.nextBottomStickUntilMs;
      settleTimelineBottom(s.selectedChannelId, liveHash);
      return;
    }
    if (tailPlan.action === "follow_tail") {
      if (tailPlan.scrollBottomNow) scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
      s.timelineBottomStickUntilRef.current = tailPlan.nextBottomStickUntilMs;
      settleTimelineBottom(s.selectedChannelId, liveHash, tailPlan.settleOpening);
    } else if (tailPlan.action === "restore_scroll_top") {
      restoreTimelineScrollTop(s.timelineScrollRef.current, s.timelineScrollTopRef.current);
    }
  }, [
    armMessageJumpHighlight, queueMessageJump, s.openingJumpTarget?.editedAt, s.openingJumpTarget?.messageId,
    s.openingJumpTarget?.sequence, s.browserHash, cancelMessageJump, handleTimelineLoadOlder, handleTimelineSeekForJump,
    s.hasOlderMessages, s.history, isTimelineTailMessage, landMessageJump, latestTimelineItemId, settleMessageJump,
    s.loadingHistory, s.loadingWorkspace, s.messageJumpRevision, s.olderLoadFailed, s.olderLoading, s.selectedChannelId,
    settleTimelineBottom, s.timelineBottomStickCleanupRef, timeline, timeline.length, s.messagesEndRef,
    s.pendingMessageJumpRef, s.previousTimelineLengthRef, s.pendingChannelScrollRef, s.lastTimelineScrollTargetRef,
    s.timelinePinnedToBottomRef, s.timelineScrollRef, s.historyRefreshInFlightRef, s.timelineBottomStickUntilRef, s.timelineScrollTopRef,
  ]);

  const liveTraceActivity = useStableCallback((target: AgentTraceTarget) => {
    const channel = target.channelId ? s.realtimeChannels.get(target.channelId) : undefined;
    const instance = target.instanceId ? channel?.presence?.instances.get(presenceInstanceId(target.instanceId)) : undefined;
    return ss.ssResolveLiveTraceActivity({
      hasInstance: Boolean(instance),
      staleActivity: instance ? agentBusyTraceStaleActivity({ agentId: target.id, channelId: target.channelId, events: s.agentStatusEvents, instance, name: target.name }) : undefined,
      instanceActivity: instance?.activity, instanceStatus: instance?.status ?? "",
      hasInstanceId: Boolean(target.instanceId),
    });
  });

  const openAgentTrace = useCallback((target: AgentTraceTarget) => {
    cancelAgentTraceHistoryBootstrap();
    setAgentTraceHistoryPanelState(null);
    setAgentTraceTarget(resolveAgentTraceTargetOwner({ ...target, activity: target.activity ?? liveTraceActivity(target) }, s.realtimeAgents.getSnapshot()));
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
    const result = await xmatrixApiRequest<{ machineId: string; name: string | null }>({ url: WEB_PROXY_ROUTES.machine_name(machineId), token: s.token });
    if (result.machineId !== machineId) throw new UserFacingProblem("Could not verify this machine's name.");
    return result.name;
  }, [s.token]);
  useEffect(() => {
    setLocalMachineName(undefined);
    if (!s.token || !s.desktopContext?.machineId) return;
    let cancelled = false;
    void readLocalMachineName(s.desktopContext.machineId)
      .then(name => { if (!cancelled) setLocalMachineName(name); })
      .catch(error => { if (!cancelled) setLocalActionError(userErrorMessage(error, "Couldn't read this machine's name")); });
    return () => { cancelled = true; };
  }, [s.token, s.desktopContext?.machineId, readLocalMachineName, setLocalActionError]);

  async function saveLocalMachineName(machineId: string, name: string) {
    const result = await xmatrixApiRequest<{ machineId: string; name: string }>({
      url: WEB_PROXY_ROUTES.machine_name(machineId), token: s.token!, method: "POST", body: { name: name.trim() },
    });
    if (result.machineId !== machineId || !result.name) throw new UserFacingProblem("Could not confirm this machine's name.");
    setLocalMachineName(result.name);
  }

  async function nameLocalMachine(name: string) {
    if (!s.token || !s.desktopContext?.machineId || s.localActionBusy) return;
    setLocalActionBusy("machine:name");
    setLocalActionError(null);
    try {
      await saveLocalMachineName(s.desktopContext.machineId, name);
      const status = await s.desktopBridge?.startDaemon?.();
      if (status) setDesktopDaemonStatus(status);
    } catch (error) {
      setLocalActionError(userErrorMessage(error, "Couldn't name this machine"));
    } finally { setLocalActionBusy(null); }
  }

  const localSetupReady = ss.ssComputeLocalSetupReady({
    hasUser: Boolean(s.user), hasLocalMachineName: Boolean(localMachineName),
    daemonState: s.desktopDaemonStatus?.state ?? "", localWorkspaceCount: localWorkspaces.length,
    localManagedAgentCount: localManagedAgents.length,
  });
  const machines = useMemo(() => buildMachineSummaries(s.machineDaemons, s.projects, s.desktopContext), [s.desktopContext, s.machineDaemons, s.projects]);

  const refreshLocalDesktopState = useCallback(async () => {
    if (!s.desktopBridge) return;
    const setup = await s.desktopBridge.getSetupStatus?.().catch(() => null);
    if (setup) setDesktopSetupStatus(setup);
  }, [s.desktopBridge, setDesktopSetupStatus]);

  const refreshAgentPresetDiscoveries = useCallback(async () => {
    if (!s.desktopBridge?.discoverAgentPresets) return;
    setLoadingAgentPresetDiscoveries(true);
    setLocalActionError(null);
    try { setAgentPresetDiscoveries(await s.desktopBridge.discoverAgentPresets(AGENT_PRESETS)); }
    catch (err) { setLocalActionError(userErrorMessage(err, "Couldn't discover local agents")); }
    finally { setLoadingAgentPresetDiscoveries(false); }
  }, [s.desktopBridge, setLocalActionError, setAgentPresetDiscoveries, setLoadingAgentPresetDiscoveries]);

  useEffect(() => {
    if (!s.desktopBridge?.discoverAgentPresets) { setAgentPresetDiscoveries([]); return; }
    void refreshAgentPresetDiscoveries();
  }, [s.desktopBridge, refreshAgentPresetDiscoveries, setAgentPresetDiscoveries]);

  const totalChannelMentionCount = useMemo(
    () => ss.ssSumChannelMentionCounts(s.channels.map((ch) => ch.attention?.unreadAttentionCount || 0)),
    [s.channels],
  );
  const windowTitle = ss.ssComputeWindowTitle(
    s.view, Boolean(s.selectedChannel), s.selectedChannel ? channelTitle(s.selectedChannel) : "", viewLabels[s.view],
  );
  useEffect(() => {
    if (!s.desktopBridge) return;
    void s.desktopBridge.setTitle(windowTitle);
    document.title = windowTitle;
  }, [s.desktopBridge, windowTitle]);
  useEffect(() => {
    if (!s.desktopBridge) return;
    void s.desktopBridge.setBadge({ mentionCount: totalChannelMentionCount });
  }, [s.desktopBridge, totalChannelMentionCount]);

  useEffect(() => {
    if (!s.desktopBridge?.onNotificationReply) return;
    return s.desktopBridge.onNotificationReply(({ channelId, body }) => {
      const currentToken = s.accessTokenRef.current;
      if (!ss.ssPlanDesktopNotificationReply(Boolean(currentToken), channelId, body) || !currentToken) return;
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
    });
  }, [s.desktopBridge, fetch, markChannelReadToSequence, mergeAndRememberChannelHistory, s.accessTokenRef]);

  useEffect(() => {
    if (!s.desktopBridge) return;
    const knownIds = s.knownDesktopEventIdsRef.current;
    const nextIds = new Set(s.events.map((event) => event.id));
    s.knownDesktopEventIdsRef.current = nextIds;
    const picked = ss.ssSelectDesktopNotificationEventIndex({
      hadKnownIds: knownIds.size > 0,
      knownEventIds: [...knownIds],
      events: s.events.map((e) => ({
        id: e.id,
        eventType: e.type,
        channelId: e.channelId ?? undefined,
        isNativeNotification: isNativeNotificationEvent(e),
        alreadyHandled: nativeNotificationEventMessageIdWasHandled(e, s.nativeNotifiedMessageIdsRef.current),
      })),
      documentHidden: document.hidden,
      documentHasFocus: document.hasFocus(),
      selectedChannelId: s.selectedChannelId ?? undefined,
    });
    if (picked.notifyIndex < 0) return;
    const latest = s.events[picked.notifyIndex]!;
    const latestChannel = latest.channelId ? s.channels.find((item) => item.id === latest.channelId) : undefined;
    markNativeMessageNotified(nativeNotificationEventMessageId(latest));
    void s.desktopBridge.notify({
      title: latestChannel ? channelTitle(latestChannel) : "xMatrix activity",
      body: ss.ssFormatDesktopNotificationBody(latest.agentName ?? undefined, eventLabel(latest)),
      url: notificationPathForEvent(latest, s.channels, s.spaces, s.routeSpaceId),
      channelId: latest.channelId,
    });
  }, [s.channels, s.desktopBridge, s.events, s.routeSpaceId, s.selectedChannelId, s.spaces, s.knownDesktopEventIdsRef, markNativeMessageNotified, s.nativeNotifiedMessageIdsRef]);

  useEffect(() => {
    const desktopBridge = s.desktopBridge;
    const firstSession = desktopDaemonNeedsFirstSession(s.desktopDaemonStatus, Boolean(desktopBridge?.installCli));
    if (!ss.ssShouldStartDesktopCliSessionSync({
      hasSaveCliSession: Boolean(desktopBridge?.saveCliSession), hasStartDaemon: Boolean(desktopBridge?.startDaemon),
      hasToken: Boolean(s.token), tokenMatchesLastSynced: s.desktopCliSessionSyncTokenRef.current === s.token,
      firstSession, needsSessionSync: daemonStatusNeedsSessionSync(s.desktopDaemonStatus),
    }) || !desktopBridge?.saveCliSession || !desktopBridge.startDaemon || !s.token) return;
    s.desktopCliSessionSyncTokenRef.current = s.token;
    let cancelled = false;
    const token = s.token;
    void trackDesktopSessionSync(
      () => exchangeDesktopCliSession(token).then((cliSession) => desktopBridge.saveCliSession?.(cliSession)),
      (err) => userErrorMessage(err, "Couldn't refresh the local daemon session") ?? "Couldn't refresh the local daemon session",
    ).then(async (saved) => {
      const step = ss.ssPlanDesktopCliSessionSavedStep({ savedDaemon: saved?.daemon, firstSession });
      if (step.action === "refresh_context_only") {
        const context = await desktopBridge.getContext();
        if (!cancelled) setDesktopContext(context);
        return undefined;
      }
      if (step.action === "start_daemon_first_session") return desktopBridge.startDaemon?.();
      const context = await desktopBridge.getContext();
      if (cancelled) return undefined;
      setDesktopContext(context);
      if (!context.machineId) throw new UserFacingProblem("Update xMatrix to finish setting up this machine.");
      const name = await readLocalMachineName(context.machineId);
      if (cancelled) return undefined;
      setLocalMachineName(name);
      if (!name) {
        setDesktopDaemonStatus({ state: "stopped", message: "Name this machine to continue setup.", updatedAt: new Date().toISOString() });
        return undefined;
      }
      return desktopBridge.startDaemon?.();
    }).then((status) => { if (!cancelled && status) setDesktopDaemonStatus(status); })
      .catch((nextError) => {
        if (!cancelled) {
          setDesktopDaemonStatus({ state: "error", message: userErrorMessage(nextError, "Couldn't refresh the local daemon session") ?? "", updatedAt: new Date().toISOString() });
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
    refreshDesktopContext();
    void refreshLocalDesktopState();
    const enforceBrokenDesktopUpdaterWall = (status: DesktopUpdateStatus | null | undefined) => {
      if (status && usesDesktopUpdater(s.desktopBridge?.platform) && desktopUpdaterNeedsManualReinstall({ version: s.desktopBridge?.version, status })) {
        openAppUpgradeWall();
      }
    };
    void s.desktopBridge.getUpdateStatus?.().then((status) => {
      if (cancelled) return;
      setDesktopUpdateStatus(status);
      enforceBrokenDesktopUpdaterWall(status);
      if (usesDesktopUpdater(s.desktopBridge?.platform) && desktopUpdaterNeedsQuietProbe({ version: s.desktopBridge?.version, status }) && s.desktopBridge?.checkForUpdatesQuietly) {
        void s.desktopBridge.checkForUpdatesQuietly().then((probed) => {
          if (cancelled || !probed) return;
          setDesktopUpdateStatus(probed);
          enforceBrokenDesktopUpdaterWall(probed);
        }).catch(() => undefined);
      }
    }).catch(() => undefined);
    void s.desktopBridge.getDaemonStatus?.().then((status) => { if (!cancelled) setDesktopDaemonStatus(status); }).catch(() => undefined);
    const unsubscribeUpdate = s.desktopBridge.onUpdateStatus?.((status) => { setDesktopUpdateStatus(status); enforceBrokenDesktopUpdaterWall(status); }) || (() => undefined);
    const unsubscribeDaemon = s.desktopBridge.onDaemonStatus?.((status) => {
      setDesktopDaemonStatus(status);
      if (status.state === "running") refreshDesktopContext();
    }) || (() => undefined);
    return () => { cancelled = true; unsubscribeUpdate(); unsubscribeDaemon(); };
  }, [s.desktopBridge, refreshLocalDesktopState, setDesktopDaemonStatus, setDesktopContext, setDesktopUpdateStatus]);

  async function checkDesktopUpdates() {
    if (!s.desktopBridge || s.checkingDesktopUpdates) return;
    const version = s.desktopContext?.version || s.desktopBridge.version || s.desktopUpdateStatus?.currentVersion;
    setCheckingDesktopUpdates(true);
    try {
      await safeCheckDesktopUpdates({
        bridge: s.desktopBridge, version, platform: s.desktopContext?.platform || s.desktopBridge.platform,
        currentStatus: s.desktopUpdateStatus, onStatus: setDesktopUpdateStatus,
      });
    } finally { setCheckingDesktopUpdates(false); }
  }

  async function installDesktopUpdate() {
    if (!s.desktopBridge?.installUpdate) return;
    setDesktopUpdateStatus((current) => optimisticDesktopUpdateInstallStatus(current));
    try { setDesktopUpdateStatus(await s.desktopBridge.installUpdate()); }
    catch (error) { setDesktopUpdateStatus((current) => desktopUpdateErrorStatus(current, error)); }
  }

  async function reconnectDesktopMachine(action: "connect" | "restart") {
    const bridge = s.desktopBridge;
    if (!ss.ssCanReconnectDesktopMachine({
      action, hasSaveCliSession: Boolean(bridge?.saveCliSession), hasStartDaemon: Boolean(bridge?.startDaemon),
      hasRestartDaemon: Boolean(bridge?.restartDaemon), hasToken: Boolean(s.token), hasUser: Boolean(s.user),
      localActionBusy: Boolean(s.localActionBusy),
    }) || !bridge?.saveCliSession || !s.token) return false;
    const start = action === "restart" ? bridge.restartDaemon! : bridge.startDaemon!;
    setLocalActionBusy("machine:connect");
    setLocalActionError(null);
    try {
      const session = await exchangeDesktopCliSession(s.token);
      const checkAccount = () => {
        if (!ss.ssCheckAccountUnchanged(session.user.id, s.user?.id, s.accessTokenRef.current, s.token!)) {
          throw new UserFacingProblem("Your account changed. Sign in again.");
        }
      };
      checkAccount();
      const contextBefore = await bridge.getContext();
      const localId = localSetupMachine(contextBefore, session.user.id);
      checkAccount();
      if (action === "connect" && localId && bridge.restartDaemon &&
          await rejoinDesktopMachine(bridge, s.token, session.user.id, localId, () => { checkAccount(); return true; })) return true;
      const switching = ss.ssShouldForceReplaceDesktopOwner({
        action, handoffUserId: contextBefore.sessionHandoff?.userId, sessionUserId: session.user.id,
        handoffDaemon: contextBefore.sessionHandoff?.daemon,
      });
      const payload = switching ? { ...session, forceReplaceOwner: true } : session;
      const saved = await bridge.saveCliSession(payload);
      const context = await bridge.getContext();
      checkAccount();
      setDesktopContext(context);
      const postSave = ss.ssPlanReconnectPostSave({
        savedOk: saved.ok, savedDaemon: saved.daemon, savedMachineId: saved.machineId,
        contextMachineId: context.machineId,
      });
      if (postSave.action === "return_false_owner_busy") return false;
      if (postSave.action === "throw_update_required") throw new UserFacingProblem("Update xMatrix to connect this computer.");
      const machineId = postSave.machineId;
      const name = await readLocalMachineName(machineId);
      checkAccount();
      if (name) {
        setLocalMachineName(name);
      } else {
        const fb = ss.ssResolveReconnectHostnameFallback({
          hostname: context.hostname, hostName: context.hostName, savedMachineId: saved.machineId, machineId,
        });
        if (!fb.ok) throw new UserFacingProblem("Update xMatrix to finish setting up this machine.");
        await saveLocalMachineName(machineId, fb.hostname);
        checkAccount();
        const retry = await bridge.saveCliSession(payload);
        if (!retry.ok || retry.machineId !== machineId) throw new UserFacingProblem("The computer changed. Try again.");
      }
      const current = await bridge.getContext();
      checkAccount();
      if (current.machineId !== machineId) throw new UserFacingProblem("The computer changed. Try again.");
      if (saved.daemon !== "restarting") setDesktopDaemonStatus(await start());
      return true;
    } catch (error) {
      setLocalActionError(userErrorMessage(error, "Couldn't refresh the local daemon session"));
      return false;
    } finally { setLocalActionBusy(null); }
  }

  async function startDesktopDaemon() {
    const check = ss.ssCheckDesktopDaemonStart({ hasBridgeMethod: Boolean(s.desktopBridge?.startDaemon), hasLocalMachineName: Boolean(localMachineName) });
    if (check.action === "ignore") return;
    if (check.action === "error") { setLocalActionError(check.errorMessage); return; }
    setDesktopDaemonStatus(await s.desktopBridge!.startDaemon!());
  }

  async function installDesktopCli() {
    if (!s.desktopBridge) return;
    if (!s.desktopBridge.installCli) { await s.desktopBridge.openCliInstall(); return; }
    setDesktopDaemonStatus({ state: "starting", message: "Installing the xMatrix CLI from this App...", updatedAt: new Date().toISOString() });
    const result = await s.desktopBridge.installCli();
    const plan = ss.ssPlanInstallDesktopCliResult({ ok: result.ok, reason: result.ok ? undefined : result.reason });
    if (plan.action === "open_install_and_missing") await s.desktopBridge.openCliInstall();
    if (!result.ok && plan.action !== "refresh_daemon_status") {
      setDesktopDaemonStatus({ state: "missing", message: result.message, updatedAt: new Date().toISOString() });
      return;
    }
    const status = await s.desktopBridge.getDaemonStatus?.();
    if (status) setDesktopDaemonStatus(status);
  }

  async function stopDesktopDaemon() {
    if (!s.desktopBridge?.stopDaemon) return;
    setDesktopDaemonStatus(await s.desktopBridge.stopDaemon());
  }

  async function restartDesktopDaemon() {
    const check = ss.ssCheckDesktopDaemonStart({ hasBridgeMethod: Boolean(s.desktopBridge?.restartDaemon), hasLocalMachineName: Boolean(localMachineName) });
    if (check.action === "ignore") return;
    if (check.action === "error") { setLocalActionError(check.errorMessage); return; }
    setDesktopDaemonStatus(await s.desktopBridge!.restartDaemon!());
  }

  async function addLocalWorkspace() {
    const guard = ss.ssCheckAddLocalWorkspace({ hasToken: Boolean(s.token), hasChooser: Boolean(s.desktopBridge?.chooseWorkspaceDirectory) });
    if (!guard.allowed) { setLocalActionError(guard.errorMessage); return; }
    setLocalActionBusy("workspace:add");
    setLocalActionError(null);
    try {
      const candidate = await s.desktopBridge!.chooseWorkspaceDirectory!();
      if (!candidate) return;
      const workspace = await registerWorkspace(s.token!, candidate);
      setProjects((current) => sortProjects(replaceWorkspace(current, workspace)));
    } catch (err) { setLocalActionError(userErrorMessage(err, "Couldn't add local directory")); }
    finally { setLocalActionBusy(null); }
  }

  async function importDiscoveredWorkspace(candidate: DesktopWorkspaceCandidate) {
    if (!s.token || s.localActionBusy) return;
    setLocalActionBusy(`workspace:import:${candidate.canonicalCwd}`);
    setLocalActionError(null);
    try {
      const workspace = await registerWorkspace(s.token, candidate);
      setProjects((current) => sortProjects(replaceWorkspace(current, workspace)));
    } catch (err) { setLocalActionError(userErrorMessage(err, "Couldn't import workspace")); }
    finally { setLocalActionBusy(null); }
  }

  async function importDiscoveredAgent(discovery: DesktopAgentPresetDiscovery) {
    if (!s.token || s.localActionBusy) return;
    const preset = agentPresetOrCustom(discovery.presetId);
    const form: AgentConfigForm = {
      ...emptyAgentConfigForm(), spaceId: s.currentSpaceId || "", presetId: preset.id,
      name: defaultAgentName(preset), runtime: preset.runtime || discovery.runtime, argsText: preset.defaultArgs.join("\n"),
    };
    setAgentConfigForm(form);
    setAgentConfigDialog({ source: "local-discovery" });
    setLocalActionError(null);
  }

  async function removeLocalWorkspace(workspace: SerializedWorkspace) {
    if (!s.token || s.localActionBusy) return;
    if (!window.confirm(`Remove local directory ${workspace.displayName}?`)) return;
    const key = workspaceKey(workspace);
    setLocalActionBusy(`workspace:remove:${key}`);
    setLocalActionError(null);
    try {
      await deleteWorkspace(s.token, workspace);
      setProjects((current) => current.filter((item) => workspaceKey(item) !== key));
    } catch (err) { setLocalActionError(userErrorMessage(err, "Couldn't remove local directory")); }
    finally { setLocalActionBusy(null); }
  }

  async function revealLocalWorkspace(workspace: SerializedWorkspace) {
    if (!s.desktopBridge?.revealPath) return;
    setLocalActionError(null);
    if (!(await s.desktopBridge.revealPath(workspace.canonicalCwd))) {
      setLocalActionError("Could not reveal the local directory path on this machine.");
    }
  }

  async function checkLocalRuntime(runtime: string) {
    if (!ss.ssShouldCheckLocalRuntime(Boolean(s.desktopBridge), Boolean(s.localActionBusy), s.loadingAgentPresetDiscoveries)) return;
    setLocalActionBusy(`runtime:${runtime}`);
    setLocalActionError(null);
    setRuntimeCheck(null);
    try {
      const result = await checkLocalHarness(s.desktopBridge!, runtime);
      if ("presetId" in result) {
        setAgentPresetDiscoveries(rows => rows.some(row => row.presetId === result.presetId)
          ? rows.map(row => row.presetId === result.presetId ? result : row) : [...rows, result]);
        setRuntimeCheck({ presetId: result.presetId });
      } else {
        setRuntimeCheck(result);
      }
    } catch { setLocalActionError("The desktop app could not complete the check. Try scanning again."); }
    finally { setLocalActionBusy(null); }
  }

  async function completeDesktopSetup() {
    if (!s.desktopBridge?.saveSetupStatus || !localSetupReady) return;
    setLocalActionBusy("setup:complete");
    setLocalActionError(null);
    try {
      setDesktopSetupStatus(await s.desktopBridge.saveSetupStatus({ setupVersion: DESKTOP_SETUP_VERSION, completedAt: new Date().toISOString() }));
    } catch (err) { setLocalActionError(userErrorMessage(err, "Couldn't save setup status")); }
    finally { setLocalActionBusy(null); }
  }

  function openLocalAgentDiscovery() {
    setView("local");
    const nextPath = appViewPath(s.selectedChannel, "local", s.currentSpaceId, s.spaces);
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
    void refreshAgentPresetDiscoveries();
  }

  function changeAppView(nextView: AppView, selection?: string, extra?: Readonly<Record<string, string>>) {
    const plan = ss.ssPlanAppViewChange({
      nextView, currentView: s.view, hasSelectedPageId: Boolean(s.selectedPageId), isMobileViewport: s.isMobileViewportRef.current,
    });
    setView(nextView);
    if (plan.clearSelectedPage) s.setSelectedPageId(null);
    if (plan.clearSelectedChannel) setSelectedChannelId(null);
    if (plan.closeMobileDetails) setMobileChannelDetailsOpen(false);
    const viewPath = appViewPath(plan.keepSelectedChannel ? s.selectedChannel : null, nextView, s.currentSpaceId, s.spaces);
    const nextPath = selection && isAppSelectionView(nextView) ? `${viewPath}?${appViewSelectionQuery(nextView, selection, extra)}` : viewPath;
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
  }

  function openHarnessProfile(harness: string) {
    changeAppView("agents", agentHarnessSelectionId(harness), { edit: "profile" });
  }

  function openHumanProfile(userId?: string, spaceId?: string) {
    const plan = ss.ssPlanOpenHumanProfile({
      targetUserId: userId, currentUserId: s.user?.id, targetSpaceId: spaceId, currentSpaceId: s.currentSpaceId ?? undefined,
    });
    setProfileUserId(plan.profileUserId ?? null);
    if (plan.useChangeAppView) { changeAppView("profile"); return; }
    setPendingExplicitSpaceId(plan.switchSpaceId);
    setWorkingSpaceId(plan.switchSpaceId);
    setView("profile");
    setSelectedChannelId(null);
    setMobileChannelDetailsOpen(false);
    const nextPath = appViewPath(null, "profile", plan.switchSpaceId, s.spaces);
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
  }

  function openAppsForSpace(spaceId: string) {
    setPendingExplicitSpaceId(spaceId);
    setWorkingSpaceId(spaceId);
    setSelectedChannelId(null);
    setMobileChannelDetailsOpen(false);
    setView("apps");
    const nextPath = appViewPath(null, "apps", spaceId, s.spaces);
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
  }

  function backToMore() {
    const nextPath = appViewPath(null, "more", s.currentSpaceId, s.spaces);
    setView("more");
    setSelectedChannelId(null);
    setMobileChannelDetailsOpen(false);
    replaceBrowserPath(nextPath);
    setBrowserPath(nextPath);
  }

  function selectSpace(spaceId: string) {
    s.fastChannelSwitchStore.cancel();
    setPendingExplicitSpaceId(spaceId);
    setWorkingSpaceId(spaceId);
    setView("messages");
    setSelectedChannelId(null);
    const nextPath = ss.ssBuildSpaceChannelsPath(spaceAppPath(spaceId, s.spaces));
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
    setBrowserHash("");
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
      void queryClient.invalidateQueries({ queryKey: xmatrixQueryKeys.domain({ userId }, domain, [space.id]), refetchType: "all" });
    }
    const nextPath = ss.ssBuildSpacePagesPath(spaceAppPath(space.id, nextSpaces));
    const nextRouteSpaceId = resolveSpaceRouteKey(nextSpaces, appRouteInfo(nextPath).spaceKey);
    s.setSelectedPageId(null);
    setPendingExplicitSpaceId(nextRouteSpaceId === space.id ? null : space.id);
    setWorkingSpaceId(space.id);
    setView("pages");
    setSelectedChannelId(null);
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
    setBrowserHash("");
  }

  const { openMobileChannelDetails, closeMobileChannelDetails, backToChannelList } = createMobileChannelHistoryNavigation({
    mobileChannelDetailsOpen: s.mobileChannelDetailsOpen, setMobileChannelDetailsOpen,
    selectedChannel: s.selectedChannel, selectedChannelIdRef: s.selectedChannelIdRef,
    currentSpaceId: s.currentSpaceId, spaces: s.spaces, setSelectedChannelId,
    setBrowserPath, setBrowserHash, runMobileScreenTransition,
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
    const resolvedAddress: ChannelDocumentFragment | undefined = documentAddress ?? (messageId ? { kind: "block", blockId: messageId } : undefined);
    const includeUrlHash = options?.includeUrlHash ?? true;
    const navigationSpaces = channelInState ? s.spaces : s.spacesRef.current;
    const nextHash = resolvedAddress && includeUrlHash ? formatChannelDocumentHash(resolvedAddress) : "";
    const nextPath = `${channelAppPath(channel, navigationSpaces)}${nextHash}`;
    const nextRouteSpaceId = resolveSpaceRouteKey(navigationSpaces, appRouteInfo(nextPath).spaceKey);
    const existingTargetDraft = !resolvedAddress && !s.isMobileViewportRef.current ? composerDraftAtom.read(channelKey(channelId)) : null;
    const hasExistingTargetDraft = Boolean(
      existingTargetDraft && (existingTargetDraft.text.length > 0 || existingTargetDraft.attachments.length > 0 || existingTargetDraft.replyTarget !== null || existingTargetDraft.discussionQuote !== null),
    );
    const canStageFastFrame0 = ss.ssCanStageFastFrame0Switch({
      channelInState: Boolean(channelInState), isMobileViewport: s.isMobileViewportRef.current,
      hasMobileFixture: Boolean(s.mobileListFixture), isExtensionCompanion: isExtensionCompanion(),
      currentView: s.viewRef.current, composingConversation: s.composingConversation,
      hasSelectedPageId: s.selectedPageId !== null, channelSpaceId: channel.spaceId,
      currentSpaceId: s.currentSpaceId ?? undefined,
      nextRouteSpaceIdMatchesChannel: nextRouteSpaceId === channel.spaceId,
      hasDocumentTarget: Boolean(resolvedAddress), includeUrlHash,
      documentTargetKind: resolvedAddress?.kind ?? "none", hasNextHash: Boolean(nextHash), hasExistingTargetDraft,
      targetIsThread: isThreadChannel(channel),
      currentIsThread: Boolean(s.selectedChannel && isThreadChannel(s.selectedChannel)),
      hasLocalChanges: s.historyBook.hasLocalChanges(channelId),
    });
    const channelHead = channelCatalogHeadSequence(channel);
    const navPlan = ss.ssPlanChannelNavigation({
      channelId, channelSpaceId: channel.spaceId,
      currentSelectedChannelId: s.selectedChannelIdRef.current ?? undefined,
      composingConversation: s.composingConversation, resolvedAddressKind: resolvedAddress?.kind ?? "none",
      resolvedBlockId: resolvedAddress && "blockId" in resolvedAddress ? resolvedAddress.blockId : "", includeUrlHash,
      hasSequence: typeof sequence === "number", sequence: sequence ?? 0,
      hasChannelHead: typeof channelHead === "number", channelHead: channelHead ?? 0,
      lastMessageId: channel.lastMessage?.messageId,
      hasImmediateHistory: Boolean(s.mobileListFixture?.history[channelId] || s.historyBook.has(channelId)),
      nextRouteSpaceId: nextRouteSpaceId ?? undefined,
      fastSwitchSnapshotChannelId: s.fastChannelSwitchStore.getSnapshot()?.channel.id, canStageFastFrame0,
    });
    if (navPlan.clearComposing) setComposingConversation(false);
    if (navPlan.changingChannel) {
      const intentCache = s.noteChannelSwitchIntent(channelId);
      if (intentCache && intentCache !== "hit") s.preloadChannelHistory(channelId);
    }

    const commitNavigation = () => {
      sendHumanChannelFocus({
        channelId, socket: s.relaySocketRef.current, connected: s.relayPushConnectedRef.current,
        selectedChannelIdRef: s.selectedChannelIdRef, historyChannelIdRef: s.historyChannelIdRef,
        lastHumanFocusRequestRef: s.lastHumanFocusRequestRef, channelLive: s.channelLive,
        historyBook: s.historyBook, getAuthoritativeHistoryHead: s.getAuthoritativeHistoryHead,
      });
      setView("messages");
      setComposingConversation(false);
      setMobileChannelDetailsOpen(false);
      setPendingExplicitSpaceId(navPlan.pendingExplicitSpaceId ?? null);
      setWorkingSpaceId(channel.spaceId);
      setHistoryError(null);
      setLoadingHistory(navPlan.loadingHistory);
      setSelectedChannelId(channelId);
      s.viewRef.current = "messages";
      s.selectedChannelIdRef.current = channelId;
      setWorkspaceSearchOpen(false);
      pushBrowserPath(nextPath, {});
      setBrowserPath(nextPath);
      if (nextHash) setBrowserHash(nextHash);
      if (navPlan.jumpAction === "queue_heading" && resolvedAddress?.kind === "heading") {
        queueMessageJump(channelId, resolvedAddress.blockId, sequence, undefined, { kind: "heading", headingIndexInMessage: resolvedAddress.headingIndex });
      } else if (navPlan.jumpAction === "queue_block_explicit" && resolvedAddress?.kind === "block") {
        queueMessageJump(channelId, resolvedAddress.blockId, sequence, undefined, undefined, "explicit");
      } else if (navPlan.jumpAction === "queue_block_preview" && resolvedAddress?.kind === "block") {
        queueMessageJump(channelId, resolvedAddress.blockId, sequence, undefined, undefined, "preview");
      } else if (navPlan.jumpAction === "clear_for_section") {
        s.pendingMessageJumpRef.current = null;
        s.pendingChannelScrollRef.current = null;
      } else {
        cancelMessageJump();
      }
    };

    if (navPlan.switchMode === "stage_fast_frame0" && channelInState) {
      const pendingPreviewTarget = !includeUrlHash && resolvedAddress?.kind === "block"
        ? { messageId: resolvedAddress.blockId, ...(sequence !== undefined ? { sequence } : {}), source: "preview" as const }
        : null;
      const prepared = s.prepareFastChannelSwitch(channelId, channelInState, pendingPreviewTarget);
      const tailMsgId = prepared?.heldWindow.messages[prepared.heldWindow.messages.length - 1]?.messageId;
      if (prepared && ss.ssFastSwitchTargetMatchesTail({
        hasDocumentTarget: Boolean(resolvedAddress), documentTargetKind: resolvedAddress?.kind ?? "none",
        documentTargetBlockId: resolvedAddress && "blockId" in resolvedAddress ? resolvedAddress.blockId : "",
        hasTailMessageId: Boolean(tailMsgId), tailMessageId: tailMsgId ?? "",
        hasEffectiveTargetId: Boolean(prepared.openingJumpTarget?.messageId),
        effectiveTargetId: prepared.openingJumpTarget?.messageId ?? "",
      })) {
        if (prewarmTimerRef.current && typeof window !== "undefined") { window.clearTimeout(prewarmTimerRef.current); prewarmTimerRef.current = 0; }
        s.selectedChannelIdRef.current = channelId;
        const liveCh = s.realtimeChannels.get(channelId) ?? channelInState;
        const referencedChannels = resolveReferencedChannelsForMessages(channelId, prepared.heldWindow.messages, s.channelsRef.current);
        const needsReads = prepared.heldWindow.messages.some((m) => m.mentionReadStatuses?.length);
        const previewTimeline = buildTimeline(
          prepared.heldWindow.messages, senderDirectory.read(channelInState, liveCh), referencedChannels, s.user,
          needsReads ? snapshotChannelReadCounts(s.channelReadCounts) : EMPTY_TIMELINE_READ_COUNTS,
          undefined, undefined, undefined, s.currentSpace?.members,
        );
        s.fastChannelSwitchStore.stage({
          channel: channelInState, timeline: previewTimeline, hasOlderMessages: prepared.heldWindow.hasOlderMessages,
          openingFrameVersion: prepared.openingFrameVersion, openingJumpTarget: prepared.openingJumpTarget ?? undefined,
        }, commitNavigation);
        return;
      }
      s.fastChannelSwitchStore.cancel();
      runMobileScreenTransition("forward", commitNavigation);
      return;
    }
    if (navPlan.switchMode === "mobile_forward") {
      s.fastChannelSwitchStore.cancel();
      runMobileScreenTransition("forward", commitNavigation);
    } else if (navPlan.switchMode === "flush_fast_switch") {
      s.fastChannelSwitchStore.flush();
    } else {
      s.fastChannelSwitchStore.cancel();
      commitNavigation();
    }
  }

  const copyChannelLink = useCallback(async (channel: ChannelSnapshot): Promise<void> => {
    await copyTextToClipboard(absoluteChannelUrl(channel, s.spacesRef.current));
  }, [s.spacesRef]);

  const retryChannelCreateRef = useRef(new Map<string, (token: string) => Promise<ChannelSnapshot>>());
  const pendingEmbedChannelCreateRef = useRef<Map<string, EmbedOutboxChannelCreate>>(new Map());
  const isPermanentOutboxRefusal = (err: unknown): boolean =>
    ss.ssIsPermanentOutboxRefusal(err instanceof XMatrixApiError, err instanceof XMatrixApiError ? err.status : 0);

  function registerEmbedOutboxForOutgoing(channel: ChannelSnapshot, outgoing: OutgoingMessage, href?: string) {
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

  async function beginConversation(
    request: ConversationRequest,
    options?: { requestKey?: string },
  ): Promise<{ channel: ChannelSnapshot; created: Promise<ChannelSnapshot> }> {
    const token = s.token;
    const userId = s.user?.id;
    if (!token || !userId) throw new UserFacingProblem("Sign in again to start a conversation");
    const requestKey = options?.requestKey || crypto.randomUUID();
    const channel = await plannedConversation({ ...request, userId, requestKey });
    const show = (next: (current: ChannelSnapshot[]) => ChannelSnapshot[]) => setChannels(next);
    const releaseCreatingChannel = () => {
      s.setCreatingChannelIds((current) => { const next = new Set(current); next.delete(channel.id); return next; });
    };
    if (isExtensionCompanion()) {
      pendingEmbedChannelCreateRef.current.set(channel.id, {
        requestKey, spaceId: request.spaceId, memberName: request.memberName, mode: request.mode,
        ...("name" in request
          ? { name: request.name, metadata: request.metadata }
          : { body: request.body, ...(request.metadata ? { metadata: request.metadata } : {}) }),
      });
    }
    show((current) => current.some((item) => item.id === channel.id) ? current : replaceChannel(current, channel));
    const createOrRecover = (attemptToken: string): Promise<ChannelSnapshot> => {
      const active = s.channelCreationsRef.current.get(channel.id);
      if (active) return active;
      const created = createConversation({ ...request, token: attemptToken, requestKey }).catch(async (error: unknown) => {
        const result = await fetchChannelCatalogResolve({
          token: attemptToken, spaceId: channel.spaceId, channelIds: [channel.id], includeParticipants: false, signal: AbortSignal.timeout(5_000),
        }).catch(() => null);
        const confirmed = result?.channels.find((item) => item.id === channel.id);
        const rec = ss.ssPlanBeginConversationRecovery({
          hasConfirmed: Boolean(confirmed), hasResolveResult: Boolean(result),
          isApiError: error instanceof XMatrixApiError,
          apiErrorStatus: error instanceof XMatrixApiError ? error.status : 0,
        });
        if (rec.action === "return_confirmed" && confirmed) return confirmed;
        if (rec.action === "cleanup_and_rethrow") {
          retryChannelCreateRef.current.delete(channel.id);
          pendingEmbedChannelCreateRef.current.delete(channel.id);
          show((current) => current.filter((item) => item.id !== channel.id));
          if (s.selectedChannelIdRef.current === channel.id) setSelectedChannelId(null);
          releaseCreatingChannel();
        }
        throw error;
      }).then((committed) => {
        if (ss.ssShouldSeedEmptyCreatedChannel({ historyHeadSequence: committed.historyHeadSequence ?? 0, historyBookHasChannel: s.historyBook.has(committed.id) })) {
          s.historyBook.merge(committed.id, [], false);
          recordHistoryTailBase(committed.id);
          applyChannelOpenBundleToCaches(queryClient, userId, {
            channelId: committed.id, spaceId: committed.spaceId, evaluationTraces: [],
            pendingCrossSpaceReads: [], connectorActionRequests: [], outline: { entries: [] },
          });
        }
        s.noteAuthoritativeHistoryHead(committed.id, committed.historyHeadSequence ?? 0);
        show((current) => replaceChannel(current, committed));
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

  const { openPage, closePage, startPageConversation, openPageConversation, closePageConversation } = pageShellActions({
    token: s.token, user: s.user, view: s.view, beginConversation, selectedPageId: s.selectedPageId,
    selectedChannelId: s.selectedChannelId, currentSpaceId: s.currentSpaceId, spaces: s.spaces, setView,
    setSelectedPageId: s.setSelectedPageId, setSelectedChannelId, setBrowserPath, setBrowserHash,
    setWorkingSpaceId, setPendingExplicitSpaceId, focusComposer: () => {}, seedComposer,
    jumpToMessage: queueMessageJump, runMobileScreenTransition: s.runMobileScreenTransition, deliver: sendInConversation,
  });

  function seedComposer(conversationId: string, seed: { quote?: DiscussionQuote }) {
    if (seed.quote) {
      composerDraftAtom.updateChannel(channelKey(conversationId), (draft) => patchDraft(draft, { discussionQuote: seed.quote }), { persist: "none" });
    }
  }

  const pendingEmbedStartRef = useRef<EmbedStartConversation | null>(null);
  const rawComposerBodyByClientIdRef = useRef(new Map<string, string>());

  const handleEmbedStartConversation = useStableCallback(async (start: EmbedStartConversation) => {
    const claimKey = ["embed-start-claimed", start.id] as const;
    const plan = ss.ssPlanEmbedStartConversation({
      alreadyClaimed: Boolean(queryClient.getQueryData<boolean>(claimKey)), hasToken: Boolean(s.token),
      hasUser: Boolean(s.user), startSpaceId: start.spaceId, currentSpaceId: s.currentSpaceId ?? undefined,
      userName: s.user?.name, userEmail: s.user?.email, startTitle: start.title,
    });
    if (plan.action === "skip") return;
    if (plan.action === "queue_pending") { pendingEmbedStartRef.current = start; return; }
    queryClient.setQueryData(claimKey, true);
    pendingEmbedStartRef.current = null;
    const handleEmbedFailure = (err: unknown) => {
      if (start.clientMessageId && isPermanentOutboxRefusal(err)) announceEmbedOutboxAck(start.clientMessageId);
      announceEmbedClearPageThread({
        draft: start.rawQuestion || start.body,
        error: userErrorMessage(err, "Couldn't start the conversation") ?? undefined,
      });
    };
    try {
      const embedRequest: ConversationRequest = plan.action === "start_with_title"
        ? { spaceId: plan.targetSpaceId, memberName: plan.memberName, name: start.title!, mode: "open", metadata: { autoName: true, createdBy: "chrome-extension" } }
        : { spaceId: plan.targetSpaceId, memberName: plan.memberName, body: start.body, mode: "open", metadata: { createdBy: "chrome-extension" } };
      const { channel, created } = await beginConversation(embedRequest, start.requestKey ? { requestKey: start.requestKey } : undefined);
      const announceThread = (ch: ChannelSnapshot) => announceEmbedPageThread({
        path: `/app/${ch.spaceId}/channels/${ch.id}`, title: ch.name || start.title || "", href: start.href ?? "", recordRecent: true,
      });
      announceThread(channel);
      created.then(announceThread).catch(handleEmbedFailure);
      await sendNewConversationMessage(channel, {
        body: start.body, attachments: [], ...(start.launch === false ? { launch: false } : {}), invocationSelections: start.invocationSelections,
      }, start.clientMessageId ? { clientMessageId: start.clientMessageId } : undefined);
    } catch (err) { handleEmbedFailure(err); }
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

  const handleEmbedOpen = useStableCallback((path: string, channel?: SerializedChannel, pending?: EmbedPendingMessage) => {
    const plan = ss.ssPlanEmbedOpenPath(path);
    if (plan.action === "new_conversation") { openNewConversation(); return true; }
    if (channel && !s.realtimeChannels.get(channel.id)) {
      const opened = decodeChannelSnapshot(channel);
      setChannels((current) => (current.some((item) => item.id === opened.id) ? current : [opened, ...current]));
    }
    const shown = openInternalAppLink(new URL(path, appAddressOrigin()).toString());
    if (pending && plan.channelIdFromPath) showExtensionPendingMessage(decodeURIComponent(plan.channelIdFromPath), pending);
    return shown;
  });

  function showExtensionPendingMessage(channelId: string, pending: EmbedPendingMessage) {
    const { clientMessageId, body, metadata } = pending;
    if (!ss.ssShouldStageExtensionPendingMessage({
      inOutgoing: s.outgoingMessagesRef.current.some((item) => item.clientMessageId === clientMessageId),
      inOutboundClientIds: [...s.outboundClientIdsByMessageIdRef.current.values()].includes(clientMessageId),
      inHistoryBook: Boolean(s.historyBook.get(channelId)?.messages.some((message) => message.messageId === clientMessageId)),
    })) return;
    const outgoing: OutgoingMessage = {
      clientMessageId, channelId, body, attachments: [], appMentions: parseAppMentions(body, APP_CONNECTORS),
      ...(metadata ? { metadata } : {}), sentAt: new Date().toISOString(), status: "pending",
    };
    setOutgoingMessages((current) => [...current, outgoing]);
    void reconcileUnconfirmedSend(channelId, clientMessageId);
    setTimeout(() => {
      setOutgoingMessages((current) => current.map((item) => item.clientMessageId === clientMessageId && item.status === "pending"
        ? { ...item, status: "failed", error: "The question did not reach xMatrix" } : item));
    }, 45_000);
  }
  useEffect(() => subscribeEmbedOpen(handleEmbedOpen), [handleEmbedOpen]);

  function openInternalAppLink(href: string): boolean {
    const connectorProvider = href.startsWith(CONNECTOR_EMBED_SCHEME) ? parseConnectorEmbedHref(href) : null;
    if (connectorProvider) {
      changeAppView("apps", connectorProvider);
      return true;
    }
    if (href.startsWith("#") && s.view === "messages" && s.selectedChannelId) {
      const address = parseChannelDocumentHash(href);
      if (address) {
        const hash = formatChannelDocumentHash(address);
        const nextPath = `${window.location.pathname}${window.location.search}${hash}`;
        pushBrowserPath(nextPath);
        setBrowserPath(nextPath);
        setBrowserHash(hash);
        if (address.kind === "block") {
          handleTimelineJumpToMessage(address.blockId);
        } else if (address.kind === "heading") {
          handleTimelineJumpToMessage(address.blockId, undefined, undefined, {
            kind: "heading", headingIndexInMessage: address.headingIndex,
          });
        }
        return true;
      }
    }
    const pageLink = parseInternalPageLink(href, appAddressHref());
    const internalLink = parseInternalChannelLink(href, appAddressHref());
    const plan = ss.ssPlanInternalAppLink({
      hasPageLink: Boolean(pageLink), pageLinkPageId: pageLink?.pageId ?? undefined,
      pageLinkPublicId: pageLink?.publicId ?? undefined, hasChannelLink: Boolean(internalLink),
    });
    if (plan.action === "open_page" && pageLink?.pageId) {
      const spaceId = resolveSpaceRouteKey(s.spacesRef.current, pageLink.spaceKey);
      openPage(pageLink.pageId, { ...(spaceId ? { spaceId } : {}), ...(pageLink.hash ? { hash: pageLink.hash } : {}) });
      return true;
    }
    if (plan.action === "open_short_page" && pageLink?.publicId) {
      void openInternalShortPageLink(pageLink.publicId, pageLink.hash, href);
      return true;
    }
    if (plan.action === "open_channel" && internalLink) {
      void openInternalChannelLink(internalLink, href);
      return true;
    }
    return false;
  }

  async function openInternalShortPageLink(publicId: string, hash: string | undefined, fallbackHref: string): Promise<void> {
    if (!s.token) { window.open(fallbackHref, "_blank", "noopener,noreferrer"); return; }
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
    const plan = ss.ssPlanInternalChannelLinkResolution({
      foundLocally: Boolean(currentChannel), hasToken: Boolean(s.token), hasFallbackHref: Boolean(fallbackHref),
      hasPublicId: Boolean(link.publicId), hasCurrentSpaceId: Boolean(currentSpaceId), channelKey: link.channelKey,
    });
    if (plan.action === "navigate_local" && currentChannel) {
      setHistoryError(null);
      navigateToChannel(currentChannel.id, link.messageId, undefined, link.documentAddress);
      return;
    }
    if (plan.action === "open_external_fallback" && fallbackHref) { window.open(fallbackHref, "_blank", "noopener,noreferrer"); return; }
    if (plan.action === "error_sign_in" || !s.token) { setHistoryError("Sign in to open this channel link."); return; }

    try {
      const commitRefreshed = (nextChannels: ChannelSnapshot[], nextSpaces: SerializedSpace[], found: ChannelSnapshot | null) => {
        if (!found) { setHistoryError("This channel does not exist or you do not have access to it."); return; }
        setChannels(nextChannels);
        s.spacesRef.current = nextSpaces;
        setSpaces(s.spacesRef.current);
        setHistoryError(null);
        navigateToChannel(found.id, link.messageId, undefined, link.documentAddress);
      };
      const openResolved = (resolvedChannel: ChannelSnapshot) => {
        setChannels((current) => replaceChannel(current, resolvedChannel));
        setHistoryError(null);
        navigateToChannel(resolvedChannel.id, link.messageId, undefined, link.documentAddress);
      };
      if (plan.action === "resolve_public_share" && link.publicId) {
        const { target } = await pageApi.resolveShare("channel", link.publicId, s.token);
        if (target.audience !== "member") {
          const hash = link.documentAddress ? formatChannelDocumentHash(link.documentAddress) : "";
          window.open(new URL(`/f/${encodeURIComponent(link.publicId)}${hash}`, appAddressOrigin()).toString(), "_blank", "noopener,noreferrer");
          return;
        }
        s.preloadChannelHistory(target.targetId);
        const resolved = await fetchChannelCatalogResolve({ token: s.token, spaceId: target.spaceId, channelIds: [target.targetId], includeParticipants: true }).catch(() => null);
        const resolvedChannel = resolved?.channels.find((ch) => ch.id === target.targetId) ?? null;
        if (resolvedChannel) { openResolved(resolvedChannel); return; }
        const [nextChannels, nextSpaces] = await Promise.all([fetchChannels(s.token), fetchSpaces(s.token)]);
        commitRefreshed(nextChannels, nextSpaces, nextChannels.find((ch) => ch.id === target.targetId) ?? null);
        return;
      }
      if ((plan.action === "resolve_space_uuid" || plan.action === "resolve_space_token") && currentSpaceId) {
        if (plan.preloadUuid) s.preloadChannelHistory(link.channelKey);
        const resolved = await fetchChannelCatalogResolve({
          token: s.token, spaceId: currentSpaceId,
          channelIds: plan.preloadUuid ? [link.channelKey] : [],
          ...(plan.preloadUuid ? {} : { routeToken: link.channelKey }),
          includeParticipants: true,
        }).catch(() => null);
        const resolvedChannel = resolved ? resolveChannelRouteKey(resolved.channels, link.channelKey, currentSpaceId) : null;
        if (resolvedChannel) { openResolved(resolvedChannel); return; }
      }
      const [nextChannels, nextSpaces] = await Promise.all([fetchChannels(s.token), fetchSpaces(s.token)]);
      commitRefreshed(nextChannels, nextSpaces, resolveChannelRouteKey(nextChannels, link.channelKey, resolveSpaceRouteKey(nextSpaces, link.spaceKey)));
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
      headers: { Authorization: `Bearer ${s.token}`, ...(request.body === undefined ? {} : { "content-type": "application/json" }) },
      ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
      cache: "no-store",
    });
    if (!res.ok) throw await errorFromResponse(res);
    const payload = (await res.json().catch(() => ({}))) as T;
    if (!complete(payload)) throw unexpectedResponse("The result");
    return payload;
  }

  async function requestSpaceChange(url: string, request: { method: "POST" | "PATCH" | "DELETE"; body?: unknown }): Promise<SerializedSpace> {
    const { space } = await requestHub<{ space?: SerializedSpace }>(url, request, (payload) => Boolean(payload.space));
    return space!;
  }

  async function updateSpacePreferredLanguage(spaceId: string, language: "zh" | "en" | "") {
    const space = s.spaces.find((item) => item.id === spaceId);
    const patch = ss.ssBuildSpacePreferredLanguageMetadataJson(
      Boolean(s.token), Boolean(space), JSON.stringify(space?.metadata ?? {}), language,
    );
    if (!patch.ok) throw new UserFacingProblem(patch.errorMessage);
    const updated = await requestSpaceChange(WEB_PROXY_ROUTES.space(spaceId), { method: "PATCH", body: { metadata: JSON.parse(patch.metadataJson) } });
    setSpaces((current) => replaceSpace(current, updated));
  }

  async function updateSpaceMemberPermissions(spaceId: string, patch: Partial<SpaceMemberPermissions>): Promise<void> {
    if (!s.token) throw new UserFacingProblem("Sign in before updating Space member permissions");
    const space = await requestSpaceChange(WEB_PROXY_ROUTES.space_member_permissions(spaceId), { method: "PATCH", body: patch });
    setSpaces((current) => replaceSpace(current, space));
  }

  async function renameSpace(spaceId: string, name: string) {
    const plan = ss.ssPlanRenameEntity({ hasToken: Boolean(s.token), busy: Boolean(s.renamingSpaceId), rawName: name, stripHashes: false, emptyError: "Workspace name cannot be empty" });
    if (plan.status === "ignore") return;
    if (plan.status === "error") { setSpacesError(plan.errorMessage); return; }
    setRenamingSpaceId(spaceId);
    setSpacesError(null);
    try {
      const space = await requestSpaceChange(WEB_PROXY_ROUTES.space(spaceId), { method: "PATCH", body: { name: plan.nextName } });
      setSpaces((current) => replaceSpace(current, space));
      if (s.currentSpaceId === space.id) {
        const nextPath = appViewPath(s.selectedChannel, s.view, space.id, replaceSpace(s.spaces, space));
        pushBrowserPath(nextPath);
        setBrowserPath(nextPath);
      }
    } catch (err) { setSpacesError(userErrorMessage(err, "Couldn't rename the Space")); }
    finally { setRenamingSpaceId(null); }
  }

  async function deleteSpace(spaceId: string): Promise<{ purgeAfter: string }> {
    const remaining = s.spaces.filter((space) => space.id !== spaceId);
    const plan = ss.ssPlanDeleteSpace({
      hasToken: Boolean(s.token), deletingSpaceId: spaceId, currentSpaceId: s.currentSpaceId ?? undefined, remainingSpaceIds: remaining.map((sp) => sp.id),
    });
    if (!plan.allowed) throw new UserFacingProblem(plan.errorMessage);
    const { deletion } = await requestHub<{ deletion?: { purgeAfter?: unknown } }>(
      WEB_PROXY_ROUTES.space(spaceId), { method: "DELETE" }, (payload) => typeof payload.deletion?.purgeAfter === "string",
    );
    setSpaces(remaining);
    if (plan.navigateAfterDelete) {
      const nextPath = appViewPath(null, s.view, plan.nextSpaceId ?? null, remaining);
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
      setChannels(s.mobileListFixture.channels); setSpaces(s.mobileListFixture.spaces);
      setChannelReadCounts(s.mobileListFixture.readCounts); setChannelReadCountsBaselineReady(true);
      setLoadingWorkspace(false); setError(null); setSpacesError(null);
      return;
    }
    if (!s.token) return;
    setLoadingWorkspace(true);
    try {
      const [nextChannels, nextEvents, nextSpaces, nextProjects] = await Promise.all([
        fetchChannels(s.token), fetchEvents(s.token, EVENT_LIMIT), fetchSpaces(s.token), fetchProjects(s.token),
      ]);
      reconcileAgentTraceChannelAccess(nextChannels);
      setChannels(nextChannels); setSpaces(nextSpaces); setProjects(nextProjects);
      setEvents(nextEvents.filter((event) => !isLlmTraceEvent(event)));
      setError(null); setSpacesError(null);
    } catch (err) { setError(userErrorMessage(err, "Couldn't load your workspace")); }
    finally { setLoadingWorkspace(false); }
  }

  function openNewConversation() { setComposingConversation(true); setView("messages"); }

  async function createNewConversation(
    body: string,
    mode: "open" | "closed",
    failed?: (error: unknown) => void,
    customName?: string,
    standbyCollaborator?: import("@xmatrix/protocol").ChannelStandbyCollaboratorHint,
  ) {
    const plan = ss.ssPlanCreateNewConversation({
      hasToken: Boolean(s.token), hasUser: Boolean(s.user), hasCurrentSpaceId: Boolean(s.currentSpaceId),
      userName: s.user?.name, userEmail: s.user?.email, customName,
      isExtensionCompanion: isExtensionCompanion(), hasStandbyCollaborator: Boolean(standbyCollaborator),
    });
    if (!plan.allowed || !s.currentSpaceId) throw new UserFacingProblem(plan.errorMessage);
    const extraMeta: Record<string, unknown> = {
      ...(plan.includeCreatedByExtension ? { createdBy: "chrome-extension" } : {}),
      ...(standbyCollaborator ? { standbyCollaborator } : {}),
    };
    const { channel, created } = await beginConversation({
      spaceId: s.currentSpaceId, memberName: plan.memberName, mode,
      ...(plan.useExplicitName
        ? { name: plan.explicitName, metadata: extraMeta }
        : { body, ...(plan.hasExtraMeta ? { metadata: extraMeta } : {}) }),
    });
    created.catch((error: unknown) => { if (!retryChannelCreateRef.current.has(channel.id)) failed?.(error); });
    return channel;
  }

  function activateCreatedConversation(channel: ChannelSnapshot) {
    setChannels((current) => current.some((item) => item.id === channel.id) ? current : replaceChannel(current, channel));
    setComposingConversation(false);
    setPendingExplicitSpaceId(channel.spaceId);
    setWorkingSpaceId(channel.spaceId);
    setSelectedChannelId(channel.id);
    setView("messages");
    const nextPath = channelAppPath(channel, s.spaces);
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
  }

  async function sendNewConversationMessage(
    channel: ChannelSnapshot,
    snapshot: ComposerSendSnapshot,
    options?: { clientMessageId?: string; deferChannelSwitch?: boolean; silentPending?: boolean; onFailure?: (message: string | undefined, error: unknown) => void },
  ) {
    if (!s.token) throw new UserFacingProblem("Sign in again to send");
    if (!options?.deferChannelSwitch) activateCreatedConversation(channel);
    return deliverOutgoingMessage(channel, {
      body: snapshot.body, attachments: snapshot.attachments, uploads: snapshot.uploads,
      invocationSelections: snapshot.invocationSelections,
      ...(snapshot.launch === false ? { launch: false } : {}),
      appMentions: parseAppMentions(snapshot.body, APP_CONNECTORS),
    }, undefined, {
      ...(options?.clientMessageId ? { clientMessageId: options.clientMessageId } : {}),
      ...(options?.silentPending ? { silentPending: true } : {}),
      ...(options?.onFailure ? { onFailure: options.onFailure } : {}),
    });
  }

  async function updateChannelVisibility(channel: ChannelSnapshot, mode: ChannelCreateMode) {
    if (!ss.ssCanUpdateChannelVisibility({ hasToken: Boolean(s.token), updatingVisibility: Boolean(s.updatingChannelVisibilityId), currentMode: channel.mode, nextMode: mode })) return;
    setUpdatingChannelVisibilityId(channel.id);
    try {
      const res = await fetch(WEB_PROXY_ROUTES.channel(channel.id), {
        method: "PATCH",
        headers: { Authorization: `Bearer ${s.token}`, "content-type": "application/json" },
        body: JSON.stringify({ mode }),
        cache: "no-store",
      });
      const payload = (await res.json().catch(() => ({}))) as { channel?: ChannelSnapshot; message?: unknown };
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
      console.warn("Failed to update channel visibility before Hub could record the result", { channelId: channel.id, error: err });
    } finally { setUpdatingChannelVisibilityId(null); }
  }

  function adoptCreatedSpace(space: SerializedSpace, select?: boolean) {
    setSpaces((current) => replaceSpace(current, space));
    if (!select) return;
    const nextSpaces = replaceSpace(s.spaces, space);
    setPendingExplicitSpaceId(space.id);
    setWorkingSpaceId(space.id);
    setView("messages");
    setSelectedChannelId(null);
    const nextPath = ss.ssBuildSpaceChannelsPath(spaceAppPath(space.id, nextSpaces));
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
    setBrowserHash("");
  }

  async function createSpace(nameOverride?: string, options?: { select?: boolean }) {
    const plan = ss.ssPlanCreateSpace({ hasToken: Boolean(s.token), creatingSpace: s.creatingSpace, nameOverride, stateSpaceName: s.newSpaceName });
    if (plan.status === "ignore") return;
    if (plan.status === "error") { setSpaceCreateError({ text: plan.errorMessage }); return; }
    setCreatingSpace(true);
    setSpaceCreateError(null);
    try {
      const res = await fetch(WEB_PROXY_ROUTES.spaces, {
        method: "POST",
        headers: { Authorization: `Bearer ${s.token}`, "content-type": "application/json" },
        body: JSON.stringify({ name: plan.name }),
        cache: "no-store",
      });
      await requireResponseOk(res);
      const payload = (await res.json()) as { space?: SerializedSpace };
      if (payload.space) adoptCreatedSpace(payload.space, options?.select);
      if (plan.clearStateInput) setNewSpaceName("");
      return payload.space;
    } catch (err) {
      const failure = describeError(err, "Couldn't create the Space");
      setSpaceCreateError(failure ? { text: failure.message, code: failure.reference } : null);
    } finally { setCreatingSpace(false); }
  }

  async function startBlankSpace(nameOverride?: string) {
    const plan = ss.ssPlanStartBlankSpace(Boolean(s.token), s.creatingSpace, nameOverride);
    if (plan.action === "ignore") return undefined;
    if (plan.action === "create_named") {
      const created = await createSpace(plan.trimmedName, { select: true });
      if (created) recordOnboardingStep(s.token!, { step: "space_ready", surface: "shell" });
      return created;
    }
    setCreatingSpace(true);
    setSpaceCreateError(null);
    try {
      const created = await createPersonalSpaceForStart(s.token!);
      if (created) adoptCreatedSpace(created, true);
      else setSpaceCreateError({ text: "Enter a workspace name to create a new Space." });
      return created ?? undefined;
    } catch (err) {
      const failure = describeError(err, "Couldn't create the Space");
      setSpaceCreateError(failure ? { text: failure.message, code: failure.reference } : null);
      return undefined;
    } finally { setCreatingSpace(false); }
  }

  const createSpaceInviteCode = (spaceId: string, options: SpaceInviteCodeOptions) =>
    createSpaceInviteCodeRequest({ token: s.token, userId: s.user?.id, spaces: s.spaces, spaceId, options });

  async function inviteSpaceMembers(spaceId: string, emails: string[]): Promise<SpaceInviteResult> {
    const space = s.spaces.find((item) => item.id === spaceId);
    const check = ss.ssValidateInviteSpaceMembers({
      hasToken: Boolean(s.token), hasUser: Boolean(s.user), hasSpace: Boolean(space),
      canInvite: Boolean(space && s.user && canInviteToSpace(space, s.user.id)),
    });
    if (!check.allowed) throw new UserFacingProblem(check.errorMessage);
    return requestHub<SpaceInviteResult>(WEB_PROXY_ROUTES.space_invite_emails(spaceId), {
      method: "POST", body: { emails, role: "member", workspaceName: space?.name },
    });
  }

  function administeredMember(spaceId: string, memberUserId: string, ownerRefusal: string) {
    const space = s.spaces.find((item) => item.id === spaceId);
    const member = space?.members.find((item) => item.userId === memberUserId);
    const check = ss.ssValidateAdministeredMember({
      hasToken: Boolean(s.token), hasUser: Boolean(s.user), hasSpace: Boolean(space),
      canInvite: Boolean(space && s.user && canInviteToSpace(space, s.user.id)),
      hasMember: Boolean(member), memberRole: member?.role ?? "", ownerRefusal,
    });
    if (!check.allowed) throw new UserFacingProblem(check.errorMessage);
    return member!;
  }

  async function updateSpaceMemberRole(spaceId: string, memberUserId: string, role: SpaceInviteRole): Promise<SpaceMemberActionResult> {
    const member = administeredMember(spaceId, memberUserId, "The owner role cannot be changed");
    const updated = await requestSpaceChange(WEB_PROXY_ROUTES.space_members(spaceId), {
      method: "POST", body: { userId: member.userId, email: member.email, name: member.name, role },
    });
    setSpaces((current) => replaceSpace(current, updated));
    return { space: updated };
  }

  async function removeSpaceMember(spaceId: string, memberUserId: string): Promise<SpaceMemberActionResult> {
    administeredMember(spaceId, memberUserId, "The owner cannot be removed");
    const updated = await requestSpaceChange(WEB_PROXY_ROUTES.space_member(spaceId, memberUserId), { method: "DELETE" });
    setSpaces((current) => replaceSpace(current, updated));
    return { space: updated };
  }

  const reconcileUnconfirmedSend = createUnconfirmedSendReconciler({
    delaysMs: [1_500, 4_000, 10_000],
    probeDeadlineMs: 10_000,
    currentToken: () => s.accessTokenRef.current ?? s.token ?? null,
    isStillOutstanding: (id) => s.outgoingMessagesRef.current.some((item) => item.clientMessageId === id),
    fetchPage: (probeToken, channelId, signal) => fetchChannelHistory(probeToken, channelId, { limit: 30, signal }),
    commitCommitted: (committed: ChannelMessage, channelId) => commitReconciledOutgoing({
      committed,
      outgoing: s.outgoingMessagesRef.current,
      claim: (entry, outgoing) => claimOutgoingClientIdForEntry(entry, outgoing as OutgoingMessage[], s.outboundClientIdsByMessageIdRef.current, s.outboundPreviewByClientIdRef.current),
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
      if (s.historyBook.messages(channelId).length === 0) setHistoryError(userErrorMessage(err, "Couldn't load the document"));
    } finally { setLoadingHistory(false); }
  }

  async function seekHistoryForMessageJump(channelId: string, messageId: string, sequence: number, requestId: number) {
    const pendingJump = s.pendingMessageJumpRef.current;
    const plan = ss.ssPlanJumpSeek({
      hasToken: Boolean(s.token), selectedMatchesChannel: s.selectedChannel?.id === channelId,
      hasPendingJump: Boolean(pendingJump), pendingMatchesRequest: pendingJump?.requestId === requestId,
      pendingMatchesChannel: pendingJump?.channelId === channelId,
      pendingMatchesMessage: pendingJump?.messageId === messageId, sequence,
    });
    if (!plan.canSeek || !s.token) return;
    const seekSignal = beginMessageJumpSeek(requestId);
    if (!seekSignal) return;
    try {
      const seekPage = await fetchChannelHistory(s.token, channelId, { limit: OLDER_HISTORY_LIMIT, beforeSequence: plan.beforeSequence, signal: seekSignal });
      if (seekSignal.aborted || s.selectedChannelIdRef.current !== channelId || s.pendingMessageJumpRef.current?.requestId !== requestId) return;
      if (seekPage.messages.length === 0) return;
      mergeAndRememberChannelHistory(
        channelId, seekPage.messages, Boolean(s.historyBook.get(channelId)?.hasOlderMessages) || seekPage.hasMore,
        true, undefined, seekPage.contentRevision,
      );
      setHistoryError(null);
    } catch { /* leave jump armed */ }
    finally {
      finishMessageJumpSeek(requestId);
      if (s.pendingMessageJumpRef.current?.requestId === requestId) bumpMessageJumpRevision();
    }
  }

  function commitStagedOlderPage(
    channelId: string,
    olderCursor: Parameters<typeof olderHistoryPrefetcher.takeReady>[1] | undefined,
    stagedPage: NonNullable<ReturnType<typeof olderHistoryPrefetcher.takeReady>>,
  ) {
    const plan = ss.ssPlanOlderPageCommit({
      hasOpenBundle: Boolean(stagedPage.openBundle), hasUserId: Boolean(s.authenticatedUserId),
      hasOlderCursor: Boolean(olderCursor), hasMore: stagedPage.hasMore,
      cursorAdvanced: Boolean(olderCursor && olderPageAdvancedCursor(olderCursor, stagedPage.nextCursor)),
      hasServerContentRevision: stagedPage.serverContentRevision !== undefined,
    });
    if (plan.applyOpenBundle && stagedPage.openBundle && s.authenticatedUserId) {
      applyOlderRegionOpenBundleToCaches(
        queryClient,
        s.authenticatedUserId,
        stagedPage.openBundle,
        stagedPage.serverContentRevision,
        s.historyBook.get(channelId)?.contentRevision,
      );
    }
    mergeAndRememberChannelHistory(
      channelId, [...stagedPage.messages], stagedPage.hasMore, true, stagedPage.nextCursor,
      stagedPage.serverContentRevision, plan.olderBoundaryUnverified,
    );
    setHistoryError(null);
    setOlderErrorChannelId(plan.noProgress ? channelId : null);
  }

  function resolveOlderHistoryPrefetch(channel: NonNullable<typeof s.selectedChannel>) {
    const channelId = channel.id;
    const olderCursor = s.historyBook.get(channelId)?.olderPositionCursor;
    const contentRevision = olderHistoryQueryScopeKey(
      s.historyBook.get(channelId)?.contentRevision ?? (typeof channel.contentAuthority?.contentRevision === "number" ? channel.contentAuthority.contentRevision : undefined),
    );
    const stagedPage = olderCursor ? olderHistoryPrefetcher.takeReady(channelId, olderCursor, contentRevision) : undefined;
    return { olderCursor, contentRevision, stagedPage };
  }

  async function loadOlderMessages() {
    const channel = s.selectedChannel;
    const prefetch = channel ? resolveOlderHistoryPrefetch(channel) : undefined;
    const loadPlan = ss.ssPlanOlderHistoryLoad({
      hasToken: Boolean(s.token), hasSelectedChannel: Boolean(channel), historyLength: s.history.length,
      hasOlderMessages: s.hasOlderMessages,
      inFlightSameChannel: Boolean(channel && olderHistoryInFlightChannelRef.current === channel.id),
      hasStagedPage: Boolean(prefetch?.stagedPage), scrollingMovesNoRows: SCROLLING_MOVES_NO_ROWS,
      hasScrollRoot: Boolean(s.timelineScrollRef.current), olderLoadFailed: s.olderLoadFailed,
    });
    if (loadPlan.action === "skip" || !channel || !s.token || !prefetch) return;
    const channelId = channel.id;
    const { olderCursor, contentRevision, stagedPage } = prefetch;
    if (loadPlan.action === "commit_staged_sync" && stagedPage) { commitStagedOlderPage(channelId, olderCursor, stagedPage); return; }

    const generation = olderHistoryGenerationRef.current + 1;
    olderHistoryGenerationRef.current = generation;
    olderHistoryAbortRef.current?.abort();
    const controller = new AbortController();
    olderHistoryAbortRef.current = controller;
    olderHistoryInFlightChannelRef.current = channelId;
    if (loadPlan.clearHistoryError) setHistoryError(null);
    setOlderErrorChannelId((current) => (current === channelId ? null : current));
    if (loadPlan.setOlderLoading) setOlderLoadingChannelId(channelId);
    const isStale = () => controller.signal.aborted || olderHistoryGenerationRef.current !== generation || s.selectedChannelIdRef.current !== channelId;

    try {
      const olderPage = stagedPage
        ? stagedPage
        : olderCursor
          ? await olderHistoryPrefetcher.getOrFetch(
              channelId, olderCursor, contentRevision,
              (cursor, fetchSignal) => fetchChannelHistory(s.token!, channelId, {
                limit: OLDER_HISTORY_LIMIT, beforePosition: cursor.beforePosition,
                ...(cursor.beforeMessageId ? { beforeMessageId: cursor.beforeMessageId } : {}),
                includeOpenBundle: true, timeoutMs: OLDER_HISTORY_FETCH_TIMEOUT_MS, signal: fetchSignal,
              }),
              controller.signal,
            )
          : await fetchChannelHistory(s.token, channelId, { limit: OLDER_HISTORY_LIMIT, includeOpenBundle: true, timeoutMs: OLDER_HISTORY_FETCH_TIMEOUT_MS, signal: controller.signal });
      const olderPageContentRevision = "serverContentRevision" in olderPage ? olderPage.serverContentRevision : olderPage.contentRevision;
      if ("openBundle" in olderPage && olderPage.openBundle && s.authenticatedUserId) {
        applyOlderRegionOpenBundleToCaches(
          queryClient,
          s.authenticatedUserId,
          olderPage.openBundle,
          olderPageContentRevision,
          s.historyBook.get(channelId)?.contentRevision,
        );
      }
      if (isStale()) return;
      if (SCROLLING_MOVES_NO_ROWS && s.timelineScrollRef.current) {
        await timelineScrollRest(s.timelineScrollRef.current, controller.signal);
        if (isStale()) return;
      }
      const nextCursor = "nextCursor" in olderPage ? olderPage.nextCursor : earliestPositionCursor(olderPage.messages);
      const commitPlan = ss.ssPlanOlderPageCommit({
        hasOpenBundle: false, hasUserId: Boolean(s.authenticatedUserId), hasOlderCursor: Boolean(olderCursor),
        hasMore: olderPage.hasMore, cursorAdvanced: Boolean(olderCursor && olderPageAdvancedCursor(olderCursor, nextCursor)),
        hasServerContentRevision: olderPageContentRevision !== undefined,
      });
      mergeAndRememberChannelHistory(
        channelId, [...olderPage.messages], olderPage.hasMore, true, nextCursor,
        olderPageContentRevision, commitPlan.olderBoundaryUnverified,
      );
      setHistoryError(null);
      setOlderErrorChannelId(commitPlan.noProgress ? channelId : null);
    } catch (err) {
      if (isStale()) return;
      setHistoryError(userErrorMessage(err, "Couldn't load earlier blocks"));
      setOlderErrorChannelId(channelId);
    } finally {
      if (olderHistoryGenerationRef.current === generation) {
        olderHistoryInFlightChannelRef.current = null;
        if (olderHistoryAbortRef.current === controller) olderHistoryAbortRef.current = null;
        setOlderLoadingChannelId((current) => (current === channelId ? null : current));
      }
    }
  }

  function setLifecycleError(message: string | null) { setAgentsError(message); setHistoryError(message); }
  function lifecycleRequestInFlight(instanceId: string): boolean {
    return s.stoppingAgentInstanceIds.has(instanceId) || s.reborningAgentInstanceIds.has(instanceId);
  }
  function lifecycleControlBlocked(instanceId: string): boolean {
    return ss.ssIsLifecycleControlBlocked({
      hasToken: Boolean(s.token), hasSelectedChannel: Boolean(s.selectedChannel), canUseSelectedChannel: s.canUseSelectedChannel,
      isStopping: s.stoppingAgentInstanceIds.has(instanceId), isReborning: s.reborningAgentInstanceIds.has(instanceId),
    });
  }
  function lifecycleMentionName(agentId: string, agentLabel: string): string {
    return stripInstanceOrdinalSuffix(s.realtimeAgents.get(agentId)?.name || agentLabel);
  }

  function buildCollaboratorAction(
    kind: string,
    target: string,
    instanceId?: string,
    ordinal?: number,
    to?: { readonly agent: string; readonly ordinal: number },
  ): Record<string, unknown> {
    return JSON.parse(ss.ssBuildCollaboratorActionJson({
      kind, target, hasOrdinal: ordinal !== undefined, ordinal: ordinal ?? 0, instanceId,
      hasTo: Boolean(to), toAgent: to?.agent ?? "", toOrdinal: to?.ordinal ?? 0,
    })) as Record<string, unknown>;
  }

  function stopAgentInstance(agentId: string, instance: SerializedAgentInstance, agentLabel?: string) {
    const plan = ss.ssPlanStopAgentInstance({
      blocked: lifecycleControlBlocked(instance.id),
      target: agentInstanceTargetAddress(s.realtimeAgents.get(agentId), instance, agentLabel) ?? undefined,
      channelInstanceId: instance.channelInstanceId, instanceId: instance.id,
    });
    if (plan.action === "ignore") return;
    if (plan.action === "error") { setLifecycleError(plan.errorMessage); return; }
    const action = buildCollaboratorAction("stop", plan.target, plan.instanceId, plan.hasOrdinal ? plan.ordinal : undefined);
    void runDeclarativeCollaboratorAction(action, instance.id, s.setStoppingAgentInstanceIds, "Couldn't send the request to the Agent");
  }

  async function runDeclarativeCollaboratorAction(
    action: Record<string, unknown>,
    busyKey: string,
    setBusy: Dispatch<SetStateAction<ReadonlySet<string>>> | null,
    fallbackError: Parameters<typeof userErrorMessage>[1] = "Couldn't send the request to the Agent",
    channelIdOverride?: string,
  ): Promise<HandoffActionResult> {
    const channelId = channelIdOverride?.trim() || s.selectedChannelIdRef.current;
    if (!s.token || !channelId) return { ok: false, error: "Select a conversation before updating its Agent." };
    setBusy?.((busy) => withBusyInstance(busy, busyKey, true));
    setLifecycleError(null);
    try {
      const payload = await xmatrixApiRequest<CollaboratorReconcileResponse>({
        url: WEB_PROXY_ROUTES.channel_collaborators_reconcile(channelId),
        token: s.token,
        method: "POST",
        body: { action, ...(action.kind === "reborn" ? { requestId: crypto.randomUUID() } : {}) },
      });
      const evaluated = ss.ssEvaluateCollaboratorReconcile({
        ok: payload.ok, actionKind: String(action.kind ?? ""),
        applied: (payload.applied ?? []).map((e) => ({ status: e.status, detail: e.detail, code: e.code })),
        firstPayloadError: payload.errors?.[0]?.message, fallbackError,
      });
      if (!evaluated.ok) {
        const firstError = evaluated.errorMessage ?? fallbackError;
        setLifecycleError(firstError);
        return { ok: false, error: firstError, ...(evaluated.errorCode ? { code: evaluated.errorCode } : {}) };
      }
      if (
        (action.kind === "stop" || action.kind === "stop_all") &&
        (payload.applied.length === 0 || payload.applied.some((entry) => entry.status === "skipped")) &&
        evaluated.shouldReconcileInstances
      ) {
        void s.reconcileInstances?.(channelId);
      }
      const handoffApplied = action.kind === "handoff"
        ? (payload.applied ?? []).find((entry) => entry.kind === "handoff" && entry.status !== "error")
        : undefined;
      return {
        ok: true,
        ...(evaluated.agentName ? { agentName: evaluated.agentName } : {}),
        ...(handoffApplied?.successorInstanceId ? { successorInstanceId: handoffApplied.successorInstanceId } : {}),
        ...(handoffApplied?.successorHarness ? { successorHarness: handoffApplied.successorHarness } : {}),
        ...(handoffApplied?.successorMachine ? { successorMachine: handoffApplied.successorMachine } : {}),
      };
    } catch (err) {
      const message = userErrorMessage(err, fallbackError);
      setLifecycleError(message);
      return { ok: false, ...(message ? { error: message } : {}), ...(err instanceof XMatrixApiError && err.code ? { code: err.code } : {}) };
    } finally { setBusy?.((busy) => withBusyInstance(busy, busyKey, false)); }
  }

  async function interruptAgentInstance(target: string, instanceId?: string, ordinal?: number) {
    const plan = ss.ssPlanInterruptAgentInstance({
      hasToken: Boolean(s.token), hasSelectedChannel: Boolean(s.selectedChannel), canUseSelectedChannel: s.canUseSelectedChannel,
      rawTarget: target, instanceId, hasOrdinal: ordinal !== undefined, ordinal: ordinal ?? 0,
    });
    if (!plan.canSend) return;
    const action = buildCollaboratorAction("interrupt", plan.cleanTarget, plan.instanceId, plan.hasOrdinal ? plan.ordinal : undefined);
    await runDeclarativeCollaboratorAction(action, plan.busyKey, null, "Couldn't send the request to the Agent");
  }

  async function rebornAgentInstance(agentId: string, instance: SerializedAgentInstance, agentLabel: string) {
    const plan = ss.ssPlanRebornAgentInstance({
      blocked: lifecycleControlBlocked(instance.id), channelInstanceId: instance.channelInstanceId,
      mentionName: lifecycleMentionName(agentId, agentLabel), instanceId: instance.id,
    });
    if (plan.action === "ignore") return;
    if (plan.action === "error") { setLifecycleError(plan.errorMessage); return; }
    await runDeclarativeCollaboratorAction(
      buildCollaboratorAction("reborn", plan.target, plan.instanceId, plan.ordinal),
      instance.id, setReborningAgentInstanceIds, "Couldn't restart the Agent",
    );
  }

  async function handoffAgentInstance(
    agentId: string,
    instance: SerializedAgentInstance,
    agentLabel: string,
    options?: { readonly successorAgent?: string; readonly channelId?: string },
  ): Promise<HandoffActionResult> {
    const parsedNatural = parseNaturalInstanceId(instance.id);
    const plan = ss.ssPlanHandoffAgentInstance({
      hasToken: Boolean(s.token), channelIdOverride: options?.channelId,
      hasSelectedChannel: Boolean(s.selectedChannel), canUseSelectedChannel: s.canUseSelectedChannel,
      requestInFlight: lifecycleRequestInFlight(instance.id), channelInstanceId: instance.channelInstanceId,
      parsedNaturalChannelInstanceId: parsedNatural?.channelInstanceId,
      parsedNaturalChannelId: parsedNatural?.channelId,
      selectedChannelId: s.selectedChannelIdRef.current ?? undefined,
      mentionName: lifecycleMentionName(agentId, agentLabel), instanceId: instance.id,
      rawSuccessorAgent: options?.successorAgent,
      navigatorLanguage: typeof navigator !== "undefined" ? navigator.language ?? "" : "",
    });
    if (plan.action === "busy_error") return { ok: false, error: plan.errorMessage };
    if (plan.action === "invalid_error") { setLifecycleError(plan.errorMessage); return { ok: false, error: plan.errorMessage }; }
    const action = buildCollaboratorAction("handoff", plan.target, instance.id, plan.ordinal, { agent: plan.successorAgent, ordinal: plan.ordinal });
    const outcome = await runDeclarativeCollaboratorAction(action, instance.id, setReborningAgentInstanceIds, "Couldn't send the request to the Agent", plan.targetChannelId);
    if (outcome.ok) { s.setAgentTraceTarget(null); return outcome; }
    const formatted = formatHandoffError({
      code: outcome.code, detail: outcome.error, sourceLabel: plan.target,
      successorAgent: plan.successorAgent, locale: plan.locale as ProblemLocale,
    });
    setLifecycleError(formatted);
    return { ...outcome, error: formatted };
  }

  async function rebornMessageSender(message: TimelineItem) {
    const instance = message.senderInstanceId
      ? s.realtimeChannels.get(message.channelId ?? "")?.presence?.instances.get(presenceInstanceId(message.senderInstanceId))
      : undefined;
    const plan = ss.ssPlanRebornMessageSender({
      hasToken: Boolean(s.token), hasSelectedChannel: Boolean(s.selectedChannel), canUseSelectedChannel: s.canUseSelectedChannel,
      target: rebornTargetForMessageSender(message, instance?.rest || instance?.offlineReason ? undefined : instance?.status) ?? undefined,
      senderInstanceId: message.senderInstanceId, senderMention: message.senderMention, messageId: message.messageId, author: message.author,
    });
    if (plan.action === "ignore") return;
    if (plan.action === "error") { setLifecycleError(plan.errorMessage); return; }
    if (lifecycleRequestInFlight(plan.busyKey)) return;
    await runDeclarativeCollaboratorAction(
      buildCollaboratorAction("reborn", plan.target, message.senderInstanceId, plan.hasOrdinal ? plan.ordinal : undefined),
      plan.busyKey, setReborningAgentInstanceIds, "Couldn't restart the Agent",
    );
  }

  function openAgentCreate() {
    const check = ss.ssCheckOpenAgentCreate({
      hasUser: Boolean(s.user), hasCurrentSpace: Boolean(s.currentSpace),
      currentSpaceName: s.currentSpace?.name ?? "",
      canCreateAgent: Boolean(s.user && spaceMemberCanCreate(s.currentSpace, s.user.id, "agentCreation")),
    });
    if (!check.allowed) { setAgentsError(check.errorMessage); return; }
    setAgentConfigDialog({});
    setAgentConfigForm({ ...emptyAgentConfigForm(), spaceId: s.currentSpaceId || "", name: defaultAgentName(agentPresetOrCustom("codex")) });
    setAgentsError(null);
  }

  function openLocalManagedAgentEdit() { changeAppView("agents"); }

  async function renameChannel(channelId: string, name: string) {
    const plan = ss.ssPlanRenameEntity({ hasToken: Boolean(s.token), busy: Boolean(s.renamingChannelId), rawName: name, stripHashes: true, emptyError: "Channel name is required" });
    if (plan.status === "ignore") return;
    if (plan.status === "error") { setHistoryError(plan.errorMessage); return; }
    setRenamingChannelId(channelId);
    setHistoryError(null);
    try {
      const { channel } = await requestHub<{ channel?: ChannelSnapshot }>(
        WEB_PROXY_ROUTES.channel(channelId), { method: "PATCH", body: { name: plan.nextName } }, (payload) => Boolean(payload.channel),
      ) as { channel: ChannelSnapshot };
      setChannels((current) => replaceChannel(current, channel));
      if (s.selectedChannelIdRef.current === channel.id) {
        const nextPath = channelAppPath(channel, s.spaces);
        pushBrowserPath(nextPath);
        setBrowserPath(nextPath);
      }
    } catch (err) { setHistoryError(userErrorMessage(err, "Couldn't rename the channel")); }
    finally { setRenamingChannelId(null); }
  }

  async function saveAgentConfig() {
    const preset = agentPresetOrCustom(s.agentConfigForm.presetId);
    const targetSpace = s.spaces.find((space) => space.id === s.agentConfigForm.spaceId);
    const check = ss.ssValidateSaveAgentConfig({
      hasDialog: Boolean(s.agentConfigDialog), saving: s.savingAgentConfig, rawName: s.agentConfigForm.name,
      rawRuntime: s.agentConfigForm.runtime, presetId: preset.id, presetRuntime: preset.runtime,
      presetDisplayName: preset.displayName, hasTargetSpace: Boolean(targetSpace), hasUser: Boolean(s.user),
      canCreateAgent: Boolean(targetSpace && s.user && spaceMemberCanCreate(targetSpace, s.user.id, "agentCreation")),
      hasToken: Boolean(s.token), hasMachineId: Boolean(s.desktopContext?.machineId),
    });
    if (check.status === "ignore") return;
    if (check.status === "error") { setAgentsError(check.errorMessage); return; }
    const machineId = s.desktopContext!.machineId!;
    setSavingAgentConfig(true);
    setAgentsError(null);
    try {
      const routing = s.agentConfigForm.routing;
      const harness = canonicalRegistrationHarness(check.harnessSeed);
      const confirmed = await confirmAccessForAdd(s.token!, [{ key: { ownerUserId: s.user!.id, machineId, harness }, name: check.confirmDisplayName }]);
      if (!confirmed) return;
      const access = confirmed.get(harness);
      const bodyJson = ss.ssBuildAgentRegistrationCommandJson({
        commandId: `registration-create:${crypto.randomUUID()}`, spaceId: targetSpace!.id, ownerUserId: s.user!.id,
        machineId, harness, displayName: check.name, models: [...(routing?.models ?? [])],
        description: routing?.description ?? "", availability: routing?.availability ?? "unknown",
        capabilitiesJson: JSON.stringify(routing?.capabilities ?? []),
        launchRuntime: agentLaunchExecutable(check.runtime),
        launchRuntimeArgs: parseConfigList(s.agentConfigForm.argsText), backend: preset.backend,
        accessJson: access ? JSON.stringify(access) : undefined, defaultWorkspace: routing?.defaultWorkspace,
      });
      await xmatrixApiRequest({
        url: WEB_PROXY_ROUTES.space_agent_registration_command(targetSpace!.id),
        token: s.token!, method: "POST", body: JSON.parse(bodyJson),
      });
      await registrationCatalog.refetch();
      setAgentConfigDialog(null);
    } catch (err) { setAgentsError(userErrorMessage(err, "Couldn't add the agent to this Space")); }
    finally { setSavingAgentConfig(false); }
  }

  async function deleteAgent(agent: LocalManagedAgent) {
    if (!s.token || s.deletingAgentId || !s.currentSpaceId) return;
    if (!window.confirm(`Disable ${agent.name}? Its running work here stops.`)) return;
    setDeletingAgentId(agent.id);
    setAgentsError(null);
    try {
      const current = await xmatrixApiRequest<AgentRegistrationDetails>({
        url: WEB_PROXY_ROUTES.space_agent_registration_query(s.currentSpaceId), token: s.token, method: "POST", body: agent.registration.key,
      });
      await xmatrixApiRequest({
        url: WEB_PROXY_ROUTES.space_agent_registration_command(s.currentSpaceId), token: s.token, method: "POST",
        body: { ...registrationSpaceCommand(agent.registration.key, current, { kind: "space-disable" }), commandId: `registration-ui:${crypto.randomUUID()}` },
      });
      await registrationCatalog.refetch();
    } catch (err) { setAgentsError(userErrorMessage(err, "Couldn't disable the agent")); }
    finally { setDeletingAgentId(null); }
  }

  async function sendChannelMessage(summon?: { body?: string }, composerSnapshot?: ComposerSendSnapshot) {
    const explicitChannel = composerSnapshot?.channelId ? s.channelsRef.current.find((c) => c.id === composerSnapshot.channelId) : undefined;
    const channel = explicitChannel ?? s.selectedChannel;
    const targetKey = channel ? channelKey(composerSnapshot?.draftIdentity ?? channel.id) : null;
    const currentDraft = targetKey ? composerDraftAtom.read(targetKey) : null;
    const body = summon?.body ?? composerSnapshot?.body ?? currentDraft?.text ?? "";
    const attachments = !summon?.body ? (composerSnapshot?.attachments ?? [...(currentDraft?.attachments ?? [])]) : [];
    const uploads = !summon?.body ? composerSnapshot?.uploads : undefined;
    const replySnapshot = !summon?.body && s.historyRenderAuthorized
      ? (composerSnapshot?.replyTarget !== undefined ? composerSnapshot.replyTarget : currentDraft?.replyTarget ?? null)
      : null;
    const plan = ss.ssPlanSendChannelMessage({
      hasToken: Boolean(s.token), hasExplicitChannel: Boolean(explicitChannel),
      explicitIsSelected: explicitChannel?.id === s.selectedChannel?.id,
      hasSelectedChannel: Boolean(s.selectedChannel), canUseSelectedChannel: s.canUseSelectedChannel,
      hasSummonBody: Boolean(summon?.body), body, attachmentCount: attachments.length,
      uploadCount: uploads?.length ?? 0, historyRenderAuthorized: s.historyRenderAuthorized,
      writeTargetMode: currentDraft?.writeTargetMode ?? "",
      hasExplicitUnderMessageId: Boolean(composerSnapshot?.underMessageId),
      hasAfterMessageId: Boolean(composerSnapshot?.afterMessageId), hasReplyTarget: Boolean(replySnapshot),
      hasSilentPending: Boolean(composerSnapshot?.silentPending),
      hasClientMessageId: Boolean(composerSnapshot?.clientMessageId),
    });
    if (!plan.canSend || !channel || !targetKey || !currentDraft) return;
    const sentRawText = composerSnapshot?.rawText ?? currentDraft.text;
    const afterMessageId = plan.fromComposer ? composerSnapshot?.afterMessageId : undefined;
    const underMessageId = plan.fromComposer ? (composerSnapshot?.underMessageId ?? (plan.useUnderFromDraft ? replySnapshot?.messageId : undefined)) : undefined;
    const replyToMessageId = plan.useReplyTo ? replySnapshot?.messageId : undefined;
    const replyTo = replyToMessageId && replySnapshot
      ? { messageId: replyToMessageId, author: replySnapshot.author, body: replySnapshot.body, ...replyPreviewSequence(replySnapshot.sequence) }
      : undefined;
    if (plan.commitDraft) {
      composerDraftAtom.updateChannel(targetKey, (draft) => commitSent(draft, { text: sentRawText, attachmentIds: attachments.map((a) => a.id) }), { persist: "immediate" });
    }
    const deliveryOptions = plan.passDeliveryOptions && composerSnapshot
      ? { ...(composerSnapshot.clientMessageId ? { clientMessageId: composerSnapshot.clientMessageId } : {}), ...(composerSnapshot.silentPending ? { silentPending: true } : {}) }
      : undefined;
    return deliverOutgoingMessage(channel, {
      body,
      invocationSelections: plan.fromComposer ? composerSnapshot?.invocationSelections : undefined,
      ...(plan.fromComposer && composerSnapshot?.launch === false ? { launch: false } : {}),
      ...(afterMessageId ? { afterMessageId } : {}),
      ...(underMessageId ? { underMessageId } : {}),
      attachments, uploads, replyToMessageId, replyTo, appMentions: parseAppMentions(body, APP_CONNECTORS),
    }, plan.fromComposer ? body : undefined, deliveryOptions);
  }

  async function deliverOutgoingMessage(
    channel: ChannelSnapshot,
    { body, invocationSelections, launch, attachments, uploads, replyToMessageId, replyTo, afterMessageId, underMessageId, appMentions }:
      Pick<OutgoingMessage, "body" | "invocationSelections" | "launch" | "attachments" | "uploads" | "replyToMessageId" | "replyTo" | "afterMessageId" | "underMessageId" | "appMentions">,
    rawComposerBody?: string,
    options?: { clientMessageId?: string; silentPending?: boolean; onFailure?: (message: string | undefined, error: unknown) => void },
  ): Promise<string | null> {
    const plan = ss.ssPlanDeliverOutgoingMessage({
      hasToken: Boolean(s.token), hasAfterMessageId: Boolean(afterMessageId),
      hasUnderMessageId: Boolean(underMessageId), silentPending: Boolean(options?.silentPending),
      attachmentCount: attachments.length, uploadCount: uploads?.length ?? 0, hasUserId: Boolean(s.user?.id),
      isExtensionCompanion: isExtensionCompanion(),
    });
    if (!plan.canDeliver || !s.token) return null;
    const channelId = channel.id;
    const clientMessageId = options?.clientMessageId || (
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `out-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    );
    if (typeof rawComposerBody === "string" && rawComposerBody) rawComposerBodyByClientIdRef.current.set(clientMessageId, rawComposerBody);
    const sentAt = new Date().toISOString();
    const browserPage = embedBrowserPage();
    setHistoryError(null);
    if (plan.scrollMode === "unpin_positioned") {
      s.timelinePinnedToBottomRef.current = false;
      s.timelineBottomStickUntilRef.current = 0;
      s.timelineBottomStickCleanupRef.current?.();
    } else if (plan.scrollMode === "queue_tail_scroll") {
      queueChannelTimelineScroll(channelId);
    }
    const outgoing: OutgoingMessage = {
      clientMessageId, channelId, body, invocationSelections,
      ...(launch === false ? { launch: false } : {}),
      attachments, ...(uploads?.length ? { uploads } : {}),
      replyToMessageId, replyTo,
      ...(afterMessageId ? { afterMessageId } : {}),
      ...(underMessageId ? { underMessageId } : {}),
      appMentions, ...(browserPage ? { metadata: browserPageMetadata(browserPage) } : {}),
      sentAt, status: "pending",
    };
    s.outboundPreviewByClientIdRef.current.set(clientMessageId, { sentAt, attachments });
    if (plan.seedAttachmentMedia && s.user?.id) {
      seedChannelAttachmentMedia({ channelId, viewerId: `user:${s.user.id}`, authenticated: true }, attachments);
    }
    if (plan.registerEmbedOutbox) registerEmbedOutboxForOutgoing(channel, outgoing, browserPage?.href);
    setOutgoingMessages((current) =>
      current.some((item) => item.clientMessageId === clientMessageId)
        ? current.map((item) => (item.clientMessageId === clientMessageId ? outgoing : item))
        : [...current, outgoing],
    );
    if (plan.broadcastUpsert) s.broadcastOutgoingUpsert(outgoing);
    return attemptOutgoingSend(s.token, channel, outgoing,
      options?.silentPending || options?.onFailure
        ? { ...(options?.silentPending ? { silentPending: true } : {}), ...(options?.onFailure ? { onFailure: options.onFailure } : {}) }
        : undefined);
  }

  async function attemptOutgoingSend(
    token: string,
    channel: ChannelSnapshot,
    outgoing: OutgoingMessage,
    options?: { silentPending?: boolean; onFailure?: (message: string | undefined, error: unknown) => void },
  ): Promise<string | null> {
    const { clientMessageId, replyToMessageId, afterMessageId, underMessageId, sentAt, uploads, metadata, body, invocationSelections, launch, appMentions } = outgoing;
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
        setOutgoingMessages((current) => current.map((item) => item.clientMessageId === clientMessageId ? { ...item, attachments: nextAttachments, uploads: undefined } : item));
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
          seedChannelAttachmentMedia({ channelId, viewerId: `user:${s.user.id}`, authenticated: true }, attachments, payload.message.attachments);
        }
        mergeAndRememberChannelHistory(channelId, [payload.message]);
        markChannelReadToSequence(channelId, payload.message.sequence);
        if (payload.message.sequence) {
          const confirmedSequence = payload.message.sequence;
          let updatedRow: ChannelSnapshot | null = null;
          setChannels((current) => current.map((item) => {
            if (item.id !== channelId) return item;
            const wm = ss.ssAdvanceChannelWatermark({
              currentMessageCount: item.messageCount || 0, currentHistoryHeadSequence: item.historyHeadSequence || 0,
              confirmedSequence,
            });
            updatedRow = { ...item, messageCount: wm.nextMessageCount, historyHeadSequence: wm.nextHistoryHeadSequence };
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
        const targetIdx = ss.ssSelectConnectorResultChannelIndex(
          payload.appConnectorResultChannels.map((rc) => ({ id: rc.id, isThread: isThreadChannel(rc) })),
        );
        const targetThread = targetIdx >= 0 ? payload.appConnectorResultChannels[targetIdx] : undefined;
        if (targetThread) {
          const nextPath = channelAppPath(targetThread, s.spaces);
          setView("messages");
          setSelectedChannelId(targetThread.id);
          pushBrowserPath(nextPath);
          setBrowserPath(nextPath);
        }
      }
      return isValidChannelMessage(payload.message) ? payload.message.messageId : null;
    } catch (err) {
      const failPlan = ss.ssPlanOutgoingSendFailure({
        silentPending: Boolean(options?.silentPending),
        stillInOutgoing: s.outgoingMessagesRef.current.some((item) => item.clientMessageId === clientMessageId),
        isDeadlineError: isMessageSendDeadlineError(err), isSentUploadFailed: err instanceof SentUploadFailed,
        isApiError: err instanceof XMatrixApiError, apiErrorStatus: err instanceof XMatrixApiError ? err.status : 0,
        isExtensionCompanion: isExtensionCompanion(),
      });
      if (!failPlan.shouldHandle) return null;
      const message = failPlan.errorSource === "deadline" ? "Result unconfirmed"
        : failPlan.errorSource === "upload" && err instanceof SentUploadFailed
          ? userErrorMessage(err.reason, "Couldn't upload the file", `Couldn't upload ${err.fileName}`) ?? "Upload cancelled."
          : userErrorMessage(err, MESSAGE_SEND_FAILED_FALLBACK) ?? undefined;
      if (failPlan.ackEmbedOutbox) announceEmbedOutboxAck(clientMessageId);
      const failedOutgoing: OutgoingMessage = { ...outgoing, status: failPlan.failedStatus as "unconfirmed" | "failed", error: message };
      setOutgoingMessages((current) =>
        current.some((item) => item.clientMessageId === clientMessageId)
          ? current.map((item) => (item.clientMessageId === clientMessageId ? failedOutgoing : item))
          : [...current, failedOutgoing],
      );
      s.broadcastOutgoingUpsert(failedOutgoing);
      if (failPlan.reconcileUnconfirmed) void reconcileUnconfirmedSend(channelId, clientMessageId);
      if (failPlan.setHistoryError) setHistoryError(message ?? null);
      if (failPlan.refreshSpaceAllowance) refreshSpaceAllowanceAfterRefusal(queryClient, s.user?.id, channel.spaceId, err);
      if (failPlan.clearEmbedPageThread) {
        const rawDraft = rawComposerBodyByClientIdRef.current.get(clientMessageId);
        rawComposerBodyByClientIdRef.current.delete(clientMessageId);
        announceEmbedClearPageThread({ draft: rawDraft });
      }
      options?.onFailure?.(message, err);
      return null;
    }
  }

  function resolveUnsentMessage(message: TimelineItem, action: UnsentMessageAction) {
    const outgoing = s.outgoingMessagesRef.current.find((item) => item.clientMessageId === message.clientMessageId);
    const channel = outgoing ? s.channelsRef.current.find((candidate) => candidate.id === outgoing.channelId) : undefined;
    const plan = ss.ssPlanResolveUnsentMessage({
      foundOutgoing: Boolean(outgoing), outgoingStatus: outgoing?.status ?? "", action, hasChannel: Boolean(channel),
      hasToken: Boolean(s.token), isExtensionCompanion: isExtensionCompanion(),
      attachmentCount: outgoing?.attachments.length ?? 0, uploadCount: outgoing?.uploads?.length ?? 0,
    });
    if (plan.mode === "ignore" || !outgoing) return;
    if (plan.mode === "discard") {
      for (const upload of outgoing.uploads ?? []) { upload.cancel(); upload.release(); }
      s.outboundPreviewByClientIdRef.current.delete(outgoing.clientMessageId);
      setOutgoingMessages((current) => current.filter((item) => item.clientMessageId !== outgoing.clientMessageId));
      s.broadcastOutgoingRemove(outgoing.channelId, outgoing.clientMessageId);
      announceEmbedOutboxAck(outgoing.clientMessageId);
      setHistoryError(null);
      return;
    }
    if (!channel || !s.token) return;
    for (const upload of outgoing.uploads ?? []) if (!upload.replacesId) upload.retry();
    const retried: OutgoingMessage = { ...outgoing, status: "pending", error: undefined };
    setHistoryError(null);
    if (plan.registerEmbedOutbox) registerEmbedOutboxForOutgoing(channel, retried);
    setOutgoingMessages((current) => current.map((item) => item.clientMessageId === retried.clientMessageId ? retried : item));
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
      const { questionnaireState } = await res.json() as { questionnaireState: QuestionnaireState };
      const held = s.historyBook.get(channelId)?.messages.find(entry => entry.messageId === messageId);
      if (held && ss.ssShouldOptimisticallyPatchQuestionnaire({
        hasHeld: true, heldRecalled: Boolean(held.recalledAt), heldHasQuestionnaireState: Boolean(held.questionnaireState),
      })) {
        mergeAndRememberChannelHistory(channelId, [{ ...held, questionnaireState }], undefined, false);
      }
      return true;
    } catch (err) {
      setHistoryError(userErrorMessage(err, "Couldn't send your answer"));
      void refreshSelectedHistory();
      return false;
    }
  }

  async function resolveChannelById(spaceId: string, channelId: string, signal?: AbortSignal): Promise<ChannelSnapshot | null> {
    if (!s.token) return null;
    const result = await fetchChannelCatalogResolve({ token: s.token, spaceId, channelIds: [channelId], ...(signal ? { signal } : {}) });
    return result.channels.find((channel) => channel.id === channelId) ?? null;
  }

  async function findMessageThreadChannel(parentChannel: ChannelSnapshot | null, message: TimelineItem): Promise<ChannelSnapshot | null> {
    if (!s.token || !parentChannel || !message.messageId) return null;
    const known = message.threadChannel ?? threadChannelForMessage(s.channels, parentChannel.id, message.messageId);
    if (known || !message.threadChannelId) return known ?? null;
    const resolved = await resolveChannelById(parentChannel.spaceId, message.threadChannelId);
    if (resolved) setChannels((current) => replaceChannel(current, resolved));
    return resolved;
  }

  async function openMessageThread(message: TimelineItem) {
    try {
      const threadChannel = await findMessageThreadChannel(s.selectedChannel, message);
      if (!threadChannel) return;
      const nextPath = channelAppPath(threadChannel, s.spaces);
      setView("messages");
      setSelectedChannelId(threadChannel.id);
      pushBrowserPath(nextPath);
      setBrowserPath(nextPath);
    } catch (err) { setHistoryError(userErrorMessage(err, "Couldn't open the thread")); }
  }

  async function changeMessageInSelectedChannel<T extends ChannelMessage>(
    message: TimelineItem,
    change: (accessToken: string, channelId: string, messageId: string, publish: (intent: FlowChange) => Promise<() => boolean>) => Promise<T>,
    options?: { readonly rethrow?: boolean; readonly afterMerge?: Promise<boolean> },
  ): Promise<T | undefined> {
    const targetChannelId = message.channelId || s.selectedChannel?.id;
    if (!ss.ssCanChangeMessage({
      hasToken: Boolean(s.token), hasTargetChannelId: Boolean(targetChannelId),
      hasMessageId: Boolean(message.messageId), isEvent: Boolean(message.isEvent),
      targetIsSelected: targetChannelId === s.selectedChannel?.id, canUseSelectedChannel: s.canUseSelectedChannel,
    }) || !s.token || !targetChannelId || !message.messageId) {
      if (options?.rethrow) throw new Error("Couldn't update the block because its conversation isn't ready yet");
      return undefined;
    }
    let saving: ReturnType<typeof s.historyBook.beginChange> | undefined;
    try {
      const updatedMessage = await change(s.token, targetChannelId, message.messageId, async intent => {
        saving = s.historyBook.beginChange({ ...intent, waitsForMerge: Boolean(options?.afterMerge) });
        if (options?.afterMerge && !await options.afterMerge) {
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
      else setHistoryError(userErrorMessage(err, "Couldn't update the block"));
      if (options?.rethrow) throw err;
      return undefined;
    }
  }

  async function toggleMessageReaction(message: TimelineItem, emoji: string) {
    await changeMessageInSelectedChannel(message, (accessToken, channelId, messageId) => reactToChannelMessage(accessToken, channelId, messageId, emoji));
  }

  async function editMessage(message: TimelineItem, body: string, options?: EditMessageOptions): Promise<LiveBlockOpeningReceipt | void> {
    const targetChannelId = message.channelId || s.selectedChannel?.id;
    const channel = (targetChannelId ? s.channelsRef.current.find((c) => c.id === targetChannelId) : undefined)
      ?? (s.selectedChannel?.id === targetChannelId ? s.selectedChannel : null);
    const committed = await changeMessageInSelectedChannel<ChannelMessageEditReceipt>(
      message,
      async (accessToken, channelId, messageId, publish) => {
        const previousHeld = s.historyBook.get(channelId)?.messages.find(entry => entry.messageId === messageId);
        const prior = s.historyBook.localChange(channelId, messageId);
        const existingAttachments = previousHeld?.attachments ?? (prior ? [] : message.attachments ?? []);
        const candidateNew = [...(prior?.addedFiles ?? []), ...(options?.attachments ?? [])];
        const keptIdx = ss.ssFilterNewEditAttachments(
          candidateNew.map((f) => ({ id: f.id, contentHash: f.contentHash })),
          existingAttachments.map((f) => ({ id: f.id, contentHash: f.contentHash })),
        );
        const newAttachments = keptIdx.map((idx) => candidateNew[idx]!);
        const allAttachments = [...existingAttachments, ...newAttachments];
        const allAttachmentIds = allAttachments.map((a) => a.id);
        const normalized = ss.ssShouldRunEditPictureNormalization(newAttachments.length, body)
          ? sentPictures({ body, selections: [] }, (ref) => {
              const resolved = ss.ssResolveEditAttachmentRef({ refStr: ref, attachmentIds: allAttachmentIds });
              if (resolved.kind === "preserve_index") return resolved.index;
              if (resolved.kind === "index") return channelMediaUrl(allAttachments[resolved.index]!) ?? resolved.index + 1;
              return undefined;
            })
          : { body };
        const plan = ss.ssPlanEditMessage({
          hasPrior: Boolean(prior), priorStatus: prior?.status ?? "", priorFailure: prior?.failure ?? "",
          priorBody: prior?.body ?? "", priorBaseBody: prior?.baseBody ?? "", hasPreviousHeld: Boolean(previousHeld),
          previousHeldBody: previousHeld?.body ?? "",
          previousHeldRecalledOrDeleted: Boolean(previousHeld?.recalledAt || previousHeld?.deletedAt),
          hasOptionBaseBody: options?.baseBody !== undefined, optionBaseBody: options?.baseBody ?? "",
          messageBody: message.body, normalizedBody: normalized.body,
          sameRecoveryOpIds: prior?.recoveryOpIds === options?.recoveryOpIds,
          attachmentsOnly: options?.attachmentsOnly === true, newAttachmentCount: newAttachments.length,
          hasChannel: Boolean(channel), hasUserId: Boolean(s.user?.id),
        });
        const baseBody = plan.hasBaseBody ? plan.baseBody : undefined;
        const commandId = (plan.reusePriorCommandId && prior?.commandId) || crypto.randomUUID();
        const current = plan.shouldPublish
          ? await publish({
              channelId, messageId, commandId, body: normalized.body, baseBody: baseBody ?? message.body,
              recoveryOpIds: options?.recoveryOpIds, ...(newAttachments.length ? { addedFiles: newAttachments } : {}),
            })
          : undefined;
        const seedMedia = (files?: readonly ChannelAttachment[]) => {
          if (plan.shouldSeedMedia && s.user?.id) {
            seedChannelAttachmentMedia({ channelId, viewerId: `user:${s.user.id}`, authenticated: true }, newAttachments, files);
          }
        };
        seedMedia(allAttachments);
        let resolvedAttachments = allAttachments;
        if (plan.shouldCommitAttachments && channel) {
          const committedRefs = await commitMessageAttachmentRefs({
            token: accessToken, messageId,
            visibilityScopeId: channelVisibilityScope({ mode: channel.mode, channelId: channel.id, spaceId: channel.spaceId }),
            attachments: messageAttachmentBindings(newAttachments),
          });
          await attachChannelMessageAttachments(accessToken, channelId, messageId, committedRefs);
          const reconciledMeta = ss.ssReconcileCommittedAttachments(
            newAttachments.map((item) => ({ id: item.id, contentHash: item.contentHash, hasVersion: item.version !== undefined, version: item.version ?? 0 })),
            committedRefs.map((entry) => ({ attachmentId: entry.attachmentId, contentHash: entry.contentHash })),
          );
          resolvedAttachments = [...existingAttachments, ...newAttachments.map((item, idx) => ({ ...item, id: reconciledMeta[idx]!.nextId, version: reconciledMeta[idx]!.nextVersion }))];
          seedMedia(resolvedAttachments);
        }
        if (plan.isAttachmentsOnly) {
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
        const mergedAttachments = updated.attachments && updated.attachments.length > 0
          ? updated.attachments
          : (resolvedAttachments.length > 0 ? resolvedAttachments : updated.attachments);
        const resolvedUpdated = mergedAttachments !== updated.attachments ? { ...updated, attachments: mergedAttachments } : updated;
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
        const previousHeld = s.historyBook.get(channelId)?.messages.find(entry => entry.messageId === messageId);
        const recalledAt = new Date().toISOString();
        const commandId = options?.commandId ?? crypto.randomUUID();
        const expectedEntityVersion = options?.expectedEntityVersion ?? previousHeld?.entityVersion;
        const current = await publish({
          channelId, messageId, body: "", baseBody: previousHeld?.body ?? message.body, recalledAt, commandId, expectedEntityVersion,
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
            const crdtErrMsg = err instanceof Error ? String(err) : "";
            const strippedMsg = crdtErrMsg.startsWith("Error: ") ? crdtErrMsg.slice(7) : crdtErrMsg;
            if (!ss.ssShouldFallbackRecallAfterCrdtError({ isError: err instanceof Error, errorMessage: strippedMsg })) throw err;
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
    const retryIds = collectDismissibleQuotaRetryIds(message);
    const plan = ss.ssPlanDismissProblemMessage({
      hasTargetChannelId: Boolean(targetChannelId), hasToken: Boolean(accessToken),
      targetIdCount: targetIds.length, retryIdCount: retryIds.length,
    });
    if (!plan.shouldRun || !targetChannelId || !accessToken) return;
    if (plan.cancelQuotaRetries) {
      await Promise.allSettled(retryIds.map((retryId) => xmatrixRawResponse(
        WEB_PROXY_ROUTES.channel_quota_retry(targetChannelId, retryId),
        { method: "POST", cache: "no-store", headers: { Authorization: `Bearer ${accessToken}`, "content-type": "application/json" }, body: JSON.stringify({ action: "cancel" }) },
      )));
    }
    try {
      for (const targetId of targetIds) {
        try { await recallChannelMessage(accessToken, targetChannelId, targetId, { permanent: true }); }
        catch (err) {
          if (!ss.ssIsDismissRecallTolerableError(err instanceof XMatrixApiError, err instanceof XMatrixApiError ? err.status : 0)) throw err;
        }
      }
      s.invalidateStaleChannelHistory(targetChannelId);
      setHistoryError(null);
    } catch (err) { setHistoryError(userErrorMessage(err, "Couldn't update the block")); }
  }

  useFlowAutoSync({
    historyCacheRevision: s.historyCacheRevision,
    token: s.token ?? null,
    selectedChannelId: s.selectedChannel?.id ?? null,
    getPendingChanges: (channelId) =>
      s.historyBook
        .messages(channelId)
        .map((row) => s.historyBook.localChange(channelId, row.messageId))
        .filter((change): change is NonNullable<typeof change> => Boolean(change)),
    getMessages: (channelId) => s.historyBook.messages(channelId),
    getLocalChange: (channelId, messageId) => s.historyBook.localChange(channelId, messageId),
    acknowledgeConverged: (change) => s.historyBook.discardChange(change),
    syncEdit: async (change, mergedBody, baseBody) => {
      const target = timeline.find((item) => item.channelId === change.channelId && item.messageId === change.messageId);
      if (!target) return;
      await editMessage(target, mergedBody, { baseBody, recoveryOpIds: change.recoveryOpIds });
    },
  });

  const desktopFullScreen = useDesktopFullScreen(s.desktopBridge);
  const desktopFrameClass = ss.ssComputeDesktopFrameClass(s.desktopContext?.platform || s.desktopBridge?.platform, desktopFullScreen);

  return {
    ...s,
    handleTimelineScrollPositionChange, handleTimelineScrollGesture, handleTimelineNearTop, handleTimelineLoadOlder,
    handleConsumePrefetchedOlder, handleTimelineReact, handleTimelineEdit, handleTimelineRecall,
    handleTimelineDismissProblem, handleTimelineUnsentAction, handleTimelineJumpToMessage, handleTimelineOpenThread,
    desktopFrameClass, handleTimelineRebornSender, handleTimelineQuestionnaireAnswer, handleTimelineOpenInternalAppLink,
    timeline, selectedThreadRootContext, openAgentTrace, closeAgentTrace, agentTraceHistoryTargetKey,
    loadOlderAgentTrace, localMentionContext, localWorkspaces, localManagedAgents, localSetupReady,
    localMachineName, nameLocalMachine, machines, refreshAgentPresetDiscoveries, checkDesktopUpdates,
    installDesktopUpdate, startDesktopDaemon, reconnectDesktopMachine, installDesktopCli, stopDesktopDaemon,
    restartDesktopDaemon, addLocalWorkspace, importDiscoveredWorkspace, importDiscoveredAgent, removeLocalWorkspace,
    revealLocalWorkspace, checkLocalRuntime, completeDesktopSetup, openLocalAgentDiscovery, changeAppView,
    openHarnessProfile, openHumanProfile, profileUserId, openAppsForSpace, backToMore, selectSpace,
    openMigratedSpacePages, openMobileChannelDetails, closeMobileChannelDetails, backToChannelList,
    navigateToChannel, copyChannelLink, startPageConversation, sendInConversation, openPage, closePage,
    openPageConversation, closePageConversation, updateSpaceMemberPermissions, updateSpacePreferredLanguage,
    renameSpace, deleteSpace, restoreSpace, openNewConversation, createNewConversation, activateCreatedConversation,
    sendNewConversationMessage, updateChannelVisibility, createSpace, startBlankSpace, createSpaceInviteCode,
    inviteSpaceMembers, updateSpaceMemberRole, removeSpaceMember, stopAgentInstance, interruptAgentInstance,
    rebornAgentInstance, handoffAgentInstance, openAgentCreate, openLocalManagedAgentEdit, renameChannel,
    saveAgentConfig, deleteAgent, sendChannelMessage,
  };
}
export type WorkspaceShellModel = ReturnType<typeof useWorkspaceShellActions>;
