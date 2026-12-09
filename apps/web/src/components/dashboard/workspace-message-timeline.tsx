"use client";

import {
  channelDocClampCharSpan,
  channelEditMediaSurfaceState,
  channelEditRowSlotVisible,
  channelEditSeedFromDisplay,
  channelEditSurfaceMode,
  liveInsertScopeEditAction,
} from "@xmatrix/core-mbt";
import {
  memo,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { Virtuoso, type Components as VirtuosoComponents, type ListItem, type VirtuosoHandle } from "react-virtuoso";
import {
  browserPageOf,
  channelPresenceInstances,
  connectorReceiptFixesOf,
  eventCardOf,
  existingInstanceMentionScanner,
  faceKey,
  harnessSignedOutNoticeOf,
  isLiveAgentStatus,
  launchRejectionNoticeOf,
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
  ChevronUp,
  Copy,
  Download,
  FileText,
  Globe,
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
import { openBrowserFileInput, openNativeAttachmentPanel } from "./composer-attachment-picker";
import { useMountScope, useScopedEffect } from "@/lib/lifecycle/use-scope";
import { errorFromResponse, xmatrixRawResponse } from "@/lib/query/api-client";
import { isSupportableFailureNotice, supportHandoffCardOf, useSupportAccessNoteRefresh } from "@/lib/support-handoff";
import { cn } from "@/lib/utils";
import { setBounded } from "../../lib/bounded-collection";
import { sameValue, shareByKey } from "../../lib/same-value";
import { AGENT_WORK_ACTION_CLASS } from "./agent-work-intent";
import { AttachmentLightbox, ImageGalleryLightbox, LIGHTBOX_BUTTON_CLASS, type GalleryImage } from "./attachment-lightbox";
import { BLOCK_AUTHOR_GUTTER_FLOW_POSITION_CLASS_NAME, BlockAuthorGutter } from "./block-author-gutter";
import { blockAuthorsOfItems } from "./block-author-gutter-model";
import { formatMessageTimestamp } from "./channel-history";
import { channelTitle } from "./channel-links";
import { channelWaitingMessageId, MessageNeedsYouBar } from "./message-needs-you-bar";
import { ConnectorCallsFoldRow } from "./connector-calls-fold-row";
import { ConnectorReceiptCard } from "./connector-receipt-card";
import { ConnectorResultChip } from "./connector-inline-result";
import { LoadingImage, MediaSkeleton } from "./content-skeleton";
import {
  BlockProofTermInlineTrigger,
  BlockProofTermMobileTrigger,
  BlockProofTermPanel,
  FoldedWorkActivityRow,
  GitHubWordsSlip,
  PullRequestSlip,
  WorkActivityFold,
} from "./conversation-activity-row";
import { buildConversationRows, timelineItemActivity, timelineItemGitHubFact } from "./conversation-activity-rows";
import { buildProofTermActorGroups, summarizeProofTermGroups } from "./proof-term-model";
import { useChannelEvaluationTraces } from "./use-channel-evaluation-traces";
import {
  buildBoundEditOptions,
  buildInlineBlockCommitInput,
  DocumentComposeActionsContext,
  DocumentComposeContext,
  DocumentJumpToTail,
  GoalCommandReceiptBar,
  isTimelineItemSuppressedByLiveInsert,
  resolveBoundTimelineItem,
  useLiveInsertCommitOwner,
  type DocumentInlinePlacement,
} from "./document-block-controls";
import {
  hasNonEmptyDocumentSelection,
  isInlineEditBypassTarget,
} from "./live-block-dom-helpers";
import { useBlockEditPrewarmHandlers, useChannelBlockYjsPool } from "./use-channel-block-yjs-pool";
import {
  LazyLiveBlockEditor as LiveBlockEditor,
  preloadLiveBlockEditor,
  useLiveBlockEditorReady,
  type LiveBlockCaretTarget,
  type LiveBlockCommitMeta,
  type LiveBlockCrdtSessionConfig,
} from "./lazy-live-block-editor";
import {
  captureTableScrollOffsets,
  restoreTableScrollOffsets,
  toggleMarkdownTaskCheckbox,
} from "./live-block-node-views";
import { faceDirectory } from "@/lib/faces/face-directory";
import type { PageCursorAwarenessUser, PageCursorRenderOptions } from "../pages/page-cursor-dom";
import {
  remoteEditDraftForBlock,
  remoteInsertDraftsByAnchor,
  resolveOptimisticBlockBody,
  TAIL_INSERT_ANCHOR_KEY,
  type OptimisticBlockBodyState,
} from "./live-block-draft-state";
import { RemoteLiveInsertBlock } from "./live-block-slots";
import {
  buildCommandRerunDraft,
  isReplCommandBlock,
  parseGoalCommandStatement,
} from "./repl-command-blocks";
import { CrossSpaceReadCard, crossSpaceReadMetadata } from "./cross-space-read-card";
import { CursorInstancePopover, type CursorInstanceDetails } from "./cursor-instance-popover";
import {
  computeMergedBlockBody,
  findAdjacentCoEditableRow,
  findLastCoEditableRow,
  isCoEditableFlowRow,
  type TimelineEditBridge,
} from "@/components/document/document-flow-continuity";
import { useFlowAllSelection } from "@/components/document/use-flow-all-selection";
import { EventCard } from "./event-card";
import { Face } from "./face";
import { HarnessSignedOutNotice } from "./harness-signed-out-notice";
import { MessagePicturesContext } from "./inline-pictures";
import { LaunchRejectionNotice } from "./launch-rejection-notice";
import { MachineOfflineNotice } from "./machine-offline-notice";
import {
  buildLiveBlockExistingAttachments,
  resolveMessageAttachmentPresentation,
} from "./message-attachment-presentation";
import { MediaDownloadProgress, MediaPlayer, MessageVideoAttachment } from "./media-player";
import { MESSAGE_IMAGE_ATTACHMENT_CLASS } from "./message-media-frame";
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
import {
  holdMessageAttachmentMediaStore,
  letGoMessageAttachmentMediaStore,
  messageAttachmentMediaStoreFor,
  resolvedMessageAttachmentMedia,
} from "./message-attachment-media-store";
import {
  recoverChannelAttachmentStreamMedia,
  resolveChannelAttachmentDownload,
  resolveChannelAttachmentMedia,
  shouldEagerlyResolveMessageAttachment,
} from "./message-attachment-media-loader";
import { BlockContextMenu, type BlockContextMenuPoint } from "./block-context-menu";
import { collectOpenRedexes, resolveDocumentOpeningAnchor } from "./live-redex-index";
import { FlowGitHubFileContext } from "./flow-github-file-embed";
import { carriesNornBlock, ExecutableBlockSurface, useChannelMessagePrograms } from "./message-program-flow";
import {
  AttachmentMediaUnavailable,
  BlockEditedTimestamp,
  EmptyConversation,
  LinkOriginTag,
  MarkdownAttachmentViewer,
  MessageReactions,
  MessageTimelineSkeleton,
  MessageTimestamp,
  NamedAgentIdentityLabels,
  NamedMachineRunFailureNotice,
  TimelineHeightProbe,
} from "./message-row-chrome";
import { normalizeMessageBodyForDisplay } from "./message-text";
import { MessageUnsentNotice } from "./message-unsent-notice";
import { NornRequestCard, nornRequestMetadata, type NornCardLiveCursor } from "./norn-request-card";
import { OnboardingMessage } from "./onboarding-message";
import { PageEditCards, useMessagePageEdits } from "./page-edit-cards";
import { MessageMemoryEmbeds } from "./message-memory-embeds";
import type { InlineMemoryEmbedTarget } from "./message-memory-embeds-model";
import { FlowActiveMemoryCursorWindows, FlowLinkedMemoryStrip, FlowTimelineMemoryHeader, useTimelineMemoryEmbeds, type FlowMessageMemoryBundle } from "./flow-linked-memory";
import { pageApi } from "@/lib/pages/page-client";
import type { ConversationPage } from "@/components/pages/conversation-page-cards";
import { PageReferenceScopeProvider, type PageReferenceScope } from "./page-reference-chip";
import { AnsweredQuestionnairesProvider, QuestionnaireMessage, questionnaireMetadata } from "./questionnaire-card";
import { QuotaRetryNotice } from "./quota-retry-notice";
import { useChannelForComposer, useRealtimeChannelValue } from "./realtime-channels";
import { useMessageSenderStatus } from "./realtime-message-avatar";
import { resolveBlockStreamView } from "./channel-block-stream-store";
import { useBlockStreamEntry } from "./use-channel-live";
import {
  filterTimelineForAttention,
  projectChannelAttention,
  resolveBlockCursorAssignment,
  type InlineRowCursorDescriptor,
} from "./channel-attention-projection";
import {
  findTimelineJumpRowIndex,
  isTimelineJumpTargetLanded,
  resolveTimelineJumpTarget,
  scrollTimelineJumpTarget,
  timelineJumpKey,
  type TimelineJumpTarget,
} from "./use-message-jump";
import { useSmoothStreamState } from "./smooth-stream-text";
import {
  useLiveBlockDrafts,
  useRecentOffscreenUpdates,
  useReportHumanWorkingCursor,
  useWorkingCursors,
  useWorkingCursorViewportPartition,
} from "./use-working-cursor";
import {
  BlockAttachedCursors,
  collectBlockAttachedCursors,
  WorkingCursorEdgeCounter,
  type BlockAttachedCursorItem,
} from "./working-cursor-row";
import {
  activeWorkingCursorsByBlock,
  assignWorkingCursorColors,
  buildOffscreenActivityItems,
  collaborativeInkRange,
  isOpaqueWorkingActorId,
  resolveWorkingCursorColor,
  collaborativeSelectionsForBlock,
} from "./working-cursor-state";
import { extractCoEditInsertedRanges, isPendingHumanCoEdit } from "./coedit-inline-trace";
import {
  extractReadingFocusRange,
  extractWorkingPresenceSelection,
  REDUCTION_ANCHOR_COLOR,
  type CollaborativeSelectionRange,
} from "./collaborative-selection";
import {
  useCoEditBaselineBody,
  useTransientReadingSelection,
  type ReadingFocusDescriptor,
} from "./message-row-selection-hooks";
import {
  collectInlineCommentThreads,
  commentItemIdentity,
  findAnchorQuoteRange,
  isHostedCommentItem,
  parseReductionRequestBlock,
  selectedAnchorQuoteRange,
  type CommentDraftAnchor,
  type ReductionAnchorReference,
} from "./reduction-request";
import { useChannelInlineComments } from "./use-channel-inline-comments";
import { ReductionRequestSelectionPopover } from "./reduction-request-selection";
import { PageCollaborativeCursor } from "../pages/collaborative-cursor";
import { CursorMotionScopeProvider } from "../pages/cursor-motion";
import { parsePresentedRoutingDecision, RoutingDecisionBoard } from "./routing-decision-board";
import {
  DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME,
  MESSAGE_AUTHOR_NAME_CLASS_NAME,
  MESSAGE_COLUMN_CLASS_NAME,
  MESSAGE_HEAD_CLASS_NAME,
  MESSAGE_HEADER_TIMESTAMP_CLASS_NAME,
  MESSAGE_JUMP_CARD_HIGHLIGHT_CLASS_NAME,
  MESSAGE_JUMP_HIGHLIGHT_CLASS_NAME,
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
/** Marks a timeline row with its row id, so what is on screen can be read back. */
const TIMELINE_ROW_ID_ATTRIBUTE = "data-timeline-row-id";
import {
  applyAutoFoldToTimelineRows,
  collectPrReviewStates,
  type PrReviewState,
} from "./timeline-auto-fold";
import { PrLifecycleFoldRow } from "./timeline-auto-fold-rows";
import {
  adoptTimelineRowHost,
  TIMELINE_OPENING_ROW_ATTRIBUTE,
  TimelineOpeningTail,
  TimelineRowSlot,
  type TimelineOpeningMeasure,
} from "./timeline-opening-tail";
import { useTimelineReadingAnchor } from "./timeline-reading-anchor";
import { beginTimelineSendRise, isJustSentRow, playSentRowEntrance } from "./timeline-send-rise";
import {
  attachmentCopyLabel,
  collectVisibleRowScopes,
  computeExposedHighWater,
  estimateTimelineRowHeight,
  expandInvocationScope,
  groupBySourceMessageId,
  hasNonTailRowStructureChange,
  heldScope,
  isStopCommand,
  messageAnchorId,
  messageCopyText,
  resolveNextFirstItemIndex,
  shareMapValues,
  timelineRowMemberKeys,
  useChannelAgentLaunches,
} from "./timeline-view-model";
import { TimelineVirtuosoScroller } from "./timeline-virtuoso-scroller";
import { isUpstreamTurnProblem, turnFailureEvidenceOf, turnFailuresContinuedByLaterSpeech } from "./turn-failure";
import { TurnFailureNotice } from "./turn-failure-notice";
import { useSystemBackHandler } from "./use-system-back";
import {
  COUNT_CHIP_MATERIAL_CLASS,
  TIMELINE_OPENING_ROW_MIN_PX,
  TIMELINE_OPENING_TAIL_ROWS,
  TIMELINE_VIRTUAL_MIN_OVERSCAN_ITEMS,
  TIMELINE_VIRTUAL_VIEWPORT_PRELOAD_PX,
} from "./workspace-shell-constants";
const MOBILE_VIRTUAL_VIEWPORT_PRELOAD_PX = { top: 320, bottom: 240 };
import { isLongMessageBody } from "./workspace-shell-formatters";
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
  scrollTimelineToBottom,
  timelineRowIsInFullView,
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
  InlineCommentSlotProvider,
  prepareRichMessageContent,
  RichMessageContent,
  type InlineCommentSlotRenderFn,
  type RichMessageCollaborativeCursor,
} from "./workspace-shell-rich-message";
import { useReadInlineCommentLayout } from "./use-read-inline-comment-layout";

export type { TimelineItem } from "./workspace-shell-message-model";
export { timelineBelongsToChannel } from "./timeline-view-model";

export type TimelineJumpOutcome = "landed" | "settling" | "opening" | "unavailable";
export type TimelineJumpOptions = {
  readonly target?: TimelineJumpTarget;
  readonly requestId?: number;
};
export type TimelineJumpHandle = {
  scrollToMessage: (messageId: string, options?: TimelineJumpOptions) => TimelineJumpOutcome;
};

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

function toCursorFlagActor(cursor: BlockAttachedCursorItem): CursorFlagClickActor {
  return {
    actorKind: cursor.actorKind,
    actorId: cursor.actorId,
    label: cursor.label,
    ...(cursor.verbText ? { statusText: cursor.verbText } : {}),
    face: cursor.face,
    color: cursor.color,
  };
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
  olderLoadFailed = false,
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
  onInterruptAgentInstance,
  onHandoffCursorInstance,
  onComposeMention,
  onOpenHumanProfile,
  currentUserIdentityId,
  onReact,
  onEdit,
  onRecall,
  onUnsentAction,
  writeTargetMessageId,
  onOpenThread,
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
  documentHeaderSlot,
  linkedMemoryPages,
  desktopDocumentFlow = false,
  draftChannelMode = false,
  suppressedClientMessageIds,
  tailSlot,
  onOpenTailDraft,
  onAttachTailFiles,
  onInlineDraftOpenChange,
  onInlineDraftStateChange,
  onFocusTailComposer,
  timelineEditBridgeRef,
  consumePendingBlockEdit,
  onHandleApprovalInSidePanel,
  onMarkDone,
  onPromoteCommentToChannel,
  pendingCrossSpaceGrantIds,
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
  olderLoadFailed?: boolean;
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
  onInterruptAgentInstance?: (target: string, instanceId?: string, ordinal?: number) => void;
  onHandoffCursorInstance?: (instanceId: string, name: string) => void;
  onComposeMention?: (mention: string) => void;
  onOpenHumanProfile: (userId: string) => void;
  currentUserIdentityId: string;
  writeTargetMessageId?: string | null;
  reborningSenderKeys: ReadonlySet<string>;
  onOpenPage: PageReferenceScope["onOpenPage"];
  onJumpToMessage: (
    messageId: string,
    sequence?: number,
    actorKey?: string,
    target?: TimelineJumpTarget,
  ) => void;
  onMessageExposed: (channelId: string, sequence: number) => void;
  highlightMessageId?: string;
  threadRootMessage?: TimelineItem;
  threadRootChannel?: ChannelSnapshot;
  inPageMargin?: boolean;
  compactLayout?: boolean;
  mobileHeaderSlot?: ReactNode;
  documentHeaderSlot?: ReactNode;
  linkedMemoryPages?: readonly ConversationPage[];
  desktopDocumentFlow?: boolean;
  /** True while drafting a brand-new conversation inside this unified channel surface. */
  draftChannelMode?: boolean;
  suppressedClientMessageIds?: ReadonlySet<string>;
  tailSlot?: ReactNode;
  onOpenTailDraft?: () => void;
  onAttachTailFiles?: (files: readonly File[]) => void;
  onInlineDraftOpenChange?: (open: boolean) => void;
  onInlineDraftStateChange?: (state: { readonly editOpen: boolean; readonly insertOpen: boolean }) => void;
  onFocusTailComposer?: () => void;
  timelineEditBridgeRef?: React.MutableRefObject<TimelineEditBridge | null>;
  consumePendingBlockEdit?: (channelId: string) => {
    blockId: string;
    caret?: LiveBlockCaretTarget;
    initialBodyOverride?: string;
    initialBaselineBody?: string;
  } | null;
  onHandleApprovalInSidePanel?: (messageId?: string) => void;
  onMarkDone?: (channelId: string) => void;
  onPromoteCommentToChannel?: (input: { readonly openingBody: string }) => Promise<{ readonly channelId: string; readonly open?: () => void } | null>;
  pendingCrossSpaceGrantIds?: ReadonlySet<string>;
} & Pick<MessageRowProps,
  "onReact" | "onEdit" | "onRecall" | "onUnsentAction" | "onOpenThread" | "onMentionSender" |
  "onRebornSender" | "onQuestionnaireAnswer" | "onOpenInternalAppLink"
>) {
  const channel = useChannelForComposer(catalogChannel);
  const rosterKnown = useRealtimeChannelValue(catalogChannel, (live) => Boolean(live?.presence));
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
  }>({
    launches: new Map(),
    rejections: new Map(),
    stops: new Map(),
    continuations: new Map(),
    targets: new Map(),
    evidence: new Map(),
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

  const composeContext = useContext(DocumentComposeActionsContext);
  const liveBlockDrafts = useLiveBlockDrafts();
  const unifiedDocumentFlow = !inPageMargin && !compactLayout;
  const inlineSeedRef = useRef(0);
  const nextPendingLiveEdit = useCallback((channelId: string | undefined) => {
    const pending = channelId ? consumePendingBlockEdit?.(channelId) : null;
    if (!pending) return null;
    return {
      blockId: pending.blockId,
      caret: pending.caret,
      ...(pending.initialBodyOverride !== undefined ? { initialBodyOverride: pending.initialBodyOverride } : {}),
      ...(pending.initialBaselineBody !== undefined ? { initialBaselineBody: pending.initialBaselineBody } : {}),
      seed: (inlineSeedRef.current += 1),
    };
  }, [consumePendingBlockEdit]);
  const [activeLiveEdit, setActiveLiveEdit] = useState<{
    blockId: string;
    caret?: LiveBlockCaretTarget;
    initialBodyOverride?: string;
    initialBaselineBody?: string;
    seed: number;
  } | null>(() => nextPendingLiveEdit(channel?.id));
  const [activeLiveInsert, setActiveLiveInsert] = useState<{
    anchorChannelId: string;
    anchorBlockId: string;
    placement: DocumentInlinePlacement;
    initialBody?: string;
    showPlacementToggle?: boolean;
    draftId: string;
    seed: number;
  } | null>(null);
  const [activeReductionComposer, setActiveReductionComposer] = useState<CommentDraftAnchor | null>(null);
  const inlineComments = useMemo(() => collectInlineCommentThreads(timeline), [timeline]);
  const messageById = useMemo(
    () => new Map(timeline.filter((item) => item.messageId && !item.recalledAt).map((item) => [item.messageId!, item])),
    [timeline],
  );
  const inlineEditingActiveRef = useRef(false);
  inlineEditingActiveRef.current = Boolean(activeLiveEdit || activeLiveInsert || activeReductionComposer);
  const stableOnInlineDraftOpenChange = useStableCallback((open: boolean) => onInlineDraftOpenChange?.(open));
  const stableOnInlineDraftStateChange = useStableCallback((state: { readonly editOpen: boolean; readonly insertOpen: boolean }) =>
    onInlineDraftStateChange?.(state),
  );
  const inlineInsertOwner = useLiveInsertCommitOwner(`${channel?.id ?? ""}:${unifiedDocumentFlow ? 1 : 0}`);
  const prevChannelScopeRef = useRef<{ channelId: string | undefined; unified: boolean }>({
    channelId: channel?.id,
    unified: unifiedDocumentFlow,
  });
  useEffect(() => {
    const prev = prevChannelScopeRef.current;
    const changed = prev.channelId !== channel?.id || prev.unified !== unifiedDocumentFlow;
    prevChannelScopeRef.current = { channelId: channel?.id, unified: unifiedDocumentFlow };
    if (liveInsertScopeEditAction(changed, false) === "keep_current") return;
    const pending = nextPendingLiveEdit(channel?.id);
    const action = liveInsertScopeEditAction(true, Boolean(pending));
    setActiveLiveInsert(null);
    setActiveReductionComposer(null);
    setActiveLiveEdit(action === "adopt_pending" ? pending : null);
  }, [channel?.id, unifiedDocumentFlow, nextPendingLiveEdit]);
  useLayoutEffect(() => {
    const editOpen = Boolean(activeLiveEdit);
    const insertOpen = Boolean(activeLiveInsert);
    stableOnInlineDraftOpenChange(editOpen || insertOpen);
    stableOnInlineDraftStateChange({ editOpen, insertOpen });
  }, [activeLiveEdit, activeLiveInsert, stableOnInlineDraftOpenChange, stableOnInlineDraftStateChange]);
  useEffect(() => () => {
    stableOnInlineDraftOpenChange(false);
    stableOnInlineDraftStateChange({ editOpen: false, insertOpen: false });
  }, [stableOnInlineDraftOpenChange, stableOnInlineDraftStateChange]);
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
    initialBody?: string;
    showPlacementToggle?: boolean;
  }) => {
    if (!channel?.id) return;
    setActiveLiveEdit(null);
    const seed = (inlineSeedRef.current += 1);
    setActiveLiveInsert({
      anchorChannelId: channel.id,
      anchorBlockId: options.anchorBlockId,
      placement: options.placement,
      ...(options.initialBody !== undefined ? { initialBody: options.initialBody } : {}),
      ...(options.showPlacementToggle ? { showPlacementToggle: true } : {}),
      draftId: `insert:${channel.id}:${options.placement}:${options.anchorBlockId}:${seed}`,
      seed,
    });
  });
  const closeLiveInsert = useStableCallback(() => {
    inlineInsertOwner.release();
    setActiveLiveInsert(null);
  });
  const commitActiveInsert = useStableCallback(async (
    insert: { anchorChannelId: string; placement: DocumentInlinePlacement },
    anchorId: string,
    body: string,
    meta: LiveBlockCommitMeta,
  ): Promise<string | null> => (
    await inlineInsertOwner.runCommit(
      meta.reason === "pause" || meta.reason === "keepup" || meta.keepOpen === true,
      closeLiveInsert,
      ({ clientMessageId, silentPending }) => (
        composeContext?.commitInlineBlock?.(
          buildInlineBlockCommitInput(body, meta, {
            channelId: insert.anchorChannelId,
            ...(insert.placement === "under" ? { underMessageId: anchorId } : { afterMessageId: anchorId }),
            ...(clientMessageId ? { clientMessageId } : {}),
            ...(silentPending ? { silentPending: true } : {}),
          }),
        ) ?? Promise.resolve(null)
      ),
    )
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
  const stableOnMarkDone = useStableCallback((channelId: string) => onMarkDone?.(channelId));
  const hasOnMarkDone = Boolean(onMarkDone);
  const stableOnEdit = useStableCallback(onEdit);
  const stableOnRecall = useStableCallback(onRecall);
  const stableOnUnsentAction = useStableCallback(onUnsentAction);
  const stableOnOpenThread = useStableCallback(onOpenThread);
  const stableOnMentionSender = useStableCallback(onMentionSender);
  const stableOnRebornSender = useStableCallback(onRebornSender);
  const stableOnQuestionnaireAnswer = useStableCallback(onQuestionnaireAnswer);
  const stableOnOpenAgentTrace = useStableCallback(onOpenAgentTrace);
  const stableOnOpenHumanProfile = useStableCallback(onOpenHumanProfile);
  const stableOnOpenInternalAppLink = useStableCallback(onOpenInternalAppLink);
  const handleStartLiveEditorComment = useStableCallback((targetMessageId: string, anchor: { readonly quote: string; readonly range: CommentDraftAnchor["range"] }) => {
    setActiveReductionComposer({ targetMessageId, quote: anchor.quote, range: anchor.range });
  });
  const stableOnMessageExposed = useStableCallback(onMessageExposed);
  const stableOnJumpToMessage = useStableCallback(onJumpToMessage);
  const stableOnScrollPositionChange = useStableCallback(onScrollPositionChange);
  const stableOnScrollGesture = useStableCallback(onScrollGesture);
  const stableOnNearTop = useStableCallback(onNearTop);
  const stableOnJumpCanLand = useStableCallback(() => onJumpCanLand?.());

  const timelineVirtuosoRef = useRef<VirtuosoHandle | null>(null);
  const [timelineScrollRoot, setTimelineScrollRootElement] = useState<HTMLDivElement | null>(null);
  const timelineUserGestureRef = useRef(false);
  const postPrependWaitForUpwardGestureRef = useRef(false);
  const [timelineFirstItemIndex, setTimelineFirstItemIndex] = useState(1_000_000);
  const previousTimelineRef = useRef<{
    channelId?: string;
    itemIds: string[];
    itemMemberKeys?: string[][];
  }>({ itemIds: [] });
  const prependSettlingRef = useRef(false);
  const prependSettleFramesRef = useRef<{ f1: number; f2: number }>({ f1: 0, f2: 0 });
  const autoFillStateRef = useRef<{ channelId?: string; count: number }>({ count: 0 });
  const autoFillBottomPinRef = useRef(false);
  const autoFillPinFramesRef = useRef<{ f1: number; f2: number }>({ f1: 0, f2: 0 });
  const cancelAutoFillPin = useCallback(() => {
    autoFillBottomPinRef.current = false;
    cancelAnimationFrame(autoFillPinFramesRef.current.f1);
    cancelAnimationFrame(autoFillPinFramesRef.current.f2);
    autoFillPinFramesRef.current = { f1: 0, f2: 0 };
  }, []);
  const cancelPrependSettle = useCallback(() => {
    cancelAnimationFrame(prependSettleFramesRef.current.f1);
    cancelAnimationFrame(prependSettleFramesRef.current.f2);
    prependSettleFramesRef.current = { f1: 0, f2: 0 };
    prependSettlingRef.current = false;
  }, []);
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
  // advancing `channel.readSequence` does not collapse unread PR lifecycle rows under the reader.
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
  const { pool: crdtSessionPool, prewarmBlock: prewarmBlockCrdt } = useChannelBlockYjsPool({
    channelId: channel?.id,
    token,
    viewerUserId,
    viewerDisplayName: cursorDirectory.names.get(`user:${viewerUserId}`) ?? "You",
    localCrdtUserColor,
  });
  const liveEditCrdtConfig = useMemo<LiveBlockCrdtSessionConfig | undefined>(
    () =>
      channel?.id && token
        ? {
            channelId: channel.id,
            token,
            userColor: localCrdtUserColor,
            sessionPool: crdtSessionPool,
            resolveCursorFace: resolveCrdtCursorFace,
          }
        : undefined,
    [channel?.id, crdtSessionPool, localCrdtUserColor, resolveCrdtCursorFace, token],
  );

  const evaluationTraces = useChannelEvaluationTraces(channel?.id, token, !draftChannelMode);
  const continuedTurnFailures = useMemo(() => turnFailuresContinuedByLaterSpeech(timeline), [timeline]);
  const heldRowsRef = useRef<TimelineItem[]>([]);
  const {
    rows,
    filteredBlockAliases,
    persistedWorkStartedAtByInstance,
    persistedWorkByInstance,
    agentCursorsByBlock,
    commentCursorsByThread,
    commentPlacedUserIds,
    tailAgentCursors,
    liveMemoryCursors,
    effectiveWorkingCursors,
  } = useMemo(() => {
    const { visibleTimeline, loadedMessageIds, blockAliases, commentTargetsByBlockId } = filterTimelineForAttention({
      timeline,
      hostedThreads: inlineComments.threadById.values(),
      hostedMessageIds: inlineComments.hostedMessageIds,
      isFilteredOut: (m) => Boolean(
        m.recalledAt
        || continuedTurnFailures.has(m.id)
        || isTimelineItemSuppressedByLiveInsert(m, suppressedClientMessageIds, inlineInsertOwner.suppressedIds)
        || isHostedCommentItem(m, inlineComments.hostedMessageIds),
      ),
    });
    const baseRows = buildConversationRows(visibleTimeline);
    const foldedRows = inPageMargin
      ? baseRows
      : applyAutoFoldToTimelineRows(baseRows, {
        expandedGroupIds: expandedAutoFoldIds,
        prCollapseMode: "multi_event",
      });

    const onlineInstances = channel
      ? channelPresenceInstances(channel.presence).filter((instance) => isLiveAgentStatus(instance.status))
      : [];
    const projection = projectChannelAttention({
      foldedRows,
      workingCursors,
      onlineInstances,
      rosterKnown,
      cursorDirectory,
      workingCursorColors,
      viewerUserId,
      hasOlderMessages,
      blockAliases,
      commentTargetsByBlockId,
      loadedMessageIds,
      evaluationTraces,
    });

    const sharedRows = (heldRowsRef.current = shareByKey(
      heldRowsRef.current,
      [...projection.visibleRows],
      (row) => row.id,
    ));
    return {
      rows: sharedRows,
      filteredBlockAliases: blockAliases,
      persistedWorkStartedAtByInstance: projection.persistedWorkStartedAtByInstance,
      persistedWorkByInstance: projection.persistedWorkByInstance,
      agentCursorsByBlock: projection.agentCursorsByBlock,
      commentCursorsByThread: projection.commentCursorsByThread,
      commentPlacedUserIds: projection.commentPlacedUserIds,
      tailAgentCursors: projection.tailAgentCursors,
      liveMemoryCursors: projection.liveMemoryCursors,
      effectiveWorkingCursors: projection.effectiveWorkingCursors,
    };
  }, [
    timeline,
    continuedTurnFailures,
    suppressedClientMessageIds,
    inlineInsertOwner.suppressedIds,
    inlineComments,
    inPageMargin,
    workingCursors,
    channel,
    rosterKnown,
    expandedAutoFoldIds,
    cursorDirectory,
    workingCursorColors,
    viewerUserId, hasOlderMessages, evaluationTraces,
  ]);
  const { inlineMemoryEmbedsByMessage, linkedMemoryAssignment, activeLiveMemoryItems } = useTimelineMemoryEmbeds({
    channelId: channel?.id ?? null, token, inPageMargin, timeline, pageEditsByMessage, linkedMemoryPages, liveMemoryCursors,
  });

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
  const prReviewStates = useMemo(() => collectPrReviewStates(timeline), [timeline]);
  const openRedexes = useMemo(
    () => collectOpenRedexes(rows, { viewerUserId, pendingCrossSpaceGrantIds }),
    [rows, viewerUserId, pendingCrossSpaceGrantIds],
  );
  const activeCursorBlockIds = useMemo(() => {
    const ids = new Set<string>();
    for (const [blockId, placed] of agentCursorsByBlock) {
      if (placed.some((entry) => !entry.resting)) ids.add(blockId);
    }
    return ids;
  }, [agentCursorsByBlock]);
  const openingAnchor = useMemo(
    () => resolveDocumentOpeningAnchor({
      rows,
      openRedexes,
      activeCursorBlockIds,
    }),
    [rows, openRedexes, activeCursorBlockIds],
  );
  const redexJumpCursorRef = useRef(0);
  const jumpToNextOpenRedex = useCallback(() => {
    if (openRedexes.length === 0) return;
    const idx = redexJumpCursorRef.current % openRedexes.length;
    redexJumpCursorRef.current = (idx + 1) % openRedexes.length;
    stableOnJumpToMessage(openRedexes[idx]!.blockId);
  }, [openRedexes, stableOnJumpToMessage]);

  const isThread = Boolean(channel && isThreadChannel(channel));
  const readingAnchor = useTimelineReadingAnchor(timelineScrollRoot);

  const timelineListKey = channel?.id || "channel";
  const openingDecisionRef = useRef<{ listKey: string; anchor: typeof openingAnchor } | null>(null);
  if (rows.length === 0 && openingDecisionRef.current?.listKey === timelineListKey) {
    openingDecisionRef.current = null;
  } else if (rows.length > 0 && openingDecisionRef.current?.listKey !== timelineListKey) {
    openingDecisionRef.current = { listKey: timelineListKey, anchor: openingAnchor };
  }
  const initialOpeningAnchor = openingDecisionRef.current?.listKey === timelineListKey
    ? openingDecisionRef.current.anchor
    : openingAnchor;
  const [listProgress, setListProgress] = useState<{ listKey: string; step: "settling" | "open" } | null>(null);
  const listStep = listProgress?.listKey === timelineListKey ? listProgress.step : "landing";
  const [openingMeasure, setOpeningMeasure] = useState<OpeningRowMeasure | null>(null);
  const opening = rows.length > 0 && initialOpeningAnchor.useTailOpening && listStep !== "open";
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
      for (const row of rows.slice(shownUpTo + 1)) {
        if (!row.writing) arrivalsRef.current.at.set(row.id, now);
      }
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
  const [, setOpeningHostsRevision] = useState(0);
  if (openingHostsRef.current.key !== timelineListKey) openingHostsRef.current = { key: timelineListKey, hosts: new Map() };
  const openingHosts = openingHostsRef.current.hosts;
  if (opening && typeof document !== "undefined") {
    for (const row of openingRows) {
      if (!openingHosts.has(row.id)) openingHosts.set(row.id, document.createElement("div"));
    }
  }
  const openingHostsFlushTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (openingHostsFlushTimerRef.current !== null) {
      window.clearTimeout(openingHostsFlushTimerRef.current);
      openingHostsFlushTimerRef.current = null;
    }
  }, []);
  const releaseOpeningHost = useCallback((rowId: string) => {
    if (openingRef.current || tailHandedOverRef.current) return;
    if (!openingHostsRef.current.hosts.delete(rowId)) return;
    if (openingHostsFlushTimerRef.current !== null) return;
    openingHostsFlushTimerRef.current = window.setTimeout(() => {
      openingHostsFlushTimerRef.current = null;
      startTransition(() => {
        setOpeningHostsRevision((rev) => rev + 1);
      });
    }, 80);
  }, []);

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
  const hasSuppressedTailBlock = Boolean(suppressedClientMessageIds && suppressedClientMessageIds.size > 0);
  const tailDraftHostRef = useRef<HTMLDivElement | null>(null);
  const keepTailDraftHost = Boolean((desktopDocumentFlow || effectiveTailSlot) && (channel || draftChannelMode));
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
    if (rows.length > 0 && tailDraftHostRef.current && virtuosoTailSlotRef.current) {
      adoptTimelineRowHost(virtuosoTailSlotRef.current, tailDraftHostRef.current);
    }
    flushSync(() => { setListProgress({ listKey: timelineListKey, step: "open" }); setTailHandedOver(true); });
    flushSync(() => { setTailHandedOver(false); setOpeningMeasure(null); });
    if (!jumpAwaitsOpeningRef.current) return;
    jumpAwaitsOpeningRef.current = false;
    stableOnJumpCanLand();
  }, [rows.length, stableOnJumpCanLand, timelineListKey]);

  useLayoutEffect(() => {
    if (rows.length === 0 || initialOpeningAnchor.useTailOpening || listStep === "open") return;
    setListProgress({ listKey: timelineListKey, step: "open" });
    if (jumpAwaitsOpeningRef.current) {
      jumpAwaitsOpeningRef.current = false;
      stableOnJumpCanLand();
    }
  }, [initialOpeningAnchor.useTailOpening, listStep, rows.length, stableOnJumpCanLand, timelineListKey]);

  useLayoutEffect(() => {
    if (hasTimelineContent) return;
    openingDecisionRef.current = null;
    openingHostsRef.current.hosts.clear();
    if (listProgress !== null) setListProgress(null);
  }, [hasTimelineContent, listProgress]);

  const setTimelineScrollRoot = useCallback((node: HTMLDivElement | null) => {
    timelineScrollRef.current = node;
    setTimelineScrollRootElement(node);
  }, [timelineScrollRef]);

  const wasNearBottomRef = useRef(true);
  const jumpScrollTargetRef = useRef<string | null>(null);
  const jumpStartRef = useRef<{ key: string; wasInView: boolean } | null>(null);
  useLayoutEffect(() => {
    wasNearBottomRef.current = true;
    timelineUserGestureRef.current = false;
    postPrependWaitForUpwardGestureRef.current = false;
    cancelPrependSettle();
    cancelAutoFillPin();
    autoFillStateRef.current = { channelId: channel?.id, count: 0 };
    jumpAwaitsOpeningRef.current = false;
    jumpScrollTargetRef.current = null;
    jumpStartRef.current = null;
    arrivalsRef.current = { at: new Map() };
    readingAnchor.setReadingMode(false);
    readingAnchor.release();
    return () => {
      cancelPrependSettle();
      cancelAutoFillPin();
    };
  }, [cancelAutoFillPin, cancelPrependSettle, channel?.id, readingAnchor]);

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

  const scrollToMessage = useStableCallback((
    messageId: string,
    options?: TimelineJumpOptions,
  ): TimelineJumpOutcome => {
    const container = timelineScrollRef.current;
    const target: TimelineJumpTarget = options?.target ?? { kind: "message" };
    const isHeadingJump = target.kind === "heading";
    const index = findTimelineJumpRowIndex(rows, messageId, filteredBlockAliases);
    if (index < 0) return "unavailable";
    const matchedRow = rows[index]!;
    const resolveTarget = () => resolveTimelineJumpTarget(container, matchedRow, messageId, target);
    const jumpKey = timelineJumpKey(options?.requestId, messageId, target);
    if (jumpStartRef.current?.key !== jumpKey) {
      jumpScrollTargetRef.current = null;
      const initial = resolveTarget();
      jumpStartRef.current = {
        key: jumpKey,
        wasInView:
          !isHeadingJump
          && (target.kind !== "cursor" || initial.hasCursorEl)
          && timelineRowIsInFullView(initial.focusEl, container),
      };
    }
    if (matchedRow.autoFold?.collapsed) expandAutoFoldGroup(matchedRow.autoFold.id);
    if (matchedRow.connectorCalls?.length) expandAutoFoldGroup(matchedRow.id);
    readingAnchor.setReadingMode(false);
    readingAnchor.release();
    if (opening) {
      const current = resolveTarget();
      if (!isHeadingJump && jumpStartRef.current.wasInView && timelineRowIsInFullView(current.focusEl, container)) {
        jumpStartRef.current = null;
        return "landed";
      }
      jumpAwaitsOpeningRef.current = true;
      return "opening";
    }
    const holdLanded = (rowEl: HTMLElement | null) => {
      jumpScrollTargetRef.current = null;
      jumpStartRef.current = null;
      if (rowEl?.id) readingAnchor.hold(rowEl.id);
    };
    const list = timelineVirtuosoRef.current;
    const current = resolveTarget();
    if (!list && (!current.focusEl || !container)) return "unavailable";
    if (list && (jumpScrollTargetRef.current === jumpKey
      ? isTimelineJumpTargetLanded(current, container, target)
      : !isHeadingJump && jumpStartRef.current.wasInView && timelineRowIsInFullView(current.focusEl, container))) {
      holdLanded(current.rowEl);
      return "landed";
    }
    scrollTimelineJumpTarget({ list, index, container, target, current, resolveTarget });
    if (list) jumpScrollTargetRef.current = jumpKey;
    const placed = list ? resolveTarget() : current;
    if (isTimelineJumpTargetLanded(placed, container, target)) {
      holdLanded(placed.rowEl);
      return "landed";
    }
    return "settling";
  });

  useLayoutEffect(() => {
    timelineJumpRef.current = { scrollToMessage };
    return () => { timelineJumpRef.current = null; };
  }, [scrollToMessage, timelineJumpRef]);

  const olderPrefetchThresholdPx = Math.max(
    2_400,
    Math.round((timelineScrollRoot?.clientHeight ?? 800) * 3),
  );
  const lastObservedTimelineScrollTopRef = useRef(0);

  const armPrependSettle = useCallback(() => {
    cancelPrependSettle();
    prependSettlingRef.current = true;
    prependSettleFramesRef.current.f1 = requestAnimationFrame(() => {
      prependSettleFramesRef.current.f2 = requestAnimationFrame(() => {
        prependSettlingRef.current = false;
      });
    });
  }, [cancelPrependSettle]);

  const requestOlderHistoryIfEligible = useStableCallback(() => {
    if (
      loading ||
      olderLoading ||
      olderLoadFailed ||
      prependSettlingRef.current ||
      !hasOlderMessages ||
      timeline.length === 0 ||
      !timelineUserGestureRef.current
    ) return;
    // Arm settle synchronously before firing `onNearTop` so a synchronous RAM
    // staged-page prepend cannot chain into a second load on the immediate scroll event.
    postPrependWaitForUpwardGestureRef.current = true;
    armPrependSettle();
    stableOnNearTop();
  });

  const handleTimelineScrollGesture = useStableCallback(() => {
    timelineUserGestureRef.current = true;
    postPrependWaitForUpwardGestureRef.current = false;
    cancelAutoFillPin();
    stableOnScrollGesture();
    if (timelineScrollRoot && timelineScrollRoot.scrollTop <= olderPrefetchThresholdPx) {
      requestOlderHistoryIfEligible();
    }
  });
  const handleTimelineScrollStart = useStableCallback(() => { if (settling) handleOpeningSettled(); });
  const handleTimelineKeyDown = useStableCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowUp" || event.key === "PageUp" || event.key === "Home") {
      handleTimelineScrollGesture();
      handleTimelineScrollStart();
    }
  });
  const handleTimelinePointerDown = useStableCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.currentTarget;
    if (event.target === target && event.clientX >= target.getBoundingClientRect().left + target.clientWidth) {
      handleTimelineScrollGesture();
      handleTimelineScrollStart();
    }
  });

  const { prependedCount, nextFirstItemIndex: nextTimelineFirstItemIndex } = resolveNextFirstItemIndex(
    previousTimelineRef.current, channel?.id, rows, timelineFirstItemIndex,
  );
  const nonTailStructureChanged = hasNonTailRowStructureChange(
    previousTimelineRef.current, channel?.id, rows,
  );
  const autoFillBottomPin =
    !opening &&
    autoFillBottomPinRef.current &&
    !timelineUserGestureRef.current &&
    wasNearBottomRef.current;
  if (
    !autoFillBottomPin &&
    (prependedCount > 0 || (nonTailStructureChanged && !opening && (!wasNearBottomRef.current || timelineUserGestureRef.current)))
  ) {
    readingAnchor.snapshot(rows);
  }
  useLayoutEffect(() => {
    previousTimelineRef.current = {
      channelId: channel?.id,
      itemIds: rows.map((m) => m.id),
      itemMemberKeys: rows.map(timelineRowMemberKeys),
    };
    const isPrependCommit = prependedCount > 0 || (nonTailStructureChanged && !opening);
    if (prependedCount > 0) {
      // Hold near-top pagination until Virtuoso's 2-frame prepend `scrollBy` +
      // `recalcInProgress` settle completes so pre-shift `scrollTop` cannot chain
      // a runaway second page load. Stored in a ref so the synchronous
      // `setTimelineFirstItemIndex` re-render below never cancels the settle guard.
      postPrependWaitForUpwardGestureRef.current = true;
      armPrependSettle();
    }
    if (autoFillBottomPin && isPrependCommit) {
      cancelAutoFillPin();
      readingAnchor.release();
      const pinBottom = () => {
        if (timelineUserGestureRef.current || !timelineScrollRoot) return;
        timelineVirtuosoRef.current?.scrollToIndex({ index: "LAST", align: "end" });
        scrollTimelineToBottom(timelineScrollRoot, messagesEndRef.current);
      };
      pinBottom();
      autoFillPinFramesRef.current.f1 = requestAnimationFrame(() => {
        pinBottom();
        autoFillPinFramesRef.current.f2 = requestAnimationFrame(pinBottom);
      });
      if (nextTimelineFirstItemIndex !== timelineFirstItemIndex) setTimelineFirstItemIndex(nextTimelineFirstItemIndex);
      return;
    }
    readingAnchor.apply(rows, {
      resolveRowId: (rowId) => {
        if (!rowId.startsWith("message:")) return rowId;
        if (rows.some((row) => messageAnchorId(row) === rowId)) return rowId;
        const rawId = rowId.slice("message:".length);
        const hostRow = rows.find((row) => timelineRowMemberKeys(row).includes(rawId));
        return (hostRow && messageAnchorId(hostRow)) || rowId;
      },
      onMissingAnchor: (rowId, offset) => {
        const list = timelineVirtuosoRef.current;
        if (!list || !rowId.startsWith("message:")) return;
        const rawId = rowId.slice("message:".length);
        const index = rows.findIndex(
          (row) => messageAnchorId(row) === rowId || timelineRowMemberKeys(row).includes(rawId),
        );
        if (index < 0) return;
        list.scrollToIndex({ index, align: "start", offset: -Math.round(offset) });
      },
    });
    if (nextTimelineFirstItemIndex !== timelineFirstItemIndex) setTimelineFirstItemIndex(nextTimelineFirstItemIndex);
  }, [
    armPrependSettle,
    autoFillBottomPin,
    cancelAutoFillPin,
    channel?.id,
    messagesEndRef,
    nextTimelineFirstItemIndex,
    nonTailStructureChanged,
    opening,
    prependedCount,
    readingAnchor,
    rows,
    timelineFirstItemIndex,
    timelineScrollRoot,
  ]);

  const hasTimelineRows = timeline.length > 0;
  // When an initial 10-message tail folds/filters down to fewer lines than the
  // viewport while older history exists, automatically fill the viewport using
  // the pre-warmed older page while keeping the newest messages anchored at the bottom.
  useEffect(() => {
    if (
      !hasOlderMessages ||
      loading ||
      olderLoading ||
      olderLoadFailed ||
      opening ||
      settling ||
      !hasTimelineRows ||
      !timelineScrollRoot ||
      timelineUserGestureRef.current ||
      !wasNearBottomRef.current
    ) return;
    if (autoFillStateRef.current.channelId !== channel?.id) {
      autoFillStateRef.current = { channelId: channel?.id, count: 0 };
    }
    if (autoFillStateRef.current.count >= 2) return;
    let cancelled = false;
    let f1 = 0;
    let f2 = 0;
    f1 = requestAnimationFrame(() => {
      if (cancelled) return;
      f2 = requestAnimationFrame(() => {
        if (
          cancelled ||
          prependSettlingRef.current ||
          timelineUserGestureRef.current ||
          !wasNearBottomRef.current ||
          autoFillStateRef.current.count >= 2
        ) return;
        if (timelineScrollRoot.scrollHeight <= timelineScrollRoot.clientHeight + 120) {
          autoFillStateRef.current.count += 1;
          autoFillBottomPinRef.current = true;
          stableOnNearTop();
        }
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(f1);
      cancelAnimationFrame(f2);
    };
  }, [
    channel?.id,
    hasOlderMessages,
    hasTimelineRows,
    loading,
    olderLoadFailed,
    olderLoading,
    opening,
    rows.length,
    settling,
    stableOnNearTop,
    timelineScrollRoot,
  ]);

  // Chained near-top pagination after a page finishes or eligibility arrives:
  // wait 3 frames so Virtuoso's 2-frame prepend `scrollBy` + `recalcInProgress`
  // settle updates `scrollTop` before checking whether the reader is still near top.
  useEffect(() => {
    if (
      !hasOlderMessages ||
      loading ||
      olderLoading ||
      olderLoadFailed ||
      opening ||
      !hasTimelineRows ||
      !timelineScrollRoot ||
      !timelineUserGestureRef.current
    ) return;
    let cancelled = false;
    let f1 = 0;
    let f2 = 0;
    let f3 = 0;
    f1 = requestAnimationFrame(() => {
      if (cancelled) return;
      f2 = requestAnimationFrame(() => {
        if (cancelled) return;
        f3 = requestAnimationFrame(() => {
          if (cancelled || prependSettlingRef.current) return;
          if (postPrependWaitForUpwardGestureRef.current && timelineScrollRoot.scrollTop > 200) return;
          const postPrependTopThresholdPx = Math.round((timelineScrollRoot.clientHeight || 800) * 0.5);
          if (timelineScrollRoot.scrollTop <= postPrependTopThresholdPx) {
            requestOlderHistoryIfEligible();
          }
        });
      });
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(f1);
      cancelAnimationFrame(f2);
      cancelAnimationFrame(f3);
    };
  }, [hasOlderMessages, hasTimelineRows, loading, olderLoadFailed, olderLoading, olderPrefetchThresholdPx, opening, requestOlderHistoryIfEligible, timeline.length, timelineScrollRoot]);

  const handleTimelineAtTopStateChange = useStableCallback((atTop: boolean) => {
    if (atTop && !postPrependWaitForUpwardGestureRef.current) requestOlderHistoryIfEligible();
  });

  const pendingVisibleScopeRef = useRef<{ channelId: string; invocationIds: string[]; agentIds: string[] } | null>(null);
  const visibleScopeSeededChannelRef = useRef<string | undefined>(undefined);
  const visibleScopeTimerRef = useRef<number | null>(null);
  const flushVisibleScopes = useCallback(() => {
    if (visibleScopeTimerRef.current !== null) {
      window.clearTimeout(visibleScopeTimerRef.current);
      visibleScopeTimerRef.current = null;
    }
    const pending = pendingVisibleScopeRef.current;
    if (!pending) return;
    pendingVisibleScopeRef.current = null;
    startTransition(() => {
      setVisibleInvocationScope((prev) => heldScope(prev, pending.channelId, pending.invocationIds));
      setVisibleAgentScope((prev) => heldScope(prev, pending.channelId, pending.agentIds));
    });
  }, []);
  useEffect(() => () => {
    if (visibleScopeTimerRef.current !== null) {
      window.clearTimeout(visibleScopeTimerRef.current);
      visibleScopeTimerRef.current = null;
    }
    pendingVisibleScopeRef.current = null;
  }, [channel?.id]);

  const handleTimelineItemsRendered = useStableCallback((items: ListItem<TimelineItem>[]) => {
    if (channel?.id) {
      const { invocationIds, agentIds } = collectVisibleRowScopes(items, timelineById);
      pendingVisibleScopeRef.current = { channelId: channel.id, invocationIds, agentIds };
      if (visibleScopeSeededChannelRef.current !== channel.id) {
        visibleScopeSeededChannelRef.current = channel.id;
        flushVisibleScopes();
      } else {
        if (visibleScopeTimerRef.current !== null) window.clearTimeout(visibleScopeTimerRef.current);
        visibleScopeTimerRef.current = window.setTimeout(flushVisibleScopes, 150);
      }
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
  const coEditBaselineCache = useMemo(
    () => (channel?.id || token ? new Map<string, string | null>() : new Map<string, string | null>()),
    [channel?.id, token],
  );
  const sharedRowProps = useMemo(() => ({
    onRetryAgentLaunch: retryAgentLaunch, compactLayout, onHandleApprovalInSidePanel,
    onMarkDone: hasOnMarkDone ? stableOnMarkDone : undefined,
    currentUserIdentityId, token, mediaStore, isJoined, coEditBaselineCache,
    onReact: stableOnReact, onEdit: stableOnEdit, onRecall: stableOnRecall,
    onUnsentAction: stableOnUnsentAction, onOpenThread: stableOnOpenThread,
    onMentionSender: stableOnMentionSender, onRebornSender: stableOnRebornSender,
    onQuestionnaireAnswer: stableOnQuestionnaireAnswer, onOpenAgentTrace: stableOnOpenAgentTrace,
    onOpenHumanProfile: stableOnOpenHumanProfile, onOpenInternalAppLink: stableOnOpenInternalAppLink,
  }), [
    retryAgentLaunch, compactLayout, onHandleApprovalInSidePanel, hasOnMarkDone, stableOnMarkDone, currentUserIdentityId, token, mediaStore, isJoined,
    coEditBaselineCache,
    stableOnReact, stableOnEdit, stableOnRecall, stableOnUnsentAction, stableOnOpenThread,
    stableOnMentionSender, stableOnRebornSender, stableOnQuestionnaireAnswer, stableOnOpenAgentTrace,
    stableOnOpenHumanProfile, stableOnOpenInternalAppLink,
  ]);
  const timelineHeader = useMemo(() => (
    <div data-timeline-rise-row="">
      {mobileHeaderSlot && <div className="md:hidden">{mobileHeaderSlot}</div>}
      <div className={cn(TIMELINE_TOP_PADDING_CLASS_NAME, !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME)}>
      {error && <div className="mx-[var(--mobile-content-inset,1.75rem)] mb-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive md:mx-[var(--app-doc-inset,1.25rem)]">{error}</div>}
      {hasOlderMessages && (
        <div
          data-testid="older-history-loader"
          className="mb-3 flex min-h-8 items-center gap-3 px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]"
          role={olderLoading ? "status" : undefined}
          aria-label={olderLoading ? "Loading older messages" : undefined}
        >
          <span className="h-px flex-1 bg-border/60" aria-hidden="true" />
          {olderLoading ? (
            <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              <span>Loading earlier messages…</span>
              <span className="app-content-skeleton-line" data-width="short" aria-hidden="true" />
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                timelineUserGestureRef.current = true;
                stableOnNearTop();
              }}
              className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/80 px-2.5 py-0.5 text-xs font-medium text-muted-foreground transition-colors hover:border-border hover:bg-muted/60 hover:text-foreground"
            >
              <ChevronUp className="size-3.5" aria-hidden="true" />
              <span>Earlier messages</span>
            </button>
          )}
          <span className="h-px flex-1 bg-border/60" aria-hidden="true" />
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
      <FlowTimelineMemoryHeader
        documentHeaderSlot={documentHeaderSlot}
        channelId={channel?.id ?? null}
        headerEntries={linkedMemoryAssignment.headerEntries}
        canWriteFlow={isJoined}
      />
      </div>
    </div>
  ), [mobileHeaderSlot, compactLayout, inPageMargin, error, hasOlderMessages, olderLoading, stableOnNearTop, threadRootMessage, threadRootChannel, sharedRowProps, documentHeaderSlot, channel, linkedMemoryAssignment.headerEntries, isJoined]);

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
      const persistedMeta = persistedWorkByInstance.get(actor.actorId);
      const persistedWork = actor.persistedWork ?? persistedMeta?.activity;
      const workMessageId = actor.workMessageId ?? persistedMeta?.messageId;
      const rect = event.currentTarget.getBoundingClientRect();
      const face: FaceOf = actor.face ?? cursorDirectory.faces.get(`agent:${actor.actorId}`) ?? {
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
          color: actor.color,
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
  const humanCursorsByBlock = useMemo(
    () => activeWorkingCursorsByBlock(
      workingCursors.filter((record) => record.actor.kind === "user" && !commentPlacedUserIds.has(record.actor.id)),
      { excludeUserId: viewerUserId },
    ),
    [workingCursors, commentPlacedUserIds, viewerUserId],
  );
  const cursorPartition = useWorkingCursorViewportPartition(
    timelineScrollRoot,
    rows,
    effectiveWorkingCursors,
    { excludeUserId: viewerUserId, hasOlderMessages, blockAliases: filteredBlockAliases },
  );
  const recentOffscreenUpdates = useRecentOffscreenUpdates({
    channelId: channel?.id,
    opening,
    scrollRoot: timelineScrollRoot,
    rows,
    currentUserIdentityId,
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
  const aboveOffscreenItems = useMemo(
    () => buildOffscreenActivityItems({
      records: cursorPartition.above,
      recentUpdates: recentOffscreenUpdates,
      direction: "above",
      viewerUserId,
      actorColors: workingCursorColors,
      anchorXByActor: cursorPartition.anchorXByActor,
      persistedWorkStartedAtByInstance,
      resolveActor: resolveOffscreenActor,
    }),
    [
      cursorPartition.above,
      cursorPartition.anchorXByActor,
      persistedWorkStartedAtByInstance,
      recentOffscreenUpdates,
      viewerUserId,
      workingCursorColors,
      resolveOffscreenActor,
    ],
  );
  const belowOffscreenItems = useMemo(
    () => buildOffscreenActivityItems({
      records: cursorPartition.below,
      recentUpdates: recentOffscreenUpdates,
      direction: "below",
      viewerUserId,
      actorColors: workingCursorColors,
      anchorXByActor: cursorPartition.anchorXByActor,
      persistedWorkStartedAtByInstance,
      resolveActor: resolveOffscreenActor,
    }),
    [
      cursorPartition.below,
      cursorPartition.anchorXByActor,
      persistedWorkStartedAtByInstance,
      recentOffscreenUpdates,
      viewerUserId,
      workingCursorColors,
      resolveOffscreenActor,
    ],
  );
  const cursorAssignmentCacheRef = useRef(
    new Map<
      string,
      {
        readonly agentCursors: ReturnType<typeof agentCursorsByBlock.get>;
        readonly humanRecords: ReturnType<typeof humanCursorsByBlock.get>;
        readonly row: TimelineItem;
        readonly viewerUserId: string | null | undefined;
        readonly workingCursorColors: typeof workingCursorColors;
        readonly cursorDirectory: typeof cursorDirectory;
        readonly cursorAssignment: ReturnType<typeof resolveBlockCursorAssignment> | undefined;
        readonly blockSelections: ReturnType<typeof collaborativeSelectionsForBlock> | undefined;
      }
    >(),
  );
  const resolveTimelineRowCursors = (message: TimelineItem) => {
    const messageKey = message.messageId || message.id;
    const blockAgentSlots = agentCursorsByBlock.get(messageKey)
      ?? (message.id !== messageKey ? agentCursorsByBlock.get(message.id) : undefined);
    const blockHumanRecords = humanCursorsByBlock.get(messageKey)
      ?? (message.id !== messageKey ? humanCursorsByBlock.get(message.id) : undefined);
    const hasAnyCursor = Boolean((blockAgentSlots && blockAgentSlots.length > 0) || (blockHumanRecords && blockHumanRecords.length > 0));
    if (!hasAnyCursor) {
      cursorAssignmentCacheRef.current.delete(messageKey);
      return { messageKey, cursorAssignment: undefined, blockSelections: undefined };
    }
    const cached = cursorAssignmentCacheRef.current.get(messageKey);
    if (
      cached
      && cached.agentCursors === blockAgentSlots
      && cached.humanRecords === blockHumanRecords
      && cached.row === message
      && cached.viewerUserId === viewerUserId
      && cached.workingCursorColors === workingCursorColors
      && cached.cursorDirectory === cursorDirectory
    ) {
      return {
        messageKey,
        cursorAssignment: cached.cursorAssignment,
        blockSelections: cached.blockSelections,
      };
    }
    const cursorAssignment = resolveBlockCursorAssignment({
      row: message,
      agentCursors: blockAgentSlots,
      humanRecords: blockHumanRecords,
      viewerUserId,
      workingCursorColors,
      cursorDirectory,
    });
    const blockPresenceRecords = cursorAssignment.blockPresenceRecords;
    const blockSelections = blockPresenceRecords && blockPresenceRecords.length > 0
      ? collaborativeSelectionsForBlock(blockPresenceRecords, {
          actorColors: workingCursorColors,
          resolveActorName: (record) =>
            resolveCursorActorName(record)
            ?? (record.actor.kind === "agent" && message.senderInstanceId === record.actor.id ? message.author : undefined),
        })
      : undefined;
    const stableAssignment = cached?.cursorAssignment && sameValue(cached.cursorAssignment, cursorAssignment)
      ? cached.cursorAssignment
      : cursorAssignment;
    const stableSelections = cached && sameValue(cached.blockSelections, blockSelections)
      ? cached.blockSelections
      : blockSelections;
    cursorAssignmentCacheRef.current.set(messageKey, {
      agentCursors: blockAgentSlots,
      humanRecords: blockHumanRecords,
      row: message,
      viewerUserId,
      workingCursorColors,
      cursorDirectory,
      cursorAssignment: stableAssignment,
      blockSelections: stableSelections,
    });
    return { messageKey, cursorAssignment: stableAssignment, blockSelections: stableSelections };
  };
  const handleTimelineAttachedCursorClick = useCallback(
    (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) =>
      handleCursorFlagClick(toCursorFlagActor(cursor), event),
    [handleCursorFlagClick],
  );
  const localCommentCursor = useMemo(() => {
    const label = cursorDirectory.names.get(`user:${viewerUserId}`) ?? "You";
    const face: FaceOf = cursorDirectory.faces.get(`user:${viewerUserId}`)
      ?? { kind: "user", id: viewerUserId, name: label };
    return { label, color: localCrdtUserColor, face };
  }, [cursorDirectory, localCrdtUserColor, viewerUserId]);
  const {
    resolveRowCommentState,
    renderInlineCommentSlot,
  } = useChannelInlineComments({
    channel,
    token,
    isJoined,
    inPageMargin,
    mediaStore,
    composeContext,
    activeReductionComposer,
    setActiveReductionComposer,
    messageById,
    threadById: inlineComments.threadById,
    threadsByTarget: inlineComments.threadsByTarget,
    cursorsByThread: commentCursorsByThread,
    localCursor: localCommentCursor,
    onCursorClick: handleTimelineAttachedCursorClick,
    onEdit: stableOnEdit,
    onUnsentAction: stableOnUnsentAction,
    onPromoteCommentToChannel,
    onOpenInternalAppLink: stableOnOpenInternalAppLink,
  });

  const renderLeafTimelineRow = (
    _index: number,
    message: TimelineItem,
    options?: { readonly insideFold?: boolean },
  ) => {
    const { messageKey, cursorAssignment, blockSelections } = resolveTimelineRowCursors(message);
    const hasWorkingCursor = cursorAssignment?.hasWorkingCursor ?? false;
    const primaryWorkingCursor = cursorAssignment?.primaryWorkingCursor;
    const extraActiveCursors = cursorAssignment?.extraActiveCursors;
    const parkedCursors = cursorAssignment?.parkedCursors;
    const coEditEditorColor = isPendingHumanCoEdit(message) && message.editedBy
      ? resolveWorkingCursorColor(
          {
            kind: "user",
            id: message.editedBy.userId || message.editedBy.identityId || message.editedBy.label || "editor",
            name: message.editedBy.label,
          },
          workingCursorColors,
        )
      : undefined;
    const rowCommentThreads = message.messageId ? inlineComments.threadsByTarget.get(message.messageId) : undefined;
    const { openReductionAnchors } = resolveRowCommentState(message.messageId, rowCommentThreads);
    const rowCommentKey = commentItemIdentity(message);
    const isOrphanCommentRow = Boolean(rowCommentKey && inlineComments.threadById.has(rowCommentKey));
    const readingRecord = cursorAssignment?.readingRecord;
    const readingFocus: ReadingFocusDescriptor | undefined = readingRecord
      ? (() => {
          const explicitSelection = extractWorkingPresenceSelection(readingRecord);
          const actorName = resolveCursorActorName(readingRecord)
            ?? (readingRecord.actor.kind === "agent" && message.senderInstanceId === readingRecord.actor.id ? message.author : undefined)
            ?? readingRecord.actor.name
            ?? readingRecord.actor.id;
          return {
            actorId: readingRecord.actor.id,
            actorName,
            color: resolveWorkingCursorColor(
              { kind: readingRecord.actor.kind, id: readingRecord.actor.id, name: actorName },
              workingCursorColors,
            ),
            since: readingRecord.since,
            ...explicitSelection,
          };
        })()
      : undefined;
    const waitsOnReader = Boolean(message.messageId && message.messageId === channelWaitingMessageId(channel));
    const isWriteTarget = Boolean(
      writeTargetMessageId && (message.messageId === writeTargetMessageId || message.id === writeTargetMessageId),
    );
    const isJumpHighlighted = Boolean(
      highlightMessageId
        && (message.messageId === highlightMessageId || message.connectorResults?.some((r) => r.messageId === highlightMessageId)),
    );
    const hasInsetLine = isWriteTarget;
    const rowActivity = message.recalledAt ? undefined : timelineItemActivity(message);
    const isWorkRow = rowActivity?.kind === "work";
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
      const groupJumpHighlighted = Boolean(
        highlightMessageId && groupCalls.some((call) =>
          call.messageId === highlightMessageId
          || call.connectorResults?.some((receipt) => receipt.messageId === highlightMessageId)),
      );
      const groupAttachedCursors = collectBlockAttachedCursors(
        primaryWorkingCursor,
        extraActiveCursors,
        parkedCursors,
      );
      return (
        <div
          key={message.id}
          {...rowTrackingProps}
          data-working-cursor-active={hasWorkingCursor ? "true" : undefined}
          className="flow-root"
        >
          <ConnectorCallsFoldRow
            message={message}
            calls={groupCalls}
            expanded={groupExpanded}
            compactLayout={compactLayout}
            inPageMargin={inPageMargin}
            insideFold={Boolean(options?.insideFold)}
            isJumpHighlighted={groupJumpHighlighted}
            onToggle={toggleAutoFoldGroup}
            renderItem={(child) => renderLeafTimelineRow(_index, { ...child, continuation: true }, { insideFold: true })}
          />
          {groupAttachedCursors.length > 0 && (
            <div
              className={cn(
                !compactLayout && !inPageMargin && !options?.insideFold && DOCUMENT_COLUMN_CLASS_NAME,
                options?.insideFold
                  ? (compactLayout ? "pl-3 pr-4" : "pl-3 pr-[var(--mobile-content-inset,1.75rem)] md:pr-[var(--app-doc-inset,1.25rem)]")
                  : (compactLayout ? "px-4" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]"),
                "pb-1",
              )}
            >
              <BlockAttachedCursors
                blockId={messageKey}
                cursors={groupAttachedCursors}
                onCursorClick={handleTimelineAttachedCursorClick}
              />
            </div>
          )}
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
    const isLiveEditingRow = Boolean(message.messageId && activeLiveEdit?.blockId === message.messageId);
    const remoteEditDraft = message.messageId
      ? remoteEditDraftForBlock(liveBlockDrafts, message.messageId, viewerUserId)
      : undefined;
    const remoteEditPresentation = remoteEditDraft ? resolveRemoteDraftPresentation(remoteEditDraft) : undefined;
    const remoteInsertsAfter = message.messageId ? remoteInsertDraftsMap.get(message.messageId) : undefined;
    const isInsertingAtBlock = Boolean(message.messageId && activeLiveInsert && liveInsertVisualAnchorId === message.messageId);
    const isFlowSelectedRow = flowAllSelected && isCoEditableFlowRow(message);
    return (
      <div key={message.id} className="flow-root">
      <div
        id={messageAnchorId(message)}
        {...rowTrackingProps}
        data-working-cursor-active={hasWorkingCursor ? "true" : undefined}
        data-mobile-write-target={isWriteTarget ? "true" : undefined}
        data-flow-all-selected={isFlowSelectedRow ? "true" : undefined}
        className={cn(
          !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
          isJumpHighlighted && MESSAGE_JUMP_HIGHLIGHT_CLASS_NAME,
          isFlowSelectedRow && "rounded-md bg-primary/10",
          (Boolean(message.connectorResults?.length) || hasInsetLine || hasWorkingCursor) && "relative",
          hasWorkingCursor && "group/cursor",
        )}
      >
        {isWriteTarget && (
          <span
            aria-hidden="true"
            data-write-target-line=""
            className="pointer-events-none absolute inset-y-1.5 left-[calc(var(--mobile-content-inset,1.75rem)-0.75rem)] z-10 w-[2.5px] rounded-full bg-[oklch(0.48_0.11_66)] md:left-[calc(var(--app-doc-inset,1.25rem)-0.75rem)]"
          />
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
          memoryEmbeds={inlineMemoryEmbedsByMessage.get(messageKey)}
          linkedMemory={linkedMemoryAssignment.byMessageId.get(messageKey)}
          agentStops={stopsByMessage.get(messageKey) ?? NO_STOPS}
          stopReceiptsLoaded={isStopCommand(message) ? agentLaunchQuery.data !== undefined || agentLaunchQuery.isError : true}
          invocationRejections={invocationRejectionsByMessage.get(messageKey) ?? NO_REJECTIONS}
          continuationInvocations={continuationsByMessage.get(messageKey) ?? NO_CONTINUATIONS}
          messageTargetEvidence={messageTargetEvidence.get(messageKey)}
          invocationTargets={invocationTargetsByMessage.get(messageKey)}
          launchStatusUnavailable={agentLaunchQuery.isError}
          onLaunchAnyway={launchAnyway} onRunCommand={onRunChannelCommand}
          onResendRefusedSummon={resendRefusedSummon} ownsRefusedSummon={ownsRefusedSummon}
          initiallyExpanded={isThread && _index < (threadRootMessage ? 1 : 2)}
          foldsDiscussionHead={inPageMargin}
          inPageMargin={inPageMargin}
          onWriteAtBlock={unifiedDocumentFlow && message.messageId ? stableOnWriteAtBlock : undefined}
          onRerunCommand={unifiedDocumentFlow && message.messageId && isReplCommandBlock(message.body) ? stableOnRerunCommand : undefined}
          isWriteTarget={isWriteTarget}
          isJumpHighlighted={isJumpHighlighted}
          waitsOnReader={waitsOnReader}
          attachedWorkRow={attachedWorkRow}
          hideAuthorGutter={Boolean(options?.insideFold)}
          workingCursor={primaryWorkingCursor}
          extraActiveCursors={extraActiveCursors && extraActiveCursors.length > 0 ? extraActiveCursors : undefined}
          collaborativeSelections={blockSelections && blockSelections.length > 0 ? blockSelections : undefined}
          coEditEditorColor={coEditEditorColor}
          openReductionAnchors={openReductionAnchors}
          renderInlineCommentSlot={openReductionAnchors || isOrphanCommentRow ? renderInlineCommentSlot : undefined}
          onStartInlineComment={isJoined && channel?.id && !inPageMargin && composeContext?.commitInlineBlock ? handleStartLiveEditorComment : undefined}
          readingFocus={readingFocus}
          parkedCursors={parkedCursors}
          onCursorFlagClick={handleCursorFlagClick}
          onJumpToMessage={stableOnJumpToMessage}
          turnContinued={continuedTurnFailures.has(message.id)}
          prReviewStates={message.githubSlip ? prReviewStates : undefined}
          liveEditActive={isLiveEditingRow}
          liveEditCaret={isLiveEditingRow ? activeLiveEdit?.caret : undefined}
          liveEditInitialBody={isLiveEditingRow ? activeLiveEdit?.initialBodyOverride : undefined}
          liveEditBaselineBody={isLiveEditingRow ? activeLiveEdit?.initialBaselineBody : undefined}
          liveEditSeed={isLiveEditingRow ? (activeLiveEdit?.seed ?? 0) : 0}
          liveEditCrdtConfig={isLiveEditingRow ? liveEditCrdtConfig : undefined}
          remoteEditDraft={remoteEditDraft && remoteEditPresentation ? { draft: remoteEditDraft, ...remoteEditPresentation } : undefined}
          onRequestLiveEdit={openLiveEditBlock}
          onPrewarmLiveEdit={prewarmBlockCrdt}
          onCancelLiveEdit={closeLiveEditBlock}
          onMergeBlockWithPrevious={isLiveEditingRow && message.messageId && !inPageMargin ? (currentBody: string): boolean => {
            if (!message.own || message.recalledAt) return false;
            const prev = findAdjacentCoEditableRow(rows, message.messageId!, "up");
            if (!prev?.messageId) return false;
            const { merged, joinOffset } = computeMergedBlockBody(prev.body, currentBody);
            if (channel?.id) crdtSessionPool.evict(channel.id, prev.messageId);
            if (currentBody.trim()) void stableOnEdit(prev, merged, { notifyAgents: true, baseBody: prev.body });
            stableOnRecall(message);
            openLiveEditBlock(prev.messageId, { kind: "offset", offset: joinOffset }, merged, merged);
            return true;
          } : undefined}
          onMergeBlockWithNext={isLiveEditingRow && message.messageId && !inPageMargin ? (currentBody: string): boolean => {
            const next = findAdjacentCoEditableRow(rows, message.messageId!, "down");
            if (!next?.messageId || !next.own || next.recalledAt) return false;
            const { merged, joinOffset } = computeMergedBlockBody(currentBody, next.body);
            if (channel?.id) crdtSessionPool.evict(channel.id, message.messageId!);
            if (next.body.trim()) void stableOnEdit(message, merged, { notifyAgents: true, baseBody: message.body });
            stableOnRecall(next);
            openLiveEditBlock(message.messageId!, { kind: "offset", offset: joinOffset }, merged, merged);
            return true;
          } : undefined}
          onSelectAllFlowDocument={isLiveEditingRow && !inPageMargin ? selectAllFlow : undefined}
          onNavigateAdjacentBlock={isLiveEditingRow && message.messageId && !inPageMargin ? (direction: "up" | "down", goalX: number): boolean => {
            const target = findAdjacentCoEditableRow(rows, message.messageId!, direction);
            if (!target?.messageId) {
              if (direction === "down" && onFocusTailComposer) {
                closeLiveEditBlock(message.messageId);
                onFocusTailComposer();
                return true;
              }
              return false;
            }
            openLiveEditBlock(target.messageId, { kind: "edge", edge: direction === "up" ? "bottom" : "top", goalX });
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
              <LiveBlockEditorWithCompose
                key={activeLiveInsert.draftId}
                draftId={activeLiveInsert.draftId}
                mode="insert"
                afterBlockId={activeLiveInsert.placement === "after" ? activeLiveInsert.anchorBlockId : undefined}
                underBlockId={activeLiveInsert.placement === "under" ? activeLiveInsert.anchorBlockId : undefined}
                initialBody={activeLiveInsert.initialBody ?? ""}
                initialCaret={activeLiveInsert.initialBody ? { kind: "end" } : { kind: "start" }}
                ariaLabel={activeLiveInsert.placement === "under" ? "Write under block" : "Write after block"}
                placeholder={activeLiveInsert.placement === "under" ? "Write under this block, or @agent…" : "Write a paragraph, or @agent…"}
                localCursorColor={localCrdtUserColor}
                onCommit={async (body, meta) => (
                  await commitActiveInsert(activeLiveInsert, activeLiveInsert.anchorBlockId, body, meta)
                )}
                onBindBlock={(blockId) => inlineInsertOwner.bindBlock(blockId)}
                onEditBoundBlock={(blockId, body, meta) => stableOnEdit(
                  resolveBoundTimelineItem(timeline, blockId, activeLiveInsert.anchorChannelId, currentUserIdentityId),
                  body,
                  buildBoundEditOptions(meta),
                )}
                onReleaseBoundBlock={(blockId) => inlineInsertOwner.release(blockId)}
                onCancel={closeLiveInsert}
                onMergeWithPrevious={(currentBody): boolean => {
                  const target = isCoEditableRow ? message : findAdjacentCoEditableRow(rows, message.messageId!, "up");
                  if (!target?.messageId) return false;
                  closeLiveInsert();
                  if (currentBody.trim().length > 0) {
                    const { merged, joinOffset } = computeMergedBlockBody(target.body, currentBody);
                    if (channel?.id) crdtSessionPool.evict(channel.id, target.messageId);
                    void stableOnEdit(target, merged, { notifyAgents: true, baseBody: target.body });
                    openLiveEditBlock(target.messageId, { kind: "offset", offset: joinOffset }, merged, merged);
                  } else {
                    openLiveEditBlock(target.messageId, { kind: "end" });
                  }
                  return true;
                }}
                onSelectAllDocument={!inPageMargin ? selectAllFlow : undefined}
                onNavigateAdjacent={(direction, goalX): boolean => {
                  const target = direction === "up"
                    ? (isCoEditableRow ? message : findAdjacentCoEditableRow(rows, message.messageId!, "up"))
                    : findAdjacentCoEditableRow(rows, message.messageId!, "down");
                  if (!target?.messageId) return false;
                  closeLiveInsert();
                  openLiveEditBlock(target.messageId, { kind: "edge", edge: direction === "up" ? "bottom" : "top", goalX });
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
    const { messageKey, cursorAssignment: foldCursorAssignment } = resolveTimelineRowCursors(message);
    const foldAttachedCursors = foldCursorAssignment
      ? collectBlockAttachedCursors(
          foldCursorAssignment.primaryWorkingCursor,
          foldCursorAssignment.extraActiveCursors,
          foldCursorAssignment.parkedCursors,
        )
      : [];
    const foldCompact = compactLayout || inPageMargin;
    return (
      <div
        key={message.id}
        id={messageAnchorId(message)}
        {...{ [TIMELINE_ROW_ID_ATTRIBUTE]: message.id }}
        ref={handleTimelineRowMount}
        data-working-cursor-active={foldCursorAssignment?.hasWorkingCursor ? "true" : undefined}
        data-exposure-channel={message.channelId ?? channel?.id}
        data-exposure-sequence={maxSeq > 0 ? maxSeq : undefined}
      >
        <PrLifecycleFoldRow
          entry={fold}
          compactLayout={foldCompact}
          onToggle={toggleAutoFoldGroup}
        />
        {foldAttachedCursors.length > 0 && (
          <div
            className={cn(
              !foldCompact && DOCUMENT_COLUMN_CLASS_NAME,
              foldCompact ? "px-4" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]",
              "pb-1",
            )}
          >
            <BlockAttachedCursors
              blockId={messageKey}
              cursors={foldAttachedCursors}
              onCursorClick={handleTimelineAttachedCursorClick}
            />
          </div>
        )}
      </div>
    );
  };

  const openingRowHeights = openingMeasure?.listKey === timelineListKey ? openingMeasure.rowHeights : undefined;
  const measuredRowHeights = openingRowHeights ? Array.from(openingRowHeights.values()) : [];
  const openingFallbackRowHeight = measuredRowHeights.length > 0
    ? measuredRowHeights.reduce((sum, h) => sum + h, 0) / measuredRowHeights.length : 64;

  // A first message still owned by its editor may already be in history.
  // Keep the focused host in place until there is a separate visible row.
  const tailInList = Boolean(tailDraftHost && rows.length > 0 && timelineScrollRoot);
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
    openBrowserFileInput(tailAttachInputRef.current);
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
    const pinTailInView = (force = false) => {
      const root = timelineScrollRef.current;
      if (!root) return;
      const maxScrollTop = Math.max(0, root.scrollHeight - root.clientHeight);
      if (!force && maxScrollTop - root.scrollTop <= 2) {
        wasNearBottomRef.current = true;
        return;
      }
      readingAnchor.setReadingMode(false);
      readingAnchor.release();
      // Only invoke Virtuoso's `scrollToIndex` when far above the tail: `align: "end"` on `"LAST"`
      // targets the row ABOVE the footer spacer, which otherwise pulls `scrollTop` upward and back
      // down on every arriving message and remounts rows at the top of the overscan window.
      if (rows.length > 0 && maxScrollTop - root.scrollTop > root.clientHeight) {
        timelineVirtuosoRef.current?.scrollToIndex({ index: "LAST", align: "end" });
      }
      root.scrollTop = root.scrollHeight;
      wasNearBottomRef.current = true;
    };
    // Wait for Frame 1 ResizeObserver (which runs after Frame 1 rAF) so Virtuoso
    // replaces its defaultItemHeight estimate with the new row's measured height
    // before we pin scrollTop; scrolling in Frame 1 rAF overshoots and remounts top rows.
    let frame2 = 0;
    const frame = window.requestAnimationFrame(() => {
      frame2 = window.requestAnimationFrame(() => pinTailInView());
    });
    const timer = window.setTimeout(() => pinTailInView(), 80);
    const timer2 = window.setTimeout(() => pinTailInView(), 220);
    return () => {
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(frame2);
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
    if (slot && tailDraftHost && tailInList && !openingRef.current) {
      adoptTimelineRowHost(slot, tailDraftHost);
    }
  }, [tailDraftHost, tailInList]);

  const { flowAllSelected, selectAllFlow } = useFlowAllSelection(rows, channel?.id, () => {
    setActiveLiveEdit(null);
    setActiveLiveInsert(null);
  });

  useEffect(() => {
    if (!timelineEditBridgeRef) return;
    timelineEditBridgeRef.current = {
      openBlockEdit: (blockId, caret, initialBodyOverride, initialBaselineBody) => {
        openLiveEditBlock(blockId, caret, initialBodyOverride, initialBaselineBody);
      },
      closeInlineDrafts: () => {
        setActiveLiveEdit(null);
        setActiveLiveInsert(null);
        setActiveReductionComposer(null);
      },
      focusLastCoEditable: (caret: LiveBlockCaretTarget) => {
        const last = findLastCoEditableRow(rows);
        if (!last?.messageId) return false;
        openLiveEditBlock(last.messageId, caret);
        return true;
      },
      mergeTailWithLastCoEditable: (tailBody: string) => {
        const last = findLastCoEditableRow(rows);
        if (!last?.messageId) return false;
        if (!tailBody.trim()) {
          openLiveEditBlock(last.messageId, { kind: "end" });
          return true;
        }
        const { merged, joinOffset } = computeMergedBlockBody(last.body, tailBody);
        if (channel?.id) crdtSessionPool.evict(channel.id, last.messageId);
        void stableOnEdit(last, merged, { notifyAgents: true, baseBody: last.body });
        openLiveEditBlock(last.messageId, { kind: "offset", offset: joinOffset }, merged, merged);
        return true;
      },
    };
    return () => {
      timelineEditBridgeRef.current = null;
    };
  }, [channel?.id, crdtSessionPool, openLiveEditBlock, rows, stableOnEdit, timelineEditBridgeRef]);

  const showDesktopTailTrigger = Boolean(desktopDocumentFlow && !effectiveTailSlot && !activeLiveInsert && onOpenTailDraft && channel && isJoined);
  const showDesktopTailRefocusSpacer = Boolean(desktopDocumentFlow && effectiveTailSlot && !activeLiveInsert && onOpenTailDraft && channel && isJoined);
  const showUnjoinedTailNotice = Boolean(desktopDocumentFlow && channel && !isJoined);
  const quietTailCueVisibleOnAll = compactLayout || inPageMargin;
  const openOrFocusTailDraft = useStableCallback(() => {
    if (!desktopDocumentFlow || !onOpenTailDraft || !channel || !isJoined) return;
    if (hasNonEmptyDocumentSelection()) return;
    if (effectiveTailSlot) {
      const editor = timelineScrollRoot?.querySelector<HTMLElement & {
        composerField?: {
          focus: () => void;
          value: string;
          setSelectionRange: (start: number, end: number) => void;
          focusEndWithoutCompletion?: () => void;
        };
      }>('[data-testid="document-tail-slot"] [data-live-block-editor]');
      if (editor) {
        const field = editor.composerField;
        if (field?.focusEndWithoutCompletion) {
          field.focusEndWithoutCompletion();
          return;
        }
        editor.focus();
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
  const tailAttentionElement = useMemo(() => (
    tailAgentCursors.length > 0 || (activeLiveMemoryItems.length > 0 && channel) ? (
      <div
        data-testid="channel-tail-attention-slot"
        className={cn(
          !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
          compactLayout ? "px-4 py-1.5" : "px-[var(--mobile-content-inset,1.75rem)] py-1.5 md:px-[var(--app-doc-inset,1.25rem)]",
          "flex flex-col gap-1.5",
        )}
      >
        {channel && activeLiveMemoryItems.length > 0 && (
          <FlowActiveMemoryCursorWindows items={activeLiveMemoryItems} channelId={channel.id} canWriteFlow={isJoined} className="mt-0" />
        )}
        {tailAgentCursors.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {tailAgentCursors.map((placed) => (
              <PageCollaborativeCursor
                key={`agent:${placed.instanceId}`}
                actorKey={`agent:${placed.instanceId}`}
                color={placed.descriptor.color}
                actorKind="agent"
                label={placed.descriptor.label}
                statusText={placed.descriptor.verbText}
                face={placed.descriptor.face}
                liveInstanceId={placed.descriptor.liveInstanceId}
                persistedWorkStartedAt={placed.descriptor.persistedWorkStartedAt}
                live={!placed.resting}
                parked={placed.resting}
                onFlagClick={(event) =>
                  handleCursorFlagClick(
                    {
                      actorKind: "agent",
                      actorId: placed.instanceId,
                      label: placed.descriptor.label,
                      statusText: placed.descriptor.verbText,
                      face: placed.descriptor.face,
                      color: placed.descriptor.color,
                    },
                    event,
                  )}
              />
            ))}
          </div>
        )}
      </div>
    ) : null
  ), [tailAgentCursors, activeLiveMemoryItems, channel, isJoined, compactLayout, inPageMargin, handleCursorFlagClick]);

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
              !quietTailCueVisibleOnAll && "md:hidden [@media(hover:none)]:block",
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
                data-live-block-attach-trigger="true"
                onClick={(event) => {
                  event.stopPropagation();
                  openTailMediaPicker();
                }}
                className={cn(
                  "-mr-1.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground/50 transition-colors hover:bg-muted/60 hover:text-foreground",
                  !quietTailCueVisibleOnAll && "md:hidden [@media(hover:none)]:inline-flex",
                )}
              >
                <ImagePlus className="size-4" aria-hidden="true" />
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
        {tailAttentionElement}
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
    tailAttentionElement, tailTriggerElement, showUnjoinedTailNotice, remoteInsertDraftsMap, resolveRemoteDraftPresentation, compactLayout, inPageMargin,
  ]);

  const computeTimelineItemKey = useCallback((_index: number, message: TimelineItem) => message.id, []);
  const timelineHeightEstimates = useMemo(
    () => rows.map((row) => openingMeasure?.rowHeights.get(row.id) ?? estimateTimelineRowHeight(row)),
    [openingMeasure?.rowHeights, rows],
  );
  const renderVirtuosoItem = (index: number, message: TimelineItem) => {
    const host = openingHosts.get(message.id);
    if (opening && (host || !settling)) return <div style={{ height: openingRowHeights?.get(message.id) ?? openingFallbackRowHeight }} />;
    return host
      ? <TimelineRowSlot host={host} onRelease={() => releaseOpeningHost(message.id)} />
      : renderTimelineRow(index, message);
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
            <CursorMotionScopeProvider scopeKey={channel?.id ?? null}>
            <div
              data-timeline-frame
              data-desktop-tail-flow={hasDesktopTailDraftFlow ? "true" : undefined}
              style={bottomDockReserveStyle}
              className="app-message-timeline-frame @container/doc-surface relative flex min-h-0 flex-1 flex-col"
            >
              {!inPageMargin && (
                <div
                  data-timeline-top-slot
                  data-open-redex-count={openRedexes.length || undefined}
                  className={cn(
                    "z-20 flex shrink-0 items-center justify-between gap-2 px-[var(--mobile-content-inset,1.75rem)] py-1.5 empty:hidden md:px-[var(--app-doc-inset,1.25rem)]",
                    !compactLayout && DOCUMENT_COLUMN_CLASS_NAME,
                  )}
                >
                  <WorkingCursorEdgeCounter
                    direction="above"
                    blockIds={cursorPartition.aboveBlockIds}
                    items={aboveOffscreenItems}
                    onJump={stableOnJumpToMessage}
                  />
                  {openRedexes.length > 0 && (
                    <button
                      type="button"
                      data-testid="open-redex-jump-pill"
                      onClick={jumpToNextOpenRedex}
                      className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_12%,transparent)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--m-ink-attention,var(--accent))] transition-colors hover:bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_20%,transparent)]"
                      title={openRedexes.map((entry) => entry.label).join(" · ")}
                    >
                      <span>{openRedexes.length} 项待处理</span>
                    </button>
                  )}
                </div>
              )}
              <div
                ref={setTimelineScrollRoot}
                data-document-tail-flow={hasDesktopTailDraftFlow ? "true" : undefined}
                onClick={handleTimelineCanvasClick}
                onPointerDown={handleTimelinePointerDown}
                onKeyDown={handleTimelineKeyDown}
                onTouchStart={handleTimelineScrollGesture}
                onTouchMove={handleTimelineScrollStart}
                onWheel={() => { handleTimelineScrollGesture(); handleTimelineScrollStart(); }}
                onScroll={(event) => {
                  const scrollTop = event.currentTarget.scrollTop;
                  const nearBottom = isTimelineNearBottom(event.currentTarget);
                  const movedUp = scrollTop < lastObservedTimelineScrollTopRef.current - 1;
                  lastObservedTimelineScrollTopRef.current = scrollTop;
                  wasNearBottomRef.current = nearBottom;
                  if (!opening && !settling && !nearBottom && movedUp) {
                    timelineUserGestureRef.current = true;
                    cancelAutoFillPin();
                  }
                  readingAnchor.setReadingMode(!opening && !settling && !nearBottom);
                  stableOnScrollPositionChange(nearBottom, scrollTop);
                  const postPrependTopThresholdPx = Math.round((event.currentTarget.clientHeight || 800) * 0.5);
                  const blockedByPostPrepend = postPrependWaitForUpwardGestureRef.current && (prependSettlingRef.current || scrollTop > 200);
                  if (!prependSettlingRef.current && movedUp && scrollTop <= 200) postPrependWaitForUpwardGestureRef.current = false;
                  if (!blockedByPostPrepend && ((movedUp && scrollTop <= olderPrefetchThresholdPx) || scrollTop <= postPrependTopThresholdPx)) {
                    requestOlderHistoryIfEligible();
                  }
                }}
                style={compactLayout ? ({ "--app-message-avatar-size": "2rem" } as CSSProperties) : undefined}
                className={cn(
                  "app-message-timeline min-h-0 flex-1 overflow-y-auto [overflow-anchor:none]",
                  hasWorkDock && "app-message-timeline-work-dock-offset",
                  compactLayout && "pt-2 [&_.rich-message]:text-[14px] [&_.rich-message]:leading-[1.68] [&_.app-message-meta_.app-shared-chip]:!bg-transparent [&_.app-message-meta_.app-shared-chip]:!px-1 [&_.app-message-meta_.app-shared-chip]:!text-[11px] [&_.app-message-meta_.app-shared-chip]:!shadow-none",
                  settling && "[&_[data-testid=virtuoso-item-list]]:invisible",
                )}
              >
                {!draftChannelMode && loading && !hasTimelineContent && (
                  <MessageTimelineSkeleton
                    messageCount={channel?.messageCount}
                    compactLayout={compactLayout}
                    reserveDesktopTail={showDesktopTailTrigger}
                  />
                )}
                {!draftChannelMode && !loading && !hasChannels && (
                  <EmptyConversation title="No flows yet" body="Start one with New flow, then mention an agent in it." />
                )}
                {!draftChannelMode && !loading && hasChannels && !channel && (
                  <EmptyConversation title="No conversation open" body="Pick one from the list, or start a new one." />
                )}
                {!draftChannelMode && !hasSuppressedTailBlock && !loading && hasChannels && channel && !hasTimelineContent && (
                  <div>
                    {mobileHeaderSlot && <div className="-mt-2 md:hidden">{mobileHeaderSlot}</div>}
                    {(documentHeaderSlot || linkedMemoryAssignment.headerEntries.length > 0) && (
                      <div className={cn(TIMELINE_TOP_PADDING_CLASS_NAME, !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME)}>
                        <FlowTimelineMemoryHeader
                          documentHeaderSlot={documentHeaderSlot}
                          channelId={channel.id}
                          headerEntries={linkedMemoryAssignment.headerEntries}
                          canWriteFlow={isJoined}
                        />
                      </div>
                    )}
                    <EmptyConversation title={`#${channelTitle(channel)}`} body={error || "No messages yet."} nothingSaid={!error} />
                    {tailAttentionElement}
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
                  <section
                    ref={emptyTailSlotRef}
                    data-tail-empty-slot=""
                    className={cn(
                      (draftChannelMode || hasSuppressedTailBlock)
                        && !tailInList
                        && !compactLayout
                        && !inPageMargin
                        && TIMELINE_TOP_PADDING_CLASS_NAME,
                    )}
                  />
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
                    initialTopMostItemIndex={{ index: initialOpeningAnchor.index, align: initialOpeningAnchor.align }}
                    heightEstimates={timelineHeightEstimates}
                    increaseViewportBy={compactLayout || timelineScrollRoot.clientWidth < 768 ? MOBILE_VIRTUAL_VIEWPORT_PRELOAD_PX : TIMELINE_VIRTUAL_VIEWPORT_PRELOAD_PX}
                    minOverscanItemCount={TIMELINE_VIRTUAL_MIN_OVERSCAN_ITEMS} atTopThreshold={olderPrefetchThresholdPx}
                    atTopStateChange={handleTimelineAtTopStateChange} computeItemKey={computeTimelineItemKey}
                    itemSize={exactTimelineRowHeight} itemsRendered={handleTimelineItemsRendered}
                    components={TIMELINE_VIRTUOSO_COMPONENTS} context={virtuosoContext} itemContent={renderVirtuosoItem}
                  />
                )}
              </div>
              {!inPageMargin && (belowOffscreenItems.length > 0 || cursorPartition.belowBlockIds.length > 0 || tailDraftBelowViewport) && (
                <nav
                  aria-label="Below view"
                  data-timeline-bottom-slot
                  className={cn(
                    "pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-center justify-end gap-2 px-[var(--mobile-content-inset,1.75rem)] py-1 md:px-[var(--app-doc-inset,1.25rem)] [&>*]:pointer-events-auto",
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
              <ReductionRequestSelectionPopover
                containerRef={timelineScrollRef}
                enabled={Boolean(isJoined && channel?.id && !inPageMargin && composeContext?.commitInlineBlock)}
                onStartAnnotation={(anchor) => {
                  const message = messageById.get(anchor.targetMessageId);
                  if (!message) return;
                  const range = selectedAnchorQuoteRange(
                    message.body, anchor.quote, anchor.passageStart, anchor.passageEnd, anchor.textBeforeSelection,
                  );
                  if (!range) return;
                  setActiveLiveEdit(null);
                  setActiveLiveInsert(null);
                  setActiveReductionComposer({ targetMessageId: anchor.targetMessageId, quote: anchor.quote, range });
                }}
              />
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
                  onInterrupt={
                    onInterruptAgentInstance
                      ? () => onInterruptAgentInstance(
                          openCursorPopover.details.name,
                          openCursorPopover.details.instanceId,
                        )
                      : undefined
                  }
                  onHandoff={
                    onHandoffCursorInstance
                      ? () => onHandoffCursorInstance(
                          openCursorPopover.details.instanceId,
                          openCursorPopover.details.name,
                        )
                      : undefined
                  }
                />
              )}
            </div>
            </CursorMotionScopeProvider>
        </MentionReadChannelScopeProvider>
      </AnsweredQuestionnairesProvider>
    </PageReferenceScopeProvider>
  );
});

const LiveBlockEditorWithCompose = function LiveBlockEditorWithCompose(
  props: Omit<ComponentProps<typeof LiveBlockEditor>, "completion" | "mentionCandidates" | "onUploadFile" | "onUploadImage">,
) {
  const composeContext = useContext(DocumentComposeContext);
  return (
    <LiveBlockEditor
      {...props}
      completion={composeContext?.completion}
      mentionCandidates={composeContext?.mentionCandidates}
      onUploadFile={composeContext?.uploadInlineImage}
      onUploadImage={composeContext?.uploadInlineImage}
    />
  );
};

const MessageRow = memo(function MessageRow({
  message,
  agentLaunches,
  pageEdits,
  memoryEmbeds,
  linkedMemory,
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
  contextOnly = false,
  initiallyExpanded = false,
  foldsDiscussionHead = false,
  inPageMargin = false,
  compactLayout = false,
  onWriteAtBlock,
  onRerunCommand,
  isWriteTarget = false,
  isJumpHighlighted = false,
  waitsOnReader = false,
  onMarkDone,
  attachedWorkRow = false,
  hideAuthorGutter = false,
  workingCursor,
  extraActiveCursors,
  collaborativeSelections,
  coEditEditorColor,
  coEditBaselineCache,
  openReductionAnchors,
  renderInlineCommentSlot,
  onStartInlineComment,
  readingFocus,
  parkedCursors,
  onCursorFlagClick,
  onJumpToMessage,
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
  onPrewarmLiveEdit,
  onCancelLiveEdit,
  onMergeBlockWithPrevious,
  onMergeBlockWithNext,
  onSelectAllFlowDocument,
  onNavigateAdjacentBlock,
  currentUserIdentityId,
  channel,
  token,
  mediaStore,
  isJoined,
  onReact,
  onEdit,
  onRecall,
  onUnsentAction,
  onOpenThread,
  onMentionSender,
  onRebornSender,
  reborningSender,
  onQuestionnaireAnswer,
  onOpenAgentTrace,
  onOpenHumanProfile,
  onOpenInternalAppLink,
}: {
  message: TimelineItem;
  agentLaunches: readonly SerializedAgentLaunch[];
  pageEdits?: readonly PageMessageEdit[];
  memoryEmbeds?: readonly InlineMemoryEmbedTarget[];
  linkedMemory?: FlowMessageMemoryBundle;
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
  contextOnly?: boolean;
  initiallyExpanded?: boolean;
  foldsDiscussionHead?: boolean;
  inPageMargin?: boolean;
  compactLayout?: boolean;
  onWriteAtBlock?: (message: TimelineItem) => void;
  onRerunCommand?: (message: TimelineItem) => void;
  isWriteTarget?: boolean;
  isJumpHighlighted?: boolean;
  waitsOnReader?: boolean;
  onMarkDone?: (channelId: string) => void;
  attachedWorkRow?: boolean;
  hideAuthorGutter?: boolean;
  workingCursor?: InlineRowCursorDescriptor;
  extraActiveCursors?: readonly InlineRowCursorDescriptor[];
  collaborativeSelections?: readonly CollaborativeSelectionRange[];
  coEditEditorColor?: string;
  coEditBaselineCache?: Map<string, string | null>;
  openReductionAnchors?: readonly ReductionAnchorReference[];
  renderInlineCommentSlot?: InlineCommentSlotRenderFn;
  onStartInlineComment?: (targetMessageId: string, anchor: { readonly quote: string; readonly range: CommentDraftAnchor["range"] }) => void;
  readingFocus?: ReadingFocusDescriptor;
  parkedCursors?: readonly InlineRowCursorDescriptor[];
  onCursorFlagClick?: (
    actor: CursorFlagClickActor,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void;
  onJumpToMessage?: (messageId: string, sequence?: number) => void;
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
  onRequestLiveEdit?: (
    blockId: string,
    caret?: LiveBlockCaretTarget,
    initialBodyOverride?: string,
    initialBaselineBody?: string,
  ) => void;
  onPrewarmLiveEdit?: (blockId: string) => void;
  onCancelLiveEdit?: (blockId?: string) => void;
  onMergeBlockWithPrevious?: (currentBody: string) => boolean;
  onMergeBlockWithNext?: (currentBody: string) => boolean;
  onSelectAllFlowDocument?: () => boolean;
  onNavigateAdjacentBlock?: (direction: "up" | "down", goalX: number) => boolean;
  onOpenHumanProfile: (userId: string) => void;
} & MessageRowProps) {
  const rowScopeRef = useMountScope("visit", "message-row");
  const viewerUserId = currentUserIdentityId.replace(/^user:/, "");

  // A reply watched while it was written stays open once its message stands here, so it does not fold under its reader.
  const [expanded, setExpanded] = useState(initiallyExpanded || Boolean(message.writing));
  const [proofOpen, setProofOpen] = useState(false);
  const toggleProof = useCallback(() => setProofOpen((open) => !open), []);
  const proofGroups = useMemo(
    () => buildProofTermActorGroups(message.attachedWorkTraces, message.attachedConnectorTraces, message.ledgerEvaluationTraces),
    [message.attachedWorkTraces, message.attachedConnectorTraces, message.ledgerEvaluationTraces],
  );
  const proofSummary = useMemo(() => summarizeProofTermGroups(proofGroups), [proofGroups]);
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
  const [crdtCommittedBody, setCrdtCommittedBody] = useState<OptimisticBlockBodyState | null>(null);
  useEffect(() => {
    setCrdtCommittedBody(null);
  }, [message.messageId]);
  useEffect(() => {
    if (!crdtCommittedBody) return;
    if (
      message.body.trim() === crdtCommittedBody.body.trim()
      || (
        crdtCommittedBody.entityVersion !== undefined
        && message.entityVersion !== undefined
        && message.entityVersion > crdtCommittedBody.entityVersion
      )
    ) {
      setCrdtCommittedBody(null);
    }
  }, [crdtCommittedBody, message.body, message.entityVersion]);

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
  // A row for work in progress is a presence mark: who, and what they are doing now. Who owns the Instance,
  // its machine, model and effort do not change while it works, so they wait behind its name.
  const [liveIdentityOpen, setLiveIdentityOpen] = useState(false);
  const identityShown = !writing || liveIdentityOpen;
  // A reply being written is announced inline by its collaborative caret + ink wash (no duplicate "Writing" header line).
  const liveMark = null;
  // Unified `block_stream_v1` monotonic lattice overlay (single-writer DO truth).
  const blockStreamEntry = useBlockStreamEntry(!liveEditActive ? message.messageId : undefined);
  const blockStreamView = resolveBlockStreamView(blockStreamEntry, message.entityVersion);
  const blockStreamHandoffBody = !blockStreamView
    && blockStreamEntry?.status === "persisted"
    && blockStreamEntry.body.length > 0
    && message.body.length === 0
    ? blockStreamEntry.body
    : undefined;
  const optimisticCrdtBody = resolveOptimisticBlockBody(crdtCommittedBody, message, Date.now());
  const rawMessageBody = blockStreamView?.text
    ?? blockStreamHandoffBody
    ?? (!liveEditActive && remoteEditDraft ? remoteEditDraft.draft.body : undefined)
    ?? optimisticCrdtBody
    ?? message.body;
  const unifiedStream = useSmoothStreamState(
    !liveEditActive ? rawMessageBody : undefined,
    Boolean(blockStreamView?.streaming),
  );
  const messageBody = unifiedStream.text ?? rawMessageBody;
  const answerFrom = message.senderKind === "system" ? message.metadata?.nornAnswerFrom : undefined;
  const displayBody = normalizeMessageBodyForDisplay(
    foldsDiscussionHead ? foldedDiscussionBody(messageBody)
      : typeof answerFrom === "number" && answerFrom > 0 ? messageBody.slice(0, answerFrom) : messageBody,
    message.senderKind,
  );
  const nonOperationalRanges = useMemo(() => (/[@＠]/u.test(displayBody) ? nonOperationalMentionRanges(displayBody) : []), [displayBody]);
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
    launches: contextOnly ? [] : agentLaunches,
    ...(contextOnly || message.editedAt ? {} : { stops: agentStops, stopReceiptsLoaded }),
    rejections: contextOnly ? [] : invocationRejections,
    ...(controlInvocations.length ? { controls: controlInvocations } : {}),
    ...(!contextOnly && message.commandNotices ? { notices: message.commandNotices } : {}),
    ...(!contextOnly && !message.editedAt && message.interruptedInstances?.length ? { interrupts: message.interruptedInstances } : {}),
    continuations: contextOnly || message.editedAt ? [] : continuationInvocations,
    executions: contextOnly ? [] : messageTargetEvidence?.executions,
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
  const launchRejection = signedOutNotice || offlineNotice || turnFailure || quotaRetryId
    ? null : launchRejectionNoticeOf(hubMetadata, displayBody);
  const crossSpaceRead = crossSpaceReadMetadata(hubMetadata);
  const supportHandoff = supportHandoffCardOf(hubMetadata);
  useSupportAccessNoteRefresh(hubMetadata, message.body);
  const nornRequest = nornRequestMetadata(
    hubMetadata
    ?? (message.senderKind === "system" ? message.metadata : undefined)
    ?? (message.metadata?.kind === "xmatrix.questionnaire.v1" ? message.metadata : undefined),
  );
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

  const attachmentMediaContext = useCallback(() => ({
    client: productMessageAttachmentMediaClient,
    mediaStore,
    token,
    channelId: message.channelId ?? channel?.id,
    messageId: message.messageId,
    onUpdate: refreshAttachmentMedia,
  }), [channel?.id, mediaStore, message.channelId, message.messageId, refreshAttachmentMedia, token]);

  const resolveAttachmentMedia = useCallback(
    (attachment: ChannelAttachment): Promise<ChannelAttachment> =>
      resolveChannelAttachmentMedia(attachmentMediaContext(), attachment),
    [attachmentMediaContext],
  );

  const recoverAttachmentMedia = useCallback(async (attachment: ChannelAttachment): Promise<boolean> => {
    const recovered = await recoverChannelAttachmentStreamMedia(attachmentMediaContext(), attachment);
    if (!recovered) return false;
    setOpenAttachment((cur) => (cur?.id === attachment.id && mediaStore.active && !mediaStore.released
      ? { ...recovered, kind: presentationAttachmentKind(recovered) } : cur));
    return true;
  }, [attachmentMediaContext, mediaStore]);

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
      if (
        shouldEagerlyResolveMessageAttachment(attachment) &&
        relayV2AttachmentMediaIdentity(attachment) &&
        !attachmentSource(attachment)
      ) {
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
    const cached = mediaId ? resolvedMessageAttachmentMedia(mediaStore, mediaId) : undefined;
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
          <MediaDownloadProgress
            label={openProgress ? "Downloading video" : "Loading video"}
            progress={openProgress}
            className="app-media-skeleton-stage h-[min(64vh,28rem)] min-h-0 w-[min(72vw,40rem)] bg-black text-white/90"
          />
        ) : open.kind === "video" ? (
          <MediaPlayer kind="video" name={open.name} src={attachmentSource(open)} poster={open.thumbnailUrl}
            onRecoverSource={() => recoverAttachmentMedia(open)}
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
      const resolved = await resolveChannelAttachmentDownload(attachmentMediaContext(), attachment);
      if (!resolved) return;
      const anchor = document.createElement("a");
      anchor.href = resolved.href;
      anchor.download = attachmentDownloadName(resolved.attachment);
      anchor.click();
    } catch { /* row-level unavailable state remains visible */ }
  }

  const requestEdit = () => {
    if (!message.messageId) return;
    const editSeedBody = blockStreamView
      ? normalizeMessageBodyForDisplay(rawMessageBody, message.senderKind)
      : displayBody;
    const seedFromDisplay = channelEditSeedFromDisplay(
      Boolean(remoteEditDraft || blockStreamView !== undefined),
      editSeedBody !== message.body,
    );
    onRequestLiveEdit?.(
      message.messageId,
      { kind: "end" },
      seedFromDisplay ? editSeedBody : undefined,
      seedFromDisplay ? message.body : undefined,
    );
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
    if (!hasHover || recalled || isOutboundPending || liveEditActive || contextMenu) return;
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
    const { display, source, mediaLoadFailed, mediaProgress, width, height } = resolveMessageAttachmentPresentation(attachment, mediaStore);
    const attachmentCopied = copiedAttachmentId === attachment.id;
    const attachmentCopyFailed = failedAttachmentCopyId === attachment.id;
    const upload = message.uploads?.find((i) => i.id === attachment.id);
    const copyTitle = attachmentCopyLabel(attachment.name, attachmentCopyFailed, attachmentCopied);
    const imageSurfaceState = channelEditMediaSurfaceState(false, true, false, Boolean(source), mediaLoadFailed);
    return (
      <div key={attachment.id} className={cn("group/attachment relative min-w-0",
        (display.kind === "video" || display.kind === "markdown" || display.kind === "file") && "col-span-2 sm:col-span-3")}>
        {playableMediaKind(display.mimeType, display.name) === "audio" ? (
          <div data-inline-edit-bypass="true" className="app-paper-tile p-3">
            <div className="mb-2 truncate text-sm font-medium">{display.name}</div>
            {source ? <MediaPlayer kind="audio" src={source} name={display.name} onRecoverSource={() => recoverAttachmentMedia(display)} />
              : mediaLoadFailed ? <AttachmentMediaUnavailable />
              : <MediaDownloadProgress label={mediaProgress ? "Downloading audio" : "Loading audio"} progress={mediaProgress} className="min-h-16 text-muted-foreground" />}
            <button type="button" className="mt-2 text-xs text-primary underline" onClick={() => void downloadMessageAttachment(display)}>
              Download {display.name}
            </button>
          </div>
        ) : display.kind === "video" ? (
          <MessageVideoAttachment name={display.name} source={source} poster={display.thumbnailUrl}
            width={width} height={height} mediaLoadFailed={mediaLoadFailed} mediaProgress={mediaProgress}
            mediaStore={mediaStore} onOpen={() => void openMessageAttachment(display)}
            onDownload={() => void downloadMessageAttachment(display)}
            onRecoverSource={() => recoverAttachmentMedia(display)}
            unavailable={<AttachmentMediaUnavailable />}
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
            className={MESSAGE_IMAGE_ATTACHMENT_CLASS}>
            {upload && <SentUploadProgress upload={upload} media />}
            {imageSurfaceState === "media" ? <LoadingImage src={source} alt={display.name} className="block aspect-square w-full object-cover" />
              : imageSurfaceState === "unavailable" ? <AttachmentMediaUnavailable />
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
  const attachedCursors = useMemo(
    () => (recalled ? [] : collectBlockAttachedCursors(workingCursor, extraActiveCursors, parkedCursors)),
    [recalled, workingCursor, extraActiveCursors, parkedCursors],
  );
  const handleAttachedCursorClick = useCallback(
    (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => {
      onCursorFlagClick?.(toCursorFlagActor(cursor), event);
    },
    [onCursorFlagClick],
  );
  const cursorBlockId = message.messageId ?? message.id;
  let baseCardBody: ReactNode = null;
  let supportOfferInCard = false;
  if (onboardingStage) {
    baseCardBody = <OnboardingMessage stage={onboardingStage} spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId} />;
  } else if (supportHandoff) {
    baseCardBody = (
      <SupportHandoffCard card={supportHandoff} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel}
        body={<RichMessageContent body={displayBody} onOpenInternalAppLink={onOpenInternalAppLink} />} />
    );
  } else if (crossSpaceRead) {
    baseCardBody = <CrossSpaceReadCard request={crossSpaceRead} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel} />;
  } else if (nornRequest && channel) {
    const activeCardCursors: NornCardLiveCursor[] = attachedCursors.map((cursor) => ({
      actorKind: cursor.actorKind,
      actorId: cursor.actorId,
      color: cursor.color,
      label: cursor.label,
      verbText: cursor.verbText,
      face: cursor.face,
      liveInstanceId: cursor.liveInstanceId,
      persistedWorkStartedAt: cursor.persistedWorkStartedAt,
      live: cursor.showCaret,
      onClick: onCursorFlagClick ? (event) => onCursorFlagClick(toCursorFlagActor(cursor), event) : undefined,
    }));
    const nornNotice = message.commandNotices?.[0];
    baseCardBody = (
      <NornRequestCard request={nornRequest} channelId={channel.id} token={token} userId={viewerUserId}
        render={(text) => <RichMessageContent body={text} onOpenInternalAppLink={onOpenInternalAppLink} />}
        onHandleInSidePanel={handleThisCardInSidePanel}
        {...(activeCardCursors.length ? {
          liveCursors: activeCardCursors,
          renderAttachedCursors: (remaining) => (
            <BlockAttachedCursors
              blockId={cursorBlockId}
              cursors={remaining.map((cursor) => ({
                actorKind: cursor.actorKind,
                actorId: cursor.actorId,
                color: cursor.color,
                label: cursor.label,
                verbText: cursor.verbText,
                showCaret: cursor.live,
                face: cursor.face,
                liveInstanceId: cursor.liveInstanceId,
                persistedWorkStartedAt: cursor.persistedWorkStartedAt,
              }))}
              onCursorClick={onCursorFlagClick ? handleAttachedCursorClick : undefined}
            />
          ),
        } : {})}
        {...(nornNotice?.body ? { outcome: nornNotice.body } : {})}
        {...(nornNotice?.nornResolution ? { resolution: nornNotice.nornResolution } : {})}
        {...(onJumpToMessage ? { onJumpToMessage: (targetId: string) => onJumpToMessage(targetId) } : {})} />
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
    baseCardBody = (
      <details className="group/routing text-xs text-muted-foreground" data-testid="routing-decision-proof">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 py-0.5 hover:text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronDown aria-hidden="true" className="size-3 shrink-0 -rotate-90 transition-transform group-open/routing:rotate-0" />
          <span>Routing decision</span>
        </summary>
        <div className="mt-1.5">
          <RoutingDecisionBoard decision={routingDecision} />
        </div>
      </details>
    );
  } else if (quotaRetryId && channel) {
    supportOfferInCard = true;
    baseCardBody = <QuotaRetryNotice id={quotaRetryId} channelId={channel.id} body={displayBody} spaceId={channel.spaceId ?? null} token={token} userId={viewerUserId} footerAction={subtleSupportOffer} />;
  } else if (signedOutNotice) {
    baseCardBody = (
      <HarnessSignedOutNotice signedOut={signedOutNotice.signedOut} requestedBy={signedOutNotice.requestedBy}
        spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel}
        onSignedIn={signedOutNotice.summon && onResendRefusedSummon && (() => onResendRefusedSummon(signedOutNotice.summon!.sourceMessageId, signedOutNotice.summon!.sourceMention))}
        notice={<RichMessageContent body={displayBody} onOpenInternalAppLink={onOpenInternalAppLink} />} />
    );
  } else if (offlineNotice) {
    baseCardBody = (
      <MachineOfflineNotice offline={offlineNotice.offline} sourceMention={offlineNotice.summon?.sourceMention}
        spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId}
        onResend={offlineNotice.summon && onResendRefusedSummon && ownsRefusedSummon?.(offlineNotice.summon.sourceMessageId)
          ? () => onResendRefusedSummon(offlineNotice.summon!.sourceMessageId, offlineNotice.summon!.sourceMention) : undefined} />
    );
  } else if (launchRejection) {
    baseCardBody = (
      <LaunchRejectionNotice code={launchRejection.code} hubBody={launchRejection.hubBody}
        spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId}
        onResend={launchRejection.summon && onResendRefusedSummon && ownsRefusedSummon?.(launchRejection.summon.sourceMessageId)
          ? () => onResendRefusedSummon(launchRejection.summon!.sourceMessageId, launchRejection.summon!.sourceMention) : undefined} />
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
  } else if (workActivity) {
    const who = { name: message.author, face: message.face };
    baseCardBody = message.foldedWorkTraces?.length
      ? <FoldedWorkActivityRow traces={message.foldedWorkTraces} />
      : <WorkActivityFold activity={workActivity} who={who} />;
  } else if (connectorReceipt) {
    baseCardBody = (
      <div {...(message.messageId && !connectorReceipt.some((e) => e.private) ? { [MESSAGE_BODY_ATTRIBUTE]: message.messageId } : {})}>
        <ConnectorReceiptCard entries={connectorReceipt} collapsed={receiptCollapsible && !expanded} onOpenInternalAppLink={onOpenInternalAppLink}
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
      {baseCardBody ?? <RichMessageContent body={displayBody} onOpenInternalAppLink={onOpenInternalAppLink} />}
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
    && !workActivity
    && !message.isEvent
    && !message.githubSlip
    && !connectorInvocation
    && !goalCommand
    && message.senderKind !== "system"
    && message.senderKind !== "app"
    && message.messageId,
  );
  const editorChunkReady = useLiveBlockEditorReady();
  // Once a block is already open in edit mode, never forcibly unmount the editor
  // because an Agent attached liveWork/activity or an outbound pending flag flickered.
  // Never unmount Read mode into a collapsed loading stub while the editor chunk loads
  // (proved in `channel_edit_surface_mode`).
  const editRequested = Boolean(
    liveEditActive
    && isJoined
    && !inPageMargin
    && !recalled
    && !hasCardBody
    && !message.isEvent
    && message.messageId,
  );
  useEffect(() => {
    if (editRequested && !editorChunkReady) {
      void preloadLiveBlockEditor();
    }
  }, [editRequested, editorChunkReady]);
  const editing = channelEditSurfaceMode(editRequested, editorChunkReady) === "edit";
  const canEditMessage = canCoEditBlock;

  const viewBodyRef = useRef<HTMLDivElement | null>(null);
  const tableScrollOffsetsRef = useRef<readonly number[] | null>(null);
  const prewarmHandlers = useBlockEditPrewarmHandlers(
    Boolean(canCoEditBlock && !editing),
    message.messageId,
    onPrewarmLiveEdit,
  );

  useLayoutEffect(() => {
    if (editing || !tableScrollOffsetsRef.current?.length) return;
    restoreTableScrollOffsets(viewBodyRef.current, tableScrollOffsetsRef.current);
  }, [editing, displayBody]);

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
    if (
      isInlineEditBypassTarget(event.target)
      || hasNonEmptyDocumentSelection()
      || Boolean(openReductionAnchors?.some((anchor) => anchor.commentMessageId === "__draft__"))
      || (event.target instanceof Element && Boolean(event.target.closest("[data-reduction-request-card], [data-inline-comment-slot]")))
    ) return;
    tableScrollOffsetsRef.current = captureTableScrollOffsets(event.currentTarget);
    const editSeedBody = blockStreamView
      ? normalizeMessageBodyForDisplay(rawMessageBody, message.senderKind)
      : displayBody;
    const seedFromDisplay = channelEditSeedFromDisplay(
      Boolean(remoteEditDraft || blockStreamView !== undefined),
      editSeedBody !== message.body,
    );
    onRequestLiveEdit?.(
      message.messageId,
      { kind: "coords", left: event.clientX, top: event.clientY },
      seedFromDisplay ? editSeedBody : undefined,
      seedFromDisplay ? message.body : undefined,
    );
  };

  const programSpaceId = !contextOnly && !recalled && carriesNornBlock(displayBody) ? channel?.spaceId : undefined;
  const renderProgramText = useCallback(
    (text: string) => <RichMessageContent body={text} onOpenInternalAppLink={onOpenInternalAppLink} />,
    [onOpenInternalAppLink],
  );
  const connectorResults = message.connectorResults;
  const connectorChip = useMemo(() => connectorResults?.length ? (invocation: ConnectorInvocation, text: string) => (
    <ConnectorResultChip invocation={invocation} text={text} results={connectorResults} onOpenInternalAppLink={onOpenInternalAppLink}
      {...(channel ? { channelId: channel.id } : {})} token={token} />
  ) : undefined, [connectorResults, onOpenInternalAppLink, channel, token]);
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
      const clampedChar = typeof workingCursor.charOffset === "number"
        ? channelDocClampCharSpan(displayBody.length, workingCursor.charOffset, workingCursor.charEnd ?? workingCursor.charOffset)
        : undefined;
      return {
        actorId: workingCursor.actorId,
        color: workingCursor.color,
        actorKind: workingCursor.actorKind,
        label: workingCursor.label,
        statusText: workingCursor.verbText,
        liveInstanceId: workingCursor.liveInstanceId,
        persistedWorkStartedAt: workingCursor.persistedWorkStartedAt,
        face: workingCursor.face,
        ...(clampedChar ? { caretOffset: clampedChar.end } : {}),
        ...(typeof workingCursor.selectionStart === "number" && typeof workingCursor.selectionEnd === "number"
          ? { selectionStart: workingCursor.selectionStart, selectionEnd: workingCursor.selectionEnd }
          : {}),
      };
    }
    if (writing && message.senderKind !== "agent") {
      const actorId = message.senderId ?? message.author;
      return {
        actorId,
        color: resolveWorkingCursorColor({
          kind: "user",
          id: actorId,
          name: message.author,
        }),
        actorKind: "user",
        label: message.author,
        statusText: "正在写",
        face: message.face,
      };
    }
    return undefined;
  }, [recalled, editing, hasCardBody, remoteEditDraft, workingCursor, displayBody.length, writing, message.senderKind, message.senderId, message.author, message.face]);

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
  const coEditTraceEnabled = Boolean(
    !recalled
    && !editing
    && !hasCardBody
    && !writing
    && coEditEditorColor
    && isPendingHumanCoEdit(message),
  );
  const coEditBaselineBody = useCoEditBaselineBody(
    coEditTraceEnabled,
    coEditBaselineCache,
    channel?.id,
    message.messageId,
    message.previousBody,
    message.entityVersion,
    message.editedAt,
    message.editedBy,
    displayBody,
    token,
  );
  const coEditSelections = useMemo<readonly CollaborativeSelectionRange[] | undefined>(() => {
    if (!coEditTraceEnabled || !coEditBaselineBody || !coEditEditorColor || !message.editedBy) return undefined;
    const spans = extractCoEditInsertedRanges(coEditBaselineBody, displayBody);
    if (spans.length === 0) return undefined;
    const actorId = message.editedBy.userId || message.editedBy.identityId;
    const label = message.editedBy.label?.trim() || undefined;
    return spans.map((span) => ({
      start: span.start,
      end: span.end,
      color: coEditEditorColor,
      actorKind: "user" as const,
      ...(actorId ? { actorId } : {}),
      ...(label ? { label } : {}),
      kind: "coedit" as const,
    }));
  }, [coEditBaselineBody, coEditEditorColor, coEditTraceEnabled, displayBody, message.editedBy]);
  const parsedReductionRequest = useMemo(
    () => (!recalled && !hasCardBody ? parseReductionRequestBlock(displayBody) : null),
    [displayBody, hasCardBody, recalled],
  );
  const { anchorSelections, matchedAnchors, unmatchedAnchorIds } = useMemo(() => {
    if (recalled || editing || hasCardBody || !openReductionAnchors?.length) {
      return {
        anchorSelections: undefined as readonly CollaborativeSelectionRange[] | undefined,
        matchedAnchors: [] as readonly ReductionAnchorReference[],
        unmatchedAnchorIds: [] as string[],
      };
    }
    const out: CollaborativeSelectionRange[] = [];
    const matched: ReductionAnchorReference[] = [];
    const unmatched: string[] = [];
    for (const anchor of openReductionAnchors) {
      const span = findAnchorQuoteRange(displayBody, anchor.quote, anchor.range);
      if (!span) {
        unmatched.push(anchor.commentMessageId);
        continue;
      }
      matched.push(anchor);
      out.push({
        start: span.start,
        end: span.end,
        color: REDUCTION_ANCHOR_COLOR,
        ...(anchor.author ? { label: anchor.author } : {}),
        kind: "anchor",
        commentId: anchor.commentMessageId,
        ...(anchor.commentMessageId === "__draft__" ? { active: true } : {}),
      });
    }
    return {
      anchorSelections: out.length > 0 ? out : undefined,
      matchedAnchors: matched,
      unmatchedAnchorIds: unmatched,
    };
  }, [displayBody, editing, hasCardBody, openReductionAnchors, recalled]);
  const readCommentBodyRef = useRef<HTMLDivElement | null>(null);
  const readInlineComments = useReadInlineCommentLayout({
    containerRef: readCommentBodyRef,
    enabled: Boolean(!editing && !hasCardBody && !parsedReductionRequest && matchedAnchors.length > 0),
    matchedAnchors,
    bodyKey: displayBody,
    renderSlot: renderInlineCommentSlot,
  });
  const mergedCollaborativeSelections = useMemo<readonly CollaborativeSelectionRange[] | undefined>(() => {
    const out: CollaborativeSelectionRange[] = [];
    if (anchorSelections && anchorSelections.length > 0) out.push(...anchorSelections);
    if (coEditSelections && coEditSelections.length > 0) out.push(...coEditSelections);
    if (activeReadingSelection) out.push(activeReadingSelection);
    if (collaborativeSelections && collaborativeSelections.length > 0) out.push(...collaborativeSelections);
    return out.length > 0 ? out : undefined;
  }, [activeReadingSelection, anchorSelections, coEditSelections, collaborativeSelections]);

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
        ? (event: ReactMouseEvent<HTMLButtonElement>) => onCursorFlagClick(toCursorFlagActor(cursor), event)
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
        ? (event: ReactMouseEvent<HTMLButtonElement>) => onCursorFlagClick(toCursorFlagActor(cursor), event)
        : undefined,
    });
    const passiveWorkingCursor =
      workingCursor && !workingCursor.showCaret
        ? workingCursor
        : undefined;
    const collectExtras = (primaryKey: string, includePassive: boolean) => {
      const seenKeys = new Set<string>([primaryKey]);
      const extras = [];
      for (const item of extraActiveCursors ?? []) {
        const key = `${item.actorKind}:${item.actorId}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        extras.push(item.showCaret ? toActiveNode(item) : toParkedNode(item));
      }
      if (includePassive && passiveWorkingCursor) {
        const key = `${passiveWorkingCursor.actorKind}:${passiveWorkingCursor.actorId}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          extras.push(toParkedNode(passiveWorkingCursor));
        }
      }
      for (const item of parkedCursors ?? []) {
        const key = `${item.actorKind}:${item.actorId}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        extras.push(toParkedNode(item));
      }
      return extras;
    };
    if (activeInlineCursor) {
      const primaryKey = `${activeInlineCursor.actorKind}:${activeInlineCursor.actorId}`;
      const extras = collectExtras(primaryKey, true);
      return {
        actorKey: primaryKey,
        blockId: cursorBlockId,
        streaming: writing || Boolean(blockStreamView?.streaming) || unifiedStream.advancing,
        color: activeInlineCursor.color,
        actorKind: activeInlineCursor.actorKind,
        label: activeInlineCursor.label,
        statusText: activeInlineCursor.statusText,
        face: activeInlineCursor.face,
        liveInstanceId: activeInlineCursor.liveInstanceId,
        persistedWorkStartedAt: activeInlineCursor.persistedWorkStartedAt,
        live: true,
        typing: unifiedStream.advancing,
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
    if (passiveWorkingCursor) {
      const extras = collectExtras(
        `${passiveWorkingCursor.actorKind}:${passiveWorkingCursor.actorId}`,
        false,
      );
      const explicitCharAnchor = typeof passiveWorkingCursor.charOffset === "number"
        ? channelDocClampCharSpan(
            displayBody.length,
            passiveWorkingCursor.charOffset,
            passiveWorkingCursor.charEnd ?? passiveWorkingCursor.charOffset,
          )
        : undefined;
      const readingAnchor = explicitCharAnchor
        ? { editStartOffset: explicitCharAnchor.start, editEndOffset: explicitCharAnchor.end }
        : stableReadingFocus
          && readingFocusSpan
          && stableReadingFocus.actorId === passiveWorkingCursor.actorId
          ? { editStartOffset: readingFocusSpan.start, editEndOffset: readingFocusSpan.end }
          : {};
      return {
        ...toParkedNode(passiveWorkingCursor),
        ...readingAnchor,
        ...(extras.length > 0 ? { extraCursors: extras } : {}),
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
  }, [activeEditRange, activeInlineCursor, blockStreamView?.streaming, displayBody.length, editing, extraActiveCursors, hasCardBody, message.id, message.messageId, onCursorFlagClick, parkedCursors, readingFocusSpan, recalled, stableReadingFocus, unifiedStream.advancing, workingCursor, writing]);

  const isActivelyStreaming = writing || Boolean(blockStreamView?.streaming) || unifiedStream.advancing;
  const richMessage = useMemo(
    () => prepareRichMessageContent({
      body: hasCardBody ? "" : (parsedReductionRequest ? parsedReductionRequest.content : displayBody),
      collapsed: false,
      streaming: isActivelyStreaming,
      onOpenInternalAppLink,
      connector: connectorInvocation,
      connectorChip,
      ...(collaborativeCursor ? { collaborativeCursor } : {}),
      ...(mergedCollaborativeSelections && mergedCollaborativeSelections.length > 0 ? { collaborativeSelections: mergedCollaborativeSelections } : {}),
      ...(readInlineComments.visualLineBreaks ? { visualLineBreaks: readInlineComments.visualLineBreaks } : {}),
    }),
    [hasCardBody, parsedReductionRequest, displayBody, isActivelyStreaming, onOpenInternalAppLink, connectorInvocation, connectorChip, collaborativeCursor, mergedCollaborativeSelections, readInlineComments.visualLineBreaks],
  );
  const renderAttachmentRef = useRef(renderAttachment);
  renderAttachmentRef.current = renderAttachment;
  const drawPicture = useCallback((place: number) => {
    const attachment = message.attachments?.[place - 1];
    return attachment ? renderAttachmentRef.current(attachment) : null;
  }, [message.attachments]);
  const renderInlineAttachment = (refId: string): ReactNode => {
    if (/^[1-9][0-9]*$/u.test(refId)) {
      return drawPicture(Number(refId));
    }
    const byId = message.attachments?.find((item) => item.id === refId);
    return byId ? renderAttachment(byId) : null;
  };
  const readGitHubFile = useMemo(
    () => (channel?.id && token && message.messageId
      ? (href: string, signal: AbortSignal) => pageApi.channelGithubFile(channel.id, message.messageId!, token, href, signal)
      : undefined),
    [channel?.id, message.messageId, token],
  );
  const editPrograms = useChannelMessagePrograms({
    spaceId: programSpaceId ?? undefined, programId: message.messageId, token, userId: viewerUserId,
    enabled: Boolean(editing && programSpaceId && message.messageId),
  });
  const renderedProseContent = (
    <MentionReadMessageScopeProvider scope={mentionReadMessageScope}>
      <div
        ref={readCommentBodyRef}
        {...(message.messageId && !recalled && !parsedReductionRequest ? { [MESSAGE_BODY_ATTRIBUTE]: message.messageId } : {})}
      >
        <FlowGitHubFileContext.Provider value={readGitHubFile}>
        <MessagePicturesContext.Provider value={drawPicture}>
          <InlineCommentSlotProvider value={readInlineComments.slotContextValue}>
            <ExecutableBlockSurface displayBody={displayBody} connectorInvocation={connectorInvocation} connectorResults={connectorResults}
              allowReplCell={!recalled && !hasCardBody && !parsedReductionRequest} channelId={channel?.id} programSpaceId={programSpaceId}
              messageId={message.messageId} token={token} userId={viewerUserId} hasRunBlocks={richMessage.nornRunBlockCount > 0}
              renderProgramText={renderProgramText} onOpenInternalAppLink={onOpenInternalAppLink}>
              {richMessage.content}
            </ExecutableBlockSurface>
          </InlineCommentSlotProvider>
        </MessagePicturesContext.Provider>
        </FlowGitHubFileContext.Provider>
        {readInlineComments.portals}
      </div>
    </MentionReadMessageScopeProvider>
  );
  const orphanCommentId = parsedReductionRequest ? commentItemIdentity(message) : null;
  const presentedBody = cardBody ?? (
    orphanCommentId && renderInlineCommentSlot
      ? (renderInlineCommentSlot([orphanCommentId]) ?? renderedProseContent)
      : renderedProseContent
  );
  const browserPage = message.own ? browserPageOf(message.metadata) : null;
  const underWords = (message.attachments ?? []).filter((_a, i) => !richMessage.picturedPlaces.has(i + 1));
  const gutterAuthors = useMemo(() => blockAuthorsOfItems([message]), [message]);
  const gutterMeta = useMemo(
    () => (message.editedAt ? `Edited ${formatMessageTimestamp(message.editedAt)}` : undefined),
    [message.editedAt],
  );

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
        {!recalled && proofSummary && <BlockProofTermInlineTrigger summary={proofSummary} open={proofOpen} onToggle={toggleProof} />}
        <span className={identityShown ? "contents" : "hidden"} data-live-identity={writing ? (liveIdentityOpen ? "open" : "closed") : undefined}>
          {message.senderKind === "agent" && !message.reservedSystemAgent && (
            <NamedAgentIdentityLabels message={message} spaceId={channel?.spaceId} token={token} />
          )}
          {message.linkOrigin && <LinkOriginTag origin={message.linkOrigin} onOpenInternalAppLink={onOpenInternalAppLink} />}
          {message.senderKind === "app" && !message.reservedSystemAgent && <span className={tagClass("app-sender-kind-badge")}>App</span>}
          {shouldShowProvenanceBadge(message.provenance) && !onboardingStage && !connectorReceipt && !nornRequest
            && !signedOutNotice && !offlineNotice && !launchRejection && !turnFailure && !quotaRetryId && (
            <span className={provenanceBadgeClass(message.provenance, message.body)} title={provenanceTitle(message.provenance, message.body)}>
              {provenanceLabel(message.provenance, message.body)}
            </span>
          )}
          {message.senderKind === "agent" && !message.reservedSystemAgent && senderStatus === "offline" && (
            <span className={tagClass("app-sender-instance-stale-badge")} title="This message came from an agent instance that is no longer live in this channel.">
              instance offline
            </span>
          )}
          {message.senderKind === "agent" && <GoalStatusBadge goal={message.senderGoal} />}
          {message.senderKind === "agent" && message.senderGitBranch && <BranchBadge branch={message.senderGitBranch} />}
          {message.senderKind === "agent" && message.senderStatusChips?.map((c) => <StatusChipBadge key={c.id} chip={c} />)}
        </span>
      </div>
  );

  return (
    <div ref={actionsRef} onClick={handleRowClick} onContextMenu={handleRowContextMenu}
      data-actions-open={contextMenu ? true : undefined}
      data-continuation={message.continuation ? "true" : undefined}
      data-has-card-body={hasCardBody ? "true" : undefined}
      className={cn(
        compactLayout ? "app-message-row group/row relative block px-4" : MESSAGE_ROW_CLASS_NAME,
        workActivity
          ? (attachedWorkRow ? "pt-0 pb-1 -mt-1" : "py-0.5")
          : (message.continuation ? MESSAGE_ROW_CONTINUATION_CLASS_NAME : MESSAGE_ROW_HEADED_CLASS_NAME),
        isJumpHighlighted && hasCardBody && MESSAGE_JUMP_CARD_HIGHLIGHT_CLASS_NAME,
        !isJumpHighlighted && contextMenu && "bg-foreground/[0.045]",
        !isJumpHighlighted && isWriteTarget && "bg-foreground/[0.035]",
      )}>
      {contextMenu && !recalled && !isOutboundPending && !workActivity && (
        <BlockContextMenu point={contextMenu} copied={copied} onClose={closeContextMenu}
          provenance={blockMeta}
          onCopy={() => void copyMessage()}
          onWriteAtBlock={onWriteAtBlock ? () => onWriteAtBlock(message) : undefined}
          onRerunCommand={onRerunCommand ? () => onRerunCommand(message) : undefined}
          onReact={(emoji) => onReact(message, emoji)} onEdit={canEditMessage && !editing ? requestEdit : undefined}
          onRecall={canRecallMessage ? () => onRecall(message) : undefined}
          proofLabel={proofSummary?.compactLabel}
          proofOpen={proofOpen}
          onToggleProof={proofSummary ? toggleProof : undefined} />
      )}
      <div className={cn("relative", MESSAGE_COLUMN_CLASS_NAME)}>
        {liveMark && <div className="group/live mb-0.5 flex min-w-0">{liveMark}</div>}
        {foldsDiscussionHead && !workActivity && (
          <div className={cn(MESSAGE_HEAD_CLASS_NAME, compactLayout && "left-4")}>
            {blockMeta}
          </div>
        )}
        <div className="relative">
        {!compactLayout && !foldsDiscussionHead && !hideAuthorGutter && !recalled && !workActivity && !message.isEvent && Boolean(message.author) && (
          <BlockAuthorGutter
            authors={gutterAuthors}
            timestamp={message.sentAt}
            meta={gutterMeta}
            proofSummary={proofSummary}
            proofOpen={proofOpen}
            onToggleProof={proofSummary ? toggleProof : undefined}
            className={cn(BLOCK_AUTHOR_GUTTER_FLOW_POSITION_CLASS_NAME, "top-[4px]")}
          />
        )}
        {recalled ? (
          <p className="py-1 text-sm italic text-muted-foreground">This message was recalled.</p>
        ) : editing && message.messageId ? (
          <div className="relative" {...{ [MESSAGE_BODY_ATTRIBUTE]: message.messageId }}>
            <LiveBlockEditorWithCompose
              key={`${message.messageId}:${liveEditSeed}`}
              draftId={`edit:${channel?.id ?? "ch"}:${message.messageId}`}
              mode="edit"
              blockId={message.messageId}
              initialBody={liveEditInitialBody ?? optimisticCrdtBody ?? displayBody}
              initialBaselineBody={liveEditBaselineBody}
              initialDirty={Boolean(liveEditInitialBody && liveEditInitialBody !== liveEditBaselineBody)}
              initialCaret={liveEditCaret}
              initialTableScrollOffsets={tableScrollOffsetsRef.current ?? undefined}
              commentAnchors={openReductionAnchors}
              renderCommentSlot={renderInlineCommentSlot}
              onStartComment={
                onStartInlineComment && message.messageId
                  ? (anchor) => onStartInlineComment(message.messageId!, anchor)
                  : undefined
              }
              onCaptureTableScrollOffsets={(offsets) => {
                tableScrollOffsetsRef.current = offsets.length > 0 ? offsets : null;
              }}
              existingAttachments={buildLiveBlockExistingAttachments(message.attachments, mediaStore)}
              renderExistingAttachment={renderInlineAttachment}
              crdtSession={liveEditCrdtConfig
                ? {
                    ...liveEditCrdtConfig,
                    onAttachAttachments: (attachments) => Promise.resolve(
                      onEdit(message, "", { attachments, attachmentsOnly: true }),
                    ),
                    onCommitted: (committedBody, entityVersion) => {
                      setCrdtCommittedBody({
                        body: committedBody,
                        entityVersion,
                        baseEditedAt: message.editedAt,
                        setAt: Date.now(),
                      });
                    },
                  }
                : undefined}
              readGitHubFile={readGitHubFile}
              programs={editPrograms}
              onOpenConversation={(id) => { onOpenInternalAppLink?.(`/channels/${encodeURIComponent(id)}`); }}
              onCommit={(body, meta) => {
                const trimmed = body.trim();
                const hasEditAttachments = Boolean(meta.attachments?.length);
                const hasEditSelections = Boolean(meta.selections?.length);
                const effectiveBody = trimmed || (hasEditAttachments ? message.body : "");
                let pending: void | Promise<void> = undefined;
                if (meta.crdtFlushed) {
                  if (trimmed) {
                    setCrdtCommittedBody({
                      body: trimmed,
                      baseEditedAt: message.editedAt,
                      setAt: Date.now(),
                    });
                  }
                } else if (
                  (trimmed || hasEditAttachments) && (
                    trimmed !== (optimisticCrdtBody ?? displayBody)
                    || hasEditAttachments
                    || hasEditSelections
                  )
                ) {
                  if (effectiveBody.trim()) {
                    setCrdtCommittedBody({
                      body: effectiveBody,
                      baseEditedAt: message.editedAt,
                      setAt: Date.now(),
                    });
                  }
                  const editResult = onEdit(message, effectiveBody, {
                    notifyAgents: meta.notifyAgents,
                    ...(meta.baseBody !== undefined ? { baseBody: meta.baseBody } : {}),
                    ...(hasEditAttachments ? { attachments: meta.attachments } : {}),
                    ...(hasEditSelections ? { selections: meta.selections } : {}),
                  });
                  if (editResult && typeof (editResult as Promise<void>).then === "function") {
                    pending = (editResult as Promise<void>).catch((err) => {
                      setCrdtCommittedBody((current) => (current?.body === effectiveBody ? null : current));
                      throw err;
                    });
                  } else {
                    pending = editResult;
                  }
                }
                if (meta.reason !== "pause" && meta.reason !== "keepup" && meta.reason !== "navigate" && !meta.keepOpen) {
                  onCancelLiveEdit?.(message.messageId);
                }
                return pending;
              }}
              onCancel={cancelEdit}
              onMergeWithPrevious={onMergeBlockWithPrevious}
              onMergeWithNext={onMergeBlockWithNext}
              onSelectAllDocument={onSelectAllFlowDocument}
              onNavigateAdjacent={onNavigateAdjacentBlock
                ? (direction, goalX) => onNavigateAdjacentBlock(direction, goalX)
                : undefined}
            />
            {channelEditRowSlotVisible(
              "attached_cursors",
              editing,
              hasCardBody,
              !recalled && !(nornRequest && channel) && attachedCursors.some((cursor) => cursor.actorKind === "agent" || !cursor.showCaret),
            ) && (
              <BlockAttachedCursors
                blockId={cursorBlockId}
                cursors={attachedCursors.filter((cursor) => cursor.actorKind === "agent" || !cursor.showCaret)}
                onCursorClick={onCursorFlagClick ? handleAttachedCursorClick : undefined}
              />
            )}
          </div>
        ) : (
          <div
            ref={viewBodyRef}
            {...prewarmHandlers}
            onClick={handleProseClick}
            data-coeditable-block={canCoEditBlock ? "true" : undefined}
            className={cn(
              "relative",
              canCoEditBlock && "[@media(hover:hover)]:cursor-text",
              canCoEditBlock && !displayBody.trim() && underWords.length === 0 && !hasCardBody && "min-h-[1.75em]",
              unsentStatus && "app-message-unsent-body opacity-50",
            )}
          >
            {presentedBody}
            {unmatchedAnchorIds.length > 0 && renderInlineCommentSlot && (
              <div
                data-inline-comment-slot="true"
                className="block w-full"
                onClick={(event) => event.stopPropagation()}
              >
                {renderInlineCommentSlot(unmatchedAnchorIds)}
              </div>
            )}
            {channelEditRowSlotVisible(
              "attached_cursors",
              editing,
              hasCardBody,
              !recalled && !(nornRequest && channel) && attachedCursors.length > 0,
            ) && (
              <BlockAttachedCursors
                blockId={cursorBlockId}
                cursors={attachedCursors}
                onCursorClick={onCursorFlagClick ? handleAttachedCursorClick : undefined}
              />
            )}
            {channelEditRowSlotVisible(
              "goal_receipt",
              editing,
              hasCardBody,
              Boolean(!recalled && !isOutboundPending && goalCommand),
            ) && goalCommand && (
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
        {memoryEmbeds?.length && !recalled && message.messageId && channel ? <MessageMemoryEmbeds targets={memoryEmbeds} channelId={channel.id} messageId={message.messageId} /> : null}
        {linkedMemory && !recalled && channel ? <FlowLinkedMemoryStrip bundle={linkedMemory} channelId={channel.id} messageId={message.messageId} canWriteFlow={isJoined} /> : null}
        {!recalled && proofSummary && !foldsDiscussionHead && (
          <BlockProofTermMobileTrigger summary={proofSummary} open={proofOpen} onToggle={toggleProof} hideOnDesktop={!compactLayout && !hideAuthorGutter} />
        )}
        {!recalled && proofOpen && proofGroups.length > 0 ? <BlockProofTermPanel groups={proofGroups} /> : null}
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
        {!contextOnly && !recalled && threadChip.present && !!message.threadReplies?.length && (
          <div className="app-thread-reply-preview mt-2 max-w-xl space-y-2 border-l-2 border-border pl-3">
            {message.threadReplies.map((reply) => (
              <div key={reply.id} className="flex w-full items-start gap-2 p-1 text-left text-xs">
                <Face of={reply.face} size="xs" shape="circle" showKindBadge={false} glass={false} />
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
                  <Face key={p.id} of={p.face} size="xs" shape="circle" showKindBadge={false} glass={false} className="app-thread-participant-avatar rounded-full ring-2 ring-background" />
                ))}
              </span>
            ) : <MessageSquare aria-hidden="true" className="size-3.5 shrink-0" />}
            <span className="truncate">{threadChip.label}</span>
          </button>
        )}
        {unsentStatus && !contextOnly && (
          <MessageUnsentNotice status={unsentStatus} error={message.sendError} onAction={(action) => onUnsentAction(message, action)} />
        )}
        {waitsOnReader && !hasCardBody && !recalled && !isOutboundPending && !contextOnly && onMarkDone && channel && (
          <MessageNeedsYouBar onDone={() => onMarkDone(channel.id)} />
        )}
        {!recalled && !isOutboundPending && (
          <MessageReactions message={message} currentUserIdentityId={currentUserIdentityId} onReact={(emoji) => onReact(message, emoji)} />
        )}
        </div>
      </div>
      {openAttachment && attachmentLightbox(openAttachment)}
    </div>
  );
});
