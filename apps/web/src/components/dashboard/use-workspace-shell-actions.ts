"use client";
import { decodeHistoryRemoval, requireSnapshot } from "./channel-history-input";
import { collectDismissibleProblemMessageIds, collectDismissibleQuotaRetryIds } from "./agent-problem-rows";
import { TIMELINE_HEIGHT_PROBE_ATTRIBUTE } from "./timeline-send-rise";
import { useChannelReadCounts } from "./channel-read-counts";
import { announceCatalogChange } from "./channel-catalog-refresh";

import { useQueryClient } from "@tanstack/react-query";
import { appViewSelectionQuery, browserPageMetadata, channelVisibilityScope, crossChannelReplyRelay, decodeChannelSnapshot, isAppSelectionView, parseNaturalInstanceId, presenceInstanceId, type ChannelAttachment, type QuestionnaireState, type ProblemLocale, type SerializedChannel } from "@xmatrix/protocol";
import { formatHandoffError, stripInstanceOrdinalSuffix, type HandoffActionResult } from "./handoff-candidates";
import { commitMessageAttachmentRefs } from "@/lib/relay-v2/message-attachment-upload-client";
import { messageAttachmentBindings } from "./workspace-shell-message-model";

import { pageShellActions, parseInternalPageLink } from "./page-shell-actions";
import { pageApi } from "@/lib/pages/page-client";
import { openAppUpgradeWall } from "@/lib/app-client-compatibility";
import { useDesktopFullScreen } from "@/lib/desktop/use-desktop-full-screen";
import {
  desktopUpdaterNeedsManualReinstall,
  desktopUpdaterNeedsQuietProbe,
  usesDesktopUpdater,
  safeCheckDesktopUpdates,
} from "@/lib/desktop/updater-recovery";
import { reportDesktopDaemonFailure } from "@/lib/desktop-daemon-failure-report";
import { localSetupMachine, rejoinDesktopMachine } from "@/lib/desktop/rejoin-machine";
import { trackDesktopSessionSync } from "@/lib/desktop/session-exchange";
import { type DiscussionQuote } from "./selection-discussion";
import type { LiveBlockOpeningReceipt } from "./live-block-editor";
import { announceEmbedClearPageThread, announceEmbedOutboxAck, announceEmbedOutboxRegister, announceEmbedPageThread, announceEmbedReady, announceEmbedSpace, embedBrowserPage, isExtensionCompanion, subscribeEmbedOpen, subscribeEmbedStartConversation, type EmbedOutboxChannelCreate, type EmbedPendingMessage, type EmbedStartConversation } from "@/lib/extension-embed";
import { XMatrixApiError, xmatrixRawResponse } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { appAddressHref, appAddressOrigin } from "@/lib/app-address";
import { createConversation, plannedConversation, type ConversationRequest } from "./start-conversation";

import { isMessageSendDeadlineError } from "@/lib/relay-v2/message-send-deadline";
import { applyChannelOpenBundleToCaches } from "./channel-open-bundle-cache";
import { channelCatalogHeadSequence } from "./channel-history-warmup";
import { isSupersededPreviewTarget } from "./live-redex-index";
import { fetchChannelCatalogResolve } from "./channel-catalog-query";
import { useHumanProfileViewState } from "./use-human-profile-view-state";
import {
  commitReconciledOutgoing,
  createUnconfirmedSendReconciler,
  reconnectableUnconfirmedSends,
} from "./reconcile-unconfirmed-send";

import type {
  DesktopAgentPresetDiscovery,
  DesktopUpdateStatus,
  DesktopWorkspaceCandidate,
} from "@/lib/desktop/bridge";

import { flowFailure, rebaseFlowBody, type FlowChange } from "./flow-edit-memory";
import { earliestPositionCursor } from "./channel-history";
import { INITIAL_HISTORY_LIMIT, TIMELINE_BOTTOM_STICK_MS } from "./workspace-shell-constants";

import { createMobileChannelHistoryNavigation } from "./mobile-channel-history-navigation";
import { sendHumanChannelFocus } from "./send-human-channel-focus";
import { agentHarnessSelectionId } from "./agent-list-groups";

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
import { withBusyInstance } from "./agent-work-view";
import { sentPictures } from "./inline-attachments";
import { seedChannelAttachmentMedia } from "./message-attachment-media-store";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";

import {
  localMentionContextFromDaemon,
  parseAppMentions,
} from "@/components/dashboard/mention-complete";
import {
  channelKey,
  commitSent,
  insertMention,
  patchDraft,
} from "@/components/dashboard/composer-draft-algebra";
import { useAgentTraceHistorySync } from "@/components/dashboard/use-agent-trace-history-sync";
import {
  resolveAgentTraceTargetOwner,
} from "@/components/dashboard/agent-trace-target";
import {
  workspaceKey,
} from "@/components/dashboard/agent-workspaces";
import {
  absoluteChannelUrl,
  channelAppPath,
  channelTitle,
  parseInternalChannelLink,
  resolveChannelRouteKey,
  resolveSpaceRouteKey,
  spaceAppPath,
} from "@/components/dashboard/channel-links";
import { APP_CONNECTORS } from "@/lib/app-connectors";
import {
  AGENT_PRESETS,
  HUB_ROUTES,
  WEB_PROXY_ROUTES,
  agentLaunchExecutable,
  canonicalRegistrationHarness,
  formatChannelDocumentHash,
  resolveChannelSectionAddress,
  type AgentRegistrationDetails,
  type ChannelDocumentFragment,
  type ChannelOutlineResponse,
  type CollaboratorReconcileResponse,
} from "@xmatrix/protocol";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { checkLocalHarness } from "./space-agent-setup";
import { recordOnboardingStep } from "@/lib/onboarding-funnel";
import { mergeChannelOutlineEntries } from "./document-heading-outline-model";
import { createPersonalSpaceForStart } from "./workspace-admin-views";
import { appRouteInfo, clearBrowserHash } from "./workspace-shell-navigation";
import type {
  ChannelMessage,
  SerializedAgentInstance,
  ChannelSnapshot,
  SerializedSpace,
  SpaceMemberPermissions,
  SerializedWorkspace,
} from "@xmatrix/protocol";

import {
  createSpaceInviteCodeRequest,
  type SpaceInviteCodeOptions,
} from "@/components/dashboard/space-invite-codes";
import {
  AgentConfigForm,
  AgentTraceTarget,
  AppView,
  ChannelCreateMode,
  ChannelHistoryCacheEntry,
  ComposerSendSnapshot,
  DESKTOP_SETUP_VERSION,
  EVENT_LIMIT,
  LocalManagedAgent,
  OLDER_HISTORY_LIMIT,
  OutgoingMessage,
  SpaceInviteResult,
  SpaceInviteRole,
  SpaceMemberActionResult,
  TimelineItem,
  agentInstanceTargetAddress,
  agentPresetOrCustom,
  appLinkDocumentAddressFromHash,
  appLinkMessageIdFromHash,
  appViewPath,
  appendChannelMessageWithAttachments,
  claimOutgoingClientIdForEntry,
  appendOutgoingTimelineItems,
  buildLocalManagedAgents,
  buildMachineSummaries,
  buildTimeline,
  agentBusyTraceStaleActivity,
  canInviteToSpace,
  copyTextToClipboard,
  daemonStatusNeedsSessionSync,
  desktopDaemonNeedsFirstSession,
  defaultAgentName,
  parseConfigList,
  deleteWorkspace,
  desktopUpdateErrorStatus,
  earliestPositiveSequence,
  emptyAgentConfigForm,
  eventLabel,
  exchangeDesktopCliSession,
  fetchChannels,
  fetchEvents,
  fetchProjects,
  fetchSpaces,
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
  optimisticDesktopUpdateInstallStatus,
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
  followTimelineBottom,
  observeTimelineContentResize,
  restoreTimelineScrollTop,
  scrollTimelineToBottom,
  timelineStandsWhereLanded,
  sortProjects,
  threadChannelForMessage,
  timelineBelongsToChannel,
  attachChannelMessageAttachments,
  type ChannelMessageEditReceipt,
  updateChannelMessage,
  useStableCallback,
  viewLabels,
} from "./workspace-shell-modules";
import { MESSAGE_SEND_FAILED_FALLBACK, type UnsentMessageAction } from "./message-unsent-notice";
import { refreshSpaceAllowanceAfterRefusal } from "./space-allowance-notice";
import { sameValue, shareByKey } from "../../lib/same-value";
import { blockStreamNewMessages } from "./live-reply-rows";
import { useBlockStreamNewBlocks } from "./use-channel-live";
import { createSenderDirectory, useRealtimeChannelValue } from "./realtime-channels";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { registrationSpaceCommand } from "./registration-space-command";
import { errorFromResponse, xmatrixApiRequest, requireResponseOk, unexpectedResponse } from "@/lib/query/api-client";
import { describeError, UserFacingProblem, userErrorMessage } from "../../lib/user-facing-error";
import { confirmAccessForAdd } from "./agent-access";
import type { WorkspaceShellState } from "./use-workspace-shell-state";
import { spaceMemberCanCreate } from "./space-member-permissions";
import type { QuestionnaireAnswer } from "./questionnaire-card";
import { SCROLLING_MOVES_NO_ROWS, timelineScrollRest } from "./timeline-scroll-rest";
import {
  OLDER_HISTORY_FETCH_TIMEOUT_MS,
  olderHistoryQueryScopeKey,
  olderPageAdvancedCursor,
} from "./older-history-prefetch";
import { SentUploadFailed, settleSentUploads } from "./sent-upload";
import { getPrecomputedTimelineBase, hasRichMessageRowsToPrewarm } from "./timeline-precompute-cache";
import {
  promoteLocationHashJump,
  promoteLocationHashSectionJump,
  shouldHighlightMessageJump,
  type TimelineJumpTarget,
} from "./use-message-jump";


const EMPTY_REFERENCED_CHANNELS: ChannelSnapshot[] = [];
const EMPTY_TIMELINE_READ_COUNTS: Record<string, number> = {};

function snapshotChannelReadCounts(
  counts: WorkspaceShellState["channelReadCounts"],
): Record<string, number> {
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
      (targetId && candidate.metadata?.kind === "thread" && metadataString(candidate.metadata, "threadRootChannelId") === targetId)
      || Boolean(linkOriginIds?.has(candidate.id))
    ) {
      (matched ??= []).push(candidate);
    }
  }
  return matched ?? EMPTY_REFERENCED_CHANNELS;
}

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
  } = s;

  // One cache entry per history window, shared with the shell's own reads.
  const fetchChannelHistory = s.fetchChannelHistoryQuery;

  // Timeline pagination and message-jump pagination share this loader. Scoped
  // per channel + monotonic generation with an AbortController so switching
  // channels immediately cancels stale older-page waits.
  const olderHistoryInFlightChannelRef = useRef<string | null>(null);
  const olderHistoryAbortRef = useRef<AbortController | null>(null);
  const olderHistoryGenerationRef = useRef(0);
  useLayoutEffect(() => {
    const activeChannelId = s.selectedChannelId;
    // Run in `useLayoutEffect` so switching channels cancels any stale older-history
    // read BEFORE child `MessageTimeline` `useEffect` kicks off opening fill for
    // the newly selected channel.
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

  // Stable timeline handlers so MessageTimeline memo can skip when only draft-unrelated shell state churns.
  const handleTimelineScrollPositionChange = useStableCallback((pinned: boolean, scrollTop: number) => {
    if (!s.timelineActiveRef.current) return;
    /* A scroll event reports where the timeline is, not who moved it, and it
       arrives a frame after the scroll it reports. When the timeline stands
       exactly where its last landing at the newest message left it and that
       is no longer the end, the content grew in between: new messages came
       in, or a row finished laying out. The reader did not leave the tail. */
    if (!pinned && timelineStandsWhereLanded(s.timelineScrollRef.current, scrollTop)) return;
    if (s.pendingChannelScrollRef.current || Date.now() <= s.timelineBottomStickUntilRef.current) {
      // Programmatic bottom-landing ignores onScroll while it owns the tail.
      // A reader who has clearly left the tail (scrollbar, keyboard, trackpad
      // without a wheel target on the timeline) must still take ownership —
      // otherwise stick + ResizeObserver keep yanking them back down.
      if (pinned) return;
      s.timelineBottomStickUntilRef.current = 0;
      s.timelineBottomStickCleanupRef.current?.();
      s.pendingChannelScrollRef.current = null;
    } else if (!pinned) {
      // Drop a stale bottom-growth watcher once the reader leaves the tail,
      // even after the open-channel stick window has already expired.
      s.timelineBottomStickCleanupRef.current?.();
    }
    s.timelinePinnedToBottomRef.current = pinned;
    s.timelineScrollTopRef.current = scrollTop;
  });

  // Touching or wheeling the timeline hands the scroll position back to the
  // reader immediately, whatever the open-channel landing or jump is doing.
  const handleTimelineScrollGesture = useStableCallback(() => {
    if (!s.timelineScrollRef.current) return;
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
    // Older-history prepends are anchored by `reconcileUnderfilledTopSpacer` and
    // `readingAnchor` — cancel any cold-landing bottom-stick timer/observer so it
    // never slams `scrollTop = scrollHeight` mid-prepend and shifts visible lines.
    s.timelineBottomStickUntilRef.current = 0;
    s.timelineBottomStickCleanupRef.current?.();
    void loadOlderMessages();
  });

  const handleConsumePrefetchedOlder = useStableCallback((): boolean => {
    if (!s.selectedChannel || s.history.length === 0 || !s.hasOlderMessages) return false;
    const channelId = s.selectedChannel.id;
    const { olderCursor, contentRevision, stagedPage } = resolveOlderHistoryPrefetch(s.selectedChannel);
    if (stagedPage) {
      commitStagedOlderPage(channelId, olderCursor, stagedPage);
      return true;
    }
    if (olderCursor && olderHistoryPrefetcher.hasInFlight(channelId, olderCursor, contentRevision)) {
      void loadOlderMessages();
      return true;
    }
    return false;
  });

  // Follow-up evidence often carries an exact sequence. Prefer one bounded
  // seek into that neighborhood over many tail-to-head page walks when the
  // evidence is far behind the currently loaded window.
  const handleTimelineSeekForJump = useStableCallback((
    channelId: string,
    messageId: string,
    sequence: number,
    requestId: number,
  ) => {
    void seekHistoryForMessageJump(channelId, messageId, sequence, requestId);
  });

  const handleTimelineReact = useStableCallback((message: TimelineItem, emoji: string) => {
    void toggleMessageReaction(message, emoji);
  });

  type EditMessageOptions = {
    readonly afterMerge?: Promise<boolean>;
    baseBody?: string;
    attachments?: readonly ChannelAttachment[];
    attachmentsOnly?: boolean;
    recoveryOpIds?: readonly string[];
    fold?: import("@xmatrix/protocol").BlockFold | null;
  };

  const handleTimelineEdit = useStableCallback((
    message: TimelineItem,
    body: string,
    options?: EditMessageOptions,
  ) => editMessage(message, body, options));

  type RecallMessageOptions = {
    readonly afterMerge?: Promise<boolean>;
    readonly crdtFlushed?: boolean;
    readonly settled?: Promise<void>;
    readonly commandId?: string;
    readonly expectedEntityVersion?: number;
  };

  const handleTimelineRecall = useStableCallback((message: TimelineItem, options?: RecallMessageOptions) => {
    void recallMessage(message, options);
  });

  const handleTimelineDismissProblem = useStableCallback((message: TimelineItem) =>
    dismissProblemMessage(message),
  );

  const handleTimelineUnsentAction = useStableCallback((message: TimelineItem, action: UnsentMessageAction) => {
    if (message.localSave && message.channelId && message.messageId) {
      const change = s.historyBook.localChange(message.channelId, message.messageId);
      if (change?.status !== "failed" || (change.failure === "merge" && action !== "discard")) return;
      if (action === "discard") {
        s.historyBook.discardChange(change);
      } else if (change.recalledAt) {
        void recallMessage(message, { commandId: change.commandId, expectedEntityVersion: change.expectedEntityVersion });
      } else {
        void editMessage(message, message.body, {
          baseBody: change.baseBody,
          recoveryOpIds: change.recoveryOpIds,
        }).catch(() => undefined);
      }
      return;
    }
    resolveUnsentMessage(message, action);
  });

  /* Jumping to a message inside the open channel arms the same intent a
     cross-channel navigation does. */
  const handleTimelineJumpToMessage = useStableCallback((
    messageId: string,
    sequence?: number,
    actorKey?: string,
    target?: TimelineJumpTarget,
  ) => {
    const channelId = s.selectedChannelIdRef.current;
    if (!channelId || !messageId) return;
    queueMessageJump(channelId, messageId, sequence, actorKey, target);
  });

  const handleTimelineOpenThread = useStableCallback((message: TimelineItem) => {
    void openMessageThread(message);
  });

  const handleTimelineMentionSender = useStableCallback((message: TimelineItem) => {
    insertMentionIntoComposer(message.senderMention || message.author);
  });

  const handleTimelineComposeMention = useStableCallback((mention: string) => {
    insertMentionIntoComposer(mention);
  });

  const handlePrefillChannelCommand = useStableCallback((commandPrefix: string) => {
    prefillCommandIntoComposer(commandPrefix);
  });

  const handleTimelineRebornSender = useStableCallback((message: TimelineItem) => {
    void rebornMessageSender(message);
  });

  const handleTimelineQuestionnaireAnswer = useStableCallback((message: TimelineItem, answer: QuestionnaireAnswer) =>
    sendQuestionnaireAnswer(message, answer));

  const handleTimelineOpenInternalAppLink = useStableCallback((href: string) => openInternalAppLink(href));

  // A notification tapped in the app opens its conversation in the page that
  // is already here, rather than loading the app again. Over the channel list
  // it slides in as a tapped row does; Back goes to the channel list.
  useEffect(
    () => s.desktopBridge?.onOpenAppLink?.(handleTimelineOpenInternalAppLink),
    [handleTimelineOpenInternalAppLink, s.desktopBridge]
  );

  // The in-memory cache holds only this user's reads; it renders once the
  // selected Channel's rows are authorized. A copy per cache revision lets the
  // memos below see writes to the cache ref. The revision moves only for the
  // histories the open conversation shows; a Channel that turns out to be one
  // of them (a thread whose entity arrives after its first message) changes
  // the catalog, and the copy is taken again then.
  const renderableHistoryCache = useMemo(() => {
    if (!s.historyRenderAuthorized || !s.selectedChannelId || s.historyCacheRevision < 0 || !s.channels) {
      return new Map<string, ChannelHistoryCacheEntry>();
    }
    return new Map(s.historyBook.channelIds().map((id) => [id, s.historyBook.document(id)!]));
  }, [s.channels, s.historyBook, s.historyCacheRevision, s.historyRenderAuthorized, s.selectedChannelId]);

  const renderableOutgoingMessages = useMemo(() => {
    const authorizedById = new Map(s.renderableHistory.map((message) => [message.messageId, message]));
    // A row whose message is already in the history is that message: the Hub keeps a send's clientMessageId as
    // its messageId. However the two met (a history read that came before the row, a live event that missed it),
    // the conversation shows it once.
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

  // History and author identity build the rows. Live sender status subscribes
  // at the visible affordance, so activity never rebuilds Markdown models.
  // The list copy holds no Instances: rows read who each sender is from the
  // Channel's sender directory (name, registration, machine) as they are
  // built. The shell watches only one thing: an Instance that wrote a loaded
  // message arriving after the rows named it unknown. That string is empty
  // otherwise, so no Instance report re-renders the shell.
  const [senderDirectory] = useState(createSenderDirectory);
  const agentSenderIds = useMemo(() => [...new Set(s.renderableHistory.flatMap((message) =>
    message.from.kind === "agent" && message.from.instanceId ? [message.from.instanceId] : []))], [s.renderableHistory]);
  const selectedChannelId = s.selectedChannel?.id;
  const lateSenders = useRealtimeChannelValue(s.selectedChannel, useCallback((live) => !live || !selectedChannelId ? ""
    : agentSenderIds.filter((id) => live.presence?.instances.has(presenceInstanceId(id)) &&
      !senderDirectory.knows(selectedChannelId, id)).join("\n"), [agentSenderIds, selectedChannelId, senderDirectory]),
    s.realtimeChannels);
  const previousTimelineRef = useRef<readonly TimelineItem[]>([]);
  const previousTimelineChannelIdRef = useRef<string | undefined>(undefined);
  const timelineReferencedChannelsRef = useRef<ChannelSnapshot[]>(EMPTY_REFERENCED_CHANNELS);
  // `buildTimeline` only consults other Channels for child threads of the open
  // Flow and cross-Channel link/reply origins named in its loaded messages.
  // Scoping that slice with reference preservation keeps 500ms background
  // catalog promotes across 1,000 Flows from rebuilding the open timeline.
  const timelineReferencedChannels = useMemo(() => {
    const next = resolveReferencedChannelsForMessages(s.selectedChannel?.id, s.renderableHistory, s.channels);
    if (next.length === 0) {
      timelineReferencedChannelsRef.current = EMPTY_REFERENCED_CHANNELS;
      return EMPTY_REFERENCED_CHANNELS;
    }
    const prev = timelineReferencedChannelsRef.current;
    if (prev.length === next.length && prev.every((item, index) => item === next[index])) {
      return prev;
    }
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
        const rawRefs = resolveReferencedChannelsForMessages(cid, msgs, s.channelsRef.current);
        const refs = rawRefs.length === 0 ? EMPTY_REFERENCED_CHANNELS : rawRefs;
        const needsReads = msgs.some((m) => m.mentionReadStatuses?.length);
        const built = buildTimeline(
          msgs as ChannelMessage[],
          tlChannel,
          refs,
          prewarmStateRef.current.user,
          needsReads ? snapshotChannelReadCounts(prewarmStateRef.current.readCounts) : EMPTY_TIMELINE_READ_COUNTS,
          undefined,
          undefined,
          undefined,
          prewarmStateRef.current.spaceMembers,
        );
        const base = getPrecomputedTimelineBase(built);
        if (hasRichMessageRowsToPrewarm(base.restingRows)) {
          void import("./workspace-shell-rich-message")
            .then((m) => m.prewarmRichMessageBodies(base.restingRows, handleTimelineOpenInternalAppLink))
            .catch(() => undefined);
        }
      }
      if (prewarmQueueRef.current.size > 0 && typeof window !== "undefined") {
        prewarmTimerRef.current = window.setTimeout(drainOne, 0);
      }
    };
    prewarmHandlerRef.current = (cid, msgs) => {
      if (typeof window === "undefined" || msgs.length === 0) return;
      prewarmQueue.set(cid, msgs);
      if (!prewarmTimerRef.current) {
        prewarmTimerRef.current = window.setTimeout(drainOne, 0);
      }
    };
    return () => {
      prewarmHandlerRef.current = null;
      prewarmQueue.clear();
      if (prewarmTimerRef.current && typeof window !== "undefined") {
        window.clearTimeout(prewarmTimerRef.current);
        prewarmTimerRef.current = 0;
      }
    };
  }, [handleTimelineOpenInternalAppLink, s.channelsRef, s.prewarmTimelineHandlerRef, s.realtimeChannels, s.selectedChannelIdRef, senderDirectory]);
  // Unpersisted `block_stream_v1` rows change only when a block opens, commits, or aborts,
  // never on body deltas, so each streaming frame redraws only its own row.
  const blockStreamNew = useBlockStreamNewBlocks(s.channelLive.blockStream);
  // A thread also draws a parent message from the history book. For
  // ordinary Flows only loaded messages carrying receipts use read counts.
  const showsReadReceipts = useMemo(() =>
    Boolean(s.selectedChannel && isThreadChannel(s.selectedChannel)) ||
    s.renderableHistory.some((message) => message.mentionReadStatuses?.length),
  [s.renderableHistory, s.selectedChannel]);
  const timelineReadCounts = useChannelReadCounts(s.channelReadCounts, showsReadReceipts);
  const timeline = useMemo(
    () => {
      void lateSenders;
      const liveChannel = s.selectedChannel ? s.realtimeChannels.get(s.selectedChannel.id) : undefined;
      const timelineChannel = senderDirectory.read(s.selectedChannel, liveChannel);
      const provisional = s.historyRenderAuthorized
        ? blockStreamNewMessages(blockStreamNew, s.selectedChannel?.id, s.renderableHistory, liveChannel?.presence?.instances) : [];
      const provisionalRowIds = new Set(provisional.map((message) => message.messageId));
      const writingIds = new Set(
        blockStreamNew.filter((row) => row.writing && provisionalRowIds.has(row.blockId)).map((row) => row.blockId),
      );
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
      const hasChannelOutgoing = Boolean(
        openChannelId && renderableOutgoingMessages.some((item) => item.channelId === openChannelId),
      );
      if (!hasLocalEdits && writingIds.size === 0 && !hasChannelOutgoing) {
        if (previousTimelineChannelIdRef.current !== openChannelId) {
          previousTimelineChannelIdRef.current = openChannelId;
          previousTimelineRef.current = built;
          return built;
        }
        if (previousTimelineRef.current === built) return built;
        const sharedClean = previousTimelineRef.current.length === 0
          ? built
          : shareByKey(previousTimelineRef.current, built, (item) => item.id);
        previousTimelineRef.current = sharedClean;
        return sharedClean;
      }
      previousTimelineChannelIdRef.current = openChannelId;
      const shared = shareByKey(previousTimelineRef.current, appendOutgoingTimelineItems(
        built.map((item) => {
          if (!item.messageId || !item.channelId) return item;
          const local = s.historyBook.localChange(item.channelId, item.messageId);
          if (local) {
            const base = s.historyBook.messages(item.channelId).find(row => row.messageId === item.messageId);
            const conflict = local.status === "failed" && base && (local.failure === "conflict"
              || rebaseFlowBody(local, base.body).conflict);
            return {
              ...item, localSave: local.crdt && local.status === "saving" ? "flushing" as const : local.status,
              localFailure: local.failure, conflictingBody: conflict ? base.body : undefined,
            };
          }
          return writingIds.has(item.messageId) ? { ...item, writing: true as const } : item;
        }),
        renderableOutgoingMessages,
        openChannelId,
        s.user
      ), (item) => item.id);
      previousTimelineRef.current = shared;
      return shared;
    },
    [
      blockStreamNew, s.historyRenderAuthorized, s.historyBook,
      s.currentSpace?.members,
      timelineReadCounts,
      timelineReferencedChannels,
      renderableHistoryCache,
      renderableOutgoingMessages,
      senderDirectory,
      lateSenders,
      s.selectedChannel,
      s.realtimeChannels,
      s.renderableHistory,
      s.user, s.outboundPreviewByClientIdRef, s.outboundClientIdsByMessageIdRef,
    ]
  );

  // The root is rebuilt with every Channel change; while it says the same it
  // stays the message it was, as the timeline's own items do.
  const threadRootRef = useRef<TimelineItem | undefined>(undefined);
  const [threadSenderDirectory] = useState(createSenderDirectory);
  const selectedThreadRootContext = useMemo(() => {
    if (!s.selectedChannel || !isThreadChannel(s.selectedChannel)) return null;
    const parentChannelId = metadataString(s.selectedChannel.metadata, "threadRootChannelId");
    const rootMessageId = metadataString(s.selectedChannel.metadata, "threadRootMessageId");
    const rootCopyMessageId = metadataString(s.selectedChannel.metadata, "threadRootCopyMessageId");
    if (!parentChannelId || !rootMessageId) return null;
    // When the thread history already contains the root message (e.g. via Authority
    // channel-history injection), render it as the first timeline message
    // instead of duplicating it with a separate context row.
    if (
      renderableHistoryCache.get(s.selectedChannel.id)?.messages
        .some((item) => item.messageId === rootCopyMessageId || item.messageId === rootMessageId)
    ) {
      return null;
    }
    const parentCatalog = s.channels.find((item) => item.id === parentChannelId);
    const parentChannel = parentCatalog
      ? threadSenderDirectory.read(parentCatalog, s.realtimeChannels.get(parentChannelId)) ?? undefined : undefined;
    const rootMessage = renderableHistoryCache.get(parentChannelId)?.messages
      .find((item) => item.messageId === rootMessageId);
    if (!parentChannel || !rootMessage) return null;
    const rootTimeline = buildTimeline(
      [rootMessage],
      parentChannel,
      s.channels,
      s.user,
      timelineReadCounts,
      renderableHistoryCache,
      s.outboundClientIdsByMessageIdRef.current,
      s.outboundPreviewByClientIdRef.current,
      s.currentSpace?.members,
    );
    const message = rootTimeline[0];
    if (!message) return null;
    const held = threadRootRef.current;
    return { message: (threadRootRef.current = held && sameValue(held, message) ? held : message), channel: parentChannel };
  }, [
    threadSenderDirectory,
    s.realtimeChannels,
    s.currentSpace?.members,
    timelineReadCounts,
    s.channels,
    renderableHistoryCache,
    s.selectedChannel,
    s.user, s.outboundClientIdsByMessageIdRef, s.outboundPreviewByClientIdRef,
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
      // A reply can commit between the cold landing and its first retry.
      // Once the list has height probes, leave pinning to their post-measure
      // notification. Scrolling to the estimated height remounts old rows.
      if (s.timelineScrollRef.current?.querySelector(`[${TIMELINE_HEIGHT_PROBE_ATTRIBUTE}]`)) return;
      scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
    };

    // Only a cold landing needs retries. On live appends the height
    // probes report *after* Virtuoso replaces estimated row heights.
    // A wall clock deadline or an earlier frame can land on the estimate.
    let frame = 0;
    let timer = 0;
    if (opening) {
      frame = window.requestAnimationFrame(() => {
        scrollIfStillSticky();
        frame = window.requestAnimationFrame(scrollIfStillSticky);
      });
      timer = window.setTimeout(scrollIfStillSticky, 120);
    }

    // Two frames only cover rows that are already laid out. Attachments,
    // avatars and web fonts land later — on a phone routinely hundreds of
    // milliseconds later — and every one of them pushes the newest message
    // back off screen. A reader parked on the newest message stays there
    // through that growth; the watcher is dropped the moment they scroll away
    // by hand, leave the channel, or a jump takes the scroll position.
    s.timelineBottomStickCleanupRef.current?.();
    const stopObservingResize = observeTimelineContentResize(s.timelineScrollRef.current, () => {
      if (!stillHoldingBottom()) return;
      // While a conversation opens it lands; once it has, its end growing or
      // shrinking is drawn on its way (followTimelineBottom).
      if (Date.now() <= s.timelineBottomStickUntilRef.current) {
        scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
      } else {
        followTimelineBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
      }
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

  /* A cold document deep link (`#section:…`, `#doc:…`, or legacy `#message:…`)
     is an intent, not a landing. Promote it to a real jump request once its
     channel is selected so it gets the same paging/seek path as an in-app jump
     instead of silently failing whenever the target sits outside the first
     history page. */
  useEffect(() => {
    const channelId = s.selectedChannelId;
    if (!channelId) return;
    const liveHash = typeof window !== "undefined" ? window.location.hash : s.browserHash;
    const promoted = promoteLocationHashJump(
      channelId,
      liveHash,
      s.pendingMessageJumpRef.current,
    );
    if (promoted) {
      queueMessageJump(channelId, promoted.blockId, undefined, undefined, promoted.target);
      return;
    }
    const sectionTarget = promoteLocationHashSectionJump(
      channelId,
      liveHash,
      s.pendingMessageJumpRef.current,
    );
    if (!sectionTarget) return;

    // A tail cannot assign section occurrences. Use the same ordered outline
    // as Contents, including live edits made while the full index was loading.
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
    void queryClient
      .fetchQuery({
        queryKey: ["channel-outline", channelId],
        staleTime: 60_000,
        queryFn: ({ signal }) =>
          xmatrixHubRead<ChannelOutlineResponse>({
            hubPath: HUB_ROUTES.channel_outline(channelId),
            webUrl: WEB_PROXY_ROUTES.channel_outline(channelId),
            token: s.token ?? "",
            signal,
          }).then((result) => (Array.isArray(result?.entries) ? result.entries : [])),
      })
      .catch(() => [])
      .then((serverEntries) => {
        if (cancelled || s.selectedChannelIdRef.current !== channelId || window.location.hash !== liveHash
          || s.pendingMessageJumpRef.current) return;
        if (resolveSection(serverEntries)) return;
        clearBrowserHash();
        setBrowserHash("");
      });
    return () => {
      cancelled = true;
    };
  }, [queryClient, s.browserHash, s.hasOlderMessages, s.loadingHistory, s.pendingMessageJumpRef, queueMessageJump, s.selectedChannelId, s.selectedChannelIdRef, s.token, setBrowserHash]);

  useLayoutEffect(() => {
    const previousTimelineLength = s.previousTimelineLengthRef.current;
    s.previousTimelineLengthRef.current = timeline.length;
    if (!s.selectedChannelId) return;

    const pendingChannelScroll = s.pendingChannelScrollRef.current;
    const pendingMessageJump = s.pendingMessageJumpRef.current;
    const pendingJumpForChannel =
      pendingMessageJump && pendingMessageJump.channelId === s.selectedChannelId
        ? pendingMessageJump
        : null;
    // Prefer the armed in-app jump target; fall back to the live URL hash for
    // cold deep links that never went through navigateToChannel.
    const liveHash = typeof window !== "undefined" ? window.location.hash : s.browserHash;
    const liveDocAddress = appLinkDocumentAddressFromHash(liveHash);
    if (!pendingJumpForChannel && liveDocAddress?.kind === "section") {
      // Wait for the `#section:` resolver effect to turn the section slug into
      // a heading jump intent instead of scrolling to the bottom of the channel.
      return;
    }
    // A plain URL has no armed sidebar intent. Give an off-window edit the
    // same history seek, while explicit links and reader gestures keep control.
    const editId = s.openingJumpTarget?.messageId;
    const editSequence = s.openingJumpTarget?.sequence;
    if (pendingChannelScroll?.channelId === s.selectedChannelId && !liveDocAddress
      && s.openingJumpTarget?.editedAt && editId && editSequence && s.hasOlderMessages
      && pendingJumpForChannel?.messageId !== editId && !timeline.some(row => row.messageId === editId)) {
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
      (s.loadingWorkspace ||
        s.loadingHistory ||
        timeline.length === 0 ||
        !s.timelineScrollRef.current ||
        !timelineBelongsToChannel(timeline, s.selectedChannelId))
    ) {
      return;
    }
    if (!latestTimelineItemId) return;

    const lastTarget = s.lastTimelineScrollTargetRef.current;
    const channelChanged = lastTarget.channelId !== s.selectedChannelId;
    const tailChanged = channelChanged || lastTarget.itemId !== latestTimelineItemId;
    const timelineRehydrated = previousTimelineLength === 0 && timeline.length > 0;
    s.lastTimelineScrollTargetRef.current = {
      channelId: s.selectedChannelId,
      itemId: latestTimelineItemId,
    };

    const jumpTargetMessageId =
      pendingJumpForChannel?.messageId || appLinkMessageIdFromHash(jumpHash);
    // When opening a Flow via its sidebar preview and the previewed change is
    // already the visual tail row, let the ordinary opening path land cleanly
    // (preserving bottom-stick for late-arriving messages and mid-document open
    // redex anchors). Mid-document preview changes and same-channel re-clicks
    // still run the full jump and highlight path.
    const previewTargetRow = pendingJumpForChannel?.source === "preview"
      ? timeline.find((item) => item.messageId === pendingJumpForChannel.messageId || item.id === pendingJumpForChannel.messageId)
      : undefined;
    if (
      pendingJumpForChannel?.source === "preview"
      && pendingChannelScroll?.channelId === s.selectedChannelId
      && (
        // The opening surface already centers the changed line. A second
        // message-level jump would recenter the entire (possibly tall) row.
        s.timelineScrollRef.current?.hasAttribute("data-opening-edit")
        || isTimelineTailMessage(pendingJumpForChannel.messageId)
        || isSupersededPreviewTarget(previewTargetRow, timeline[timeline.length - 1])
      )
    ) {
      cancelMessageJump();
    } else {
    const jumpTargetKind =
      pendingJumpForChannel?.target
      ?? (liveDocAddress?.kind === "heading"
        ? { kind: "heading" as const, headingIndexInMessage: liveDocAddress.headingIndex }
        : undefined);
    const jumpOutcome = landMessageJump(jumpHash, jumpTargetMessageId, {
      target: jumpTargetKind,
      requestId: pendingJumpForChannel?.requestId,
      source: pendingJumpForChannel?.source,
    });
    // The timeline is still opening; it bumps the jump revision when the
    // landing can go on, so the jump stays armed without counting frames.
    if (jumpOutcome === "opening") return;
    if (jumpOutcome === "settling") {
      // The row is in the data but not yet placed. Keep the jump armed - and
      // keep the scroll - until the landing is observed.
      if (pendingJumpForChannel) settleMessageJump(pendingJumpForChannel.requestId);
      return;
    }
    if (jumpOutcome === "landed") {
      if (pendingChannelScroll?.channelId === s.selectedChannelId) {
        s.pendingChannelScrollRef.current = null;
      }
      if (
        !pendingJumpForChannel ||
        s.pendingMessageJumpRef.current?.requestId === pendingJumpForChannel.requestId
      ) {
        cancelMessageJump();
      }
      s.timelinePinnedToBottomRef.current = false;
      // The intent is consumed right here, so the highlight must outlive it —
      // hold the target row visible long enough for the reader to find it,
      // unless this is a document-heading TOC jump.
      if (
        jumpTargetMessageId
        && shouldHighlightMessageJump(pendingJumpForChannel)
        && jumpTargetKind?.kind !== "heading"
      ) {
        armMessageJumpHighlight(jumpTargetMessageId);
      }
      return;
    }

    // Follow-up evidence can be older than the initial history page. Pull
    // earlier pages (or seek by sequence) while the jump is armed so the
    // target can mount. Never fall through to scroll-to-bottom while armed.
    if (pendingJumpForChannel) {
      const targetIsLoaded = timeline.some(
        (item) => item.messageId === pendingJumpForChannel.messageId || item.id === pendingJumpForChannel.messageId
      );
      if (!targetIsLoaded) {
        const evidenceSequence = pendingJumpForChannel.sequence;
        const earliestLoaded = earliestPositiveSequence(s.history);
        const canSeekBySequence =
          typeof evidenceSequence === "number" &&
          evidenceSequence > 0 &&
          (pendingJumpForChannel.source === "preview" || earliestLoaded === undefined || evidenceSequence < earliestLoaded);
        const seekInFlight = pendingJumpForChannel.seekState === "in_flight";
        const seekAlreadyTried = pendingJumpForChannel.seekState === "attempted";
        if (canSeekBySequence && !seekAlreadyTried && !seekInFlight) {
          handleTimelineSeekForJump(
            pendingJumpForChannel.channelId,
            pendingJumpForChannel.messageId,
            evidenceSequence,
            pendingJumpForChannel.requestId,
          );
          return;
        }
        if (canSeekBySequence && seekInFlight) {
          // Seek already in flight for this jump request.
          return;
        }
        if (s.hasOlderMessages) {
          if (!s.olderLoading && !s.olderLoadFailed) handleTimelineLoadOlder();
          return;
        }
        // Keep waiting while the first page is still arriving or an older page
        // is in flight. Abandoning here made follow-ups look like a no-op when
        // the cache briefly claimed "no older messages".
        if (
          s.loadingHistory ||
          s.loadingWorkspace ||
          s.olderLoading ||
          s.historyRefreshInFlightRef.current ||
          timeline.length === 0
        ) {
          return;
        }

        // The channel history is exhausted and the snapshot points at a message
        // that is no longer available. Release the jump so ordinary timeline
        // scrolling is not permanently suppressed by a stale follow-up.
        cancelMessageJump();
        return;
      }

      // The target is in React state but its row has not mounted (or was filtered out).
      // Retry within the bounded settle window rather than hanging indefinitely.
      if (
        !s.loadingHistory &&
        !s.loadingWorkspace &&
        !s.olderLoading &&
        !s.historyRefreshInFlightRef.current
      ) {
        settleMessageJump(pendingJumpForChannel.requestId);
      }
      return;
    }
    }

    // Leave the selected row or the active question in view. A growing
    // reply below the editor must not pull the caret offscreen.
    if (s.timelineScrollRef.current?.matches("[data-opening-focus], [data-editor-above-replies]")) {
      s.pendingChannelScrollRef.current = null;
      s.timelinePinnedToBottomRef.current = false;
      s.timelineBottomStickUntilRef.current = 0;
      s.timelineBottomStickCleanupRef.current?.();
      return;
    }

    // Opening a channel owns the scroll position for a short window, not for a
    // single commit. A cold open paints in stages — cached tail first, then the
    // authority window — and the later stages keep the same newest message
    // while adding rows above it, so the tail-changed test alone never fires.
    // Blink hides this behind scroll anchoring; WebKit has none, which is why
    // the iOS app is where opening a channel lands short of the newest message.
    const channelOpenStillOwnsScroll = Date.now() <= s.timelineBottomStickUntilRef.current;

    if (pendingChannelScroll?.channelId === s.selectedChannelId) {
      scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
      s.timelinePinnedToBottomRef.current = true;
      s.pendingChannelScrollRef.current = null;
      s.timelineBottomStickUntilRef.current = Date.now() + TIMELINE_BOTTOM_STICK_MS;
      settleTimelineBottom(s.selectedChannelId, liveHash);
      return;
    }

    if (
      (tailChanged || timelineRehydrated || channelOpenStillOwnsScroll) &&
      s.timelinePinnedToBottomRef.current
    ) {
      // A new row in an already open Flow is a live append even when
      // it arrives within the previous landing's grace period. Never
      // renew that grace just because messages keep coming.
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
    armMessageJumpHighlight,
    queueMessageJump,
    s.openingJumpTarget?.editedAt,
    s.openingJumpTarget?.messageId,
    s.openingJumpTarget?.sequence,
    s.browserHash,
    cancelMessageJump,
    handleTimelineLoadOlder,
    handleTimelineSeekForJump,
    s.hasOlderMessages,
    s.history,
    isTimelineTailMessage,
    landMessageJump,
    latestTimelineItemId,
    settleMessageJump,
    s.loadingHistory,
    s.loadingWorkspace,
    s.messageJumpRevision,
    s.olderLoadFailed,
    s.olderLoading,
    s.selectedChannelId,
    settleTimelineBottom,
    s.timelineBottomStickCleanupRef,
    timeline,
    timeline.length, s.messagesEndRef, s.pendingMessageJumpRef, s.previousTimelineLengthRef, s.pendingChannelScrollRef, s.lastTimelineScrollTargetRef, s.timelinePinnedToBottomRef, s.timelineScrollRef, s.historyRefreshInFlightRef, s.timelineBottomStickUntilRef, s.timelineScrollTopRef,
  ]);



  const liveTraceActivity = useStableCallback((target: AgentTraceTarget) => {
    const channel = target.channelId ? s.realtimeChannels.get(target.channelId) : undefined;
    const instance = target.instanceId ? channel?.presence?.instances.get(presenceInstanceId(target.instanceId)) : undefined;
    if (instance) return agentBusyTraceStaleActivity({ agentId: target.id, channelId: target.channelId,
      events: s.agentStatusEvents, instance, name: target.name }) ||
      instance.activity || (instance.status === "busy" ? "Processing" : undefined);
    return target.instanceId ? "Instance is no longer live" : undefined;
  });

  const openAgentTrace = useCallback(
    (target: AgentTraceTarget) => {
      cancelAgentTraceHistoryBootstrap();
      setAgentTraceHistoryPanelState(null);
      setAgentTraceTarget(resolveAgentTraceTargetOwner({ ...target,
        activity: target.activity ?? liveTraceActivity(target),
      }, s.realtimeAgents.getSnapshot()));
    },
    [s.realtimeAgents, liveTraceActivity, cancelAgentTraceHistoryBootstrap, setAgentTraceHistoryPanelState, setAgentTraceTarget]
  );

  const closeAgentTrace = useCallback(() => {
    cancelAgentTraceHistoryBootstrap();
    setAgentTraceHistoryPanelState(null);
    setAgentTraceTarget(null);
  }, [cancelAgentTraceHistoryBootstrap, setAgentTraceHistoryPanelState, setAgentTraceTarget]);

  const { targetKey: agentTraceHistoryTargetKey, loadOlder: loadOlderAgentTrace } = useAgentTraceHistorySync({
    target: s.agentTraceTarget,
    token: s.token,
    revision: s.agentTraceHistoryBootstrapRevision,
    cancel: cancelAgentTraceHistoryBootstrap,
    syncRef: s.agentTraceHistoryBootstrapRef,
    setReplicas: s.setAgentTraceReplicas,
    setPanelState: setAgentTraceHistoryPanelState,
  });

  const daemonLocalMentionContext = useMemo(
    () => localMentionContextFromDaemon(s.machineDaemons, s.desktopContext),
    [s.desktopContext, s.machineDaemons]
  );

  const localMentionContext = daemonLocalMentionContext;

  const localWorkspaces = useMemo(
    () => localWorkspacesForDesktop(s.projects, s.desktopContext),
    [s.desktopContext, s.projects]
  );

  const registrationCatalog = useAgentRegistrationCatalog(s.currentSpaceId ?? "", s.token ?? "",
    Boolean(s.currentSpaceId && s.token));
  const localManagedAgents = useMemo(
    () => buildLocalManagedAgents(registrationCatalog.data?.registrations ?? [], s.desktopContext),
    [s.desktopContext, registrationCatalog.data]
  );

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
    void readLocalMachineName(s.desktopContext.machineId).then(name => {
      if (!cancelled) setLocalMachineName(name);
    }).catch(error => {
      if (!cancelled) setLocalActionError(userErrorMessage(error, "Couldn't read this machine's name"));
    });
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

  const localSetupReady =
    Boolean(s.user) &&
    Boolean(localMachineName) &&
    s.desktopDaemonStatus?.state === "running" &&
    localWorkspaces.length > 0 &&
    localManagedAgents.length > 0;

  const machines = useMemo(
    () => buildMachineSummaries(s.machineDaemons, s.projects, s.desktopContext),
    [s.desktopContext, s.machineDaemons, s.projects]
  );

  const refreshLocalDesktopState = useCallback(async () => {
    if (!s.desktopBridge) return;
    const setup = await s.desktopBridge.getSetupStatus?.().catch(() => null);
    if (setup) setDesktopSetupStatus(setup);
  }, [s.desktopBridge, setDesktopSetupStatus]);

  const refreshAgentPresetDiscoveries = useCallback(async () => {
    if (!s.desktopBridge?.discoverAgentPresets) return;
    setLoadingAgentPresetDiscoveries(true);
    setLocalActionError(null);
    try {
      const discoveries = await s.desktopBridge.discoverAgentPresets(AGENT_PRESETS);
      setAgentPresetDiscoveries(discoveries);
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
    () =>
      s.channels.reduce(
        (total, channel) => total + (channel.attention?.unreadAttentionCount || 0),
        0
      ),
    [s.channels]
  );

  const windowTitle = `${
    s.view === "messages" && s.selectedChannel
      ? `#${channelTitle(s.selectedChannel)}`
      : viewLabels[s.view]
  } - xMatrix`;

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

    const unsubscribe = s.desktopBridge.onNotificationReply(({ channelId, body }) => {
      const currentToken = s.accessTokenRef.current;
      const text = body;
      if (!currentToken || !channelId || !text.trim()) return;

      void fetch(WEB_PROXY_ROUTES.channel_messages(channelId), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${currentToken}`,
          "content-type": "application/json",
        },
        // A person typed it: it starts the Agents it summons, as the composer does.
        body: JSON.stringify({ body: text, launch: true }),
        cache: "no-store",
      })
        .then(async (res) => {
          if (!res.ok) return;
          const payload = (await res.json().catch(() => ({}))) as { message?: unknown };
          if (!isValidChannelMessage(payload.message)) return;
          mergeAndRememberChannelHistory(channelId, [payload.message]);
          markChannelReadToSequence(channelId, payload.message.sequence);
        })
        .catch(() => undefined);
    });

    return unsubscribe;
  }, [s.desktopBridge, fetch, markChannelReadToSequence, mergeAndRememberChannelHistory, s.accessTokenRef]);

  useEffect(() => {
    if (!s.desktopBridge) return;

    const knownIds = s.knownDesktopEventIdsRef.current;
    const nextIds = new Set(s.events.map((event) => event.id));
    const newEvents = s.events.filter((event) => !knownIds.has(event.id));
    s.knownDesktopEventIdsRef.current = nextIds;

    if (knownIds.size === 0 || newEvents.length === 0) return;
    if (!document.hidden && document.hasFocus()) return;

    const visibleEvents = newEvents.filter(
      (event) =>
        isNativeNotificationEvent(event) &&
        !nativeNotificationEventMessageIdWasHandled(event, s.nativeNotifiedMessageIdsRef.current) &&
        (event.type === "channel_mention" || event.channelId !== s.selectedChannelId)
    );
    if (visibleEvents.length === 0) return;

    const latest = visibleEvents[visibleEvents.length - 1];
    const latestChannel = latest.channelId
      ? s.channels.find((item) => item.id === latest.channelId)
      : undefined;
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
    // An App that can install its own CLI but finds none has never handed this
    // computer a session: the App's own sign-in did not reach it. Without that
    // session it cannot install the CLI, and nothing else asks for one.
    const firstSession = desktopDaemonNeedsFirstSession(s.desktopDaemonStatus, Boolean(desktopBridge?.installCli));
    if (
      !desktopBridge?.saveCliSession ||
      !desktopBridge.startDaemon ||
      !s.token ||
      !(firstSession || daemonStatusNeedsSessionSync(s.desktopDaemonStatus))
    ) {
      return;
    }

    if (s.desktopCliSessionSyncTokenRef.current === s.token) {
      return;
    }
    s.desktopCliSessionSyncTokenRef.current = s.token;

    let cancelled = false;
    const token = s.token;
    void trackDesktopSessionSync(
      () => exchangeDesktopCliSession(token).then((cliSession) => desktopBridge.saveCliSession?.(cliSession)),
      (err) => userErrorMessage(err, "Couldn't refresh the local daemon session") ?? "Couldn't refresh the local daemon session",
    )
      .then(async (saved) => {
        if (saved?.daemon === "owner-busy" || saved?.daemon === "restarting") {
          const context = await desktopBridge.getContext();
          if (!cancelled) setDesktopContext(context);
          return undefined;
        }
        // As after the App's own sign-in: installing names the machine itself.
        if (firstSession) return desktopBridge.startDaemon?.();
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
      })
      .then((status) => {
        if (!cancelled && status) setDesktopDaemonStatus(status);
      })
      .catch((nextError) => {
        if (cancelled) return;
        setDesktopDaemonStatus({
          state: "error",
          message: userErrorMessage(nextError, "Couldn't refresh the local daemon session") ?? "",
          updatedAt: new Date().toISOString(),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [s.desktopBridge, s.desktopDaemonStatus, s.token, setDesktopContext, s.desktopCliSessionSyncTokenRef, setDesktopDaemonStatus, readLocalMachineName]);

  const daemonFailure = s.desktopDaemonStatus?.state === "running" ? undefined : s.desktopDaemonStatus?.failure;
  useEffect(() => {
    if (daemonFailure && s.desktopContext) reportDesktopDaemonFailure(s.token, daemonFailure, s.desktopContext);
  }, [daemonFailure, s.desktopContext, s.token]);

  useEffect(() => {
    if (!s.desktopBridge) return;

    let cancelled = false;
    function refreshDesktopContext() {
      void s.desktopBridge?.getContext().then((context) => {
        if (!cancelled) setDesktopContext(context);
      }).catch(() => undefined);
    }

    refreshDesktopContext();
    void refreshLocalDesktopState();

    function enforceBrokenDesktopUpdaterWall(status: DesktopUpdateStatus | null | undefined) {
      if (!status || !usesDesktopUpdater(s.desktopBridge?.platform)) return;
      if (desktopUpdaterNeedsManualReinstall({ version: s.desktopBridge?.version, status })) {
        openAppUpgradeWall();
      }
    }

    void s.desktopBridge.getUpdateStatus?.().then((status) => {
      if (cancelled) return;
      setDesktopUpdateStatus(status);
      enforceBrokenDesktopUpdaterWall(status);
      if (
        usesDesktopUpdater(s.desktopBridge?.platform) &&
        desktopUpdaterNeedsQuietProbe({ version: s.desktopBridge?.version, status }) &&
        s.desktopBridge?.checkForUpdatesQuietly
      ) {
        void s.desktopBridge.checkForUpdatesQuietly().then((probed) => {
          if (cancelled || !probed) return;
          setDesktopUpdateStatus(probed);
          enforceBrokenDesktopUpdaterWall(probed);
        }).catch(() => undefined);
      }
    }).catch(() => undefined);

    void s.desktopBridge.getDaemonStatus?.().then((status) => {
      if (!cancelled) setDesktopDaemonStatus(status);
    }).catch(() => undefined);

    const unsubscribeUpdate = s.desktopBridge.onUpdateStatus?.((status) => {
      setDesktopUpdateStatus(status);
      enforceBrokenDesktopUpdaterWall(status);
    }) || (() => undefined);

    const unsubscribeDaemon = s.desktopBridge.onDaemonStatus?.((status) => {
      setDesktopDaemonStatus(status);
      if (status.state === "running") {
        refreshDesktopContext();
      }
    }) || (() => undefined);

    return () => {
      cancelled = true;
      unsubscribeUpdate();
      unsubscribeDaemon();
    };
  }, [s.desktopBridge, refreshLocalDesktopState, setDesktopDaemonStatus, setDesktopContext, setDesktopUpdateStatus]);

  async function checkDesktopUpdates() {
    if (!s.desktopBridge || s.checkingDesktopUpdates) return;

    const version = s.desktopContext?.version || s.desktopBridge.version || s.desktopUpdateStatus?.currentVersion;
    setCheckingDesktopUpdates(true);
    try {
      await safeCheckDesktopUpdates({
        bridge: s.desktopBridge,
        version,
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
      const status = await s.desktopBridge.installUpdate();
      setDesktopUpdateStatus(status);
    } catch (error) {
      setDesktopUpdateStatus((current) => desktopUpdateErrorStatus(current, error));
    }
  }

  /** Retry the desktop sign-in handoff if the local process never connected
   * as this user. Its process status alone cannot confirm the connection. */
  async function reconnectDesktopMachine(action: "connect" | "restart") {
    const bridge = s.desktopBridge;
    if (!bridge?.saveCliSession || !bridge.startDaemon || !s.token || !s.user || s.localActionBusy) return false;
    const start = action === "restart" ? bridge.restartDaemon : bridge.startDaemon;
    if (!start) return false;
    setLocalActionBusy("machine:connect");
    setLocalActionError(null);
    try {
      const session = await exchangeDesktopCliSession(s.token);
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
          await rejoinDesktopMachine(bridge, s.token, session.user.id, localId, () => {
            checkAccount();
            return true;
          })) return true;
      // Only the explicit busy-owner switch may replace another account.
      const switching = action === "restart" && contextBefore.sessionHandoff?.userId === session.user.id &&
        contextBefore.sessionHandoff.daemon === "owner-busy";
      const payload = switching ? { ...session, forceReplaceOwner: true } : session;
      const saved = await bridge.saveCliSession(payload);
      const context = await bridge.getContext();
      checkAccount();
      setDesktopContext(context);
      if (saved.daemon === "owner-busy") {
        return false;
      }
      const machineId = context.machineId;
      if (!saved.ok || !machineId || (saved.machineId && saved.machineId !== machineId)) {
        throw new UserFacingProblem("Update xMatrix to connect this computer.");
      }
      const name = await readLocalMachineName(machineId);
      checkAccount();
      if (name) {
        setLocalMachineName(name);
      } else {
        // An older CLI saved the login but stopped before notifying its daemon.
        // Only name the Machine returned by that import. Never use a cached id.
        const hostname = context.hostname?.trim() || context.hostName?.trim();
        if (!hostname || saved.machineId !== machineId) {
          throw new UserFacingProblem("Update xMatrix to finish setting up this machine.");
        }
        await saveLocalMachineName(machineId, hostname);
        checkAccount();
        const retry = await bridge.saveCliSession(payload);
        if (!retry.ok || retry.machineId !== machineId) throw new UserFacingProblem("The computer changed. Try again.");
      }
      const current = await bridge.getContext();
      checkAccount();
      if (current.machineId !== machineId) throw new UserFacingProblem("The computer changed. Try again.");
      if (saved.daemon !== "restarting") {
        setDesktopDaemonStatus(await start());
      }
      return true;
    } catch (error) {
      setLocalActionError(userErrorMessage(error, "Couldn't refresh the local daemon session"));
      return false;
    } finally {
      setLocalActionBusy(null);
    }
  }

  async function startDesktopDaemon() {
    if (!s.desktopBridge?.startDaemon) return;
    if (!localMachineName) { setLocalActionError("Name this machine before starting the daemon."); return; }

    const status = await s.desktopBridge.startDaemon();
    setDesktopDaemonStatus(status);
  }

  /**
   * Installs the CLI from the App's bundled seed. Shells without a seed (or
   * older shells without this bridge method) fall back to the docs page.
   */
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
      if (result.reason === "no-seed") {
        await s.desktopBridge.openCliInstall();
      }
      setDesktopDaemonStatus({
        state: "missing",
        message: result.message,
        updatedAt: new Date().toISOString(),
      });
      return;
    }
    // The daemon-status subscription refreshes the desktop context once the
    // adopted daemon reports running.
    const status = await s.desktopBridge.getDaemonStatus?.();
    if (status) setDesktopDaemonStatus(status);
  }

  async function stopDesktopDaemon() {
    if (!s.desktopBridge?.stopDaemon) return;

    const status = await s.desktopBridge.stopDaemon();
    setDesktopDaemonStatus(status);
  }

  async function restartDesktopDaemon() {
    if (!s.desktopBridge?.restartDaemon) return;
    if (!localMachineName) { setLocalActionError("Name this machine before starting the daemon."); return; }

    const status = await s.desktopBridge.restartDaemon();
    setDesktopDaemonStatus(status);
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
    setLocalActionBusy("workspace:add");
    setLocalActionError(null);
    try {
      const candidate = await s.desktopBridge.chooseWorkspaceDirectory();
      if (!candidate) return;
      const workspace = await registerWorkspace(s.token, candidate);
      setProjects((current) => sortProjects(replaceWorkspace(current, workspace)));
    } catch (err) {
      setLocalActionError(userErrorMessage(err, "Couldn't add local directory"));
    } finally {
      setLocalActionBusy(null);
    }
  }

  async function importDiscoveredWorkspace(candidate: DesktopWorkspaceCandidate) {
    if (!s.token || s.localActionBusy) return;
    setLocalActionBusy(`workspace:import:${candidate.canonicalCwd}`);
    setLocalActionError(null);
    try {
      const workspace = await registerWorkspace(s.token, candidate);
      setProjects((current) => sortProjects(replaceWorkspace(current, workspace)));
    } catch (err) {
      setLocalActionError(userErrorMessage(err, "Couldn't import workspace"));
    } finally {
      setLocalActionBusy(null);
    }
  }

  async function importDiscoveredAgent(discovery: DesktopAgentPresetDiscovery) {
    if (!s.token || s.localActionBusy) return;
    const preset = agentPresetOrCustom(discovery.presetId);
    const form: AgentConfigForm = {
      ...emptyAgentConfigForm(),
      spaceId: s.currentSpaceId || "",
      presetId: preset.id,
      name: defaultAgentName(preset),
      runtime: preset.runtime || discovery.runtime,
      argsText: preset.defaultArgs.join("\n"),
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
    } catch (err) {
      setLocalActionError(userErrorMessage(err, "Couldn't remove local directory"));
    } finally {
      setLocalActionBusy(null);
    }
  }

  async function revealLocalWorkspace(workspace: SerializedWorkspace) {
    if (!s.desktopBridge?.revealPath) return;
    setLocalActionError(null);
    const ok = await s.desktopBridge.revealPath(workspace.canonicalCwd);
    if (!ok) setLocalActionError("Could not reveal the local directory path on this machine.");
  }

  async function checkLocalRuntime(runtime: string) {
    if (!s.desktopBridge || s.localActionBusy || s.loadingAgentPresetDiscoveries) return;
    setLocalActionBusy(`runtime:${runtime}`);
    setLocalActionError(null);
    setRuntimeCheck(null);
    try {
      const result = await checkLocalHarness(s.desktopBridge, runtime);
      if ("presetId" in result) {
        setAgentPresetDiscoveries(rows => rows.some(row => row.presetId === result.presetId)
          ? rows.map(row => row.presetId === result.presetId ? result : row) : [...rows, result]);
        setRuntimeCheck({ presetId: result.presetId });
      } else {
        setRuntimeCheck(result);
      }
    } catch {
      setLocalActionError("The desktop app could not complete the check. Try scanning again.");
    } finally {
      setLocalActionBusy(null);
    }
  }

  async function completeDesktopSetup() {
    if (!s.desktopBridge?.saveSetupStatus || !localSetupReady) return;
    setLocalActionBusy("setup:complete");
    setLocalActionError(null);
    try {
      const status = await s.desktopBridge.saveSetupStatus({
        setupVersion: DESKTOP_SETUP_VERSION,
        completedAt: new Date().toISOString(),
      });
      setDesktopSetupStatus(status);
    } catch (err) {
      setLocalActionError(userErrorMessage(err, "Couldn't save setup status"));
    } finally {
      setLocalActionBusy(null);
    }
  }

  function openLocalAgentDiscovery() {
    setView("local");
    const nextPath = appViewPath(s.selectedChannel, "local", s.currentSpaceId, s.spaces);
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
    void refreshAgentPresetDiscoveries();
  }

  /** Open a destination, on one of its own selections when one is named. */
  function changeAppView(nextView: AppView, selection?: string, extra?: Readonly<Record<string, string>>) {
    const keepSelectedChannel = nextView === "messages" && s.view === "messages" && !s.selectedPageId;
    // Desktop unifies Flow and Memory in one Workspace destination on the wood rail, so
    // switching to a tool view (Agents, Apps, Team, Settings) and returning preserves the
    // open Memory page. Mobile tab switches still reset to the tab root.
    const keepSelectedPage = !s.isMobileViewportRef.current && nextView !== "messages";
    setView(nextView);
    if (!keepSelectedPage) {
      s.setSelectedPageId(null);
    }
    if (!keepSelectedChannel) {
      setSelectedChannelId(null);
      setMobileChannelDetailsOpen(false);
    }
    const viewPath = appViewPath(keepSelectedChannel ? s.selectedChannel : null, nextView, s.currentSpaceId, s.spaces);
    const nextPath = selection && isAppSelectionView(nextView)
      ? `${viewPath}?${appViewSelectionQuery(nextView, selection, extra)}` : viewPath;
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
  }

  /** Opens this harness's profile and asks its editor to take the caret. */
  function openHarnessProfile(harness: string) {
    changeAppView("agents", agentHarnessSelectionId(harness), { edit: "profile" });
  }

  /** `userId` omitted means the viewer's own profile — the rail avatar's case. */
  function openHumanProfile(userId?: string, spaceId?: string) {
    setProfileUserId(userId && userId !== s.user?.id ? userId : null);
    if (!spaceId || spaceId === s.currentSpaceId) {
      changeAppView("profile");
      return;
    }
    // The profile reads the current Space's roster, so a member of another
    // Space has to land there before the view opens.
    setPendingExplicitSpaceId(spaceId);
    setWorkingSpaceId(spaceId);
    setView("profile");
    setSelectedChannelId(null);
    setMobileChannelDetailsOpen(false);
    const nextPath = appViewPath(null, "profile", spaceId, s.spaces);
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
    /* Switching workspace lands on its channels, not a summary page, with
       none of them opened for the reader: they pick one from the list. */
    s.fastChannelSwitchStore.cancel();
    setPendingExplicitSpaceId(spaceId);
    setWorkingSpaceId(spaceId);
    setView("messages");
    setSelectedChannelId(null);
    const nextPath = `${spaceAppPath(spaceId, s.spaces)}/channels`;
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
    // Refresh the target Space's page tree, cached page bodies (for updates), and page links immediately.
    void queryClient.invalidateQueries({
      queryKey: xmatrixQueryKeys.domain({ userId }, "page-tree", [space.id]),
      refetchType: "all",
    });
    void queryClient.invalidateQueries({
      queryKey: xmatrixQueryKeys.domain({ userId }, "page-document", [space.id]),
      refetchType: "all",
    });
    void queryClient.invalidateQueries({
      queryKey: xmatrixQueryKeys.domain({ userId }, "page-links", [space.id]),
      refetchType: "all",
    });
    const nextPath = `${spaceAppPath(space.id, nextSpaces)}/pages`;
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

  const {
    openMobileChannelDetails,
    closeMobileChannelDetails,
    backToChannelList,
  } = createMobileChannelHistoryNavigation({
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
    const resolvedAddress: ChannelDocumentFragment | undefined =
      documentAddress ?? (messageId ? { kind: "block", blockId: messageId } : undefined);
    const hasDocumentTarget = Boolean(resolvedAddress);
    const includeUrlHash = options?.includeUrlHash ?? true;
    if (s.composingConversation) {
      setComposingConversation(false);
    }
    // Row events are deduplicated when the navigation is requested. A
    // pending request resuming after catalog resolution is the original
    // press, even if the Hub answered within the double-click interval.
    // Focus stamps the incoming history refs before send(), while the route
    // still shows the old screen. Decide whether to push before that stamp.
    const changingChannel = s.selectedChannelIdRef.current !== channelId;
    if (changingChannel) {
      s.noteChannelSwitchIntent(channelId);
    }
    const navigationSpaces = channelInState ? s.spaces : s.spacesRef.current;

    const nextHash = resolvedAddress && includeUrlHash ? formatChannelDocumentHash(resolvedAddress) : "";
    const nextPath = `${channelAppPath(channel, navigationSpaces)}${nextHash}`;
    const commitNavigation = () => {
      sendHumanChannelFocus({
        channelId,
        socket: s.relaySocketRef.current,
        connected: s.relayPushConnectedRef.current,
        selectedChannelIdRef: s.selectedChannelIdRef,
        historyChannelIdRef: s.historyChannelIdRef,
        lastHumanFocusRequestRef: s.lastHumanFocusRequestRef,
        channelLive: s.channelLive,
        historyBook: s.historyBook,
        getAuthoritativeHistoryHead: s.getAuthoritativeHistoryHead,
      });
      const hasImmediateHistory = Boolean(
        s.mobileListFixture?.history[channelId] || s.historyBook.has(channelId)
      );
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
      if (!hasDocumentTarget && !s.isMobileViewportRef.current) {
        const existingDraft = composerDraftAtom.read(channelKey(channelId));
        if (
          existingDraft.text.length > 0 ||
          existingDraft.attachments.length > 0 ||
          existingDraft.replyTarget !== null ||
          existingDraft.discussionQuote !== null
        ) {
          composerDraftAtom.focusChannel(channelKey(channelId));
        }
      }
      // No eager mark-read here: the timeline reports rendered rows through
      // handleTimelineMessageExposed once the navigation lands, so the cursor
      // only clears for messages the user actually got on screen.
      // Push the address without remounting the workspace.
      pushBrowserPath(nextPath, {});
      setBrowserPath(nextPath);
      if (nextHash) setBrowserHash(nextHash);
      // The phone transition flushes this commit synchronously. The
      // preview target must participate in that same opening decision,
      // before the timeline consumes its pending bottom landing.
      if (resolvedAddress?.kind === "heading") {
        queueMessageJump(channelId, resolvedAddress.blockId, sequence, undefined, {
          kind: "heading",
          headingIndexInMessage: resolvedAddress.headingIndex,
        });
      } else if (resolvedAddress?.kind === "block") {
        const channelHead = channelCatalogHeadSequence(channel);
        const stalePreviewTarget =
          !includeUrlHash
          && resolvedAddress.blockId !== channel.lastMessage?.messageId
          && typeof sequence === "number"
          && typeof channelHead === "number"
          && sequence < channelHead;
        if (stalePreviewTarget) {
          cancelMessageJump();
        } else {
          // Arm a distinct jump intent every time — including when the channel is
          // already open. Clearing browserHash after the first landing would
          // otherwise make a second follow-up click a no-op.
          queueMessageJump(
            channelId,
            resolvedAddress.blockId,
            sequence,
            undefined,
            undefined,
            includeUrlHash ? "explicit" : "preview",
          );
        }
      } else if (resolvedAddress?.kind === "section") {
        // Let the section-hash resolver effect match the outline and arm a heading jump.
        s.pendingMessageJumpRef.current = null;
        s.pendingChannelScrollRef.current = null;
      } else {
        cancelMessageJump();
      }
    };
    if (changingChannel) {
      const existingTargetDraft = !hasDocumentTarget && !s.isMobileViewportRef.current
        ? composerDraftAtom.read(channelKey(channelId))
        : null;
      const hasExistingTargetDraft = Boolean(
        existingTargetDraft
        && (
          existingTargetDraft.text.length > 0
          || existingTargetDraft.attachments.length > 0
          || existingTargetDraft.replyTarget !== null
          || existingTargetDraft.discussionQuote !== null
        ),
      );
      const nextRouteSpaceIdForSwitch = resolveSpaceRouteKey(navigationSpaces, appRouteInfo(nextPath).spaceKey);
      const isCleanPreviewBlockTarget = !hasDocumentTarget || (!includeUrlHash && resolvedAddress?.kind === "block");
      const canStageFastFrame0Switch = Boolean(
        channelInState
        && !s.isMobileViewportRef.current
        && !s.mobileListFixture
        && !isExtensionCompanion()
        && s.viewRef.current === "messages"
        && !s.composingConversation
        && s.selectedPageId === null
        && channel.spaceId === s.currentSpaceId
        && nextRouteSpaceIdForSwitch === channel.spaceId
        && isCleanPreviewBlockTarget
        && !nextHash
        && !hasExistingTargetDraft
        && !isThreadChannel(channel)
        && !(s.selectedChannel && isThreadChannel(s.selectedChannel))
        && !s.historyBook.hasLocalChanges(channelId),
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
        const targetMatchesTail =
          (!hasDocumentTarget || (resolvedAddress?.kind === "block" && resolvedAddress.blockId === tailMsgId))
          && (!effectiveTargetId || effectiveTargetId === tailMsgId);
        if (prepared && targetMatchesTail) {
          if (prewarmTimerRef.current && typeof window !== "undefined") {
            window.clearTimeout(prewarmTimerRef.current);
            prewarmTimerRef.current = 0;
          }
          s.selectedChannelIdRef.current = channelId;
          const liveCh = s.realtimeChannels.get(channelId) ?? channelInState!;
          const timelineChannel = senderDirectory.read(channelInState!, liveCh);
          const rawReferencedChannels = resolveReferencedChannelsForMessages(
            channelId,
            prepared.heldWindow.messages,
            s.channelsRef.current,
          );
          const referencedChannels = rawReferencedChannels.length === 0 ? EMPTY_REFERENCED_CHANNELS : rawReferencedChannels;
          const needsReads = prepared.heldWindow.messages.some((m) => m.mentionReadStatuses?.length);
          const previewTimeline = buildTimeline(
            prepared.heldWindow.messages,
            timelineChannel,
            referencedChannels,
            s.user,
            needsReads ? snapshotChannelReadCounts(s.channelReadCounts) : EMPTY_TIMELINE_READ_COUNTS,
            undefined,
            undefined,
            undefined,
            s.currentSpace?.members,
          );
          s.fastChannelSwitchStore.stage(
            {
              channel: channelInState!,
              timeline: previewTimeline,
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

  // The same create intent is reused by the opening message if its receipt is lost.
  const retryChannelCreateRef = useRef(new Map<string, (token: string) => Promise<ChannelSnapshot>>());
  // Tracks in-flight conversation creation keys for extension background outbox registration.
  const pendingEmbedChannelCreateRef = useRef<Map<string, EmbedOutboxChannelCreate>>(new Map());
  const isPermanentOutboxRefusal = (err: unknown): boolean => (
    err instanceof XMatrixApiError
    && err.status >= 400
    && err.status < 500
    && ![401, 408, 429].includes(err.status)
  );

  /**
   * Shows a new conversation at once and creates it meanwhile, as a Google Docs
   * comment appears as it is clicked: its id is the one the Hub will give it.
   * Its history, its focus and the messages sent to it wait for `created`.
   * A lost receipt leaves the draft and its create intent available for retry.
   */
  async function beginConversation(
    request: ConversationRequest,
    options?: { requestKey?: string },
  ):
    Promise<{ channel: ChannelSnapshot; created: Promise<ChannelSnapshot> }> {
    const token = s.token;
    const userId = s.user?.id;
    if (!token || !userId) throw new UserFacingProblem("Sign in again to start a conversation");
    const requestKey = options?.requestKey || crypto.randomUUID();
    const channel = await plannedConversation({ ...request, userId, requestKey });
    // The store publishes synchronously, and channelsRef follows each publication.
    const show = (next: (current: ChannelSnapshot[]) => ChannelSnapshot[]) => setChannels(next);
    const releaseCreatingChannel = () => {
      s.setCreatingChannelIds((current) => {
        const next = new Set(current);
        next.delete(channel.id);
        return next;
      });
    };
    if (isExtensionCompanion()) {
      pendingEmbedChannelCreateRef.current.set(channel.id, {
        requestKey,
        spaceId: request.spaceId,
        memberName: request.memberName,
        mode: request.mode,
        ...("name" in request
          ? { name: request.name, metadata: request.metadata }
          : { body: request.body, ...(request.metadata ? { metadata: request.metadata } : {}) }),
      });
    }
    show((current) => current.some((item) => item.id === channel.id)
      ? current
      : replaceChannel(current, channel));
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
          // The owning catalog also says the rejected create does not exist.
          // Clear this tab's unconfirmed placeholder without emitting a deletion.
          retryChannelCreateRef.current.delete(channel.id);
          pendingEmbedChannelCreateRef.current.delete(channel.id);
          show((current) => current.filter((item) => item.id !== channel.id));
          if (s.selectedChannelIdRef.current === channel.id) setSelectedChannelId(null);
          releaseCreatingChannel();
        }
        throw error;
      }).then((committed) => {
        // A create receipt confirms existence. History could already have arrived
        // if the create was recovered, so only seed an actually empty Channel.
        if (committed.historyHeadSequence === 0 && !s.historyBook.has(committed.id)) {
          s.historyBook.merge(committed.id, [], false);
          recordHistoryTailBase(committed.id);
          applyChannelOpenBundleToCaches(queryClient, userId, {
            channelId: committed.id,
            spaceId: committed.spaceId,
            evaluationTraces: [],
            pendingCrossSpaceReads: [],
            connectorActionRequests: [],
            outline: { entries: [] },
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
    const created = createOrRecover(token);
    return { channel, created };
  }

  /** A message sent as the composer sends it: shown at once, and kept to send again if it fails. */
  const sendInConversation = async (channel: ChannelSnapshot, body: string) =>
    deliverOutgoingMessage(channel, { body, attachments: [], appMentions: parseAppMentions(body, APP_CONNECTORS) });

  const { openPage, closePage, startPageConversation, openPageConversation,
    closePageConversation } = pageShellActions({
    token: s.token, user: s.user, view: s.view, beginConversation, selectedPageId: s.selectedPageId, selectedChannelId: s.selectedChannelId, currentSpaceId: s.currentSpaceId, spaces: s.spaces, setView,
    setSelectedPageId: s.setSelectedPageId, setSelectedChannelId, setBrowserPath, setBrowserHash,
    setWorkingSpaceId, setPendingExplicitSpaceId,
    focusComposer: (channelId: string) => composerDraftAtom.focusChannel(channelKey(channelId)),
    seedComposer,
    jumpToMessage: queueMessageJump,
    runMobileScreenTransition: s.runMobileScreenTransition,
    deliver: sendInConversation,
  });

  function seedQuote(conversationId: string, quote: DiscussionQuote) {
    composerDraftAtom.updateChannel(
      channelKey(conversationId),
      (draft) => patchDraft(draft, { discussionQuote: quote }),
      { persist: "none" },
    );
  }

  /** A new conversation's composer, ready before it opens with the passage it discusses. */
  function seedComposer(conversationId: string, seed: { quote?: DiscussionQuote }) {
    if (seed.quote) seedQuote(conversationId, seed.quote);
  }

  // 0ms optimistic conversation starts queued if auth/space finishes hydrating a moment later.
  const pendingEmbedStartRef = useRef<EmbedStartConversation | null>(null);
  // Raw user-typed text per pending send so 404 recovery restores only what they typed.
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
      const { channel, created } = await beginConversation(
        embedRequest,
        start.requestKey ? { requestKey: start.requestKey } : undefined,
      );
      announceEmbedPageThread({
        path: `/app/${channel.spaceId}/channels/${channel.id}`,
        title: channel.name || start.title || "",
        href: start.href ?? "",
        recordRecent: true,
      });
      created.then((committed) => {
        announceEmbedPageThread({
          path: `/app/${committed.spaceId}/channels/${committed.id}`,
          title: committed.name || start.title || "",
          href: start.href ?? "",
          recordRecent: true,
        });
      }).catch((err: unknown) => {
        if (start.clientMessageId && isPermanentOutboxRefusal(err)) {
          announceEmbedOutboxAck(start.clientMessageId);
        }
        announceEmbedClearPageThread({
          draft: start.rawQuestion || start.body,
          error: userErrorMessage(err, "Couldn't start the conversation") ?? undefined,
        });
      });
      await sendNewConversationMessage(channel, {
        body: start.body,
        attachments: [],
        ...(start.launch === false ? { launch: false } : {}),
        invocationSelections: start.invocationSelections,
      }, start.clientMessageId ? { clientMessageId: start.clientMessageId } : undefined);
      composerDraftAtom.focusChannel(channelKey(channel.id));
    } catch (err) {
      if (start.clientMessageId && isPermanentOutboxRefusal(err)) {
        announceEmbedOutboxAck(start.clientMessageId);
      }
      announceEmbedClearPageThread({
        draft: start.rawQuestion || start.body,
        error: userErrorMessage(err, "Couldn't start the conversation") ?? undefined,
      });
    }
  });

  useEffect(() => { announceEmbedReady(); }, []);
  useEffect(() => subscribeEmbedStartConversation((start) => void handleEmbedStartConversation(start)), [handleEmbedStartConversation]);
  useEffect(() => {
    const queued = pendingEmbedStartRef.current;
    if (!queued) return;
    if (!s.token || !s.user || !(queued.spaceId || s.currentSpaceId)) return;
    pendingEmbedStartRef.current = null;
    void handleEmbedStartConversation(queued);
  }, [s.token, s.user, s.currentSpaceId, handleEmbedStartConversation]);

  // The side panel asks its on-page questions in the Space shown here.
  const shownSpaceId = s.currentSpace?.id;
  const shownSpaceName = s.currentSpace?.name;
  useEffect(() => {
    if (shownSpaceId && shownSpaceName) announceEmbedSpace({ id: shownSpaceId, name: shownSpaceName });
  }, [shownSpaceId, shownSpaceName]);

  const handleEmbedOpen = useStableCallback((path: string, channel?: SerializedChannel, pending?: EmbedPendingMessage) => {
    if (path === "/app/new" || path === "/app") {
      openNewConversation();
      return true;
    }
    // A conversation the extension just started may be past the window of the catalog this app lists.
    if (channel && !s.realtimeChannels.get(channel.id)) {
      const opened = decodeChannelSnapshot(channel);
      setChannels((current) => (current.some((item) => item.id === opened.id) ? current : [opened, ...current]));
    }
    const shown = openInternalAppLink(new URL(path, appAddressOrigin()).toString());
    const channelId = path.split("#")[0]?.split("/channels/")[1];
    if (pending && channelId) showExtensionPendingMessage(decodeURIComponent(channelId), pending);
    return shown;
  });

  /**
   * The question the extension is sending to the conversation it just opened (asked in the box on a page), shown
   * at once as this app's own sending row (Daniel 2026-11-24: the wait felt long). The extension sends it; this
   * app does not. The Hub's message, arriving live or found in the history, takes the row's place by its
   * clientMessageId or content, as for any send; one that never lands turns "Not sent", and "Send again" sends it
   * under the same id, which the Hub appends at most once.
   */
  function showExtensionPendingMessage(channelId: string, pending: EmbedPendingMessage) {
    const { clientMessageId, body, metadata } = pending;
    if (s.outgoingMessagesRef.current.some((item) => item.clientMessageId === clientMessageId)) return;
    if ([...s.outboundClientIdsByMessageIdRef.current.values()].includes(clientMessageId)) return;
    if (s.historyBook.get(channelId)?.messages.some((message) => message.messageId === clientMessageId)) return;
    const outgoing: OutgoingMessage = { clientMessageId, channelId, body, attachments: [],
      appMentions: parseAppMentions(body, APP_CONNECTORS), ...(metadata ? { metadata } : {}),
      sentAt: new Date().toISOString(), status: "pending" };
    setOutgoingMessages((current) => [...current, outgoing]);
    void reconcileUnconfirmedSend(channelId, clientMessageId);
    setTimeout(() => {
      setOutgoingMessages((current) => current.map((item) => item.clientMessageId === clientMessageId && item.status === "pending"
        ? { ...item, status: "failed", error: "The question did not reach xMatrix" } : item));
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

  async function openInternalShortPageLink(publicId: string, hash: string | undefined, fallbackHref: string): Promise<void> {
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
      const readerUrl = new URL(`/p/${encodeURIComponent(publicId)}${hash ?? ""}`, appAddressOrigin()).toString();
      window.open(readerUrl, "_blank", "noopener,noreferrer");
    } catch (error) {
      if (error instanceof XMatrixApiError && error.status === 404) {
        setHistoryError("This page does not exist or you do not have access to it.");
        return;
      }
      setHistoryError(userErrorMessage(error, "Couldn't open this page link"));
    }
  }

  async function openInternalChannelLink(link: {
    spaceKey: string | null;
    channelKey: string;
    publicId?: string;
    documentAddress?: ChannelDocumentFragment;
    messageId?: string;
  }, fallbackHref?: string): Promise<void> {
    const currentSpaces = s.spacesRef.current;
    const currentChannels = s.channelsRef.current;
    const currentSpaceId = resolveSpaceRouteKey(currentSpaces, link.spaceKey);
    const lookupKey = link.publicId || link.channelKey;
    const currentChannel = resolveChannelRouteKey(currentChannels, lookupKey, currentSpaceId);
    if (currentChannel) {
      setHistoryError(null);
      navigateToChannel(currentChannel.id, link.messageId, undefined, link.documentAddress);
      return;
    }

    if (!s.token) {
      if (fallbackHref && link.publicId) {
        window.open(fallbackHref, "_blank", "noopener,noreferrer");
        return;
      }
      setHistoryError("Sign in to open this channel link.");
      return;
    }

    try {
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
        setSpaces(s.spacesRef.current);
        setHistoryError(null);
        navigateToChannel(found.id, link.messageId, undefined, link.documentAddress);
      };

      const openResolvedChannel = (resolvedChannel: ChannelSnapshot) => {
        setChannels((current) => replaceChannel(current, resolvedChannel));
        setHistoryError(null);
        navigateToChannel(resolvedChannel.id, link.messageId, undefined, link.documentAddress);
      };

      if (link.publicId) {
        const { target } = await pageApi.resolveShare("channel", link.publicId, s.token);
        if (target.audience !== "member") {
          const hash = link.documentAddress ? formatChannelDocumentHash(link.documentAddress) : "";
          const readerUrl = new URL(`/f/${encodeURIComponent(link.publicId)}${hash}`, appAddressOrigin()).toString();
          window.open(readerUrl, "_blank", "noopener,noreferrer");
          return;
        }
        s.preloadChannelHistory(target.targetId);
        const resolved = await fetchChannelCatalogResolve({
          token: s.token,
          spaceId: target.spaceId,
          channelIds: [target.targetId],
          includeParticipants: true,
        }).catch(() => null);
        const resolvedChannel = resolved?.channels.find((ch) => ch.id === target.targetId) ?? null;
        if (resolvedChannel) {
          openResolvedChannel(resolvedChannel);
          return;
        }
        const [nextChannels, nextSpaces] = await Promise.all([
          fetchChannels(s.token),
          fetchSpaces(s.token),
        ]);
        commitRefreshedCatalogTarget(nextChannels, nextSpaces, nextChannels.find((ch) => ch.id === target.targetId) ?? null);
        return;
      }

      // Fast path: when the target Space is already known, resolve ONLY the
      // single linked Channel via POST /api/channels/resolve (and preload its
      // history in parallel if the key is a UUID) instead of fetching every
      // Channel across every Space via the legacy unpaged endpoint.
      if (currentSpaceId) {
        const isExactChannelId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(link.channelKey);
        if (isExactChannelId) {
          s.preloadChannelHistory(link.channelKey);
        }
        const resolved = await fetchChannelCatalogResolve({
          token: s.token,
          spaceId: currentSpaceId,
          channelIds: isExactChannelId ? [link.channelKey] : [],
          ...(isExactChannelId ? {} : { routeToken: link.channelKey }),
          includeParticipants: true,
        }).catch(() => null);
        const resolvedChannel = resolved
          ? resolveChannelRouteKey(resolved.channels, link.channelKey, currentSpaceId)
          : null;
        if (resolvedChannel) {
          openResolvedChannel(resolvedChannel);
          return;
        }
      }
      const [nextChannels, nextSpaces] = await Promise.all([
        fetchChannels(s.token),
        fetchSpaces(s.token),
      ]);
      const nextSpaceId = resolveSpaceRouteKey(nextSpaces, link.spaceKey);
      commitRefreshedCatalogTarget(nextChannels, nextSpaces, resolveChannelRouteKey(nextChannels, link.channelKey, nextSpaceId));
    } catch (error) {
      if (error instanceof XMatrixApiError && error.status === 404) {
        setHistoryError("This channel does not exist or you do not have access to it.");
        return;
      }
      setHistoryError(userErrorMessage(error, "Couldn't open this channel link"));
    }
  }

  /**
   * Sends one request through the Web proxy as the signed-in Human and reads
   * its JSON answer, which `complete` must accept. Fails with the Hub's error,
   * or with `failure` when it gives none.
   */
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

  /** Sends one Space change; the Hub answers with the Space as it now stands. */
  async function requestSpaceChange(
    url: string,
    request: { method: "POST" | "PATCH" | "DELETE"; body?: unknown },
  ): Promise<SerializedSpace> {
    const { space } = await requestHub<{ space?: SerializedSpace }>(
      url, request, (payload) => Boolean(payload.space),
    );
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
      // Keep the earlier key during the read-side migration.
      metadata.preferredLanguage = language;
    } else {
      delete metadata.locale;
      delete metadata.preferredLanguage;
    }
    const updated = await requestSpaceChange(WEB_PROXY_ROUTES.space(spaceId), {
      method: "PATCH",
      body: { metadata },
    });
    setSpaces((current) => replaceSpace(current, updated));
  }

  async function updateSpaceMemberPermissions(
    spaceId: string,
    patch: Partial<SpaceMemberPermissions>,
  ): Promise<void> {
    if (!s.token) throw new UserFacingProblem("Sign in before updating Space member permissions");
    const space = await requestSpaceChange(WEB_PROXY_ROUTES.space_member_permissions(spaceId), {
      method: "PATCH",
      body: patch,
    });
    setSpaces((current) => replaceSpace(current, space));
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
      const space = await requestSpaceChange(WEB_PROXY_ROUTES.space(spaceId), {
        method: "PATCH",
        body: { name: nextName },
      });
      setSpaces((current) => replaceSpace(current, space));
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

  /* Deletion only schedules the purge; the owner can restore the Space until
     the returned time, from the Team view's list of deleted Spaces. */
  async function deleteSpace(spaceId: string): Promise<{ purgeAfter: string }> {
    if (!s.token) throw new UserFacingProblem("Sign in before deleting a Space");
    const { deletion } = await requestHub<{ deletion?: { purgeAfter?: unknown } }>(
      WEB_PROXY_ROUTES.space(spaceId),
      { method: "DELETE" },
      (payload) => typeof payload.deletion?.purgeAfter === "string",
    );
    const purgeAfter = deletion!.purgeAfter as string;
    const remaining = s.spaces.filter((space) => space.id !== spaceId);
    setSpaces(remaining);
    if (s.currentSpaceId === spaceId) {
      const next = remaining[0] || null;
      const nextPath = appViewPath(null, s.view, next?.id ?? null, remaining);
      pushBrowserPath(nextPath);
      setBrowserPath(nextPath);
    }
    return { purgeAfter };
  }

  async function restoreSpace(spaceId: string): Promise<void> {
    if (!s.token) throw new UserFacingProblem("Sign in before restoring a Space");
    const res = await fetch(WEB_PROXY_ROUTES.space_restore(spaceId), {
      method: "POST",
      headers: { Authorization: `Bearer ${s.token}` },
      cache: "no-store",
    });
    await requireResponseOk(res);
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
        fetchChannels(s.token),
        fetchEvents(s.token, EVENT_LIMIT),
        fetchSpaces(s.token),
        fetchProjects(s.token),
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

  /** + or Ctrl/⌘+N: an empty conversation whose first message creates it. */
  function openNewConversation() {
    setComposingConversation(true);
    setView("messages");
  }

  /**
   * The conversation a first message starts. It opens with that message pending
   * at once; if it could not be made, `failed` hears why.
   */
  async function createNewConversation(
    body: string,
    mode: "open" | "closed",
    failed?: (error: unknown) => void,
    customName?: string,
    standbyCollaborator?: import("@xmatrix/protocol").ChannelStandbyCollaboratorHint,
  ) {
    if (!s.token || !s.user || !s.currentSpaceId) throw new UserFacingProblem("Choose a Space first");
    const explicitName = customName?.trim() || "";
    const extraMeta: Record<string, unknown> = {
      ...(isExtensionCompanion() ? { createdBy: "chrome-extension" } : {}),
      ...(standbyCollaborator ? { standbyCollaborator } : {}),
    };
    const hasExtraMeta = Object.keys(extraMeta).length > 0;
    const { channel, created } = await beginConversation({
      spaceId: s.currentSpaceId,
      memberName: s.user.name || s.user.email || "Human",
      mode,
      ...(explicitName
        ? { name: explicitName, metadata: extraMeta }
        : { body, ...(hasExtraMeta ? { metadata: extraMeta } : {}) }),
    });
    created.catch((error: unknown) => {
      if (!retryChannelCreateRef.current.has(channel.id)) failed?.(error);
    });
    return channel;
  }

  function activateCreatedConversation(channel: ChannelSnapshot) {
    setChannels((current) => current.some((item) => item.id === channel.id)
      ? current
      : replaceChannel(current, channel));
    setComposingConversation(false);
    setPendingExplicitSpaceId(channel.spaceId);
    setWorkingSpaceId(channel.spaceId);
    setSelectedChannelId(channel.id);
    setView("messages");
    const nextPath = channelAppPath(channel, s.spaces);
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
  }

  /* The conversation opens as soon as it exists and its first message shows
     there as pending, as any send does; the shell's own send reads the
     selected conversation from React state, which has not settled in the tick
     after a create, so the message is delivered to the created channel.
     When `deferChannelSwitch` is set (live pause auto-commit), keep the draft
     editor mounted while creation and append finish so the caller can hand
     focus straight into the confirmed block's edit mode with zero lost typing. */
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
    if (!options?.deferChannelSwitch) {
      activateCreatedConversation(channel);
    }
    return deliverOutgoingMessage(channel, {
      body: snapshot.body,
      attachments: snapshot.attachments,
      uploads: snapshot.uploads,
      invocationSelections: snapshot.invocationSelections,
      ...(snapshot.launch === false ? { launch: false } : {}),
      appMentions: parseAppMentions(snapshot.body, APP_CONNECTORS),
    }, undefined, {
      ...(options?.clientMessageId ? { clientMessageId: options.clientMessageId } : {}),
      ...(options?.silentPending ? { silentPending: true } : {}),
      ...(options?.onFailure ? { onFailure: options.onFailure } : {}),
    });
  }


  async function updateChannelVisibility(
    channel: ChannelSnapshot,
    mode: ChannelCreateMode
  ) {
    if (!s.token || s.updatingChannelVisibilityId || channel.mode === mode) return;

    setUpdatingChannelVisibilityId(channel.id);
    try {
      const res = await fetch(WEB_PROXY_ROUTES.channel(channel.id), {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${s.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ mode }),
        cache: "no-store",
      });
      const payload = (await res.json().catch(() => ({}))) as {
        channel?: ChannelSnapshot;
        message?: unknown;
      };
      if (!res.ok) {
        if (isValidChannelMessage(payload.message)) {
          mergeAndRememberChannelHistory(channel.id, [payload.message]);
          if (s.selectedChannelIdRef.current === channel.id) {
            queueChannelTimelineScroll(channel.id);
          }
          markChannelReadToSequence(channel.id, payload.message.sequence);
        }
        return;
      }
      if (!payload.channel) return;

      setChannels((current) => replaceChannel(current, payload.channel!));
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
    const nextSpaces = replaceSpace(s.spaces, space);
    setPendingExplicitSpaceId(space.id);
    setWorkingSpaceId(space.id);
    setView("messages");
    setSelectedChannelId(null);
    const nextPath = `${spaceAppPath(space.id, nextSpaces)}/channels`;
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
    setBrowserHash("");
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
        headers: {
          Authorization: `Bearer ${s.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ name }),
        cache: "no-store",
      });
      await requireResponseOk(res);

      const payload = (await res.json()) as { space?: SerializedSpace };
      if (payload.space) {
        adoptCreatedSpace(payload.space, options?.select);
      }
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
      if (created) {
        adoptCreatedSpace(created, true);
      } else {
        setSpaceCreateError({ text: "Enter a workspace name to create a new Space." });
      }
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

  async function inviteSpaceMembers(
    spaceId: string,
    emails: string[]
  ): Promise<SpaceInviteResult> {
    if (!s.token) throw new UserFacingProblem("Sign in before inviting members");
    if (!s.user) throw new UserFacingProblem("Sign in before inviting members");
    const space = s.spaces.find((item) => item.id === spaceId);
    if (!space || !canInviteToSpace(space, s.user.id)) {
      throw new UserFacingProblem("Only workspace owners and admins can invite members");
    }
    return requestHub<SpaceInviteResult>(WEB_PROXY_ROUTES.space_invite_emails(spaceId), {
      method: "POST",
      body: {
        emails,
        role: "member",
        workspaceName: space?.name,
      },
    });
  }

  /** A Space member the signed-in Human may manage; the owner never is, for the `ownerRefusal` reason. */
  function administeredMember(spaceId: string, memberUserId: string, ownerRefusal: string) {
    if (!s.token) throw new UserFacingProblem("Sign in before managing members");
    if (!s.user) throw new UserFacingProblem("Sign in before managing members");
    const space = s.spaces.find((item) => item.id === spaceId);
    if (!space || !canInviteToSpace(space, s.user.id)) {
      throw new UserFacingProblem("Only workspace owners and admins can manage members");
    }
    const member = space.members.find((item) => item.userId === memberUserId);
    if (!member) throw new UserFacingProblem("Member not found");
    if (member.role === "owner") throw new UserFacingProblem(ownerRefusal);
    return member;
  }

  async function updateSpaceMemberRole(
    spaceId: string,
    memberUserId: string,
    role: SpaceInviteRole
  ): Promise<SpaceMemberActionResult> {
    const member = administeredMember(spaceId, memberUserId, "The owner role cannot be changed");
    const updated = await requestSpaceChange(WEB_PROXY_ROUTES.space_members(spaceId), {
      method: "POST",
      body: {
        userId: member.userId,
        email: member.email,
        name: member.name,
        role,
      },
    });
    setSpaces((current) => replaceSpace(current, updated));
    return { space: updated };
  }

  async function removeSpaceMember(
    spaceId: string,
    memberUserId: string
  ): Promise<SpaceMemberActionResult> {
    administeredMember(spaceId, memberUserId, "The owner cannot be removed");
    const updated = await requestSpaceChange(WEB_PROXY_ROUTES.space_member(spaceId, memberUserId), {
      method: "DELETE",
    });
    setSpaces((current) => replaceSpace(current, updated));
    return { space: updated };
  }

  const reconcileUnconfirmedSend = createUnconfirmedSendReconciler({
    delaysMs: [1_500, 4_000, 10_000],
    probeDeadlineMs: 10_000,
    currentToken: () => s.accessTokenRef.current ?? s.token ?? null,
    isStillOutstanding: (id) =>
      s.outgoingMessagesRef.current.some((item) => item.clientMessageId === id),
    fetchPage: (probeToken, channelId, signal) =>
      fetchChannelHistory(probeToken, channelId, { limit: 30, signal }),
    commitCommitted: (committed: ChannelMessage, channelId) =>
      commitReconciledOutgoing({
        committed,
        outgoing: s.outgoingMessagesRef.current,
        claim: (entry, outgoing) =>
          claimOutgoingClientIdForEntry(
            entry,
            outgoing as OutgoingMessage[],
            s.outboundClientIdsByMessageIdRef.current,
            s.outboundPreviewByClientIdRef.current,
          ),
        merge: (entry) => mergeAndRememberChannelHistory(channelId, [entry]),
        remove: (claimed) =>
          setOutgoingMessages((current) =>
            current.filter((item) => item.clientMessageId !== claimed)
          ),
      }),
  });

  s.reconcileUnconfirmedOnReconnectRef.current = () => {
    for (const { outgoing } of reconnectableUnconfirmedSends(
      s.outgoingMessagesRef.current,
      s.channelsRef.current,
    )) {
      void reconcileUnconfirmedSend(outgoing.channelId, outgoing.clientMessageId);
    }
  };

  async function refreshSelectedHistory() {
    if (!s.selectedChannel || !s.token) return;
    const channelId = s.selectedChannel.id;
    // A history refresh replaces or supplements the current data window; it
    // is not a navigation or a newly sent message. Requesting a tail landing
    // here races the refreshed rows and pulls a reader away from the message
    // they were reading on both the desktop and mobile surfaces.
    if (s.historyBook.messages(channelId).length === 0) setLoadingHistory(true);
    try {
      const onlinePage = await fetchChannelHistory(s.token, channelId, {
        limit: INITIAL_HISTORY_LIMIT,
      });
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
    if (!s.token || !s.selectedChannel || s.selectedChannel.id !== channelId) {
      return;
    }
    const pendingJump = s.pendingMessageJumpRef.current;
    if (
      !pendingJump ||
      pendingJump.requestId !== requestId ||
      pendingJump.channelId !== channelId ||
      pendingJump.messageId !== messageId
    ) {
      return;
    }

    const seekSignal = beginMessageJumpSeek(requestId);
    if (!seekSignal) return;
    const readStillCurrent = (): boolean =>
      !seekSignal.aborted &&
      s.selectedChannelIdRef.current === channelId &&
      s.pendingMessageJumpRef.current?.requestId === requestId;

    try {
      // beforeSequence is exclusive: S+1 returns a page that can include S.
      const seekPage = await fetchChannelHistory(s.token, channelId, {
        limit: OLDER_HISTORY_LIMIT,
        beforeSequence: sequence + 1,
        signal: seekSignal,
      });
      const seekMessages = seekPage.messages;
      const nextHasOlderMessages = seekPage.hasMore;
      if (!readStillCurrent()) return;
      if (seekMessages.length === 0) {
        // Seek found nothing; fall back to ordinary older pagination on the
        // next layout pass when hasOlderMessages is still true.
        return;
      }

      mergeAndRememberChannelHistory(
        channelId,
        seekMessages,
        // Preserve any already-known older flag when merging into a live tail.
        Boolean(s.historyBook.get(channelId)?.hasOlderMessages) || nextHasOlderMessages,
        true, undefined, seekPage.contentRevision,
      );
      setHistoryError(null);
    } catch {
      // Leave the jump armed (unless aborted by leaving channel); layout effect may page older or wait.
    } finally {
      finishMessageJumpSeek(requestId);
      // An empty or interrupted seek must wake the position-page fallback.
      if (s.pendingMessageJumpRef.current?.requestId === requestId) bumpMessageJumpRevision();
    }
  }

  function commitStagedOlderPage(
    channelId: string,
    olderCursor: Parameters<typeof olderHistoryPrefetcher.takeReady>[1] | undefined,
    stagedPage: NonNullable<ReturnType<typeof olderHistoryPrefetcher.takeReady>>,
  ) {
    if (stagedPage.openBundle && s.authenticatedUserId) {
      applyChannelOpenBundleToCaches(queryClient, s.authenticatedUserId, stagedPage.openBundle, stagedPage.serverContentRevision);
    }
    const noProgress = Boolean(
      olderCursor && stagedPage.hasMore && !olderPageAdvancedCursor(olderCursor, stagedPage.nextCursor),
    );
    mergeAndRememberChannelHistory(
      channelId,
      [...stagedPage.messages],
      stagedPage.hasMore,
      true,
      stagedPage.nextCursor,
      stagedPage.serverContentRevision,
      stagedPage.serverContentRevision === undefined,
    );
    setHistoryError(null);
    setOlderErrorChannelId(noProgress ? channelId : null);
  }

  function resolveOlderHistoryPrefetch(channel: NonNullable<typeof s.selectedChannel>) {
    const channelId = channel.id;
    const olderCursor = s.historyBook.get(channelId)?.olderPositionCursor;
    const contentRevision = olderHistoryQueryScopeKey(
      s.historyBook.get(channelId)?.contentRevision
        ?? (typeof channel.contentAuthority?.contentRevision === "number"
          ? channel.contentAuthority.contentRevision
          : undefined),
    );
    const stagedPage = olderCursor
      ? olderHistoryPrefetcher.takeReady(channelId, olderCursor, contentRevision)
      : undefined;
    return { olderCursor, contentRevision, stagedPage };
  }

  async function loadOlderMessages() {
    if (
      !s.token ||
      !s.selectedChannel ||
      s.history.length === 0 ||
      !s.hasOlderMessages
    ) return;

    const channelId = s.selectedChannel.id;
    const accessToken = s.token;
    if (olderHistoryInFlightChannelRef.current === channelId) return;

    // Microsecond RAM fast path: when the lookahead buffer already staged the
    // exact next page for this cursor + contentRevision, commit synchronously
    // on desktop without ever flipping `olderLoading` or flashing a spinner.
    const { olderCursor, contentRevision, stagedPage } = resolveOlderHistoryPrefetch(
      s.selectedChannel,
    );
    if (stagedPage && (!SCROLLING_MOVES_NO_ROWS || !s.timelineScrollRef.current)) {
      commitStagedOlderPage(channelId, olderCursor, stagedPage);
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
    if (!stagedPage) {
      setOlderLoadingChannelId(channelId);
    }

    try {
      const olderPage = stagedPage
        ? stagedPage
        : olderCursor
          ? await olderHistoryPrefetcher.getOrFetch(
              channelId,
              olderCursor,
              contentRevision,
              (cursor, fetchSignal) => fetchChannelHistory(accessToken, channelId, {
                limit: OLDER_HISTORY_LIMIT,
                beforePosition: cursor.beforePosition,
                ...(cursor.beforeMessageId ? { beforeMessageId: cursor.beforeMessageId } : {}),
                includeOpenBundle: true,
                timeoutMs: OLDER_HISTORY_FETCH_TIMEOUT_MS,
                signal: fetchSignal,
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
      if (
        controller.signal.aborted ||
        olderHistoryGenerationRef.current !== generation ||
        s.selectedChannelIdRef.current !== channelId
      ) return;
      // On iPhone the page goes in once the reader's flick has stopped: the
      // list keeps their place with a scroll, and one mid-flick blanks the screen.
      const scrollRoot = s.timelineScrollRef.current;
      if (SCROLLING_MOVES_NO_ROWS && scrollRoot) {
        await timelineScrollRest(scrollRoot, controller.signal);
        if (
          controller.signal.aborted ||
          olderHistoryGenerationRef.current !== generation ||
          s.selectedChannelIdRef.current !== channelId
        ) return;
      }
      const nextCursor = "nextCursor" in olderPage
        ? olderPage.nextCursor
        : earliestPositionCursor(olderPage.messages);
      const noProgress = Boolean(
        olderCursor && olderPage.hasMore && !olderPageAdvancedCursor(olderCursor, nextCursor),
      );
      const olderPageContentRevision = "serverContentRevision" in olderPage
        ? olderPage.serverContentRevision
        : olderPage.contentRevision;
      mergeAndRememberChannelHistory(
        channelId,
        [...olderPage.messages],
        olderPage.hasMore,
        true,
        nextCursor,
        olderPageContentRevision,
        olderPageContentRevision === undefined,
      );
      setHistoryError(null);
      setOlderErrorChannelId(noProgress ? channelId : null);
    } catch (err) {
      if (
        controller.signal.aborted ||
        olderHistoryGenerationRef.current !== generation ||
        s.selectedChannelIdRef.current !== channelId
      ) return;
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

  function stopAgentInstance(
    agentId: string,
    instance: SerializedAgentInstance,
    agentLabel?: string
  ) {
    if (lifecycleControlBlocked(instance.id)) return;
    const liveAgent = s.realtimeAgents.get(agentId);
    const target = agentInstanceTargetAddress(liveAgent, instance, agentLabel);
    if (!target) {
      setLifecycleError("This instance has no channel address to stop.");
      return;
    }
    const rawOrdinal = instance.channelInstanceId?.trim();
    const ordinal = rawOrdinal && /^[1-9]\d*$/u.test(rawOrdinal) ? Number(rawOrdinal) : undefined;
    void runDeclarativeCollaboratorAction(
      { kind: "stop", target, ...(ordinal !== undefined ? { ordinal } : {}), instanceId: instance.id },
      instance.id,
      s.setStoppingAgentInstanceIds,
      "Couldn't send the request to the Agent",
    );
  }

  /** Executes a declarative collaborator action via Hub reconcile (updates runtime + rewrites birthplace in place, zero chat commands). */
  async function runDeclarativeCollaboratorAction(
    action: Record<string, unknown>,
    busyKey: string,
    setBusy: Dispatch<SetStateAction<ReadonlySet<string>>> | null,
    fallbackError: Parameters<typeof userErrorMessage>[1] = "Couldn't send the request to the Agent",
    channelIdOverride?: string,
  ): Promise<HandoffActionResult> {
    const channelId = channelIdOverride?.trim() || s.selectedChannelIdRef.current;
    if (!s.token || !channelId) {
      return { ok: false, error: "Select a conversation before updating its Agent." };
    }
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
        const firstError =
          failedEntry?.detail ||
          payload.errors?.[0]?.message ||
          fallbackError;
        setLifecycleError(firstError);
        return {
          ok: false,
          error: firstError,
          ...(failedEntry?.code ? { code: failedEntry.code } : {}),
        };
      }
      const appliedEntry = payload.applied?.[0];
      if (
        (action.kind === "stop" || action.kind === "stop_all") &&
        (payload.applied.length === 0 || payload.applied.some((entry) => entry.status === "skipped"))
      ) {
        // Authority reports the target Instance is already offline; reconcile
        // exact held records immediately so stale resident rows clear on click.
        void s.reconcileInstances?.(channelId);
      }
      return {
        ok: true,
        ...(appliedEntry?.detail ? { agentName: appliedEntry.detail } : {}),
      };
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

  /** Interrupts an active turn without stopping the Instance (zero chat command). */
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
      instanceId || cleanTarget,
      null,
      "Couldn't send the request to the Agent",
    );
  }

  /** Whether this Instance already has a stop or reborn being sent. */
  function lifecycleRequestInFlight(instanceId: string): boolean {
    return s.stoppingAgentInstanceIds.has(instanceId) || s.reborningAgentInstanceIds.has(instanceId);
  }

  function lifecycleControlBlocked(instanceId: string): boolean {
    return !s.token || !s.selectedChannel || !s.canUseSelectedChannel || lifecycleRequestInFlight(instanceId);
  }

  /** The Agent name a lifecycle mention addresses, without a leading @ or trailing :ordinal. */
  function lifecycleMentionName(agentId: string, agentLabel: string): string {
    const agent = s.realtimeAgents.get(agentId);
    return stripInstanceOrdinalSuffix(agent?.name || agentLabel);
  }

  async function rebornAgentInstance(agentId: string, instance: SerializedAgentInstance, agentLabel: string) {
    if (lifecycleControlBlocked(instance.id)) return;

    const channelInstanceId = instance.channelInstanceId?.trim();
    if (!channelInstanceId || !/^[1-9]\d*$/.test(channelInstanceId)) {
      setLifecycleError("This instance has no channel instance number to reborn.");
      return;
    }

    const mentionName = lifecycleMentionName(agentId, agentLabel);
    if (!mentionName || mentionName.toLowerCase() === "xmatrix") {
      setLifecycleError("This agent cannot be reborn from the work controls.");
      return;
    }

    const ordinal = Number(channelInstanceId);
    await runDeclarativeCollaboratorAction(
      { kind: "reborn", target: `${mentionName}:${ordinal}`, ordinal, instanceId: instance.id },
      instance.id,
      setReborningAgentInstanceIds,
      "Couldn't restart the Agent",
    );
  }

  /** Declaratively hands off an Instance to the selected Agent (or `auto`) and returns the outcome for inline UI feedback. */
  async function handoffAgentInstance(
    agentId: string,
    instance: SerializedAgentInstance,
    agentLabel: string,
    options?: { readonly successorAgent?: string; readonly channelId?: string },
  ): Promise<HandoffActionResult> {
    const channelIdOverride = options?.channelId?.trim();
    const hasChannelAccess = Boolean(
      s.token && (channelIdOverride || (s.selectedChannel && s.canUseSelectedChannel)),
    );
    if (!hasChannelAccess || lifecycleRequestInFlight(instance.id)) {
      return { ok: false, error: "This instance is already busy with another lifecycle action." };
    }

    const parsedNatural = parseNaturalInstanceId(instance.id);
    const channelInstanceId = instance.channelInstanceId?.trim() || parsedNatural?.channelInstanceId || "";
    const mentionName = lifecycleMentionName(agentId, agentLabel);
    if (!channelInstanceId || !/^[1-9]\d*$/.test(channelInstanceId) || !mentionName || mentionName.toLowerCase() === "xmatrix") {
      const error = "This instance cannot be handed off from the work controls.";
      setLifecycleError(error);
      return { ok: false, error };
    }

    const ordinal = Number(channelInstanceId);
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
      instance.id,
      setReborningAgentInstanceIds,
      "Couldn't send the request to the Agent",
      targetChannelId,
    );
    if (outcome.ok) {
      s.setAgentTraceTarget(null);
      return outcome;
    }
    const locale: ProblemLocale =
      typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("zh") ? "zh" : "en";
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
      busyKey,
      setReborningAgentInstanceIds,
      "Couldn't restart the Agent",
    );
  }

  function openAgentCreate() {
    if (!s.user || !spaceMemberCanCreate(s.currentSpace, s.user.id, "agentCreation")) {
      setAgentsError(
        s.currentSpace
          ? `Only owners and admins can add Agents to ${s.currentSpace.name}.`
          : "Choose a Space before adding an agent.",
      );
      return;
    }
    const preset = agentPresetOrCustom("codex");
    setAgentConfigDialog({});
    setAgentConfigForm({
      ...emptyAgentConfigForm(),
      spaceId: s.currentSpaceId || "",
      name: defaultAgentName(preset),
    });
    setAgentsError(null);
  }

  /** A registration is edited from the Space's Agents list. */
  function openLocalManagedAgentEdit() {
    changeAppView("agents");
  }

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
        WEB_PROXY_ROUTES.channel(channelId),
        { method: "PATCH", body: { name: nextName } },
        (payload) => Boolean(payload.channel),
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

  /** New agent: the owner adds a harness on this machine to the Space as a
   * registration, declared, granted and enabled in one command. */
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
      // The machine's owner confirms what the Agent may do here before it is written.
      const confirmed = await confirmAccessForAdd(s.token, [{ key: { ownerUserId: s.user.id, machineId, harness },
        name: preset.id === "custom" ? name : preset.displayName }]);
      if (!confirmed) return;
      await xmatrixApiRequest({
        url: WEB_PROXY_ROUTES.space_agent_registration_command(targetSpace.id), token: s.token, method: "POST",
        body: {
          action: "create",
          commandId: `registration-create:${crypto.randomUUID()}`,
          key: { spaceId: targetSpace.id, ownerUserId: s.user.id, machineId, harness },
          displayName: name,
          environment: {
            schemaVersion: 1,
            enabled: true,
            models: routing?.models ?? [],
            description: routing?.description ?? "",
            availability: routing?.availability ?? "unknown",
            capabilities: routing?.capabilities ?? [],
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

  /** Disable a registration in this Space: its running work here stops. */
  async function deleteAgent(agent: LocalManagedAgent) {
    if (!s.token || s.deletingAgentId || !s.currentSpaceId) return;
    if (!window.confirm(`Disable ${agent.name}? Its running work here stops.`)) return;
    setDeletingAgentId(agent.id);
    setAgentsError(null);
    try {
      const current = await xmatrixApiRequest<AgentRegistrationDetails>({
        url: WEB_PROXY_ROUTES.space_agent_registration_query(s.currentSpaceId), token: s.token, method: "POST",
        body: agent.registration.key });
      await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.space_agent_registration_command(s.currentSpaceId), token: s.token,
        method: "POST", body: { ...registrationSpaceCommand(agent.registration.key, current, { kind: "space-disable" }),
          commandId: `registration-ui:${crypto.randomUUID()}` } });
      await registrationCatalog.refetch();
    } catch (err) {
      setAgentsError(userErrorMessage(err, "Couldn't disable the agent"));
    } finally {
      setDeletingAgentId(null);
    }
  }

  function updateSelectedChannelDraft(
    channelId: string,
    updater: (draft: ReturnType<typeof composerDraftAtom.read>) => ReturnType<typeof composerDraftAtom.read>,
    completion: "reopen" | "dismiss",
  ) {
    const key = channelKey(channelId);
    const next = composerDraftAtom.updateChannel(key, updater, { persist: "debounced" });
    composerDraftAtom.syncSurfaceAfterInsert(key, {
      cursor: next.cursor,
      text: next.text,
      completion,
      focus: true,
    });
  }

  function insertMentionIntoComposer(mention: string) {
    const channelId = s.selectedChannelIdRef.current;
    const normalized = mention.trim().replace(/^[@＠]/, "");
    if (!channelId || !normalized) return;
    const liveCursor = composerDraftAtom.readLiveCursor(channelKey(channelId));
    updateSelectedChannelDraft(
      channelId,
      (draft) =>
        insertMention(
          liveCursor !== undefined ? patchDraft(draft, { cursor: liveCursor }) : draft,
          normalized,
        ),
      "dismiss",
    );
  }

  function prefillCommandIntoComposer(commandPrefix: string) {
    const channelId = s.selectedChannelIdRef.current;
    if (!channelId || !commandPrefix.trim()) return;
    updateSelectedChannelDraft(
      channelId,
      (draft) => {
        const nextText = draft.text.trim().length === 0
          ? commandPrefix
          : draft.text.endsWith("\n")
            ? `${draft.text}${commandPrefix}`
            : `${draft.text}\n${commandPrefix}`;
        return patchDraft(draft, { text: nextText, cursor: nextText.length });
      },
      "reopen",
    );
  }

  async function sendChannelMessage(
    summon?: { body?: string },
    composerSnapshot?: ComposerSendSnapshot
  ) {
    // Resolve explicit channelId BEFORE checking selectedChannel so an unmount
    // commit from Channel A succeeds even after switching to Channel B, Activity,
    // or a new-conversation draft view.
    const explicitChannel = composerSnapshot?.channelId
      ? s.channelsRef.current.find((candidate) => candidate.id === composerSnapshot.channelId)
      : undefined;
    const channel = explicitChannel ?? s.selectedChannel;
    const canUseTarget = explicitChannel
      ? (explicitChannel.id === s.selectedChannel?.id ? s.canUseSelectedChannel : true)
      : s.canUseSelectedChannel;
    if (!s.token || !channel || !canUseTarget) {
      return;
    }

    // Capture target channel & draft snapshot BEFORE any await so channel switches
    // or mid-send typing can never clear another channel or lose newly typed text.
    const fromComposer = !summon?.body;
    const channelId = channel.id;
    const targetKey = channelKey(composerSnapshot?.draftIdentity ?? channelId);
    const currentDraft = composerDraftAtom.read(targetKey);

    const body = summon?.body ?? composerSnapshot?.body ?? currentDraft.text;
    const sentRawText = composerSnapshot?.rawText ?? currentDraft.text;
    const attachments = fromComposer
      ? (composerSnapshot?.attachments ?? [...currentDraft.attachments])
      : [];
    const uploads = fromComposer ? composerSnapshot?.uploads : undefined;
    const afterMessageId = fromComposer ? composerSnapshot?.afterMessageId : undefined;
    const replySnapshot = fromComposer && s.historyRenderAuthorized
      ? (composerSnapshot?.replyTarget !== undefined ? composerSnapshot.replyTarget : currentDraft.replyTarget)
      : null;
    if (!body.trim() && attachments.length === 0 && !uploads?.length) {
      return;
    }

    const rawComposerBody = body;
    const invocationSelections = fromComposer ? composerSnapshot?.invocationSelections : undefined;
    const appMentions = parseAppMentions(body, APP_CONNECTORS);
    const underMessageId = fromComposer
      ? (composerSnapshot?.underMessageId
        ?? (currentDraft.writeTargetMode === "under" ? replySnapshot?.messageId : undefined))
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
        (draft) =>
          commitSent(draft, {
            text: sentRawText,
            attachmentIds: attachments.map((attachment) => attachment.id),
          }),
        { persist: "immediate" },
      );
    }
    const deliveryOptions = fromComposer && (composerSnapshot?.silentPending || composerSnapshot?.clientMessageId)
      ? {
          ...(composerSnapshot.clientMessageId ? { clientMessageId: composerSnapshot.clientMessageId } : {}),
          ...(composerSnapshot.silentPending ? { silentPending: true } : {}),
        }
      : undefined;
    return await deliverOutgoingMessage(channel, {
      body, invocationSelections,
      ...(fromComposer && composerSnapshot?.launch === false ? { launch: false } : {}),
      ...(afterMessageId ? { afterMessageId } : {}),
      ...(underMessageId ? { underMessageId } : {}),
      attachments, uploads, replyToMessageId, replyTo, appMentions,
    }, fromComposer ? rawComposerBody : undefined, deliveryOptions);
  }

  /** Shows the message as pending in its channel at once, then appends it. */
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
    if (typeof rawComposerBody === "string" && rawComposerBody) {
      rawComposerBodyByClientIdRef.current.set(clientMessageId, rawComposerBody);
    }
    const sentAt = new Date().toISOString();
    const browserPage = embedBrowserPage();
    setHistoryError(null);
    if (afterMessageId || underMessageId) {
      // Positioned writes (`after:` / `under:`) stay anchored at the edited block rather than yanking the reader to the tail.
      s.timelinePinnedToBottomRef.current = false;
      s.timelineBottomStickUntilRef.current = 0;
      s.timelineBottomStickCleanupRef.current?.();
    } else if (!options?.silentPending) {
      queueChannelTimelineScroll(channelId);
    }

    const outgoing: OutgoingMessage = {
      clientMessageId,
      channelId,
      body,
      invocationSelections,
      ...(launch === false ? { launch: false } : {}),
      attachments,
      ...(uploads?.length ? { uploads } : {}),
      replyToMessageId,
      ...(underMessageId ? { underMessageId } : {}),
      replyTo,
      ...(afterMessageId ? { afterMessageId } : {}),
      ...(underMessageId ? { underMessageId } : {}),
      appMentions,
      // Written in the extension's side panel: the page the person is looking at goes with it.
      ...(browserPage ? { metadata: browserPageMetadata(browserPage) } : {}),
      sentAt,
      status: "pending",
    };
    s.outboundPreviewByClientIdRef.current.set(clientMessageId, {
      sentAt,
      attachments,
    });
    if (attachments.length > 0 && s.user?.id) {
      seedChannelAttachmentMedia(
        { channelId, viewerId: `user:${s.user.id}`, authenticated: true },
        attachments,
      );
    }
    if (isExtensionCompanion() && attachments.length === 0 && !uploads?.length) {
      const pendingCreate = pendingEmbedChannelCreateRef.current.get(channelId);
      announceEmbedOutboxRegister({
        clientMessageId,
        ...(s.user?.id ? { userId: s.user.id } : {}),
        channelId,
        spaceId: channel.spaceId,
        ...(pendingCreate ? { channelCreate: pendingCreate } : {}),
        body,
        ...(invocationSelections ? { invocationSelections } : {}),
        ...(outgoing.metadata ? { metadata: outgoing.metadata } : {}),
        ...(replyToMessageId ? { replyToMessageId } : {}),
        ...(appMentions.length > 0 ? { appMentions } : {}),
        ...(channel.name ? { title: channel.name } : {}),
        ...(browserPage?.href ? { href: browserPage.href } : {}),
      });
    }
    // Always stage the outgoing row so releasing a suppressed live-insert editor
    // mid-flight hands off immediately to the pending timeline row (conservation = 1,
    // never 0). While the editor remains mounted, `suppressedIds` hides this row.
    setOutgoingMessages((current) =>
      current.some((item) => item.clientMessageId === clientMessageId)
        ? current.map((item) => (item.clientMessageId === clientMessageId ? outgoing : item))
        : [...current, outgoing]
    );
    if (!options?.silentPending) {
      s.broadcastOutgoingUpsert(outgoing);
    }
    return attemptOutgoingSend(
      s.token,
      channel,
      outgoing,
      options?.silentPending || options?.onFailure
        ? {
            ...(options?.silentPending ? { silentPending: true } : {}),
            ...(options?.onFailure ? { onFailure: options.onFailure } : {}),
          }
        : undefined,
    );
  }

  /**
   * One attempt at appending a pending row. Sending again runs it under the same clientMessageId.
   * Answers the stored message's id, or null when the row stayed unsent or unconfirmed.
   */
  async function attemptOutgoingSend(
    token: string,
    channel: ChannelSnapshot,
    outgoing: OutgoingMessage,
    options?: { silentPending?: boolean; onFailure?: (message: string | undefined, error: unknown) => void },
  ): Promise<string | null> {
    const { clientMessageId, replyToMessageId, afterMessageId, underMessageId, sentAt, uploads, metadata } = outgoing;
    const { body, invocationSelections, launch, appMentions } = outgoing;
    let { attachments } = outgoing;
    const channelId = channel.id;
    try {
      // Channel creation and in-flight uploads finish in parallel so Send never waits sequentially.
      const [, settledAttachments] = await Promise.all([
        s.channelCreationsRef.current.get(channelId)
          ?? retryChannelCreateRef.current.get(channelId)?.(token),
        uploads?.length ? settleSentUploads(attachments, uploads) : Promise.resolve(attachments),
      ]);
      // Gone while its files uploaded: nothing is left to send. A message
      // that waited on no uploads was added this turn, before the list the ref mirrors has rendered it.
      if (!options?.silentPending && uploads?.length &&
          !s.outgoingMessagesRef.current.some((item) => item.clientMessageId === clientMessageId)) return null;
      if (uploads?.length) {
        attachments = settledAttachments;
        // The row now holds the files as the message will, and a resend reuses them.
        for (const upload of uploads) upload.release();
        s.outboundPreviewByClientIdRef.current.set(clientMessageId, { sentAt, attachments });
        const nextAttachments = attachments;
        setOutgoingMessages((current) => current.map((item) =>
          item.clientMessageId === clientMessageId
            ? {
              ...item,
              attachments: nextAttachments,
              uploads: undefined,
            }
            : item));
      }
      const payload = await appendChannelMessageWithAttachments({
        token,
        channel,
        clientMessageId,
        body,
        invocationSelections,
        ...(launch === false ? { launch: false } : {}),
        attachments,
        replyToMessageId,
        ...(afterMessageId ? { afterMessageId } : {}),
        ...(underMessageId ? { underMessageId } : {}),
        appMentions,
        metadata,
      });
      if (isValidChannelMessage(payload.message)) {
        rawComposerBodyByClientIdRef.current.delete(clientMessageId);
        // Stamp clientMessageId before dropping the pending row so the confirmed
        // timeline item reuses the same React key and does not remount/flicker.
        s.outboundClientIdsByMessageIdRef.current.set(payload.message.messageId, clientMessageId);
        s.outboundPreviewByClientIdRef.current.set(clientMessageId, {
          sentAt,
          attachments,
        });
        if (attachments.length > 0 && s.user?.id) {
          seedChannelAttachmentMedia(
            { channelId, viewerId: `user:${s.user.id}`, authenticated: true },
            attachments,
            payload.message.attachments,
          );
        }
        mergeAndRememberChannelHistory(channelId, [payload.message]);
        markChannelReadToSequence(channelId, payload.message.sequence);
        // Advance the live watermark on the channel row without relying on the
        // WS echo. This must not restart the history-loading effect (deps omit
        // historyHeadSequence); channelsRef is the read source for coversKnownHead.
        if (payload.message.sequence) {
          const confirmedSequence = payload.message.sequence;
          let updatedRow: ChannelSnapshot | null = null;
          setChannels((current) =>
            current.map((item) => {
              if (item.id !== channelId) return item;
              updatedRow = {
                ...item,
                messageCount: Math.max(item.messageCount || 0, confirmedSequence),
                historyHeadSequence: Math.max(
                  item.historyHeadSequence || 0,
                  confirmedSequence,
                ),
              };
              return updatedRow;
            })
          );
          if (updatedRow) s.broadcastChannelUpsert(updatedRow);
        }
        s.broadcastHistoryMessages(channelId, [payload.message], undefined, clientMessageId);
      } else if (payload.message) {
        void refreshSelectedHistory();
      }
      setOutgoingMessages((current) =>
        current.filter((message) => message.clientMessageId !== clientMessageId)
      );
      s.broadcastOutgoingRemove(channelId, clientMessageId);
      announceEmbedOutboxAck(clientMessageId);
      if (payload.channel) {
        setChannels((current) => replaceChannel(current, payload.channel!));
        s.broadcastChannelUpsert(payload.channel);
      }
      if (payload.appConnectorResultChannels?.length) {
        setChannels((current) =>
          payload.appConnectorResultChannels!.reduce<readonly ChannelSnapshot[]>(
            (nextChannels, resultChannel) => replaceChannel(nextChannels, resultChannel),
            current
          )
        );
        const targetThread =
          payload.appConnectorResultChannels.find((resultChannel) => isThreadChannel(resultChannel)) ||
          payload.appConnectorResultChannels[0];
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
      // Discarded while its files were still uploading: nothing is left to mark.
      if (!options?.silentPending && !s.outgoingMessagesRef.current.some((item) => item.clientMessageId === clientMessageId)) return null;
      // A deadline says the result is unknown, not that the write failed: the
      // POST may have committed. Only a determinate error is a failure, and an
      // unknown result is carried by the row rather than the channel banner.
      const unknownResult = isMessageSendDeadlineError(err);
      const message = unknownResult ? "Result unconfirmed"
        : err instanceof SentUploadFailed
          ? userErrorMessage(err.reason, "Couldn't upload the file", `Couldn't upload ${err.fileName}`) ?? "Upload cancelled."
          : userErrorMessage(err, MESSAGE_SEND_FAILED_FALLBACK) ?? undefined;
      if (isPermanentOutboxRefusal(err)) {
        announceEmbedOutboxAck(clientMessageId);
      }
      const failedStatus = unknownResult ? "unconfirmed" : "failed";
      const failedOutgoing: OutgoingMessage = { ...outgoing, status: failedStatus, error: message };
      setOutgoingMessages((current) =>
        current.some((item) => item.clientMessageId === clientMessageId)
          ? current.map((item) => (item.clientMessageId === clientMessageId ? failedOutgoing : item))
          : [...current, failedOutgoing]
      );
      s.broadcastOutgoingUpsert(failedOutgoing);
      if (unknownResult) {
        void reconcileUnconfirmedSend(channelId, clientMessageId);
      } else {
        setHistoryError(message ?? null);
        refreshSpaceAllowanceAfterRefusal(queryClient, s.user?.id, channel.spaceId, err);
        // Hub returns 404 for both deleted channels and channels the reader no longer belongs to.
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

  /** Send again, or drop, a row of the reader's own that did not go out. */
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
    // A file that failed is uploaded again from its local copy; the rest are kept.
    for (const upload of outgoing.uploads ?? []) if (!upload.replacesId) upload.retry();
    const retried: OutgoingMessage = { ...outgoing, status: "pending", error: undefined };
    setHistoryError(null);
    if (isExtensionCompanion() && retried.attachments.length === 0 && !retried.uploads?.length) {
      const pendingCreate = pendingEmbedChannelCreateRef.current.get(channel.id);
      announceEmbedOutboxRegister({
        clientMessageId: retried.clientMessageId,
        ...(s.user?.id ? { userId: s.user.id } : {}),
        channelId: channel.id,
        spaceId: channel.spaceId,
        ...(pendingCreate ? { channelCreate: pendingCreate } : {}),
        body: retried.body,
        ...(retried.invocationSelections ? { invocationSelections: retried.invocationSelections } : {}),
        ...(retried.metadata ? { metadata: retried.metadata } : {}),
        ...(retried.replyToMessageId ? { replyToMessageId: retried.replyToMessageId } : {}),
        ...(retried.appMentions.length > 0 ? { appMentions: retried.appMentions } : {}),
        ...(channel.name ? { title: channel.name } : {}),
      });
    }
    setOutgoingMessages((current) =>
      current.map((item) => item.clientMessageId === retried.clientMessageId ? retried : item)
    );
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

  async function resolveChannelById(
    spaceId: string,
    channelId: string,
    // The Thread can be absent from the paged client catalog. Resolve it from
    // Catalog authority rather than the legacy single-Channel route, while
    // keeping the lookup inside the thread-open deadline.
    signal?: AbortSignal,
  ): Promise<ChannelSnapshot | null> {
    if (!s.token) return null;
    const result = await fetchChannelCatalogResolve({
      token: s.token,
      spaceId,
      channelIds: [channelId],
      ...(signal ? { signal } : {}),
    });
    return result.channels.find((channel) => channel.id === channelId) ?? null;
  }

  /** The thread a message already has; conversations are no longer started from a message. */
  async function findMessageThreadChannel(
    parentChannel: ChannelSnapshot | null,
    message: TimelineItem
  ): Promise<ChannelSnapshot | null> {
    if (!s.token || !parentChannel || !message.messageId) return null;
    const known = message.threadChannel ??
      threadChannelForMessage(s.channels, parentChannel.id, message.messageId);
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
    } catch (err) {
      setHistoryError(userErrorMessage(err, "Couldn't open the thread"));
    }
  }

  /**
   * Applies one change to a sent message and merges the Hub's updated copy
   * into the channel's history.
   */
  async function changeMessageInSelectedChannel<T extends ChannelMessage>(
    message: TimelineItem,
    change: (accessToken: string, channelId: string, messageId: string, publish: (intent: FlowChange) => Promise<() => boolean>) => Promise<T>,
    options?: { readonly rethrow?: boolean; readonly afterMerge?: Promise<boolean> },
  ): Promise<T | undefined> {
    const targetChannelId = message.channelId || s.selectedChannel?.id;
    if (
      !s.token
      || !targetChannelId
      || !message.messageId
      || message.isEvent
      || (targetChannelId === s.selectedChannel?.id && !s.canUseSelectedChannel)
    ) {
      if (options?.rethrow) {
        throw new Error("Couldn't update the message because its conversation isn't ready yet");
      }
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
      else setHistoryError(userErrorMessage(err, "Couldn't update the message"));
      if (options?.rethrow) throw err;
      return undefined;
    }
  }

  async function toggleMessageReaction(message: TimelineItem, emoji: string) {
    await changeMessageInSelectedChannel(
      message,
      (accessToken, channelId, messageId) => reactToChannelMessage(accessToken, channelId, messageId, emoji),
    );
  }

  async function editMessage(
    message: TimelineItem,
    body: string,
    options?: EditMessageOptions,
  ): Promise<LiveBlockOpeningReceipt | void> {
    const targetChannelId = message.channelId || s.selectedChannel?.id;
    const channel =
      (targetChannelId ? s.channelsRef.current.find((candidate) => candidate.id === targetChannelId) : undefined)
      ?? (s.selectedChannel?.id === targetChannelId ? s.selectedChannel : null);
    const committed = await changeMessageInSelectedChannel<ChannelMessageEditReceipt>(
      message,
      async (accessToken, channelId, messageId, publish) => {
        const previousHeld = s.historyBook.get(channelId)?.messages.find(entry => entry.messageId === messageId);
        const prior = s.historyBook.localChange(channelId, messageId);
        const existingAttachments = previousHeld?.attachments ?? (prior ? [] : message.attachments ?? []);
        const newAttachments = [...(prior?.addedFiles ?? []), ...(options?.attachments ?? [])]
          .filter((file, index, files) => files.findIndex(item => item.id === file.id) === index
            && !existingAttachments.some(item => item.id === file.id || (file.contentHash && item.contentHash === file.contentHash)));
        const baseBody = prior && previousHeld && prior.baseBody !== previousHeld.body
          ? previousHeld.body
          : prior?.baseBody ?? options?.baseBody ?? previousHeld?.body;
        const allAttachments = [...existingAttachments, ...newAttachments];
        const normalized = newAttachments.length > 0 || body.includes("](attachment:")
          ? sentPictures(
              { body, selections: [] },
              (ref) => {
                if (/^[1-9][0-9]*$/u.test(ref)) {
                  const idx = Number(ref);
                  // When editing a freshly bound block before its WS echo hydrates `attachments`,
                  // preserve already-canonical 1-based slots instead of stripping valid media refs.
                  if (allAttachments.length === 0) return idx;
                  return idx >= 1 && idx <= allAttachments.length ? idx : undefined;
                }
                const at = allAttachments.findIndex((item) => item.id === ref);
                return at < 0 ? undefined : at + 1;
              },
            )
          : { body };
        const attachmentsOnly = options?.attachmentsOnly === true;
        const repeat = prior?.status === "failed" && prior.failure === "temporary"
          && prior.body === normalized.body && prior.baseBody === baseBody
          && prior.recoveryOpIds === options?.recoveryOpIds;
        const commandId = (repeat && prior.commandId) || crypto.randomUUID();
        const current = !attachmentsOnly && !previousHeld?.recalledAt && !previousHeld?.deletedAt
          ? await publish({
              channelId, messageId, commandId, body: normalized.body, baseBody: baseBody ?? message.body,
              recoveryOpIds: options?.recoveryOpIds,
              ...(newAttachments.length ? { addedFiles: newAttachments } : {}),
            })
          : undefined;
        const seedMedia = (files?: readonly ChannelAttachment[]) => {
          if (newAttachments.length && s.user?.id) {
            seedChannelAttachmentMedia(
              { channelId, viewerId: `user:${s.user.id}`, authenticated: true },
              newAttachments,
              files,
            );
          }
        };
        seedMedia(allAttachments);
        let resolvedAttachments = allAttachments;
        if (newAttachments.length && channel) {
          const bindings = messageAttachmentBindings(newAttachments);
          const committed = await commitMessageAttachmentRefs({
            token: accessToken,
            messageId,
            visibilityScopeId: channelVisibilityScope({
              mode: channel.mode,
              channelId: channel.id,
              spaceId: channel.spaceId,
            }),
            attachments: bindings,
          });
          await attachChannelMessageAttachments(accessToken, channelId, messageId, committed);
          const reconciledNew = newAttachments.map((item) => {
            const matched = committed.find((entry) =>
              entry.attachmentId === item.id
              || (Boolean(item.contentHash) && entry.contentHash === item.contentHash),
            );
            const nextId = matched?.attachmentId ?? item.id;
            const nextVersion = Number.isSafeInteger(item.version) && (item.version ?? 0) >= 1 ? item.version! : 1;
            return { ...item, id: nextId, version: nextVersion };
          });
          resolvedAttachments = [...existingAttachments, ...reconciledNew];
          seedMedia(resolvedAttachments);
        }
        if (attachmentsOnly) {
          // Single-writer CRDT path: bind attachments without issuing a racing HTTP body PATCH.
          // Update held attachments right after commit (immediately before CRDT flushes the body)
          // so `underWords` never flashes a duplicate image below the editor during upload/commit.
          const latestHeld = s.historyBook.get(channelId)?.messages.find((entry) => entry.messageId === messageId) ?? previousHeld;
          if (latestHeld && !latestHeld.recalledAt && newAttachments.length > 0) {
            const merged = { ...latestHeld, attachments: resolvedAttachments };
            mergeAndRememberChannelHistory(channelId, [merged], undefined, false);
            return merged;
          }
          if (previousHeld) {
            return { ...previousHeld, attachments: resolvedAttachments };
          }
          return {
            messageId,
            channelId,
            body: message.body,
            sentAt: message.sentAt,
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
        const resolvedUpdated = mergedAttachments !== updated.attachments
          ? { ...updated, attachments: mergedAttachments }
          : updated;
        seedMedia(resolvedUpdated.attachments);
        return resolvedUpdated;
      },
      { rethrow: true, afterMerge: options?.afterMerge },
    );
    if (!committed) return undefined;
    return {
      blockId: committed.messageId,
      body: committed.body,
      attachments: committed.attachments ?? [],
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
          channelId, messageId, body: "", baseBody: previousHeld?.body ?? message.body, recalledAt,
          commandId, expectedEntityVersion,
        });
        if (options?.crdtFlushed) {
          try {
            await options.settled;
            return previousHeld
              ? { ...previousHeld, body: "", recalledAt }
              : ({
                  messageId,
                  channelId,
                  body: "",
                  sentAt: message.sentAt,
                  recalledAt,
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
    if (!targetChannelId || !accessToken) return;
    const targetIds = collectDismissibleProblemMessageIds(message);
    if (!targetIds.length) return;

    // Best-effort cancel any attached quota-retry offers so dismissing an error
    // card never leaves a dangling wait, while never blocking removal on stale
    // or failed quota-retry state.
    const retryIds = collectDismissibleQuotaRetryIds(message);
    if (retryIds.length) {
      await Promise.allSettled(
        retryIds.map((retryId) =>
          xmatrixRawResponse(WEB_PROXY_ROUTES.channel_quota_retry(targetChannelId, retryId), {
            method: "POST",
            cache: "no-store",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({ action: "cancel" }),
          }),
        ),
      );
    }

    try {
      for (const targetId of targetIds) {
        let deletedMessage: ChannelMessage | undefined;
        try {
          deletedMessage = await recallChannelMessage(accessToken, targetChannelId, targetId, {
            permanent: true,
          });
        } catch (err) {
          // Treat already-deleted entries as removed so folded groups finish cleanly.
          if (!(err instanceof XMatrixApiError && err.status === 404)) throw err;
        }
        const now = deletedMessage?.deletedAt ?? new Date().toISOString();
        const removalFrame: ChannelMessage = deletedMessage
          ? { ...deletedMessage, channelId: targetChannelId, messageId: targetId, deletedAt: now }
          : ({
              messageId: targetId,
              channelId: targetChannelId,
              body: "",
              sentAt: message.sentAt,
              deletedAt: now,
              from: { kind: "system", id: "system:xmatrix", label: message.author || "xMatrix" },
            } as unknown as ChannelMessage);
        s.invalidateStaleChannelHistory(
          targetChannelId,
          decodeHistoryRemoval({
            type: "channel_message_updated",
            channelId: targetChannelId,
            message: removalFrame,
          }),
        );
      }
      setHistoryError(null);
    } catch (err) {
      setHistoryError(userErrorMessage(err, "Couldn't update the message"));
    }
  }

  const desktopPlatform = s.desktopContext?.platform || s.desktopBridge?.platform;
  const isMacDesktop = desktopPlatform === "darwin";
  // The window frame the page draws into: macOS insets its traffic lights,
  // Windows overlays its caption buttons; each needs drag regions and a safe
  // corner kept clear of them.
  // Native full screen hides the traffic lights, so the rail drops their band.
  const desktopFullScreen = useDesktopFullScreen(s.desktopBridge);
  const desktopFrameClass = isMacDesktop
    ? desktopFullScreen ? "xmatrix-desktop-macos xmatrix-desktop-fullscreen" : "xmatrix-desktop-macos"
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
    handleTimelineMentionSender,
    handleTimelineComposeMention,
    handlePrefillChannelCommand,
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
