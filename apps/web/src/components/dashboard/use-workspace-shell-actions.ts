"use client";
import { announceCatalogChange } from "./channel-catalog-refresh";

import { useQueryClient } from "@tanstack/react-query";
import { appViewSelectionQuery, browserPageMetadata, channelVisibilityScope, decodeChannelSnapshot, discussionHead, isAppSelectionView, presenceInstanceId, type ChannelAttachment, type SerializedChannel } from "@xmatrix/protocol";
import { commitMessageAttachmentRefs } from "@/lib/relay-v2/message-attachment-upload-client";
import { messageAttachmentBindings } from "./workspace-shell-message-model";

import { pageShellActions } from "./page-shell-actions";
import { applyComposerLaunchToSend } from "./composer-launch-preview";
import { invocationSelectionsEnvelope, prependQuotePreservingInvocations } from "./composer-invocation-bindings";
import { useDesktopFullScreen } from "@/lib/desktop/use-desktop-full-screen";
import { reportDesktopDaemonFailure } from "@/lib/desktop-daemon-failure-report";
import { discussionQuote, discussionTitle, type DiscussionQuote } from "./selection-discussion";
import { announceEmbedClearPageThread, announceEmbedOutboxAck, announceEmbedOutboxRegister, announceEmbedPageThread, announceEmbedSpace, embedBrowserPage, isExtensionCompanion, subscribeEmbedClearPassage, subscribeEmbedOpen, subscribeEmbedPassages, subscribeEmbedStartConversation, type EmbedOutboxChannelCreate, type EmbedPassage, type EmbedPendingMessage, type EmbedStartConversation } from "@/lib/extension-embed";
import { XMatrixApiError } from "@/lib/query/api-client";
import { appAddressHref, appAddressOrigin } from "@/lib/app-address";
import { pageApi } from "@/lib/pages/page-client";
import { createConversation, plannedConversation, type ConversationRequest } from "./start-conversation";

import { isMessageSendDeadlineError } from "@/lib/relay-v2/message-send-deadline";
import { fetchChannelCatalogResolve } from "./channel-catalog-query";
import { useHumanProfileViewState } from "./use-human-profile-view-state";
import {
  commitReconciledOutgoing,
  createUnconfirmedSendReconciler,
  reconnectableUnconfirmedSends,
} from "./reconcile-unconfirmed-send";

import type {
  DesktopAgentPresetDiscovery,
  DesktopWorkspaceCandidate,
} from "@/lib/desktop/bridge";

import {
  INITIAL_HISTORY_LIMIT,
  TIMELINE_BOTTOM_STICK_MS,
} from "./workspace-shell-constants";

import { createMobileChannelHistoryNavigation } from "./mobile-channel-history-navigation";
import { sendHumanChannelFocus } from "./send-human-channel-focus";
import { pointerActivationAlreadyHandled } from "./pointer-activation-guard";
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
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";

import {
  localMentionContextFromDaemon,
  parseAppMentions,
} from "@/components/dashboard/mention-complete";
import {
  channelKey,
  clearAllImplicitWebQuotes,
  commitSent,
  editText,
  insertHandoff,
  insertMention,
  insertQuote,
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
import { AGENT_PRESETS, WEB_PROXY_ROUTES, agentLaunchExecutable, canonicalRegistrationHarness, type AgentRegistrationDetails } from "@xmatrix/protocol";
import type {
  AgentInvocationSelection,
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
  agentInstanceStopBody,
  agentPresetOrCustom,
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
  rebornBodyForMessageSender,
  recallChannelMessage,
  undoChannelMessage,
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
  updateChannelMessage,
  useStableCallback,
  viewLabels,
} from "./workspace-shell-modules";
import { MESSAGE_SEND_FAILED_FALLBACK, type UnsentMessageAction } from "./message-unsent-notice";
import { refreshSpaceAllowanceAfterRefusal } from "./space-allowance-notice";
import { sameValue, shareByKey } from "../../lib/same-value";
import { liveReplyMessages } from "./live-reply-rows";
import { useLiveReplies, useLiveWork } from "./use-channel-live";
import { createSenderDirectory, useRealtimeChannelValue } from "./realtime-channels";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { registrationSpaceCommand } from "./registration-space-command";
import { errorFromResponse, xmatrixApiRequest, requireResponseOk, unexpectedResponse } from "@/lib/query/api-client";
import { UserFacingProblem, userErrorMessage } from "../../lib/user-facing-error";
import { confirmAccessForAdd } from "./agent-access";
import type { WorkspaceShellState } from "./use-workspace-shell-state";
import { spaceMemberCanCreate } from "./space-member-permissions";
import { questionnaireAnswerPayload, type QuestionnaireAnswer } from "./questionnaire-card";
import { SCROLLING_MOVES_NO_ROWS, timelineScrollRest } from "./timeline-scroll-rest";
import { SentUploadFailed, settleSentUploads } from "./sent-upload";
import { promoteLocationHashJump } from "./use-message-jump";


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
    setOlderLoading,
    setReborningAgentInstanceIds,
    setRenamingChannelId,
    setUpdatingChannelVisibilityId,
    setOutgoingMessages,
    setError,
    setHistoryError,
    setAgentsError,
    setSpacesError,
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

  // Timeline pagination and message-jump pagination share this loader. React
  // state is asynchronous, so the ref keeps both paths to one keyset request.
  const olderHistoryLoadInFlightRef = useRef(false);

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
    void loadOlderMessages();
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
    notifyAgents?: boolean;
    baseBody?: string;
    attachments?: readonly ChannelAttachment[];
    selections?: readonly AgentInvocationSelection[];
  };

  const handleTimelineEdit = useStableCallback((
    message: TimelineItem,
    body: string,
    options?: EditMessageOptions,
  ) => editMessage(message, body, options));

  const handleTimelineRecall = useStableCallback((message: TimelineItem) => {
    void recallMessage(message);
  });

  const handleTimelineUndoBlock = useStableCallback(async (
    message: TimelineItem,
    options?: { targetRevision?: number; expectedEntityVersion?: number },
  ) => {
    await undoBlockMessage(message, options);
  });

  const handleTimelineUnsentAction = useStableCallback((message: TimelineItem, action: UnsentMessageAction) => {
    resolveUnsentMessage(message, action);
  });

  const handleTimelineReply = useStableCallback((message: TimelineItem) => {
    const targetChannelId = message.channelId ?? s.selectedChannelIdRef.current;
    if (!targetChannelId) return;
    composerDraftAtom.updateChannel(
      channelKey(targetChannelId),
      (draft) => patchDraft(draft, { replyTarget: message, writeTargetMode: "reply" }),
      { persist: "none" },
    );
  });

  /* Jumping to a quoted message inside the open channel arms the same intent a
     cross-channel navigation does. A reply target always lives in the same
     channel, so this never has to route; it only has to be an intent, or the
     jump silently dies whenever the target is outside the loaded window. */
  const handleTimelineJumpToMessage = useStableCallback((messageId: string, sequence?: number) => {
    const channelId = s.selectedChannelIdRef.current;
    if (!channelId || !messageId) return;
    queueMessageJump(channelId, messageId, sequence);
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
    return new Map(s.historyBook.channelIds().map((id) => [id, s.historyBook.get(id)!]));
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
  // The replies Agents are writing here now. This list changes when one begins or ends, never with its words,
  // so a reply being written rebuilds the rows twice and each frame in between redraws its own row only.
  const liveReplies = useLiveReplies(s.channelLive.store);
  const liveWork = useLiveWork(s.channelLive.store);
  const timeline = useMemo(
    () => {
      void lateSenders;
      const liveChannel = s.selectedChannel ? s.realtimeChannels.get(s.selectedChannel.id) : undefined;
      const timelineChannel = senderDirectory.read(s.selectedChannel, liveChannel);
      const writing = s.historyRenderAuthorized
        ? liveReplyMessages(liveReplies, s.selectedChannel?.id, s.renderableHistory, liveChannel?.presence?.instances, liveWork) : [];
      const writingIds = new Set(writing.map((message) => message.messageId));
      const shared = shareByKey(previousTimelineRef.current, appendOutgoingTimelineItems(
        buildTimeline(
          writing.length ? [...s.renderableHistory, ...writing] : s.renderableHistory,
          timelineChannel,
          s.channels,
          s.user,
          s.channelReadCounts,
          renderableHistoryCache,
          s.outboundClientIdsByMessageIdRef.current,
          s.outboundPreviewByClientIdRef.current,
          s.currentSpace?.members,
        ).map((item) => (item.messageId && writingIds.has(item.messageId) ? { ...item, writing: true as const } : item)),
        renderableOutgoingMessages,
        s.selectedChannel?.id,
        s.user
      ), (item) => item.id);
      previousTimelineRef.current = shared;
      return shared;
    },
    [
      liveReplies, liveWork, s.historyRenderAuthorized,
      s.currentSpace?.members,
      s.channelReadCounts,
      s.channels,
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
      s.channelReadCounts,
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
    s.channelReadCounts,
    s.channels,
    renderableHistoryCache,
    s.selectedChannel,
    s.user, s.outboundClientIdsByMessageIdRef, s.outboundPreviewByClientIdRef,
  ]);

  const latestTimelineItemId = timeline[timeline.length - 1]?.id || "";

  const settleTimelineBottom = useCallback((channelId: string, hash: string) => {
    const stillHoldingBottom = () =>
      s.selectedChannelIdRef.current === channelId &&
      !hash &&
      !s.pendingMessageJumpRef.current &&
      !appLinkMessageIdFromHash(typeof window !== "undefined" ? window.location.hash : "") &&
      Boolean(s.timelineScrollRef.current) &&
      s.timelinePinnedToBottomRef.current;

    const scrollIfStillSticky = () => {
      if (!stillHoldingBottom() || Date.now() > s.timelineBottomStickUntilRef.current) return;
      scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
    };

    window.requestAnimationFrame(() => {
      scrollIfStillSticky();
      window.requestAnimationFrame(scrollIfStillSticky);
    });
    window.setTimeout(scrollIfStillSticky, 120);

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
      stopObservingResize();
    };
  }, [s.timelineScrollRef, s.messagesEndRef, s.timelinePinnedToBottomRef, s.timelineBottomStickUntilRef, s.selectedChannelIdRef, s.timelineBottomStickCleanupRef, s.pendingMessageJumpRef]);

  /* A cold `#message:` deep link is an intent, not a landing. Promote it to a
     real jump request once its channel is selected so it gets the same
     paging/seek path as an in-app jump instead of silently failing whenever the
     target sits outside the first history page. */
  useEffect(() => {
    const liveHash = typeof window !== "undefined" ? window.location.hash : s.browserHash;
    const hashMessageId = promoteLocationHashJump(
      s.selectedChannelId,
      liveHash,
      s.pendingMessageJumpRef.current,
    );
    if (!hashMessageId || !s.selectedChannelId) return;
    queueMessageJump(s.selectedChannelId, hashMessageId);
  }, [s.browserHash, s.pendingMessageJumpRef, queueMessageJump, s.selectedChannelId]);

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
    const jumpHash = pendingJumpForChannel
      ? `#message:${pendingJumpForChannel.messageId}`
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
    const jumpOutcome = landMessageJump(jumpHash, jumpTargetMessageId);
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
      // hold the target row visible long enough for the reader to find it.
      if (jumpTargetMessageId) {
        armMessageJumpHighlight(jumpTargetMessageId);
      }
      return;
    }

    // Follow-up evidence can be older than the initial history page. Pull
    // earlier pages (or seek by sequence) while the jump is armed so the
    // target can mount. Never fall through to scroll-to-bottom while armed.
    if (pendingJumpForChannel) {
      const targetIsLoaded = timeline.some(
        (item) => item.messageId === pendingJumpForChannel.messageId
      );
      if (!targetIsLoaded) {
        const evidenceSequence = pendingJumpForChannel.sequence;
        const earliestLoaded = earliestPositiveSequence(s.history);
        const canSeekBySequence =
          typeof evidenceSequence === "number" &&
          evidenceSequence > 0 &&
          (earliestLoaded === undefined || evidenceSequence < earliestLoaded);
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
          if (!s.olderLoading) handleTimelineLoadOlder();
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

      // The target is in React state but its row has not mounted yet. Keep the
      // jump armed for the next layout pass rather than scrolling to the tail.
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
      scrollTimelineToBottom(s.timelineScrollRef.current, s.messagesEndRef.current);
      s.timelinePinnedToBottomRef.current = true;
      if (channelOpenStillOwnsScroll) {
        // Renew rather than count frames: the open intent should outlive a slow
        // history stage, and expire once the channel stops changing.
        s.timelineBottomStickUntilRef.current = Date.now() + TIMELINE_BOTTOM_STICK_MS;
      } else if (tailChanged) {
        // Give newly appended live blocks a brief settle window so wrapped heights
        // and the in-flow tail draft stay anchored at the bottom after Virtuoso measures them.
        s.timelineBottomStickUntilRef.current = Math.max(s.timelineBottomStickUntilRef.current, Date.now() + 250);
      }
      settleTimelineBottom(s.selectedChannelId, liveHash);
    } else if (timelineRehydrated) {
      restoreTimelineScrollTop(s.timelineScrollRef.current, s.timelineScrollTopRef.current);
    }
  }, [
    armMessageJumpHighlight,
    s.browserHash,
    cancelMessageJump,
    handleTimelineLoadOlder,
    handleTimelineSeekForJump,
    s.hasOlderMessages,
    s.history,
    landMessageJump,
    latestTimelineItemId,
    settleMessageJump,
    s.loadingHistory,
    s.loadingWorkspace,
    s.messageJumpRevision,
    s.olderLoading,
    s.selectedChannelId,
    settleTimelineBottom,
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

  async function nameLocalMachine(name: string) {
    if (!s.token || !s.desktopContext?.machineId || s.localActionBusy) return;
    const machineId = s.desktopContext.machineId;
    setLocalActionBusy("machine:name");
    setLocalActionError(null);
    try {
      const result = await xmatrixApiRequest<{ machineId: string; name: string }>({
        url: WEB_PROXY_ROUTES.machine_name(machineId), token: s.token, method: "POST", body: { name: name.trim() },
      });
      if (result.machineId !== machineId || !result.name) throw new UserFacingProblem("Could not confirm this machine's name.");
      setLocalMachineName(result.name);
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
    void exchangeDesktopCliSession(s.token)
      .then((cliSession) => desktopBridge.saveCliSession?.(cliSession))
      .then(async () => {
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

    void s.desktopBridge.getUpdateStatus?.().then((status) => {
      if (!cancelled) setDesktopUpdateStatus(status);
    }).catch(() => undefined);

    void s.desktopBridge.getDaemonStatus?.().then((status) => {
      if (!cancelled) setDesktopDaemonStatus(status);
    }).catch(() => undefined);

    const unsubscribeUpdate = s.desktopBridge.onUpdateStatus?.((status) => {
      setDesktopUpdateStatus(status);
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

    setCheckingDesktopUpdates(true);
    try {
      const status = await s.desktopBridge.checkForUpdates();
      if (status) setDesktopUpdateStatus(status);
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
    if (!s.desktopBridge?.checkRuntime || s.localActionBusy) return;
    setLocalActionBusy(`runtime:${runtime}`);
    setLocalActionError(null);
    try {
      setRuntimeCheck(await s.desktopBridge.checkRuntime(runtime));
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
    setView(nextView);
    if (nextView !== "messages") {
      setSelectedChannelId(null);
      setMobileChannelDetailsOpen(false);
    }
    const viewPath = appViewPath(nextView === "messages" ? s.selectedChannel : null, nextView, s.currentSpaceId, s.spaces);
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
    setPendingExplicitSpaceId(spaceId);
    setWorkingSpaceId(spaceId);
    setView("messages");
    setSelectedChannelId(null);
    const nextPath = `${spaceAppPath(spaceId, s.spaces)}/channels`;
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

  function navigateToChannel(channelId: string, messageId?: string, sequence?: number) {
    const channelInState = s.realtimeChannels.get(channelId);
    const channel = channelInState || s.channelsRef.current.find((current) => current.id === channelId);
    if (!channel) return;
    setComposingConversation(false);
    if (!messageId && pointerActivationAlreadyHandled(channelId)) return;
    // Focus stamps the incoming history refs before send(), while the route
    // still shows the old screen. Decide whether to push before that stamp.
    const changingChannel = s.selectedChannelIdRef.current !== channelId;
    if (s.viewRef.current === "messages") {
      sendHumanChannelFocus({
        channelId,
        socket: s.relaySocketRef.current,
        connected: s.relayPushConnectedRef.current,
        selectedChannelIdRef: s.selectedChannelIdRef,
        historyChannelIdRef: s.historyChannelIdRef,
        lastHumanFocusRequestRef: s.lastHumanFocusRequestRef,
        channelLive: s.channelLive,
      });
    }
    const navigationSpaces = channelInState ? s.spaces : s.spacesRef.current;

    const nextPath = `${channelAppPath(channel, navigationSpaces)}${messageId ? `#message:${messageId}` : ""}`;
    const commitNavigation = () => {
      const hasImmediateHistory = Boolean(
        s.mobileListFixture?.history[channelId] || s.historyBook.has(channelId)
      );
      setView("messages");
      setMobileChannelDetailsOpen(false);
      setPendingExplicitSpaceId(channel.spaceId);
      setWorkingSpaceId(channel.spaceId);
      setHistoryError(null);
      setLoadingHistory(!hasImmediateHistory);
      setSelectedChannelId(channelId);
      s.viewRef.current = "messages";
      s.selectedChannelIdRef.current = channelId;
      setWorkspaceSearchOpen(false);
      if (!messageId && !s.isMobileViewportRef.current) {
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
      // The entry keeps Next.js's router state, so the router does not follow.
      pushBrowserPath(nextPath, {});
      setBrowserPath(nextPath);
    };
    if (changingChannel) {
      runMobileScreenTransition("forward", commitNavigation);
    } else {
      commitNavigation();
    }
    if (messageId) {
      // Arm a distinct jump intent every time — including when the channel is
      // already open. Clearing browserHash after the first landing would
      // otherwise make a second follow-up click a no-op.
      queueMessageJump(channelId, messageId, sequence);
    } else {
      cancelMessageJump();
    }
  }

  const copyChannelLink = useCallback(async (channel: ChannelSnapshot): Promise<void> => {
    await copyTextToClipboard(absoluteChannelUrl(channel, s.spacesRef.current));
  }, [s.spacesRef]);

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
   * Its history, its focus and the messages sent to it wait for `created`; a
   * create that fails takes it away again.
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
    const settled = () => {
      s.channelCreationsRef.current.delete(channel.id);
      pendingEmbedChannelCreateRef.current.delete(channel.id);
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
    show((current) => replaceChannel(current, channel));
    s.broadcastChannelUpsert(channel);
    const created = createConversation({ ...request, token, requestKey }).then((committed) => {
      show((current) => replaceChannel(current, committed));
      s.broadcastChannelUpsert(committed);
      settled();
      // The Hub's answer says it exists: the lists take it now, whatever the socket hears.
      announceCatalogChange({ kind: "structure", spaceId: committed.spaceId });
      return committed;
    }, (error: unknown) => {
      show((current) => current.filter((item) => item.id !== channel.id));
      s.broadcastChannelDelete(channel.id);
      if (s.selectedChannelIdRef.current === channel.id) setSelectedChannelId(null);
      settled();
      throw error;
    });
    s.channelCreationsRef.current.set(channel.id, created);
    s.setCreatingChannelIds((current) => new Set(current).add(channel.id));
    return { channel, created };
  }

  /** A message sent as the composer sends it: shown at once, and kept to send again if it fails. */
  const sendInConversation = async (channel: ChannelSnapshot, body: string,
    selections: AgentInvocationSelection[] = []) => {
    const invocationSelections = await invocationSelectionsEnvelope(body, selections, channel.spaceId);
    return deliverOutgoingMessage(channel, { body, attachments: [], appMentions: parseAppMentions(body, APP_CONNECTORS),
      ...(invocationSelections ? { invocationSelections } : {}) });
  };

  const { openPage, closePage, internalPageLink, startPageConversation, openPageConversation,
    closePageConversation } = pageShellActions({
    token: s.token, user: s.user, view: s.view, beginConversation, selectedPageId: s.selectedPageId, selectedChannelId: s.selectedChannelId, currentSpaceId: s.currentSpaceId, spaces: s.spaces, setView,
    setSelectedPageId: s.setSelectedPageId, setSelectedChannelId, setBrowserPath,
    focusComposer: (channelId: string) => composerDraftAtom.focusChannel(channelKey(channelId)),
    seedComposer,
    jumpToMessage: queueMessageJump,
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

  /** A passage of a message, quoted with a link back to the message. */
  function messagePassageQuote(source: ChannelSnapshot, message: TimelineItem, messageId: string, quote: string): DiscussionQuote {
    const href = `${absoluteChannelUrl(source, s.spacesRef.current)}#message:${encodeURIComponent(messageId)}`;
    return discussionQuote(quote, { label: `${message.author} in #${channelTitle(source)}`, href }, false);
  }

  /** Puts a quote into a composer's draft as a block (composer-blocks.ts), where the next message carries it. */
  function quoteIntoComposer(channelId: string, quote: DiscussionQuote) {
    const key = channelKey(channelId);
    const liveCursor = composerDraftAtom.readLiveCursor(key);
    const next = composerDraftAtom.updateChannel(
      key,
      (draft) =>
        insertQuote(
          liveCursor !== undefined ? patchDraft(draft, { cursor: liveCursor }) : draft,
          quote.text,
          { label: quote.label, href: quote.href },
        ),
      { persist: "debounced" },
    );
    composerDraftAtom.syncSurfaceAfterInsert(key, {
      cursor: next.cursor,
      text: next.text,
      completion: "dismiss",
    });
  }

  /**
   * A conversation started from a passage of a message (selection-discussion.ts).
   * It opens holding the passage and a link back to the message, is as open as
   * the conversation it came from, and is linked to the same pages, so it
   * inherits their context as that conversation does. Its first message names
   * it by what was written; until then the passage does.
   */
  async function discussMessagePassage(message: TimelineItem, quote: string) {
    const sourceId = message.channelId ?? s.selectedChannelIdRef.current;
    const source = s.channelsRef.current.find((channel) => channel.id === sourceId);
    const token = s.token;
    if (!token || !s.user || !source || !message.messageId) return;
    const failed = (err: unknown) => setHistoryError(userErrorMessage(err, "Couldn't start the conversation"));
    try {
      const messageId = message.messageId;
      const { channel, created } = await beginConversation({ spaceId: source.spaceId,
        memberName: s.user.name || s.user.email || "Human", name: discussionTitle(quote), mode: source.mode,
        metadata: { fromChannelId: source.id, fromMessageId: messageId, autoName: true } });
      // The new conversation's draft opens holding the passage as its first block, to write after.
      const passage = messagePassageQuote(source, message, messageId, quote);
      composerDraftAtom.updateChannel(
        channelKey(channel.id),
        (draft) => editText(draft, discussionHead(passage.text, passage)),
        { persist: "immediate" },
      );
      // Beside a page it opens beside the page, as a discussion of the page does.
      if (s.viewRef.current === "pages" && s.selectedPageId) openPageConversation(channel.id, { focus: true });
      else navigateToChannel(channel.id);
      // It is linked to the pages the conversation it came from is about, once it exists.
      void Promise.all([created, pageApi.links(source.spaceId, token, { conversationId: source.id })])
        .then(([, { links }]) => {
          const places = new Map(links.filter((link) => !link.resolvedAt)
            .map((link) => [`${link.pageId}\u0000${link.blockId}`, link] as const));
          return Promise.all([...places.values()].map((link) => pageApi.link(source.spaceId, token, {
            conversationId: channel.id, pageId: link.pageId, ...(link.blockId ? { blockId: link.blockId } : {}) })));
        }).catch(failed);
    } catch (err) {
      failed(err);
    }
  }

  const handleTimelineDiscussPassage = useStableCallback((message: TimelineItem, quote: string) => {
    void discussMessagePassage(message, quote);
  });

  /** A passage of a message, as a quote in its own conversation's composer, carried by the next message sent there. */
  const handleTimelineQuotePassage = useStableCallback((message: TimelineItem, quote: string) => {
    const sourceId = message.channelId ?? s.selectedChannelIdRef.current;
    const source = s.channelsRef.current.find((channel) => channel.id === sourceId);
    if (!source || !message.messageId) return;
    quoteIntoComposer(source.id, messagePassageQuote(source, message, message.messageId, quote));
    composerDraftAtom.focusChannel(channelKey(source.id));
  });

  /**
   * A passage of the web page the person is reading, handed over by the
   * extension's side panel (lib/extension-embed.ts). It is quoted in the open
   * conversation, or opens a new conversation named by it whose draft holds
   * it with a link back to the page, as a passage of a message does.
   */
  // Passages that came while the app was still signing in or choosing its Space.
  const pendingWebPassagesRef = useRef<EmbedPassage[]>([]);
  // 0ms optimistic conversation starts queued if auth/space finishes hydrating a moment later.
  const pendingEmbedStartRef = useRef<EmbedStartConversation | null>(null);
  // Raw user-typed text per pending send so 404 recovery restores only what they typed (never double-quoted).
  const rawComposerBodyByClientIdRef = useRef(new Map<string, string>());
  const webPassageTargetReady = Boolean(s.token && s.user && s.currentSpaceId);

  const handleWebPassage = useStableCallback(async (passage: EmbedPassage) => {
    // The side panel / inline thread often opens with the passage: wait for session, Space, and (for target="current") the open channel.
    if (!s.token || !s.user || !s.currentSpaceId || (passage.target === "current" && !s.selectedChannelIdRef.current)) {
      pendingWebPassagesRef.current = [...pendingWebPassagesRef.current.slice(-4), passage];
      return;
    }
    const quote = discussionQuote(passage.text.trim() || passage.label,
      { label: passage.label || new URL(passage.href).host, href: passage.href }, false);
    const openChannelId = s.selectedChannelIdRef.current;
    if (passage.target === "current" && openChannelId) {
      const openKey = channelKey(openChannelId);
      if (passage.implicit) {
        composerDraftAtom.updateChannel(openKey, (draft) => patchDraft(draft, { implicitWebQuote: quote }), { persist: "none" });
        return;
      }
      composerDraftAtom.updateChannel(openKey, (draft) => patchDraft(draft, { implicitWebQuote: null }), { persist: "none" });
      quoteIntoComposer(openChannelId, quote);
      // In the narrow panel the list may be showing: the quote is seen in its conversation.
      navigateToChannel(openChannelId);
      if (passage.focus !== false) composerDraftAtom.focusChannel(openKey);
      return;
    }
    try {
      const { channel } = await beginConversation({ spaceId: s.currentSpaceId,
        memberName: s.user.name || s.user.email || "Human", name: discussionTitle(quote.text), mode: "open",
        metadata: { autoName: true } });
      const nextKey = channelKey(channel.id);
      composerDraftAtom.updateChannel(
        nextKey,
        (draft) => editText(draft, discussionHead(quote.text, quote)),
        { persist: "immediate" },
      );
      navigateToChannel(channel.id);
      composerDraftAtom.focusChannel(nextKey);
    } catch (err) {
      setHistoryError(userErrorMessage(err, "Couldn't start the conversation"));
    }
  });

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

  useEffect(() => subscribeEmbedPassages((passage) => void handleWebPassage(passage)), [handleWebPassage]);
  useEffect(() => subscribeEmbedStartConversation((start) => void handleEmbedStartConversation(start)), [handleEmbedStartConversation]);
  useEffect(() => subscribeEmbedClearPassage(() => {
    composerDraftAtom.update(clearAllImplicitWebQuotes, { persist: "none" });
  }), [composerDraftAtom]);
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

  useEffect(() => {
    if (!webPassageTargetReady || pendingWebPassagesRef.current.length === 0) return;
    const pending = pendingWebPassagesRef.current;
    pendingWebPassagesRef.current = [];
    void (async () => {
      for (const passage of pending) await handleWebPassage(passage);
    })();
  }, [webPassageTargetReady, s.selectedChannelId, handleWebPassage]);

  function openInternalAppLink(href: string): boolean {
    const pageLink = internalPageLink(href, appAddressHref());
    if (pageLink) {
      openPage(pageLink);
      return true;
    }
    const internalLink = parseInternalChannelLink(href, appAddressHref());
    if (internalLink) {
      void openInternalChannelLink(internalLink);
      return true;
    }
    return false;
  }

  async function openInternalChannelLink(link: {
    spaceKey: string | null;
    channelKey: string;
    messageId?: string;
  }): Promise<void> {
    const currentSpaces = s.spacesRef.current;
    const currentChannels = s.channelsRef.current;
    const currentSpaceId = resolveSpaceRouteKey(currentSpaces, link.spaceKey);
    const currentChannel = resolveChannelRouteKey(currentChannels, link.channelKey, currentSpaceId);
    if (currentChannel) {
      setHistoryError(null);
      navigateToChannel(currentChannel.id, link.messageId);
      return;
    }

    if (!s.token) {
      setHistoryError("Sign in to open this channel link.");
      return;
    }

    try {
      const [nextChannels, nextSpaces] = await Promise.all([
        fetchChannels(s.token),
        fetchSpaces(s.token),
      ]);
      const nextSpaceId = resolveSpaceRouteKey(nextSpaces, link.spaceKey);
      const nextChannel = resolveChannelRouteKey(nextChannels, link.channelKey, nextSpaceId);
      if (!nextChannel) {
        setHistoryError("This channel does not exist or you do not have access to it.");
        return;
      }

      setChannels(nextChannels);
      s.spacesRef.current = nextSpaces;
      setSpaces(s.spacesRef.current);
      setHistoryError(null);
      navigateToChannel(nextChannel.id, link.messageId);
    } catch (error) {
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
  async function createNewConversation(body: string, mode: "open" | "closed", failed?: (error: unknown) => void) {
    if (!s.token || !s.user || !s.currentSpaceId) throw new UserFacingProblem("Choose a Space first");
    const { channel, created } = await beginConversation({
      spaceId: s.currentSpaceId,
      memberName: s.user.name || s.user.email || "Human",
      body,
      mode,
      ...(isExtensionCompanion() ? { metadata: { createdBy: "chrome-extension" } } : {}),
    });
    created.catch((error: unknown) => failed?.(error));
    return channel;
  }

  /* The conversation opens as soon as it exists and its first message shows
     there as pending, as any send does; the shell's own send reads the
     selected conversation from React state, which has not settled in the tick
     after a create, so the message is delivered to the created channel. */
  async function sendNewConversationMessage(
    channel: ChannelSnapshot,
    snapshot: ComposerSendSnapshot,
    options?: { clientMessageId?: string },
  ) {
    if (!s.token) throw new UserFacingProblem("Sign in again to send");
    setChannels((current) => replaceChannel(current, channel));
    setComposingConversation(false);
    setPendingExplicitSpaceId(channel.spaceId);
    setWorkingSpaceId(channel.spaceId);
    setSelectedChannelId(channel.id);
    setView("messages");
    const nextPath = channelAppPath(channel, s.spaces);
    pushBrowserPath(nextPath);
    setBrowserPath(nextPath);
    return deliverOutgoingMessage(channel, {
      body: snapshot.body,
      attachments: snapshot.attachments,
      uploads: snapshot.uploads,
      invocationSelections: snapshot.invocationSelections,
      ...(snapshot.launch === false ? { launch: false } : {}),
      ...(snapshot.pendingLaunch ? { pendingLaunch: snapshot.pendingLaunch } : {}),
      appMentions: parseAppMentions(snapshot.body, APP_CONNECTORS),
    }, undefined, options);
  }


  async function updateChannelVisibility(
    channel: ChannelSnapshot,
    mode: ChannelCreateMode
  ) {
    if (!s.token || s.updatingChannelVisibilityId || channel.mode === mode) return;
    if (
      mode === "closed" &&
      !window.confirm(
        `Make #${channelTitle(channel)} private? Space members without explicit channel access will lose access immediately.`
      )
    ) {
      return;
    }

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

  async function createSpace(nameOverride?: string, options?: { select?: boolean }) {
    if (!s.token || s.creatingSpace) return;
    const name = (nameOverride ?? s.newSpaceName).trim();
    if (!name) {
      setSpacesError("Workspace name is required");
      return;
    }

    setCreatingSpace(true);
    setSpacesError(null);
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
        setSpaces((current) => replaceSpace(current, payload.space!));
        if (options?.select) {
          const nextSpaces = replaceSpace(s.spaces, payload.space);
          setPendingExplicitSpaceId(payload.space.id);
          setWorkingSpaceId(payload.space.id);
          setView("messages");
          setSelectedChannelId(null);
                const nextPath = `${spaceAppPath(payload.space.id, nextSpaces)}/channels`;
          pushBrowserPath(nextPath);
          setBrowserPath(nextPath);
          setBrowserHash("");
        }
      }
      if (!nameOverride) setNewSpaceName("");
      return payload.space;
    } catch (err) {
      setSpacesError(userErrorMessage(err, "Couldn't create the Space"));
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
      applyChannelHistory(
        channelId,
        onlinePage.messages,
        onlinePage.hasMore,
      );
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
      );
      setHistoryError(null);
      // Force the jump layout effect to re-run after the seek page lands.
      bumpMessageJumpRevision();
    } catch {
      // Leave the jump armed (unless aborted by leaving channel); layout effect may page older or wait.
    } finally {
      finishMessageJumpSeek(requestId);
    }
  }

  async function loadOlderMessages() {
    if (
      !s.token ||
      !s.selectedChannel ||
      s.history.length === 0 ||
      s.olderLoading ||
      olderHistoryLoadInFlightRef.current ||
      !s.hasOlderMessages
    ) return;

    const beforeSequence = earliestPositiveSequence(s.history);
    if (beforeSequence === undefined) return;
    olderHistoryLoadInFlightRef.current = true;
    setOlderLoading(true);
    try {
      const olderPage = await fetchChannelHistory(s.token, s.selectedChannel.id, {
        limit: OLDER_HISTORY_LIMIT,
        beforeSequence,
      });
      if (s.selectedChannelIdRef.current !== s.selectedChannel.id) return;
      // On iPhone the page goes in once the reader's flick has stopped: the
      // list keeps their place with a scroll, and one mid-flick blanks the screen.
      const scrollRoot = s.timelineScrollRef.current;
      if (SCROLLING_MOVES_NO_ROWS && scrollRoot) {
        await timelineScrollRest(scrollRoot);
        if (s.selectedChannelIdRef.current !== s.selectedChannel.id) return;
      }
      mergeAndRememberChannelHistory(
        s.selectedChannel.id,
        olderPage.messages,
        olderPage.hasMore,
      );
      setHistoryError(null);
    } catch (err) {
      setHistoryError(userErrorMessage(err, "Couldn't load earlier messages"));
    } finally {
      olderHistoryLoadInFlightRef.current = false;
      setOlderLoading(false);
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
    if (!s.token || lifecycleRequestInFlight(instance.id)) return;
    const liveAgent = s.realtimeAgents.get(agentId);
    const body = agentInstanceStopBody(liveAgent, instance, agentLabel);
    if (!body) {
      setLifecycleError("This instance has no channel address to stop.");
      return;
    }
    void sendLifecycleMention(body, instance.id, s.setStoppingAgentInstanceIds);
  }

  /** Posts one lifecycle mention while `setBusy` marks that Instance busy. */
  async function sendLifecycleMention(
    body: string,
    instanceId: string,
    setBusy: Dispatch<SetStateAction<ReadonlySet<string>>>,
    fallbackError: Parameters<typeof userErrorMessage>[1] = "Couldn't send the request to the Agent",
  ) {
    setBusy((busy) => withBusyInstance(busy, instanceId, true));
    setLifecycleError(null);
    try {
      await sendChannelMessage({ body });
    } catch (err) {
      setLifecycleError(userErrorMessage(err, fallbackError));
    } finally {
      setBusy((busy) => withBusyInstance(busy, instanceId, false));
    }
  }

  /** Whether this Instance already has a stop or reborn being sent. */
  function lifecycleRequestInFlight(instanceId: string): boolean {
    return s.stoppingAgentInstanceIds.has(instanceId) || s.reborningAgentInstanceIds.has(instanceId);
  }

  function lifecycleControlBlocked(instanceId: string): boolean {
    return !s.token || !s.selectedChannel || !s.canUseSelectedChannel || lifecycleRequestInFlight(instanceId);
  }

  /** The Agent name a lifecycle mention addresses, without a leading @. */
  function lifecycleMentionName(agentId: string, agentLabel: string): string {
    const agent = s.realtimeAgents.get(agentId);
    return (agent?.name || agentLabel).trim().replace(/^[@＠]/, "");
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

    await sendLifecycleMention(`@${mentionName}:${channelInstanceId}:reborn`, instance.id,
      setReborningAgentInstanceIds);
  }

  /** Fills `@<name>:<n>:handoff:@` into the composer so the person can pick a
   *  successor, parameters, and optional instructions before sending. */
  function handoffAgentInstance(
    agentId: string,
    instance: SerializedAgentInstance,
    agentLabel: string,
  ) {
    if (!s.canUseSelectedChannel) return;

    const channelInstanceId = instance.channelInstanceId?.trim();
    const mentionName = lifecycleMentionName(agentId, agentLabel);
    if (!channelInstanceId || !/^[1-9]\d*$/.test(channelInstanceId) || !mentionName || mentionName.toLowerCase() === "xmatrix") {
      setLifecycleError("This instance cannot be handed off from the work controls.");
      return;
    }

    const channelId = s.selectedChannelIdRef.current;
    if (!channelId) return;
    s.setAgentTraceTarget(null);
    updateSelectedChannelDraft(
      channelId,
      (draft) => insertHandoff(draft, `${mentionName}:${channelInstanceId}`),
      "reopen",
    );
  }

  async function rebornMessageSender(message: TimelineItem) {
    if (!s.token || !s.selectedChannel || !s.canUseSelectedChannel) return;

    const instance = message.senderInstanceId
      ? s.realtimeChannels.get(message.channelId ?? "")?.presence?.instances.get(presenceInstanceId(message.senderInstanceId))
      : undefined;
    const rebornBody = rebornBodyForMessageSender(message, instance?.rest || instance?.offlineReason ? undefined : instance?.status);
    if (!rebornBody) {
      setLifecycleError("This message sender cannot be reborn.");
      return;
    }

    const busyKey = message.senderInstanceId || message.senderMention || message.messageId || message.author;
    if (lifecycleRequestInFlight(busyKey)) return;
    await sendLifecycleMention(rebornBody, busyKey, setReborningAgentInstanceIds, "Couldn't restart the Agent");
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
    if (!s.token || !s.selectedChannel || !s.canUseSelectedChannel) {
      return;
    }

    // Capture target channel & draft snapshot BEFORE any await so channel switches
    // or mid-send typing can never clear another channel or lose newly typed text.
    const fromComposer = !summon?.body;
    const channel =
      (composerSnapshot?.channelId
        ? s.channelsRef.current.find((candidate) => candidate.id === composerSnapshot.channelId)
        : undefined) ?? s.selectedChannel;
    const channelId = channel.id;
    const targetKey = channelKey(composerSnapshot?.draftIdentity ?? channelId);
    const currentDraft = composerDraftAtom.read(targetKey);

    let body = summon?.body ?? composerSnapshot?.body ?? currentDraft.text;
    const sentRawText = composerSnapshot?.rawText ?? currentDraft.text;
    const attachments = fromComposer
      ? (composerSnapshot?.attachments ?? [...currentDraft.attachments])
      : [];
    const uploads = fromComposer ? composerSnapshot?.uploads : undefined;
    const pendingLaunch = fromComposer ? composerSnapshot?.pendingLaunch : undefined;
    const afterMessageId = fromComposer ? composerSnapshot?.afterMessageId : undefined;
    const replySnapshot = fromComposer && s.historyRenderAuthorized
      ? (composerSnapshot?.replyTarget !== undefined ? composerSnapshot.replyTarget : currentDraft.replyTarget)
      : null;
    if (!body.trim() && attachments.length === 0 && !uploads?.length) {
      return;
    }

    const rawComposerBody = body;
    let invocationSelections = fromComposer ? composerSnapshot?.invocationSelections : undefined;
    const pendingQuote = fromComposer ? currentDraft.implicitWebQuote : null;
    if (fromComposer && body.trim() && pendingQuote) {
      try {
        const quoted = await prependQuotePreservingInvocations(body, invocationSelections, pendingQuote, channel.spaceId);
        composerDraftAtom.updateChannel(targetKey, (draft) => patchDraft(draft, { implicitWebQuote: null }), { persist: "none" });
        body = quoted.body;
        invocationSelections = quoted.invocationSelections;
      } catch (err) {
        setHistoryError(userErrorMessage(err, MESSAGE_SEND_FAILED_FALLBACK) ?? null);
        return;
      }
    }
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
    return await deliverOutgoingMessage(channel, {
      body, invocationSelections,
      ...(fromComposer && composerSnapshot?.launch === false ? { launch: false } : {}),
      ...(pendingLaunch ? { pendingLaunch } : {}),
      ...(afterMessageId ? { afterMessageId } : {}),
      ...(underMessageId ? { underMessageId } : {}),
      attachments, uploads, replyToMessageId, replyTo, appMentions,
    }, fromComposer ? rawComposerBody : undefined, fromComposer && composerSnapshot?.silentPending ? { silentPending: true } : undefined);
  }

  /** Shows the message as pending in its channel at once, then appends it. */
  async function deliverOutgoingMessage(
    channel: ChannelSnapshot,
    { body, invocationSelections, launch, pendingLaunch, attachments, uploads, replyToMessageId, replyTo, afterMessageId, underMessageId, appMentions }:
      Pick<OutgoingMessage, "body" | "invocationSelections" | "launch" | "pendingLaunch" | "attachments" | "uploads" | "replyToMessageId" | "replyTo" | "afterMessageId" | "underMessageId" | "appMentions">,
    rawComposerBody?: string,
    options?: { clientMessageId?: string; silentPending?: boolean },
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
      ...(pendingLaunch ? { pendingLaunch } : {}),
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
    if (isExtensionCompanion() && attachments.length === 0 && !uploads?.length && !pendingLaunch) {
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
    if (!options?.silentPending) {
      setOutgoingMessages((current) => [...current, outgoing]);
      s.broadcastOutgoingUpsert(outgoing);
    }
    return attemptOutgoingSend(s.token, channel, outgoing, options?.silentPending ? { silentPending: true } : undefined);
  }

  /**
   * One attempt at appending a pending row. Sending again runs it under the same clientMessageId.
   * Answers the stored message's id, or null when the row stayed unsent or unconfirmed.
   */
  async function attemptOutgoingSend(
    token: string,
    channel: ChannelSnapshot,
    outgoing: OutgoingMessage,
    options?: { silentPending?: boolean },
  ): Promise<string | null> {
    const { clientMessageId, replyToMessageId, afterMessageId, underMessageId, sentAt, uploads, pendingLaunch, metadata } = outgoing;
    let { body, invocationSelections, launch, attachments, appMentions } = outgoing;
    const channelId = channel.id;
    try {
      // Channel creation, in-flight uploads, and a handed-over composer Jev
      // decision all finish in parallel so Send never waits sequentially.
      const [, settledAttachments, settledLaunch] = await Promise.all([
        s.channelCreationsRef.current.get(channelId),
        uploads?.length ? settleSentUploads(attachments, uploads) : Promise.resolve(attachments),
        pendingLaunch ? pendingLaunch.result() : Promise.resolve(null),
      ]);
      // Gone while its files uploaded or its launch was decided: nothing is left to send. A message
      // that waited on neither was added this turn, before the list the ref mirrors has rendered it.
      if ((uploads?.length || pendingLaunch) &&
          !s.outgoingMessagesRef.current.some((item) => item.clientMessageId === clientMessageId)) return null;
      let changedOutgoing = false;
      if (uploads?.length) {
        attachments = settledAttachments;
        // The row now holds the files as the message will, and a resend reuses them.
        for (const upload of uploads) upload.release();
        s.outboundPreviewByClientIdRef.current.set(clientMessageId, { sentAt, attachments });
        changedOutgoing = true;
      }
      if (pendingLaunch && settledLaunch) {
        const applied = applyComposerLaunchToSend({
          body,
          intent: pendingLaunch.intent,
          preview: settledLaunch.preview,
          overrides: settledLaunch.overrides,
          registrations: pendingLaunch.registrations,
        });
        body = applied.body;
        if (applied.launch === false) launch = false;
        if (applied.rewritten) invocationSelections = undefined;
        appMentions = parseAppMentions(body, APP_CONNECTORS);
        changedOutgoing = true;
      }
      if (changedOutgoing) {
        const nextAttachments = attachments;
        const nextBody = body;
        const nextLaunch = launch;
        const nextSelections = invocationSelections;
        const nextAppMentions = appMentions;
        setOutgoingMessages((current) => current.map((item) =>
          item.clientMessageId === clientMessageId
            ? {
              ...item,
              body: nextBody,
              invocationSelections: nextSelections,
              ...(nextLaunch === false ? { launch: false } : {}),
              attachments: nextAttachments,
              appMentions: nextAppMentions,
              uploads: undefined,
              pendingLaunch: undefined,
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
      return null;
    }
  }

  /** Send again, or drop, a row of the reader's own that did not go out. */
  function resolveUnsentMessage(message: TimelineItem, action: UnsentMessageAction) {
    const outgoing = s.outgoingMessagesRef.current.find((item) => item.clientMessageId === message.clientMessageId);
    if (!outgoing || outgoing.status === "pending") return;
    if (action === "discard") {
      outgoing.pendingLaunch?.cancel();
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

  /** Whether the answer was posted; a card stays open when it was not. */
  async function sendQuestionnaireAnswer(message: TimelineItem, answer: QuestionnaireAnswer): Promise<boolean> {
    if (!s.token || !message.channelId || !message.messageId || !answer.body.trim()) return false;

    queueChannelTimelineScroll(message.channelId);
    setHistoryError(null);
    try {
      const res = await fetch(WEB_PROXY_ROUTES.channel_messages(message.channelId), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${s.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(questionnaireAnswerPayload(message, answer)),
        cache: "no-store",
      });
      await requireResponseOk(res);
      const payload = (await res.json()) as { message?: unknown; channel?: ChannelSnapshot };
      if (isValidChannelMessage(payload.message)) {
        mergeAndRememberChannelHistory(message.channelId, [payload.message]);
        if (s.selectedChannelIdRef.current === message.channelId) {
          queueChannelTimelineScroll(message.channelId);
        }
        markChannelReadToSequence(message.channelId, payload.message.sequence);
      } else if (payload.message) {
        void refreshSelectedHistory();
      }
      if (payload.channel) {
        setChannels((current) => replaceChannel(current, payload.channel!));
      }
      return true;
    } catch (err) {
      setHistoryError(userErrorMessage(err, "Couldn't send your answer"));
      // A card the Hub already settled refuses the answer; reading it again
      // shows the card as answered or withdrawn.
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
  async function changeMessageInSelectedChannel(
    message: TimelineItem,
    change: (accessToken: string, channelId: string, messageId: string) => Promise<ChannelMessage>,
  ) {
    const channel = s.selectedChannel;
    if (!s.token || !channel || !message.messageId || message.isEvent) return;

    try {
      const updatedMessage = await change(s.token, channel.id, message.messageId);
      mergeAndRememberChannelHistory(channel.id, [updatedMessage]);
      setHistoryError(null);
    } catch (err) {
      setHistoryError(userErrorMessage(err, "Couldn't update the message"));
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
  ) {
    const channel = s.selectedChannel;
    await changeMessageInSelectedChannel(
      message,
      async (accessToken, channelId, messageId) => {
        const existingAttachments = message.attachments ?? [];
        const newAttachments = options?.attachments ?? [];
        const allAttachments = [...existingAttachments, ...newAttachments];
        const normalized = newAttachments.length > 0 || body.includes("](attachment:")
          ? sentPictures(
              { body, selections: options?.selections ? [...options.selections] : [] },
              (ref) => {
                if (/^[1-9][0-9]*$/u.test(ref)) {
                  const idx = Number(ref);
                  return idx >= 1 && idx <= allAttachments.length ? idx : undefined;
                }
                const at = allAttachments.findIndex((item) => item.id === ref);
                return at < 0 ? undefined : at + 1;
              },
            )
          : { body, selections: options?.selections ? [...options.selections] : [] };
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
        }
        const invocationSelections = normalized.selections.length && channel
          ? await invocationSelectionsEnvelope(normalized.body, normalized.selections, channel.spaceId)
          : undefined;
        return updateChannelMessage(accessToken, channelId, messageId, normalized.body, {
          notifyAgents: options?.notifyAgents,
          ...(options?.baseBody !== undefined ? { baseBody: options.baseBody } : {}),
          ...(invocationSelections ? { invocationSelections } : {}),
        });
      },
    );
  }

  async function recallMessage(message: TimelineItem) {
    await changeMessageInSelectedChannel(message, recallChannelMessage);
  }

  async function undoBlockMessage(
    message: TimelineItem,
    options?: { targetRevision?: number; expectedEntityVersion?: number },
  ) {
    const channel = s.selectedChannel;
    if (!s.token || !channel || !message.messageId || message.isEvent) return;
    const updatedMessage = await undoChannelMessage(s.token, channel.id, message.messageId, options);
    mergeAndRememberChannelHistory(channel.id, [updatedMessage]);
    setHistoryError(null);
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
    handleTimelineReact,
    handleTimelineEdit,
    handleTimelineRecall,
    handleTimelineUndoBlock,
    handleTimelineUnsentAction,
    handleTimelineReply,
    handleTimelineJumpToMessage,
    handleTimelineOpenThread,
    handleTimelineDiscussPassage,
    handleTimelineQuotePassage,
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
    sendNewConversationMessage,
    updateChannelVisibility,
    createSpace,
    createSpaceInviteCode,
    inviteSpaceMembers,
    updateSpaceMemberRole,
    removeSpaceMember,
    stopAgentInstance,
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
