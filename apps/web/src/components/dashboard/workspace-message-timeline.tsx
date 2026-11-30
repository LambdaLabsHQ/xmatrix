"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { messageMachineIdentity, registrationMachineBusy, registrationMachineName } from "./machine-name-presentation";
import { AttachmentLightbox, ImageGalleryLightbox, LIGHTBOX_BUTTON_CLASS, type GalleryImage } from "./attachment-lightbox";
import { MediaDownloadProgress, MediaPlayer, MessageVideoAttachment } from "./media-player";
import { AgentIdentityLabels } from "./agent-identity-labels";
import { BranchBadge, tagClass } from "./status-tag";
import { messageLinkOriginLabel, messageLinkOriginTitle, type MessageLinkOrigin } from "./message-link-origin";

import { sha256 } from "@noble/hashes/sha2.js";

import { attachmentKind, playableMediaKind, harnessSignedOutNoticeOf, machineOfflineNoticeOf, nonOperationalMentionRanges, lowercaseHex, messageExternalAppSource, onboardingStageOf } from "@xmatrix/protocol";
import { userErrorMessage } from "@/lib/user-facing-error";
import { openWebPageLink } from "@/lib/extension-embed";
import { clearSelectionWithin } from "@/lib/clear-selection-within";
import { sameValue, shareByKey } from "../../lib/same-value";

import { MESSAGE_SURFACE_METRICS_EVENT, messageSurfaceOf } from "./message-surface-metrics";

import {
  clearMessageAttachmentMediaProgress,
  commitMessageAttachmentMedia,
  noteMessageAttachmentMediaProgress,
  holdMessageAttachmentMediaStore,
  letGoMessageAttachmentMediaStore,
  messageAttachmentMediaStoreFor,
} from "./message-attachment-media-store";

import {
  type AgentTraceTarget,
} from "./workspace-shell-message-model";

import { useMessageSenderStatus } from "./realtime-message-avatar";
import { EventCard } from "./event-card";
import { ConnectorReceiptCard } from "./connector-receipt-card";
import { SettingsCard } from "./settings-card";
import { RealtimeChannelsContext, RealtimeEventsContext, useChannelWithInstanceIdentities,
  useRealtimeChannelSelection } from "./realtime-channels";
import { createAgentWorkSelection, agentWorkCanReborn, type AgentWorkView } from "./agent-work-view";

import { LiquidGlassPill, PaperPopover } from "@/components/ui/material-surfaces";
import { statusInkClass } from "@/components/ui/status-tone";

import {
  RichMessageContent,
  prepareRichMessageContent,
  messageMarkdownComponents,
} from "./workspace-shell-rich-message";

import {
  COUNT_CHIP_MATERIAL_CLASS,
  EVENT_ICONS,
  QUICK_REACTION_EMOJIS,
  TIMELINE_OPENING_ROW_MIN_PX,
  TIMELINE_OPENING_TAIL_ROWS,
  TIMELINE_VIRTUAL_MIN_OVERSCAN_ITEMS,
  TIMELINE_VIRTUAL_VIEWPORT_PRELOAD_PX,
} from "./workspace-shell-constants";

import {
  createMessageMarkdownComponents,
  isLongMessageBody,
} from "./workspace-shell-formatters";

import {
  type MessageRowChannel, type MessageRowProps,
  attachmentDownloadHref,
  attachmentDownloadName,
  loadAttachmentBlob,
  attachmentSource,
  canMentionMessageSender,
  canRebornMessageSender,
  clearMessageLongPress,
  copyImageAttachmentToClipboard,
  copyTextToClipboard,
  fixedContainingBlockRect, centeredToolbarPosition, morphPanelPosition, observeToolbarLayout,
  isMessageActionBypassTarget,
  isTimelineNearBottom,
  presentationAttachmentKind,
  productMessageAttachmentMediaClient,
  relayV2AttachmentMediaIdentity,
  resolveTimelineAnchor,
  timelineRowIsInFullView,
  timelineRowIsOnScreen,
  timelineRowIsSettled,
  useStableCallback,
} from "./workspace-shell-helpers";

import {
  isThreadChannel,
} from "./workspace-shell-helpers-extra";

import { threadChipState } from "./thread-chip-state";
import { MessageHoverToolbar } from "./message-hover-toolbar";
import { parsePresentedRoutingDecision, RoutingDecisionBoard } from "./routing-decision-board";

import {
  GoalStatusBadge,
  goalStatusBadgeLabel,
  MachineRunFailureNotice,
  StatusChipBadge,
  buildAgentWorkItems,
  formatFileSize,
  formatTime,
  isMachineRunFailureNotice,
  provenanceBadgeClass,
  provenanceLabel,
  provenanceTitle,
  shouldShowProvenanceBadge,
} from "./workspace-shell-recovered";

import {
  Fragment,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from "react";

import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";


import ReactMarkdown from "react-markdown";

import { Virtuoso, type Components as VirtuosoComponents, type ListItem, type VirtuosoHandle } from "react-virtuoso";
import { flushSync } from "react-dom";
import {
  TIMELINE_OPENING_ROW_ATTRIBUTE,
  TimelineOpeningTail,
  TimelineRowSlot,
  type TimelineOpeningMeasure,
} from "./timeline-opening-tail";
import { useTimelineReadingAnchor } from "./timeline-reading-anchor";
import { TimelineVirtuosoScroller } from "./timeline-virtuoso-scroller";
import { TIMELINE_HEIGHT_PROBE_ATTRIBUTE, beginTimelineSendRise, isJustSentRow, playSentRowEntrance } from "./timeline-send-rise";
import { GitHubWordsSlip, PullRequestSlip } from "./conversation-activity-row";
import { HumanAboveViewJump, TIMELINE_ROW_ID_ATTRIBUTE } from "./timeline-human-above";
import {
  buildConversationRows,
  sinceDigest,
  sinceDigestLine,
  timelineItemGitHubFact,
  type SinceDigest,
} from "./conversation-activity-rows";
import { AgentWorkIntent, AgentWorkIntentCard, agentWaitingPhrase, useIntentSince, useNow } from "./agent-work-intent";
import { AgentRuntimeNotice, agentRuntimeIssuePhrase, agentRuntimeNoticePhrase } from "./agent-runtime-notice";

import { markdownRemarkPlugins } from "@/lib/markdown-plugins";



import { MessageUnsentNotice } from "./message-unsent-notice";
import { MessagePicturesContext } from "./inline-pictures";
import { InlineRowPreview } from "./inline-row-preview";
import { CitingConversationContext, clearOpenedPassage, PASSAGE_HIGHLIGHT, passageRange, takeOpenedPassage } from "./cited-passage";
import { foldedDiscussionBody, MESSAGE_BODY_ATTRIBUTE, selectedMessagePassage, type MessagePassageSelection } from "./selection-discussion";

import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Hash,
  Loader2,
  Maximize2,
  MessageSquare,
  Paperclip,
  Pencil,
  Quote,
  RefreshCw,
  Reply,
  ArrowRightLeft,
  ArrowRight,
  SmilePlus,
  Trash2,
  X,
  Globe,
} from "lucide-react";

import { Textarea } from "@/components/ui/textarea";



import { Face } from "@/components/dashboard/face";
import {
  MESSAGE_AUTHOR_NAME_CLASS_NAME,
  MESSAGE_AVATAR_CLASS_NAME,
  MESSAGE_AVATAR_SLOT_CLASS_NAME,
  MESSAGE_COLUMN_CLASS_NAME,
  MESSAGE_HEADER_TIMESTAMP_CLASS_NAME,
  MESSAGE_HEAD_CLASS_NAME,
  MESSAGE_META_CLASS_NAME,
  MESSAGE_ROW_CLASS_NAME,
  MESSAGE_ROW_HEADED_CLASS_NAME,
  MESSAGE_TIMESTAMP_CLASS_NAME,
  RICH_MESSAGE_CLASS_NAME,
  RICH_MESSAGE_PARAGRAPH_CLASS_NAME,
} from "./row-frames";
import { ContentSkeleton, LoadingImage, MediaSkeleton } from "@/components/dashboard/content-skeleton";



import {
  channelMentionCandidates,
  type MentionLocalContext,
} from "@/components/dashboard/mention-complete";

import {
  MentionReadChannelScopeProvider,
  MentionReadMessageScopeProvider,
  type MentionReadChannelScope,
  type MentionReadMessageScope,
} from "@/components/dashboard/mention-read-chip";
import { PageReferenceScopeProvider, type PageReferenceScope } from "@/components/dashboard/page-reference-chip";
import { PageEditCards, useMessagePageEdits } from "@/components/dashboard/page-edit-cards";

import type { SerializedAgentInvocationRejection, SerializedAgentStop, AgentInvocationQueryPage, InteractionDecisionWindow, PageMessageEdit,
  InteractionLaunchOption } from "@xmatrix/protocol";
import { firstMessageDecisionWindow, harnessLaunchOption, parseAgentControlInvocations, parseAgentStopInvocation, parseConnectorInvocation, parseConnectorReceipt, connectorReceiptFixesOf, settingsCardOf } from "@xmatrix/protocol";
import { PendingLaunchDecisionLine } from "./composer-launch-bar";
import { FirstMessageLaunchChoice } from "./first-message-launch-choice";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { InvocationAccessError, invocationSourceMessages, isInvocationSource } from "./mention-invocation-query";
import { readChannelInvocations } from "./channel-invocations";
import {
  buildMentionReadIndex, machineOfflineMentionSubjects, withInvocationMentionTargets,
  type MentionReadIndex,
} from "@/components/dashboard/mention-read-state";



import {
  formatMessageDateTime,
  formatMessageClockTime,
  formatMessageTimestamp,
} from "@/components/dashboard/channel-history";








import {
  scheduleTextareaSelection,
} from "@/components/dashboard/composer-caret";





import {
  channelTitle,
} from "@/components/dashboard/channel-links";

import { normalizeMessageBodyForDisplay } from "@/components/dashboard/message-text";

import { MobileInlineActions } from "./mobile-inline-actions";
import { listenForOverlayDismissal } from "./use-overlay-dismiss";
import { useSystemBackHandler } from "./use-system-back";






















import { cn } from "@/lib/utils";
import { SentUploadProgress } from "./sent-upload-progress";
import { CrossSpaceReadCard, crossSpaceReadMetadata } from "@/components/dashboard/cross-space-read-card";
import { SupportHandoffCard, SupportHandoffOffer } from "@/components/dashboard/support-handoff-card";
import {
  isSupportableFailureNotice, supportHandoffCardOf, useSupportAccessNoteRefresh,
} from "@/lib/support-handoff";
import { NornRequestCard, nornRequestMetadata } from "@/components/dashboard/norn-request-card";
import { carriesNornBlock, MessageProgramFlow, MessageProgramProvider } from "@/components/dashboard/message-program-flow";
import { MessageAskLine } from "./message-ask-line";
import { OnboardingMessage } from "@/components/dashboard/onboarding-message";
import { HarnessSignedOutNotice } from "@/components/dashboard/harness-signed-out-notice";
import { MachineOfflineNotice } from "@/components/dashboard/machine-offline-notice";
import { TurnFailureNotice } from "@/components/dashboard/turn-failure-notice";
import { QuotaRetryNotice } from "./quota-retry-notice";
import { eventCardOf, legacyStripeEventFacts, quotaRetryOfferId, stripeEventWords } from "@xmatrix/protocol";
import { turnFailureEvidenceOf, turnFailuresContinuedByLaterSpeech } from "@/components/dashboard/turn-failure";
import {
  SecretAccessRequestCardView, SecretRequestCardView, secretAccessRequestMetadata, secretRequestMetadata,
} from "@/components/dashboard/secret-request-card";

import { WEB_PROXY_ROUTES, browserPageOf } from "@xmatrix/protocol";
import { StartupFailureProblem } from "./startup-failure-problem";


import type {
  ChannelAttachment,
  ChannelReaction,
  ObservabilityEvent,
  SerializedAgentLaunch,
  SerializedAgentContinuation,
  SerializedAgentInstance,
  ChannelSnapshot,
  SerializedSpace,
} from "@xmatrix/protocol";

// Semantic module extracted from workspace-app-shell (AST-safe)



export type { TimelineItem, ThreadReplyParticipant } from "./workspace-shell-message-model";
import type { TimelineItem } from "./workspace-shell-message-model";
import {
  AnsweredQuestionnairesProvider,
  QuestionnaireMessage,
  questionnaireMetadata,
} from "./questionnaire-card";



/**
 * Landing a message jump is index addressed, never DOM addressed. The timeline
 * is virtualized: a row outside the rendered window has no element at all, so
 * `document.getElementById` reports "not here" for a message that is loaded and
 * only a scroll away. The list owns its index space (`firstItemIndex` shifts
 * the index handed to `itemContent`), so it publishes the landing rather than
 * leaking that offset to callers.
 */
export type TimelineJumpOutcome =
  /** The row is on screen now. */
  | "landed"
  /** The row exists in the data but the virtualizer has not placed it yet. */
  | "settling"
  /** The conversation is still opening; `onJumpCanLand` says when to ask again. */
  | "opening"
  /** The message is not in the loaded window at all. */
  | "unavailable";

export type TimelineJumpHandle = {
  /** Issues the landing and reports what was actually observed, not what was asked for. */
  scrollToMessage: (messageId: string) => TimelineJumpOutcome;
};



/* A message's text, hashed once per message: the question about the messages
   shown is keyed by their texts, and asked again as each arrival changes them. */
const bodyHashes = new WeakMap<TimelineItem, string>();

function bodyHashOf(message: TimelineItem): string {
  let hash = bodyHashes.get(message);
  if (hash === undefined) {
    hash = lowercaseHex(sha256(new TextEncoder().encode(message.body)));
    bodyHashes.set(message, hash);
  }
  return hash;
}

function useChannelAgentLaunches(channel: ChannelSnapshot | null, token: string | null,
  timeline: readonly TimelineItem[], visibleMessageIds?: readonly string[], viewerIdentity?: string | null) {
  const launchSourceMessages = useMemo(() => invocationSourceMessages(timeline, visibleMessageIds),
    [timeline, visibleMessageIds]);
  const shownMessageIds = useMemo(() => launchSourceMessages
    .map((message) => message.messageId || message.id), [launchSourceMessages]);
  const shownRevisionKey = useMemo(() => launchSourceMessages.map(message => [
    bodyHashOf(message), message.editedAt, message.recalledAt,
  ]), [launchSourceMessages]);
  /* The question stays the one last asked while it still covers every message
     shown. Each arrival scrolls a message out of view; asking again for the
     ones left would send the Hub the same question once per arrival. A message
     it does not cover (a new one, an edited one) asks anew. */
  const askedRef = useRef<{ channelId?: string; ids: string[]; revisions: unknown[][] } | null>(null);
  const channelId = channel?.id;
  const { ids: sourceMessageIds, revisions: sourceRevisionKey } = useMemo(() => {
    const asked = askedRef.current;
    if (asked && asked.channelId === channelId && shownMessageIds.length > 0) {
      const askedRevision = new Map(asked.ids.map((id, index) => [id, JSON.stringify(asked.revisions[index])]));
      if (shownMessageIds.every((id, index) => askedRevision.get(id) === JSON.stringify(shownRevisionKey[index]))) return asked;
    }
    return (askedRef.current = { channelId, ids: shownMessageIds, revisions: shownRevisionKey });
  }, [channelId, shownMessageIds, shownRevisionKey]);
  return useQuery<AgentInvocationQueryPage>({
    queryKey: ["agent-launches", channel?.id, viewerIdentity, sourceMessageIds,
      sourceRevisionKey],
    enabled: Boolean(token && viewerIdentity && channel?.id && shownMessageIds.length),
    retry: false,
    placeholderData: (previous, previousQuery) => {
      if (!previous || !previousQuery || previousQuery.queryKey[1] !== channel?.id ||
          previousQuery.queryKey[2] !== viewerIdentity || previousQuery.state.error instanceof InvocationAccessError) return undefined;
      const priorIds = previousQuery.queryKey[3] as readonly string[] | undefined;
      const priorRevisions = previousQuery.queryKey[4] as readonly unknown[] | undefined;
      const priorVersions = new Map(priorIds?.map((id, index) => [id, JSON.stringify(priorRevisions?.[index])]));
      const selected = new Set(sourceMessageIds.filter((id, index) => priorVersions.get(id) === JSON.stringify(sourceRevisionKey[index])));
      if (!selected.size) return undefined;
      return { launches: previous.launches.filter((launch) => selected.has(launch.sourceMessageId)),
        rejections: previous.rejections?.filter((rejection) => selected.has(rejection.sourceMessageId)),
        continuations: previous.continuations?.filter((record) => selected.has(record.sourceMessageId)),
        executions: previous.executions?.filter(record => selected.has(record.sourceMessageId)),
        stops: previous.stops?.filter(stop => selected.has(stop.sourceMessageId)), nextCursor: null };
    },
    queryFn: ({ signal }) => readChannelInvocations(channel!.id, token!, sourceMessageIds, signal),
    // Nothing polls: the Hub pushes `channel_invocations_changed` when any of these records moves.
  });
}

/* Whether the receipts have loaded matters to the one message that is a stop
   command. Every other row is told the same thing always: the answer changes
   each time the question does, and must not render them all. */
const stopCommands = new WeakMap<TimelineItem, boolean>();
function isStopCommand(message: TimelineItem): boolean {
  let known = stopCommands.get(message);
  if (known === undefined) {
    known = parseAgentStopInvocation(normalizeMessageBodyForDisplay(message.body, message.senderKind)) !== undefined;
    stopCommands.set(message, known);
  }
  return known;
}

interface TimelineVirtuosoContext {
  header: ReactNode;
  footer: ReactNode;
}

const TIMELINE_VIRTUOSO_COMPONENTS: VirtuosoComponents<TimelineItem, TimelineVirtuosoContext> = {
  Header: ({ context }) => context.header,
  Footer: ({ context }) => context.footer,
  Scroller: TimelineVirtuosoScroller,
};

export const MessageTimeline = memo(function MessageTimeline({
  channel: catalogChannel,
  space,
  token,
  localContext,
  isJoined,
  loading,
  timeline,
  hasWorkDock,
  hasChannels,
  hasOlderMessages,
  olderLoading,
  error,
  timelineScrollRef,
  timelineJumpRef,
  onJumpCanLand,
  messagesEndRef,
  onScrollPositionChange,
  onScrollGesture,
  onNearTop,
  onOpenAgentTrace,
  onRunChannelCommand,
  onComposeMention,
  onOpenHumanProfile,
  currentUserIdentityId,
  onReact,
  onEdit,
  onRecall,
  onUnsentAction,
  onReply,
  onOpenThread,
  onDiscussPassage,
  onQuotePassage,
  onMentionSender,
  onRebornSender,
  reborningSenderKeys,
  onQuestionnaireAnswer,
  onOpenInternalAppLink,
  onOpenPage,
  onJumpToMessage,
  onMessageExposed,
  highlightMessageId,
  threadRootMessage,
  threadRootChannel,
  inPageMargin = false,
  compactLayout = false,
  onHandleApprovalInSidePanel,
}: {
  channel: ChannelSnapshot | null;
  space: SerializedSpace | null;
  token: string | null;
  localContext?: MentionLocalContext | null;
  isJoined: boolean;
  loading: boolean;
  timeline: TimelineItem[];
  hasWorkDock: boolean;
  hasChannels: boolean;
  hasOlderMessages: boolean;
  olderLoading: boolean;
  error: string | null;
  timelineScrollRef: React.RefObject<HTMLDivElement | null>;
  timelineJumpRef: React.RefObject<TimelineJumpHandle | null>;
  /** A jump answered "opening" can be landed now. */
  onJumpCanLand?: () => void;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  onScrollPositionChange: (pinned: boolean, scrollTop: number) => void;
  onScrollGesture: () => void;
  onNearTop: () => void;
  onOpenAgentTrace: (target: AgentTraceTarget) => void;
  /** Sends one command as the viewer, for a refused command's next step. Absent when the viewer cannot write here. */
  onRunChannelCommand?: (body: string) => Promise<void>;
  onComposeMention?: (mention: string) => void;
  /** Opens the Profile view for a human sender. Slack: the avatar is a link. */
  onOpenHumanProfile: (userId: string) => void;
  currentUserIdentityId: string;
  /** Starts a conversation from a passage selected in a message's text. */
  onDiscussPassage?: (message: TimelineItem, quote: string) => void;
  /** Quotes a passage selected in a message's text in this conversation's composer. */
  onQuotePassage?: (message: TimelineItem, quote: string) => void;
  reborningSenderKeys: ReadonlySet<string>;
  /** Opens a `page:<id>` chip from a message, at its section when it names one (pages-and-conversations.md §4.3). */
  onOpenPage: PageReferenceScope["onOpenPage"];
  onMessageExposed: (channelId: string, sequence: number) => void;
  highlightMessageId?: string;
  threadRootMessage?: TimelineItem;
  threadRootChannel?: ChannelSnapshot;
  /** A comment thread in a page's margin: its head shows a page discussion's passage, so its first message need
   * not (selection-discussion.ts), and a thread that short needs no way back to a person's last message, which
   * would only cover what it says (user 2026-11-06). */
  inPageMargin?: boolean;
  /** Narrow desktop browser companion (Chrome side panel): avatar sits inline beside the sender name so prose uses the full width. */
  compactLayout?: boolean;
  /** Inline web-page popover card: approval/decision/secret/sign-in cards render read-only and delegate to the side panel. */
  onHandleApprovalInSidePanel?: (messageId?: string) => void;
} & Pick<MessageRowProps,
  "onReact" | "onEdit" | "onRecall" | "onUnsentAction" | "onReply" | "onOpenThread" | "onMentionSender" |
  "onRebornSender" | "onQuestionnaireAnswer" | "onOpenInternalAppLink" | "onJumpToMessage"
>) {
  // The list copy holds no Instances. Mentions and their read state need who
  // the Channel's Instances are, not what each is doing.
  const channel = useChannelWithInstanceIdentities(catalogChannel);
  const [visibleInvocationScope, setVisibleInvocationScope] = useState<{ channelId: string; ids: string[] } | null>(null);
  const visibleInvocationIds = visibleInvocationScope?.channelId === channel?.id ? visibleInvocationScope?.ids : undefined;
  const agentLaunchQuery = useChannelAgentLaunches(channel, token, timeline, visibleInvocationIds, currentUserIdentityId);
  // What the Agent messages in view changed on pages, drawn with each of them.
  const [visibleAgentScope, setVisibleAgentScope] = useState<{ channelId: string; ids: string[] } | null>(null);
  const pageEditsByMessage = useMessagePageEdits(channel?.id ?? null, token,
    visibleAgentScope?.channelId === channel?.id ? visibleAgentScope?.ids ?? NO_IDS : NO_IDS);
  const refetchAgentLaunches = agentLaunchQuery.refetch;
  const invocationQueryData = agentLaunchQuery.error instanceof InvocationAccessError ? undefined : agentLaunchQuery.data;
  const agentLaunchesByMessage = useMemo(() => {
    const grouped = new Map<string, SerializedAgentLaunch[]>();
    for (const launch of invocationQueryData?.launches ?? []) {
      const values = grouped.get(launch.sourceMessageId) ?? [];
      values.push(launch);
      grouped.set(launch.sourceMessageId, values);
    }
    return grouped;
  }, [invocationQueryData]);
  const invocationRejectionsByMessage = useMemo(() => {
    const grouped = new Map<string, SerializedAgentInvocationRejection[]>();
    for (const rejection of invocationQueryData?.rejections ?? []) {
      const values = grouped.get(rejection.sourceMessageId) ?? [];
      values.push(rejection);
      grouped.set(rejection.sourceMessageId, values);
    }
    return grouped;
  }, [invocationQueryData]);
  const stopsByMessage = useMemo(() => {
    const grouped = new Map<string, SerializedAgentStop[]>();
    for (const stop of invocationQueryData?.stops ?? []) {
      const values = grouped.get(stop.sourceMessageId) ?? [];
      values.push(stop);
      grouped.set(stop.sourceMessageId, values);
    }
    return grouped;
  }, [invocationQueryData]);
  const continuationsByMessage = useMemo(() => {
    const grouped = new Map<string, SerializedAgentContinuation[]>();
    for (const record of invocationQueryData?.continuations ?? []) {
      const values = grouped.get(record.sourceMessageId) ?? [];
      values.push(record);
      grouped.set(record.sourceMessageId, values);
    }
    return grouped;
  }, [invocationQueryData]);
  const launchChoicesByMessage = useMemo(() => new Map((invocationQueryData?.launchChoices ?? [])
    .map(choice => [choice.messageId, choice] as const)), [invocationQueryData]);
  const asksByMessage = useMemo(() => new Map((invocationQueryData?.asks ?? [])
    .map(ask => [ask.messageId, ask] as const)), [invocationQueryData]);
  const registrationCatalog = useAgentRegistrationCatalog(channel?.spaceId ?? "", token ?? "",
    Boolean(token && channel?.spaceId && (channel.metadata?.autoName === true || launchChoicesByMessage.size || asksByMessage.size)));
  // What the reader may start, as launch options; the Hub's choice record becomes their decision window.
  const launchOptions = useMemo(() => (registrationCatalog.data?.capabilities ?? [])
    .filter(group => group.locations.some(location => location.state === "enabled" && location.routingReady))
    .map(group => harnessLaunchOption(group.harness)), [registrationCatalog.data]);
  const launchWindowsByMessage = useMemo(() => new Map([...launchChoicesByMessage]
    .map(([messageId, choice]) => [messageId, firstMessageDecisionWindow(choice, launchOptions)] as const)),
  [launchChoicesByMessage, launchOptions]);
  // What a row needs of its conversation. The catalog replaces the channel
  // object on every read receipt and presence change; a row keyed on that
  // object would render again each time, Markdown included.
  const channelId = channel?.id;
  const channelSpaceId = channel?.spaceId;
  const rowChannel = useMemo<MessageRowChannel | null>(
    () => (channelId && channelSpaceId ? { id: channelId, spaceId: channelSpaceId } : null),
    [channelId, channelSpaceId],
  );
  const chooseFirstLaunch = useCallback(async (messageId: string, body: string, harness: string | null) => {
    if (!token || !channelId) return;
    const response = await xmatrixRawResponse(WEB_PROXY_ROUTES.channel_message_launch_choice(channelId, messageId), {
      method: "POST", cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ body, ...(harness ? { harness } : {}) }),
    });
    // Someone already decided: the refreshed record says what.
    if (!response.ok && response.status !== 409) throw await errorFromResponse(response);
    await refetchAgentLaunches();
  }, [channelId, refetchAgentLaunches, token]);
  const askAgent = useCallback(async (messageId: string, body: string, harness: string) => {
    if (!token || !channelId) return;
    const response = await xmatrixRawResponse(WEB_PROXY_ROUTES.channel_message_launch_choice(channelId, messageId), {
      method: "POST", cache: "no-store", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ body, harness, ask: true }),
    });
    await refetchAgentLaunches();
    if (!response.ok) throw await errorFromResponse(response);
  }, [channelId, refetchAgentLaunches, token]);
  const messageTargetEvidence = useMemo(() => {
    const grouped = new Map<string, { executions: NonNullable<AgentInvocationQueryPage["executions"]> }>();
    for (const execution of invocationQueryData?.executions ?? []) {
      const entry = grouped.get(execution.sourceMessageId) ?? { executions: [] };
      entry.executions.push(execution); grouped.set(execution.sourceMessageId, entry);
    }
    return grouped;
  }, [invocationQueryData]);
  const retryAgentLaunch = useCallback(async (launch: SerializedAgentLaunch) => {
    if (!token || !channelId) return;
    const response = await xmatrixRawResponse(WEB_PROXY_ROUTES.agent_launch_retry(launch.launchId), {
      method: "POST", cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ channelId }),
    });
    if (!response.ok) throw await errorFromResponse(response);
    await refetchAgentLaunches();
  }, [channelId, refetchAgentLaunches, token]);
  // The author answers Jev's intent question for one declined summon; the Hub
  // rechecks the body against the stored message and the caller's authorship.
  const launchAnyway = useCallback(async (messageId: string, body: string, sourceMention: string) => {
    if (!token || !channelId) return;
    const response = await xmatrixRawResponse(WEB_PROXY_ROUTES.channel_message_launch_anyway(channelId, messageId), {
      method: "POST", cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ body, sourceMention }),
    });
    if (!response.ok) throw await errorFromResponse(response);
    await refetchAgentLaunches();
  }, [channelId, refetchAgentLaunches, token]);
  // A summon refused because its program was signed out is sent again, as its
  // author's own launch, once that program is signed in from the notice.
  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;
  const resendRefusedSummon = useCallback(async (sourceMessageId: string, sourceMention: string) => {
    const source = timelineRef.current.find((item) => item.messageId === sourceMessageId);
    if (!source?.own) return false;
    await launchAnyway(sourceMessageId, source.body, sourceMention);
    return true;
  }, [launchAnyway]);
  const ownsRefusedSummon = useCallback((sourceMessageId: string) =>
    timelineRef.current.find((item) => item.messageId === sourceMessageId)?.own === true, []);
  // The channel's media store, kept among the recent ones when the view moves
  // on so reopening the channel shows its media at once. Ordinary message
  // progress and token refresh are excluded from the dependency list so they
  // do not replace already-loaded media.
  const authenticated = token !== null;
  const mediaStore = useMemo(
    () => messageAttachmentMediaStoreFor({
      channelId: channel?.id ?? null,
      viewerId: currentUserIdentityId,
      authenticated,
    }),
    [
      channel?.id,
      currentUserIdentityId,
      authenticated,
    ],
  );
  useLayoutEffect(() => {
    holdMessageAttachmentMediaStore(mediaStore);
    return () => letGoMessageAttachmentMediaStore(mediaStore);
  }, [mediaStore]);

  // Stable, so it runs when a row mounts and not on every render: the row a
  // send just added is marked `sent` on the render that mounts it.
  const handleTimelineRowMount = useCallback((row: HTMLDivElement | null) => {
    if (row && row.dataset.timelineRiseRow === "sent") playSentRowEntrance(timelineScrollRef.current, row);
  }, [timelineScrollRef]);

  const stableOnReact = useStableCallback(onReact);
  const stableOnEdit = useStableCallback(onEdit);
  const stableOnRecall = useStableCallback(onRecall);
  const stableOnUnsentAction = useStableCallback(onUnsentAction);
  const stableOnReply = useStableCallback(onReply);
  const stableOnOpenThread = useStableCallback(onOpenThread);
  const stableOnMentionSender = useStableCallback(onMentionSender);
  const stableOnRebornSender = useStableCallback(onRebornSender);
  const stableOnQuestionnaireAnswer = useStableCallback(onQuestionnaireAnswer);
  const stableOnOpenAgentTrace = useStableCallback(onOpenAgentTrace);
  const stableOnOpenHumanProfile = useStableCallback(onOpenHumanProfile);
  const stableOnOpenInternalAppLink = useStableCallback(onOpenInternalAppLink);
  const stableOnMessageExposed = useStableCallback(onMessageExposed);
  const stableOnJumpToMessage = useStableCallback(onJumpToMessage);
  const citingConversation = useMemo(() => channel
    ? { channel, openMessage: (messageId: string) => stableOnJumpToMessage(messageId) } : null,
  [channel, stableOnJumpToMessage]);
  // The words a quote opened, marked in the message its jump landed on for as long as that row is marked.
  useEffect(() => {
    if (!highlightMessageId || typeof Highlight === "undefined") return;
    const quote = takeOpenedPassage(highlightMessageId);
    const body = quote
      ? timelineScrollRef.current?.querySelector(`[${MESSAGE_BODY_ATTRIBUTE}="${CSS.escape(highlightMessageId)}"]`) : null;
    const range = body && quote ? passageRange(body, quote) : null;
    if (!range) return;
    CSS.highlights.set(PASSAGE_HIGHLIGHT, new Highlight(range));
    return () => { CSS.highlights.delete(PASSAGE_HIGHLIGHT); };
  }, [highlightMessageId, timelineScrollRef]);
  const stableOnScrollPositionChange = useStableCallback(onScrollPositionChange);
  const stableOnScrollGesture = useStableCallback(onScrollGesture);
  const stableOnNearTop = useStableCallback(onNearTop);
  const timelineVirtuosoRef = useRef<VirtuosoHandle | null>(null);
  const [timelineScrollRoot, setTimelineScrollRootElement] = useState<HTMLDivElement | null>(null);
  const timelineUserGestureRef = useRef(false);
  const [timelineFirstItemIndex, setTimelineFirstItemIndex] = useState(1_000_000);
  const previousTimelineRef = useRef<{ channelId?: string; itemIds: string[] }>({ itemIds: [] });
  const hasTimelineContent = timeline.length > 0 || Boolean(threadRootMessage);
  // Talk stays whole; activity folds into one row per run of the same
  // Instance (docs/design/conversation-activity.md §4.1).
  // Rows that say what they said stay the objects they were, so only a row
  // that changed draws again: folds and headed rows are rebuilt each time.
  const heldRowsRef = useRef<TimelineItem[]>([]);
  const rows = useMemo(() => (heldRowsRef.current = shareByKey(heldRowsRef.current,
    buildConversationRows(timeline.filter(message => !(onboardingStageOf(message.metadata) === "connect-agents" &&
      message.replyTo && asksByMessage.has(message.replyTo.messageId)))), (row) => row.id)), [timeline, asksByMessage]);
  const continuedTurnFailures = useMemo(() => turnFailuresContinuedByLaterSpeech(timeline), [timeline]);
  // Where the reader had read to when they opened the conversation: the
  // divider above it says what happened since (§3.5), until they leave.
  const [sincePosition, setSincePosition] = useState<{ channelId?: string; sequence?: number }>({});
  useEffect(() => {
    if (!channel?.id) return;
    if (sincePosition.channelId === channel.id && sincePosition.sequence !== undefined) return;
    setSincePosition({ channelId: channel.id, sequence: channel.readSequence });
  }, [channel?.id, channel?.readSequence, sincePosition.channelId, sincePosition.sequence]);
  const since = useMemo(() => sincePosition.channelId === channel?.id
    ? sinceDigest(rows, sincePosition.sequence, currentUserIdentityId) : undefined,
  [channel?.id, currentUserIdentityId, rows, sincePosition.channelId, sincePosition.sequence]);
  const sinceRowId = since ? rows[since.index]?.id : undefined;
  const isThread = Boolean(channel && isThreadChannel(channel));
  const readingAnchor = useTimelineReadingAnchor(timelineScrollRoot);
  // A conversation opens on a plain tail of its rows while the virtual list
  // lands behind it and then settles on its own rows (timeline-opening-tail.tsx).
  // The list is keyed by channel, so each channel it mounts for opens this way once.
  const timelineListKey = channel?.id || "channel";
  const [listProgress, setListProgress] = useState<{ listKey: string; step: "settling" | "open" } | null>(null);
  const listStep = listProgress?.listKey === timelineListKey ? listProgress.step : "landing";
  const [openingMeasure, setOpeningMeasure] = useState<OpeningRowMeasure | null>(null);
  const opening = rows.length > 0 && listStep !== "open";
  // The list has landed and renders the rows the tail does not hold, unseen,
  // until their heights are measured.
  const settling = opening && listStep === "settling";
  // The list adopts the tail's rows in one commit and the emptied tail goes in
  // the next, so each row moves between two nodes that are both in the page.
  const [tailHandedOver, setTailHandedOver] = useState(false);
  const tailMounted = opening || tailHandedOver;
  /* Messages that have just come in at the end of an open conversation: the
     reader's own, an Agent's, anyone's. Each fades in and the rows above rise
     by the room it takes. The page still shows the timeline as it was, so the
     rise starts from there, ahead of the list making room. Older pages loaded
     above, and a conversation being opened, bring no arrival. */
  const arrivalsRef = useRef<{ lastRowId?: string; at: Map<string, number> }>({ at: new Map() });
  const lastShownRowId = previousTimelineRef.current.channelId === channel?.id
    ? previousTimelineRef.current.itemIds[previousTimelineRef.current.itemIds.length - 1]
    : undefined;
  const newestRowId = rows[rows.length - 1]?.id;
  if (!opening && lastShownRowId && newestRowId && newestRowId !== lastShownRowId &&
      arrivalsRef.current.lastRowId !== newestRowId) {
    const shownUpTo = rows.findIndex((row) => row.id === lastShownRowId);
    if (shownUpTo >= 0) {
      arrivalsRef.current.lastRowId = newestRowId;
      const now = Date.now();
      for (const [rowId, arrivedAt] of arrivalsRef.current.at) {
        if (now - arrivedAt > TIMELINE_ARRIVAL_FRESH_MS) arrivalsRef.current.at.delete(rowId);
      }
      for (const row of rows.slice(shownUpTo + 1)) arrivalsRef.current.at.set(row.id, now);
      const scrollRoot = timelineScrollRef.current;
      // A reader further up is not moved by what arrives below; their own send brings them down.
      if (scrollRoot && (isTimelineNearBottom(scrollRoot) || isJustSentRow(rows[rows.length - 1]!))) {
        beginTimelineSendRise(scrollRoot);
      }
    }
  }
  const arrivedAt = arrivalsRef.current.at;
  const openingRows = tailMounted
    ? rows.slice(-(openingScreenRows.get(timelineListKey) ?? Math.max(
      TIMELINE_OPENING_TAIL_ROWS,
      Math.ceil((timelineScrollRoot?.clientHeight ?? 0) / TIMELINE_OPENING_ROW_MIN_PX),
    )))
    : rows;
  const openingComplete = openingRows.length === rows.length;
  // The tail's rows render once, each into a host the list adopts afterwards.
  const openingHostsRef = useRef<{ key: string; hosts: Map<string, HTMLDivElement> }>({ key: "", hosts: new Map() });
  if (openingHostsRef.current.key !== timelineListKey) {
    openingHostsRef.current = { key: timelineListKey, hosts: new Map() };
  }
  const openingHosts = openingHostsRef.current.hosts;
  if (opening && typeof document !== "undefined") {
    for (const row of openingRows) {
      if (!openingHosts.has(row.id)) openingHosts.set(row.id, document.createElement("div"));
    }
  }
  const handleOpeningMeasured = useCallback((measure: TimelineOpeningMeasure) => {
    rememberOpeningScreenRows(timelineListKey, measure.screenRows);
    // A newer message pushes the oldest row out of the tail; the list still
    // holds a blank for it, of the height it had there.
    setOpeningMeasure((previous) => ({
      listKey: timelineListKey,
      headerHeight: measure.headerHeight,
      rowHeights: previous?.listKey === timelineListKey
        ? new Map([...previous.rowHeights, ...measure.rowHeights])
        : measure.rowHeights,
    }));
  }, [timelineListKey]);
  const stableOnJumpCanLand = useStableCallback(() => onJumpCanLand?.());
  /** A jump asked for a row while the conversation was still opening. */
  const jumpAwaitsOpeningRef = useRef(false);
  const handleOpeningListLanded = useCallback(() => {
    // In this task, so the tail sees the list's own rows from the next frame on.
    flushSync(() => setListProgress({ listKey: timelineListKey, step: "settling" }));
  }, [timelineListKey]);
  const handleOpeningSettled = useCallback(() => {
    // Both commits before the next frame: the rows change hands in place.
    flushSync(() => {
      setListProgress({ listKey: timelineListKey, step: "open" });
      setTailHandedOver(true);
    });
    flushSync(() => {
      setTailHandedOver(false);
      setOpeningMeasure(null);
    });
    if (!jumpAwaitsOpeningRef.current) return;
    jumpAwaitsOpeningRef.current = false;
    stableOnJumpCanLand();
  }, [stableOnJumpCanLand, timelineListKey]);
  useLayoutEffect(() => {
    // The list unmounts with its content and opens again when it returns.
    if (hasTimelineContent) return;
    openingHostsRef.current.hosts.clear();
    if (listProgress !== null) setListProgress(null);
  }, [hasTimelineContent, listProgress]);

  const setTimelineScrollRoot = useCallback((node: HTMLDivElement | null) => {
    timelineScrollRef.current = node;
    setTimelineScrollRootElement(node);
  }, [timelineScrollRef]);

  useLayoutEffect(() => {
    timelineUserGestureRef.current = false;
    jumpAwaitsOpeningRef.current = false;
    jumpScrollTargetRef.current = null;
    jumpStartRef.current = null;
    arrivalsRef.current = { at: new Map() };
    clearOpenedPassage();
    readingAnchor.release();
  }, [channel?.id, readingAnchor]);

  /** The message a jump has scrolled toward and not yet seen centred. */
  const jumpScrollTargetRef = useRef<string | null>(null);
  /* Whether the jump's row was already in full view when the jump began. Only
     such a row is left where it is; one that a fetched page has just brought
     into view is centred, or the list's prepend anchoring can push it under
     an edge after it was counted as landed. */
  const jumpStartRef = useRef<{ messageId: string; wasInView: boolean } | null>(null);
  const scrollToMessage = useStableCallback((messageId: string): TimelineJumpOutcome => {
    const container = timelineScrollRef.current;
    const anchorHash = `#message:${messageId}`;
    if (jumpStartRef.current?.messageId !== messageId) {
      jumpStartRef.current = {
        messageId,
        wasInView: timelineRowIsInFullView(resolveTimelineAnchor(anchorHash, container), container),
      };
    }
    const index = rows.findIndex((item) => item.messageId === messageId ||
      item.folded?.some((entry) => entry.messageId === messageId));
    if (index < 0) return "unavailable";
    readingAnchor.release();
    // The list is still landing on its last row and undoes a scroll made now.
    // What the tail shows keeps its place through the handover, so a row in
    // full view there since the jump began has landed; any other jump goes on
    // once the list has taken over.
    if (opening) {
      if (jumpStartRef.current.wasInView &&
        timelineRowIsInFullView(resolveTimelineAnchor(anchorHash, container), container)) {
        jumpStartRef.current = null;
        return "landed";
      }
      jumpAwaitsOpeningRef.current = true;
      return "opening";
    }
    const list = timelineVirtuosoRef.current;
    if (!list) {
      // The list has not mounted yet, so the row - if it is on the page at all
      // - is a plain anchor. It still has to be seen to count as landed.
      const element = resolveTimelineAnchor(anchorHash, container);
      if (!element) return "unavailable";
      element.scrollIntoView({ block: "center" });
      return timelineRowIsOnScreen(element, container) ? "landed" : "settling";
    }
    const row = resolveTimelineAnchor(anchorHash, container);
    // A row in full view is not moved, unless this jump scrolled it there (to
    // estimated heights): then it lands only once centred. A row cut off by
    // the timeline's edge is not one the reader can see, so it is centred too.
    if (jumpScrollTargetRef.current === messageId
      ? timelineRowIsOnScreen(row, container) && timelineRowIsSettled(row, container)
      : jumpStartRef.current.wasInView && timelineRowIsInFullView(row, container)) {
      jumpScrollTargetRef.current = null;
      jumpStartRef.current = null;
      if (row) readingAnchor.hold(row.id);
      return "landed";
    }
    // Virtuoso's imperative index space is the data index; `firstItemIndex`
    // only shifts the index reported to `itemContent`, so it is not applied
    // here.
    list.scrollToIndex({ index, align: "center" });
    jumpScrollTargetRef.current = messageId;
    // One call is not a landing. When this jump follows a merged history page,
    // the virtualizer has not ingested that page yet and its prepend anchoring
    // runs after us, so the scroll above is undone. Report what actually
    // happened and let the jump state machine re-issue.
    const placed = resolveTimelineAnchor(anchorHash, container);
    if (timelineRowIsOnScreen(placed, container) && timelineRowIsSettled(placed, container)) {
      jumpScrollTargetRef.current = null;
      jumpStartRef.current = null;
      if (placed) readingAnchor.hold(placed.id);
      return "landed";
    }
    return "settling";
  });

  useLayoutEffect(() => {
    timelineJumpRef.current = { scrollToMessage };
    return () => {
      timelineJumpRef.current = null;
    };
  }, [scrollToMessage, timelineJumpRef]);

  const handleTimelineScrollGesture = useStableCallback(() => {
    timelineUserGestureRef.current = true;
    stableOnScrollGesture();
    // A short window is already at the top, so Virtuoso has no state
    // transition to report after the reader starts a wheel/touch gesture.
    // Let that same real gesture start its first bounded keyset read.
    if (timelineScrollRoot && timelineScrollRoot.scrollTop <= 240) stableOnNearTop();
  });

  // The tail is drawn over the list and does not scroll: a reader who scrolls
  // gets the list now, settled or not. A touch that only taps moves nothing.
  const handleTimelineScrollStart = useStableCallback(() => {
    if (settling) handleOpeningSettled();
  });

  const previousTimeline = previousTimelineRef.current;
  const previousFirstItemIndex = previousTimeline.channelId === channel?.id && previousTimeline.itemIds.length > 0
    ? rows.findIndex((message) => message.id === previousTimeline.itemIds[0])
    : -1;
  const prependedItemCount = previousFirstItemIndex > 0 && previousTimeline.itemIds.every(
    (itemId, index) => rows[previousFirstItemIndex + index]?.id === itemId,
  )
    ? previousFirstItemIndex
    : 0;
  // Virtuoso retains the visible anchor when this index decreases by exactly
  // the number of rows prepended to the history window.
  const nextTimelineFirstItemIndex = previousTimeline.channelId !== channel?.id
    ? 1_000_000
    : prependedItemCount > 0
      ? timelineFirstItemIndex - prependedItemCount
      : timelineFirstItemIndex;
  // The DOM still shows the pre-prepend layout while this render runs; the
  // commit below pins the reader's message back to where it is now.
  if (prependedItemCount > 0) readingAnchor.snapshot(rows);

  useLayoutEffect(() => {
    previousTimelineRef.current = { channelId: channel?.id, itemIds: rows.map((message) => message.id) };
    readingAnchor.apply(rows);
    if (nextTimelineFirstItemIndex !== timelineFirstItemIndex) {
      setTimelineFirstItemIndex(nextTimelineFirstItemIndex);
    }
  }, [channel?.id, nextTimelineFirstItemIndex, readingAnchor, rows, timelineFirstItemIndex]);

  const requestOlderHistoryIfEligible = useStableCallback(() => {
    if (loading || olderLoading || !hasOlderMessages || timeline.length === 0) return;
    // Virtuoso can report the top state while it applies its initial landing
    // at the newest item. Do not turn that programmatic mount into a history
    // request: a real wheel/touch gesture owns pagination.
    if (!timelineUserGestureRef.current) return;
    stableOnNearTop();
  });

  const hasTimelineRows = timeline.length > 0;
  // A reader who already scrolled near the top before older-history eligibility
  // arrived (or while the opening tail finished handing over on a short list)
  // must not have to scroll a second time. Deliberately exclude `olderLoading`
  // so finishing a page does not trigger another fetch before prepend anchoring
  // shifts `scrollTop` down.
  useEffect(() => {
    if (!hasOlderMessages || loading || opening || !hasTimelineRows) return;
    if (!timelineScrollRoot || timelineScrollRoot.scrollTop > 240) return;
    requestOlderHistoryIfEligible();
  }, [hasOlderMessages, hasTimelineRows, loading, opening, requestOlderHistoryIfEligible, timelineScrollRoot]);

  const handleTimelineAtTopStateChange = useStableCallback((atTop: boolean) => {
    if (!atTop) return;
    requestOlderHistoryIfEligible();
  });

  const timelineIdSet = useMemo(
    () => new Set(timeline.map((message) => message.messageId || message.id)),
    [timeline],
  );

  const handleTimelineItemsRendered = useStableCallback((items: ListItem<TimelineItem>[]) => {
    if (channel?.id) {
      /* Only the rows that can carry invocation state are asked about, and
         the scope stays the one held while it covers them: the rendered range
         changes several times as each message arrives, and a new scope renders
         the whole timeline again for a question that is the same. With none
         of them in view the scope is empty, and nothing is asked. */
      const ids = items.flatMap(({ data }) => data && timelineIdSet.has(data.messageId || data.id) && isInvocationSource(data)
        ? [data.messageId || data.id] : []);
      setVisibleInvocationScope((previous) => heldScope(previous, channel.id, ids));
      setVisibleAgentScope((previous) => heldScope(previous, channel.id, items.flatMap(({ data }) =>
        data && data.senderKind === "agent" && data.messageId && timelineIdSet.has(data.messageId) ? [data.messageId] : [])));
    }
    const exposedHighWaterByChannel = new Map<string, number>();
    for (const { data: message } of items) {
      const channelId = message?.channelId ?? channel?.id;
      const sequence = message?.sequence;
      if (!channelId || typeof sequence !== "number" || !Number.isFinite(sequence) || sequence <= 0) {
        continue;
      }
      exposedHighWaterByChannel.set(
        channelId,
        Math.max(exposedHighWaterByChannel.get(channelId) || 0, sequence),
      );
    }
    for (const [channelId, sequence] of exposedHighWaterByChannel) {
      stableOnMessageExposed(channelId, sequence);
    }
  });

  // One index per Channel membership change, shared by every mention chip in
  // the timeline: resolving `@name` per message would rebuild the same member
  // table for every row.
  // The Channel is a new object after every message and presence report. Its
  // members are almost always who they were, so the index and the unreachable
  // set are kept by what they say: only a change of theirs reaches the rows.
  const launchedMentions = invocationQueryData?.launches;
  const mentionIndexRef = useRef<MentionReadIndex | null>(null);
  const mentionIndex = useMemo(() => {
    const next = withInvocationMentionTargets(buildMentionReadIndex(
      channelMentionCandidates(channel, localContext, [], space)
    ), launchedMentions ?? []);
    const held = mentionIndexRef.current;
    return (mentionIndexRef.current = held && sameValue(held, next) ? held : next);
  }, [channel, localContext, space, launchedMentions]);
  const machineOfflineRef = useRef<ReadonlySet<string> | null>(null);
  const channelPresence = channel?.presence;
  const machineOfflineSubjectIds = useMemo(() => {
    const next = machineOfflineMentionSubjects({ presence: channelPresence });
    const held = machineOfflineRef.current;
    return (machineOfflineRef.current = held && sameValue(held, next) ? held : next);
  }, [channelPresence]);
  const memberReadSequences = channel?.memberReadSequences;
  const mentionReadScope = useMemo<MentionReadChannelScope>(() => ({
    index: mentionIndex,
    ...(memberReadSequences ? { memberReadSequences } : {}),
    ...(currentUserIdentityId ? { currentUserIdentityId } : {}),
    machineOfflineSubjectIds,
  }), [mentionIndex, memberReadSequences, currentUserIdentityId, machineOfflineSubjectIds]);

  const pageReferenceScope = useMemo(() => {
    const spaceId = space?.id ?? channel?.spaceId;
    if (!spaceId || !token) return null;
    return { spaceId, token, onOpenPage };
  }, [space?.id, channel?.spaceId, token, onOpenPage]);

  const timelineFooterClassName = cn(
    "app-message-timeline-scroll-end pb-4",
    hasWorkDock && "app-message-timeline-scroll-end-work-dock",
  );
  const timelineHeader = useMemo(() => (
              <div className="pt-4" data-timeline-rise-row="">
                {/* The top bar already carries the channel's name, visibility
                    and topic. Repeating them here as an icon, a title and a
                    #name stacked three names above the first message, so the
                    intro only holds what the top bar does not say. */}

          {error && (
            <div className="mx-5 mb-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}

          {hasOlderMessages && (
            // The slot stays h-8 whether or not it is loading. Virtuoso treats
            // this header as part of the list, so a taller skeleton moves the
            // message the reader is looking at when an older page arrives.
            <div
              data-testid="older-history-loader"
              className="mb-3 flex h-8 items-center px-5"
              role={olderLoading ? "status" : undefined}
              aria-label={olderLoading ? "Loading older messages" : undefined}
            >
              {olderLoading && (
                <span className="app-content-skeleton-line" data-width="medium" aria-hidden="true" />
              )}
            </div>
          )}

          {threadRootMessage && threadRootChannel && (
            <div className="mb-2 border-b border-border/70 pb-3">
              <p className="px-5 pb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground">
                Thread started from
              </p>
              <MessageRow
                message={threadRootMessage}
                agentLaunches={NO_LAUNCHES}
                agentStops={NO_STOPS}
                invocationRejections={NO_REJECTIONS}
                launchStatusUnavailable={false}
                onRetryAgentLaunch={retryAgentLaunch}
                contextOnly
                initiallyExpanded
                compactLayout={compactLayout}
                onHandleApprovalInSidePanel={onHandleApprovalInSidePanel}
                currentUserIdentityId={currentUserIdentityId}
                channel={threadRootChannel}
                token={token}
                mediaStore={mediaStore}
                isJoined={isJoined}
                onReact={stableOnReact}
                onEdit={stableOnEdit}
                onRecall={stableOnRecall}
                onUnsentAction={stableOnUnsentAction}
                onReply={stableOnReply}
                onOpenThread={stableOnOpenThread}
                onMentionSender={stableOnMentionSender}
                onRebornSender={stableOnRebornSender}
                reborningSender={false}
                onQuestionnaireAnswer={stableOnQuestionnaireAnswer}
                onOpenAgentTrace={stableOnOpenAgentTrace}
                onOpenHumanProfile={stableOnOpenHumanProfile}
                onOpenInternalAppLink={stableOnOpenInternalAppLink}
                onJumpToMessage={stableOnJumpToMessage}
              />
            </div>
          )}

              </div>
  ), [
    error, hasOlderMessages, olderLoading, threadRootMessage, threadRootChannel, retryAgentLaunch,
    compactLayout, onHandleApprovalInSidePanel, currentUserIdentityId, token, mediaStore, isJoined,
    stableOnReact, stableOnEdit, stableOnRecall, stableOnUnsentAction, stableOnReply, stableOnOpenThread,
    stableOnMentionSender, stableOnRebornSender, stableOnQuestionnaireAnswer, stableOnOpenAgentTrace,
    stableOnOpenHumanProfile, stableOnOpenInternalAppLink, stableOnJumpToMessage,
  ]);
  const renderTimelineRow = (_index: number, message: TimelineItem) => {
    const messageKey = message.messageId || message.id;
    const launchWindow = launchWindowsByMessage.get(messageKey);
    return (
              <div
                key={message.id}
                id={messageAnchorId(message)}
                {...{ [TIMELINE_ROW_ID_ATTRIBUTE]: message.id }}
                ref={handleTimelineRowMount}
                data-timeline-rise-row={
                  Date.now() - (arrivedAt.get(message.id) ?? 0) < TIMELINE_ARRIVAL_FRESH_MS ? "sent" : ""
                }
                data-exposure-channel={message.channelId ?? channel?.id}
                data-exposure-sequence={
                  typeof message.sequence === "number" && Number.isFinite(message.sequence) && message.sequence > 0
                    ? message.sequence
                    : undefined
                }
                className={cn(
                  // Not ring/rounded utilities: the app theme rewrites
                  // .rounded-md to a 999px pill, which turns tall messages
                  // into a giant ellipse.
                  // A folded row has no message id of its own; it is never the jump target.
                  message.messageId && message.messageId === highlightMessageId &&
                    "scroll-mt-20 message-jump-highlight"
                )}
              >
                {since && message.id === sinceRowId && <SinceDivider digest={since} />}
                <MessageRow
                  message={message}
                  agentLaunches={agentLaunchesByMessage.get(message.messageId || message.id) ?? NO_LAUNCHES}
                  pageEdits={pageEditsByMessage.get(message.messageId || message.id)}
                  agentStops={stopsByMessage.get(message.messageId || message.id) ?? NO_STOPS}
                  stopReceiptsLoaded={isStopCommand(message)
                    ? agentLaunchQuery.data !== undefined || agentLaunchQuery.isError : true}
                  invocationRejections={invocationRejectionsByMessage.get(message.messageId || message.id) ?? NO_REJECTIONS}
                  continuationInvocations={continuationsByMessage.get(message.messageId || message.id) ?? NO_CONTINUATIONS}
                  messageTargetEvidence={messageTargetEvidence.get(message.messageId || message.id)}
                  launchStatusUnavailable={agentLaunchQuery.isError}
                  onRetryAgentLaunch={retryAgentLaunch}
                  onLaunchAnyway={launchAnyway}
                  onRunCommand={onRunChannelCommand}
                  onResendRefusedSummon={resendRefusedSummon}
                  ownsRefusedSummon={ownsRefusedSummon}
                  askOffered={asksByMessage.get(message.messageId || message.id)?.canAsk === true}
                  askCatalogReady={registrationCatalog.isSuccess}
                  askHasRegistrations={Boolean(registrationCatalog.data?.registrations.length)}
                  onAskAgent={askAgent}
                  launchWindow={launchWindow}
                  launchOptions={launchOptions}
                  onLaunchChoice={chooseFirstLaunch}
                  // Only a row carrying a first-message launch choice cares whether
                  // another message follows it; computing it for every row re-renders
                  // the previous tail on every incoming message.
                  followed={Boolean(launchWindow) && rows[rows.length - 1]?.id !== message.id}
                  onComposeMention={onComposeMention}
                  initiallyExpanded={isThread && _index < (threadRootMessage ? 1 : 2)}
                  foldsDiscussionHead={inPageMargin}
                  compactLayout={compactLayout}
                  onHandleApprovalInSidePanel={onHandleApprovalInSidePanel}
                  turnContinued={continuedTurnFailures.has(message.id)}
                  currentUserIdentityId={currentUserIdentityId}
                  channel={rowChannel}
                  token={token}
                    mediaStore={mediaStore}
                  isJoined={isJoined}
                  onReact={stableOnReact}
                  onEdit={stableOnEdit}
                  onRecall={stableOnRecall}
                  onUnsentAction={stableOnUnsentAction}
                  onReply={stableOnReply}
                  onOpenThread={stableOnOpenThread}
                  onMentionSender={stableOnMentionSender}
                  onRebornSender={stableOnRebornSender}
                  reborningSender={
                    reborningSenderKeys.size > 0 &&
                    [message.senderInstanceId, message.senderMention, message.messageId, message.author]
                      .some((key) => !!key && reborningSenderKeys.has(key))
                  }
                  onQuestionnaireAnswer={stableOnQuestionnaireAnswer}
                  onOpenAgentTrace={stableOnOpenAgentTrace}
                  onOpenHumanProfile={stableOnOpenHumanProfile}
                  onOpenInternalAppLink={stableOnOpenInternalAppLink}
                  onJumpToMessage={stableOnJumpToMessage}
                />
              </div>
    );
  };
  const openingRowHeights = openingMeasure?.listKey === timelineListKey ? openingMeasure.rowHeights : NO_ROW_HEIGHTS;
  const measuredRowHeights = Array.from(openingRowHeights.values());
  // Rows above the tail have no measured height yet; they land on the average.
  const openingFallbackRowHeight = measuredRowHeights.length > 0
    ? measuredRowHeights.reduce((sum, height) => sum + height, 0) / measuredRowHeights.length
    : 64;

  const virtuosoContext = useMemo(() => ({
    // While the tail is up the list holds its place and draws nothing:
    // the tail shows the header when it shows every row.
    header: opening
      ? openingComplete
        ? <div style={{ height: openingMeasure?.listKey === timelineListKey ? openingMeasure.headerHeight : 0 }} />
        : <div className="invisible">{timelineHeader}</div>
      : timelineHeader,
    // This footer belongs to Virtuoso's measured content. Its class
    // receives the same composer and dock clearance that the
    // non-virtualized timeline's content wrapper used to receive.
    footer: (
      <div ref={messagesEndRef} className={timelineFooterClassName}>
        <TimelineHeightProbe />
      </div>
    ),
  }), [opening, openingComplete, openingMeasure, timelineListKey, timelineHeader, messagesEndRef, timelineFooterClassName]);

  const computeTimelineItemKey = useCallback((_index: number, message: TimelineItem) => message.id, []);

  const renderVirtuosoItem = (index: number, message: TimelineItem) => {
    const host = openingHosts.get(message.id);
    if (opening && (host || !settling)) {
      return <div style={{ height: openingRowHeights.get(message.id) ?? openingFallbackRowHeight }} />;
    }
    return host ? <TimelineRowSlot host={host} /> : renderTimelineRow(index, message);
  };

  return (
    <PageReferenceScopeProvider scope={pageReferenceScope}>
    <AnsweredQuestionnairesProvider timeline={timeline}>
    <MentionReadChannelScopeProvider scope={mentionReadScope}>
    <CitingConversationContext.Provider value={citingConversation}>
    <div
      ref={setTimelineScrollRoot}
      /* A real gesture always beats an automatic scroll: reading back through
         history right after opening a channel must not be undone by the
         landing that is still settling. */
      onTouchStart={handleTimelineScrollGesture}
      onTouchMove={handleTimelineScrollStart}
      onWheel={() => {
        handleTimelineScrollGesture();
        handleTimelineScrollStart();
      }}
      onScroll={(event) => {
        const scrollTop = event.currentTarget.scrollTop;
        stableOnScrollPositionChange(
          isTimelineNearBottom(event.currentTarget),
          scrollTop
        );
        if (scrollTop <= 240) requestOlderHistoryIfEligible();
      }}
      style={compactLayout ? ({ "--app-message-avatar-size": "2rem" } as CSSProperties) : undefined}
      className={cn(
        "app-message-timeline min-h-0 flex-1 overflow-y-auto bg-card",
        hasWorkDock && "app-message-timeline-work-dock-offset",
        compactLayout && "pt-2 [&_.rich-message]:text-[14px] [&_.rich-message]:leading-[1.68] [&_.app-message-meta_.app-shared-chip]:!bg-transparent [&_.app-message-meta_.app-shared-chip]:!px-1 [&_.app-message-meta_.app-shared-chip]:!text-[11px] [&_.app-message-meta_.app-shared-chip]:!shadow-none",
        // The list shows itself once it has landed; the tail is still what
        // the reader sees, and a row the list is measuring moves under it.
        settling && "[&_[data-testid=virtuoso-item-list]]:invisible",
      )}
    >
      {!inPageMargin && <HumanAboveViewJump scrollRoot={timelineScrollRoot} rows={rows} channelId={channel?.id}
        token={token} hasOlderMessages={hasOlderMessages} hidden={!channel || opening || settling}
        onJump={stableOnJumpToMessage} />}
      {/* A refresh must not hide already-rendered rows.
          Skeleton only when there is nothing to show yet. */}
      {loading && !hasTimelineContent && (
        <MessageTimelineSkeleton messageCount={channel?.messageCount} compactLayout={compactLayout} />
      )}

      {!loading && !hasChannels && (
        <EmptyConversation
          title="No conversations yet"
          body="Start one with New conversation, then mention an agent in it."
        />
      )}

      {!loading && hasChannels && !channel && (
        <EmptyConversation
          title="No conversation open"
          body="Pick one from the list, or start a new one."
        />
      )}

      {!loading && hasChannels && channel && !hasTimelineContent && (
        <EmptyConversation
          title={`#${channelTitle(channel)}`}
          body={
            error
              ? error
              : "No messages yet."
          }
          nothingSaid={!error}
        />
      )}

      {tailMounted && timelineScrollRoot && (
        <TimelineOpeningTail
          // Its own key: the list beside it is keyed by the channel alone.
          key={`opening:${timelineListKey}`}
          scrollRoot={timelineScrollRoot}
          complete={openingComplete}
          header={timelineHeader}
          footerClassName={timelineFooterClassName}
          onMeasured={handleOpeningMeasured}
          onListLanded={handleOpeningListLanded}
          onSettled={handleOpeningSettled}
        >
          {openingRows.map((message) => {
            const host = openingHosts.get(message.id);
            return host && (
              <TimelineRowSlot key={message.id} host={host} {...{ [TIMELINE_OPENING_ROW_ATTRIBUTE]: message.id }} />
            );
          })}
        </TimelineOpeningTail>
      )}
      {openingHosts.size > 0 && rows.map((message, index) => {
        const host = openingHosts.get(message.id);
        return host ? createPortal(renderTimelineRow(nextTimelineFirstItemIndex + index, message), host, message.id) : null;
      })}

      {hasTimelineContent && timelineScrollRoot && (
        <Virtuoso
          key={timelineListKey}
          ref={timelineVirtuosoRef}
          customScrollParent={timelineScrollRoot}
          // Measure in this layout pass so delayed virtualizer compensation
          // cannot be mistaken for a new reader scroll by the prepend anchor.
          skipAnimationFrameInResizeObserver
          data={rows}
          firstItemIndex={nextTimelineFirstItemIndex}
          initialTopMostItemIndex={{ index: "LAST", align: "end" }}
          // Render a bounded buffer beyond the viewport. Without it, a quick
          // upward scroll can outrun dynamic row measurement and briefly show
          // the timeline surface before the next messages mount. On phones
          // (~800px tall), halve the offscreen overscan so scrolling mounts and
          // paints fewer offscreen Markdown rows per frame.
          increaseViewportBy={
            compactLayout || timelineScrollRoot.clientWidth < 768
              ? { top: 320, bottom: 240 }
              : TIMELINE_VIRTUAL_VIEWPORT_PRELOAD_PX
          }
          minOverscanItemCount={TIMELINE_VIRTUAL_MIN_OVERSCAN_ITEMS}
          // `startReached` is tied to the absolute list index and misses this
          // inverse timeline because its first item index intentionally stays
          // positive for prepend anchoring. The virtualizer's top-state API is
          // scroll-position based, so it reliably requests the next keyset
          // page before a reader reaches the visible boundary.
          atTopThreshold={240}
          atTopStateChange={handleTimelineAtTopStateChange}
          computeItemKey={computeTimelineItemKey}
          itemSize={exactTimelineRowHeight}
          itemsRendered={handleTimelineItemsRendered}
          components={TIMELINE_VIRTUOSO_COMPONENTS}
          // Header and Footer are stable components that render this
          // context. An inline component is a new type on every render, so
          // React remounted the whole header - intro, loader, thread root -
          // each time the timeline rendered.
          context={virtuosoContext}
          // A blank of the row's measured height until the list has landed.
          // Then the rows the tail does not hold render here, and when their
          // heights have settled the ones it drew move in.
          itemContent={renderVirtuosoItem}
        />
      )}
      {(onQuotePassage || onDiscussPassage) && (
        <MessagePassageActions rootRef={timelineScrollRef} onAction={(action, messageId, quote) => {
          const message = timeline.find((item) => item.messageId === messageId);
          if (message) (action === "quote" ? onQuotePassage : onDiscussPassage)?.(message, quote);
        }} quote={Boolean(onQuotePassage)} discuss={Boolean(onDiscussPassage)} />
      )}
    </div>
    </CitingConversationContext.Provider>
    </MentionReadChannelScopeProvider>
    </AnsweredQuestionnairesProvider>
    </PageReferenceScopeProvider>
  );
});

/**
 * What can be done with a passage selected in one message's text: quote it in
 * this conversation's composer, or discuss it in a new conversation that opens
 * holding the quote, as a page offers on a selected passage.
 */
function MessagePassageActions({ rootRef, onAction, quote, discuss }: {
  rootRef: React.RefObject<HTMLDivElement | null>;
  onAction: (action: "quote" | "discuss", messageId: string, quote: string) => void;
  quote: boolean;
  discuss: boolean;
}) {
  const [passage, setPassage] = useState<MessagePassageSelection | null>(null);
  const shown = passage !== null;
  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const root = rootRef.current;
        setPassage(root ? selectedMessagePassage(document.getSelection(), root) : null);
      });
    };
    document.addEventListener("selectionchange", update);
    if (!shown) return () => { cancelAnimationFrame(frame); document.removeEventListener("selectionchange", update); };
    // The button follows its passage while the timeline scrolls. Only while
    // there is one: reading the selection lays the page out, in every frame
    // of every scroll.
    window.addEventListener("scroll", update, { capture: true, passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", update);
      window.removeEventListener("scroll", update, { capture: true });
      window.removeEventListener("resize", update);
    };
  }, [rootRef, shown]);
  if (!passage || typeof document === "undefined") return null;
  // Above the passage, unless that is off the top or a phone's own selection menu sits there.
  const below = passage.rect.top < 56 || window.matchMedia("(pointer: coarse)").matches;
  const act = (action: "quote" | "discuss") => {
    onAction(action, passage.messageId, passage.quote);
    // The quote may have put the caret in the composer already: clear only the passage's selection.
    clearSelectionWithin(rootRef.current);
  };
  const actionClass = "flex items-center gap-1.5 whitespace-nowrap px-3 text-sm [&_svg]:size-4";
  return createPortal(
    <div className={cn("fixed z-50", !below && "-translate-y-full")}
      style={{ left: Math.max(8, Math.min(passage.rect.left, window.innerWidth - 300)),
        top: below ? passage.rect.bottom + 6 : passage.rect.top - 6 }}>
      <PaperPopover role="toolbar" aria-label="Selection" data-testid="message-selection-menu"
        className="flex items-center">
        {quote && (
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => act("quote")}
            className={actionClass}>
            <Quote /> Quote
          </button>
        )}
        {quote && discuss && <span aria-hidden="true" className="app-paper-popover-divider" />}
        {discuss && (
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => act("discuss")}
            className={actionClass}>
            <MessageSquare /> Discuss in new channel
          </button>
        )}
      </PaperPopover>
    </div>,
    document.body,
  );
}



/* A row's height as laid out. react-virtuoso rounds the heights it measures,
   and the rows' line height is not a whole pixel: the list came out a few
   pixels shorter than its rows, which then overflowed it, and clipping the
   list for a send's rise took that overflow away and scrolled the timeline. */
function exactTimelineRowHeight(row: HTMLElement): number {
  return row.getBoundingClientRect().height;
}

/* As tall as the list's whole content, and nested deeper than any of its rows.
   The list sets its height a step after measuring its rows, and a height that
   shrinks moves every row at once. Within a frame a resize observer is only
   told about elements deeper than those it has already reported, so the
   list's own box changes unreported. These are told, one level deeper for
   each time the height changes again in the same frame, and the rise
   (timeline-send-rise.ts) draws the move in the frame it happens. */
function TimelineHeightProbe({ deeper = 5 }: { deeper?: number }) {
  const probe = { [TIMELINE_HEIGHT_PROBE_ATTRIBUTE]: "" };
  return deeper === 5 ? (
    <span aria-hidden="true" className="pointer-events-none invisible absolute inset-y-0 left-0 w-0" {...probe}>
      <TimelineHeightProbe deeper={deeper - 1} />
    </span>
  ) : (
    <span className="block h-full" {...probe}>
      {deeper > 0 && <TimelineHeightProbe deeper={deeper - 1} />}
    </span>
  );
}

/* A send the server answers at once never shows this: a mark that appears and
   is gone within the same quarter second reads as a flicker, so it waits
   (.app-message-sending) and only a send that is really taking a while says so. */
function MessageSendingMark({ label = false }: { label?: boolean }) {
  return (
    <span role="status" aria-label="Sending"
      className="app-message-sending inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
      <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
      {label && "Sending"}
    </span>
  );
}

export function timelineBelongsToChannel(timeline: TimelineItem[], channelId: string): boolean {
  return timeline.every((message) => message.channelId === undefined || message.channelId === channelId);
}



export function messageAnchorId(message: TimelineItem): string | undefined {
  return message.messageId ? `message:${message.messageId}` : undefined;
}



/* How many rows filled each conversation's screen when it last opened. It
   opens on that many again, plus the ones a taller screen or shorter messages
   may need, so reopening one renders no more than it shows. */
const OPENING_SCREEN_ROWS_LIMIT = 200;
const OPENING_SCREEN_ROWS_SPARE = 2;
const openingScreenRows = new Map<string, number>();
function rememberOpeningScreenRows(listKey: string, screenRows: number): void {
  openingScreenRows.delete(listKey);
  if (openingScreenRows.size >= OPENING_SCREEN_ROWS_LIMIT) {
    openingScreenRows.delete(openingScreenRows.keys().next().value!);
  }
  openingScreenRows.set(listKey, screenRows + OPENING_SCREEN_ROWS_SPARE);
}

/* A row counts as just arrived only this long. The virtualizer mounts rows
   again as they scroll back into view; that is not a message coming in. */
const TIMELINE_ARRIVAL_FRESH_MS = 1_500;

/** What the opening tail measured for one mount of the list. */
interface OpeningRowMeasure {
  listKey: string;
  rowHeights: ReadonlyMap<string, number>;
  headerHeight: number;
}
const NO_ROW_HEIGHTS: ReadonlyMap<string, number> = new Map();

/* Rows are memoized on identity: a fresh `[]` per render would re-render every
   visible message, Markdown included, on each realtime event in the Space. */
const NO_LAUNCHES: readonly SerializedAgentLaunch[] = [];
const NO_IDS: readonly string[] = [];

/** The rows a question is asked about, kept while it still covers every one in view (see the invocation scope). */
function heldScope(previous: { channelId: string; ids: string[] } | null, channelId: string, ids: string[]) {
  if (previous?.channelId === channelId && (ids.length > 0 || previous.ids.length === 0)) {
    const held = new Set(previous.ids);
    if (ids.every((id) => held.has(id))) return previous;
  }
  return { channelId, ids };
}
const NO_REJECTIONS: readonly SerializedAgentInvocationRejection[] = [];
const NO_CONTINUATIONS: readonly SerializedAgentContinuation[] = [];
const NO_STOPS: readonly SerializedAgentStop[] = [];

/** Where the reader had read to, and what happened since (conversation-activity.md §3.5). */
function SinceDivider({ digest }: { digest: SinceDigest }) {
  return (
    /* Words only, no rules either side: the brass tone marks the place. */
    <div className="app-since-divider flex px-5 pb-1 pt-3" role="separator"
      aria-label={sinceDigestLine(digest)}>
      <span className="min-w-0 truncate text-[11px] font-semibold text-primary">{sinceDigestLine(digest)}</span>
    </div>
  );
}

export function EmptyConversation({ title, body, nothingSaid = false }: {
  title: string; body: string;
  /** Only that nothing has been said yet, which a comment thread shows by its empty composer instead. */
  nothingSaid?: boolean;
}) {
  return (
    <div className="app-empty-conversation flex h-full flex-col items-center justify-center px-6 text-center"
      {...(nothingSaid ? { "data-nothing-said": "" } : {})}>
      <div className="app-empty-conversation-mark flex size-14 items-center justify-center rounded-xl bg-muted">
        <Hash className="size-7 text-muted-foreground" />
      </div>
      <h2 className="app-empty-conversation-title mt-4 text-xl font-black">{title}</h2>
      <p className="app-empty-conversation-body mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
    </div>
  );
}



/** A conversation of this many messages or fewer rarely fills the screen, so
 *  its rows start at the top; a longer one fills the screen and ends at the composer. */
const SHORT_HISTORY_MESSAGE_COUNT = 4;

/** The width of each body line of each placeholder message, oldest first. */
const MESSAGE_SKELETON_ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  ["62%"],
  ["94%", "88%", "41%"],
  ["36%"],
  ["90%", "57%"],
  ["48%"],
  ["96%", "91%", "84%", "33%"],
  ["71%"],
  ["92%", "64%"],
  ["28%"],
  ["95%", "89%", "52%"],
  ["58%"],
  ["93%", "46%"],
  ["39%"],
  ["86%"],
];

/** Placeholder messages inside a message row's own boxes (row-frames): only
 *  the name, the time and the text are bars, so nothing moves when history lands. */
export function MessageTimelineSkeleton({ messageCount, compactLayout = false }: { messageCount?: number; compactLayout?: boolean }) {
  const knownMessageCount = Number.isSafeInteger(messageCount) && (messageCount || 0) > 0
    ? messageCount
    : undefined;
  const formattedMessageCount = knownMessageCount?.toLocaleString();
  const short = knownMessageCount !== undefined && knownMessageCount <= SHORT_HISTORY_MESSAGE_COUNT;
  const rows = short ? MESSAGE_SKELETON_ROWS.slice(-(knownMessageCount ?? 0)) : MESSAGE_SKELETON_ROWS;
  return (
    <div
      className={cn("app-message-timeline-skeleton", short && "app-message-timeline-skeleton-short")}
      role="status"
      aria-label={formattedMessageCount
        ? `Loading history for ${formattedMessageCount} messages`
        : "Loading messages"}
    >
      {rows.map((lines, index) => (
        <div key={index} className={cn(
          compactLayout ? "app-message-row group relative block px-4" : MESSAGE_ROW_CLASS_NAME,
          MESSAGE_ROW_HEADED_CLASS_NAME,
          "app-message-skeleton-row",
        )}
          aria-hidden="true">
          {!compactLayout && (
            <div className={MESSAGE_AVATAR_SLOT_CLASS_NAME}>
              <span className={cn(MESSAGE_AVATAR_CLASS_NAME, "app-message-skeleton-avatar")} />
            </div>
          )}
          <div className={MESSAGE_COLUMN_CLASS_NAME}>
            <div className={cn(MESSAGE_HEAD_CLASS_NAME, compactLayout && "mb-1 items-center gap-2")}>
              {compactLayout && <span className="app-message-skeleton-avatar inline-block size-8 shrink-0 rounded-lg" />}
              <div className={MESSAGE_META_CLASS_NAME}>
                <span className={MESSAGE_AUTHOR_NAME_CLASS_NAME}>
                  <span className="app-skeleton-bar app-message-skeleton-line" style={{ width: "5rem" }} />
                </span>
                <span className={cn(MESSAGE_TIMESTAMP_CLASS_NAME, MESSAGE_HEADER_TIMESTAMP_CLASS_NAME)}>
                  <span className="app-skeleton-bar app-message-skeleton-line" style={{ width: "4rem" }} />
                </span>
              </div>
            </div>
            <div className={RICH_MESSAGE_CLASS_NAME}>
              <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
                {lines.map((width, line) => (
                  <Fragment key={line}>
                    {line > 0 && <br />}
                    <span className="app-skeleton-bar app-message-skeleton-line" style={{ width }} />
                  </Fragment>
                ))}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function MessageTimestamp({ value, clock = false, className }: { value: string; clock?: boolean; className?: string }) {
  const fullDateTime = formatMessageDateTime(value);
  return (
    <time
      dateTime={value}
      title={fullDateTime}
      className={cn(MESSAGE_TIMESTAMP_CLASS_NAME, className)}
    >
      {clock ? formatMessageClockTime(value) : formatMessageTimestamp(value)}
    </time>
  );
}



function NamedAgentIdentityLabels({ message, spaceId, token }: {
  message: TimelineItem; spaceId?: string; token: string | null;
}) {
  const catalog = useAgentRegistrationCatalog(spaceId ?? "", token ?? "", Boolean(spaceId && token));
  const registrations = catalog.data?.registrations ?? [];
  const machine = messageMachineIdentity(registrations, message);
  return <AgentIdentityLabels owner={message.senderOwnerLabel} wrap
    machine={registrationMachineName(registrations, machine?.machineId, machine?.ownerUserId) || "Unnamed machine"}
    machineBusy={registrationMachineBusy(registrations, machine?.machineId, machine?.ownerUserId)}
    machineTarget={machine} />;
}

/* One tag that changed within a sender's turn: what it was, faint, then what
   it is now. */
function RetagPair({ from, to }: { from?: ReactNode; to?: ReactNode }) {
  return (
    <span className="app-message-retag inline-flex min-w-0 items-center gap-1">
      {from ? <span className="app-message-retag-from inline-flex min-w-0">{from}</span> : null}
      {from && to ? <ArrowRight aria-label="now" className="size-3 shrink-0 text-muted-foreground" /> : null}
      {to}
    </span>
  );
}

/* A header back within one sender's turn because tags changed carries only
   those tags, each as old → new; the rest are what the header above says
   (user 2026-10-09: 搞个箭头那种比较好，其他的签没必要显示). */
function RetaggedHeaderTags({ message, previous, keys }: {
  message: TimelineItem; previous: TimelineItem; keys: readonly string[];
}) {
  const goal = (item: TimelineItem) =>
    goalStatusBadgeLabel(item.senderGoal, "historical") ? <GoalStatusBadge goal={item.senderGoal} /> : null;
  const branch = (item: TimelineItem) => item.senderGitBranch ? <BranchBadge branch={item.senderGitBranch} /> : null;
  const before = previous.senderStatusChips ?? [];
  const after = message.senderStatusChips ?? [];
  const chipIds = [...new Set([...after, ...before].map((chip) => chip.id.toLowerCase()))]
    .filter((id) => keys.includes(id));
  const chipOf = (chips: typeof after, id: string) => {
    const chip = chips.find((candidate) => candidate.id.toLowerCase() === id);
    return chip ? <StatusChipBadge chip={chip} /> : null;
  };
  return (
    <>
      {keys.includes("goal") && <RetagPair from={goal(previous)} to={goal(message)} />}
      {keys.includes("branch") && <RetagPair from={branch(previous)} to={branch(message)} />}
      {chipIds.map((id) => <RetagPair key={id} from={chipOf(before, id)} to={chipOf(after, id)} />)}
    </>
  );
}

function NamedMachineRunFailureNotice({ body, metadata, spaceId, token }: {
  body: string; metadata?: Record<string, unknown>; spaceId?: string; token: string | null;
}) {
  const catalog = useAgentRegistrationCatalog(spaceId ?? "", token ?? "", Boolean(spaceId && token));
  const machineId = typeof metadata?.machineId === "string" ? metadata.machineId : undefined;
  const ownerUserId = typeof metadata?.machineOwnerUserId === "string" ? metadata.machineOwnerUserId : undefined;
  const machineName = registrationMachineName(catalog.data?.registrations ?? [], machineId, ownerUserId)
    ?? (typeof metadata?.machineName === "string" ? metadata.machineName : undefined);
  const text = (key: string) => typeof metadata?.[key] === "string" && metadata[key] ? metadata[key] as string : undefined;
  // A notice that recorded its code is worded from it; an older one keeps its own text.
  const code = text("failureCode");
  const agent = text("agentName") ?? body.match(/^Couldn't start (@\S+?)(?: on |\.| during )/u)?.[1];
  if (code && agent) return <StartupFailureProblem code={code} agent={agent.startsWith("@") ? agent : `@${agent}`}
    machine={machineName} cause={text("failureDetail")} phase={text("statusPhase")} />;
  return <MachineRunFailureNotice body={body}
    machineName={machineName}
    {...(typeof metadata?.harness === "string" && metadata.harness ? { harness: metadata.harness } : {})} />;
}

export const MessageRow = memo(function MessageRow({
  message,
  agentLaunches,
  pageEdits,
  agentStops = NO_STOPS,
  stopReceiptsLoaded = false,
  invocationRejections,
  continuationInvocations,
  messageTargetEvidence,
  launchStatusUnavailable,
  onRetryAgentLaunch,
  onLaunchAnyway,
  onRunCommand,
  onResendRefusedSummon,
  ownsRefusedSummon,
  askOffered = false,
  askCatalogReady = false,
  askHasRegistrations = false,
  onAskAgent,
  launchWindow,
  launchOptions = NO_LAUNCH_OPTIONS,
  onLaunchChoice,
  followed = false,
  onComposeMention,
  contextOnly = false,
  initiallyExpanded = false,
  foldsDiscussionHead = false,
  compactLayout = false,
  onHandleApprovalInSidePanel,
  turnContinued = false,
  currentUserIdentityId,
  channel,
  token,
  mediaStore,
  isJoined,
  onReact,
  onEdit,
  onRecall,
  onUnsentAction,
  onReply,
  onOpenThread,
  onMentionSender,
  onRebornSender,
  reborningSender,
  onQuestionnaireAnswer,
  onOpenAgentTrace,
  onOpenHumanProfile,
  onOpenInternalAppLink,
  onJumpToMessage,
}: {
  message: TimelineItem;
  agentLaunches: readonly SerializedAgentLaunch[];
  /** What this Agent message changed on pages, since its previous message. */
  pageEdits?: readonly PageMessageEdit[];
  agentStops?: readonly SerializedAgentStop[];
  /** The invocation query has answered, so an empty stop list is a real absence. */
  stopReceiptsLoaded?: boolean;
  invocationRejections?: readonly SerializedAgentInvocationRejection[];
  continuationInvocations?: readonly SerializedAgentContinuation[];
  messageTargetEvidence?: { executions: NonNullable<AgentInvocationQueryPage["executions"]> };
  launchStatusUnavailable?: boolean;
  onRetryAgentLaunch: (launch: SerializedAgentLaunch) => Promise<void>;
  onLaunchAnyway?: (messageId: string, body: string, sourceMention: string) => Promise<void>;
  onRunCommand?: (body: string) => Promise<void>;
  /** Sends a refused summon again (signed out, machine offline) once the cause is fixed; false when the viewer cannot. */
  onResendRefusedSummon?: (sourceMessageId: string, sourceMention: string) => Promise<boolean>;
  /** Whether the viewer wrote that refused summon, so the notice can offer to send it again. */
  ownsRefusedSummon?: (sourceMessageId: string) => boolean;
  /** A new conversation's first message: which Agent starts, chosen for a few seconds. */
  askOffered?: boolean;
  askCatalogReady?: boolean;
  askHasRegistrations?: boolean;
  onAskAgent?: (messageId: string, body: string, harness: string) => Promise<void>;
  launchWindow?: InteractionDecisionWindow;
  launchOptions?: readonly InteractionLaunchOption[];
  onLaunchChoice?: (messageId: string, body: string, harness: string | null) => Promise<void>;
  /** Something follows this message in the conversation. */
  followed?: boolean;
  /** Puts `@<mention>` in the composer, for a summon its author finishes there. */
  onComposeMention?: (mention: string) => void;
  /** A thread root rendered from its parent Channel; media remains source-owned. */
  contextOnly?: boolean;
  /** Keep the opening context of a thread readable before folding later long messages. */
  initiallyExpanded?: boolean;
  /** Its thread's head already shows a page discussion's passage. */
  foldsDiscussionHead?: boolean;
  /** Narrow desktop browser companion: inline small avatar, full-width message body, desktop hover actions. */
  compactLayout?: boolean;
  /** Inline web-page popover card: approval/decision/secret/sign-in cards render read-only and delegate to the side panel. */
  onHandleApprovalInSidePanel?: (messageId?: string) => void;
  /** This row's turn-failure notice was followed by that Agent's own later message. */
  turnContinued?: boolean;
  /** Opens the Profile view for a human sender. Slack: the avatar is a link. */
  onOpenHumanProfile: (userId: string) => void;
} & MessageRowProps) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const [copied, setCopied] = useState(false);
  const [copiedAttachmentId, setCopiedAttachmentId] = useState<string | null>(null);
  const [failedAttachmentCopyId, setFailedAttachmentCopyId] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [inlineReactionsOpen, setInlineReactionsOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingBody, setEditingBody] = useState(message.body);
  const [openAttachment, setOpenAttachment] = useState<ChannelAttachment | null>(null);
  const imageAttachments = useMemo(
    () => (message.attachments ?? []).filter(
      (attachment) => presentationAttachmentKind(attachment) === "image"
    ),
    [message.attachments]
  );
  // Store contents are the source of truth. This revision only asks React to
  // repaint after a shared load settles, so an authority change cannot render
  // the previous store for one commit while an effect catches up.
  const [, setAttachmentMediaRevision] = useState(0);
  useSystemBackHandler(Boolean(openAttachment || actionsOpen), () => {
    if (openAttachment) setOpenAttachment(null);
    else setActionsOpen(false);
    return true;
  });
  const attachmentMediaMountedRef = useRef(true);
  const [rebornControlVisible, setRebornControlVisible] = useState(false);
  // Reborn asks in place like the Instance controls: arm, then send.
  const [rebornSenderArmed, setRebornSenderArmed] = useState(false);
  const [rebornToolbarPosition, setRebornToolbarPosition] = useState<CSSProperties>({ left: 0, top: 0 });
  const actionsRef = useRef<HTMLDivElement | null>(null);
  // Images open out of their thumbnails here and return into them.
  const attachmentGridRef = useRef<HTMLDivElement | null>(null);
  const editingTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messageAvatarRef = useRef<HTMLDivElement | null>(null);
  const rebornToolbarRef = useRef<HTMLDivElement | null>(null);
  const avatarLongPressTimerRef = useRef<number | null>(null);
  const avatarLongPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const avatarLongPressTriggeredRef = useRef(false);
  const rebornHoverTimerRef = useRef<number | null>(null);
  const rebornHoveringRef = useRef(false);
  const senderStatus = useMessageSenderStatus({ channelId: message.channelId,
    instanceId: message.senderKind === "agent" ? message.senderInstanceId : undefined,
    senderId: message.linkOrigin?.kind === "reply" ? undefined : message.senderId, name: message.author });
  const canRebornSender = canRebornMessageSender(message, senderStatus);
  const humanSenderUserId = message.senderKind === "user" && message.senderId
    ? message.senderId.replace(/^user:/, "")
    : null;
  // A page discussion's first message shows only what was written where its thread's head shows the
  // passage; anywhere else the passage and its link back open the conversation.
  // A program's request of an Agent carries how to answer after what it asks: that part is for the Agent alone.
  const answerFrom = message.senderKind === "system" ? message.metadata?.nornAnswerFrom : undefined;
  const displayBody = normalizeMessageBodyForDisplay(
    foldsDiscussionHead ? foldedDiscussionBody(message.body)
      : typeof answerFrom === "number" && answerFrom > 0 ? message.body.slice(0, answerFrom) : message.body, message.senderKind);
  const nonOperationalRanges = useMemo(() => /[@＠]/u.test(displayBody) ? nonOperationalMentionRanges(displayBody) : [], [displayBody]);
  const markdownComponents = useMemo(
    () => createMessageMarkdownComponents(onOpenInternalAppLink),
    [onOpenInternalAppLink]
  );
  // Mention chips compare the mentioned member's cursor against this one
  // message. Server-sent statuses stay authoritative where the Hub sent them.
  // The Hub runs a connector command once, on send; an edit or a quote of it runs nothing.
  const connectorInvocation = useMemo(() => contextOnly || message.editedAt ? undefined : parseConnectorInvocation(displayBody),
    [contextOnly, message.editedAt, displayBody]);
  // Model and effort statements answer on the statement, as a stop does.
  const controlInvocations = useMemo(() => contextOnly || message.editedAt ? [] : parseAgentControlInvocations(displayBody),
    [contextOnly, message.editedAt, displayBody]);
  const mentionReadMessageScope = useMemo<MentionReadMessageScope>(() => ({
    launches: contextOnly || message.editedAt ? [] : agentLaunches,
    // A thread root is a quote of the command. An edit no longer matches the fenced body.
    ...(contextOnly || message.editedAt ? {} : { stops: agentStops, stopReceiptsLoaded }),
    rejections: contextOnly ? [] : invocationRejections,
    ...(controlInvocations.length ? { controls: controlInvocations } : {}),
    ...(!contextOnly && message.commandNotices ? { notices: message.commandNotices } : {}),
    ...(!contextOnly && !message.editedAt && message.interruptedInstances?.length
      ? { interrupts: message.interruptedInstances } : {}),
    continuations: contextOnly || message.editedAt ? [] : continuationInvocations,
    executions: contextOnly || message.editedAt ? [] : messageTargetEvidence?.executions,
    sourceBody: displayBody,
    nonOperationalRanges,
    launchStatusUnavailable,
    onRetryLaunch: onRetryAgentLaunch,
    ...(!contextOnly && message.own && message.messageId && onLaunchAnyway
      ? { onLaunchAnyway: (sourceMention: string) => onLaunchAnyway(message.messageId!, message.body, sourceMention) } : {}),
    // The next step of a refused command is offered to the person who wrote it.
    ...(!contextOnly && message.own && onRunCommand ? { onRunCommand } : {}),
    ...(!contextOnly && !message.editedAt ? { sentAt: message.sentAt } : {}),
    ...(message.sequence ? { sequence: message.sequence } : {}),
    ...(message.mentionReadStatuses?.length ? { statuses: message.mentionReadStatuses } : {}),
  }), [message.mentionReadStatuses, message.sequence, agentLaunches, agentStops, stopReceiptsLoaded, invocationRejections, controlInvocations, message.commandNotices, message.interruptedInstances, continuationInvocations, messageTargetEvidence, launchStatusUnavailable, onRetryAgentLaunch, onLaunchAnyway, onRunCommand, contextOnly, displayBody, nonOperationalRanges, message.editedAt, message.own, message.messageId, message.body, message.sentAt]);
  // Only the Hub writes an App's system fact, so only there does a receipt's text read as one.
  // An App's event that carries its own private result (a new Gmail message the connector read) is drawn as that result.
  const privateEventOwner = message.senderKind === "app" && message.provenance !== "system_fact"
    && typeof message.metadata?.xmatrixPrivateConnectorResultOwner === "string";
  // A Stripe message from before events carried a card draws as the same card, read out of its text.
  const eventCard = useMemo(() => {
    if (message.senderKind !== "app") return undefined;
    const legacy = message.senderId === "app:stripe" ? legacyStripeEventFacts(message.body) : undefined;
    return eventCardOf(message.metadata) ?? (legacy ? stripeEventWords(legacy).card : undefined);
  }, [message.senderKind, message.senderId, message.metadata, message.body]);
  // A person's review or comment from GitHub; a stretch of bare pull request facts arrives as `pullRequests`.
  const githubFact = useMemo(() => {
    const fact = timelineItemGitHubFact(message);
    return fact?.event === "reviewed" || fact?.event === "commented" ? fact : undefined;
  }, [message]);
  const connectorReceipt = useMemo(() => message.senderKind !== "app" ? undefined
    : message.provenance === "system_fact" ? parseConnectorReceipt(message.body)
    : privateEventOwner ? [{ subject: "New message", detail: "", private: true }] : undefined,
  [message.senderKind, message.provenance, message.body, privateEventOwner]);
  const questionnaire = questionnaireMetadata(message.metadata);
  /* Cards the Hub posts are drawn only from a message the Hub wrote: its provenance is a key
     callers cannot set, while the card fields themselves are not. Anyone else's lookalike reads as text. */
  const hubMetadata = message.provenance === "system_fact" ? message.metadata : undefined;
  const onboardingStage = onboardingStageOf(hubMetadata);
  const signedOutNotice = harnessSignedOutNoticeOf(hubMetadata);
  const offlineNotice = signedOutNotice ? null : machineOfflineNoticeOf(hubMetadata);
  const turnFailure = signedOutNotice ? null : turnFailureEvidenceOf(message.metadata);
  const quotaRetryId = quotaRetryOfferId(message.metadata);
  const crossSpaceRead = crossSpaceReadMetadata(hubMetadata);
  const supportHandoff = supportHandoffCardOf(hubMetadata);
  useSupportAccessNoteRefresh(hubMetadata, message.body);
  const nornRequest = nornRequestMetadata(hubMetadata);
  const secretRequest = crossSpaceRead ? null : secretRequestMetadata(hubMetadata);
  const secretAccessRequest = crossSpaceRead ? null : secretAccessRequestMetadata(hubMetadata);
  const settingsRequest = settingsCardOf(hubMetadata);
  const routingDecision = parsePresentedRoutingDecision(message.metadata?.routingDecision);
  const collapsible = !routingDecision && isLongMessageBody(displayBody);
  /* A thread is its own Channel, so it can be archived while its parent stays
     active. The replies chip is that thread's only representation out here, so
     it carries the state: archived means readable but frozen, and someone
     deciding whether to open it should see that before they click. */
  const threadChip = threadChipState(message);
  const recalled = Boolean(message.recalledAt);
  const isOutboundPending = contextOnly || message.sendStatus === "pending" ||
    message.sendStatus === "unconfirmed" || message.sendStatus === "failed";
  const unsentStatus = message.sendStatus === "unconfirmed" || message.sendStatus === "failed"
    ? message.sendStatus : undefined;
  const canEditMessage = message.own && !recalled && !isOutboundPending && Boolean(message.messageId);
  const sourceApplication = messageExternalAppSource(message.metadata);
  const canSaveEdit = Boolean(editingBody.trim()) && editingBody.trim() !== message.body;

  const refreshAttachmentMedia = useCallback(() => {
    if (attachmentMediaMountedRef.current && mediaStore.active && !mediaStore.released) {
      setAttachmentMediaRevision((revision) => revision + 1);
    }
  }, [mediaStore]);

  const resolveAttachmentMedia = useCallback(async (
    attachment: ChannelAttachment,
  ): Promise<ChannelAttachment> => {
    if (!message.messageId && attachmentSource(attachment)) return attachment;
    const identity = relayV2AttachmentMediaIdentity(attachment);
    if (!identity) return attachment;
    if (!mediaStore.active || mediaStore.released) {
      throw new Error("Attachment view was closed");
    }
    const resolved = mediaStore.resolved.get(identity);
    if (resolved) return resolved;
    const pending = mediaStore.loads.get(identity);
    let load: Promise<ChannelAttachment>;
    if (pending) {
      load = pending;
    } else {
      const channelId = message.channelId ?? channel?.id;
      if (!token || !channelId || !message.messageId) {
        // Fail closed when identity-backed media cannot be hydrated. Record the
        // failure so the row leaves "Loading attachment" forever.
        const reason = "Local attachment media is unavailable";
        mediaStore.failures.set(identity, reason);
        refreshAttachmentMedia();
        throw new Error(reason);
      }
      const loadRef = {
        channelId,
        messageId: message.messageId,
        attachmentId: attachment.id,
      };
      load = (async () => {
        const result = await productMessageAttachmentMediaClient.loadMessageAttachment(
          token,
          loadRef,
          (received, total) => noteMessageAttachmentMediaProgress(mediaStore, identity, received, total ?? (attachment.size || null)),
        );
        if (!mediaStore.active || mediaStore.released) {
          throw new Error("Attachment view was closed");
        }
        // The store outlives a virtualized row, but not its authority. A
        // deactivated store cannot retain the result of an in-flight request.
        const objectUrl = URL.createObjectURL(result.body);
        const next: ChannelAttachment = {
          ...attachment,
          ...result.attachment,
          kind: attachmentKind(result.attachment.mimeType, result.attachment.name),
          dataUrl: undefined,
          url: objectUrl,
          // Keep the body for clipboard copy: CSP blocks blob: object-URL requests.
          localMediaBlob: result.body,
        } as ChannelAttachment;
        if (!commitMessageAttachmentMedia(mediaStore, identity, next, objectUrl, result.body.size)) {
          throw new Error("Attachment view was closed");
        }
        mediaStore.failures.delete(identity);
        return next;
      })().catch((error) => {
        if (!mediaStore.active || mediaStore.released) throw error;
        mediaStore.failures.set(identity, "attachment media load failed");
        throw error;
      }).finally(() => {
        mediaStore.loads.delete(identity);
        clearMessageAttachmentMediaProgress(mediaStore, identity);
      });
      mediaStore.loads.set(identity, load);
    }
    try {
      const next = await load;
      refreshAttachmentMedia();
      return next;
    } catch (error) {
      refreshAttachmentMedia();
      throw error;
    }
  }, [channel?.id, mediaStore, message.channelId, message.messageId, refreshAttachmentMedia, token]);

  useEffect(() => {
    attachmentMediaMountedRef.current = true;
    return () => {
      // Only this row goes away. Its media belongs to the store, which is
      // released when it leaves the recent set or the viewer changes.
      attachmentMediaMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!message.attachments?.length) return;
    mediaStore.progressListeners.add(refreshAttachmentMedia);
    return () => {
      mediaStore.progressListeners.delete(refreshAttachmentMedia);
    };
  }, [mediaStore, message.attachments?.length, refreshAttachmentMedia]);

  useLayoutEffect(() => {
    // A lightbox holds a resolved attachment separately from the row. Close it
    // with the store so a revocation cannot leave its old object URL on screen.
    setOpenAttachment(null);
  }, [mediaStore]);

  useEffect(() => {
    for (const attachment of message.attachments ?? []) {
      // Authority online history returns content-addressed metadata without a
      // presentation `kind`. Derive it from mimeType so every attachment
      // still hydrates instead of spinning on "Loading attachment" forever.
      presentationAttachmentKind(attachment);
      if (
        relayV2AttachmentMediaIdentity(attachment) &&
        !attachmentSource(attachment)
      ) {
        void resolveAttachmentMedia(attachment).catch(() => undefined);
      }
    }
  }, [message.attachments, resolveAttachmentMedia]);

  useEffect(() => {
    return () => {
      clearMessageLongPress(avatarLongPressTimerRef, avatarLongPressStartRef);
    };
  }, []);

  useEffect(() => {
    if (!actionsOpen) {
      setInlineReactionsOpen(false);
      return;
    }

    const closeOnOutsideClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node && actionsRef.current?.contains(target))) {
        setActionsOpen(false);
      }
    };

    // On click, not pointerdown: closing collapses this row's action row, and
    // a tap on the next message would land on whatever slid up under it.
    document.addEventListener("click", closeOnOutsideClick);
    return () => document.removeEventListener("click", closeOnOutsideClick);
  }, [actionsOpen]);

  const stableCopyAttachment = useStableCallback(copyAttachment);

  useEffect(() => {
    if (!openAttachment) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      // The image viewer closes itself on Escape, animating back to the thumbnail.
      if (event.key === "Escape" && openAttachment.kind !== "image") {
        setOpenAttachment(null);
        return;
      }
      // Lightbox has no text selection target; bind Ctrl/Cmd+C to image copy.
      if (
        openAttachment.kind === "image" &&
        (event.key === "c" || event.key === "C") &&
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey
      ) {
        const target = event.target;
        if (
          target instanceof Element &&
          target.closest("input, textarea, select, [contenteditable='true']")
        ) {
          return;
        }
        event.preventDefault();
        void stableCopyAttachment(openAttachment);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [openAttachment, stableCopyAttachment]);

  useEffect(() => {
    if (!editing) return;
    setEditingBody(message.body);
    scheduleTextareaSelection(
      () => editingTextareaRef.current,
      message.body,
      { start: message.body.length, end: message.body.length }
    );
  }, [editing, message.body]);

  async function copyMessage() {
    await copyTextToClipboard(messageCopyText(message));
    setCopied(true);
    setActionsOpen(false);
    window.setTimeout(() => setCopied(false), 1200);
  }

  async function copyAttachment(attachment: ChannelAttachment) {
    try {
      // Pass a resolver instead of awaiting media first: clipboard.write must
      // start under the click's user activation; Chromium rejects delayed writes.
      await copyImageAttachmentToClipboard(attachment, () => resolveAttachmentMedia(attachment));
      setCopiedAttachmentId(attachment.id);
      setFailedAttachmentCopyId(null);
      window.setTimeout(() => setCopiedAttachmentId((id) => (id === attachment.id ? null : id)), 1200);
    } catch (error) {
      // eslint-disable-next-line no-console -- field-visible clipboard failures
      console.error("Copy attachment failed", error);
      setCopiedAttachmentId(null);
      setFailedAttachmentCopyId(attachment.id);
      window.setTimeout(() => setFailedAttachmentCopyId((id) => (id === attachment.id ? null : id)), 1800);
    }
  }

  async function openMessageAttachment(attachment: ChannelAttachment) {
    setOpenAttachment({ ...attachment, kind: presentationAttachmentKind(attachment) });
    try {
      const ready = await resolveAttachmentMedia(attachment);
      setOpenAttachment((current) => current?.id === attachment.id && mediaStore.active && !mediaStore.released
        ? { ...ready, kind: presentationAttachmentKind(ready) }
        : current);
    } catch {
      setOpenAttachment((current) => current?.id === attachment.id ? null : current);
    }
  }

  /** The message's images as the viewer pages through them, each with its source once loaded. */
  function galleryImages(open: ChannelAttachment): GalleryImage[] {
    const images = imageAttachments.map((attachment) => {
      const identity = relayV2AttachmentMediaIdentity(attachment);
      const resolved = (identity ? mediaStore.resolved.get(identity) : undefined)
        ?? (attachment.id === open.id ? open : attachment);
      return { id: attachment.id, name: attachment.name, src: attachmentSource(resolved) };
    });
    return images.some((image) => image.id === open.id)
      ? images
      : [{ id: open.id, name: open.name, src: attachmentSource(open) }];
  }

  function attachmentThumbnail(id: string) {
    return attachmentGridRef.current?.querySelector<HTMLElement>(`[data-lightbox-origin="${CSS.escape(id)}"]`) ?? null;
  }

  /** The open attachment's full-screen view: images in the zoomable gallery, video and Markdown in a plain frame. */
  function attachmentLightbox(open: ChannelAttachment) {
    const openIdentity = relayV2AttachmentMediaIdentity(open);
    const openProgress = openIdentity ? mediaStore.progress.get(openIdentity) : undefined;
    const actions = (
      <>
        <a
          href={attachmentDownloadHref(open)}
          download={attachmentDownloadName(open)}
          title={`Download ${open.name}`}
          aria-label={`Download ${open.name}`}
          className={cn("app-attachment-lightbox-download absolute left-1 top-1 size-10", LIGHTBOX_BUTTON_CLASS)}
        >
          <Download className="size-5" />
        </a>
        {open.kind === "image" && (
          <button
            type="button"
            title={
              attachmentCopyLabel(open.name, failedAttachmentCopyId === open.id, copiedAttachmentId === open.id)
            }
            aria-label={
              attachmentCopyLabel(open.name, failedAttachmentCopyId === open.id, copiedAttachmentId === open.id)
            }
            onClick={() => void copyAttachment(open)}
            className={cn(
              "app-attachment-lightbox-copy absolute left-12 top-1 size-10",
              LIGHTBOX_BUTTON_CLASS,
              failedAttachmentCopyId === open.id && "bg-destructive/85 hover:bg-destructive"
            )}
          >
            {copiedAttachmentId === open.id ? <Check className="size-5" /> : <Copy className="size-5" />}
          </button>
        )}
      </>
    );
    if (open.kind === "image") {
      return (
        <ImageGalleryLightbox
          images={galleryImages(open)}
          activeId={open.id}
          onActiveChange={(id) => {
            const next = imageAttachments.find((attachment) => attachment.id === id);
            if (next) void openMessageAttachment(next);
          }}
          onClose={() => setOpenAttachment(null)}
          originFor={attachmentThumbnail}
          actions={actions}
        />
      );
    }
    return (
      <AttachmentLightbox label={open.name} onRequestClose={() => setOpenAttachment(null)} actions={actions}>
        {open.kind === "video" && !attachmentSource(open) ? (
          <MediaDownloadProgress
            label="Downloading video"
            progress={openProgress}
            className="app-media-skeleton-stage bg-black text-white/90"
          />
        ) : open.kind === "video" ? (
          <MediaPlayer
            kind="video"
            name={open.name}
            src={attachmentSource(open)}
            poster={open.thumbnailUrl}
            className="max-h-[94dvh] max-w-[96vw] bg-black object-contain"
            autoPlay
          />
        ) : open.kind === "markdown" && attachmentSource(open) ? (
          <MarkdownAttachmentViewer attachment={open} />
        ) : (
          <MediaSkeleton label="Loading attachment" className="app-media-skeleton-stage" />
        )}
      </AttachmentLightbox>
    );
  }

  async function downloadMessageAttachment(attachment: ChannelAttachment) {
    try {
      const ready = await resolveAttachmentMedia(attachment);
      const href = attachmentDownloadHref(ready);
      if (!href) return;
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = attachmentDownloadName(ready);
      anchor.click();
    } catch {
      // The row-level unavailable state remains visible and no legacy URL fallback is attempted.
    }
  }

  function requestEdit() {
    setActionsOpen(false);
    setEditingBody(message.body);
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setEditingBody(message.body);
  }

  function saveEdit() {
    const trimmed = editingBody.trim();
    if (!trimmed || trimmed === message.body) return;
    onEdit(message, trimmed);
    setEditing(false);
  }

  function requestRecall() {
    setActionsOpen(false);
    if (!window.confirm("Recall this message?")) return;
    onRecall(message);
  }

  function requestReply() {
    setActionsOpen(false);
    onReply(message);
  }

  function openThread() {
    setActionsOpen(false);
    onOpenThread(message);
  }

  /* Touch devices have no hover (phones and tablets alike), so a tap on the
     message opens its actions as a row under it, and a second tap closes them.
     Taps that already mean something (links, buttons, mention chips,
     attachments) keep their meaning, and a finished text selection is left
     alone so long-press still selects text. */
  function handleRowClick(event: ReactMouseEvent<HTMLDivElement>) {
    const hasHover = typeof window.matchMedia === "function" && window.matchMedia("(hover: hover)").matches;
    if (compactLayout || recalled || isOutboundPending || editing || hasHover) return;
    if (isMessageActionBypassTarget(event.target)) return;
    if (event.target instanceof Element && event.target.closest("[data-mobile-inline-actions='true'], summary, label, img, video")) return;
    if (window.getSelection()?.isCollapsed === false) return;
    setActionsOpen((open) => !open);
  }

  function handleAvatarPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (compactLayout || !canMentionMessageSender(message) || event.pointerType === "mouse" || window.innerWidth >= 768) {
      return;
    }
    event.stopPropagation();
    clearMessageLongPress(avatarLongPressTimerRef, avatarLongPressStartRef);
    avatarLongPressTriggeredRef.current = false;
    avatarLongPressStartRef.current = { x: event.clientX, y: event.clientY };
    avatarLongPressTimerRef.current = window.setTimeout(() => {
      avatarLongPressTimerRef.current = null;
      avatarLongPressTriggeredRef.current = true;
      onMentionSender(message);
      navigator.vibrate?.(10);
    }, 450);
  }

  function handleAvatarPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = avatarLongPressStartRef.current;
    if (!start) return;
    if (Math.abs(event.clientX - start.x) > 10 || Math.abs(event.clientY - start.y) > 10) {
      clearMessageLongPress(avatarLongPressTimerRef, avatarLongPressStartRef);
    }
  }

  function handleAvatarPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    if (avatarLongPressStartRef.current || avatarLongPressTimerRef.current) {
      event.stopPropagation();
    }
    clearMessageLongPress(avatarLongPressTimerRef, avatarLongPressStartRef);
  }

  function clearRebornHoverTimer() {
    if (rebornHoverTimerRef.current === null) return;
    window.clearTimeout(rebornHoverTimerRef.current);
    rebornHoverTimerRef.current = null;
  }

  const positionRebornToolbar = useCallback(() => {
    const avatar = messageAvatarRef.current;
    if (!avatar) return;
    const nextPosition = centeredToolbarPosition(avatar,
      rebornToolbarRef.current?.getBoundingClientRect().width || 96);
    setRebornToolbarPosition((current) => {
      if (current.left === nextPosition.left && current.top === nextPosition.top) {
        return current;
      }
      return nextPosition;
    });
  }, []);

  function startRebornHoverReveal() {
    if (!canRebornSender) return;
    rebornHoveringRef.current = true;
    clearRebornHoverTimer();
    rebornHoverTimerRef.current = window.setTimeout(() => {
      rebornHoverTimerRef.current = null;
      if (rebornHoveringRef.current) {
        setRebornControlVisible(true);
      }
    }, 300);
  }

  function hideRebornControl() {
    rebornHoveringRef.current = false;
    clearRebornHoverTimer();
    setRebornSenderArmed(false);
    if (!reborningSender) {
      setRebornControlVisible(false);
    }
  }

  useEffect(() => {
    return () => {
      clearRebornHoverTimer();
    };
  }, []);

  useEffect(() => {
    if (reborningSender) {
      setRebornControlVisible(true);
      return;
    }
    if (!rebornHoveringRef.current) {
      setRebornControlVisible(false);
    }
  }, [reborningSender]);

  useLayoutEffect(() => {
    if (!canRebornSender || !(rebornControlVisible || reborningSender)) return;
    const avatar = messageAvatarRef.current;
    const toolbar = rebornToolbarRef.current;
    const layoutRoot = avatar?.closest(".app-message-surface");
    if (!avatar || !toolbar || !layoutRoot) {
      positionRebornToolbar();
      return;
    }

    return observeToolbarLayout(avatar, toolbar, layoutRoot, positionRebornToolbar, false);
  }, [canRebornSender, rebornControlVisible, reborningSender, positionRebornToolbar]);

  // An attachment of the message as it is drawn, under its words or where its words put it (inline-pictures.tsx).
  const renderAttachment = (attachment: ChannelAttachment) => {
    const mediaIdentity = relayV2AttachmentMediaIdentity(attachment);
    const baseAttachment = mediaIdentity
      ? mediaStore.resolved.get(mediaIdentity) ?? attachment
      : attachment;
    // Authority product history omits presentation kind. Normalize so
    // render and load never disagree.
    const displayAttachment: ChannelAttachment = {
      ...baseAttachment,
      kind: presentationAttachmentKind(baseAttachment),
    };
    const source = attachmentSource(displayAttachment);
    // Without a verified media identity there is no loader path for
    // Relay V2 binary bodies — fail closed instead of spinning forever.
    const mediaLoadFailed = mediaIdentity
      ? mediaStore.failures.has(mediaIdentity)
      : !source;
    const mediaProgress = mediaIdentity ? mediaStore.progress.get(mediaIdentity) : undefined;
    const attachmentCopied = copiedAttachmentId === attachment.id;
    const attachmentCopyFailed = failedAttachmentCopyId === attachment.id;
    const upload = message.uploads?.find((item) => item.id === attachment.id);
    return (
      <div
        key={attachment.id}
        className={cn(
          "group/attachment relative min-w-0",
          (displayAttachment.kind === "video" || displayAttachment.kind === "markdown" || displayAttachment.kind === "file") &&
            "col-span-2 sm:col-span-3"
        )}
      >
        {playableMediaKind(displayAttachment.mimeType, displayAttachment.name) === "audio" ? (
          <div className="app-paper-tile p-3">
            <div className="mb-2 truncate text-sm font-medium">{displayAttachment.name}</div>
            {source ? (
              <MediaPlayer kind="audio" src={source} name={displayAttachment.name} />
            ) : mediaLoadFailed ? (
              <AttachmentMediaUnavailable />
            ) : (
              <MediaDownloadProgress label="Downloading audio" progress={mediaProgress} className="min-h-16 text-muted-foreground" />
            )}
            <button type="button" className="mt-2 text-xs text-primary underline" onClick={() => void downloadMessageAttachment(displayAttachment)}>
              Download {displayAttachment.name}
            </button>
          </div>
        ) : displayAttachment.kind === "video" ? (
          <MessageVideoAttachment
            name={displayAttachment.name}
            source={source}
            poster={displayAttachment.thumbnailUrl}
            width={displayAttachment.width}
            height={displayAttachment.height}
            mediaLoadFailed={mediaLoadFailed}
            mediaProgress={mediaProgress}
            mediaStore={mediaStore}
            onOpen={() => void openMessageAttachment(displayAttachment)}
            onDownload={() => void downloadMessageAttachment(displayAttachment)}
            unavailable={<AttachmentMediaUnavailable />}
            uploadOverlay={upload ? <SentUploadProgress upload={upload} media /> : undefined}
          />
        ) : displayAttachment.kind === "markdown" || displayAttachment.kind === "file" ? (
          <button
            type="button"
            title={`${displayAttachment.kind === "markdown" ? "Open" : "Download"} ${displayAttachment.name}`}
            aria-label={`${displayAttachment.kind === "markdown" ? "Open" : "Download"} ${displayAttachment.name}`}
            onClick={() => void (displayAttachment.kind === "markdown" ? openMessageAttachment : downloadMessageAttachment)(displayAttachment)}
            className="app-paper-tile flex w-full min-w-0 items-center gap-3 px-3 py-3 text-left transition-colors"
          >
            <span className="flex size-10 shrink-0 items-center justify-center text-muted-foreground">
              {displayAttachment.kind === "markdown" ? <FileText className="size-5" /> : <Paperclip className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-foreground">{displayAttachment.name}</span>
              <span className="block text-xs text-muted-foreground">{displayAttachment.kind === "markdown" ? "Markdown" : displayAttachment.mimeType || "File"} - {formatFileSize(displayAttachment.size)}</span>
            </span>
            {upload ? <SentUploadProgress upload={upload} media={false} />
              : displayAttachment.kind === "markdown"
                ? <Maximize2 className="size-4 shrink-0 text-muted-foreground" />
                : <Download className="size-4 shrink-0 text-muted-foreground" />}
          </button>
        ) : (
          <button
            type="button"
            title={`Open ${displayAttachment.name}`}
            aria-label={`Open ${displayAttachment.name}`}
            onClick={() => void openMessageAttachment(displayAttachment)}
            data-lightbox-origin={displayAttachment.id}
            className="message-image-attachment relative block max-w-[18rem] overflow-hidden rounded-[0.75rem] border border-border bg-transparent text-left"
          >
            {upload && <SentUploadProgress upload={upload} media />}
            {source ? (
              <LoadingImage
                src={source}
                alt={displayAttachment.name}
                className="block aspect-square w-full object-cover"
              />
            ) : mediaLoadFailed ? (
              <AttachmentMediaUnavailable />
            ) : (
              <MediaSkeleton label="Loading image" className="app-media-skeleton-image" />
            )}
          </button>
        )}
        {source && !upload && displayAttachment.kind === "image" && (
          <div className="absolute right-1.5 top-1.5 z-10 flex gap-1 opacity-100 transition md:opacity-0 md:group-hover/attachment:opacity-100">
            {displayAttachment.kind === "image" && (
              <button
                type="button"
                title={
                  attachmentCopyLabel(attachment.name, attachmentCopyFailed, attachmentCopied)
                }
                aria-label={
                  attachmentCopyLabel(attachment.name, attachmentCopyFailed, attachmentCopied)
                }
                onClick={(event) => {
                  event.stopPropagation();
                  void copyAttachment(displayAttachment);
                }}
                className={cn(
                  "flex size-8 items-center justify-center rounded-full bg-black/60 text-white shadow-lg transition hover:bg-black/75 focus-visible:opacity-100",
                  attachmentCopyFailed && "bg-destructive/85 hover:bg-destructive"
                )}
              >
                {attachmentCopied ? <Check className="size-4" /> : <Copy className="size-4" />}
              </button>
            )}
            <button
              type="button"
              title={`Download ${displayAttachment.name}`}
              aria-label={`Download ${displayAttachment.name}`}
              onClick={(event) => {
                event.stopPropagation();
                void downloadMessageAttachment(displayAttachment);
              }}
              className="flex size-8 items-center justify-center rounded-full bg-black/60 text-white shadow-lg transition hover:bg-black/75 focus-visible:opacity-100"
            >
              <Download className="size-4" />
            </button>
          </div>
        )}
      </div>
    );
  };
  const handleThisCardInSidePanel = onHandleApprovalInSidePanel
    ? () => onHandleApprovalInSidePanel(message.messageId)
    : undefined;
  const baseCardBody = onboardingStage ? (
    <OnboardingMessage stage={onboardingStage} spaceId={channel?.spaceId ?? null} token={token}
      userId={currentUserIdentityId.replace(/^user:/, "")} />
  ) : supportHandoff ? (
    <SupportHandoffCard card={supportHandoff} token={token} userId={currentUserIdentityId.replace(/^user:/, "")}
      onHandleInSidePanel={handleThisCardInSidePanel}
      body={<RichMessageContent body={displayBody} components={markdownComponents} />} />
  ) : crossSpaceRead ? (
    <CrossSpaceReadCard
      request={crossSpaceRead}
      token={token}
      userId={currentUserIdentityId.replace(/^user:/, "")}
      onHandleInSidePanel={handleThisCardInSidePanel}
    />
  ) : nornRequest && channel ? (
    <NornRequestCard request={nornRequest} channelId={channel.id} token={token}
      render={(text) => <RichMessageContent body={text} components={markdownComponents} />}
      userId={currentUserIdentityId.replace(/^user:/, "")}
      onHandleInSidePanel={handleThisCardInSidePanel}
      {...(message.commandNotices?.[0]?.body ? { outcome: message.commandNotices[0].body } : {})} />
  ) : settingsRequest && channel && token && message.messageId && message.sequence ? (
    <SettingsCard channelId={channel.id} messageId={message.messageId} sequence={message.sequence} token={token}
      userId={currentUserIdentityId.replace(/^user:/, "")} agentName={settingsRequest.agentName}
      onHandleInSidePanel={handleThisCardInSidePanel}
      {...(settingsRequest.reason ? { reason: settingsRequest.reason } : {})} />
  ) : secretRequest ? (
    <SecretRequestCardView
      request={secretRequest}
      messageId={message.messageId}
      token={token}
      userId={currentUserIdentityId.replace(/^user:/, "")}
      onHandleInSidePanel={handleThisCardInSidePanel}
    />
  ) : secretAccessRequest ? (
    <SecretAccessRequestCardView
      request={secretAccessRequest}
      messageId={message.messageId}
      token={token}
      userId={currentUserIdentityId.replace(/^user:/, "")}
      onHandleInSidePanel={handleThisCardInSidePanel}
    />
  ) : questionnaire ? (
    <QuestionnaireMessage
      questionnaire={questionnaire}
      message={message}
      onAnswer={onQuestionnaireAnswer}
      onHandleInSidePanel={handleThisCardInSidePanel}
    />
  ) : routingDecision ? (
    <RoutingDecisionBoard decision={routingDecision} />
  ) : quotaRetryId && channel ? (
    <QuotaRetryNotice id={quotaRetryId} channelId={channel.id} body={displayBody} spaceId={channel.spaceId??null}
      token={token} userId={currentUserIdentityId.replace(/^user:/, "")} />
  ) : signedOutNotice ? (
    <HarnessSignedOutNotice signedOut={signedOutNotice.signedOut} requestedBy={signedOutNotice.requestedBy}
      spaceId={channel?.spaceId ?? null} token={token}
      userId={currentUserIdentityId.replace(/^user:/, "")}
      onHandleInSidePanel={handleThisCardInSidePanel}
      onSignedIn={signedOutNotice.summon && onResendRefusedSummon && (() => onResendRefusedSummon(
        signedOutNotice.summon!.sourceMessageId, signedOutNotice.summon!.sourceMention))}
      notice={<RichMessageContent body={displayBody} components={markdownComponents} />} />
  ) : offlineNotice ? (
    <MachineOfflineNotice offline={offlineNotice.offline} sourceMention={offlineNotice.summon?.sourceMention}
      spaceId={channel?.spaceId ?? null} token={token} userId={currentUserIdentityId.replace(/^user:/, "")}
      onResend={offlineNotice.summon && onResendRefusedSummon && ownsRefusedSummon?.(offlineNotice.summon.sourceMessageId)
        ? () => onResendRefusedSummon(offlineNotice.summon!.sourceMessageId, offlineNotice.summon!.sourceMention) : undefined} />
  ) : turnFailure ? (
    <TurnFailureNotice evidence={turnFailure} agent={message.author} body={displayBody} continued={turnContinued}
      spaceId={channel?.spaceId ?? null} token={token} userId={currentUserIdentityId.replace(/^user:/, "")} />
  ) : eventCard ? (
    <EventCard card={eventCard} spaceId={channel?.spaceId ?? null} token={token} userId={currentUserIdentityId.replace(/^user:/, "")} />
  ) : message.pullRequests ? (
    <PullRequestSlip lines={message.pullRequests} runs={message.workflowRuns} />
  ) : githubFact ? (
    <GitHubWordsSlip fact={githubFact} />
  ) : connectorReceipt ? (
    <div {...(message.messageId && !connectorReceipt.some(entry => entry.private) ? { [MESSAGE_BODY_ATTRIBUTE]: message.messageId } : {})}>
      <ConnectorReceiptCard entries={connectorReceipt} collapsed={collapsible && !expanded} components={markdownComponents}
        {...(channel && message.messageId && typeof message.metadata?.xmatrixPrivateConnectorResultOwner === "string"
          ? { privateResult: { channelId: channel.id, messageId: message.messageId,
            ownerUserId: message.metadata.xmatrixPrivateConnectorResultOwner, token } } : {})} />
      {channel && token && !contextOnly && message.messageId && message.sequence &&
        connectorReceiptFixesOf(message.metadata).length ? (
        <SettingsCard channelId={channel.id} messageId={message.messageId} sequence={message.sequence} token={token}
          userId={currentUserIdentityId.replace(/^user:/, "")}
          onHandleInSidePanel={handleThisCardInSidePanel} />
      ) : null}
    </div>
  ) : isMachineRunFailureNotice(message) ? (
    <NamedMachineRunFailureNotice body={displayBody} metadata={message.metadata} spaceId={channel?.spaceId} token={token} />
  ) : null;
  // xMatrix's own failure notices offer to hand the conversation to support from where it went wrong.
  const cardBody = channel && !contextOnly && (isSupportableFailureNotice(hubMetadata) || turnFailure) ? (
    <div className="space-y-2">
      {baseCardBody ?? <RichMessageContent body={displayBody} components={markdownComponents} />}
      <SupportHandoffOffer channelId={channel.id} onHandleInSidePanel={handleThisCardInSidePanel} />
    </div>
  ) : baseCardBody;
  const hasCardBody = cardBody !== null || Boolean(message.isEvent);
  // A message that carries a program draws the program's flow over its text. An edit or a quote of it is no program.
  const programSpaceId = !contextOnly && !recalled && carriesNornBlock(displayBody) ? channel?.spaceId : undefined;
  const programFlow = useMemo(() => programSpaceId && token && message.messageId ? (
    <MessageProgramFlow spaceId={programSpaceId} programId={message.messageId} token={token}
      userId={currentUserIdentityId.replace(/^user:/, "")}
      render={(text) => <RichMessageContent body={text} components={markdownComponents} />} />
  ) : null, [programSpaceId, token, message.messageId, currentUserIdentityId, markdownComponents]);
  const richMessage = useMemo(() => prepareRichMessageContent({ body: hasCardBody ? "" : displayBody,
    collapsed: collapsible && !expanded, components: markdownComponents, connector: connectorInvocation }),
  [hasCardBody, displayBody, collapsible, expanded, markdownComponents, connectorInvocation]);
  const presentedBody = cardBody ?? (
    <MentionReadMessageScopeProvider scope={mentionReadMessageScope}>
      {/* Its text is where a passage can be selected to discuss (selection-discussion.ts). */}
      <div {...(message.messageId && !recalled ? { [MESSAGE_BODY_ATTRIBUTE]: message.messageId } : {})}>
        <MessagePicturesContext.Provider value={drawPicture}>
          <MessageProgramProvider value={programFlow}>{richMessage.content}</MessageProgramProvider>
        </MessagePicturesContext.Provider>
      </div>
    </MentionReadMessageScopeProvider>
  );
  // Written in the Chrome extension's side panel: the page the person was looking at (browser-page.ts). Theirs
  // alone to see (Daniel 2026-11-24): the Agent is told the page, the rest of the team is not shown their browsing.
  const browserPage = message.own ? browserPageOf(message.metadata) : null;
  const underWords = (message.attachments ?? []).filter((_attachment, index) =>
    !richMessage.picturedPlaces.has(index + 1));
  function drawPicture(place: number) {
    const attachment = message.attachments?.[place - 1];
    return attachment ? renderAttachment(attachment) : null;
  }

  if (message.isEvent) {
    const Icon = message.eventType ? EVENT_ICONS[message.eventType] || Hash : Hash;

    return (
      <div className={cn("app-message-row group flex items-center gap-2 py-1.5 text-xs text-muted-foreground hover:bg-muted/30", compactLayout ? "px-4" : "px-5")}>
        <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted">
          <Icon className="size-3.5" />
        </div>
        <span className="message-event-text min-w-0 flex-1 truncate">
          {message.author !== "xMatrix" ? `${message.author} - ${displayBody}` : displayBody}
        </span>
        <MessageCopyButton copied={copied} onCopy={() => void copyMessage()} />
        <MessageTimestamp value={message.sentAt} />
      </div>
    );
  }

  const avatarNode = (
      <div
        ref={messageAvatarRef}
        className={cn(
          compactLayout ? "app-message-author-avatar relative inline-flex shrink-0 items-center" : MESSAGE_AVATAR_SLOT_CLASS_NAME,
          canRebornSender && (rebornControlVisible || reborningSender) && "app-message-author-reborn-open"
        )}
        onPointerDown={handleAvatarPointerDown}
        onPointerMove={handleAvatarPointerMove}
        onPointerUp={handleAvatarPointerEnd}
        onPointerCancel={(event) => {
          handleAvatarPointerEnd(event);
          hideRebornControl();
        }}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse" || event.pointerType === "pen") {
            startRebornHoverReveal();
            positionRebornToolbar();
          }
        }}
        onPointerLeave={(event) => {
          handleAvatarPointerEnd(event);
          hideRebornControl();
        }}
        onClickCapture={(event) => {
          if (!avatarLongPressTriggeredRef.current) return;
          avatarLongPressTriggeredRef.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
        onContextMenu={(event) => {
          if (!compactLayout && canMentionMessageSender(message) && window.innerWidth < 768) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <Face
          of={message.face}
          status={senderStatus}
          size={compactLayout ? "sm" : "md"}
          showKindBadge={false}
          glass={false}
          className={compactLayout ? "message-author-avatar size-8 min-h-8 min-w-8 max-h-8 max-w-8 p-0" : MESSAGE_AVATAR_CLASS_NAME}
          onClick={
            message.senderKind === "agent" && !message.reservedSystemAgent
              ? () => onOpenAgentTrace({
                  id: message.senderId,
                  instanceId: message.senderInstanceId,
                  instanceIds: message.senderInstanceId ? [message.senderInstanceId] : undefined,
                  exactInstanceIds: message.senderInstanceId ? [message.senderInstanceId] : undefined,
                  instanceScoped: Boolean(message.senderInstanceId),
                  channelId: channel?.id,
                  name: message.author,
                  status: senderStatus,
                  goal: message.senderGoal,
                  face: message.face,
                })
              : humanSenderUserId
                ? () => onOpenHumanProfile(humanSenderUserId)
                : undefined
          }
        />
        {canRebornSender ? (
          <div className="app-agent-work-actions app-message-author-reborn-actions" style={rebornToolbarPosition}>
            <div
              ref={rebornToolbarRef}
              className="app-agent-work-action-menu"
              role="toolbar"
              aria-label={`Reborn controls for ${message.author}`}
              onClick={(event) => event.stopPropagation()}
              onPointerDown={(event) => event.stopPropagation()}
              onTouchStart={(event) => event.stopPropagation()}
              onFocus={positionRebornToolbar}
            >
              <button
                type="button"
                aria-label={rebornSenderArmed ? `Confirm reborn ${message.author}` : `Reborn ${message.author}`}
                disabled={reborningSender || !isJoined}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  if (!rebornSenderArmed) {
                    setRebornSenderArmed(true);
                    return;
                  }
                  setRebornSenderArmed(false);
                  onRebornSender(message);
                }}
                className="app-agent-work-action"
                data-action="reborn"
                data-armed={rebornSenderArmed || undefined}
              >
                {reborningSender ? (
                  <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                )}
                <span>{rebornSenderArmed ? "Confirm" : "Reborn"}</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>
  );

  return (
    <div
      ref={actionsRef}
      onClick={handleRowClick}
      data-actions-open={actionsOpen || undefined}
      className={cn(
        compactLayout ? "app-message-row relative block px-4" : MESSAGE_ROW_CLASS_NAME,
        // Every message sits on the same paper: whose it is reads from the
        // header, not from a tinted row. An open action row or the row under
        // the pointer is a state, not an author, so it keeps its tone; the
        // hover tone says which message the bar above it acts on.
        // Only a header row opens with extra room, which sets one sender's
        // run apart from the last; every row closes alike, so the lines of a
        // run sit at one even pitch.
        message.continuation ? "py-0.5" : MESSAGE_ROW_HEADED_CLASS_NAME,
        "[@media(hover:hover)]:hover:bg-foreground/[0.035]",
        actionsOpen && "bg-muted"
      )}
    >
      {!recalled && !isOutboundPending && !editing && (
        <MessageHoverToolbar
          copied={copied}
          onCopy={() => void copyMessage()}
          onReply={() => onReply(message)}
          onReact={(emoji) => onReact(message, emoji)}
          onEdit={canEditMessage ? requestEdit : undefined}
          onRecall={canEditMessage ? requestRecall : undefined}
          compactLayout={compactLayout || foldsDiscussionHead}
        />
      )}
      {!compactLayout && (message.continuation ? (
        // Same sender, moments later, same tags: the header above still says who.
        // The hidden time is one body line tall and never wraps: wrapped, it
        // stood two lines high and spread one-line messages apart (user 2026-10-06).
        <div className="app-message-continuation-gutter mt-0.5 flex h-5 w-(--app-message-avatar-size) shrink-0 items-center justify-end self-start">
          {message.sendStatus === "pending" ? (
            // The row has no header to say it is still on its way.
            <MessageSendingMark />
          ) : (
          <MessageTimestamp value={message.sentAt} clock
            className="invisible whitespace-nowrap text-[10px] text-muted-foreground [.app-message-row:hover>.app-message-continuation-gutter>&]:visible" />
          )}
        </div>
      ) : avatarNode)}
      <div className={MESSAGE_COLUMN_CLASS_NAME}>
        {compactLayout && message.continuation && message.sendStatus === "pending" && (
          <div className="mb-0.5"><MessageSendingMark label /></div>
        )}
        {!message.continuation && (
        <div className={cn(MESSAGE_HEAD_CLASS_NAME, compactLayout && "mb-1 items-center gap-2")}>
          {compactLayout && avatarNode}
          {/* Sender, then the time, then every tag. The time is a property of the
              message itself, so it stays next to the author instead of being
              pushed around by however many tags the sender happens to carry.
              Tags that do not fit wrap whole onto the next line: every tag says
              something about the sender, so none is hidden or cut at the edge
              (user 2026-09-27, a phone showed half a Goal pill). */}
          <div className={cn(MESSAGE_META_CLASS_NAME, compactLayout && "gap-x-1.5")}>
          <span className={cn(MESSAGE_AUTHOR_NAME_CLASS_NAME, compactLayout && "text-[13.5px] font-bold")}>{message.author}</span>
          {sourceApplication && (
            <span className="text-xs text-muted-foreground" title="OAuth application name supplied by its registration">
              via {sourceApplication.name}
            </span>
          )}
          <MessageTimestamp value={message.sentAt} className={MESSAGE_HEADER_TIMESTAMP_CLASS_NAME} />
          {message.sendStatus === "pending" && <MessageSendingMark label />}
          <span className="contents">
          {message.senderKind === "agent" && !message.reservedSystemAgent &&
            (!message.retagged || message.retagged.keys.some((key) => key === "owner" || key === "machine")) && (
            <NamedAgentIdentityLabels message={message} spaceId={channel?.spaceId} token={token} />
          )}
          {message.linkOrigin && (
            <LinkOriginTag origin={message.linkOrigin} onOpenInternalAppLink={onOpenInternalAppLink} />
          )}
          {message.senderKind === "app" && !message.reservedSystemAgent && (
            <span className={tagClass("app-sender-kind-badge")}>
              App
            </span>
          )}
          {/* xMatrix's own onboarding speaks in its own voice; the tag would only say who wrote it twice.
              A program's request is an ask of a person, which its card says; "system fact" would call it a notice. */}
          {shouldShowProvenanceBadge(message.provenance) && !onboardingStage && !connectorReceipt && !nornRequest && (
            <span
              className={provenanceBadgeClass(message.provenance, message.body)}
              title={provenanceTitle(message.provenance, message.body)}
            >
              {provenanceLabel(message.provenance, message.body)}
            </span>
          )}
          {message.senderKind === "agent" && !message.reservedSystemAgent && senderStatus === "offline" && (
            <span
              className={tagClass("app-sender-instance-stale-badge")}
              title="This message came from an agent instance that is no longer live in this channel."
            >
              instance offline
            </span>
          )}
          {message.retagged ? (
            <RetaggedHeaderTags message={message} previous={message.retagged.previous} keys={message.retagged.keys} />
          ) : (<>
          {message.senderKind === "agent" && (
            <GoalStatusBadge goal={message.senderGoal} />
          )}
          {message.senderKind === "agent" && message.senderGitBranch && (
            <BranchBadge branch={message.senderGitBranch} />
          )}
          {message.senderKind === "agent" &&
            message.senderStatusChips?.map((chip) => (
              <StatusChipBadge key={chip.id} chip={chip} />
            ))}
          </>)}
          </span>
          </div>
        </div>
        )}
        {recalled ? (
          <p className="py-1 text-sm italic text-muted-foreground">This message was recalled.</p>
        ) : editing ? (
          <form
            className="mt-1 max-w-3xl"
            onSubmit={(event) => {
              event.preventDefault();
              saveEdit();
            }}
          >
            <Textarea
              ref={editingTextareaRef}
              value={editingBody}
              onChange={(event) => setEditingBody(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  cancelEdit();
                }
                if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                  event.preventDefault();
                  saveEdit();
                }
              }}
              className="min-h-24 resize-y text-sm"
              aria-label="Edit message body"
            />
            <div className="mt-2 flex items-center gap-2">
              <button
                type="submit"
                disabled={!canSaveEdit}
                className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-2.5 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Check className="size-3.5" />
                Save
              </button>
              <button
                type="button"
                onClick={cancelEdit}
                className="inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-bold text-muted-foreground transition hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className={cn("relative", unsentStatus && "app-message-unsent-body")}>
            {message.replyTo && (
              <ReplyPreview reply={message.replyTo} onJump={onJumpToMessage} />
            )}
            {presentedBody}
            {!recalled && collapsible && !expanded && (
              // Disclosure is a different layer from the message actions: the
              // body fades out under `.rich-message-collapsed::after` and its
              // label rides on that gradient instead of wearing a glass chip.
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-start">
                <button
                  type="button"
                  onClick={() => setExpanded((current) => !current)}
                  className="message-collapse-button pointer-events-auto inline-flex h-11 items-center gap-1 px-4 text-xs font-bold text-muted-foreground transition hover:text-foreground md:h-8"
                  aria-expanded={false}
                >
                  <ChevronDown aria-hidden="true" className="pointer-events-none size-3.5 shrink-0" />
                  <span className="pointer-events-none">Show more</span>
                </button>
              </div>
            )}
          </div>
        )}
        {!recalled && message.editedAt && (
          <div className="mt-1 text-xs text-muted-foreground">edited {formatTime(message.editedAt)}</div>
        )}
        {/* What the message did on pages, as a tool call's result: outside its text, so folding the text keeps it. */}
        {pageEdits?.length && !recalled && message.messageId && channel ? (
          <PageEditCards edits={pageEdits} channelId={channel.id} messageId={message.messageId} />
        ) : null}
        {!recalled && collapsible && expanded && (
          <button
            type="button"
            onClick={() => setExpanded((current) => !current)}
            className="message-collapse-button mt-1.5 inline-flex h-11 items-center gap-1 px-4 text-xs font-bold text-muted-foreground transition hover:text-foreground md:h-8"
            aria-expanded={true}
          >
            <ChevronDown aria-hidden="true" className="pointer-events-none size-3.5 shrink-0 rotate-180" />
            <span className="pointer-events-none">Show less</span>
          </button>
        )}
        {!recalled && underWords.length > 0 && (
          <div ref={attachmentGridRef} className="mt-2 grid w-full max-w-[min(42rem,100%)] min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
            {underWords.map(renderAttachment)}
          </div>
        )}
        {!recalled && browserPage && (
          <a href={browserPage.href} target="_blank" rel="noreferrer" title={browserPage.href}
            onClick={(event) => openWebPageLink(event, browserPage.href)}
            className="message-browser-page mt-1 flex w-fit max-w-full items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <Globe aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">{browserPage.title || new URL(browserPage.href).host}</span>
          </a>
        )}
        {/* After the words and the pictures: unified live Jev decision line (pending handover or Hub window). */}
        {!recalled && !editing && !contextOnly && message.pendingLaunch && (
          <PendingLaunchDecisionLine decision={message.pendingLaunch} />
        )}
        {!recalled && !editing && !contextOnly && !askOffered && message.messageId && onLaunchChoice && launchWindow && (
          <FirstMessageLaunchChoice messageId={message.messageId} window={launchWindow}
            own={Boolean(message.own)} followed={followed} options={launchOptions}
            onSummon={message.own ? onRunCommand : undefined} onCompose={onComposeMention}
            onChoose={harness => onLaunchChoice(message.messageId!, message.body, harness)} />
        )}
        {!recalled && !editing && !contextOnly && message.own && askOffered && message.messageId && onAskAgent && channel && (
          <MessageAskLine options={launchOptions} catalogReady={askCatalogReady} hasRegistrations={askHasRegistrations}
            spaceId={channel.spaceId} token={token} userId={currentUserIdentityId.replace(/^user:/, "")}
            onAsk={harness => onAskAgent(message.messageId!, message.body, harness)} />
        )}
        {!contextOnly && !recalled && threadChip.present && !!message.threadReplies?.length && (
          <div className="app-thread-reply-preview mt-2 max-w-xl space-y-2 border-l-2 border-border pl-3">
            {message.threadReplies.map((reply) => (
              <div key={reply.id} className="flex w-full items-start gap-2 p-1 text-left text-xs">
                <Face of={reply.face} size="xs" shape="circle" showKindBadge={false} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{reply.author}</span>
                  <span className="line-clamp-2 whitespace-pre-wrap break-words text-muted-foreground">{reply.body}</span>
                </span>
              </div>
            ))}
          </div>
        )}
        {!contextOnly && !recalled && threadChip.present && (
          <button
            type="button"
            onClick={() => onOpenThread(message)}
            className={cn(
              "app-thread-summary mt-2 inline-flex h-8 max-w-full items-center gap-2 px-2.5 text-xs font-bold text-primary",
              COUNT_CHIP_MATERIAL_CLASS,
            )}
          >
            {message.threadReplyParticipants?.length ? (
              <span aria-hidden="true" className="app-thread-participant-stack flex shrink-0 -space-x-1.5">
                {message.threadReplyParticipants.map((participant) => (
                  <Face
                    key={participant.id}
                    of={participant.face}
                    size="xs"
                    shape="circle"
                    showKindBadge={false}
                    className="app-thread-participant-avatar rounded-full ring-2 ring-background"
                  />
                ))}
              </span>
            ) : (
              <MessageSquare aria-hidden="true" className="size-3.5 shrink-0" />
            )}
            <span className="truncate">{threadChip.label}</span>
          </button>
        )}
        {unsentStatus && !contextOnly && (
          // Neither a spinner nor a claim it failed when the result is unknown:
          // nothing is in flight any more, and the write may have committed. The
          // wording stays static, since the probe behind it is bounded and stops.
          <MessageUnsentNotice status={unsentStatus} error={message.sendError}
            onAction={(action) => onUnsentAction(message, action)} />
        )}
        {!recalled && !isOutboundPending && (
          <MessageReactions
            message={message}
            currentUserIdentityId={currentUserIdentityId}
            onReact={(emoji) => onReact(message, emoji)}
          />
        )}
        {!recalled && !isOutboundPending && actionsOpen && (
          <MobileInlineActions
            label="Message actions"
            className="[@media(hover:hover)]:hidden"
            actions={[
              { key: "reply", icon: Reply, label: "Reply", onSelect: requestReply },
              {
                key: "react",
                icon: SmilePlus,
                label: "React",
                pressed: inlineReactionsOpen,
                onSelect: () => setInlineReactionsOpen((open) => !open),
              },
              ...(message.threadChannelId
                ? [{ key: "thread", icon: MessageSquare, label: "Thread", onSelect: openThread }]
                : []),
              {
                key: "copy",
                icon: copied ? Check : Copy,
                label: copied ? "Copied" : "Copy",
                onSelect: () => void copyMessage(),
              },
              ...(canRebornSender
                ? [{
                    key: "reborn",
                    icon: RefreshCw,
                    label: reborningSender ? "Reborning…" : "Reborn",
                    confirm: true,
                    onSelect: () => {
                      setActionsOpen(false);
                      onRebornSender(message);
                    },
                  }]
                : []),
              ...(canEditMessage && !editing
                ? [
                    { key: "edit", icon: Pencil, label: "Edit", onSelect: requestEdit },
                    { key: "recall", icon: Trash2, label: "Recall", destructive: true, confirm: true, onSelect: () => {
                      setActionsOpen(false);
                      onRecall(message);
                    } },
                  ]
                : []),
            ]}
          >
            {inlineReactionsOpen && (
              <QuickReactionPicker
                className="app-mobile-inline-reactions"
                itemClassName="size-10 text-xl"
                onReact={(emoji) => {
                  setActionsOpen(false);
                  onReact(message, emoji);
                }}
              />
            )}
          </MobileInlineActions>
        )}
      </div>
      {openAttachment && attachmentLightbox(openAttachment)}
    </div>
  );
});

const NO_LAUNCH_OPTIONS: readonly InteractionLaunchOption[] = [];


/** A failed attachment. Loading is a skeleton in the media's own footprint. */
export function AttachmentMediaUnavailable({ className }: { className?: string } = {}) {
  return (
    <span
      className={cn(
        "app-attachment-placeholder flex h-full min-h-24 w-full flex-col items-center justify-center gap-1.5 text-xs text-muted-foreground",
        className
      )}
      data-state="failed"
      role="status"
    >
      <AlertTriangle className="size-4" aria-hidden="true" />
      Attachment unavailable
    </span>
  );
}



export function MarkdownAttachmentViewer({ attachment }: { attachment: ChannelAttachment }) {
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadMarkdown() {
      try {
        const text = await (await loadAttachmentBlob(attachment)).text();
        if (!cancelled) {
          setContent(text);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setContent("");
          setError(userErrorMessage(err, "Couldn't load this file"));
        }
      }
    }

    setContent("");
    setError(null);
    void loadMarkdown();
    return () => {
      cancelled = true;
    };
  }, [attachment]);

  return (
    <div className="flex h-full max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-md border border-border bg-background text-foreground shadow-2xl">
      <div className="flex min-h-12 items-center gap-3 border-b border-border bg-muted/50 px-4">
        <FileText className="size-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold">{attachment.name}</div>
          <div className="text-xs text-muted-foreground">{formatFileSize(attachment.size)}</div>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
        {error ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        ) : content ? (
          <div className="rich-message max-w-none text-[15px] leading-[1.75]">
            <ReactMarkdown remarkPlugins={markdownRemarkPlugins} components={messageMarkdownComponents}>
              {content}
            </ReactMarkdown>
          </div>
        ) : (
          <ContentSkeleton label="Loading Markdown" lines={6} />
        )}
      </div>
    </div>
  );
}



function MessageCopyButton({ copied, onCopy }: { copied: boolean; onCopy: () => void }) {
  return (
    <button
      type="button"
      title={copied ? "Copied" : "Copy message"}
      aria-label={copied ? "Copied" : "Copy message"}
      onClick={onCopy}
      className="ml-auto flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground opacity-0 transition hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </button>
  );
}



export function ReplyPreview({
  reply,
  onJump,
}: {
  reply: TimelineItem["replyTo"] & object;
  onJump: (messageId: string, sequence?: number) => void;
}) {
  return (
    <a
      href={`#message:${encodeURIComponent(reply.messageId)}`}
      onClick={(event) => {
        // A bare hash only asks the browser to find a DOM anchor, which a
        // virtualized timeline usually does not have. Hand the click to the
        // jump intent instead; the href stays for open-in-new-tab, where the
        // cold deep link runs the same intent after the channel loads.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onJump(reply.messageId, reply.sequence);
      }}
      /* A reply quotes the whole message, so it is the same yellow slip as a quoted passage: the words, then
         who wrote them in quiet ink (Daniel 2026-11-06: 引用整条消息和引用某段内容可以用同一种方式表达). */
      className="message-citation message-reply-citation"
    >
      <span className="message-citation-text">
        <InlineRowPreview text={foldedDiscussionBody(reply.body) || "Attachment"} />
      </span>
      <span className="message-citation-source">{reply.author}</span>
    </a>
  );
}



export function messageCopyText(message: TimelineItem): string {
  const body = normalizeMessageBodyForDisplay(message.body, message.senderKind);
  if (message.isEvent && message.author !== "xMatrix") {
    return `${message.author} - ${body}`;
  }
  return body;
}



const REACTION_LONG_PRESS_MS = 450;

export function reactionReactorsSummary(
  reaction: ChannelReaction,
  currentUserIdentityId: string
): string {
  const names = reaction.reactors.map((reactor) =>
    reactor.identityId === currentUserIdentityId ? "You" : reactor.label
  );
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function ReactionChip({
  reaction,
  currentUserIdentityId,
  onReact,
}: {
  reaction: ChannelReaction;
  currentUserIdentityId: string;
  onReact: (emoji: string) => void;
}) {
  const [touchCardOpen, setTouchCardOpen] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const reacted = reaction.reactors.some((reactor) => reactor.identityId === currentUserIdentityId);
  const who = reactionReactorsSummary(reaction, currentUserIdentityId);

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearLongPress, [clearLongPress]);

  useEffect(() => {
    if (!touchCardOpen) return;
    const close = () => setTouchCardOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("scroll", close, true);
    };
  }, [touchCardOpen]);

  return (
    <div className="app-reaction-shell relative" data-open={touchCardOpen || undefined}>
      <button
        type="button"
        aria-label={who ? `${who} reacted with ${reaction.emoji}` : `React with ${reaction.emoji}`}
        onPointerDown={(event) => {
          clearLongPress();
          suppressClickRef.current = false;
          if (event.pointerType === "mouse") return;
          longPressTimerRef.current = window.setTimeout(() => {
            longPressTimerRef.current = null;
            suppressClickRef.current = true;
            setTouchCardOpen(true);
          }, REACTION_LONG_PRESS_MS);
        }}
        onPointerUp={clearLongPress}
        onPointerCancel={clearLongPress}
        onPointerLeave={clearLongPress}
        onContextMenu={(event) => {
          if (suppressClickRef.current || longPressTimerRef.current !== null) event.preventDefault();
        }}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          onReact(reaction.emoji);
        }}
        className={cn(
          "flex h-6 select-none items-center gap-1 rounded-full border border-border bg-muted/50 px-2 text-xs [-webkit-touch-callout:none] hover:bg-muted",
          reacted && "border-primary/40 bg-primary/10 text-foreground"
        )}
      >
        <span>{reaction.emoji}</span>
        <span className="tabular-nums">{reaction.reactors.length}</span>
      </button>
      {who && (
        <span role="tooltip" className="app-reaction-tooltip app-hint-tooltip">
          {reaction.emoji} <strong>{who}</strong> reacted
        </span>
      )}
    </div>
  );
}

export function MessageReactions({
  message,
  currentUserIdentityId,
  onReact,
}: {
  message: TimelineItem;
  currentUserIdentityId: string;
  onReact: (emoji: string) => void;
}) {
  const reactions = message.reactions || [];
  if (!reactions.length) return null;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {reactions.map((reaction) => (
        <ReactionChip
          key={reaction.emoji}
          reaction={reaction}
          currentUserIdentityId={currentUserIdentityId}
          onReact={onReact}
        />
      ))}
    </div>
  );
}

function QuickReactionPicker({
  className,
  itemClassName = "size-7 text-sm",
  onReact,
}: {
  className?: string;
  itemClassName?: string;
  onReact: (emoji: string) => void;
}) {
  return (
    <div role="group" aria-label="Quick reactions" className={cn("flex gap-1", className)}>
      {QUICK_REACTION_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={`React ${emoji}`}
          className={cn("flex items-center justify-center rounded-full hover:bg-muted", itemClassName)}
          onClick={() => onReact(emoji)}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}



export type { AgentWorkItem } from "./workspace-shell-message-model";
import { errorFromResponse, xmatrixRawResponse } from "@/lib/query/api-client";



export const AgentWorkDetailsDock = memo(function AgentWorkDetailsDock({
  approvals,
  channel: catalogChannel,
  token,
  timeline,
  events,
  stoppingAgentInstanceIds,
  reborningAgentInstanceIds,
  onStopAgentInstance,
  onRebornAgentInstance,
  onHandoffAgentInstance,
  onOpenAgentTrace,
  traceAnchor = null,
  inPageMargin = false,
  compactLayout = false,
}: {
  approvals?: ReactNode;
  /** The dock item whose trace panel is open, if one is. */
  traceAnchor?: Element | null;
  /** A comment thread in a page's margin: the dock stands in flow above its reply box instead of floating over
   * the thread's last lines, so it covers nothing and the timeline keeps no room for it. */
  inPageMargin?: boolean;
  compactLayout?: boolean;
  channel: ChannelSnapshot | null;
  token: string | null;
  timeline: TimelineItem[];
  events: ObservabilityEvent[];
  stoppingAgentInstanceIds: ReadonlySet<string>;
  reborningAgentInstanceIds: ReadonlySet<string>;
  onStopAgentInstance: (
    agentId: string,
    instance: SerializedAgentInstance,
    agentLabel: string
  ) => void;
  onRebornAgentInstance: (
    agentId: string,
    instance: SerializedAgentInstance,
    agentLabel: string
  ) => void;
  onHandoffAgentInstance: (
    agentId: string,
    instance: SerializedAgentInstance,
    agentLabel: string
  ) => void;
  /** The anchor is the dock item the trace panel grows up out of. */
  onOpenAgentTrace: (target: AgentTraceTarget, anchor?: Element) => void;
}) {
  const realtimeChannels = useContext(RealtimeChannelsContext);
  const realtimeEvents = useContext(RealtimeEventsContext);
  const launchQuery = useChannelAgentLaunches(catalogChannel, token, timeline);
  const launches = launchQuery.data?.launches ?? NO_LAUNCHES;
  const channelId = catalogChannel?.id ?? "";
  const presentedViews = useRef<readonly AgentWorkView[]>([]);
  const selectWork = useMemo(() => createAgentWorkSelection(channel => buildAgentWorkItems(channel, events, launches), presentedViews.current),
    [events, launches]);
  const workItems = useRealtimeChannelSelection(catalogChannel, selectWork);
  // Share equal presentation across new query/event inputs. This cache never
  // supplies an operation; readLatest always rebuilds from the current store.
  useLayoutEffect(() => { presentedViews.current = workItems; }, [workItems]);
  const readLatest = useCallback((key: string) => {
    // Only the live Channel holds Instances to act on.
    const channel = realtimeChannels?.get(channelId);
    if (!channel) return undefined;
    const liveEvents = realtimeEvents?.get(channelId)?.events;
    return buildAgentWorkItems(channel, liveEvents ? [...liveEvents] : events, launches).find(item => item.key === key);
  }, [realtimeChannels, realtimeEvents, channelId, events, launches]);
  const openTrace = useStableCallback((key: string, anchor: Element) => {
    const item = readLatest(key);
    if (item) onOpenAgentTrace(item.target, anchor);
  });
  const stopInstance = useStableCallback((key: string) => {
    const item = readLatest(key);
    if (item && item.canStop !== false) onStopAgentInstance(item.agentId, item.instance, item.agentLabel);
  });
  const rebornInstance = useStableCallback((key: string) => {
    const item = readLatest(key);
    if (item && agentWorkCanReborn(item)) onRebornAgentInstance(item.agentId, item.instance, item.agentLabel);
  });
  const handoffInstance = useStableCallback((key: string) => {
    const item = readLatest(key);
    if (item && agentWorkCanReborn(item)) onHandoffAgentInstance(item.agentId, item.instance, item.agentLabel);
  });
  const intentSince = useIntentSince(workItems);
  const hasTimedWork = workItems.some((item) => item.displayStatus === "busy" || Boolean(item.waiting));
  const now = useNow(undefined, hasTimedWork);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLElement | null>(null);
  // Activity replaces workItems frequently; only a roster change replaces
  // the observer's targets. One observer owns the whole horizontal strip.
  const animationRoster = JSON.stringify(workItems.map(item => item.key));
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || typeof IntersectionObserver === "undefined") return;
    const items = Array.from(scroller.querySelectorAll<HTMLElement>(":scope > .app-agent-work-item"));
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const item = entry.target as HTMLElement;
        const visible = entry.isIntersecting && entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0;
        item.dataset.workVisible = String(visible);
      }
    }, { root: scroller, threshold: [0, Number.EPSILON] });
    // Do not start an unpainted animation before the first observation. A
    // positive-area intersection, including a partially visible island,
    // resumes it. The second threshold distinguishes edge contact from ink.
    for (const item of items) {
      item.dataset.workVisible = "false";
      observer.observe(item);
    }
    return () => {
      observer.disconnect();
      for (const item of items) delete item.dataset.workVisible;
    };
  }, [animationRoster]);

  /* The dock floats over the timeline and its scroller takes pointer events, so
     the timeline has to keep its tail clear of however much of it the dock
     actually covers. A constant cannot know that: the strip widens with every
     extra agent card, grows taller when a card wraps, and rides up and down
     with --app-composer-height. Whatever the constant falls short by lands on
     the newest message, whose hover controls sit at its
     bottom edge. Publish the measured distance and let the padding read it. */
  useLayoutEffect(() => {
    // In flow, the dock covers nothing, so the timeline keeps no room for it.
    if (inPageMargin || (workItems.length === 0 && !approvals)) {
      surfaceRef.current?.style.removeProperty("--app-agent-work-dock-clearance");
      return;
    }
    const dock = dockRef.current;
    const scroller = scrollerRef.current ?? dock;
    const surface = messageSurfaceOf(dock);
    if (!dock || !scroller || !surface) return;
    surfaceRef.current = surface;
    const dockElement = dock;
    const scrollerElement = scroller;
    const surfaceElement = surface;

    let lastClearancePx: string | null = null;
    function publishClearance() {
      // The scroller overflows the dock's own box, so take whichever edge is
      // higher rather than assuming the dock bounds everything it paints.
      const top = Math.min(
        scrollerElement.getBoundingClientRect().top,
        dockElement.getBoundingClientRect().top
      );
      const clearance = surfaceElement.getBoundingClientRect().bottom - top;
      const nextValue = `${Math.max(0, Math.round(clearance))}px`;
      if (nextValue === lastClearancePx) return;
      lastClearancePx = nextValue;
      surfaceElement.style.setProperty("--app-agent-work-dock-clearance", nextValue);
    }

    publishClearance();
    const observer = new ResizeObserver(publishClearance);
    observer.observe(scrollerElement);
    observer.observe(dockElement);
    observer.observe(surfaceElement);
    /* A growing composer moves this dock without resizing it or the surface, so
       none of the observations above are delivered for it. The composer
       announces its own writes precisely because only the writer can order that
       correctly -- see MESSAGE_SURFACE_METRICS_EVENT. */
    surfaceElement.addEventListener(MESSAGE_SURFACE_METRICS_EVENT, publishClearance);
    window.addEventListener("resize", publishClearance);
    return () => {
      observer.disconnect();
      surfaceElement.removeEventListener(MESSAGE_SURFACE_METRICS_EVENT, publishClearance);
      window.removeEventListener("resize", publishClearance);
      surfaceElement.style.removeProperty("--app-agent-work-dock-clearance");
    };
  }, [workItems.length, approvals, inPageMargin]);

  if (workItems.length === 0 && !approvals) return null;

  // An Instance's controls wait only on its own request; the others stay usable.
  const controlsBusy = (instanceId: string) =>
    stoppingAgentInstanceIds.has(instanceId) || reborningAgentInstanceIds.has(instanceId);

  return (
    <div
      ref={dockRef}
      className={cn(
        "app-agent-work-dock pointer-events-none absolute inset-x-0 z-10 py-2 transition-opacity duration-150 ease-out motion-reduce:transition-none",
        compactLayout ? "px-3" : "px-5",
        !inPageMargin && "[[data-composer-panel-open=true]_&]:invisible [[data-composer-panel-open=true]_&]:opacity-0 [[data-composer-panel-open=true]_&]:duration-0 [[data-composer-panel-open=true]_&_*]:!pointer-events-none"
      )}
    >
      {approvals}
      {workItems.length > 0 && <div
        ref={scrollerRef}
        className="app-agent-work-scroller pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto"
      >
        {workItems.map((item) => (
          <AgentWorkAvatar
            key={item.key}
            item={item}
            intentSince={intentSince.get(item.key)}
            now={now}
            stopping={stoppingAgentInstanceIds.has(item.instanceId)}
            stopDisabled={controlsBusy(item.instanceId)}
            reborning={reborningAgentInstanceIds.has(item.instanceId)}
            rebornDisabled={controlsBusy(item.instanceId)}
            onStop={stopInstance}
            onReborn={rebornInstance}
            onHandoff={handoffInstance}
            onOpenAgentTrace={openTrace}
            traceAnchor={traceAnchor}
          />
        ))}
      </div>}
    </div>
  );
});



export const AgentWorkAvatar = memo(function AgentWorkAvatar({
  item,
  intentSince,
  now,
  stopping,
  stopDisabled,
  reborning,
  rebornDisabled,
  onStop,
  onReborn,
  onHandoff,
  onOpenAgentTrace,
  traceAnchor = null,
}: {
  item: AgentWorkView;
  traceAnchor?: Element | null;
  /** When this client first saw the current intent (agent-work-intent.tsx). */
  intentSince?: number;
  now?: number;
  stopping: boolean;
  stopDisabled: boolean;
  reborning: boolean;
  rebornDisabled: boolean;
  onStop: (key: string) => void;
  onReborn: (key: string) => void;
  onHandoff?: (key: string) => void;
  /** Opens the trace panel growing up out of this item. */
  onOpenAgentTrace: (key: string, anchor: Element) => void;
}) {
  const [itemElement, setItemElement] = useState<HTMLDivElement | null>(null);
  // Pressed, the capsule morphs into its Trace: the hover panel's one glass
  // grows up and right, the Trace above the capsule and its controls.
  const traceOpen = itemElement !== null && traceAnchor === itemElement;
  const openTraceHere = () => {
    if (itemElement) onOpenAgentTrace(item.key, itemElement);
  };
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const touchHandledRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const avatarButtonRef = useRef<HTMLButtonElement | null>(null);
  const actionPopupRef = useRef<HTMLDivElement | null>(null);
  const actionToolbarRef = useRef<HTMLDivElement | null>(null);
  const hoverStackRef = useRef<HTMLDivElement | null>(null);
  const morphContentRef = useRef<HTMLDivElement | null>(null);
  // Which part of the item the pointer is on picks the card above it: the
  // island's words have their own (what it waits on), the face the Instance's.
  const [hoverPart, setHoverPart] = useState<"instance" | "intent">("instance");
  const [actionToolbarPosition, setActionToolbarPosition] = useState<CSSProperties>({ left: 0, top: 0 });
  const [stackAboveCapsule, setStackAboveCapsule] = useState(false);
  // Reborn and Stop ask in place: the first press arms the button, the second sends.
  const [armedAction, setArmedAction] = useState<string | null>(null);
  const controlsPinned = armedAction !== null;
  const wasTraceOpenRef = useRef(false);
  const stopArmed = armedAction === "stop";
  const stopArmedByGestureRef = useRef(false);
  const { displayStatus, waiting, issue, notice } = item;
  // Decided upstream by `agentInstanceUsageLimit` from the same inputs the
  // detail row uses. Deriving it here again is what let the two disagree.
  const usageLimit = item.usageLimit;
  const canReborn = item.canReborn;
  // Handoff fills `@<name>:<n>:handoff:@` into the composer so the person can
  // pick a target, parameters, and optional instructions before sending.
  const canHandoff = canReborn && Boolean(onHandoff);
  const titleParts = [
    item.agentLabel,
    item.label,
    item.branchLabel,
    waiting ? agentWaitingPhrase(waiting, now ?? Date.now()) : item.statusLabel,
    usageLimit?.title,
    // Why its wake failed: the only place a wake, which answers no message, says so.
    item.wakeFailureReason,
    issue ? agentRuntimeIssuePhrase(issue, now ?? Date.now()) : undefined,
    notice ? agentRuntimeNoticePhrase(notice) : undefined,
  ].filter(Boolean);
  const title = titleParts.join(" - ");

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  function clearLongPressTimer() {
    if (longPressTimerRef.current === null) return;
    window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = null;
  }

  function requestStopFromGesture() {
    clearLongPressTimer();
    if (stopDisabled || item.canStop === false) return;
    longPressTriggeredRef.current = true;
    suppressNextClickRef.current = true;
    // The gesture opens the controls with Stop armed; pressing it there stops.
    stopArmedByGestureRef.current = true;
    setArmedAction("stop");
  }

  function pressArmed(action: string, send: () => void) {
    if (armedAction !== action) {
      setArmedAction(action);
      return;
    }
    setArmedAction(null);
    send();
  }

  function startLongPress() {
    clearLongPressTimer();
    if (stopDisabled || item.canStop === false) return;
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = window.setTimeout(requestStopFromGesture, 450);
  }

  function handleTouchEnd(event: ReactTouchEvent<HTMLButtonElement>) {
    clearLongPressTimer();
    touchHandledRef.current = true;
    if (longPressTriggeredRef.current) {
      event.preventDefault();
      longPressTriggeredRef.current = false;
    }
  }

  const positionActionToolbar = useCallback(() => {
    const avatar = avatarButtonRef.current;
    const popup = actionPopupRef.current;
    const stack = hoverStackRef.current;
    const content = morphContentRef.current;
    if (!avatar || !popup || !stack || !content) return;
    // The panel grows up out of the capsule the pointer is on: the island,
    // or the bare disc when there is none.
    const capsule = avatar.closest(".app-agent-work-island") ?? avatar;
    const isIsland = capsule !== avatar;
    // The Trace takes what the conversation column allows, up to a reading width.
    const traceSlot = content.querySelector<HTMLElement>(":scope > .app-agent-work-trace-slot");
    const boundary = capsule.closest(".app-main")?.getBoundingClientRect().width ?? window.innerWidth;
    const traceWidth = Math.max(240, Math.min(560, boundary - 24));
    if (traceSlot) {
      traceSlot.style.width = `${traceWidth}px`;
    }
    // A bare disc keeps controls beside the face only while the panel sits on
    // the disc's left edge and fits inside the column; otherwise the raised
    // avatar (z-index: 21) covers the controls or pushes Stop past the edge.
    // Measure each child's intrinsic width so toggling layout never oscillates.
    if (isIsland) {
      setStackAboveCapsule(false);
    } else {
      const row = actionToolbarRef.current?.querySelector<HTMLElement>(".app-agent-work-action-row");
      const controlsWidth = row
        ? Array.from(row.children).reduce((sum, child) => sum + child.getBoundingClientRect().width, 0)
          + Math.max(0, row.children.length - 1) * 2 + 20
        : stack.getBoundingClientRect().width;
      const sideBySideWidth = Math.max(traceSlot ? traceWidth : 0, capsule.getBoundingClientRect().width + controlsWidth);
      const rowMorph = morphPanelPosition(capsule, sideBySideWidth);
      setStackAboveCapsule(rowMorph.capsuleLeft > 1 || sideBySideWidth > boundary - 24);
    }
    // The content keeps its final layout whatever size the glass is at, so
    // it measures the panel the glass grows into.
    const contentRect = content.getBoundingClientRect();
    const morph = morphPanelPosition(capsule, contentRect.width);
    // The panel sits outside the glass island. Its backdrop filter contains
    // the avatar, but does not contain this sibling popup.
    const containingBlockRect = fixedContainingBlockRect(popup);
    const nextPosition = {
      left: morph.left - (containingBlockRect?.left ?? 0),
      top: morph.bottom - (containingBlockRect?.top ?? 0),
      "--app-agent-work-capsule-x": `${morph.capsuleLeft}px`,
      "--app-agent-work-capsule-w": `${morph.capsuleWidth}px`,
      "--app-agent-work-capsule-h": `${morph.capsuleHeight}px`,
      "--app-agent-work-panel-w": `${Math.max(contentRect.width, morph.capsuleWidth)}px`,
      "--app-agent-work-panel-h": `${contentRect.height}px`,
    } as CSSProperties;
    setActionToolbarPosition((currentPosition) => {
      const current = currentPosition as Record<string, unknown>;
      const next = nextPosition as Record<string, unknown>;
      return Object.keys(next).every((key) => current[key] === next[key]) ? currentPosition : nextPosition;
    });
  }, []);

  // On the island the capsule is the one glass.
  const island = Boolean(item.intent || waiting || issue || notice);
  const intentCard = Boolean(island && (item.intent || waiting)) && (
    <div className="app-agent-work-action-menu" data-mode="card" role="note">
      <AgentWorkIntentCard intent={item.intent} since={intentSince} now={now ?? Date.now()}
        busy={displayStatus === "busy"} waiting={waiting} />
    </div>
  );
  // The usage limit heads the controls' own panel; it stands alone only when
  // there are no controls to share one with.
  const instanceCards = item.canStop !== false ? toolbar() : usageLimit && (
    <div className={cn("app-agent-work-action-menu", usageLimit.severity === "limit" && "text-destructive")}
      data-mode="card" role="note">
      <span className="app-agent-work-hover-line">{usageLimit.title}</span>
    </div>
  );
  const hoverCards = traceOpen ? instanceCards : hoverPart === "intent" && intentCard ? intentCard : instanceCards;
  const stacked = island || stackAboveCapsule;
  const morphShape = traceOpen ? (stacked ? "trace-panel" : "trace-row") : stacked ? "panel" : "row";
  const { left: actionLayerLeft, top: actionLayerTop, ...morphGeometry } = actionToolbarPosition;
  const actionLayerPosition = { left: actionLayerLeft, top: actionLayerTop };
  const hasHoverCards = Boolean(hoverCards);

  useEffect(() => {
    if (wasTraceOpenRef.current && !traceOpen) {
      setArmedAction(null);
    }
    wasTraceOpenRef.current = traceOpen;
  }, [traceOpen]);

  useEffect(() => {
    if (!controlsPinned || !itemElement) return;
    return listenForOverlayDismissal((event) => {
      const target = event.target as Node | null;
      if (target && itemElement.contains(target)) return;
      setArmedAction(null);
    }, () => {
      setArmedAction(null);
    });
  }, [controlsPinned, itemElement]);

  const [overlayEngaged, setOverlayEngaged] = useState(false);
  const overlayActive = controlsPinned || traceOpen || overlayEngaged;

  useLayoutEffect(() => {
    const avatar = avatarButtonRef.current;
    const stack = hoverStackRef.current;
    const workItem = avatar?.closest(".app-agent-work-item");
    const layoutRoot = avatar?.closest(".app-message-surface");
    if (!avatar || !stack || !workItem || !layoutRoot) return;

    // The panel opens from the capsule's shape, so that shape has to be known
    // before the pointer arrives: follow only the capsule's own size while at
    // rest. Heavy surface-wide MutationObserver and capturing scroll listeners
    // attach only while this item's overlay is actually open/hovered/focused.
    const capsule = avatar.closest(".app-agent-work-island") ?? avatar;
    const capsuleObserver = new ResizeObserver(() => positionActionToolbar());
    capsuleObserver.observe(capsule);
    const stopFollowingLayout = overlayActive
      ? observeToolbarLayout(avatar, stack, layoutRoot, positionActionToolbar, true,
          () => workItem.matches(":hover, :focus-within, [data-trace-open], [data-controls-open]"))
      : null;
    return () => {
      capsuleObserver.disconnect();
      stopFollowingLayout?.();
    };
  }, [positionActionToolbar, hasHoverCards, island, traceOpen, overlayActive]);

  useLayoutEffect(() => {
    positionActionToolbar();
  }, [armedAction, stackAboveCapsule, positionActionToolbar]);

  useLayoutEffect(() => {
    if (!stopArmed || !stopArmedByGestureRef.current) return;
    stopArmedByGestureRef.current = false;
    // Focus within the item shows the controls (a touch never focuses the disc).
    avatarButtonRef.current?.focus();
    actionToolbarRef.current?.querySelector<HTMLButtonElement>('[data-action="stop"]')?.focus();
  }, [stopArmed]);

  const avatarButton = (
    <button
      ref={avatarButtonRef}
      type="button"
      aria-label={`Open ${title}`}
      onClick={(event) => {
        if (suppressNextClickRef.current) {
          suppressNextClickRef.current = false;
          event.preventDefault();
          return;
        }
        openTraceHere();
      }}
      onContextMenu={(event) => {
        if (item.canStop === false) return;
        event.preventDefault();
        event.stopPropagation();
        requestStopFromGesture();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openTraceHere();
        } else if (item.canStop !== false && (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))) {
          event.preventDefault();
          requestStopFromGesture();
        }
      }}
      onPointerDown={(event) => {
        if (item.canStop === false) return;
        if (touchHandledRef.current && event.pointerType !== "mouse") return;
        if (event.pointerType === "mouse") return;
        startLongPress();
      }}
      onPointerEnter={positionActionToolbar}
      onPointerUp={(event) => {
        clearLongPressTimer();
        if (touchHandledRef.current && event.pointerType !== "mouse") {
          touchHandledRef.current = false;
          return;
        }
        if (longPressTriggeredRef.current) {
          event.preventDefault();
          longPressTriggeredRef.current = false;
        }
      }}
      onPointerCancel={clearLongPressTimer}
      onPointerLeave={clearLongPressTimer}
      onTouchStart={() => {
        if (item.canStop === false) return;
        touchHandledRef.current = true;
        startLongPress();
      }}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={clearLongPressTimer}
      onFocus={() => {
        setHoverPart("instance");
        positionActionToolbar();
      }}
      className="app-agent-work-avatar relative flex shrink-0 items-center justify-center rounded-full outline-none"
    >
      <Face
        of={item.face}
        status={displayStatus}
        size="md"
        showKindBadge={false}
        glass={false}
        className="pointer-events-none"
      />
      {usageLimit && (
        <span
          className={cn(
            "app-agent-work-limit flex min-w-6 items-center justify-center rounded-full border border-background px-1 py-0.5 text-[9px] font-black uppercase leading-none shadow-sm",
            usageLimit.severity === "limit"
              ? "bg-destructive text-destructive-foreground"
              : statusInkClass("attention", "bg-background")
          )}
        >
          {usageLimit.label}
        </span>
      )}
    </button>
  );

  return (
    <div
      ref={setItemElement}
      data-trace-open={traceOpen || undefined}
      data-controls-open={controlsPinned || undefined}
      className="app-agent-work-item group relative flex shrink-0 items-center"
      data-morph={hoverCards || traceOpen ? (traceOpen ? "trace" : morphShape) : undefined}
      // The capsule's geometry rides on the item, so a stretching disc can
      // push the items after it aside by exactly the width it grows.
      style={morphGeometry}
      onPointerOver={(event) => {
        if (!overlayEngaged) setOverlayEngaged(true);
        // Moving onto the card itself keeps the card it is on.
        const target = event.target as Element;
        if (target.closest(".app-agent-work-actions")) return;
        setHoverPart(target.closest(".app-agent-work-intent") ? "intent" : "instance");
      }}
      onPointerLeave={(event) => {
        if (overlayEngaged) setOverlayEngaged(false);
        if (event.pointerType !== "mouse") return;
        setArmedAction(null);
      }}
      onFocusCapture={() => {
        if (!overlayEngaged) setOverlayEngaged(true);
      }}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        // WebKit (iOS WKWebView, Mobile Safari, macOS Safari) blurs a focused
        // button with `relatedTarget === null` before `click` when tapping any
        // button inside this item. Outside presses dismiss via
        // `listenForOverlayDismissal`, so only reset on blur when focus moved
        // to another element outside this item or left the window.
        if (next ? event.currentTarget.contains(next) : document.hasFocus()) return;
        if (overlayEngaged) setOverlayEngaged(false);
        setArmedAction(null);
      }}
    >
      {island ? (
        // The island (docs/design/agent-status.md §2): a glass capsule the
        // avatar's own size, growing straight out of the circular face.
        <LiquidGlassPill className="app-agent-work-island cursor-pointer" data-waiting={waiting?.kind}
          data-status={displayStatus}
          onClick={(event) => {
            // The disc handles its own click; the rest of the island opens the same trace.
            if (!avatarButtonRef.current?.contains(event.target as Node)) openTraceHere();
          }}>
          {avatarButton}
          <AgentRuntimeNotice issue={issue} notice={notice} now={now ?? Date.now()}
            onOpenTrace={openTraceHere} />
          {(item.intent || waiting) && <AgentWorkIntent intent={item.intent} since={intentSince} now={now ?? Date.now()}
            busy={displayStatus === "busy"} waiting={waiting} />}
        </LiquidGlassPill>
      ) : avatarButton}
      {hoverCards || traceOpen ? (
        // The island grows up into a panel, as the composer does for its
        // completions: one glass whose bottom row is the island itself (the
        // seat), with the card the pointer asked for above it. A bare disc
        // has no words to sit under, so it just stretches right into a
        // capsule with its controls beside the face.
        <div ref={actionPopupRef} className="app-agent-work-actions" style={actionLayerPosition}>
          <LiquidGlassPill className="app-agent-work-morph" data-shape={morphShape}>
            <div ref={morphContentRef} className="app-agent-work-morph-content">
              {/* The open Trace renders here (AgentInstanceWindowShell's anchor). */}
              {traceOpen && <div className="app-agent-work-trace-slot" />}
              <div ref={hoverStackRef} className="app-agent-work-hover-stack">{hoverCards}</div>
              <span className="app-agent-work-morph-seat" aria-hidden="true" />
            </div>
          </LiquidGlassPill>
        </div>
      ) : null}
    </div>
  );

  function toolbar() {
    return (
      <div
        ref={actionToolbarRef}
        className="app-agent-work-action-menu"
        data-usage={usageLimit ? usageLimit.severity : undefined}
        role="toolbar"
        aria-label={`Controls for ${item.instanceLabel}`}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onFocus={positionActionToolbar}
      >
        {usageLimit && (
          <p className={cn("app-agent-work-usage-line", usageLimit.severity === "limit" && "text-destructive")}
            role="note">
            {usageLimit.title}
          </p>
        )}
        <div className="app-agent-work-action-row">
        <span className="app-agent-work-instance-name">{item.label}</span>
        {canReborn ? (
          <button
            type="button"
            aria-label={armedAction === "reborn" ? `Confirm reborn ${item.instanceLabel}` : `Reborn ${item.instanceLabel}`}
            disabled={rebornDisabled}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              pressArmed("reborn", () => onReborn(item.key));
            }}
            className="app-agent-work-action"
            data-action="reborn"
            data-armed={armedAction === "reborn" || undefined}
          >
            {reborning ? (
              <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-3.5" aria-hidden="true" />
            )}
            <span>{armedAction === "reborn" ? "Confirm" : "Reborn"}</span>
          </button>
        ) : null}
        {canHandoff ? (
          <button
            type="button"
            aria-label={`Hand off ${item.instanceLabel}`}
            disabled={rebornDisabled}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setArmedAction(null);
              event.currentTarget.blur();
              onHandoff?.(item.key);
            }}
            className="app-agent-work-action"
            data-action="handoff"
          >
            <ArrowRightLeft className="size-3.5" aria-hidden="true" />
            <span>Handoff</span>
          </button>
        ) : null}
        <button
          type="button"
          aria-label={stopArmed ? `Confirm stop ${item.instanceLabel}` : `Stop ${item.instanceLabel}`}
          disabled={stopDisabled}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            pressArmed("stop", () => onStop(item.key));
          }}
          className="app-agent-work-action"
          data-action="stop"
          data-armed={stopArmed || undefined}
        >
          {stopping ? (
            <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Trash2 className="size-3.5" aria-hidden="true" />
          )}
          <span>{stopArmed ? "Confirm" : "Stop"}</span>
        </button>
        </div>
      </div>
    );
  }
});



export { agentWorkDisplayStatus, agentWorkCanReborn } from "./agent-work-view";




export {
  RichMessageContent,
  messageMarkdownComponents,
} from "./workspace-shell-rich-message";

export { MarkdownPre } from "./workspace-shell-formatters";

export { messageAttachmentBindings } from "./workspace-shell-message-model";

export {
  messageProvenance,
  timelineItemId,
  agentInstanceBranchLabel,
} from "./workspace-shell-message-model";

/** Where a cross-Channel message came from. A reader who cannot open the
 *  origin sees only that it came from elsewhere, never which Channel. */
function LinkOriginTag({
  origin,
  onOpenInternalAppLink,
}: {
  origin: MessageLinkOrigin;
  onOpenInternalAppLink: (href: string) => boolean;
}) {
  const label = messageLinkOriginLabel(origin);
  const title = messageLinkOriginTitle(origin);
  if (!origin.href) {
    return <span className={tagClass("app-link-origin-tag")} title={title}>{label}</span>;
  }
  return (
    <a
      href={origin.href}
      title={title}
      className={tagClass("app-link-origin-tag", "hover:text-foreground")}
      onClick={(event) => {
        if (onOpenInternalAppLink(origin.href!)) event.preventDefault();
      }}
    >
      {label}
    </a>
  );
}

function attachmentCopyLabel(name: string, failed: boolean, copied: boolean): string {
  return `${failed ? "Could not copy" : copied ? "Copied" : "Copy"} ${name}`;
}
