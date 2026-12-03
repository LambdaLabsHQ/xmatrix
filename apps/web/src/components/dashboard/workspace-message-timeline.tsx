"use client";

import {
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
} from "react";
import { createPortal, flushSync } from "react-dom";
import { Virtuoso, type Components as VirtuosoComponents, type ListItem, type VirtuosoHandle } from "react-virtuoso";
import {
  attachmentKind,
  browserPageOf,
  channelPresenceInstances,
  connectorReceiptFixesOf,
  eventCardOf,
  existingInstanceMentionScanner,
  faceKey,
  firstMessageDecisionWindow,
  harnessLaunchOption,
  harnessSignedOutNoticeOf,
  isActiveWorkingPresenceVerb,
  legacyStripeEventFacts,
  machineOfflineNoticeOf,
  messageExternalAppSource,
  nonOperationalMentionRanges,
  onboardingStageOf,
  parseAgentControlInvocations,
  parseConnectorInvocation,
  parseConnectorReceipt,
  playableMediaKind,
  quotaRetryOfferId,
  requestReferenceSpans,
  resolveVisualInsertAnchorId,
  settingsCardOf,
  staticFace,
  stripeEventWords,
  WEB_PROXY_ROUTES,
  type AgentInvocationQueryPage,
  type ChannelActivity,
  type ChannelAttachment,
  type ChannelSnapshot,
  type ConnectorInvocation,
  type FaceOf,
  type LiveBlockDraftRecord,
  type InteractionDecisionWindow,
  type InteractionLaunchOption,
  type PageMessageEdit,
  type SerializedAgentContinuation,
  type SerializedAgentInvocationRejection,
  type SerializedAgentLaunch,
  type SerializedAgentStop,
  type SerializedSpace,
} from "@xmatrix/protocol";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  Globe,
  Hash,
  ImagePlus,
  Loader2,
  Maximize2,
  MessageSquare,
  Paperclip,
  RefreshCw,
} from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { openWebPageLink } from "@/lib/extension-embed";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { openNativeAttachmentPanel } from "./composer-attachment-picker";
import { useMountScope, useScopedEffect } from "@/lib/lifecycle/use-scope";
import { errorFromResponse, xmatrixRawResponse } from "@/lib/query/api-client";
import { isSupportableFailureNotice, supportHandoffCardOf, useSupportAccessNoteRefresh } from "@/lib/support-handoff";
import { cn } from "@/lib/utils";
import { setBounded } from "../../lib/bounded-collection";
import { sameValue, shareByKey } from "../../lib/same-value";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { AGENT_WORK_ACTION_CLASS } from "./agent-work-intent";
import { AttachmentLightbox, ImageGalleryLightbox, LIGHTBOX_BUTTON_CLASS, type GalleryImage } from "./attachment-lightbox";
import { BlockAuthorGutter } from "./block-author-gutter";
import { blockAuthorsOfItems } from "./block-author-gutter-model";
import { formatMessageTimestamp } from "./channel-history";
import { channelTitle } from "./channel-links";
import { CitingConversationContext, clearOpenedPassage, PASSAGE_HIGHLIGHT, passageRange, takeOpenedPassage } from "./cited-passage";
import { PendingLaunchDecisionLine } from "./composer-launch-bar";
import { ConnectorCallsFoldRow } from "./connector-calls-fold-row";
import { ConnectorReceiptCard } from "./connector-receipt-card";
import { ConnectorResultChip } from "./connector-inline-result";
import { LoadingImage, MediaSkeleton } from "./content-skeleton";
import { GitHubWordsSlip, PullRequestSlip, WorkActivityFold } from "./conversation-activity-row";
import { buildConversationRows, timelineItemActivity, timelineItemGitHubFact } from "./conversation-activity-rows";
import {
  DocumentComposeContext,
  DocumentJumpToTail,
  GoalCommandReceiptBar,
  type DocumentInlinePlacement,
} from "./document-block-controls";
import {
  hasNonEmptyDocumentSelection,
  isInlineEditBypassTarget,
} from "./live-block-editor-helpers";
import {
  LiveBlockEditor,
  type LiveBlockCaretTarget,
  type LiveBlockCommitMeta,
  type LiveBlockCrdtSessionConfig,
} from "./live-block-editor";
import { toggleMarkdownTaskCheckbox } from "./live-block-node-views";
import { faceDirectory } from "@/lib/faces/face-directory";
import type { PageCursorAwarenessUser, PageCursorRenderOptions } from "../pages/page-cursor-dom";
import {
  remoteEditDraftForBlock,
  remoteInsertDraftsByAnchor,
  TAIL_INSERT_ANCHOR_KEY,
} from "./live-block-draft-state";
import { RemoteLiveInsertBlock } from "./live-block-slots";
import {
  buildCommandRerunDraft,
  isReplCommandBlock,
  parseGoalCommandStatement,
} from "./repl-command-blocks";
import { CrossSpaceReadCard, crossSpaceReadMetadata } from "./cross-space-read-card";
import { CursorInstancePopover, type CursorInstanceDetails } from "./cursor-instance-popover";
import { EventCard } from "./event-card";
import { Face } from "./face";
import { FirstMessageLaunchChoice } from "./first-message-launch-choice";
import { HarnessSignedOutNotice } from "./harness-signed-out-notice";
import { MessagePicturesContext } from "./inline-pictures";
import { MachineOfflineNotice } from "./machine-offline-notice";
import { MediaDownloadProgress, MediaPlayer, MessageVideoAttachment } from "./media-player";
import { channelMentionCandidates, type MentionLocalContext } from "./mention-complete";
import { InvocationAccessError } from "./mention-invocation-query";
import {
  MentionReadChannelScopeProvider,
  MentionReadMessageScopeProvider,
  type MentionReadChannelScope,
  type MentionReadMessageScope,
} from "./mention-read-chip";
import {
  buildMentionReadIndex,
  machineOfflineMentionSubjects,
  withInvocationMentionTargets,
  type MentionReadIndex,
} from "./mention-read-state";
import { MessageAskLine } from "./message-ask-line";
import {
  clearMessageAttachmentMediaProgress,
  commitMessageAttachmentMedia,
  holdMessageAttachmentMediaStore,
  letGoMessageAttachmentMediaStore,
  messageAttachmentMediaStoreFor,
  noteMessageAttachmentMediaProgress,
} from "./message-attachment-media-store";
import { BlockContextMenu, type BlockContextMenuPoint } from "./block-context-menu";
import { carriesNornBlock, MessageProgramFlowProvider } from "./message-program-flow";
import {
  AttachmentMediaUnavailable,
  BlockEditedTimestamp,
  EmptyConversation,
  LinkOriginTag,
  MarkdownAttachmentViewer,
  MessagePassageActions,
  MessageReactions,
  MessageSendingMark,
  MessageTimelineSkeleton,
  MessageTimestamp,
  NamedAgentIdentityLabels,
  NamedMachineRunFailureNotice,
  ReplyPreview,
  RetaggedHeaderTags,
  TimelineHeightProbe,
} from "./message-row-chrome";
import { normalizeMessageBodyForDisplay } from "./message-text";
import { MessageUnsentNotice } from "./message-unsent-notice";
import { NornRequestCard, nornRequestMetadata } from "./norn-request-card";
import { OnboardingMessage } from "./onboarding-message";
import { PageEditCards, useMessagePageEdits } from "./page-edit-cards";
import { PageReferenceScopeProvider, type PageReferenceScope } from "./page-reference-chip";
import { AnsweredQuestionnairesProvider, QuestionnaireMessage, questionnaireMetadata } from "./questionnaire-card";
import { QuotaRetryNotice } from "./quota-retry-notice";
import { useChannelForComposer } from "./realtime-channels";
import { useMessageSenderStatus } from "./realtime-message-avatar";
import { useLiveBlockEdit, useLiveReplyText } from "./use-channel-live";
import { useSmoothStreamState } from "./smooth-stream-text";
import {
  useLiveBlockDrafts,
  useRecentOffscreenUpdates,
  useReportHumanWorkingCursor,
  useWorkingCursors,
  useWorkingCursorViewportPartition,
} from "./use-working-cursor";
import { WorkingCursorEdgeCounter } from "./working-cursor-row";
import {
  activeWorkingCursorsByBlock,
  assignWorkingCursorColors,
  buildOffscreenActivityItems,
  collaborativeInkRange,
  formatWorkingCursorAction,
  isCursorOnOwnWorkRow,
  isOpaqueWorkingActorId,
  latestPersistedWorkStepLabel,
  mergeFoldedWorkingCursors,
  resolveFoldedLiveWorkPresence,
  resolveWorkingCursorColor,
  workingCursorBlockPresentation,
  collaborativeSelectionsForBlock,
  type OffscreenActivityItem,
} from "./working-cursor-state";
import {
  extractReadingFocusRange,
  extractWorkingPresenceSelection,
  READING_SELECTION_DURATION_MS,
  READING_SELECTION_FADE_MS,
  resolveReadingSelectionPhase,
  type CollaborativeSelectionRange,
} from "./collaborative-selection";
import { PageCollaborativeCursor } from "../pages/collaborative-cursor";
import { CursorMotionScopeProvider } from "../pages/cursor-motion";
import { liveWorkOf } from "./live-reply-rows";
import { parsePresentedRoutingDecision, RoutingDecisionBoard } from "./routing-decision-board";
import {
  DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME,
  MESSAGE_AUTHOR_NAME_CLASS_NAME,
  MESSAGE_COLUMN_CLASS_NAME,
  MESSAGE_HEAD_CLASS_NAME,
  MESSAGE_HEADER_TIMESTAMP_CLASS_NAME,
  MESSAGE_META_CLASS_NAME,
  MESSAGE_ROW_CLASS_NAME,
  MESSAGE_ROW_CONTINUATION_CLASS_NAME,
  MESSAGE_ROW_HEADED_CLASS_NAME,
  TIMELINE_TOP_PADDING_CLASS_NAME,
} from "./row-frames";
import {
  SecretAccessRequestCardView,
  SecretRequestCardView,
  secretAccessRequestMetadata,
  secretRequestMetadata,
} from "./secret-request-card";
import { foldedDiscussionBody, MESSAGE_BODY_ATTRIBUTE } from "./selection-discussion";
import { SentUploadProgress } from "./sent-upload-progress";
import { SettingsCard } from "./settings-card";
import { BranchBadge, tagClass } from "./status-tag";
import { SupportHandoffCard, SupportHandoffOffer } from "./support-handoff-card";
import { threadChipState } from "./thread-chip-state";
import { TIMELINE_ROW_ID_ATTRIBUTE, useHumanAboveViewTarget } from "./timeline-human-above";
import {
  applyAutoFoldToTimelineRows,
  collectPrReviewStates,
  summarizeChangesSince,
  type ChangesSinceSummary,
  type PrReviewState,
} from "./timeline-auto-fold";
import {
  BlockChangeBadge,
  PrLifecycleFoldRow,
} from "./timeline-auto-fold-rows";
import {
  adoptTimelineRowHost,
  TIMELINE_OPENING_ROW_ATTRIBUTE,
  TimelineOpeningTail,
  TimelineRowSlot,
  type TimelineOpeningMeasure,
} from "./timeline-opening-tail";
import { useTimelineReadingAnchor } from "./timeline-reading-anchor";
import { AgentBlockEditDiff } from "./agent-block-edit-diff";
import { beginTimelineSendRise, isJustSentRow, playSentRowEntrance } from "./timeline-send-rise";
import {
  attachmentCopyLabel,
  collectVisibleRowScopes,
  computeExposedHighWater,
  expandInvocationScope,
  groupBySourceMessageId,
  heldScope,
  isStopCommand,
  messageAnchorId,
  messageCopyText,
  resolveNextFirstItemIndex,
  shareMapValues,
  useChannelAgentLaunches,
} from "./timeline-view-model";
import { TimelineVirtuosoScroller } from "./timeline-virtuoso-scroller";
import { isUpstreamTurnProblem, turnFailureEvidenceOf, turnFailuresContinuedByLaterSpeech } from "./turn-failure";
import { TurnFailureNotice } from "./turn-failure-notice";
import { useSystemBackHandler } from "./use-system-back";
import {
  COUNT_CHIP_MATERIAL_CLASS,
  EVENT_ICONS,
  TIMELINE_OPENING_ROW_MIN_PX,
  TIMELINE_OPENING_TAIL_ROWS,
  TIMELINE_VIRTUAL_MIN_OVERSCAN_ITEMS,
  TIMELINE_VIRTUAL_VIEWPORT_PRELOAD_PX,
} from "./workspace-shell-constants";
import { createMessageMarkdownComponents, isLongMessageBody } from "./workspace-shell-formatters";
import {
  attachmentDownloadHref,
  attachmentDownloadName,
  attachmentSource,
  canMentionMessageSender,
  canRebornMessageSender,
  centeredToolbarPosition,
  copyImageAttachmentToClipboard,
  copyTextToClipboard,
  isTimelineNearBottom,
  observeToolbarLayout,
  presentationAttachmentKind,
  productMessageAttachmentMediaClient,
  relayV2AttachmentMediaIdentity,
  resolveTimelineAnchor,
  scrollTimelineToBottom,
  timelineRowIsInFullView,
  timelineRowIsOnScreen,
  timelineRowIsSettled,
  useStableCallback,
  type MessageRowChannel,
  type MessageRowProps,
} from "./workspace-shell-helpers";
import { isThreadChannel } from "./workspace-shell-helpers-extra";
import type { AgentTraceTarget, TimelineItem } from "./workspace-shell-message-model";
import {
  formatFileSize,
  GoalStatusBadge,
  isMachineRunFailureNotice,
  provenanceBadgeClass,
  provenanceLabel,
  provenanceTitle,
  shouldShowProvenanceBadge,
  StatusChipBadge,
} from "./workspace-shell-recovered";
import {
  prepareRichMessageContent,
  RichMessageContent,
  type RichMessageCollaborativeCursor,
} from "./workspace-shell-rich-message";

export type { TimelineItem } from "./workspace-shell-message-model";
export { timelineBelongsToChannel } from "./timeline-view-model";

export type TimelineJumpOutcome = "landed" | "settling" | "opening" | "unavailable";
export type TimelineJumpHandle = { scrollToMessage: (messageId: string) => TimelineJumpOutcome };

interface TimelineVirtuosoContext {
  header: ReactNode;
  footer: ReactNode;
}
interface OpeningRowMeasure {
  listKey: string;
  rowHeights: ReadonlyMap<string, number>;
  headerHeight: number;
  footerHeight: number;
}

interface CursorFlagClickActor {
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly label: string;
  readonly statusText?: string;
  readonly face?: FaceOf;
  readonly color?: string;
  readonly persistedWork?: Extract<ChannelActivity, { kind: "work" }>;
  readonly workMessageId?: string;
}

interface InlineRowCursorDescriptor {
  readonly actorId: string;
  readonly color: string;
  readonly actorKind: "agent" | "user";
  readonly label: string;
  readonly verbText?: string;
  readonly liveInstanceId?: string;
  readonly persistedWorkStartedAt?: string;
  readonly face?: FaceOf;
  readonly showCaret: boolean;
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
}

interface FoldedLiveWorkEntry {
  readonly instanceId: string;
  readonly label: string;
  readonly face: FaceOf;
  readonly color: string;
  readonly persistedWork?: Extract<ChannelActivity, { kind: "work" }>;
  readonly workMessageId?: string;
}

function isProseCursorHostRow(row: TimelineItem): boolean {
  if (row.autoFold || row.recalledAt || row.isEvent || row.githubSlip || row.connectorCalls) return false;
  if (liveWorkOf(row.metadata)) return false;
  if (timelineItemActivity(row)?.kind === "work") return false;
  return Boolean(row.writing || row.body.trim());
}

const TIMELINE_VIRTUOSO_COMPONENTS: VirtuosoComponents<TimelineItem, TimelineVirtuosoContext> = {
  Header: ({ context }) => context.header,
  Footer: ({ context }) => context.footer,
  Scroller: TimelineVirtuosoScroller,
};

const OPENING_SCREEN_ROWS_LIMIT = 200;
const OPENING_SCREEN_ROWS_SPARE = 2;
const TIMELINE_ARRIVAL_FRESH_MS = 1_500;
const openingScreenRows = new Map<string, number>();
const NO_LAUNCHES: readonly SerializedAgentLaunch[] = [];
const NO_LAUNCH_OPTIONS: readonly InteractionLaunchOption[] = [];
const NO_IDS: readonly string[] = [];
const NO_REJECTIONS: readonly SerializedAgentInvocationRejection[] = [];
const NO_CONTINUATIONS: readonly SerializedAgentContinuation[] = [];
const NO_STOPS: readonly SerializedAgentStop[] = [];

const exactTimelineRowHeight = (row: HTMLElement): number => row.getBoundingClientRect().height;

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
  onUndoBlock,
  onUnsentAction,
  onReply,
  writeTargetMessageId,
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
  mobileHeaderSlot,
  desktopDocumentFlow = false,
  tailSlot,
  onOpenTailDraft,
  onAttachTailFiles,
  onInlineDraftOpenChange,
  onFocusTailComposer,
  timelineEditBridgeRef,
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
  onJumpCanLand?: () => void;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  onScrollPositionChange: (pinned: boolean, scrollTop: number) => void;
  onScrollGesture: () => void;
  onNearTop: () => void;
  onOpenAgentTrace: (target: AgentTraceTarget) => void;
  onRunChannelCommand?: (body: string) => Promise<void>;
  onComposeMention?: (mention: string) => void;
  onOpenHumanProfile: (userId: string) => void;
  currentUserIdentityId: string;
  onDiscussPassage?: (message: TimelineItem, quote: string) => void;
  onQuotePassage?: (message: TimelineItem, quote: string) => void;
  writeTargetMessageId?: string | null;
  reborningSenderKeys: ReadonlySet<string>;
  onOpenPage: PageReferenceScope["onOpenPage"];
  onMessageExposed: (channelId: string, sequence: number) => void;
  highlightMessageId?: string;
  threadRootMessage?: TimelineItem;
  threadRootChannel?: ChannelSnapshot;
  inPageMargin?: boolean;
  compactLayout?: boolean;
  mobileHeaderSlot?: ReactNode;
  desktopDocumentFlow?: boolean;
  tailSlot?: ReactNode;
  onOpenTailDraft?: () => void;
  onAttachTailFiles?: (files: readonly File[]) => void;
  onInlineDraftOpenChange?: (open: boolean) => void;
  onFocusTailComposer?: () => void;
  timelineEditBridgeRef?: React.MutableRefObject<{
    focusLastCoEditable: (caret: LiveBlockCaretTarget) => boolean;
    openBlockEdit: (
      blockId: string,
      caret: LiveBlockCaretTarget,
      initialBodyOverride?: string,
      initialBaselineBody?: string,
    ) => void;
    closeInlineDrafts: () => void;
  } | null>;
  onHandleApprovalInSidePanel?: (messageId?: string) => void;
} & Pick<MessageRowProps,
  "onReact" | "onEdit" | "onRecall" | "onUndoBlock" | "onUnsentAction" | "onReply" | "onOpenThread" | "onMentionSender" |
  "onRebornSender" | "onQuestionnaireAnswer" | "onOpenInternalAppLink" | "onJumpToMessage"
>) {
  const channel = useChannelForComposer(catalogChannel);
  const [visibleInvocationScope, setVisibleInvocationScope] = useState<{ channelId: string; ids: string[] } | null>(null);
  const visibleInvocationIds = visibleInvocationScope?.channelId === channel?.id ? visibleInvocationScope?.ids : undefined;
  const expandedInvocationScopeRef = useRef<{ channelId?: string; ids: string[] }>({ ids: [] });
  const effectiveInvocationIds = useMemo(() => {
    const prev = expandedInvocationScopeRef.current.channelId === channel?.id
      ? expandedInvocationScopeRef.current.ids
      : undefined;
    const next = expandInvocationScope(timeline, visibleInvocationIds, prev);
    if (prev && prev.length === next.length && prev.every((id, i) => id === next[i])) {
      return prev;
    }
    expandedInvocationScopeRef.current = { channelId: channel?.id, ids: next };
    return next;
  }, [channel?.id, timeline, visibleInvocationIds]);
  const agentLaunchQuery = useChannelAgentLaunches(channel, token, timeline, effectiveInvocationIds, currentUserIdentityId);
  const [visibleAgentScope, setVisibleAgentScope] = useState<{ channelId: string; ids: string[] } | null>(null);
  const pageEditsByMessage = useMessagePageEdits(
    channel?.id ?? null, token, visibleAgentScope?.channelId === channel?.id ? visibleAgentScope?.ids ?? NO_IDS : NO_IDS,
  );
  const refetchAgentLaunches = agentLaunchQuery.refetch;
  const invocationQueryData = agentLaunchQuery.error instanceof InvocationAccessError ? undefined : agentLaunchQuery.data;
  const timelineById = useMemo(
    () => new Map(timeline.map((m) => [m.messageId || m.id, m] as const)),
    [timeline],
  );

  const heldInvocationMapsRef = useRef<{
    launches: Map<string, SerializedAgentLaunch[]>;
    rejections: Map<string, SerializedAgentInvocationRejection[]>;
    stops: Map<string, SerializedAgentStop[]>;
    continuations: Map<string, SerializedAgentContinuation[]>;
    targets: Map<string, NonNullable<AgentInvocationQueryPage["targets"]>>;
    evidence: Map<string, { executions: NonNullable<AgentInvocationQueryPage["executions"]> }>;
    launchChoices: Map<string, NonNullable<AgentInvocationQueryPage["launchChoices"]>[number]>;
    asks: Map<string, NonNullable<AgentInvocationQueryPage["asks"]>[number]>;
    launchWindows: Map<string, InteractionDecisionWindow>;
  }>({
    launches: new Map(),
    rejections: new Map(),
    stops: new Map(),
    continuations: new Map(),
    targets: new Map(),
    evidence: new Map(),
    launchChoices: new Map(),
    asks: new Map(),
    launchWindows: new Map(),
  });
  const agentLaunchesByMessage = useMemo(
    () => (heldInvocationMapsRef.current.launches = shareMapValues(heldInvocationMapsRef.current.launches, groupBySourceMessageId(invocationQueryData?.launches))),
    [invocationQueryData],
  );
  const invocationRejectionsByMessage = useMemo(
    () => (heldInvocationMapsRef.current.rejections = shareMapValues(heldInvocationMapsRef.current.rejections, groupBySourceMessageId(invocationQueryData?.rejections))),
    [invocationQueryData],
  );
  const stopsByMessage = useMemo(
    () => (heldInvocationMapsRef.current.stops = shareMapValues(heldInvocationMapsRef.current.stops, groupBySourceMessageId(invocationQueryData?.stops))),
    [invocationQueryData],
  );
  const continuationsByMessage = useMemo(
    () => (heldInvocationMapsRef.current.continuations = shareMapValues(heldInvocationMapsRef.current.continuations, groupBySourceMessageId(invocationQueryData?.continuations))),
    [invocationQueryData],
  );
  const invocationTargetsByMessage = useMemo(
    () => (heldInvocationMapsRef.current.targets = shareMapValues(heldInvocationMapsRef.current.targets,
      groupBySourceMessageId(invocationQueryData?.targets))),
    [invocationQueryData],
  );
  const messageTargetEvidence = useMemo(() => {
    const byMsg = groupBySourceMessageId(invocationQueryData?.executions);
    return (heldInvocationMapsRef.current.evidence = shareMapValues(
      heldInvocationMapsRef.current.evidence,
      new Map([...byMsg].map(([k, executions]) => [k, { executions }] as const)),
    ));
  }, [invocationQueryData]);
  const launchChoicesByMessage = useMemo(
    () => (heldInvocationMapsRef.current.launchChoices = shareMapValues(
      heldInvocationMapsRef.current.launchChoices,
      new Map((invocationQueryData?.launchChoices ?? []).map((c) => [c.messageId, c] as const)),
    )),
    [invocationQueryData],
  );
  const asksByMessage = useMemo(
    () => (heldInvocationMapsRef.current.asks = shareMapValues(
      heldInvocationMapsRef.current.asks,
      new Map((invocationQueryData?.asks ?? []).map((a) => [a.messageId, a] as const)),
    )),
    [invocationQueryData],
  );

  const registrationCatalog = useAgentRegistrationCatalog(
    channel?.spaceId ?? "", token ?? "",
    Boolean(token && channel?.spaceId && (channel.metadata?.autoName === true || launchChoicesByMessage.size || asksByMessage.size)),
  );
  const launchOptions = useMemo(() => (registrationCatalog.data?.capabilities ?? [])
    .filter((g) => g.locations.some((l) => l.state === "enabled" && l.routingReady))
    .map((g) => harnessLaunchOption(g.harness)), [registrationCatalog.data]);
  const launchWindowsByMessage = useMemo(
    () => (heldInvocationMapsRef.current.launchWindows = shareMapValues(
      heldInvocationMapsRef.current.launchWindows,
      new Map([...launchChoicesByMessage].map(([id, choice]) => [id, firstMessageDecisionWindow(choice, launchOptions)] as const)),
    )),
    [launchChoicesByMessage, launchOptions],
  );

  const channelId = channel?.id;
  const channelSpaceId = channel?.spaceId;
  const rowChannel = useMemo<MessageRowChannel | null>(
    () => (channelId && channelSpaceId ? { id: channelId, spaceId: channelSpaceId } : null),
    [channelId, channelSpaceId],
  );

  const postInvocation = useCallback(async (
    url: string,
    payload: Record<string, unknown>,
    opts: { allowConflict?: boolean; refetchBeforeThrow?: boolean } = {},
  ) => {
    if (!token || !channelId) return;
    const response = await xmatrixRawResponse(url, {
      method: "POST", cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (opts.refetchBeforeThrow) await refetchAgentLaunches();
    if (!response.ok && !(opts.allowConflict && response.status === 409)) throw await errorFromResponse(response);
    if (!opts.refetchBeforeThrow) await refetchAgentLaunches();
  }, [channelId, refetchAgentLaunches, token]);

  const chooseFirstLaunch = useCallback(
    (messageId: string, body: string, harness: string | null) =>
      channelId ? postInvocation(WEB_PROXY_ROUTES.channel_message_launch_choice(channelId, messageId),
        { body, ...(harness ? { harness } : {}) }, { allowConflict: true }) : Promise.resolve(),
    [channelId, postInvocation],
  );
  const askAgent = useCallback(
    (messageId: string, body: string, harness: string) =>
      channelId ? postInvocation(WEB_PROXY_ROUTES.channel_message_launch_choice(channelId, messageId),
        { body, harness, ask: true }, { refetchBeforeThrow: true }) : Promise.resolve(),
    [channelId, postInvocation],
  );
  const retryAgentLaunch = useCallback(
    (launch: SerializedAgentLaunch) =>
      channelId ? postInvocation(WEB_PROXY_ROUTES.agent_launch_retry(launch.launchId), { channelId }) : Promise.resolve(),
    [channelId, postInvocation],
  );
  const launchAnyway = useCallback(
    (messageId: string, body: string, sourceMention: string) =>
      channelId ? postInvocation(WEB_PROXY_ROUTES.channel_message_launch_anyway(channelId, messageId),
        { body, sourceMention }) : Promise.resolve(),
    [channelId, postInvocation],
  );

  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;
  const resendRefusedSummon = useCallback(async (sourceMessageId: string, sourceMention: string) => {
    const source = timelineRef.current.find((i) => i.messageId === sourceMessageId);
    if (!source?.own) return false;
    await launchAnyway(sourceMessageId, source.body, sourceMention);
    return true;
  }, [launchAnyway]);
  const ownsRefusedSummon = useCallback(
    (sourceMessageId: string) => timelineRef.current.find((i) => i.messageId === sourceMessageId)?.own === true,
    [],
  );

  const authenticated = token !== null;
  const mediaStore = useMemo(
    () => messageAttachmentMediaStoreFor({ channelId: channel?.id ?? null, viewerId: currentUserIdentityId, authenticated }),
    [channel?.id, currentUserIdentityId, authenticated],
  );
  useLayoutEffect(() => {
    holdMessageAttachmentMediaStore(mediaStore);
    return () => letGoMessageAttachmentMediaStore(mediaStore);
  }, [mediaStore]);

  const handleTimelineRowMount = useCallback((row: HTMLDivElement | null) => {
    if (row && row.dataset.timelineRiseRow === "sent") playSentRowEntrance(timelineScrollRef.current, row);
  }, [timelineScrollRef]);

  const composeContext = useContext(DocumentComposeContext);
  const liveBlockDrafts = useLiveBlockDrafts();
  const unifiedDocumentFlow = !inPageMargin && !compactLayout;
  const [activeLiveEdit, setActiveLiveEdit] = useState<{
    blockId: string;
    caret?: LiveBlockCaretTarget;
    initialBodyOverride?: string;
    initialBaselineBody?: string;
    seed: number;
  } | null>(null);
  const [activeLiveInsert, setActiveLiveInsert] = useState<{
    anchorBlockId: string;
    placement: DocumentInlinePlacement;
    replyTarget?: TimelineItem | null;
    initialBody?: string;
    showPlacementToggle?: boolean;
    draftId: string;
    seed: number;
  } | null>(null);
  const inlineEditingActiveRef = useRef(false);
  inlineEditingActiveRef.current = Boolean(activeLiveEdit || activeLiveInsert);
  const inlineSeedRef = useRef(0);
  const stableOnInlineDraftOpenChange = useStableCallback((open: boolean) => onInlineDraftOpenChange?.(open));
  useEffect(() => {
    setActiveLiveEdit(null);
    setActiveLiveInsert(null);
  }, [channel?.id, unifiedDocumentFlow]);
  useEffect(() => {
    stableOnInlineDraftOpenChange(Boolean(activeLiveEdit || activeLiveInsert));
  }, [activeLiveEdit, activeLiveInsert, stableOnInlineDraftOpenChange]);
  useEffect(() => () => {
    stableOnInlineDraftOpenChange(false);
  }, [stableOnInlineDraftOpenChange]);
  const openLiveEditBlock = useStableCallback((
    blockId: string,
    caret?: LiveBlockCaretTarget,
    initialBodyOverride?: string,
    initialBaselineBody?: string,
  ) => {
    setActiveLiveInsert(null);
    setActiveLiveEdit({
      blockId,
      caret,
      ...(initialBodyOverride !== undefined ? { initialBodyOverride } : {}),
      ...(initialBaselineBody !== undefined ? { initialBaselineBody } : {}),
      seed: (inlineSeedRef.current += 1),
    });
  });
  const closeLiveEditBlock = useStableCallback((blockId?: string) => {
    setActiveLiveEdit((current) => (!blockId || current?.blockId === blockId ? null : current));
  });
  const openLiveInsert = useStableCallback((options: {
    anchorBlockId: string;
    placement: DocumentInlinePlacement;
    replyTarget?: TimelineItem | null;
    initialBody?: string;
    showPlacementToggle?: boolean;
  }) => {
    if (!channel?.id) return;
    setActiveLiveEdit(null);
    const seed = (inlineSeedRef.current += 1);
    setActiveLiveInsert({
      anchorBlockId: options.anchorBlockId,
      placement: options.placement,
      ...(options.replyTarget !== undefined ? { replyTarget: options.replyTarget } : {}),
      ...(options.initialBody !== undefined ? { initialBody: options.initialBody } : {}),
      ...(options.showPlacementToggle ? { showPlacementToggle: true } : {}),
      draftId: `insert:${channel.id}:${options.placement}:${options.anchorBlockId}:${seed}`,
      seed,
    });
  });
  const closeLiveInsert = useStableCallback(() => setActiveLiveInsert(null));
  const commitActiveInsert = useStableCallback(async (
    insert: { placement: DocumentInlinePlacement; replyTarget?: TimelineItem | null },
    anchorId: string,
    body: string,
    meta: LiveBlockCommitMeta,
  ): Promise<string | null> => (
    (await composeContext?.commitInlineBlock?.({
      body,
      ...(insert.placement === "under" ? { underMessageId: anchorId } : { afterMessageId: anchorId }),
      ...(insert.replyTarget ? { replyTarget: insert.replyTarget } : {}),
      selections: meta.selections,
      attachments: meta.attachments,
      ...(meta.reason === "pause" || meta.reason === "keepup" ? { silentPending: true } : {}),
    })) ?? null
  ));
  const stableOnWriteAtBlock = useStableCallback((message: TimelineItem) => {
    if (!message.messageId) return;
    if (activeLiveInsert?.anchorBlockId === message.messageId && activeLiveInsert.placement === "under" && !activeLiveInsert.initialBody) {
      setActiveLiveInsert(null);
      return;
    }
    openLiveInsert({ anchorBlockId: message.messageId, placement: "under", showPlacementToggle: true });
  });
  const stableOnRerunCommand = useStableCallback((message: TimelineItem) => {
    if (!message.messageId) return;
    const rerunDraft = buildCommandRerunDraft(message);
    if (!rerunDraft) return;
    openLiveInsert({
      anchorBlockId: message.messageId,
      placement: "after",
      initialBody: rerunDraft.initialText,
    });
  });

  const stableOnReact = useStableCallback(onReact);
  const stableOnEdit = useStableCallback(onEdit);
  const stableOnRecall = useStableCallback(onRecall);
  const stableOnUndoBlock = useStableCallback(async (
    message: TimelineItem,
    options?: { targetRevision?: number; expectedEntityVersion?: number },
  ) => {
    if (onUndoBlock) await onUndoBlock(message, options);
  });
  const stableOnUnsentAction = useStableCallback(onUnsentAction);
  const stableOnReply = useStableCallback((message: TimelineItem) => {
    if (desktopDocumentFlow && isJoined && message.messageId) {
      openLiveInsert({ anchorBlockId: message.messageId, placement: "under", replyTarget: message });
      return;
    }
    onReply(message);
  });
  const stableOnOpenThread = useStableCallback(onOpenThread);
  const stableOnMentionSender = useStableCallback(onMentionSender);
  const stableOnRebornSender = useStableCallback(onRebornSender);
  const stableOnQuestionnaireAnswer = useStableCallback(onQuestionnaireAnswer);
  const stableOnOpenAgentTrace = useStableCallback(onOpenAgentTrace);
  const stableOnOpenHumanProfile = useStableCallback(onOpenHumanProfile);
  const stableOnOpenInternalAppLink = useStableCallback(onOpenInternalAppLink);
  const stableOnMessageExposed = useStableCallback(onMessageExposed);
  const stableOnJumpToMessage = useStableCallback(onJumpToMessage);
  const stableOnScrollPositionChange = useStableCallback(onScrollPositionChange);
  const stableOnScrollGesture = useStableCallback(onScrollGesture);
  const stableOnNearTop = useStableCallback(onNearTop);
  const stableOnJumpCanLand = useStableCallback(() => onJumpCanLand?.());

  const citingConversation = useMemo(
    () => (channel ? { channel, openMessage: (messageId: string) => stableOnJumpToMessage(messageId) } : null),
    [channel, stableOnJumpToMessage],
  );

  useScopedEffect("visit", "timeline-passage-highlight", (scope) => {
    if (!highlightMessageId || typeof Highlight === "undefined") return;
    const quote = takeOpenedPassage(highlightMessageId);
    const body = quote ? timelineScrollRef.current?.querySelector(`[${MESSAGE_BODY_ATTRIBUTE}="${CSS.escape(highlightMessageId)}"]`) : null;
    const range = body && quote ? passageRange(body, quote) : null;
    if (!range) return;
    CSS.highlights.set(PASSAGE_HIGHLIGHT, new Highlight(range));
    scope.defer(() => { CSS.highlights.delete(PASSAGE_HIGHLIGHT); });
  }, [highlightMessageId, timelineScrollRef]);

  const timelineVirtuosoRef = useRef<VirtuosoHandle | null>(null);
  const [timelineScrollRoot, setTimelineScrollRootElement] = useState<HTMLDivElement | null>(null);
  const timelineUserGestureRef = useRef(false);
  const [timelineFirstItemIndex, setTimelineFirstItemIndex] = useState(1_000_000);
  const previousTimelineRef = useRef<{ channelId?: string; itemIds: string[] }>({ itemIds: [] });
  const hasTimelineContent = timeline.length > 0 || Boolean(threadRootMessage);

  const workingCursors = useWorkingCursors();
  const [expandedAutoFold, setExpandedAutoFold] = useState<{ channelId?: string; ids: Set<string> }>({ ids: new Set() });
  const expandedAutoFoldIds = useMemo(
    () => (expandedAutoFold.channelId === channel?.id ? expandedAutoFold.ids : new Set<string>()),
    [channel?.id, expandedAutoFold],
  );
  const toggleAutoFoldGroup = useCallback((groupId: string) => {
    setExpandedAutoFold((current) => {
      const base = current.channelId === channel?.id ? new Set(current.ids) : new Set<string>();
      if (base.has(groupId)) base.delete(groupId);
      else base.add(groupId);
      return { channelId: channel?.id, ids: base };
    });
  }, [channel?.id]);
  const expandAutoFoldGroup = useCallback((groupId: string) => {
    setExpandedAutoFold((current) => {
      const base = current.channelId === channel?.id ? current.ids : new Set<string>();
      if (base.has(groupId)) return current;
      const next = new Set(base);
      next.add(groupId);
      return { channelId: channel?.id, ids: next };
    });
  }, [channel?.id]);

  // Capture the viewer's arrival read watermark once per channel open so live exposure
  // advancing `channel.readSequence` does not erase "what changed while you were away".
  // For brand-new channels (`readSequence === 0`), seed `foldReadSequence` from the
  // arrival head (`0` when empty, or the existing head on first visit to an old channel)
  // so replies arriving during the current session never auto-fold out from under the reader.
  const arrivalWatermarkRef = useRef<{
    channelId?: string;
    readSequence: number;
    foldReadSequence?: number;
    readAt?: string;
  }>({ readSequence: 0 });
  if (arrivalWatermarkRef.current.channelId !== channel?.id) {
    const initialRead = typeof channel?.readSequence === "number" && channel.readSequence > 0 ? channel.readSequence : 0;
    const initialHead =
      typeof channel?.historyHeadSequence === "number" && Number.isFinite(channel.historyHeadSequence) && channel.historyHeadSequence >= 0
        ? channel.historyHeadSequence
        : typeof channel?.messageCount === "number" && Number.isFinite(channel.messageCount) && channel.messageCount >= 0
          ? channel.messageCount
          : undefined;
    arrivalWatermarkRef.current = {
      channelId: channel?.id,
      readSequence: initialRead,
      foldReadSequence: initialRead > 0 ? initialRead : initialHead,
    };
  }
  if (arrivalWatermarkRef.current.readSequence > 0 && !arrivalWatermarkRef.current.readAt && timeline.length > 0) {
    let bestSeq = -1;
    let bestSentAt: string | undefined;
    for (const item of timeline) {
      if (typeof item.sequence === "number" && item.sequence <= arrivalWatermarkRef.current.readSequence && item.sequence > bestSeq) {
        bestSeq = item.sequence;
        bestSentAt = item.sentAt;
      }
    }
    if (bestSentAt) arrivalWatermarkRef.current.readAt = bestSentAt;
  }
  const arrivalReadSequence = arrivalWatermarkRef.current.readSequence;
  const arrivalFoldReadSequence = arrivalWatermarkRef.current.foldReadSequence;
  const arrivalReadAt = arrivalWatermarkRef.current.readAt;
  const changesSince = useMemo<ChangesSinceSummary>(() => {
    if (inPageMargin || arrivalReadSequence <= 0) {
      return {
        added: [],
        edited: [],
        addedCount: 0,
        editedCount: 0,
        totalCount: 0,
        blockChangeKindById: new Map(),
        jumpList: [],
      };
    }
    return summarizeChangesSince(timeline, {
      lastReadSequence: arrivalReadSequence,
      ...(arrivalReadAt ? { lastReadAt: arrivalReadAt } : {}),
    });
  }, [inPageMargin, arrivalReadSequence, arrivalReadAt, timeline]);

  const viewerUserId = currentUserIdentityId.replace(/^user:/, "");
  const [openCursorPopover, setOpenCursorPopover] = useState<{
    point: { x: number; y: number };
    details: CursorInstanceDetails;
  } | null>(null);
  useEffect(() => {
    setOpenCursorPopover(null);
  }, [channel?.id]);
  const closeCursorPopover = useCallback(() => setOpenCursorPopover(null), []);

  const cursorDirectory = useMemo(() => {
    const names = new Map<string, string>();
    const faces = new Map<string, FaceOf>();
    const instances = new Map<string, ReturnType<typeof channelPresenceInstances>[number]>();
    const setCleanName = (key: string | undefined, value: string | undefined) => {
      if (!key) return;
      const clean = value?.trim().replace(/^@+/, "") ?? "";
      if (clean && !isOpaqueWorkingActorId(clean)) names.set(key, clean);
    };
    for (const member of space?.members ?? []) {
      const display = member.name || member.handle;
      setCleanName(`user:${member.userId}`, display);
      faces.set(`user:${member.userId}`, { kind: "user", id: member.userId, name: display || "Member" });
    }
    for (const item of timeline) {
      if (item.senderInstanceId) {
        setCleanName(`agent:${item.senderInstanceId}`, item.author);
        faces.set(`agent:${item.senderInstanceId}`, item.face);
      }
      if (item.senderId?.startsWith("user:")) {
        setCleanName(item.senderId, item.author);
        faces.set(item.senderId, item.face);
      }
    }
    for (const instance of channelPresenceInstances(channel?.presence)) {
      instances.set(instance.id, instance);
      const base = (instance.agentName || instance.label || instance.registration?.harness || "").trim().replace(/^@+/, "");
      const ordinal = instance.channelInstanceId?.trim();
      const formatted = base && !isOpaqueWorkingActorId(base)
        ? (!ordinal || base.endsWith(`:${ordinal}`) ? base : `${base}:${ordinal}`)
        : undefined;
      setCleanName(`agent:${instance.id}`, formatted);
      const faceName = formatted || base || "Agent";
      faces.set(`agent:${instance.id}`, {
        kind: "agent",
        id: instance.id,
        name: faceName,
        harness: instance.registration?.harness ?? null,
      });
    }
    return { names, faces, instances };
  }, [channel?.presence, space?.members, timeline]);

  const resolveCursorActorName = useCallback(
    (record: (typeof workingCursors)[number]) => cursorDirectory.names.get(`${record.actor.kind}:${record.actor.id}`),
    [cursorDirectory],
  );
  const workingCursorColors = useMemo(
    () => assignWorkingCursorColors(workingCursors, { resolveActorName: resolveCursorActorName }),
    [workingCursors, resolveCursorActorName],
  );
  const activeCursorsByBlock = useMemo(
    () => activeWorkingCursorsByBlock(workingCursors, { excludeUserId: viewerUserId }),
    [workingCursors, viewerUserId],
  );
  const resolveRemoteDraftPresentation = useCallback((draft: LiveBlockDraftRecord) => {
    const key = `user:${draft.actor.id}`;
    const label = draft.actor.name?.trim() || cursorDirectory.names.get(key) || "Collaborator";
    const face: FaceOf = cursorDirectory.faces.get(key) ?? { kind: "user", id: draft.actor.id, name: label };
    const color = resolveWorkingCursorColor({ kind: "user", id: draft.actor.id, name: label }, workingCursorColors);
    return { label, face, color };
  }, [cursorDirectory, workingCursorColors]);
  const resolveCrdtCursorFace = useCallback(
    (peerUser: PageCursorAwarenessUser): PageCursorRenderOptions | undefined => {
      const actorKind = peerUser.kind === "agent" ? "agent" : "user";
      const storedFace = peerUser.id ? cursorDirectory.faces.get(`${actorKind}:${peerUser.id}`) : undefined;
      const face: FaceOf | null = storedFace
        ?? (actorKind === "agent"
          ? { kind: "agent", name: peerUser.name ?? "Agent", harness: peerUser.harness ?? null, id: peerUser.id ?? null }
          : peerUser.id
            ? { kind: "user", id: peerUser.id, name: peerUser.name ?? "Someone" }
            : null);
      if (!face) return undefined;
      const imageUrl = staticFace(face)?.imageUrl
        ?? (face.kind === "user" || face.kind === "agent"
          ? faceDirectory.get(faceKey(face))?.imageUrl ?? null
          : face.kind === "external"
            ? face.imageUrl ?? null
            : null);
      return { face, imageUrl };
    },
    [cursorDirectory.faces],
  );
  const localCrdtUserColor = useMemo(
    () =>
      resolveWorkingCursorColor(
        {
          kind: "user",
          id: viewerUserId,
          name: cursorDirectory.names.get(`user:${viewerUserId}`) ?? "You",
        },
        workingCursorColors,
      ),
    [cursorDirectory.names, viewerUserId, workingCursorColors],
  );
  const liveEditCrdtConfig = useMemo<LiveBlockCrdtSessionConfig | undefined>(
    () =>
      channel?.id && token
        ? {
            channelId: channel.id,
            token,
            userColor: localCrdtUserColor,
            resolveCursorFace: resolveCrdtCursorFace,
          }
        : undefined,
    [channel?.id, localCrdtUserColor, resolveCrdtCursorFace, token],
  );

  const heldRowsRef = useRef<TimelineItem[]>([]);
  const {
    rows,
    liveWorkByInstanceId,
    persistedWorkStartedAtByInstance,
    attachedLiveCursorsByBlock,
    foldedPresenceByAgent,
    noStaticActionAgentIds,
  } = useMemo(() => {
    const baseRows = buildConversationRows(
      timeline.filter((m) => !(onboardingStageOf(m.metadata) === "connect-agents" && m.replyTo && asksByMessage.has(m.replyTo.messageId))),
    );
    const foldedRows = inPageMargin
      ? baseRows
      : applyAutoFoldToTimelineRows(baseRows, {
        ...(arrivalFoldReadSequence !== undefined ? { lastReadSequence: arrivalFoldReadSequence } : {}),
        expandedGroupIds: expandedAutoFoldIds,
        prCollapseMode: "multi_event",
      });

    const proseHostIds = new Set<string>();
    const latestProseByAgent = new Map<string, string>();
    for (const row of foldedRows) {
      if (!isProseCursorHostRow(row)) continue;
      const key = row.messageId || row.id;
      proseHostIds.add(key);
      if (row.senderInstanceId) latestProseByAgent.set(row.senderInstanceId, key);
    }
    const activeProseBlockByAgent = new Map<string, string>();
    for (const [blockId, records] of activeCursorsByBlock) {
      if (!proseHostIds.has(blockId)) continue;
      for (const record of records) {
        if (record.actor.kind === "agent") activeProseBlockByAgent.set(record.actor.id, blockId);
      }
    }
    const activeCursorByAgent = new Map<string, (typeof workingCursors)[number]>();
    for (const record of workingCursors) {
      if (record.actor.kind === "agent" && isActiveWorkingPresenceVerb(record.verb)) {
        activeCursorByAgent.set(record.actor.id, record);
      }
    }

    const liveWorkMap = new Map<string, FoldedLiveWorkEntry>();
    const persistedStartedAtMap = new Map<string, string>();
    const attachedByBlock = new Map<string, InlineRowCursorDescriptor[]>();
    const foldedPresenceMap = new Map<string, (typeof workingCursors)[number]>();
    const noStaticActionAgents = new Set<string>();
    const visibleRows: TimelineItem[] = [];

    for (const row of foldedRows) {
      const lw = !row.autoFold && !row.recalledAt && row.writing ? liveWorkOf(row.metadata) : undefined;
      const act = !row.autoFold && !row.recalledAt ? timelineItemActivity(row) : undefined;
      const instId = lw?.instanceId ?? row.senderInstanceId;
      const inst = instId ? cursorDirectory.instances.get(instId) : undefined;
      const persistedLive = Boolean(
        act?.kind === "work" && act.inProgress && instId && (inst?.status === "busy" || Boolean(inst?.runtimeState?.waiting)),
      );
      if (!lw && !persistedLive) {
        visibleRows.push(row);
        continue;
      }
      if (!instId) {
        visibleRows.push(row);
        continue;
      }
      const label = cursorDirectory.names.get(`agent:${instId}`) ?? row.author;
      const face = cursorDirectory.faces.get(`agent:${instId}`) ?? row.face;
      const color = resolveWorkingCursorColor({ kind: "agent", id: instId, name: label }, workingCursorColors);
      const persistedWork = act?.kind === "work" ? act : undefined;
      liveWorkMap.set(instId, {
        instanceId: instId,
        label,
        face,
        color,
        ...(persistedWork ? { persistedWork } : {}),
        ...(row.messageId ? { workMessageId: row.messageId } : {}),
      });
      if (persistedWork?.startedAt) {
        persistedStartedAtMap.set(instId, persistedWork.startedAt);
      }

      // If working_presence already places this Agent's active cursor on a prose block,
      // live progress feeds directly into that solid-color cursor — omit the standalone work row.
      if (activeProseBlockByAgent.has(instId)) {
        continue;
      }
      const candidateAnchorId = row.afterMessageId ?? row.parentMessageId ?? row.replyTo?.messageId;
      const replyAnchor = candidateAnchorId && proseHostIds.has(candidateAnchorId)
        ? candidateAnchorId
        : undefined;
      const targetBlockId = replyAnchor ?? latestProseByAgent.get(instId);
      const parsedSince = persistedWork ? Date.parse(persistedWork.startedAt) : Date.parse(row.sentAt);
      const safeSince = Number.isFinite(parsedSince) ? parsedSince : Date.now();
      const latestStep = persistedWork?.steps?.[persistedWork.steps.length - 1];
      if (targetBlockId) {
        const resolved = resolveFoldedLiveWorkPresence({
          instanceId: instId,
          label,
          targetBlockId,
          since: safeSince,
          existing: activeCursorByAgent.get(instId),
          waiting: inst?.runtimeState?.waiting,
          latestStep,
        });
        foldedPresenceMap.set(instId, resolved.record);
        if (!resolved.hasConcreteAction) noStaticActionAgents.add(instId);
        const fallbackVerbText = resolved.hasConcreteAction
          ? formatWorkingCursorAction(resolved.record, viewerUserId)
          : undefined;
        const list = attachedByBlock.get(targetBlockId) ?? [];
        if (!list.some((item) => item.actorId === instId)) {
          list.push({
            actorId: instId,
            color,
            actorKind: "agent",
            label,
            ...(fallbackVerbText ? { verbText: fallbackVerbText } : {}),
            liveInstanceId: instId,
            ...(persistedWork?.startedAt ? { persistedWorkStartedAt: persistedWork.startedAt } : {}),
            face,
            showCaret: true,
          });
          attachedByBlock.set(targetBlockId, list);
        }
        continue;
      }
      // Fallback when the Agent has no prose block in this channel yet: keep the row
      // so MessageRow renders a single clean solid-color cursor (zero LiveWorkFold).
      if (!activeCursorByAgent.has(instId)) {
        const resolved = resolveFoldedLiveWorkPresence({
          instanceId: instId,
          label,
          targetBlockId: row.messageId || row.id,
          since: safeSince,
          waiting: inst?.runtimeState?.waiting,
          latestStep,
        });
        foldedPresenceMap.set(instId, resolved.record);
        if (!resolved.hasConcreteAction) noStaticActionAgents.add(instId);
      }
      visibleRows.push(row);
    }

    const sharedRows = (heldRowsRef.current = shareByKey(
      heldRowsRef.current,
      visibleRows,
      (row) => row.id,
    ));
    return {
      rows: sharedRows,
      liveWorkByInstanceId: liveWorkMap,
      persistedWorkStartedAtByInstance: persistedStartedAtMap,
      attachedLiveCursorsByBlock: attachedByBlock,
      foldedPresenceByAgent: foldedPresenceMap,
      noStaticActionAgentIds: noStaticActionAgents,
    };
  }, [
    timeline,
    asksByMessage,
    inPageMargin,
    workingCursors,
    arrivalFoldReadSequence,
    expandedAutoFoldIds,
    activeCursorsByBlock,
    cursorDirectory,
    workingCursorColors,
    viewerUserId,
  ]);

  const remoteInsertDraftsMap = useMemo(
    () => remoteInsertDraftsByAnchor(liveBlockDrafts, viewerUserId, rows),
    [liveBlockDrafts, viewerUserId, rows],
  );
  const liveInsertVisualAnchorId = useMemo(
    () => (activeLiveInsert
      ? (resolveVisualInsertAnchorId(
          rows,
          activeLiveInsert.placement === "under"
            ? { underBlockId: activeLiveInsert.anchorBlockId }
            : { afterBlockId: activeLiveInsert.anchorBlockId },
        ) ?? activeLiveInsert.anchorBlockId)
      : undefined),
    [activeLiveInsert, rows],
  );
  const continuedTurnFailures = useMemo(() => turnFailuresContinuedByLaterSpeech(timeline), [timeline]);
  const prReviewStates = useMemo(() => collectPrReviewStates(timeline), [timeline]);

  const isThread = Boolean(channel && isThreadChannel(channel));
  const readingAnchor = useTimelineReadingAnchor(timelineScrollRoot);

  const timelineListKey = channel?.id || "channel";
  const [listProgress, setListProgress] = useState<{ listKey: string; step: "settling" | "open" } | null>(null);
  const listStep = listProgress?.listKey === timelineListKey ? listProgress.step : "landing";
  const [openingMeasure, setOpeningMeasure] = useState<OpeningRowMeasure | null>(null);
  const opening = rows.length > 0 && listStep !== "open";
  const settling = opening && listStep === "settling";
  const [tailHandedOver, setTailHandedOver] = useState(false);
  const tailMounted = opening || tailHandedOver;

  const arrivalsRef = useRef<{ lastRowId?: string; at: Map<string, number> }>({ at: new Map() });
  const lastShownRowId = previousTimelineRef.current.channelId === channel?.id
    ? previousTimelineRef.current.itemIds[previousTimelineRef.current.itemIds.length - 1]
    : undefined;
  const newestRowId = rows[rows.length - 1]?.id;
  if (!opening && lastShownRowId && newestRowId && newestRowId !== lastShownRowId && arrivalsRef.current.lastRowId !== newestRowId) {
    const shownUpTo = rows.findIndex((row) => row.id === lastShownRowId);
    if (shownUpTo >= 0) {
      arrivalsRef.current.lastRowId = newestRowId;
      const now = Date.now();
      for (const [rowId, arrivedAt] of arrivalsRef.current.at) {
        if (now - arrivedAt > TIMELINE_ARRIVAL_FRESH_MS) arrivalsRef.current.at.delete(rowId);
      }
      for (const row of rows.slice(shownUpTo + 1)) arrivalsRef.current.at.set(row.id, now);
      const scrollRoot = timelineScrollRef.current;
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
  const openingHostsRef = useRef<{ key: string; hosts: Map<string, HTMLDivElement> }>({ key: "", hosts: new Map() });
  if (openingHostsRef.current.key !== timelineListKey) openingHostsRef.current = { key: timelineListKey, hosts: new Map() };
  const openingHosts = openingHostsRef.current.hosts;
  if (opening && typeof document !== "undefined") {
    for (const row of openingRows) {
      if (!openingHosts.has(row.id)) openingHosts.set(row.id, document.createElement("div"));
    }
  }

  const handleOpeningMeasured = useCallback((measure: TimelineOpeningMeasure) => {
    setBounded(openingScreenRows, timelineListKey, measure.screenRows + OPENING_SCREEN_ROWS_SPARE, OPENING_SCREEN_ROWS_LIMIT);
    setOpeningMeasure((prev) => ({
      listKey: timelineListKey,
      headerHeight: measure.headerHeight,
      footerHeight: measure.footerHeight,
      rowHeights: prev?.listKey === timelineListKey ? new Map([...prev.rowHeights, ...measure.rowHeights]) : measure.rowHeights,
    }));
  }, [timelineListKey]);

  const effectiveTailSlot = activeLiveInsert ? undefined : tailSlot;
  const tailDraftHostRef = useRef<HTMLDivElement | null>(null);
  const keepTailDraftHost = Boolean((desktopDocumentFlow || effectiveTailSlot) && channel);
  if (keepTailDraftHost && typeof document !== "undefined" && !tailDraftHostRef.current) {
    tailDraftHostRef.current = document.createElement("div");
  }
  const tailDraftHost = keepTailDraftHost ? tailDraftHostRef.current : null;
  const emptyTailSlotRef = useRef<HTMLElement | null>(null);
  const openingTailSlotRef = useRef<HTMLDivElement | null>(null);
  const virtuosoTailSlotRef = useRef<HTMLDivElement | null>(null);
  const openingRef = useRef(opening);
  openingRef.current = opening;
  const tailHandedOverRef = useRef(tailHandedOver);
  tailHandedOverRef.current = tailHandedOver;

  const jumpAwaitsOpeningRef = useRef(false);
  const handleOpeningListLanded = useCallback(() => {
    flushSync(() => setListProgress({ listKey: timelineListKey, step: "settling" }));
  }, [timelineListKey]);
  const handleOpeningSettled = useCallback(() => {
    if (tailDraftHostRef.current && virtuosoTailSlotRef.current) {
      adoptTimelineRowHost(virtuosoTailSlotRef.current, tailDraftHostRef.current);
    }
    flushSync(() => { setListProgress({ listKey: timelineListKey, step: "open" }); setTailHandedOver(true); });
    flushSync(() => { setTailHandedOver(false); setOpeningMeasure(null); });
    if (!jumpAwaitsOpeningRef.current) return;
    jumpAwaitsOpeningRef.current = false;
    stableOnJumpCanLand();
  }, [stableOnJumpCanLand, timelineListKey]);

  useLayoutEffect(() => {
    if (hasTimelineContent) return;
    openingHostsRef.current.hosts.clear();
    if (listProgress !== null) setListProgress(null);
  }, [hasTimelineContent, listProgress]);

  const setTimelineScrollRoot = useCallback((node: HTMLDivElement | null) => {
    timelineScrollRef.current = node;
    setTimelineScrollRootElement(node);
  }, [timelineScrollRef]);

  const wasNearBottomRef = useRef(true);
  const jumpScrollTargetRef = useRef<string | null>(null);
  const jumpStartRef = useRef<{ messageId: string; wasInView: boolean } | null>(null);
  useLayoutEffect(() => {
    wasNearBottomRef.current = true;
    timelineUserGestureRef.current = false;
    jumpAwaitsOpeningRef.current = false;
    jumpScrollTargetRef.current = null;
    jumpStartRef.current = null;
    arrivalsRef.current = { at: new Map() };
    clearOpenedPassage();
    readingAnchor.setReadingMode(false);
    readingAnchor.release();
  }, [channel?.id, readingAnchor]);

  useLayoutEffect(() => {
    readingAnchor.setReadingMode(!opening && !settling && !wasNearBottomRef.current);
  }, [opening, readingAnchor, settling]);

  // When the bottom dock appears or changes height (e.g. a Pending approval bar
  // opens or closes), the scrollport clientHeight shrinks/grows. If the reader was
  // anchored near the tail, realign immediately so a shrinking scrollport never
  // leaves a blank viewport below the last message.
  useEffect(() => {
    if (!timelineScrollRoot || opening || settling || rows.length === 0) return;
    let lastClientHeight = timelineScrollRoot.clientHeight;
    const resize = new ResizeObserver(() => {
      const nextClientHeight = timelineScrollRoot.clientHeight;
      if (Math.abs(nextClientHeight - lastClientHeight) < 1) return;
      lastClientHeight = nextClientHeight;
      if (!wasNearBottomRef.current) return;
      if (timelineUserGestureRef.current && !isTimelineNearBottom(timelineScrollRoot)) return;
      timelineVirtuosoRef.current?.scrollToIndex({ index: rows.length - 1, align: "end" });
      scrollTimelineToBottom(timelineScrollRoot, messagesEndRef.current);
      stableOnScrollPositionChange(true, timelineScrollRoot.scrollTop);
    });
    resize.observe(timelineScrollRoot);
    return () => resize.disconnect();
  }, [messagesEndRef, opening, rows.length, settling, stableOnScrollPositionChange, timelineScrollRoot]);

  const scrollToMessage = useStableCallback((messageId: string): TimelineJumpOutcome => {
    const container = timelineScrollRef.current;
    const anchorHash = `#message:${messageId}`;
    if (jumpStartRef.current?.messageId !== messageId) {
      jumpStartRef.current = { messageId, wasInView: timelineRowIsInFullView(resolveTimelineAnchor(anchorHash, container), container) };
    }
    const index = rows.findIndex((i) => i.messageId === messageId
      || i.folded?.some((e) => e.messageId === messageId || e.connectorResults?.some((r) => r.messageId === messageId))
      || i.connectorResults?.some((e) => e.messageId === messageId));
    if (index < 0) return "unavailable";
    const matchedRow = rows[index];
    if (matchedRow?.autoFold?.collapsed) {
      expandAutoFoldGroup(matchedRow.autoFold.id);
    }
    if (matchedRow?.connectorCalls?.length) {
      expandAutoFoldGroup(matchedRow.id);
    }
    readingAnchor.release();
    if (opening) {
      if (jumpStartRef.current.wasInView && timelineRowIsInFullView(resolveTimelineAnchor(anchorHash, container), container)) {
        jumpStartRef.current = null;
        return "landed";
      }
      jumpAwaitsOpeningRef.current = true;
      return "opening";
    }
    const list = timelineVirtuosoRef.current;
    if (!list) {
      const element = resolveTimelineAnchor(anchorHash, container);
      if (!element) return "unavailable";
      element.scrollIntoView({ block: "center" });
      return timelineRowIsOnScreen(element, container) ? "landed" : "settling";
    }
    const row = resolveTimelineAnchor(anchorHash, container);
    if (jumpScrollTargetRef.current === messageId
      ? timelineRowIsOnScreen(row, container) && timelineRowIsSettled(row, container)
      : jumpStartRef.current.wasInView && timelineRowIsInFullView(row, container)) {
      jumpScrollTargetRef.current = null;
      jumpStartRef.current = null;
      if (row) readingAnchor.hold(row.id);
      return "landed";
    }
    list.scrollToIndex({ index, align: "center" });
    jumpScrollTargetRef.current = messageId;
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
    return () => { timelineJumpRef.current = null; };
  }, [scrollToMessage, timelineJumpRef]);

  const handleTimelineScrollGesture = useStableCallback(() => {
    timelineUserGestureRef.current = true;
    stableOnScrollGesture();
    if (timelineScrollRoot && timelineScrollRoot.scrollTop <= 240) stableOnNearTop();
  });
  const handleTimelineScrollStart = useStableCallback(() => { if (settling) handleOpeningSettled(); });

  const { prependedCount, nextFirstItemIndex: nextTimelineFirstItemIndex } = resolveNextFirstItemIndex(
    previousTimelineRef.current, channel?.id, rows, timelineFirstItemIndex,
  );
  const sameChannelRowCountChanged = previousTimelineRef.current.channelId === channel?.id
    && previousTimelineRef.current.itemIds.length > 0
    && rows.length !== previousTimelineRef.current.itemIds.length;
  if (prependedCount > 0 || (sameChannelRowCountChanged && !opening && !wasNearBottomRef.current)) {
    readingAnchor.snapshot(rows);
  }
  useLayoutEffect(() => {
    previousTimelineRef.current = { channelId: channel?.id, itemIds: rows.map((m) => m.id) };
    readingAnchor.apply(rows);
    if (nextTimelineFirstItemIndex !== timelineFirstItemIndex) setTimelineFirstItemIndex(nextTimelineFirstItemIndex);
  }, [channel?.id, nextTimelineFirstItemIndex, readingAnchor, rows, timelineFirstItemIndex]);

  const requestOlderHistoryIfEligible = useStableCallback(() => {
    if (loading || olderLoading || !hasOlderMessages || timeline.length === 0 || !timelineUserGestureRef.current) return;
    stableOnNearTop();
  });
  const hasTimelineRows = timeline.length > 0;
  useEffect(() => {
    if (!hasOlderMessages || loading || opening || !hasTimelineRows || !timelineScrollRoot || timelineScrollRoot.scrollTop > 240) return;
    requestOlderHistoryIfEligible();
  }, [hasOlderMessages, hasTimelineRows, loading, opening, requestOlderHistoryIfEligible, timelineScrollRoot]);

  const handleTimelineAtTopStateChange = useStableCallback((atTop: boolean) => { if (atTop) requestOlderHistoryIfEligible(); });

  const handleTimelineItemsRendered = useStableCallback((items: ListItem<TimelineItem>[]) => {
    if (channel?.id) {
      const { invocationIds, agentIds } = collectVisibleRowScopes(items, timelineById);
      setVisibleInvocationScope((prev) => heldScope(prev, channel.id, invocationIds));
      setVisibleAgentScope((prev) => heldScope(prev, channel.id, agentIds));
    }
    for (const [cid, seq] of computeExposedHighWater(items, channel?.id)) stableOnMessageExposed(cid, seq);
  });

  const launchedMentions = invocationQueryData?.launches;
  const mentionIndexRef = useRef<MentionReadIndex | null>(null);
  const mentionIndex = useMemo(() => {
    const next = withInvocationMentionTargets(buildMentionReadIndex(channelMentionCandidates(channel, localContext, [], space)), launchedMentions ?? []);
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
    return spaceId && token ? { spaceId, token, onOpenPage } : null;
  }, [space?.id, channel?.spaceId, token, onOpenPage]);

  const timelineFooterClassName = cn("app-message-timeline-scroll-end pb-4", hasWorkDock && "app-message-timeline-scroll-end-work-dock");
  const sharedRowProps = useMemo(() => ({
    onRetryAgentLaunch: retryAgentLaunch, compactLayout, onHandleApprovalInSidePanel,
    currentUserIdentityId, token, mediaStore, isJoined,
    onReact: stableOnReact, onEdit: stableOnEdit, onRecall: stableOnRecall,
    onUndoBlock: onUndoBlock ? stableOnUndoBlock : undefined,
    onUnsentAction: stableOnUnsentAction, onReply: stableOnReply, onOpenThread: stableOnOpenThread,
    onMentionSender: stableOnMentionSender, onRebornSender: stableOnRebornSender,
    onQuestionnaireAnswer: stableOnQuestionnaireAnswer, onOpenAgentTrace: stableOnOpenAgentTrace,
    onOpenHumanProfile: stableOnOpenHumanProfile, onOpenInternalAppLink: stableOnOpenInternalAppLink,
    onJumpToMessage: stableOnJumpToMessage,
  }), [
    retryAgentLaunch, compactLayout, onHandleApprovalInSidePanel, currentUserIdentityId, token, mediaStore, isJoined,
    stableOnReact, stableOnEdit, stableOnRecall, onUndoBlock, stableOnUndoBlock, stableOnUnsentAction, stableOnReply, stableOnOpenThread,
    stableOnMentionSender, stableOnRebornSender, stableOnQuestionnaireAnswer, stableOnOpenAgentTrace,
    stableOnOpenHumanProfile, stableOnOpenInternalAppLink, stableOnJumpToMessage,
  ]);
  const timelineHeader = useMemo(() => (
    <div data-timeline-rise-row="">
      {mobileHeaderSlot && <div className="md:hidden">{mobileHeaderSlot}</div>}
      <div className={cn(TIMELINE_TOP_PADDING_CLASS_NAME, !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME)}>
      {error && <div className="mx-[var(--mobile-content-inset,1.75rem)] mb-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive md:mx-[var(--app-doc-inset,1.25rem)]">{error}</div>}
      {hasOlderMessages && (
        <div data-testid="older-history-loader" className="mb-3 flex h-8 items-center px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]"
          role={olderLoading ? "status" : undefined} aria-label={olderLoading ? "Loading older messages" : undefined}>
          {olderLoading && <span className="app-content-skeleton-line" data-width="medium" aria-hidden="true" />}
        </div>
      )}
      {threadRootMessage && threadRootChannel && (
        <div className="mb-2 border-b border-border/70 pb-3">
          <p className="px-[var(--mobile-content-inset,1.75rem)] pb-1 text-xs font-bold uppercase tracking-wide text-muted-foreground md:px-[var(--app-doc-inset,1.25rem)]">Thread started from</p>
          <MessageRow
            {...sharedRowProps}
            message={threadRootMessage} agentLaunches={NO_LAUNCHES} agentStops={NO_STOPS} invocationRejections={NO_REJECTIONS}
            launchStatusUnavailable={false} contextOnly initiallyExpanded
            channel={threadRootChannel} reborningSender={false}
          />
        </div>
      )}
      </div>
    </div>
  ), [mobileHeaderSlot, compactLayout, inPageMargin, error, hasOlderMessages, olderLoading, threadRootMessage, threadRootChannel, sharedRowProps]);

  const parkedCursorsByBlock = useMemo(() => {
    const map = new Map<string, InlineRowCursorDescriptor[]>();
    if (!channel) return map;
    const activeAgentIds = new Set<string>(liveWorkByInstanceId.keys());
    for (const record of workingCursors) {
      if (record.actor.kind === "agent") activeAgentIds.add(record.actor.id);
    }
    const onlineAgents = channelPresenceInstances(channel.presence).filter(
      (instance) => instance.status !== "offline" && !instance.rest && !activeAgentIds.has(instance.id),
    );
    if (onlineAgents.length === 0) return map;
    const onlineById = new Map<string, (typeof onlineAgents)[number]>(
      onlineAgents.map((inst) => [String(inst.id), inst] as const),
    );
    const placed = new Set<string>();
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      if (placed.size >= onlineById.size) break;
      const row = rows[i]!;
      if (row.autoFold || row.recalledAt || !row.senderInstanceId) continue;
      if (liveWorkOf(row.metadata) || timelineItemActivity(row)?.kind === "work") continue;
      const instance = onlineById.get(row.senderInstanceId);
      if (!instance || placed.has(instance.id)) continue;
      placed.add(instance.id);
      const label = cursorDirectory.names.get(`agent:${instance.id}`) ?? row.author;
      const face = cursorDirectory.faces.get(`agent:${instance.id}`) ?? row.face;
      const color = resolveWorkingCursorColor({ kind: "agent", id: instance.id, name: label }, workingCursorColors);
      const blockKey = row.messageId || row.id;
      const list = map.get(blockKey) ?? [];
      list.push({
        actorId: instance.id,
        color,
        actorKind: "agent",
        label,
        face,
        showCaret: true,
      });
      map.set(blockKey, list);
    }
    return map;
  }, [channel, cursorDirectory, liveWorkByInstanceId, rows, workingCursorColors, workingCursors]);

  const handleCursorFlagClick = useStableCallback(
    (
      actor: CursorFlagClickActor,
      event: ReactMouseEvent<HTMLButtonElement>,
    ) => {
      if (actor.actorKind === "user") {
        const userId = actor.actorId.replace(/^user:/, "");
        if (userId) stableOnOpenHumanProfile(userId);
        return;
      }
      const instance = cursorDirectory.instances.get(actor.actorId);
      const liveWorkEntry = liveWorkByInstanceId.get(actor.actorId);
      const persistedWork = actor.persistedWork ?? liveWorkEntry?.persistedWork;
      const workMessageId = actor.workMessageId ?? liveWorkEntry?.workMessageId;
      const rect = event.currentTarget.getBoundingClientRect();
      const face: FaceOf = actor.face ?? liveWorkEntry?.face ?? cursorDirectory.faces.get(`agent:${actor.actorId}`) ?? {
        kind: "agent",
        id: actor.actorId,
        name: actor.label,
        harness: instance?.registration?.harness ?? null,
      };
      setOpenCursorPopover({
        point: { x: rect.left, y: rect.bottom },
        details: {
          instanceId: actor.actorId,
          name: actor.label,
          face,
          color: actor.color ?? liveWorkEntry?.color,
          status: instance?.status,
          statusText: actor.statusText,
          machine: instance?.hostname || instance?.machineId,
          model: instance?.model,
          effort: instance?.effort,
          gitBranch: instance?.gitBranch,
          goal: instance?.goal?.objective,
          ...(persistedWork ? { persistedWork } : {}),
          ...(workMessageId ? { workMessageId } : {}),
        },
      });
    },
  );
  const effectiveWorkingCursors = useMemo(
    () => mergeFoldedWorkingCursors(workingCursors, foldedPresenceByAgent),
    [workingCursors, foldedPresenceByAgent],
  );
  const cursorPartition = useWorkingCursorViewportPartition(
    timelineScrollRoot,
    rows,
    effectiveWorkingCursors,
    { excludeUserId: viewerUserId },
  );
  const recentOffscreenUpdates = useRecentOffscreenUpdates({
    channelId: channel?.id,
    opening,
    scrollRoot: timelineScrollRoot,
    rows,
    currentUserIdentityId,
  });
  const humanAboveTarget = useHumanAboveViewTarget({
    scrollRoot: timelineScrollRoot,
    rows,
    hidden: inPageMargin || !channel || opening || settling,
    channelId: channel?.id,
    token,
    hasOlderMessages,
  });
  const resolveOffscreenActor = useCallback(
    (actor: { kind: "agent" | "user"; id: string; name?: string }): { name: string; face: FaceOf } => {
      const key = `${actor.kind}:${actor.id}`;
      const explicitName = actor.name?.trim().replace(/^@+/, "");
      const knownName = cursorDirectory.names.get(key);
      const name = (explicitName && !isOpaqueWorkingActorId(explicitName) ? explicitName : undefined)
        ?? knownName
        ?? (actor.kind === "user" ? "Member" : "Agent");
      const face: FaceOf = cursorDirectory.faces.get(key)
        ?? (actor.kind === "agent"
          ? { kind: "agent", id: actor.id, name }
          : { kind: "user", id: actor.id, name });
      return { name, face };
    },
    [cursorDirectory],
  );
  const aboveOffscreenItems = useMemo(() => {
    const items = buildOffscreenActivityItems({
      records: cursorPartition.above,
      recentUpdates: recentOffscreenUpdates,
      direction: "above",
      viewerUserId,
      actorColors: workingCursorColors,
      anchorXByActor: cursorPartition.anchorXByActor,
      persistedWorkStartedAtByInstance,
      noStaticActionAgentIds,
      resolveActor: resolveOffscreenActor,
    });
    if (!humanAboveTarget) return items;
    const humanActorId = (humanAboveTarget.senderId ?? humanAboveTarget.author).replace(/^user:/, "");
    const humanActorKey = `user:${humanActorId}`;
    if (items.some((item) => item.actorKey === humanActorKey || item.blockId === humanAboveTarget.messageId)) {
      return items;
    }
    const color = resolveWorkingCursorColor(
      { kind: "user", id: humanActorId, name: humanAboveTarget.author },
      workingCursorColors,
    );
    const humanItem: OffscreenActivityItem = {
      actorKey: humanActorKey,
      actorKind: "user",
      actorId: humanActorId,
      name: humanAboveTarget.author,
      face: humanAboveTarget.face,
      action: "",
      blockId: humanAboveTarget.messageId,
      sequence: humanAboveTarget.sequence,
      testId: "timeline-human-above",
      ariaLabel: `Back to ${humanAboveTarget.author}'s last message`,
      color,
      waitingOnViewer: false,
      active: false,
      anchorX: 0,
      since: 0,
    };
    const waitingItems = items.filter((item) => item.waitingOnViewer);
    const otherItems = items.filter((item) => !item.waitingOnViewer);
    return [...waitingItems, humanItem, ...otherItems];
  }, [
    cursorPartition.above,
    cursorPartition.anchorXByActor,
    humanAboveTarget,
    noStaticActionAgentIds,
    persistedWorkStartedAtByInstance,
    recentOffscreenUpdates,
    viewerUserId,
    workingCursorColors,
    resolveOffscreenActor,
  ]);
  const belowOffscreenItems = useMemo(
    () => buildOffscreenActivityItems({
      records: cursorPartition.below,
      recentUpdates: recentOffscreenUpdates,
      direction: "below",
      viewerUserId,
      actorColors: workingCursorColors,
      anchorXByActor: cursorPartition.anchorXByActor,
      persistedWorkStartedAtByInstance,
      noStaticActionAgentIds,
      resolveActor: resolveOffscreenActor,
    }),
    [
      cursorPartition.below,
      cursorPartition.anchorXByActor,
      noStaticActionAgentIds,
      persistedWorkStartedAtByInstance,
      recentOffscreenUpdates,
      viewerUserId,
      workingCursorColors,
      resolveOffscreenActor,
    ],
  );
  const visibleCursorsForRow = useCallback((row: TimelineItem) => {
    const key = row.messageId || row.id;
    const raw = activeCursorsByBlock.get(key) ?? activeCursorsByBlock.get(row.id);
    if (!raw || raw.length === 0) return undefined;
    const rowActivity = row.recalledAt ? undefined : timelineItemActivity(row);
    const isLiveWork = Boolean(liveWorkOf(row.metadata) || (rowActivity?.kind === "work" && rowActivity.inProgress));
    if (!isLiveWork) return raw;
    const filtered = raw.filter(
      (record) => !isCursorOnOwnWorkRow({ recalledAt: row.recalledAt, isLiveWork, senderInstanceId: row.senderInstanceId, author: row.author }, record),
    );
    return filtered.length > 0 ? filtered : undefined;
  }, [activeCursorsByBlock]);
  const renderLeafTimelineRow = (
    _index: number,
    message: TimelineItem,
    options?: { readonly insideFold?: boolean },
  ) => {
    const messageKey = message.messageId || message.id;
    const launchWindow = launchWindowsByMessage.get(messageKey);
    const activeBlockCursors = visibleCursorsForRow(message);
    const attachedLive = attachedLiveCursorsByBlock.get(messageKey);
    const hasWorkingCursor = Boolean(activeBlockCursors?.length || attachedLive?.length);
    const cursorPresentation = activeBlockCursors
      ? workingCursorBlockPresentation(activeBlockCursors, viewerUserId, {
          actorColors: workingCursorColors,
          resolveActorName: (record) =>
            resolveCursorActorName(record)
            ?? (record.actor.kind === "agent" && message.senderInstanceId === record.actor.id ? message.author : undefined),
        })
      : null;
    const primaryWorkingCursor: InlineRowCursorDescriptor | undefined = cursorPresentation
      ? {
          actorId: cursorPresentation.actorId,
          color: cursorPresentation.color,
          actorKind: cursorPresentation.actorKind,
          label: cursorPresentation.actorName,
          verbText: cursorPresentation.verbText,
          ...(cursorPresentation.actorKind === "agent"
            ? {
                liveInstanceId: cursorPresentation.actorId,
                persistedWorkStartedAt: liveWorkByInstanceId.get(cursorPresentation.actorId)?.persistedWork?.startedAt,
              }
            : {}),
          face: cursorDirectory.faces.get(`${cursorPresentation.actorKind}:${cursorPresentation.actorId}`)
            ?? (cursorPresentation.actorKind === "agent" && message.senderInstanceId === cursorPresentation.actorId ? message.face : undefined),
          showCaret: cursorPresentation.showCaret,
          ...(typeof cursorPresentation.selectionStart === "number" && typeof cursorPresentation.selectionEnd === "number"
            ? { selectionStart: cursorPresentation.selectionStart, selectionEnd: cursorPresentation.selectionEnd }
            : {}),
        }
      : attachedLive?.[0];
    const blockSelections = activeBlockCursors
      ? collaborativeSelectionsForBlock(activeBlockCursors, {
          actorColors: workingCursorColors,
          resolveActorName: (record) =>
            resolveCursorActorName(record)
            ?? (record.actor.kind === "agent" && message.senderInstanceId === record.actor.id ? message.author : undefined),
        })
      : undefined;
    const readingAgentRecord = activeBlockCursors?.find(
      (record) => record.actor.kind === "agent" && record.verb === "reading",
    );
    const readingFocus: ReadingFocusDescriptor | undefined = readingAgentRecord
      ? (() => {
          const explicitSelection = extractWorkingPresenceSelection(readingAgentRecord);
          const actorName = resolveCursorActorName(readingAgentRecord)
            ?? (message.senderInstanceId === readingAgentRecord.actor.id ? message.author : undefined)
            ?? readingAgentRecord.actor.name
            ?? readingAgentRecord.actor.id;
          return {
            actorId: readingAgentRecord.actor.id,
            actorName,
            color: resolveWorkingCursorColor(
              { kind: "agent", id: readingAgentRecord.actor.id, name: actorName },
              workingCursorColors,
            ),
            since: readingAgentRecord.since,
            ...explicitSelection,
          };
        })()
      : undefined;
    const extraActiveCursors = attachedLive
      ?.filter((item) => item.actorId !== primaryWorkingCursor?.actorId);
    const parkedCursors = parkedCursorsByBlock.get(messageKey);
    const isWriteTarget = Boolean(
      writeTargetMessageId && (message.messageId === writeTargetMessageId || message.id === writeTargetMessageId),
    );
    const isJumpHighlighted = Boolean(
      highlightMessageId
        && (message.messageId === highlightMessageId || message.connectorResults?.some((r) => r.messageId === highlightMessageId)),
    );
    const hasInsetLine = isWriteTarget;
    const changeKind = changesSince.blockChangeKindById.get(messageKey);
    const rowActivity = message.recalledAt ? undefined : timelineItemActivity(message);
    const isWorkRow = Boolean(liveWorkOf(message.metadata) || rowActivity?.kind === "work");
    const listIndex = _index - nextTimelineFirstItemIndex;
    const prevRow = !options?.insideFold && listIndex > 0 ? rows[listIndex - 1] : undefined;
    const attachedWorkRow = Boolean(
      isWorkRow
      && prevRow
      && !prevRow.autoFold
      && (
        (message.senderInstanceId && prevRow.senderInstanceId === message.senderInstanceId)
        || (message.author && prevRow.author === message.author)
      ),
    );
    const arrivedFresh = !message.writing && Date.now() - (arrivedAt.get(message.id) ?? 0) < TIMELINE_ARRIVAL_FRESH_MS;
    const arrivalClass = arrivedFresh
      ? "animate-[app-block-arrive_160ms_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none"
      : undefined;
    const rowTrackingProps = {
      [TIMELINE_ROW_ID_ATTRIBUTE]: message.id,
      ref: handleTimelineRowMount,
      "data-timeline-rise-row": arrivedFresh ? "sent" : "",
      "data-exposure-channel": message.channelId ?? channel?.id,
      "data-exposure-sequence": typeof message.sequence === "number" && Number.isFinite(message.sequence) && message.sequence > 0 ? message.sequence : undefined,
    };
    if (message.connectorCalls?.length) {
      const groupCalls = message.connectorCalls;
      const groupExpanded = expandedAutoFoldIds.has(message.id);
      const groupChangeKind = groupCalls
        .map((call) => changesSince.blockChangeKindById.get(call.messageId ?? call.id))
        .find((kind): kind is "added" | "edited" => Boolean(kind));
      const groupJumpHighlighted = Boolean(
        highlightMessageId && groupCalls.some((call) =>
          call.messageId === highlightMessageId
          || call.connectorResults?.some((receipt) => receipt.messageId === highlightMessageId)),
      );
      return (
        <div key={message.id} {...rowTrackingProps} className={cn("flow-root", arrivalClass)}>
          <ConnectorCallsFoldRow
            message={message}
            calls={groupCalls}
            expanded={groupExpanded}
            compactLayout={compactLayout}
            inPageMargin={inPageMargin}
            insideFold={Boolean(options?.insideFold)}
            changeKind={groupChangeKind}
            isJumpHighlighted={groupJumpHighlighted}
            onToggle={toggleAutoFoldGroup}
            renderItem={(child) => renderLeafTimelineRow(_index, { ...child, continuation: true }, { insideFold: true })}
          />
        </div>
      );
    }
    const isCoEditableRow = Boolean(
      isJoined
      && !inPageMargin
      && !options?.insideFold
      && !message.autoFold
      && !message.recalledAt
      && !message.isEvent
      && !message.githubSlip
      && !message.writing
      && !isWorkRow
      && message.senderKind !== "system"
      && message.senderKind !== "app"
      && message.sendStatus !== "pending"
      && message.sendStatus !== "unconfirmed"
      && message.sendStatus !== "failed"
      && message.messageId
      && !parseGoalCommandStatement(message.body),
    );
    const remoteEditDraft = message.messageId
      ? remoteEditDraftForBlock(liveBlockDrafts, message.messageId, viewerUserId)
      : undefined;
    const remoteEditPresentation = remoteEditDraft ? resolveRemoteDraftPresentation(remoteEditDraft) : undefined;
    const remoteInsertsAfter = message.messageId ? remoteInsertDraftsMap.get(message.messageId) : undefined;
    const isInsertingAtBlock = Boolean(message.messageId && activeLiveInsert && liveInsertVisualAnchorId === message.messageId);
    const findAdjacentCoEditable = (fromId: string, direction: "up" | "down"): TimelineItem | undefined => {
      const idx = rows.findIndex((item) => item.messageId === fromId);
      if (idx < 0) return undefined;
      const step = direction === "up" ? -1 : 1;
      for (let i = idx + step; i >= 0 && i < rows.length; i += step) {
        const candidate = rows[i]!;
        if (
          !candidate.autoFold
          && !candidate.connectorCalls?.length
          && !candidate.recalledAt
          && !candidate.isEvent
          && !candidate.githubSlip
          && !candidate.writing
          && !liveWorkOf(candidate.metadata)
          && timelineItemActivity(candidate)?.kind !== "work"
          && candidate.senderKind !== "system"
          && candidate.senderKind !== "app"
          && candidate.messageId
          && !parseGoalCommandStatement(candidate.body)
        ) {
          return candidate;
        }
      }
      return undefined;
    };
    return (
      <div key={message.id} className="flow-root">
      <div
        id={messageAnchorId(message)}
        {...rowTrackingProps}
        data-working-cursor-active={hasWorkingCursor ? "true" : undefined}
        data-mobile-write-target={isWriteTarget ? "true" : undefined}
        data-block-change-kind={changeKind}
        className={cn(
          !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
          arrivalClass,
          isJumpHighlighted && (
            hasInsetLine || hasWorkingCursor
              ? "scroll-mt-20 message-jump-highlight rounded-none bg-[color-mix(in_oklab,var(--primary)_5.5%,transparent)] pb-2.5 -mb-2.5 shadow-none"
              : "scroll-mt-20 message-jump-highlight rounded-none bg-[color-mix(in_oklab,var(--primary)_8%,transparent)] pb-2.5 -mb-2.5 shadow-[inset_3px_0_0_var(--primary)]"
          ),
          (Boolean(message.connectorResults?.length) || hasInsetLine || hasWorkingCursor || Boolean(changeKind)) && "relative",
          hasWorkingCursor && "group/cursor",
          changeKind && "pt-6",
        )}
      >
        {isWriteTarget && (
          <span
            aria-hidden="true"
            data-write-target-line=""
            className="pointer-events-none absolute inset-y-1.5 left-[calc(var(--mobile-content-inset,1.75rem)-0.75rem)] z-10 w-[2.5px] rounded-full bg-[oklch(0.48_0.11_66)] md:left-[calc(var(--app-doc-inset,1.25rem)-0.75rem)]"
          />
        )}
        {changeKind && (
          <div className="pointer-events-none absolute top-0.5 right-[var(--mobile-content-inset,1.75rem)] z-10 md:right-[var(--app-doc-inset,1.25rem)]">
            <BlockChangeBadge kind={changeKind} />
          </div>
        )}
        {/* A receipt drawn on its command is reached at the command's row. */}
        {message.connectorResults?.map((receipt) => (
          <span key={receipt.id} id={messageAnchorId(receipt)} aria-hidden="true" className="pointer-events-none absolute inset-0" />
        ))}
        <MessageRow
          {...sharedRowProps}
          message={message}
          channel={rowChannel}
          agentLaunches={agentLaunchesByMessage.get(messageKey) ?? NO_LAUNCHES}
          pageEdits={pageEditsByMessage.get(messageKey)}
          agentStops={stopsByMessage.get(messageKey) ?? NO_STOPS}
          stopReceiptsLoaded={isStopCommand(message) ? agentLaunchQuery.data !== undefined || agentLaunchQuery.isError : true}
          invocationRejections={invocationRejectionsByMessage.get(messageKey) ?? NO_REJECTIONS}
          continuationInvocations={continuationsByMessage.get(messageKey) ?? NO_CONTINUATIONS}
          messageTargetEvidence={messageTargetEvidence.get(messageKey)}
          invocationTargets={invocationTargetsByMessage.get(messageKey)}
          launchStatusUnavailable={agentLaunchQuery.isError}
          onLaunchAnyway={launchAnyway} onRunCommand={onRunChannelCommand}
          onResendRefusedSummon={resendRefusedSummon} ownsRefusedSummon={ownsRefusedSummon}
          askOffered={asksByMessage.get(messageKey)?.canAsk === true}
          askCatalogReady={registrationCatalog.isSuccess}
          askHasRegistrations={Boolean(registrationCatalog.data?.registrations.length)}
          onAskAgent={askAgent} launchWindow={launchWindow} launchOptions={launchOptions} onLaunchChoice={chooseFirstLaunch}
          followed={Boolean(launchWindow) && rows[rows.length - 1]?.id !== message.id}
          onComposeMention={onComposeMention} initiallyExpanded={isThread && _index < (threadRootMessage ? 1 : 2)}
          foldsDiscussionHead={inPageMargin}
          inPageMargin={inPageMargin}
          onWriteAtBlock={unifiedDocumentFlow && message.messageId ? stableOnWriteAtBlock : undefined}
          onRerunCommand={unifiedDocumentFlow && message.messageId && isReplCommandBlock(message.body) ? stableOnRerunCommand : undefined}
          isWriteTarget={isWriteTarget}
          isJumpHighlighted={isJumpHighlighted}
          attachedWorkRow={attachedWorkRow}
          hideAuthorGutter={Boolean(options?.insideFold)}
          workingCursor={primaryWorkingCursor}
          extraActiveCursors={extraActiveCursors && extraActiveCursors.length > 0 ? extraActiveCursors : undefined}
          collaborativeSelections={blockSelections && blockSelections.length > 0 ? blockSelections : undefined}
          readingFocus={readingFocus}
          parkedCursors={parkedCursors}
          onCursorFlagClick={handleCursorFlagClick}
          turnContinued={continuedTurnFailures.has(message.id)}
          prReviewStates={prReviewStates}
          liveEditActive={Boolean(message.messageId && activeLiveEdit?.blockId === message.messageId)}
          liveEditCaret={message.messageId && activeLiveEdit?.blockId === message.messageId ? activeLiveEdit.caret : undefined}
          liveEditInitialBody={message.messageId && activeLiveEdit?.blockId === message.messageId ? activeLiveEdit.initialBodyOverride : undefined}
          liveEditBaselineBody={message.messageId && activeLiveEdit?.blockId === message.messageId ? activeLiveEdit.initialBaselineBody : undefined}
          liveEditSeed={message.messageId && activeLiveEdit?.blockId === message.messageId ? activeLiveEdit.seed : 0}
          liveEditCrdtConfig={message.messageId && activeLiveEdit?.blockId === message.messageId ? liveEditCrdtConfig : undefined}
          remoteEditDraft={remoteEditDraft && remoteEditPresentation ? { draft: remoteEditDraft, ...remoteEditPresentation } : undefined}
          onRequestLiveEdit={openLiveEditBlock}
          onCancelLiveEdit={closeLiveEditBlock}
          onMergeBlockWithPrevious={message.messageId && !inPageMargin ? (currentBody: string): boolean => {
            if (!message.own || message.recalledAt) return false;
            const prev = findAdjacentCoEditable(message.messageId!, "up");
            if (!prev?.messageId) return false;
            const trimmedCurrent = currentBody.trim();
            const merged = trimmedCurrent ? `${prev.body.trimEnd()}\n${currentBody}` : prev.body;
            if (trimmedCurrent) {
              void stableOnEdit(prev, merged, { notifyAgents: true, baseBody: prev.body });
            }
            stableOnRecall(message);
            openLiveEditBlock(prev.messageId, { kind: "end" }, merged, merged);
            return true;
          } : undefined}
          onNavigateAdjacentBlock={message.messageId && !inPageMargin ? (direction: "up" | "down", goalX: number): boolean => {
            const target = findAdjacentCoEditable(message.messageId!, direction);
            if (!target?.messageId) return false;
            openLiveEditBlock(target.messageId, {
              kind: "edge",
              edge: direction === "up" ? "bottom" : "top",
              goalX,
            });
            return true;
          } : undefined}
          reborningSender={reborningSenderKeys.size > 0
            && [message.senderInstanceId, message.senderMention, message.messageId, message.author].some((k) => Boolean(k) && reborningSenderKeys.has(k!))}
        />
        {isInsertingAtBlock && activeLiveInsert && message.messageId && (
          <div
            data-live-insert-slot={message.messageId}
            data-document-placement={activeLiveInsert.placement}
            className={cn(
              compactLayout ? "px-4 py-1.5" : cn(MESSAGE_ROW_CLASS_NAME, "py-1.5"),
            )}
          >
            <div className={MESSAGE_COLUMN_CLASS_NAME}>
              {activeLiveInsert.replyTarget && (
                <div className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span aria-hidden="true">↳</span>
                  <span className="truncate">
                    Replying to {activeLiveInsert.replyTarget.author}
                  </span>
                </div>
              )}
              {activeLiveInsert.showPlacementToggle && (
                <div className="mb-1 flex items-center gap-1 text-[11px] text-muted-foreground" role="group" aria-label="Block placement">
                  <button
                    type="button"
                    data-placement="under"
                    aria-pressed={activeLiveInsert.placement === "under"}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setActiveLiveInsert((current) => current ? { ...current, placement: "under" } : null)}
                    className={cn(
                      "rounded px-1.5 py-0.5 font-medium transition-colors",
                      activeLiveInsert.placement === "under"
                        ? "bg-foreground/10 text-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    Under block
                  </button>
                  <button
                    type="button"
                    data-placement="after"
                    aria-pressed={activeLiveInsert.placement === "after"}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setActiveLiveInsert((current) => current ? { ...current, placement: "after" } : null)}
                    className={cn(
                      "rounded px-1.5 py-0.5 font-medium transition-colors",
                      activeLiveInsert.placement === "after"
                        ? "bg-foreground/10 text-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    After block
                  </button>
                </div>
              )}
              <LiveBlockEditor
                key={activeLiveInsert.draftId}
                draftId={activeLiveInsert.draftId}
                mode="insert"
                afterBlockId={activeLiveInsert.placement === "after" ? activeLiveInsert.anchorBlockId : undefined}
                underBlockId={activeLiveInsert.placement === "under" ? activeLiveInsert.anchorBlockId : undefined}
                initialBody={activeLiveInsert.initialBody ?? ""}
                initialCaret={activeLiveInsert.initialBody ? { kind: "end" } : { kind: "start" }}
                ariaLabel={activeLiveInsert.placement === "under" ? "Write under block" : "Write after block"}
                placeholder={activeLiveInsert.placement === "under" ? "Write under this block, or @agent…" : "Write a paragraph, or @agent…"}
                completion={composeContext?.completion}
                mentionCandidates={composeContext?.mentionCandidates}
                onUploadFile={composeContext?.uploadInlineImage}
                onUploadImage={composeContext?.uploadInlineImage}
                onCommit={async (body, meta) => {
                  const committedId = await commitActiveInsert(activeLiveInsert, activeLiveInsert.anchorBlockId, body, meta);
                  if (meta.reason !== "pause" && meta.reason !== "keepup") {
                    closeLiveInsert();
                  }
                  return committedId;
                }}
                onPromotedToBlock={(blockId, handoff) => {
                  closeLiveInsert();
                  if (handoff.hadFocus) {
                    openLiveEditBlock(
                      blockId,
                      { kind: "offset", offset: handoff.caretOffset },
                      handoff.unsyncedBody,
                      handoff.unsyncedBody !== undefined ? handoff.committedBody : undefined,
                    );
                  }
                }}
                onCancel={closeLiveInsert}
                onMergeWithPrevious={(currentBody): boolean => {
                  if (currentBody.trim().length > 0) return false;
                  closeLiveInsert();
                  if (isCoEditableRow && message.messageId) {
                    openLiveEditBlock(message.messageId, { kind: "end" });
                  }
                  return true;
                }}
                onNavigateAdjacent={(direction, goalX): boolean => {
                  const target = direction === "up"
                    ? (isCoEditableRow ? message : findAdjacentCoEditable(message.messageId!, "up"))
                    : findAdjacentCoEditable(message.messageId!, "down");
                  if (!target?.messageId) return false;
                  closeLiveInsert();
                  openLiveEditBlock(target.messageId, {
                    kind: "edge",
                    edge: direction === "up" ? "bottom" : "top",
                    goalX,
                  });
                  return true;
                }}
              />
            </div>
          </div>
        )}
        {remoteInsertsAfter?.map((draft) => {
          const presented = resolveRemoteDraftPresentation(draft);
          return (
            <RemoteLiveInsertBlock
              key={`${draft.actor.id}:${draft.draftId}`}
              draft={draft}
              color={presented.color}
              label={presented.label}
              face={presented.face}
              compactLayout={compactLayout}
            />
          );
        })}
      </div>
      </div>
    );
  };

  const renderTimelineRow = (_index: number, message: TimelineItem) => {
    const fold = message.autoFold;
    if (!fold) return renderLeafTimelineRow(_index, message);
    const maxSeq = Math.max(
      0,
      ...fold.items.map((item) => (typeof item.sequence === "number" && Number.isFinite(item.sequence) ? item.sequence : 0)),
    );
    return (
      <div
        key={message.id}
        id={messageAnchorId(message)}
        {...{ [TIMELINE_ROW_ID_ATTRIBUTE]: message.id }}
        ref={handleTimelineRowMount}
        data-exposure-channel={message.channelId ?? channel?.id}
        data-exposure-sequence={maxSeq > 0 ? maxSeq : undefined}
      >
        <PrLifecycleFoldRow
          entry={fold}
          compactLayout={compactLayout || inPageMargin}
          onToggle={toggleAutoFoldGroup}
        />
      </div>
    );
  };

  const openingRowHeights = openingMeasure?.listKey === timelineListKey ? openingMeasure.rowHeights : undefined;
  const measuredRowHeights = openingRowHeights ? Array.from(openingRowHeights.values()) : [];
  const openingFallbackRowHeight = measuredRowHeights.length > 0
    ? measuredRowHeights.reduce((sum, h) => sum + h, 0) / measuredRowHeights.length : 64;

  const tailInList = Boolean(tailDraftHost && hasTimelineContent && timelineScrollRoot);
  const [parkedInEmpty, setParkedInEmpty] = useState(true);
  if (tailInList && parkedInEmpty) {
    setParkedInEmpty(false);
  }
  const keepListForTailHandover = Boolean(tailDraftHost && !tailInList && !parkedInEmpty && timelineScrollRoot);
  const heldOpeningForHandoverRef = useRef(false);
  if (tailInList) {
    heldOpeningForHandoverRef.current = tailMounted;
  }

  useLayoutEffect(() => {
    if (!tailDraftHost) {
      tailDraftHostRef.current?.remove();
      return;
    }
    if (!tailInList) {
      if (emptyTailSlotRef.current) adoptTimelineRowHost(emptyTailSlotRef.current, tailDraftHost);
      if (!parkedInEmpty) setParkedInEmpty(true);
      return;
    }
    if (!opening && virtuosoTailSlotRef.current) {
      adoptTimelineRowHost(virtuosoTailSlotRef.current, tailDraftHost);
    }
  }, [opening, parkedInEmpty, tailDraftHost, tailInList, timelineListKey]);

  const hasDesktopTailDraftFlow = desktopDocumentFlow || Boolean(effectiveTailSlot);
  const stableOnOpenTailDraft = useStableCallback(() => onOpenTailDraft?.());
  const stableOnAttachTailFiles = useStableCallback((files: readonly File[]) => {
    if (files.length > 0) onAttachTailFiles?.(files);
  });
  const tailAttachInputRef = useRef<HTMLInputElement | null>(null);
  const [tailAttachOwnerId] = useState(() => `tail-attach:${crypto.randomUUID()}`);
  const openTailMediaPicker = useStableCallback(() => {
    if (!onAttachTailFiles) return;
    if (getDesktopBridge()?.nativeAttachmentOpenPanel) {
      openNativeAttachmentPanel({
        multiple: true,
        origin: { ownerId: tailAttachOwnerId, draftRevision: 0, scope: channel?.id ?? null },
        deliver: (files) => {
          if (files && files.length > 0) stableOnAttachTailFiles(Array.from(files));
        },
      });
      return;
    }
    tailAttachInputRef.current?.click();
  });
  const stableOnFocusTailComposer = useStableCallback(() => {
    if (effectiveTailSlot) onFocusTailComposer?.();
  });
  const prevTailFollowRowCountRef = useRef<{ channelId: string | null; count: number; lastRowId?: string }>({
    channelId: channel?.id ?? null,
    count: rows.length,
    lastRowId: newestRowId,
  });
  useLayoutEffect(() => {
    const channelId = channel?.id ?? null;
    const prev = prevTailFollowRowCountRef.current;
    prevTailFollowRowCountRef.current = { channelId, count: rows.length, lastRowId: newestRowId };
    if (
      !timelineScrollRoot ||
      opening ||
      settling ||
      prev.channelId !== channelId ||
      rows.length <= prev.count ||
      !newestRowId ||
      newestRowId === prev.lastRowId ||
      !effectiveTailSlot
    ) {
      return;
    }
    const tailFocused = Boolean(
      typeof document !== "undefined" &&
      document.activeElement instanceof Element &&
      document.activeElement.closest('[data-testid="document-tail-slot"]'),
    );
    if (inlineEditingActiveRef.current) {
      return;
    }
    if (!wasNearBottomRef.current && !tailFocused) {
      return;
    }
    const pinTailInView = () => {
      const root = timelineScrollRef.current;
      if (!root) return;
      readingAnchor.setReadingMode(false);
      readingAnchor.release();
      if (rows.length > 0) {
        timelineVirtuosoRef.current?.scrollToIndex({ index: "LAST", align: "end" });
      }
      root.scrollTop = root.scrollHeight;
      scrollTimelineToBottom(root, messagesEndRef.current);
      root.querySelector<HTMLElement>('[data-testid="document-tail-slot"]')?.scrollIntoView({ block: "end" });
      root.scrollTop = root.scrollHeight;
      wasNearBottomRef.current = true;
    };
    pinTailInView();
    const frame = window.requestAnimationFrame(() => {
      pinTailInView();
      window.requestAnimationFrame(pinTailInView);
    });
    const timer = window.setTimeout(pinTailInView, 80);
    const timer2 = window.setTimeout(pinTailInView, 220);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.clearTimeout(timer2);
    };
  }, [channel?.id, effectiveTailSlot, messagesEndRef, newestRowId, opening, readingAnchor, rows.length, settling, timelineScrollRef, timelineScrollRoot]);

  const jumpToTailDraft = useStableCallback(() => {
    readingAnchor.setReadingMode(false);
    readingAnchor.release();
    wasNearBottomRef.current = true;
    const scrollRoot = timelineScrollRef.current;
    if (rows.length > 0) {
      timelineVirtuosoRef.current?.scrollToIndex({ index: "LAST", align: "end" });
    }
    if (scrollRoot) {
      scrollRoot.scrollTop = scrollRoot.scrollHeight;
      scrollTimelineToBottom(scrollRoot, messagesEndRef.current);
      stableOnScrollPositionChange(true, scrollRoot.scrollTop);
    }
    if (effectiveTailSlot) {
      stableOnFocusTailComposer();
    }
    if (typeof window !== "undefined") {
      const settleTailBottom = (withIndex: boolean) => {
        const currentRoot = timelineScrollRef.current;
        if (!currentRoot) return;
        readingAnchor.setReadingMode(false);
        readingAnchor.release();
        if (withIndex && rows.length > 0) {
          timelineVirtuosoRef.current?.scrollToIndex({ index: "LAST", align: "end" });
        }
        currentRoot.scrollTop = currentRoot.scrollHeight;
        scrollTimelineToBottom(currentRoot, messagesEndRef.current);
        if (effectiveTailSlot) {
          currentRoot.querySelector<HTMLElement>('[data-testid="document-tail-slot"]')?.scrollIntoView({ block: "end" });
          currentRoot.scrollTop = currentRoot.scrollHeight;
        }
        wasNearBottomRef.current = true;
        stableOnScrollPositionChange(true, currentRoot.scrollTop);
        stableOnFocusTailComposer();
      };
      window.requestAnimationFrame(() => {
        settleTailBottom(true);
        window.requestAnimationFrame(() => {
          settleTailBottom(false);
          window.setTimeout(() => settleTailBottom(false), 80);
          window.setTimeout(() => settleTailBottom(false), 200);
        });
      });
    }
  });

  useEffect(() => {
    if (!hasDesktopTailDraftFlow || typeof window === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== "End" || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable='true'], [role='textbox'], [role='dialog']")) return;
      event.preventDefault();
      jumpToTailDraft();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasDesktopTailDraftFlow, jumpToTailDraft]);

  const [tailDraftBelowViewport, setTailDraftBelowViewport] = useState(false);
  useEffect(() => {
    const anchor = tailDraftHost ?? messagesEndRef.current;
    if (!hasDesktopTailDraftFlow || !anchor || !timelineScrollRoot || opening || settling) {
      setTailDraftBelowViewport(false);
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const distanceFromBottom = timelineScrollRoot.scrollHeight - timelineScrollRoot.scrollTop - timelineScrollRoot.clientHeight;
      if (distanceFromBottom <= 120 || isTimelineNearBottom(timelineScrollRoot)) {
        setTailDraftBelowViewport(false);
        return;
      }
      const rootRect = timelineScrollRoot.getBoundingClientRect();
      const tailRect = anchor.getBoundingClientRect();
      setTailDraftBelowViewport(tailRect.top >= rootRect.bottom - 8);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    timelineScrollRoot.addEventListener("scroll", schedule, { passive: true });
    const resize = new ResizeObserver(schedule);
    resize.observe(timelineScrollRoot);
    resize.observe(anchor);
    return () => {
      cancelAnimationFrame(frame);
      timelineScrollRoot.removeEventListener("scroll", schedule);
      resize.disconnect();
    };
  }, [hasDesktopTailDraftFlow, messagesEndRef, opening, rows.length, settling, tailDraftHost, timelineScrollRoot]);

  const openingFooterMinHeight = opening && !tailHandedOver && tailDraftHost && openingMeasure?.listKey === timelineListKey
    ? openingMeasure.footerHeight
    : undefined;
  const attachOpeningTailSlot = useCallback((slot: HTMLDivElement | null) => {
    openingTailSlotRef.current = slot;
    if (slot && tailDraftHost && openingRef.current && !tailHandedOverRef.current) {
      adoptTimelineRowHost(slot, tailDraftHost);
    }
  }, [tailDraftHost]);
  const attachVirtuosoTailSlot = useCallback((slot: HTMLDivElement | null) => {
    virtuosoTailSlotRef.current = slot;
    if (slot && tailDraftHost && !openingRef.current) {
      adoptTimelineRowHost(slot, tailDraftHost);
    }
  }, [tailDraftHost]);

  useEffect(() => {
    if (!timelineEditBridgeRef) return;
    timelineEditBridgeRef.current = {
      openBlockEdit: (
        blockId: string,
        caret: LiveBlockCaretTarget,
        initialBodyOverride?: string,
        initialBaselineBody?: string,
      ) => {
        openLiveEditBlock(blockId, caret, initialBodyOverride, initialBaselineBody);
      },
      closeInlineDrafts: () => {
        setActiveLiveEdit(null);
        setActiveLiveInsert(null);
      },
      focusLastCoEditable: (caret: LiveBlockCaretTarget) => {
        for (let i = rows.length - 1; i >= 0; i -= 1) {
          const candidate = rows[i]!;
          if (
            !candidate.autoFold
            && !candidate.connectorCalls?.length
            && !candidate.recalledAt
            && !candidate.isEvent
            && !candidate.githubSlip
            && !candidate.writing
            && !liveWorkOf(candidate.metadata)
            && timelineItemActivity(candidate)?.kind !== "work"
            && candidate.senderKind !== "system"
            && candidate.senderKind !== "app"
            && candidate.messageId
            && !parseGoalCommandStatement(candidate.body)
          ) {
            openLiveEditBlock(candidate.messageId, caret);
            return true;
          }
        }
        return false;
      },
    };
    return () => {
      timelineEditBridgeRef.current = null;
    };
  }, [openLiveEditBlock, rows, timelineEditBridgeRef]);

  const showDesktopTailTrigger = Boolean(desktopDocumentFlow && !effectiveTailSlot && !activeLiveInsert && onOpenTailDraft && channel && isJoined);
  const showDesktopTailRefocusSpacer = Boolean(desktopDocumentFlow && effectiveTailSlot && !activeLiveInsert && onOpenTailDraft && channel && isJoined);
  const showUnjoinedTailNotice = Boolean(desktopDocumentFlow && channel && !isJoined);
  const quietTailCueVisibleOnAll = compactLayout || inPageMargin;
  const openOrFocusTailDraft = useStableCallback(() => {
    if (!desktopDocumentFlow || !onOpenTailDraft || !channel || !isJoined) return;
    if (hasNonEmptyDocumentSelection()) return;
    if (effectiveTailSlot) {
      const editor = timelineScrollRoot?.querySelector<HTMLElement & {
        composerField?: { focus: () => void; value: string; setSelectionRange: (start: number, end: number) => void };
      }>('[data-testid="document-tail-slot"] [data-live-block-editor]');
      if (editor) {
        editor.focus();
        const field = editor.composerField;
        if (field) {
          const end = field.value.length;
          field.setSelectionRange(end, end);
        }
        return;
      }
    }
    stableOnOpenTailDraft();
  });
  const handleTimelineCanvasClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!desktopDocumentFlow || !onOpenTailDraft || !channel || !isJoined) return;
    if (event.button !== 0 || hasNonEmptyDocumentSelection()) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (
      target.closest(
        ".app-message-row, [data-live-block-editor-wrap], [data-testid='document-tail-trigger'], [data-testid='message-selection-menu'], [data-testid='block-context-menu'], a, button, input, textarea, select, [role='button'], [role='link'], [role='menu'], [role='listbox'], [role='dialog']",
      )
    ) {
      return;
    }
    openOrFocusTailDraft();
  };
  const tailTriggerElement = useMemo(() => (
    showDesktopTailTrigger ? (
      <div
        data-testid="document-tail-trigger"
        role="button"
        tabIndex={0}
        aria-label="Write in document"
        onClick={() => {
          openOrFocusTailDraft();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            openOrFocusTailDraft();
          }
        }}
        className={cn(DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME, "cursor-text outline-none")}
      >
        <div
          className={cn(
            !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
            compactLayout ? "px-4 pt-2" : "px-[var(--mobile-content-inset,1.75rem)] pt-3 md:px-[var(--app-doc-inset,1.25rem)]",
            "flex items-center justify-between gap-2",
          )}
        >
          <span
            className={cn(
              "block min-w-0 flex-1 text-[15px] leading-[1.68] text-muted-foreground/45 select-none",
              !quietTailCueVisibleOnAll && "hidden [@media(hover:none)]:block",
            )}
          >
            Write, or @agent…
          </span>
          {onAttachTailFiles && (
            <>
              <input
                ref={tailAttachInputRef}
                type="file"
                multiple
                className="hidden"
                data-testid="document-tail-file-input"
                onClick={(event) => event.stopPropagation()}
                onChange={(event) => {
                  const picked = event.currentTarget.files ? Array.from(event.currentTarget.files) : [];
                  event.currentTarget.value = "";
                  if (picked.length > 0) stableOnAttachTailFiles(picked);
                }}
              />
              <button
                type="button"
                aria-label="Attach photo or video"
                title="Attach photo, video, or file"
                data-testid="document-tail-attach"
                onClick={(event) => {
                  event.stopPropagation();
                  openTailMediaPicker();
                }}
                className={cn(
                  "inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground/75 transition-colors hover:bg-muted hover:text-foreground",
                  !quietTailCueVisibleOnAll && "hidden [@media(hover:none)]:inline-flex",
                )}
              >
                <ImagePlus className="size-4" aria-hidden="true" />
                <span>Photo / Video</span>
              </button>
            </>
          )}
        </div>
      </div>
    ) : showDesktopTailRefocusSpacer ? (
      <div
        aria-hidden="true"
        onClick={() => openOrFocusTailDraft()}
        className={cn(DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME, "cursor-text")}
      />
    ) : null
  ), [compactLayout, inPageMargin, onAttachTailFiles, openOrFocusTailDraft, openTailMediaPicker, quietTailCueVisibleOnAll, showDesktopTailRefocusSpacer, showDesktopTailTrigger, stableOnAttachTailFiles]);
  const virtuosoContext = useMemo(() => ({
    header: opening
      ? openingComplete
        ? <div style={{ height: openingMeasure?.listKey === timelineListKey ? openingMeasure.headerHeight : 0 }} />
        : <div className="invisible">{timelineHeader}</div>
      : timelineHeader,
    footer: (
      <div
        ref={messagesEndRef}
        className={timelineFooterClassName}
        style={openingFooterMinHeight !== undefined ? { minHeight: openingFooterMinHeight } : undefined}
      >
        <div ref={attachVirtuosoTailSlot} />
        {remoteInsertDraftsMap.get(TAIL_INSERT_ANCHOR_KEY)?.map((draft) => {
          const presented = resolveRemoteDraftPresentation(draft);
          return (
            <div key={`${draft.actor.id}:${draft.draftId}`} className={cn(!compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME)}>
              <RemoteLiveInsertBlock
                draft={draft}
                color={presented.color}
                label={presented.label}
                face={presented.face}
                compactLayout={compactLayout}
              />
            </div>
          );
        })}
        {tailTriggerElement}
        {showUnjoinedTailNotice && (
          <div
            className={cn(
              !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
              compactLayout ? "px-4 py-3" : "px-[var(--mobile-content-inset,1.75rem)] py-3 md:px-[var(--app-doc-inset,1.25rem)]",
              "text-sm text-muted-foreground/70",
            )}
          >
            Join this channel to write.
          </div>
        )}
        <TimelineHeightProbe />
      </div>
    ),
  }), [
    opening, openingComplete, openingMeasure, timelineListKey, timelineHeader, messagesEndRef,
    timelineFooterClassName, openingFooterMinHeight, attachVirtuosoTailSlot,
    tailTriggerElement, showUnjoinedTailNotice, remoteInsertDraftsMap, resolveRemoteDraftPresentation, compactLayout, inPageMargin,
  ]);

  const computeTimelineItemKey = useCallback((_index: number, message: TimelineItem) => message.id, []);
  const renderVirtuosoItem = (index: number, message: TimelineItem) => {
    const host = openingHosts.get(message.id);
    if (opening && (host || !settling)) return <div style={{ height: openingRowHeights?.get(message.id) ?? openingFallbackRowHeight }} />;
    return host ? <TimelineRowSlot host={host} /> : renderTimelineRow(index, message);
  };

  const bottomDockReserveStyle: CSSProperties | undefined = !inPageMargin
    ? {
        paddingBottom: hasWorkDock
          ? "var(--app-channel-bottom-dock-clearance, calc(7.5rem + var(--app-safe-area-bottom, 0px)))"
          : "var(--mobile-bottom-safe, var(--app-safe-area-bottom, 0px))",
      }
    : undefined;

  return (
    <PageReferenceScopeProvider scope={pageReferenceScope}>
      <AnsweredQuestionnairesProvider timeline={timeline}>
        <MentionReadChannelScopeProvider scope={mentionReadScope}>
          <CitingConversationContext.Provider value={citingConversation}>
            <CursorMotionScopeProvider scopeKey={channel?.id ?? null}>
            <div
              data-timeline-frame
              data-desktop-tail-flow={hasDesktopTailDraftFlow ? "true" : undefined}
              style={bottomDockReserveStyle}
              className="app-message-timeline-frame @container/doc-surface relative flex min-h-0 flex-1 flex-col bg-card"
            >
              {!inPageMargin && (
                <div
                  data-timeline-top-slot
                  className={cn(
                    "z-20 flex shrink-0 items-center justify-between gap-2 bg-card px-[var(--mobile-content-inset,1.75rem)] py-1.5 empty:hidden md:px-[var(--app-doc-inset,1.25rem)]",
                    !compactLayout && DOCUMENT_COLUMN_CLASS_NAME,
                  )}
                >
                  <WorkingCursorEdgeCounter
                    direction="above"
                    blockIds={cursorPartition.aboveBlockIds}
                    items={aboveOffscreenItems}
                    onJump={stableOnJumpToMessage}
                  />
                </div>
              )}
              <div
                ref={setTimelineScrollRoot}
                data-document-tail-flow={hasDesktopTailDraftFlow ? "true" : undefined}
                onClick={handleTimelineCanvasClick}
                onTouchStart={handleTimelineScrollGesture}
                onTouchMove={handleTimelineScrollStart}
                onWheel={() => { handleTimelineScrollGesture(); handleTimelineScrollStart(); }}
                onScroll={(event) => {
                  const scrollTop = event.currentTarget.scrollTop;
                  const nearBottom = isTimelineNearBottom(event.currentTarget);
                  wasNearBottomRef.current = nearBottom;
                  readingAnchor.setReadingMode(!opening && !settling && !nearBottom);
                  stableOnScrollPositionChange(nearBottom, scrollTop);
                  if (scrollTop <= 240) requestOlderHistoryIfEligible();
                }}
                style={compactLayout ? ({ "--app-message-avatar-size": "2rem" } as CSSProperties) : undefined}
                className={cn(
                  "app-message-timeline min-h-0 flex-1 overflow-y-auto bg-card [overflow-anchor:none]",
                  hasWorkDock && "app-message-timeline-work-dock-offset",
                  compactLayout && "pt-2 [&_.rich-message]:text-[14px] [&_.rich-message]:leading-[1.68] [&_.app-message-meta_.app-shared-chip]:!bg-transparent [&_.app-message-meta_.app-shared-chip]:!px-1 [&_.app-message-meta_.app-shared-chip]:!text-[11px] [&_.app-message-meta_.app-shared-chip]:!shadow-none",
                  settling && "[&_[data-testid=virtuoso-item-list]]:invisible",
                )}
              >
                {loading && !hasTimelineContent && (
                  <MessageTimelineSkeleton
                    messageCount={channel?.messageCount}
                    compactLayout={compactLayout}
                    reserveDesktopTail={showDesktopTailTrigger}
                  />
                )}
                {!loading && !hasChannels && (
                  <EmptyConversation title="No conversations yet" body="Start one with New conversation, then mention an agent in it." />
                )}
                {!loading && hasChannels && !channel && (
                  <EmptyConversation title="No conversation open" body="Pick one from the list, or start a new one." />
                )}
                {!loading && hasChannels && channel && !hasTimelineContent && (
                  <div>
                    {mobileHeaderSlot && <div className="-mt-2 md:hidden">{mobileHeaderSlot}</div>}
                    <EmptyConversation title={`#${channelTitle(channel)}`} body={error || "No messages yet."} nothingSaid={!error} />
                    {tailTriggerElement}
                    {showUnjoinedTailNotice && (
                      <div
                        className={cn(
                          !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
                          compactLayout ? "px-4 py-3" : "px-[var(--mobile-content-inset,1.75rem)] py-3 md:px-[var(--app-doc-inset,1.25rem)]",
                          "text-sm text-muted-foreground/70",
                        )}
                      >
                        Join this channel to write.
                      </div>
                    )}
                  </div>
                )}
                {tailDraftHost && (
                  <section ref={emptyTailSlotRef} data-tail-empty-slot="" />
                )}
                {(tailMounted || (keepListForTailHandover && heldOpeningForHandoverRef.current)) && timelineScrollRoot && (
                  <TimelineOpeningTail
                    key={`opening:${timelineListKey}`} scrollRoot={timelineScrollRoot} complete={openingComplete}
                    header={timelineHeader}
                    footer={
                      tailDraftHost || showDesktopTailTrigger || showDesktopTailRefocusSpacer ? (
                        <>
                          {tailDraftHost ? <div ref={attachOpeningTailSlot} /> : null}
                          {(showDesktopTailTrigger || showDesktopTailRefocusSpacer) ? (
                            <div aria-hidden="true" className={DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME} />
                          ) : null}
                        </>
                      ) : undefined
                    }
                    footerClassName={timelineFooterClassName}
                    onMeasured={handleOpeningMeasured} onListLanded={handleOpeningListLanded} onSettled={handleOpeningSettled}
                  >
                    {openingRows.map((message) => {
                      const host = openingHosts.get(message.id);
                      return host && <TimelineRowSlot key={message.id} host={host} {...{ [TIMELINE_OPENING_ROW_ATTRIBUTE]: message.id }} />;
                    })}
                  </TimelineOpeningTail>
                )}
                {openingHosts.size > 0 && rows.map((message, index) => {
                  const host = openingHosts.get(message.id);
                  return host ? createPortal(renderTimelineRow(nextTimelineFirstItemIndex + index, message), host, message.id) : null;
                })}
                {tailDraftHost && effectiveTailSlot ? createPortal(effectiveTailSlot, tailDraftHost, "document-tail-slot") : null}
                {(hasTimelineContent || keepListForTailHandover) && timelineScrollRoot && (
                  <Virtuoso
                    key={timelineListKey} ref={timelineVirtuosoRef} customScrollParent={timelineScrollRoot}
                    skipAnimationFrameInResizeObserver data={rows} firstItemIndex={nextTimelineFirstItemIndex}
                    initialTopMostItemIndex={{ index: "LAST", align: "end" }}
                    increaseViewportBy={compactLayout || timelineScrollRoot.clientWidth < 768 ? { top: 320, bottom: 240 } : TIMELINE_VIRTUAL_VIEWPORT_PRELOAD_PX}
                    minOverscanItemCount={TIMELINE_VIRTUAL_MIN_OVERSCAN_ITEMS} atTopThreshold={240}
                    atTopStateChange={handleTimelineAtTopStateChange} computeItemKey={computeTimelineItemKey}
                    itemSize={exactTimelineRowHeight} itemsRendered={handleTimelineItemsRendered}
                    components={TIMELINE_VIRTUOSO_COMPONENTS} context={virtuosoContext} itemContent={renderVirtuosoItem}
                  />
                )}
                {(onQuotePassage || onDiscussPassage) && (
                  <MessagePassageActions rootRef={timelineScrollRef} quote={Boolean(onQuotePassage)} discuss={Boolean(onDiscussPassage)}
                    onAction={(action, messageId, quote) => {
                      const message = timeline.find((i) => i.messageId === messageId);
                      if (message) (action === "quote" ? onQuotePassage : onDiscussPassage)?.(message, quote);
                    }} />
                )}
              </div>
              {!inPageMargin && (belowOffscreenItems.length > 0 || cursorPartition.belowBlockIds.length > 0 || tailDraftBelowViewport) && (
                <nav
                  aria-label="Below view"
                  data-timeline-bottom-slot
                  className={cn(
                    "z-20 flex shrink-0 items-center justify-end gap-2 bg-card px-[var(--mobile-content-inset,1.75rem)] py-1 md:px-[var(--app-doc-inset,1.25rem)]",
                    !compactLayout && DOCUMENT_COLUMN_CLASS_NAME,
                  )}
                >
                  {(belowOffscreenItems.length > 0 || cursorPartition.belowBlockIds.length > 0) && (
                    <WorkingCursorEdgeCounter
                      direction="below"
                      blockIds={cursorPartition.belowBlockIds}
                      items={belowOffscreenItems}
                      onJump={stableOnJumpToMessage}
                    />
                  )}
                  {tailDraftBelowViewport && <DocumentJumpToTail onClick={jumpToTailDraft} />}
                </nav>
              )}
              {openCursorPopover && (
                <CursorInstancePopover
                  channelId={channel?.id}
                  point={openCursorPopover.point}
                  details={openCursorPopover.details}
                  onClose={closeCursorPopover}
                  onOpenTrace={() => {
                    const inst = cursorDirectory.instances.get(openCursorPopover.details.instanceId);
                    stableOnOpenAgentTrace({
                      id: openCursorPopover.details.instanceId,
                      instanceId: openCursorPopover.details.instanceId,
                      instanceIds: [openCursorPopover.details.instanceId],
                      exactInstanceIds: [openCursorPopover.details.instanceId],
                      instanceScoped: true,
                      channelId: channel?.id,
                      name: openCursorPopover.details.name,
                      status: inst?.status,
                      goal: inst?.goal,
                      face: openCursorPopover.details.face,
                    });
                  }}
                  onMention={onComposeMention ? () => onComposeMention(`@${openCursorPopover.details.name}`) : undefined}
                  onInterrupt={onRunChannelCommand ? () => void onRunChannelCommand(`@${openCursorPopover.details.name}:interrupt`) : undefined}
                  onHandoff={onComposeMention ? () => onComposeMention(`@${openCursorPopover.details.name}:handoff:@`) : undefined}
                />
              )}
            </div>
            </CursorMotionScopeProvider>
          </CitingConversationContext.Provider>
        </MentionReadChannelScopeProvider>
      </AnsweredQuestionnairesProvider>
    </PageReferenceScopeProvider>
  );
});

interface ReadingFocusDescriptor {
  readonly actorId: string;
  readonly actorName: string;
  readonly color: string;
  readonly since: number;
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
}

function useTransientReadingSelection(
  focus: ReadingFocusDescriptor | undefined,
  span: { readonly start: number; readonly end: number } | undefined,
): CollaborativeSelectionRange | undefined {
  const triggerKey = focus ? `${focus.actorId}:${focus.since}` : null;
  const [dwellState, setDwellState] = useState<{
    readonly key: string;
    readonly phase: "visible" | "fading" | "expired";
  } | null>(null);

  useEffect(() => {
    if (!triggerKey) return;
    const reducedMotion = typeof window !== "undefined"
      && typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startedAt = Date.now();
    const fadeDelay = Math.max(0, READING_SELECTION_DURATION_MS - READING_SELECTION_FADE_MS);
    const fadeTimer = reducedMotion
      ? null
      : window.setTimeout(() => {
          setDwellState({
            key: triggerKey,
            phase: resolveReadingSelectionPhase(Math.max(fadeDelay, Date.now() - startedAt), { reducedMotion }),
          });
        }, fadeDelay);
    const expireTimer = window.setTimeout(() => {
      setDwellState({
        key: triggerKey,
        phase: resolveReadingSelectionPhase(READING_SELECTION_DURATION_MS, { reducedMotion }),
      });
    }, READING_SELECTION_DURATION_MS);
    return () => {
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
      window.clearTimeout(expireTimer);
    };
  }, [triggerKey]);

  return useMemo<CollaborativeSelectionRange | undefined>(() => {
    if (!focus || !triggerKey || !span) return undefined;
    const phase = dwellState?.key === triggerKey ? dwellState.phase : "visible";
    if (phase === "expired") return undefined;
    return {
      start: span.start,
      end: span.end,
      color: focus.color,
      actorId: focus.actorId,
      actorKind: "agent",
      label: focus.actorName,
      kind: "reading",
      ...(phase === "fading" ? { fading: true } : {}),
    };
  }, [dwellState, focus, span, triggerKey]);
}

const MessageRow = memo(function MessageRow({
  message,
  agentLaunches,
  pageEdits,
  agentStops = NO_STOPS,
  stopReceiptsLoaded = false,
  invocationRejections,
  continuationInvocations,
  messageTargetEvidence,
  invocationTargets,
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
  inPageMargin = false,
  compactLayout = false,
  onWriteAtBlock,
  onRerunCommand,
  isWriteTarget = false,
  isJumpHighlighted = false,
  attachedWorkRow = false,
  hideAuthorGutter = false,
  workingCursor,
  extraActiveCursors,
  collaborativeSelections,
  readingFocus,
  parkedCursors,
  onCursorFlagClick,
  onHandleApprovalInSidePanel,
  turnContinued = false,
  prReviewStates,
  liveEditActive = false,
  liveEditCaret,
  liveEditInitialBody,
  liveEditBaselineBody,
  liveEditSeed = 0,
  liveEditCrdtConfig,
  remoteEditDraft,
  onRequestLiveEdit,
  onCancelLiveEdit,
  onMergeBlockWithPrevious,
  onNavigateAdjacentBlock,
  currentUserIdentityId,
  channel,
  token,
  mediaStore,
  isJoined,
  onReact,
  onEdit,
  onRecall,
  onUndoBlock,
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
  pageEdits?: readonly PageMessageEdit[];
  agentStops?: readonly SerializedAgentStop[];
  stopReceiptsLoaded?: boolean;
  invocationRejections?: readonly SerializedAgentInvocationRejection[];
  continuationInvocations?: readonly SerializedAgentContinuation[];
  messageTargetEvidence?: { executions: NonNullable<AgentInvocationQueryPage["executions"]> };
  invocationTargets?: AgentInvocationQueryPage["targets"];
  launchStatusUnavailable?: boolean;
  onRetryAgentLaunch: (launch: SerializedAgentLaunch) => Promise<void>;
  onLaunchAnyway?: (messageId: string, body: string, sourceMention: string) => Promise<void>;
  onRunCommand?: (body: string) => Promise<void>;
  onResendRefusedSummon?: (sourceMessageId: string, sourceMention: string) => Promise<boolean>;
  ownsRefusedSummon?: (sourceMessageId: string) => boolean;
  askOffered?: boolean;
  askCatalogReady?: boolean;
  askHasRegistrations?: boolean;
  onAskAgent?: (messageId: string, body: string, harness: string) => Promise<void>;
  launchWindow?: InteractionDecisionWindow;
  launchOptions?: readonly InteractionLaunchOption[];
  onLaunchChoice?: (messageId: string, body: string, harness: string | null) => Promise<void>;
  followed?: boolean;
  onComposeMention?: (mention: string) => void;
  contextOnly?: boolean;
  initiallyExpanded?: boolean;
  foldsDiscussionHead?: boolean;
  inPageMargin?: boolean;
  compactLayout?: boolean;
  onWriteAtBlock?: (message: TimelineItem) => void;
  onRerunCommand?: (message: TimelineItem) => void;
  isWriteTarget?: boolean;
  isJumpHighlighted?: boolean;
  attachedWorkRow?: boolean;
  hideAuthorGutter?: boolean;
  workingCursor?: InlineRowCursorDescriptor;
  extraActiveCursors?: readonly InlineRowCursorDescriptor[];
  collaborativeSelections?: readonly CollaborativeSelectionRange[];
  readingFocus?: ReadingFocusDescriptor;
  parkedCursors?: readonly InlineRowCursorDescriptor[];
  onCursorFlagClick?: (
    actor: CursorFlagClickActor,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void;
  onHandleApprovalInSidePanel?: (messageId?: string) => void;
  turnContinued?: boolean;
  prReviewStates?: ReadonlyMap<string, PrReviewState>;
  liveEditActive?: boolean;
  liveEditCaret?: LiveBlockCaretTarget;
  liveEditInitialBody?: string;
  liveEditBaselineBody?: string;
  liveEditSeed?: number;
  liveEditCrdtConfig?: LiveBlockCrdtSessionConfig;
  remoteEditDraft?: {
    readonly draft: LiveBlockDraftRecord;
    readonly color: string;
    readonly label: string;
    readonly face: FaceOf;
  };
  onRequestLiveEdit?: (blockId: string, caret?: LiveBlockCaretTarget, initialBodyOverride?: string) => void;
  onCancelLiveEdit?: (blockId?: string) => void;
  onMergeBlockWithPrevious?: (currentBody: string) => boolean;
  onNavigateAdjacentBlock?: (direction: "up" | "down", goalX: number) => boolean;
  onOpenHumanProfile: (userId: string) => void;
} & MessageRowProps) {
  const rowScopeRef = useMountScope("visit", "message-row");
  const composeContext = useContext(DocumentComposeContext);
  const viewerUserId = currentUserIdentityId.replace(/^user:/, "");

  // A reply watched while it was written stays open once its message stands here, so it does not fold under its reader.
  const [expanded, setExpanded] = useState(initiallyExpanded || Boolean(message.writing));
  const [copied, setCopied] = useState(false);
  const [copiedAttachmentId, setCopiedAttachmentId] = useState<string | null>(null);
  const [failedAttachmentCopyId, setFailedAttachmentCopyId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<BlockContextMenuPoint | null>(null);
  const closeContextMenu = useCallback(() => setContextMenu(null), []);
  const [openAttachment, setOpenAttachment] = useState<ChannelAttachment | null>(null);
  const [, setAttachmentMediaRevision] = useState(0);
  const [rebornControlVisible, setRebornControlVisible] = useState(false);
  const [rebornSenderArmed, setRebornSenderArmed] = useState(false);
  const [rebornToolbarPosition, setRebornToolbarPosition] = useState<CSSProperties>({ left: 0, top: 0 });
  const [crdtCommittedBody, setCrdtCommittedBody] = useState<{ base: string; body: string } | null>(null);

  const imageAttachments = useMemo(
    () => (message.attachments ?? []).filter((a) => presentationAttachmentKind(a) === "image"),
    [message.attachments],
  );
  useSystemBackHandler(Boolean(openAttachment), () => {
    setOpenAttachment(null);
    return true;
  });

  const attachmentMediaMountedRef = useRef(true);
  const actionsRef = useRef<HTMLDivElement | null>(null);
  const attachmentGridRef = useRef<HTMLDivElement | null>(null);
  const messageAvatarRef = useRef<HTMLDivElement | null>(null);
  const rebornToolbarRef = useRef<HTMLDivElement | null>(null);
  const cancelAvatarLongPressRef = useRef<(() => void) | null>(null);
  const avatarLongPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const avatarLongPressTriggeredRef = useRef(false);
  const cancelRebornHoverRef = useRef<(() => void) | null>(null);
  const rebornHoveringRef = useRef(false);

  const senderStatus = useMessageSenderStatus({
    channelId: message.channelId,
    instanceId: message.senderKind === "agent" ? message.senderInstanceId : undefined,
    senderId: message.linkOrigin?.kind === "reply" ? undefined : message.senderId,
    name: message.author,
  });
  const canRebornSender = canRebornMessageSender(message, senderStatus);
  const humanSenderUserId = message.senderKind === "user" && message.senderId ? message.senderId.replace(/^user:/, "") : null;

  // A reply still being written has no words of its own: this row alone reads them as they come, and lets a
  // frame that arrives while it is busy drawing the last one wait.
  const writing = Boolean(message.writing);
  // A work row: an Agent at work that is not writing a reply yet.
  const liveWork = writing ? liveWorkOf(message.metadata) : undefined;
  // A row for work in progress is a presence mark: who, and what they are doing now. Who owns the Instance,
  // its machine, model and effort do not change while it works, so they wait behind its name.
  const [liveIdentityOpen, setLiveIdentityOpen] = useState(false);
  const identityShown = !writing || liveIdentityOpen;
  // A reply being written is announced inline by its collaborative caret + ink wash (no duplicate "Writing" header line).
  const liveMark = null;
  // Its words come out at an even pace rather than in the bursts they arrive in (smooth-stream-text.ts).
  const liveStream = useSmoothStreamState(useLiveReplyText(writing ? message.messageId : undefined));
  const writingBody = liveStream.text;
  const liveBlockEdit = useLiveBlockEdit(!writing && !liveEditActive ? message.messageId : undefined);
  const liveEditStream = useSmoothStreamState(liveBlockEdit?.text);
  const liveEditDisplayedBody = liveBlockEdit && liveEditStream.text !== undefined
    ? (liveBlockEdit.mode === "append" && message.body
        ? `${message.body}\n\n${liveEditStream.text}`
        : liveEditStream.text)
    : undefined;
  const optimisticCrdtBody = crdtCommittedBody && crdtCommittedBody.base === message.body
    ? crdtCommittedBody.body
    : undefined;
  const messageBody = writing
    ? writingBody ?? ""
    : (!liveEditActive && remoteEditDraft
        ? remoteEditDraft.draft.body
        : (liveEditDisplayedBody ?? optimisticCrdtBody ?? message.body));
  const answerFrom = message.senderKind === "system" ? message.metadata?.nornAnswerFrom : undefined;
  const displayBody = normalizeMessageBodyForDisplay(
    foldsDiscussionHead ? foldedDiscussionBody(messageBody)
      : typeof answerFrom === "number" && answerFrom > 0 ? messageBody.slice(0, answerFrom) : messageBody,
    message.senderKind,
  );
  const nonOperationalRanges = useMemo(() => (/[@＠]/u.test(displayBody) ? nonOperationalMentionRanges(displayBody) : []), [displayBody]);
  const markdownComponents = useMemo(() => createMessageMarkdownComponents(onOpenInternalAppLink), [onOpenInternalAppLink]);
  const connectorInvocation = useMemo(() => (contextOnly || message.editedAt ? undefined : parseConnectorInvocation(displayBody)),
    [contextOnly, message.editedAt, displayBody]);
  const controlInvocations = useMemo(() => (contextOnly || message.editedAt ? [] : parseAgentControlInvocations(displayBody)),
    [contextOnly, message.editedAt, displayBody]);

  const nornDelivery = useMemo(() => {
    if (contextOnly || message.editedAt || !message.messageId || typeof answerFrom !== "number" || answerFrom <= 0) return;
    const address = displayBody.split("\n", 1)[0]!;
    if (existingInstanceMentionScanner().exec(address)?.[0] !== address) return;
    const [ref] = requestReferenceSpans(displayBody);
    if (ref) return { address, ref: ref.requestRef, messageId: message.messageId,
      target: invocationTargets?.find(target => target.sourceMention === address) };
  }, [answerFrom, contextOnly, displayBody, invocationTargets, message.editedAt, message.messageId]);

  const mentionReadMessageScope = useMemo<MentionReadMessageScope>(() => ({
    nornDelivery,
    launches: contextOnly || message.editedAt ? [] : agentLaunches,
    ...(contextOnly || message.editedAt ? {} : { stops: agentStops, stopReceiptsLoaded }),
    rejections: contextOnly ? [] : invocationRejections,
    ...(controlInvocations.length ? { controls: controlInvocations } : {}),
    ...(!contextOnly && message.commandNotices ? { notices: message.commandNotices } : {}),
    ...(!contextOnly && !message.editedAt && message.interruptedInstances?.length ? { interrupts: message.interruptedInstances } : {}),
    continuations: contextOnly || message.editedAt ? [] : continuationInvocations,
    executions: contextOnly || message.editedAt ? [] : messageTargetEvidence?.executions,
    sourceBody: displayBody, nonOperationalRanges, launchStatusUnavailable, onRetryLaunch: onRetryAgentLaunch,
    ...(!contextOnly && message.own && message.messageId && onLaunchAnyway
      ? { onLaunchAnyway: (m: string) => onLaunchAnyway(message.messageId!, message.body, m) } : {}),
    ...(!contextOnly && message.own && onRunCommand ? { onRunCommand } : {}),
    ...(!contextOnly && !message.editedAt ? { sentAt: message.sentAt } : {}),
    ...(message.sequence ? { sequence: message.sequence } : {}),
    ...(message.mentionReadStatuses?.length ? { statuses: message.mentionReadStatuses } : {}),
  }), [
    message.mentionReadStatuses, message.sequence, agentLaunches, agentStops, stopReceiptsLoaded, invocationRejections,
    controlInvocations, message.commandNotices, message.interruptedInstances, continuationInvocations, messageTargetEvidence,
    launchStatusUnavailable, onRetryAgentLaunch, onLaunchAnyway, onRunCommand, contextOnly, displayBody, nonOperationalRanges, nornDelivery,
    message.editedAt, message.own, message.messageId, message.body, message.sentAt,
  ]);

  const privateEventOwner = message.senderKind === "app" && message.provenance !== "system_fact"
    && typeof message.metadata?.xmatrixPrivateConnectorResultOwner === "string";
  const eventCard = useMemo(() => {
    if (message.senderKind !== "app") return undefined;
    const legacy = message.senderId === "app:stripe" ? legacyStripeEventFacts(message.body) : undefined;
    return eventCardOf(message.metadata) ?? (legacy ? stripeEventWords(legacy).card : undefined);
  }, [message.senderKind, message.senderId, message.metadata, message.body]);
  const githubFact = useMemo(() => {
    const fact = timelineItemGitHubFact(message);
    return fact?.event === "reviewed" || fact?.event === "commented" ? fact : undefined;
  }, [message]);
  const workActivity = useMemo(() => {
    const activity = message.recalledAt ? undefined : timelineItemActivity(message);
    return activity?.kind === "work" ? activity : undefined;
  }, [message]);
  const connectorReceipt = useMemo(() => (message.senderKind !== "app" ? undefined
    : message.provenance === "system_fact" ? parseConnectorReceipt(message.body)
    : privateEventOwner ? [{ subject: "New message", detail: "", private: true }] : undefined),
  [message.senderKind, message.provenance, message.body, privateEventOwner]);

  const questionnaire = questionnaireMetadata(message.metadata);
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
  // A channel is a document: its prose stays fully on the page. A connector
  // receipt is machine noise and still folds under Show more.
  const receiptCollapsible = Boolean(connectorReceipt) && !routingDecision && !writing && isLongMessageBody(displayBody);
  const threadChip = threadChipState(message);
  const recalled = Boolean(message.recalledAt);
  const isOutboundPending = contextOnly || writing || message.sendStatus === "pending" || message.sendStatus === "unconfirmed" || message.sendStatus === "failed";
  const unsentStatus = message.sendStatus === "unconfirmed" || message.sendStatus === "failed" ? message.sendStatus : undefined;
  const canRecallMessage = Boolean(message.own && !recalled && !isOutboundPending && message.messageId);
  const sourceApplication = messageExternalAppSource(message.metadata);

  const refreshAttachmentMedia = useCallback(() => {
    if (attachmentMediaMountedRef.current && mediaStore.active && !mediaStore.released) {
      setAttachmentMediaRevision((r) => r + 1);
    }
  }, [mediaStore]);

  const resolveAttachmentMedia = useCallback(async (attachment: ChannelAttachment): Promise<ChannelAttachment> => {
    if (!message.messageId && attachmentSource(attachment)) return attachment;
    const identity = relayV2AttachmentMediaIdentity(attachment);
    if (!identity) return attachment;
    if (!mediaStore.active || mediaStore.released) throw new Error("Attachment view was closed");
    const resolved = mediaStore.resolved.get(identity);
    if (resolved) return resolved;
    let load = mediaStore.loads.get(identity);
    if (!load) {
      const channelId = message.channelId ?? channel?.id;
      if (!token || !channelId || !message.messageId) {
        const reason = "Local attachment media is unavailable";
        mediaStore.failures.set(identity, reason);
        refreshAttachmentMedia();
        throw new Error(reason);
      }
      load = (async () => {
        const result = await productMessageAttachmentMediaClient.loadMessageAttachment(
          token,
          { channelId, messageId: message.messageId!, attachmentId: attachment.id },
          (received, total) => noteMessageAttachmentMediaProgress(mediaStore, identity, received, total ?? (attachment.size || null)),
        );
        if (!mediaStore.active || mediaStore.released) throw new Error("Attachment view was closed");
        const objectUrl = URL.createObjectURL(result.body);
        const next = {
          ...attachment, ...result.attachment,
          kind: attachmentKind(result.attachment.mimeType, result.attachment.name),
          dataUrl: undefined, url: objectUrl, localMediaBlob: result.body,
        } as ChannelAttachment;
        if (!commitMessageAttachmentMedia(mediaStore, identity, next, objectUrl, result.body.size)) throw new Error("Attachment view was closed");
        mediaStore.failures.delete(identity);
        return next;
      })().catch((err) => {
        if (!mediaStore.active || mediaStore.released) throw err;
        mediaStore.failures.set(identity, "attachment media load failed");
        throw err;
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
    } catch (err) {
      refreshAttachmentMedia();
      throw err;
    }
  }, [channel?.id, mediaStore, message.channelId, message.messageId, refreshAttachmentMedia, token]);

  useScopedEffect("visit", "row-attachment-mounted", (s) => {
    attachmentMediaMountedRef.current = true;
    s.defer(() => { attachmentMediaMountedRef.current = false; });
  }, []);
  useScopedEffect("visit", "row-media-progress", (s) => {
    if (!message.attachments?.length) return;
    mediaStore.progressListeners.add(refreshAttachmentMedia);
    s.defer(() => { mediaStore.progressListeners.delete(refreshAttachmentMedia); });
  }, [mediaStore, message.attachments?.length, refreshAttachmentMedia]);
  useLayoutEffect(() => { setOpenAttachment(null); }, [mediaStore]);
  useEffect(() => {
    for (const attachment of message.attachments ?? []) {
      presentationAttachmentKind(attachment);
      if (relayV2AttachmentMediaIdentity(attachment) && !attachmentSource(attachment)) {
        void resolveAttachmentMedia(attachment).catch(() => undefined);
      }
    }
  }, [message.attachments, resolveAttachmentMedia]);

  const stableCopyAttachment = useStableCallback(copyAttachment);
  useScopedEffect("visit", "row-lightbox-keys", (s) => {
    if (!openAttachment) return;
    s.listen(document, "keydown", (event: KeyboardEvent) => {
      if (event.key === "Escape" && openAttachment.kind !== "image") { setOpenAttachment(null); return; }
      if (openAttachment.kind === "image" && (event.key === "c" || event.key === "C")
        && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
        if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable='true']")) return;
        event.preventDefault();
        void stableCopyAttachment(openAttachment);
      }
    });
  }, [openAttachment, stableCopyAttachment]);

  async function copyMessage() {
    await copyTextToClipboard(messageCopyText(message));
    setCopied(true);
    rowScopeRef.current?.timeout(() => setCopied(false), 1200);
  }

  async function copyAttachment(attachment: ChannelAttachment) {
    try {
      await copyImageAttachmentToClipboard(attachment, () => resolveAttachmentMedia(attachment));
      setCopiedAttachmentId(attachment.id);
      setFailedAttachmentCopyId(null);
      rowScopeRef.current?.timeout(() => setCopiedAttachmentId((id) => (id === attachment.id ? null : id)), 1200);
    } catch (err) {
      console.error("Copy attachment failed", err);
      setCopiedAttachmentId(null);
      setFailedAttachmentCopyId(attachment.id);
      rowScopeRef.current?.timeout(() => setFailedAttachmentCopyId((id) => (id === attachment.id ? null : id)), 1800);
    }
  }

  async function openMessageAttachment(attachment: ChannelAttachment) {
    const mediaId = relayV2AttachmentMediaIdentity(attachment);
    const cached = mediaId ? mediaStore.resolved.get(mediaId) : undefined;
    const initial = cached ?? attachment;
    setOpenAttachment({ ...initial, kind: presentationAttachmentKind(initial) });
    if (cached || (!mediaId && attachmentSource(initial))) return;
    try {
      const ready = await resolveAttachmentMedia(attachment);
      setOpenAttachment((cur) => (cur?.id === attachment.id && mediaStore.active && !mediaStore.released
        ? { ...ready, kind: presentationAttachmentKind(ready) } : cur));
    } catch {
      setOpenAttachment((cur) => (cur?.id === attachment.id ? null : cur));
    }
  }

  function galleryImages(open: ChannelAttachment): GalleryImage[] {
    const images = imageAttachments.map((a) => {
      const id = relayV2AttachmentMediaIdentity(a);
      const resolved = (id ? mediaStore.resolved.get(id) : undefined) ?? (a.id === open.id ? open : a);
      return { id: a.id, name: a.name, src: attachmentSource(resolved) };
    });
    return images.some((i) => i.id === open.id) ? images : [{ id: open.id, name: open.name, src: attachmentSource(open) }];
  }

  function attachmentLightbox(open: ChannelAttachment) {
    const openId = relayV2AttachmentMediaIdentity(open);
    const openProgress = openId ? mediaStore.progress.get(openId) : undefined;
    const copyTitle = attachmentCopyLabel(open.name, failedAttachmentCopyId === open.id, copiedAttachmentId === open.id);
    const actions = (
      <>
        <a href={attachmentDownloadHref(open)} download={attachmentDownloadName(open)} title={`Download ${open.name}`} aria-label={`Download ${open.name}`}
          className={cn("app-attachment-lightbox-download absolute left-1 top-1 size-10", LIGHTBOX_BUTTON_CLASS)}>
          <Download className="size-5" />
        </a>
        {open.kind === "image" && (
          <button type="button" title={copyTitle} aria-label={copyTitle} onClick={() => void copyAttachment(open)}
            className={cn("app-attachment-lightbox-copy absolute left-12 top-1 size-10", LIGHTBOX_BUTTON_CLASS,
              failedAttachmentCopyId === open.id && "bg-destructive/85 hover:bg-destructive")}>
            {copiedAttachmentId === open.id ? <Check className="size-5" /> : <Copy className="size-5" />}
          </button>
        )}
      </>
    );
    if (open.kind === "image") {
      return (
        <ImageGalleryLightbox images={galleryImages(open)} activeId={open.id} actions={actions}
          onActiveChange={(id) => { const next = imageAttachments.find((a) => a.id === id); if (next) void openMessageAttachment(next); }}
          onClose={() => setOpenAttachment(null)}
          originFor={(id) => attachmentGridRef.current?.querySelector<HTMLElement>(`[data-lightbox-origin="${CSS.escape(id)}"]`) ?? null} />
      );
    }
    return (
      <AttachmentLightbox label={open.name} onRequestClose={() => setOpenAttachment(null)} actions={actions}>
        {open.kind === "video" && !attachmentSource(open) ? (
          <MediaDownloadProgress label="Downloading video" progress={openProgress} className="app-media-skeleton-stage h-[min(64vh,28rem)] min-h-0 w-[min(72vw,40rem)] bg-black text-white/90" />
        ) : open.kind === "video" ? (
          <MediaPlayer kind="video" name={open.name} src={attachmentSource(open)} poster={open.thumbnailUrl}
            className="max-h-[94dvh] max-w-[96vw] bg-black object-contain" autoPlay />
        ) : open.kind === "markdown" && attachmentSource(open) ? (
          <MarkdownAttachmentViewer attachment={open} />
        ) : (
          <MediaSkeleton label="Loading attachment" className="app-media-skeleton-stage h-[min(64vh,28rem)] min-h-0 w-[min(72vw,40rem)]" />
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
    } catch { /* row-level unavailable state remains visible */ }
  }

  const requestEdit = () => {
    if (message.messageId) onRequestLiveEdit?.(message.messageId, { kind: "end" });
  };
  const cancelEdit = () => {
    onCancelLiveEdit?.(message.messageId);
  };

  const goalCommand = useMemo(() => parseGoalCommandStatement(message.body), [message.body]);
  const reportHumanCursor = useReportHumanWorkingCursor();
  useEffect(() => {
    if (!message.messageId || !liveEditActive) return;
    reportHumanCursor({ blockId: message.messageId, verb: "editing" });
  }, [liveEditActive, message.messageId, reportHumanCursor]);

  function handleRowClick() {
    if (message.messageId && !recalled && !isOutboundPending) {
      reportHumanCursor({ blockId: message.messageId, verb: liveEditActive ? "editing" : "reading" });
    }
  }

  /* A fine pointer reaches a block's provenance and actions by right-click, never by hover. A selection, a
     link, media or a field keeps the browser's own menu, and so does a second right-click on an open menu. */
  function handleRowContextMenu(event: ReactMouseEvent<HTMLDivElement>) {
    const hasHover = typeof window.matchMedia === "function" && window.matchMedia("(hover: hover)").matches;
    if (!hasHover || recalled || isOutboundPending || liveEditActive || liveWork || contextMenu) return;
    if (event.target instanceof Element && event.target.closest("a, img, video, audio, input, textarea, select, [contenteditable='true']")) return;
    if (window.getSelection()?.isCollapsed === false) return;
    event.preventDefault();
    const fromKeyboard = event.clientX === 0 && event.clientY === 0;
    const rect = event.currentTarget.getBoundingClientRect();
    setContextMenu(fromKeyboard ? { x: rect.left + 20, y: rect.top + 8 } : { x: event.clientX, y: event.clientY });
  }

  const clearAvatarLongPress = () => {
    cancelAvatarLongPressRef.current?.();
    cancelAvatarLongPressRef.current = null;
    avatarLongPressStartRef.current = null;
  };
  const handleAvatarPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (compactLayout || !canMentionMessageSender(message) || event.pointerType === "mouse" || window.innerWidth >= 768) return;
    event.stopPropagation();
    clearAvatarLongPress();
    avatarLongPressTriggeredRef.current = false;
    avatarLongPressStartRef.current = { x: event.clientX, y: event.clientY };
    cancelAvatarLongPressRef.current = rowScopeRef.current?.timeout(() => {
      cancelAvatarLongPressRef.current = null;
      avatarLongPressTriggeredRef.current = true;
      onMentionSender(message);
      navigator.vibrate?.(10);
    }, 450) ?? null;
  };
  const handleAvatarPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = avatarLongPressStartRef.current;
    if (start && (Math.abs(event.clientX - start.x) > 10 || Math.abs(event.clientY - start.y) > 10)) clearAvatarLongPress();
  };
  const handleAvatarPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (avatarLongPressStartRef.current || cancelAvatarLongPressRef.current) event.stopPropagation();
    clearAvatarLongPress();
  };

  const clearRebornHover = () => { cancelRebornHoverRef.current?.(); cancelRebornHoverRef.current = null; };
  const positionRebornToolbar = useCallback(() => {
    const avatar = messageAvatarRef.current;
    if (!avatar) return;
    const next = centeredToolbarPosition(avatar, rebornToolbarRef.current?.getBoundingClientRect().width || 96);
    setRebornToolbarPosition((cur) => (cur.left === next.left && cur.top === next.top ? cur : next));
  }, []);
  const startRebornHoverReveal = () => {
    if (!canRebornSender) return;
    rebornHoveringRef.current = true;
    clearRebornHover();
    cancelRebornHoverRef.current = rowScopeRef.current?.timeout(() => {
      cancelRebornHoverRef.current = null;
      if (rebornHoveringRef.current) setRebornControlVisible(true);
    }, 300) ?? null;
  };
  const hideRebornControl = () => {
    rebornHoveringRef.current = false;
    clearRebornHover();
    setRebornSenderArmed(false);
    if (!reborningSender) setRebornControlVisible(false);
  };
  useEffect(() => {
    if (reborningSender) setRebornControlVisible(true);
    else if (!rebornHoveringRef.current) setRebornControlVisible(false);
  }, [reborningSender]);
  useLayoutEffect(() => {
    if (!canRebornSender || !(rebornControlVisible || reborningSender)) return;
    const avatar = messageAvatarRef.current;
    const toolbar = rebornToolbarRef.current;
    const layoutRoot = avatar?.closest(".app-message-surface");
    if (!avatar || !toolbar || !layoutRoot) { positionRebornToolbar(); return; }
    return observeToolbarLayout(avatar, toolbar, layoutRoot, positionRebornToolbar, false);
  }, [canRebornSender, rebornControlVisible, reborningSender, positionRebornToolbar]);

  const renderAttachment = (attachment: ChannelAttachment) => {
    const mediaId = relayV2AttachmentMediaIdentity(attachment);
    const base = mediaId ? mediaStore.resolved.get(mediaId) ?? attachment : attachment;
    const display: ChannelAttachment = { ...base, kind: presentationAttachmentKind(base) };
    const source = attachmentSource(display);
    const mediaLoadFailed = mediaId ? mediaStore.failures.has(mediaId) : !source;
    const mediaProgress = mediaId ? mediaStore.progress.get(mediaId) : undefined;
    const attachmentCopied = copiedAttachmentId === attachment.id;
    const attachmentCopyFailed = failedAttachmentCopyId === attachment.id;
    const upload = message.uploads?.find((i) => i.id === attachment.id);
    const copyTitle = attachmentCopyLabel(attachment.name, attachmentCopyFailed, attachmentCopied);
    return (
      <div key={attachment.id} className={cn("group/attachment relative min-w-0",
        (display.kind === "video" || display.kind === "markdown" || display.kind === "file") && "col-span-2 sm:col-span-3")}>
        {playableMediaKind(display.mimeType, display.name) === "audio" ? (
          <div className="app-paper-tile p-3">
            <div className="mb-2 truncate text-sm font-medium">{display.name}</div>
            {source ? <MediaPlayer kind="audio" src={source} name={display.name} />
              : mediaLoadFailed ? <AttachmentMediaUnavailable />
              : <MediaDownloadProgress label="Downloading audio" progress={mediaProgress} className="min-h-16 text-muted-foreground" />}
            <button type="button" className="mt-2 text-xs text-primary underline" onClick={() => void downloadMessageAttachment(display)}>
              Download {display.name}
            </button>
          </div>
        ) : display.kind === "video" ? (
          <MessageVideoAttachment name={display.name} source={source} poster={display.thumbnailUrl}
            width={display.width} height={display.height} mediaLoadFailed={mediaLoadFailed} mediaProgress={mediaProgress}
            mediaStore={mediaStore} onOpen={() => void openMessageAttachment(display)}
            onDownload={() => void downloadMessageAttachment(display)} unavailable={<AttachmentMediaUnavailable />}
            uploadOverlay={upload ? <SentUploadProgress upload={upload} media /> : undefined} />
        ) : display.kind === "markdown" || display.kind === "file" ? (
          <button type="button" title={`${display.kind === "markdown" ? "Open" : "Download"} ${display.name}`}
            aria-label={`${display.kind === "markdown" ? "Open" : "Download"} ${display.name}`}
            onClick={() => void (display.kind === "markdown" ? openMessageAttachment : downloadMessageAttachment)(display)}
            className="app-paper-tile flex w-full min-w-0 items-center gap-3 px-3 py-3 text-left transition-colors">
            <span className="flex size-10 shrink-0 items-center justify-center text-muted-foreground">
              {display.kind === "markdown" ? <FileText className="size-5" /> : <Paperclip className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-foreground">{display.name}</span>
              <span className="block text-xs text-muted-foreground">{display.kind === "markdown" ? "Markdown" : display.mimeType || "File"} - {formatFileSize(display.size)}</span>
            </span>
            {upload ? <SentUploadProgress upload={upload} media={false} />
              : display.kind === "markdown" ? <Maximize2 className="size-4 shrink-0 text-muted-foreground" /> : <Download className="size-4 shrink-0 text-muted-foreground" />}
          </button>
        ) : (
          <button type="button" aria-label={`Open ${display.name}`}
            onClick={() => void openMessageAttachment(display)} data-lightbox-origin={display.id}
            className="message-image-attachment relative block w-full! max-w-[min(18rem,100%)] overflow-hidden rounded-[0.75rem]! border border-border bg-transparent! text-left shadow-none! before:content-none after:content-none [&_img]:block [&_img]:rounded-[inherit] [&_img]:bg-transparent [&_img]:opacity-100 [&_img]:filter-none">
            {upload && <SentUploadProgress upload={upload} media />}
            {source ? <LoadingImage src={source} alt={display.name} className="block aspect-square w-full object-cover" />
              : mediaLoadFailed ? <AttachmentMediaUnavailable />
              : <MediaSkeleton label="Loading image" className="app-media-skeleton-image aspect-square min-h-0" />}
          </button>
        )}
        {source && !upload && display.kind === "image" && (
          <div className="absolute right-1.5 top-1.5 z-10 flex gap-1 opacity-100 transition md:opacity-0 md:group-hover/attachment:opacity-100">
            <button type="button" title={copyTitle} aria-label={copyTitle}
              onClick={(e) => { e.stopPropagation(); void copyAttachment(display); }}
              className={cn("flex size-8 items-center justify-center rounded-full bg-black/60 text-white shadow-lg transition hover:bg-black/75 focus-visible:opacity-100",
                attachmentCopyFailed && "bg-destructive/85 hover:bg-destructive")}>
              {attachmentCopied ? <Check className="size-4" /> : <Copy className="size-4" />}
            </button>
            <button type="button" title={`Download ${display.name}`} aria-label={`Download ${display.name}`}
              onClick={(e) => { e.stopPropagation(); void downloadMessageAttachment(display); }}
              className="flex size-8 items-center justify-center rounded-full bg-black/60 text-white shadow-lg transition hover:bg-black/75 focus-visible:opacity-100">
              <Download className="size-4" />
            </button>
          </div>
        )}
      </div>
    );
  };

  const handleThisCardInSidePanel = onHandleApprovalInSidePanel ? () => onHandleApprovalInSidePanel(message.messageId) : undefined;
  const canReportFailure = Boolean(channel && !contextOnly && (isSupportableFailureNotice(hubMetadata) || turnFailure));
  const supportOffer = canReportFailure && channel ? (
    <SupportHandoffOffer channelId={channel.id} onHandleInSidePanel={handleThisCardInSidePanel} />
  ) : undefined;
  const subtleSupportOffer = canReportFailure && channel ? (
    <SupportHandoffOffer channelId={channel.id} subtle onHandleInSidePanel={handleThisCardInSidePanel} />
  ) : undefined;
  let baseCardBody: ReactNode = null;
  let supportOfferInCard = false;
  if (onboardingStage) {
    baseCardBody = <OnboardingMessage stage={onboardingStage} spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId} />;
  } else if (supportHandoff) {
    baseCardBody = (
      <SupportHandoffCard card={supportHandoff} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel}
        body={<RichMessageContent body={displayBody} components={markdownComponents} />} />
    );
  } else if (crossSpaceRead) {
    baseCardBody = <CrossSpaceReadCard request={crossSpaceRead} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel} />;
  } else if (nornRequest && channel) {
    baseCardBody = (
      <NornRequestCard request={nornRequest} channelId={channel.id} token={token} userId={viewerUserId}
        render={(text) => <RichMessageContent body={text} components={markdownComponents} />}
        onHandleInSidePanel={handleThisCardInSidePanel}
        {...(message.commandNotices?.[0]?.body ? { outcome: message.commandNotices[0].body } : {})} />
    );
  } else if (settingsRequest && channel && token && message.messageId && message.sequence) {
    baseCardBody = (
      <SettingsCard channelId={channel.id} messageId={message.messageId} sequence={message.sequence} token={token}
        userId={viewerUserId} agentName={settingsRequest.agentName} onHandleInSidePanel={handleThisCardInSidePanel}
        {...(settingsRequest.reason ? { reason: settingsRequest.reason } : {})} />
    );
  } else if (secretRequest) {
    baseCardBody = <SecretRequestCardView request={secretRequest} messageId={message.messageId} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel} />;
  } else if (secretAccessRequest) {
    baseCardBody = <SecretAccessRequestCardView request={secretAccessRequest} messageId={message.messageId} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel} />;
  } else if (questionnaire) {
    baseCardBody = <QuestionnaireMessage questionnaire={questionnaire} message={message} onAnswer={onQuestionnaireAnswer} onHandleInSidePanel={handleThisCardInSidePanel} />;
  } else if (routingDecision) {
    baseCardBody = <RoutingDecisionBoard decision={routingDecision} />;
  } else if (quotaRetryId && channel) {
    supportOfferInCard = true;
    baseCardBody = <QuotaRetryNotice id={quotaRetryId} channelId={channel.id} body={displayBody} spaceId={channel.spaceId ?? null} token={token} userId={viewerUserId} footerAction={subtleSupportOffer} />;
  } else if (signedOutNotice) {
    baseCardBody = (
      <HarnessSignedOutNotice signedOut={signedOutNotice.signedOut} requestedBy={signedOutNotice.requestedBy}
        spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel}
        onSignedIn={signedOutNotice.summon && onResendRefusedSummon && (() => onResendRefusedSummon(signedOutNotice.summon!.sourceMessageId, signedOutNotice.summon!.sourceMention))}
        notice={<RichMessageContent body={displayBody} components={markdownComponents} />} />
    );
  } else if (offlineNotice) {
    baseCardBody = (
      <MachineOfflineNotice offline={offlineNotice.offline} sourceMention={offlineNotice.summon?.sourceMention}
        spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId}
        onResend={offlineNotice.summon && onResendRefusedSummon && ownsRefusedSummon?.(offlineNotice.summon.sourceMessageId)
          ? () => onResendRefusedSummon(offlineNotice.summon!.sourceMessageId, offlineNotice.summon!.sourceMention) : undefined} />
    );
  } else if (turnFailure) {
    supportOfferInCard = true;
    const upstreamFailure = isUpstreamTurnProblem(turnFailure);
    baseCardBody = (
      <TurnFailureNotice evidence={turnFailure} agent={message.author} body={displayBody} continued={turnContinued}
        spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId}
        {...(upstreamFailure ? { footerAction: subtleSupportOffer } : { actions: supportOffer })} />
    );
  } else if (eventCard) {
    baseCardBody = <EventCard card={eventCard} spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId} />;
  } else if (message.githubSlip) {
    baseCardBody = <PullRequestSlip entries={message.githubSlip} reviewStatesByPr={prReviewStates} />;
  } else if (githubFact) {
    baseCardBody = <GitHubWordsSlip fact={githubFact} />;
  } else if (workActivity || liveWork) {
    const who = { name: message.author, face: message.face };
    const persistedLive = Boolean(
      workActivity?.inProgress &&
      message.senderInstanceId &&
      (senderStatus === "busy" || senderStatus === "waiting"),
    );
    const liveWorkInstanceId = liveWork?.instanceId ?? message.senderInstanceId!;
    const liveWorkColor = resolveWorkingCursorColor({
      kind: "agent",
      id: liveWorkInstanceId,
      name: message.author,
    });
    const liveWorkStepStatus = latestPersistedWorkStepLabel(workActivity?.steps);
    baseCardBody = workActivity && !persistedLive ? (
      <WorkActivityFold activity={workActivity} who={who} />
    ) : (
      <div className="flex flex-wrap items-center gap-1.5 py-0.5">
        <PageCollaborativeCursor
          actorKey={`agent:${liveWorkInstanceId}`}
          blockId={message.messageId ?? message.id}
          color={liveWorkColor}
          actorKind="agent"
          label={message.author}
          statusText={liveWorkStepStatus}
          face={message.face}
          liveInstanceId={liveWorkInstanceId}
          persistedWorkStartedAt={workActivity?.startedAt}
          live
          onFlagClick={onCursorFlagClick
            ? (event) =>
                onCursorFlagClick(
                  {
                    actorKind: "agent",
                    actorId: liveWorkInstanceId,
                    label: message.author,
                    ...(liveWorkStepStatus ? { statusText: liveWorkStepStatus } : {}),
                    face: message.face,
                    color: liveWorkColor,
                    ...(workActivity ? { persistedWork: workActivity } : {}),
                    ...(message.messageId ? { workMessageId: message.messageId } : {}),
                  },
                  event,
                )
            : undefined}
        />
      </div>
    );
  } else if (connectorReceipt) {
    baseCardBody = (
      <div {...(message.messageId && !connectorReceipt.some((e) => e.private) ? { [MESSAGE_BODY_ATTRIBUTE]: message.messageId } : {})}>
        <ConnectorReceiptCard entries={connectorReceipt} collapsed={receiptCollapsible && !expanded} components={markdownComponents}
          {...(channel && message.messageId && typeof message.metadata?.xmatrixPrivateConnectorResultOwner === "string"
            ? { privateResult: { channelId: channel.id, messageId: message.messageId, ownerUserId: message.metadata.xmatrixPrivateConnectorResultOwner, token } } : {})} />
        {channel && token && !contextOnly && message.messageId && message.sequence && connectorReceiptFixesOf(message.metadata).length ? (
          <SettingsCard channelId={channel.id} messageId={message.messageId} sequence={message.sequence} token={token}
            userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel} />
        ) : null}
      </div>
    );
  } else if (isMachineRunFailureNotice(message)) {
    supportOfferInCard = true;
    baseCardBody = <NamedMachineRunFailureNotice body={displayBody} metadata={message.metadata} spaceId={channel?.spaceId} token={token} actions={supportOffer} />;
  }

  const cardBody = supportOffer && !supportOfferInCard ? (
    <div className="app-paper-card space-y-2">
      {baseCardBody ?? <RichMessageContent body={displayBody} components={markdownComponents} />}
      {supportOffer}
    </div>
  ) : baseCardBody;
  const hasCardBody = cardBody !== null || Boolean(message.isEvent);
  const canCoEditBlock = Boolean(
    isJoined
    && !inPageMargin
    && !recalled
    && !isOutboundPending
    && !hasCardBody
    && !liveWork
    && !workActivity
    && !message.isEvent
    && !message.githubSlip
    && !goalCommand
    && message.senderKind !== "system"
    && message.senderKind !== "app"
    && message.messageId,
  );
  // Once a block is already open in edit mode, never forcibly unmount the editor
  // because an Agent attached liveWork/activity or an outbound pending flag flickered.
  const editing = Boolean(
    liveEditActive
    && isJoined
    && !inPageMargin
    && !recalled
    && !hasCardBody
    && !message.isEvent
    && message.messageId,
  );
  const canEditMessage = canCoEditBlock;

  const handleProseClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!canCoEditBlock || editing || !message.messageId || event.button !== 0) return;
    const taskBox = event.target instanceof Element ? event.target.closest("[data-task-checkbox]") : null;
    if (taskBox) {
      const container = event.currentTarget.querySelector(`[${MESSAGE_BODY_ATTRIBUTE}]`) ?? event.currentTarget;
      const boxes = Array.from(container.querySelectorAll("[data-task-checkbox]"));
      const checkboxIndex = boxes.indexOf(taskBox);
      if (checkboxIndex >= 0) {
        const nextBody = toggleMarkdownTaskCheckbox(message.body, checkboxIndex);
        if (nextBody && nextBody !== message.body) {
          event.preventDefault();
          event.stopPropagation();
          void onEdit(message, nextBody, { notifyAgents: true, baseBody: message.body });
          return;
        }
      }
      return;
    }
    if (isInlineEditBypassTarget(event.target) || hasNonEmptyDocumentSelection()) return;
    onRequestLiveEdit?.(message.messageId, { kind: "coords", left: event.clientX, top: event.clientY });
  };

  const programSpaceId = !contextOnly && !recalled && carriesNornBlock(displayBody) ? channel?.spaceId : undefined;
  const renderProgramText = useCallback(
    (text: string) => <RichMessageContent body={text} components={markdownComponents} />,
    [markdownComponents],
  );
  const connectorResults = message.connectorResults;
  const connectorChip = useMemo(() => connectorResults?.length ? (invocation: ConnectorInvocation, text: string) => (
    <ConnectorResultChip invocation={invocation} text={text} results={connectorResults} components={markdownComponents}
      {...(channel ? { channelId: channel.id } : {})} token={token} />
  ) : undefined, [connectorResults, markdownComponents, channel, token]);
  const activeInlineCursor = useMemo<{
    readonly actorId: string;
    readonly color: string;
    readonly actorKind: "agent" | "user";
    readonly label: string;
    readonly statusText?: string;
    readonly liveInstanceId?: string;
    readonly persistedWorkStartedAt?: string;
    readonly face?: FaceOf;
    readonly caretOffset?: number;
    readonly selectionStart?: number;
    readonly selectionEnd?: number;
  } | undefined>(() => {
    if (recalled || editing || hasCardBody) return undefined;
    if (remoteEditDraft) {
      const d = remoteEditDraft.draft;
      const hasSel = typeof d.selectionStart === "number" && typeof d.selectionEnd === "number" && d.selectionStart < d.selectionEnd;
      return {
        actorId: d.actor.id,
        color: remoteEditDraft.color,
        actorKind: "user",
        label: remoteEditDraft.label,
        statusText: "正在改",
        face: remoteEditDraft.face,
        caretOffset: d.caretOffset,
        ...(hasSel ? { selectionStart: d.selectionStart, selectionEnd: d.selectionEnd } : {}),
      };
    }
    if (workingCursor?.showCaret) {
      return {
        actorId: workingCursor.actorId,
        color: workingCursor.color,
        actorKind: workingCursor.actorKind,
        label: workingCursor.label,
        statusText: workingCursor.verbText,
        liveInstanceId: workingCursor.liveInstanceId,
        persistedWorkStartedAt: workingCursor.persistedWorkStartedAt,
        face: workingCursor.face,
        ...(typeof workingCursor.selectionStart === "number" && typeof workingCursor.selectionEnd === "number"
          ? { selectionStart: workingCursor.selectionStart, selectionEnd: workingCursor.selectionEnd }
          : {}),
      };
    }
    if (writing && !liveWork) {
      const actorKind: "agent" | "user" = message.senderKind === "agent" ? "agent" : "user";
      const actorId = message.senderInstanceId ?? message.senderId ?? message.author;
      return {
        actorId,
        color: resolveWorkingCursorColor({
          kind: actorKind,
          id: actorId,
          name: message.author,
        }),
        actorKind,
        label: message.author,
        statusText: "正在写",
        ...(actorKind === "agent" && message.senderInstanceId ? { liveInstanceId: message.senderInstanceId } : {}),
        face: message.face,
      };
    }
    return undefined;
  }, [recalled, editing, hasCardBody, remoteEditDraft, workingCursor, writing, liveWork, message.senderKind, message.senderInstanceId, message.senderId, message.author, message.face]);

  const baselineBodyRef = useRef<string | undefined>(undefined);
  const lastIdleBodyRef = useRef<string>(writing ? "" : displayBody);
  const prevActiveCursorRef = useRef<typeof activeInlineCursor>(undefined);

  if (activeInlineCursor && !prevActiveCursorRef.current) {
    baselineBodyRef.current = writing ? "" : lastIdleBodyRef.current;
  }
  if (!activeInlineCursor) {
    lastIdleBodyRef.current = displayBody;
    baselineBodyRef.current = undefined;
  }
  prevActiveCursorRef.current = activeInlineCursor;

  const activeEditRange = activeInlineCursor && !writing
    ? collaborativeInkRange(baselineBodyRef.current, displayBody)
    : undefined;
  const stableReadingFocus = recalled || editing || hasCardBody || writing ? undefined : readingFocus;
  const readingFocusSpan = useMemo(() => {
    if (!stableReadingFocus) return undefined;
    const explicit = typeof stableReadingFocus.selectionStart === "number"
      && typeof stableReadingFocus.selectionEnd === "number"
      ? { start: stableReadingFocus.selectionStart, end: stableReadingFocus.selectionEnd }
      : null;
    return extractReadingFocusRange(displayBody, {
      actorName: stableReadingFocus.actorName,
      explicit,
    }) ?? undefined;
  }, [displayBody, stableReadingFocus]);
  const activeReadingSelection = useTransientReadingSelection(stableReadingFocus, readingFocusSpan);
  const mergedCollaborativeSelections = useMemo<readonly CollaborativeSelectionRange[] | undefined>(() => {
    if (!activeReadingSelection) return collaborativeSelections;
    if (!collaborativeSelections || collaborativeSelections.length === 0) return [activeReadingSelection];
    return [activeReadingSelection, ...collaborativeSelections];
  }, [activeReadingSelection, collaborativeSelections]);

  const collaborativeCursor = useMemo<RichMessageCollaborativeCursor | undefined>(() => {
    if (recalled || editing || hasCardBody) return undefined;
    const cursorBlockId = message.messageId ?? message.id;
    const toActiveNode = (cursor: InlineRowCursorDescriptor) => ({
      actorKey: `${cursor.actorKind}:${cursor.actorId}`,
      blockId: cursorBlockId,
      color: cursor.color,
      actorKind: cursor.actorKind,
      label: cursor.label,
      statusText: cursor.verbText,
      face: cursor.face,
      liveInstanceId: cursor.liveInstanceId,
      persistedWorkStartedAt: cursor.persistedWorkStartedAt,
      live: true,
      onFlagClick: onCursorFlagClick
        ? (event: ReactMouseEvent<HTMLButtonElement>) =>
            onCursorFlagClick(
              {
                actorKind: cursor.actorKind,
                actorId: cursor.actorId,
                label: cursor.label,
                statusText: cursor.verbText,
                face: cursor.face,
                color: cursor.color,
              },
              event,
            )
        : undefined,
    });
    const toParkedNode = (cursor: InlineRowCursorDescriptor) => ({
      actorKey: `${cursor.actorKind}:${cursor.actorId}`,
      blockId: cursorBlockId,
      color: cursor.color,
      actorKind: cursor.actorKind,
      label: cursor.label,
      ...(cursor.verbText ? { statusText: cursor.verbText } : {}),
      face: cursor.face,
      live: false,
      parked: true,
      onFlagClick: onCursorFlagClick
        ? (event: ReactMouseEvent<HTMLButtonElement>) =>
            onCursorFlagClick(
              {
                actorKind: cursor.actorKind,
                actorId: cursor.actorId,
                label: cursor.label,
                ...(cursor.verbText ? { statusText: cursor.verbText } : {}),
                face: cursor.face,
                color: cursor.color,
              },
              event,
            )
        : undefined,
    });
    const restingAgentWorkingCursor =
      workingCursor && !workingCursor.showCaret && workingCursor.actorKind === "agent"
        ? workingCursor
        : undefined;
    if (activeInlineCursor) {
      const seenIds = new Set<string>([activeInlineCursor.actorId]);
      const extras = [];
      for (const item of extraActiveCursors ?? []) {
        if (seenIds.has(item.actorId)) continue;
        seenIds.add(item.actorId);
        extras.push(toActiveNode(item));
      }
      if (restingAgentWorkingCursor && !seenIds.has(restingAgentWorkingCursor.actorId)) {
        seenIds.add(restingAgentWorkingCursor.actorId);
        extras.push(toParkedNode(restingAgentWorkingCursor));
      }
      for (const item of parkedCursors ?? []) {
        if (seenIds.has(item.actorId)) continue;
        seenIds.add(item.actorId);
        extras.push(toParkedNode(item));
      }
      return {
        actorKey: `${activeInlineCursor.actorKind}:${activeInlineCursor.actorId}`,
        blockId: cursorBlockId,
        streaming: writing,
        color: activeInlineCursor.color,
        actorKind: activeInlineCursor.actorKind,
        label: activeInlineCursor.label,
        statusText: activeInlineCursor.statusText,
        face: activeInlineCursor.face,
        liveInstanceId: activeInlineCursor.liveInstanceId,
        persistedWorkStartedAt: activeInlineCursor.persistedWorkStartedAt,
        live: true,
        typing: writing && liveStream.advancing,
        ...(typeof activeInlineCursor.caretOffset === "number"
          ? { editStartOffset: activeInlineCursor.caretOffset, editEndOffset: activeInlineCursor.caretOffset }
          : activeEditRange && activeEditRange.end < displayBody.length
            ? { editStartOffset: activeEditRange.start, editEndOffset: activeEditRange.end }
            : {}),
        ...(typeof activeInlineCursor.selectionStart === "number" && typeof activeInlineCursor.selectionEnd === "number"
          ? { selectionStart: activeInlineCursor.selectionStart, selectionEnd: activeInlineCursor.selectionEnd }
          : {}),
        ...(writing ? { statusAriaLabel: "Writing" } : {}),
        onFlagClick: onCursorFlagClick
          ? (event) =>
              onCursorFlagClick(
                {
                  actorKind: activeInlineCursor.actorKind,
                  actorId: activeInlineCursor.actorId,
                  label: activeInlineCursor.label,
                  statusText: activeInlineCursor.statusText,
                  face: activeInlineCursor.face,
                  color: activeInlineCursor.color,
                },
                event,
              )
          : undefined,
        ...(extras.length > 0 ? { extraCursors: extras } : {}),
      };
    }
    if (restingAgentWorkingCursor) {
      const rest = (parkedCursors ?? []).filter((item) => item.actorId !== restingAgentWorkingCursor.actorId);
      const readingAnchor =
        stableReadingFocus
        && readingFocusSpan
        && stableReadingFocus.actorId === restingAgentWorkingCursor.actorId
          ? { editStartOffset: readingFocusSpan.start, editEndOffset: readingFocusSpan.end }
          : {};
      return {
        ...toParkedNode(restingAgentWorkingCursor),
        ...readingAnchor,
        ...(rest.length > 0 ? { extraCursors: rest.map(toParkedNode) } : {}),
      };
    }
    if (parkedCursors && parkedCursors.length > 0) {
      const [first, ...rest] = parkedCursors;
      const firstNode = toParkedNode(first!);
      return {
        ...firstNode,
        ...(rest.length > 0 ? { extraCursors: rest.map(toParkedNode) } : {}),
      };
    }
    return undefined;
  }, [activeEditRange, activeInlineCursor, displayBody.length, editing, extraActiveCursors, hasCardBody, liveStream.advancing, message.id, message.messageId, onCursorFlagClick, parkedCursors, readingFocusSpan, recalled, stableReadingFocus, workingCursor, writing]);

  const richMessage = useMemo(
    () => prepareRichMessageContent({
      body: hasCardBody ? "" : displayBody,
      collapsed: false,
      streaming: writing,
      components: markdownComponents,
      connector: connectorInvocation,
      connectorChip,
      ...(collaborativeCursor ? { collaborativeCursor } : {}),
      ...(mergedCollaborativeSelections && mergedCollaborativeSelections.length > 0 ? { collaborativeSelections: mergedCollaborativeSelections } : {}),
    }),
    [hasCardBody, displayBody, writing, markdownComponents, connectorInvocation, connectorChip, collaborativeCursor, mergedCollaborativeSelections],
  );
  const drawPicture = (place: number) => {
    const attachment = message.attachments?.[place - 1];
    return attachment ? renderAttachment(attachment) : null;
  };
  const presentedBody = cardBody ?? (
    <MentionReadMessageScopeProvider scope={mentionReadMessageScope}>
      <div {...(message.messageId && !recalled ? { [MESSAGE_BODY_ATTRIBUTE]: message.messageId } : {})}>
        <MessagePicturesContext.Provider value={drawPicture}>
          {programSpaceId && token && message.messageId ? (
            <MessageProgramFlowProvider
              spaceId={programSpaceId}
              programId={message.messageId}
              token={token}
              userId={viewerUserId}
              hasRunBlocks={richMessage.nornRunBlockCount > 0}
              render={renderProgramText}
            >
              {richMessage.content}
            </MessageProgramFlowProvider>
          ) : richMessage.content}
        </MessagePicturesContext.Provider>
      </div>
    </MentionReadMessageScopeProvider>
  );
  const browserPage = message.own ? browserPageOf(message.metadata) : null;
  const underWords = (message.attachments ?? []).filter((_a, i) => !richMessage.picturedPlaces.has(i + 1));

  if (message.isEvent) {
    const Icon = message.eventType ? EVENT_ICONS[message.eventType] || Hash : Hash;
    return (
      <div className={cn("app-message-row group flex items-center gap-2 py-1.5 text-xs text-muted-foreground", compactLayout ? "px-4" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]")}>
        <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted"><Icon className="size-3.5" /></div>
        <span className="message-event-text min-w-0 flex-1 truncate">{message.author !== "xMatrix" ? `${message.author} - ${displayBody}` : displayBody}</span>
        <MessageTimestamp value={message.sentAt} />
      </div>
    );
  }

  const onAuthorClick = writing
    ? () => setLiveIdentityOpen((open) => !open)
    : message.senderKind === "agent" && !message.reservedSystemAgent
      ? () => onOpenAgentTrace({
        id: message.senderId, instanceId: message.senderInstanceId,
        instanceIds: message.senderInstanceId ? [message.senderInstanceId] : undefined,
        exactInstanceIds: message.senderInstanceId ? [message.senderInstanceId] : undefined,
        instanceScoped: Boolean(message.senderInstanceId), channelId: channel?.id,
        name: message.author, status: senderStatus, goal: message.senderGoal, face: message.face,
      })
      : humanSenderUserId ? () => onOpenHumanProfile(humanSenderUserId) : undefined;

  const authorTriggerNode = (
    <div
      ref={messageAvatarRef}
      className={cn(
        "app-message-author-trigger relative inline-flex shrink-0 items-center",
        canRebornSender && (rebornControlVisible || reborningSender) && "app-message-author-reborn-open",
      )}
      onPointerDown={handleAvatarPointerDown} onPointerMove={handleAvatarPointerMove} onPointerUp={handleAvatarPointerEnd}
      onPointerCancel={(e) => { handleAvatarPointerEnd(e); hideRebornControl(); }}
      onPointerEnter={(e) => { if (e.pointerType === "mouse" || e.pointerType === "pen") { startRebornHoverReveal(); positionRebornToolbar(); } }}
      onPointerLeave={(e) => { handleAvatarPointerEnd(e); hideRebornControl(); }}
      onClickCapture={(e) => { if (!avatarLongPressTriggeredRef.current) return; avatarLongPressTriggeredRef.current = false; e.preventDefault(); e.stopPropagation(); }}
      onContextMenu={(e) => { if (!compactLayout && canMentionMessageSender(message) && window.innerWidth < 768) { e.preventDefault(); e.stopPropagation(); } }}
    >
      {onAuthorClick ? (
        <button
          type="button"
          {...(writing ? { "aria-expanded": liveIdentityOpen, title: liveIdentityOpen ? "Hide details" : "Show details" } : {})}
          className={cn(MESSAGE_AUTHOR_NAME_CLASS_NAME, compactLayout && "text-[13.5px] font-bold", "cursor-pointer text-left hover:underline")}
          onClick={(e) => { e.stopPropagation(); onAuthorClick(); }}
        >
          {message.author}
        </button>
      ) : (
        <span className={cn(MESSAGE_AUTHOR_NAME_CLASS_NAME, compactLayout && "text-[13.5px] font-bold")}>{message.author}</span>
      )}
      {canRebornSender && (
        <div
          className={cn(
            "app-agent-work-actions app-message-author-reborn-actions fixed! z-20 w-max pb-2 origin-bottom [transition:opacity_140ms_ease,transform_160ms_cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none!",
            rebornControlVisible || reborningSender
              ? "opacity-100 pointer-events-auto -translate-y-full"
              : "opacity-0 pointer-events-none translate-y-[calc(-100%+0.375rem)]",
          )}
          style={rebornToolbarPosition}
        >
          <div ref={rebornToolbarRef} className="app-agent-work-action-menu flex w-max items-center gap-0.5 rounded-xl border border-[color-mix(in_oklch,var(--border)_72%,var(--foreground)_28%)] bg-[color-mix(in_oklch,var(--popover)_94%,var(--foreground)_6%)]! p-1 text-popover-foreground shadow-[0_8px_22px_oklch(0_0_0/0.16)]! backdrop-filter-none!" role="toolbar" aria-label={`Reborn controls for ${message.author}`}
            onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onFocus={positionRebornToolbar}>
            <button type="button" aria-label={rebornSenderArmed ? `Confirm reborn ${message.author}` : `Reborn ${message.author}`}
              disabled={reborningSender || !isJoined} className={AGENT_WORK_ACTION_CLASS} data-action="reborn" data-armed={rebornSenderArmed || undefined}
              onClick={(e) => {
                e.preventDefault(); e.stopPropagation();
                if (!rebornSenderArmed) { setRebornSenderArmed(true); return; }
                setRebornSenderArmed(false); onRebornSender(message);
              }}>
              {reborningSender ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>{rebornSenderArmed ? "Confirm" : "Reborn"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  /* Who wrote the block, when, and the Agent's identity tags. A fine pointer opens them from the
     block's right-click menu. A page's margin thread still shows them as each comment's head.
     A tap on a phone does not open a bar of actions under the block. */
  const blockMeta = (
      <div className={cn(MESSAGE_META_CLASS_NAME, writing && !liveIdentityOpen && "flex-nowrap", writing && "group/live")}>
        {authorTriggerNode}
        {sourceApplication && (
          <span className="text-[11px] text-muted-foreground" title="OAuth application name supplied by its registration">via {sourceApplication.name}</span>
        )}
        {!writing && <MessageTimestamp value={message.sentAt} className={MESSAGE_HEADER_TIMESTAMP_CLASS_NAME} />}
        {!writing && !recalled && message.editedAt && (
          <BlockEditedTimestamp value={message.editedAt} className={MESSAGE_HEADER_TIMESTAMP_CLASS_NAME} />
        )}
        <span className={identityShown ? "contents" : "hidden"} data-live-identity={writing ? (liveIdentityOpen ? "open" : "closed") : undefined}>
          {message.senderKind === "agent" && !message.reservedSystemAgent
            && (!message.retagged || message.retagged.keys.some((k) => k === "owner" || k === "machine")) && (
            <NamedAgentIdentityLabels message={message} spaceId={channel?.spaceId} token={token} />
          )}
          {message.linkOrigin && <LinkOriginTag origin={message.linkOrigin} onOpenInternalAppLink={onOpenInternalAppLink} />}
          {message.senderKind === "app" && !message.reservedSystemAgent && <span className={tagClass("app-sender-kind-badge")}>App</span>}
          {shouldShowProvenanceBadge(message.provenance) && !onboardingStage && !connectorReceipt && !nornRequest && (
            <span className={provenanceBadgeClass(message.provenance, message.body)} title={provenanceTitle(message.provenance, message.body)}>
              {provenanceLabel(message.provenance, message.body)}
            </span>
          )}
          {message.senderKind === "agent" && !message.reservedSystemAgent && senderStatus === "offline" && (
            <span className={tagClass("app-sender-instance-stale-badge")} title="This message came from an agent instance that is no longer live in this channel.">
              instance offline
            </span>
          )}
          {message.retagged ? (
            <RetaggedHeaderTags message={message} previous={message.retagged.previous} keys={message.retagged.keys} />
          ) : (
            <>
              {message.senderKind === "agent" && <GoalStatusBadge goal={message.senderGoal} />}
              {message.senderKind === "agent" && message.senderGitBranch && <BranchBadge branch={message.senderGitBranch} />}
              {message.senderKind === "agent" && message.senderStatusChips?.map((c) => <StatusChipBadge key={c.id} chip={c} />)}
            </>
          )}
        </span>
      </div>
  );

  return (
    <div ref={actionsRef} onClick={handleRowClick} onContextMenu={handleRowContextMenu}
      data-actions-open={contextMenu ? true : undefined}
      data-continuation={message.continuation ? "true" : undefined}
      className={cn(
        compactLayout ? "app-message-row group/row relative block px-4" : MESSAGE_ROW_CLASS_NAME,
        workActivity || liveWork
          ? (attachedWorkRow ? "pt-0 pb-1 -mt-1" : "py-0.5")
          : (message.continuation ? MESSAGE_ROW_CONTINUATION_CLASS_NAME : MESSAGE_ROW_HEADED_CLASS_NAME),
        !isJumpHighlighted && contextMenu && "bg-foreground/[0.045]",
        !isJumpHighlighted && isWriteTarget && "bg-foreground/[0.035]",
      )}>
      {contextMenu && !recalled && !isOutboundPending && !liveWork && !workActivity && (
        <BlockContextMenu point={contextMenu} copied={copied} onClose={closeContextMenu}
          provenance={blockMeta}
          onCopy={() => void copyMessage()} onReply={() => onReply(message)}
          onWriteAtBlock={onWriteAtBlock ? () => onWriteAtBlock(message) : undefined}
          onRerunCommand={onRerunCommand ? () => onRerunCommand(message) : undefined}
          onReact={(emoji) => onReact(message, emoji)} onEdit={canEditMessage && !editing ? requestEdit : undefined}
          onRecall={canRecallMessage ? () => onRecall(message) : undefined} />
      )}
      {!compactLayout && !foldsDiscussionHead && !hideAuthorGutter && !recalled && !isOutboundPending && !workActivity && !liveWork && !message.isEvent && Boolean(message.author) && (
        <BlockAuthorGutter
          authors={blockAuthorsOfItems([message])}
          timestamp={message.sentAt}
          meta={message.editedAt ? `Edited ${formatMessageTimestamp(message.editedAt)}` : undefined}
          className={cn(
            "hidden @[540px]/doc-surface:inline-flex absolute right-[calc(100%-var(--app-doc-inset,1.25rem)+0.5rem)] @[850px]/doc-surface:right-[calc(100%-var(--app-doc-inset,1.25rem)+0.625rem)] @[960px]/doc-surface:right-[calc(100%-var(--app-doc-inset,1.25rem)+0.875rem)]",
            message.continuation ? "top-[6px]" : "top-[16px]",
          )}
        />
      )}
      {message.sendStatus === "pending" && (
        <div
          className={cn(
            "pointer-events-none absolute right-[var(--mobile-content-inset,1.75rem)] md:right-[var(--app-doc-inset,1.25rem)] @[540px]/doc-surface:right-[calc(100%-var(--app-doc-inset,1.25rem)+0.5rem)] @[850px]/doc-surface:right-[calc(100%-var(--app-doc-inset,1.25rem)+0.625rem)] @[960px]/doc-surface:right-[calc(100%-var(--app-doc-inset,1.25rem)+0.875rem)]",
            message.continuation ? "top-[8px]" : "top-[18px]",
          )}
        >
          <MessageSendingMark label />
        </div>
      )}
      <div className={cn("relative", MESSAGE_COLUMN_CLASS_NAME)}>
        {liveMark && <div className="group/live mb-0.5 flex min-w-0">{liveMark}</div>}
        {foldsDiscussionHead && !workActivity && !liveWork && (
          <div className={cn(MESSAGE_HEAD_CLASS_NAME, compactLayout && "left-4")}>
            {blockMeta}
          </div>
        )}
        {recalled ? (
          <p className="py-1 text-sm italic text-muted-foreground">This message was recalled.</p>
        ) : editing && message.messageId ? (
          <div className="relative" {...{ [MESSAGE_BODY_ATTRIBUTE]: message.messageId }}>
            {message.replyTo && <ReplyPreview reply={message.replyTo} onJump={onJumpToMessage} />}
            <LiveBlockEditor
              key={`${message.messageId}:${liveEditSeed}`}
              draftId={`edit:${channel?.id ?? "ch"}:${message.messageId}`}
              mode="edit"
              blockId={message.messageId}
              initialBody={liveEditInitialBody ?? optimisticCrdtBody ?? displayBody}
              initialBaselineBody={liveEditBaselineBody}
              initialDirty={Boolean(liveEditInitialBody && liveEditInitialBody !== liveEditBaselineBody)}
              initialCaret={liveEditCaret}
              existingAttachments={(message.attachments ?? []).map((attachment) => {
                const mediaId = relayV2AttachmentMediaIdentity(attachment);
                const resolved = mediaId ? mediaStore.resolved.get(mediaId) ?? attachment : attachment;
                return {
                  id: attachment.id,
                  name: attachment.name,
                  url: attachmentSource(resolved) ?? undefined,
                };
              })}
              completion={composeContext?.completion}
              crdtSession={liveEditCrdtConfig
                ? {
                    ...liveEditCrdtConfig,
                    onCommitted: (committedBody) => {
                      if (committedBody.trim()) {
                        setCrdtCommittedBody({ base: message.body, body: committedBody });
                      }
                    },
                  }
                : undefined}
              mentionCandidates={composeContext?.mentionCandidates}
              onUploadFile={composeContext?.uploadInlineImage}
              onUploadImage={composeContext?.uploadInlineImage}
              onCommit={(body, meta) => {
                const trimmed = body.trim();
                const hasEditAttachments = Boolean(meta.attachments?.length);
                const hasEditSelections = Boolean(meta.selections?.length);
                const effectiveBody = trimmed || (hasEditAttachments ? message.body : "");
                let pending: void | Promise<void> = undefined;
                if (meta.crdtFlushed) {
                  if (trimmed) setCrdtCommittedBody({ base: message.body, body: trimmed });
                } else if (
                  (trimmed || hasEditAttachments) && (
                    trimmed !== (optimisticCrdtBody ?? displayBody)
                    || hasEditAttachments
                    || hasEditSelections
                  )
                ) {
                  pending = onEdit(message, effectiveBody, {
                    notifyAgents: meta.notifyAgents,
                    ...(meta.baseBody !== undefined ? { baseBody: meta.baseBody } : {}),
                    ...(hasEditAttachments ? { attachments: meta.attachments } : {}),
                    ...(hasEditSelections ? { selections: meta.selections } : {}),
                  });
                }
                if (meta.reason !== "pause" && meta.reason !== "keepup" && meta.reason !== "navigate") {
                  onCancelLiveEdit?.(message.messageId);
                }
                return pending;
              }}
              onCancel={cancelEdit}
              onMergeWithPrevious={onMergeBlockWithPrevious}
              onNavigateAdjacent={onNavigateAdjacentBlock
                ? (direction, goalX) => onNavigateAdjacentBlock(direction, goalX)
                : undefined}
            />
          </div>
        ) : (
          <div
            onClick={handleProseClick}
            data-coeditable-block={canCoEditBlock ? "true" : undefined}
            className={cn(
              "relative",
              canCoEditBlock && "[@media(hover:hover)]:cursor-text",
              unsentStatus && "app-message-unsent-body opacity-50",
            )}
          >
            {message.replyTo && <ReplyPreview reply={message.replyTo} onJump={onJumpToMessage} />}
            {presentedBody}
            {!recalled && !editing && !isOutboundPending && goalCommand && (
              <GoalCommandReceiptBar
                statement={goalCommand}
                launches={agentLaunches}
                rejections={invocationRejections}
                executions={messageTargetEvidence?.executions}
              />
            )}
            {!recalled && receiptCollapsible && !expanded && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-start">
                <button type="button" onClick={() => setExpanded((c) => !c)} aria-expanded={false}
                  className="message-collapse-button pointer-events-auto inline-flex h-11 select-none items-center gap-1 px-4 text-xs font-bold text-muted-foreground transition hover:text-foreground md:h-8">
                  <ChevronDown aria-hidden="true" className="pointer-events-none size-3.5 shrink-0" />
                  <span className="pointer-events-none">Show more</span>
                </button>
              </div>
            )}
          </div>
        )}
        {pageEdits?.length && !recalled && message.messageId && channel ? <PageEditCards edits={pageEdits} channelId={channel.id} messageId={message.messageId} /> : null}
        {!recalled && !editing && !writing && !isOutboundPending && message.senderKind === "user" && message.editedAt && message.editedBy?.kind === "agent" && message.messageId && channel && (
          <AgentBlockEditDiff
            channelId={channel.id}
            messageId={message.messageId}
            currentBody={message.body}
            editedBy={message.editedBy}
            token={token}
            canUndo={Boolean(isJoined)}
            onUndo={onUndoBlock ? (options) => onUndoBlock(message, options) : undefined}
          />
        )}
        {!recalled && receiptCollapsible && expanded && (
          <button type="button" onClick={() => setExpanded((c) => !c)} aria-expanded={true}
            className="message-collapse-button mt-1.5 inline-flex h-11 select-none items-center gap-1 px-4 text-xs font-bold text-muted-foreground transition hover:text-foreground md:h-8">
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
            onClick={(e) => openWebPageLink(e, browserPage.href)}
            className="message-browser-page mt-1 flex w-fit max-w-full items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <Globe aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate">{browserPage.title || new URL(browserPage.href).host}</span>
          </a>
        )}
        {!recalled && !editing && !contextOnly && message.pendingLaunch && <PendingLaunchDecisionLine decision={message.pendingLaunch} />}
        {!recalled && !editing && !contextOnly && !askOffered && message.messageId && onLaunchChoice && launchWindow && (
          <FirstMessageLaunchChoice messageId={message.messageId} window={launchWindow} own={Boolean(message.own)}
            followed={followed} options={launchOptions} onSummon={message.own ? onRunCommand : undefined}
            onCompose={onComposeMention} onChoose={(h) => onLaunchChoice(message.messageId!, message.body, h)} />
        )}
        {!recalled && !editing && !contextOnly && message.own && askOffered && message.messageId && onAskAgent && channel && (
          <MessageAskLine options={launchOptions} catalogReady={askCatalogReady} hasRegistrations={askHasRegistrations}
            spaceId={channel.spaceId} token={token} userId={viewerUserId}
            onAsk={(h) => onAskAgent(message.messageId!, message.body, h)} />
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
          <button type="button" onClick={() => onOpenThread(message)}
            className={cn("app-thread-summary mt-2 inline-flex h-8 max-w-full items-center gap-2 px-2.5 text-xs font-bold text-primary", COUNT_CHIP_MATERIAL_CLASS)}>
            {message.threadReplyParticipants?.length ? (
              <span aria-hidden="true" className="app-thread-participant-stack flex shrink-0 -space-x-1.5">
                {message.threadReplyParticipants.map((p) => (
                  <Face key={p.id} of={p.face} size="xs" shape="circle" showKindBadge={false} className="app-thread-participant-avatar rounded-full ring-2 ring-background" />
                ))}
              </span>
            ) : <MessageSquare aria-hidden="true" className="size-3.5 shrink-0" />}
            <span className="truncate">{threadChip.label}</span>
          </button>
        )}
        {unsentStatus && !contextOnly && (
          <MessageUnsentNotice status={unsentStatus} error={message.sendError} onAction={(action) => onUnsentAction(message, action)} />
        )}
        {!recalled && !isOutboundPending && (
          <MessageReactions message={message} currentUserIdentityId={currentUserIdentityId} onReact={(emoji) => onReact(message, emoji)} />
        )}
      </div>
      {openAttachment && attachmentLightbox(openAttachment)}
    </div>
  );
});
