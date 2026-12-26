"use client";

import * as wvm from "#mbt/workspace_view_models";
import { isAutoMergeableFlowFailure } from "./flow-edit-memory";
import { mediaPlace, shownInline } from "./inline-attachments";
import { FOREIGN_EDITOR_UI_SELECTOR } from "@/components/document/editor-foreign-ui";
import { isFlowMediaDragClickSuppressed } from "@/components/document/flow-media-selection";
import {
  channelDocClampCharSpan,
  channelEditMediaSurfaceState,
  channelEditRowSlotVisible,
  channelEditSeedPlan,
  channelEditStreamSurfaceMode,
} from "@xmatrix/core-mbt";
import {
  createContext,
  memo,
  use,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { flushSync } from "react-dom";
import {
  blockFoldOf,
  browserPageOf,
  connectorReceiptFixesOf,
  deriveDefaultBlockFoldSummary,
  eventCardOf,
  isDismissibleProblemNoticeMetadata,
  isVoiceTranscriptBlock,
  resolveBlockFold,
  spaceFlowFeedFactOf,
  spacePageFeedFactOf,
  legacyConnectorEventCard,
  existingInstanceMentionScanner,
  harnessSignedOutNoticeOf,
  launchRejectionNoticeOf,
  legacyStripeEventFacts,
  machineOfflineNoticeOf,
  messageExternalAppSource,
  nonOperationalMentionRanges,
  onboardingStageOf,
  parseConnectorInvocation,
  parseConnectorReceipt,
  playableMediaKind,
  quotaRetryOfferId,
  requestReferenceSpans,
  settingsCardOf,
  stripeEventWords,
  type AgentInvocationQueryPage,
  type ChannelActivity,
  type ChannelAttachment,
  type ConnectorInvocation,
  type FaceOf,
  type LiveBlockDraftRecord,
  type PageMessageEdit,
  type SerializedAgentContinuation,
  type SerializedAgentInvocationRejection,
  type SerializedAgentLaunch,
  type SerializedAgentStop,
} from "@xmatrix/protocol";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Globe,
  Loader2,
  Maximize2,
  MessageSquare,
  Paperclip,
  RefreshCw,
} from "lucide-react";
import { directMediaLink } from "./attachment-media-type";
import { hasAttributedQuoteForHref } from "@/components/document/attributed-quote-model";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { openWebPageLink } from "@/lib/extension-embed";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { useMountScope,useScopedEffect } from "@/lib/lifecycle/use-scope";
import { isSupportableFailureNotice,supportHandoffCardOf,useSupportAccessNoteRefresh } from "@/lib/support-handoff";
import { cn } from "@/lib/utils";
import { AGENT_WORK_ACTION_CLASS } from "./agent-work-intent";
import { AttachmentLightbox,ImageGalleryLightbox,isLightboxCopyImageShortcut,LIGHTBOX_BUTTON_CLASS,type GalleryImage } from "./attachment-lightbox";
import { BLOCK_AUTHOR_GUTTER_FLOW_POSITION_CLASS_NAME,BlockAuthorGutter } from "./block-author-gutter";
import { blockAuthorsOfItems } from "./block-author-gutter-model";
import { formatMessageTimestamp } from "./channel-history";
import type { LiveBlockOpeningReceipt } from "./live-block-editor";
import { MessageNeedsYouBar } from "./message-needs-you-bar";
import { ConnectorReceiptCard } from "./connector-receipt-card";
import { SpaceFlowFeedSlip, SpacePageFeedSlip } from "./space-flow-feed-slip";
import { ConnectorResultChip } from "./connector-inline-result";
import { LoadingImage,MediaSkeleton } from "./content-skeleton";
import {
BlockProofTermInlineTrigger,
BlockProofTermMobileTrigger,
BlockProofTermPanel,
FoldedWorkActivityRow,
GitHubWordsSlip,
PullRequestSlip,
WorkActivityFold,
} from "./conversation-activity-row";
import { timelineItemActivity,timelineItemGitHubFact } from "./conversation-activity-rows";
import { buildProofTermActorGroups,summarizeProofTermGroups } from "./proof-term-model";
import {
  DocumentComposeActionsContext,
  DocumentComposeContext,
  GoalCommandReceiptBar,
} from "./document-block-controls";
import {
  armPointerDownEditIntent,
  captureReadCaretAnchor,
  clearPointerDownEditIntent,
  resolveClickEditCaretTarget,
  resolveDomSelectionRangeInMarkdown,
  hasNonEmptyDocumentSelection,
  isAppleContextMenuCtrlClick,
  isCrossDocumentPointerIntent,
  isInlineEditBypassTarget,
} from "./live-block-dom-helpers";
import { useBlockEditPrewarmHandlers } from "./use-channel-block-yjs-pool";
import {
LazyLiveBlockEditor as LiveBlockEditor,
preloadLiveBlockEditor,
useLiveBlockEditorReady,
type LiveBlockCaretTarget,type LiveBlockCrdtSessionConfig
} from "./lazy-live-block-editor";
import {
captureTableScrollOffsets,
restoreTableScrollOffsets,
} from "./live-block-node-views";
import { readTaskEdit, rememberTaskPress, type TaskCheckboxEdit } from "./task-checkbox-edit";
import {
parseGoalCommandStatement
} from "./repl-command-blocks";
import { CrossSpaceReadCard,crossSpaceReadMetadata } from "./cross-space-read-card";
import { EventCard } from "./event-card";
import { Face } from "./face";
import { HarnessSignedOutNotice } from "./harness-signed-out-notice";
import { parseChannelMedia } from "@xmatrix/protocol";
import { documentMediaUrl } from "./inline-attachments";
import { DocumentChannelContext, MessagePicturesContext } from "./inline-pictures";
import { LaunchRejectionNotice } from "./launch-rejection-notice";
import { MachineOfflineNotice } from "./machine-offline-notice";
import {
buildLiveBlockExistingAttachments,
resolveMessageAttachmentPresentation,
} from "./message-attachment-presentation";
import { MediaDownloadProgress,MediaPlayer,MessageVideoAttachment } from "./media-player";
import { MESSAGE_IMAGE_ATTACHMENT_CLASS } from "./message-media-frame";
import {
buildMentionReadMessageScope,MentionReadMessageScopeProvider,type MentionReadMessageScope
} from "./mention-read-chip";
import { removeDeclarationFromMarkdown } from "./live-block-invocation-spans";
import {
resolvedMessageAttachmentMedia
} from "./message-attachment-media-store";
import {
recoverChannelAttachmentStreamMedia,
resolveChannelAttachmentDownload,
resolveChannelAttachmentMedia,
shouldEagerlyResolveMessageAttachment,
} from "./message-attachment-media-loader";
import { BlockContextMenu,type BlockContextMenuPoint } from "./block-context-menu";
import { FlowGitHubFileContext } from "./flow-github-file-embed";
import {
  FlowInlineEmbedsProvider,
  FlowUnplacedEmbeddedCards,
  useFlowInlineEmbedPortals,
  type FlowEditInlineEmbedsConfig,
  type FlowInlineEmbedsContextValue,
} from "./flow-inline-embeds";
import { planMessageParagraphEmbeds, type MessageInlineEmbedItems } from "./flow-inline-embeds-model";
import {
  createDocumentBlockFoldStore,
  DocumentBlockFoldProvider,
  type DocumentBlockFoldStore,
} from "@/components/document/block-fold-store";
import { carriesNornBlock, ExecutableBlockSurface, useChannelMessagePrograms } from "./message-program-flow";
import {
AttachmentMediaUnavailable,
BlockEditedTimestamp,LinkOriginTag,
MarkdownAttachmentViewer,
MessageReactions,MessageTimestamp,
NamedAgentIdentityLabels,
NamedMachineRunFailureNotice
} from "./message-row-chrome";
import { normalizeMessageBodyForDisplay } from "./message-text";
import { MessageUnsentNotice } from "./message-unsent-notice";
import { NornRequestCard,nornRequestMetadata,type NornCardLiveCursor } from "./norn-request-card";
import dynamic from "@/web/dynamic";
import { PageEditCards } from "./page-edit-cards";
import { MessageMemoryEmbeds } from "./message-memory-embeds";
import type { InlineMemoryEmbedTarget } from "./message-memory-embeds-model";
import { FlowLinkedMemoryStrip,type FlowMessageMemoryBundle } from "./flow-linked-memory";
import { pageApi } from "@/lib/pages/page-client";
import { QuestionnaireMessage,questionnaireMetadata } from "./questionnaire-card";
import { QuotaRetryNotice } from "./quota-retry-notice";
import { useMessageSenderStatus } from "./realtime-message-avatar";
import {
  resolveBlockStreamProjection,
} from "./channel-block-stream-store";
import { ChannelBlockStreamContext, FlowSyncContext, useBlockStreamEntry } from "./use-channel-live";
import {
type BlockCursorAssignment, type InlineRowCursorDescriptor
} from "./channel-attention-projection";
import { useSmoothStreamState } from "./smooth-stream-text";
import {
useReportHumanWorkingCursor
} from "./use-working-cursor";
import {
BlockAttachedCursors,
collectBlockAttachedCursors,type BlockAttachedCursorItem
} from "./working-cursor-row";
import {
collaborativeInkRange,resolveWorkingCursorColor
} from "./working-cursor-state";
import { extractCoEditInsertedRanges,isPendingHumanCoEdit } from "./coedit-inline-trace";
import { blockFoldGroupId, CollapsibleBlockFold } from "./collapsible-block-fold";
import { VoiceTranscriptBlock } from "@/components/voice/voice-transcript-block";
import { evaluateSwipeCommentGesture } from "./swipe-comment-gesture";
import {
extractReadingFocusRange,REDUCTION_ANCHOR_COLOR,
type CollaborativeSelectionRange
} from "./collaborative-selection";
import {
useCoEditBaselineBody,
useTransientReadingSelection,
type ReadingFocusDescriptor,
} from "./message-row-selection-hooks";
import {
commentItemIdentity,
parseReductionRequestBlock,resolveLiveCommentAnchorRange,
type ReductionAnchorReference
} from "./reduction-request";
import { parsePresentedRoutingDecision,RoutingDecisionBoard } from "./routing-decision-board";
import {
DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
MESSAGE_AUTHOR_NAME_CLASS_NAME,
MESSAGE_COLUMN_CLASS_NAME,
MESSAGE_HEAD_CLASS_NAME,
MESSAGE_HEADER_TIMESTAMP_CLASS_NAME,
MESSAGE_JUMP_CARD_HIGHLIGHT_CLASS_NAME,MESSAGE_META_CLASS_NAME,
MESSAGE_ROW_CLASS_NAME,
RICH_MESSAGE_CLASS_NAME,
} from "./row-frames";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS } from "./document-prose-typography";
import {
  isFastPlainSingleLineRowBody,
  isFastRestingMarkdownRowBody,
} from "./fast-resting-prose-row-eligibility";
import {
SecretAccessRequestCardView,
SecretRequestCardView,
secretAccessRequestMetadata,
secretRequestMetadata,
} from "./secret-request-card";
import { foldedDiscussionBody,MESSAGE_BODY_ATTRIBUTE } from "./selection-discussion";
import { SentUploadProgress } from "./sent-upload-progress";
import { SettingsCard } from "./settings-card";
import { BranchBadge,tagClass } from "./status-tag";
import { SupportHandoffCard,SupportHandoffOffer } from "./support-handoff-card";
import { threadChipState } from "./thread-chip-state";
import {
type PrReviewState
} from "./timeline-auto-fold";
import {
attachmentCopyLabel,messageCopyText
} from "./timeline-view-model";
import { isUpstreamTurnProblem,stalledTurnNoticeInfoOf,turnFailureEvidenceOf,type UsageLimitHandoffLiveState } from "./turn-failure";
import { StalledTurnNotice } from "./stalled-turn-notice";
import { ProblemDismissContext } from "./problem-card";
import { ProblemHistory } from "./problem-history";
import { TurnFailureNotice } from "./turn-failure-notice";
import { useSystemBackHandler } from "./use-system-back";
import {
  COUNT_CHIP_MATERIAL_CLASS,
  PLAIN_TEXT_MESSAGE_LENGTH,
} from "./workspace-shell-constants";
import { isLongMessageBody } from "./workspace-shell-formatters";
import {
attachmentDownloadName,
attachmentSource,
canMentionMessageSender,
canRebornMessageSender,
centeredToolbarPosition,
copyImageAttachmentToClipboard,
copyTextToClipboard,observeToolbarLayout,
presentationAttachmentKind,
productMessageAttachmentMediaClient,
relayV2AttachmentMediaIdentity,useStableCallback,type MessageRowProps
} from "./workspace-shell-helpers";
import { isHumanReadOnlyBlock, type TimelineItem } from "./workspace-shell-message-model";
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

const OnboardingMessage = dynamic(() => import("./onboarding-message").then(m => m.OnboardingMessage), {
  loading: () => <div className="min-h-16" aria-busy="true" />,
});

/** Marks a timeline row with its row id, so what is on screen can be read back. */
export const TIMELINE_ROW_ID_ATTRIBUTE = "data-timeline-row-id";


export interface CursorFlagClickActor {
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly label: string;
  readonly statusText?: string;
  readonly face?: FaceOf;
  readonly color?: string;
  readonly persistedWork?: Extract<ChannelActivity, { kind: "work" }>;
  readonly workMessageId?: string;
}

export function toCursorFlagActor(cursor: BlockAttachedCursorItem): CursorFlagClickActor {
  return {
    actorKind: cursor.actorKind,
    actorId: cursor.actorId,
    label: cursor.label,
    ...(cursor.verbText ? { statusText: cursor.verbText } : {}),
    face: cursor.face,
    color: cursor.color,
  };
}

const NO_STOPS: readonly SerializedAgentStop[] = [];

export const LiveBlockEditorWithCompose = function LiveBlockEditorWithCompose(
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

// Each provider belongs to a single timeline item. Its value is the existing
// memoized assignment, so moving an Agent between blocks updates the two
// prose surfaces without invalidating either row's identity, actions or media.
export const RowCursorContext = createContext<BlockCursorAssignment | undefined>(undefined);

function attachedFor(assignment: BlockCursorAssignment | undefined) {
  return assignment
    ? collectBlockAttachedCursors(assignment.primaryWorkingCursor, assignment.extraActiveCursors, assignment.parkedCursors)
    : [];
}

function RowLiveBlockEditorWithCursors(
  props: Omit<ComponentProps<typeof LiveBlockEditorWithCompose>, "collaborativeCursor" | "externalCursors"> & {
    readonly cursorInput: RowProseInput;
  },
) {
  const { cursorInput, ...editorProps } = props;
  const assignment = use(RowCursorContext);
  const baseline = useRef<{ active: boolean; body: string } | null>(null);
  const resolved = useMemo(
    () => resolveRowCollaborativeCursor(cursorInput, assignment, baseline.current, true),
    [cursorInput, assignment],
  );
  useLayoutEffect(() => {
    baseline.current = resolved.baseline;
  }, [resolved]);
  return <LiveBlockEditorWithCompose {...editorProps} collaborativeCursor={resolved.collaborativeCursor} />;
}

type RowProseInput = {
  message: TimelineItem;
  displayBody: string;
  writing: boolean;
  recalled: boolean;
  editing: boolean;
  hasCardBody: boolean;
  remoteEditDraft?: ComponentProps<typeof MessageRow>["remoteEditDraft"];
  stableReadingFocus?: ReadingFocusDescriptor;
  readingFocusSpan?: { start: number; end: number };
  onCursorFlagClick?: ComponentProps<typeof MessageRow>["onCursorFlagClick"];
  streamActive: boolean;
  advancing: boolean;
  content: Parameters<typeof prepareRichMessageContent>[0];
};

type PreparedProse = ReturnType<typeof prepareRichMessageContent>;

function RowProse({ input, prepared, children }: {
  input: RowProseInput;
  prepared?: PreparedProse;
  children: (body: PreparedProse) => ReactNode;
}) {
  const local = usePreparedRowProse(prepared ? undefined : input);
  return children(prepared ?? local!);
}

function usePreparedRowProse(input: RowProseInput | undefined) {
  const assignment = input ? use(RowCursorContext) : undefined;
  const baseline = useRef<{ active: boolean; body: string } | null>(null);
  const result = useMemo(() => {
    if (!input) return undefined;
    return prepareRowProse(input, assignment, baseline.current);
  }, [input, assignment]);
  // The next edit needs the last committed idle text, never a speculative
  // render. Recording it does not change what is on screen.
  useLayoutEffect(() => {
    baseline.current = result?.baseline ?? null;
  }, [result]);
  return result?.body;
}

function resolveRowCollaborativeCursor(
  input: RowProseInput,
  assignment: BlockCursorAssignment | undefined,
  previous: { active: boolean; body: string } | null,
  includeInEditingSurface = false,
): {
  readonly baseline: { active: boolean; body: string };
  readonly collaborativeCursor: RichMessageCollaborativeCursor | undefined;
} {
  const { message, displayBody, writing, recalled, editing, hasCardBody, remoteEditDraft,
    stableReadingFocus, readingFocusSpan, onCursorFlagClick, streamActive, advancing } = input;
  const workingCursor = assignment?.primaryWorkingCursor;
  const extraActiveCursors = assignment?.extraActiveCursors ?? [];
  const parkedCursors = assignment?.parkedCursors ?? [];
  const toDescriptor = (cursor: InlineRowCursorDescriptor, sourceIndex: number): wvm.WvmRowCursorDescriptor => {
    const clamped = typeof cursor.charOffset === "number"
      ? channelDocClampCharSpan(displayBody.length, cursor.charOffset, cursor.charEnd ?? cursor.charOffset)
      : undefined;
    const hasSelection = typeof cursor.selectionStart === "number" && typeof cursor.selectionEnd === "number";
    return {
      sourceIndex,
      actorKind: cursor.actorKind,
      actorId: cursor.actorId,
      color: cursor.color,
      label: cursor.label,
      verbText: cursor.verbText,
      liveInstanceId: cursor.liveInstanceId,
      showCaret: cursor.showCaret,
      hasClampedChar: Boolean(clamped),
      clampedStart: clamped?.start ?? 0,
      clampedEnd: clamped?.end ?? 0,
      hasSelection,
      selectionStart: hasSelection ? cursor.selectionStart! : 0,
      selectionEnd: hasSelection ? cursor.selectionEnd! : 0,
    };
  };
  const workingDesc = workingCursor ? toDescriptor(workingCursor, 0) : undefined;
  const writingUserColor = writing && message.senderKind !== "agent"
    ? resolveWorkingCursorColor({ kind: "user", id: message.senderId ?? message.author, name: message.author })
    : "";
  const d = remoteEditDraft?.draft;
  const hasRemoteSel = Boolean(d && typeof d.selectionStart === "number" && typeof d.selectionEnd === "number");
  const baselinePlan = wvm.wvmPlanCursorBaseline({
    recalled,
    editing,
    includeInEditingSurface,
    hasCardBody,
    writing,
    displayBody,
    senderKind: message.senderKind ?? "",
    senderId: message.senderId,
    author: message.author,
    writingUserColor,
    hasPrevious: Boolean(previous),
    previousActive: previous?.active ?? false,
    previousBody: previous?.body ?? "",
    hasRemoteDraft: Boolean(remoteEditDraft),
    remoteActorId: d?.actor.id ?? "",
    remoteColor: remoteEditDraft?.color ?? "",
    remoteLabel: remoteEditDraft?.label ?? "",
    hasRemoteCaret: typeof d?.caretOffset === "number",
    remoteCaretOffset: d?.caretOffset ?? 0,
    hasRemoteSelection: hasRemoteSel,
    remoteSelectionStart: hasRemoteSel ? d!.selectionStart! : 0,
    remoteSelectionEnd: hasRemoteSel ? d!.selectionEnd! : 0,
    workingCursor: workingDesc,
  });
  const baseline = { active: baselinePlan.baselineActive, body: baselinePlan.baselineBody };
  const activeEditRange = baselinePlan.needInkRange ? collaborativeInkRange(baseline.body, displayBody) : undefined;
  const tree = wvm.wvmResolveCollaborativeCursorTree({
    suppressed: baselinePlan.suppressed,
    cursorBlockId: message.messageId ?? message.id,
    displayBodyLength: displayBody.length,
    writing,
    streamActive,
    advancing,
    activeCursor: baselinePlan.activeCursor,
    hasActiveEditRange: Boolean(activeEditRange),
    activeEditStart: activeEditRange?.start ?? 0,
    activeEditEnd: activeEditRange?.end ?? 0,
    workingCursor: workingDesc,
    extraActiveCursors: extraActiveCursors.map(toDescriptor),
    parkedCursors: parkedCursors.map(toDescriptor),
    hasReadingFocus: Boolean(stableReadingFocus && readingFocusSpan),
    readingFocusActorId: stableReadingFocus?.actorId ?? "",
    readingFocusStart: readingFocusSpan?.start ?? 0,
    readingFocusEnd: readingFocusSpan?.end ?? 0,
  });
  const faceFor = (node: wvm.WvmResolvedCursorNode): FaceOf | undefined =>
    node.sourceKind === "remote" ? remoteEditDraft?.face
      : node.sourceKind === "working" ? workingCursor?.face
      : node.sourceKind === "writing" ? message.face
      : node.sourceKind === "extra" ? extraActiveCursors[node.sourceIndex]?.face
      : parkedCursors[node.sourceIndex]?.face;
  const hydrateNode = (node: wvm.WvmResolvedCursorNode): RichMessageCollaborativeCursor => {
    const face = faceFor(node);
    const actorKind = node.actorKind as "agent" | "user";
    return {
      actorKey: node.actorKey,
      blockId: node.blockId,
      color: node.color,
      actorKind,
      label: node.label,
      ...(node.statusText ? { statusText: node.statusText } : {}),
      ...(node.liveInstanceId ? { liveInstanceId: node.liveInstanceId } : {}),
      face,
      live: node.live,
      ...(node.parked ? { parked: true } : {}),
      ...(node.streaming ? { streaming: true } : {}),
      ...(node.typing ? { typing: true } : {}),
      ...(node.statusAriaLabel ? { statusAriaLabel: node.statusAriaLabel } : {}),
      ...(node.hasEditOffsets ? { editStartOffset: node.editStartOffset, editEndOffset: node.editEndOffset } : {}),
      ...(node.hasSelection ? { selectionStart: node.selectionStart, selectionEnd: node.selectionEnd } : {}),
      onFlagClick: onCursorFlagClick
        ? (event) => onCursorFlagClick({
            actorKind,
            actorId: node.actorId,
            label: node.label,
            ...(node.statusText ? { statusText: node.statusText } : {}),
            face,
            color: node.color,
          }, event)
        : undefined,
    };
  };
  const collaborativeCursor = tree.primary
    ? {
        ...hydrateNode(tree.primary),
        ...(tree.extras.length > 0 ? { extraCursors: tree.extras.map(hydrateNode) } : {}),
      }
    : undefined;
  return { baseline, collaborativeCursor };
}

function prepareRowProse(
  input: RowProseInput,
  assignment: BlockCursorAssignment | undefined,
  previous: { active: boolean; body: string } | null,
) {
  const { baseline, collaborativeCursor } = resolveRowCollaborativeCursor(input, assignment, previous, false);
  return {
    baseline,
    body: prepareRichMessageContent({ ...input.content, collaborativeCursor }),
  };
}

type FullMessageRowProps = {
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
  onAnswerAgentlessMessage?: (sourceMessageId: string, harness: string) => Promise<boolean>;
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
  collaborativeSelections?: readonly CollaborativeSelectionRange[];
  coEditEditorColor?: string;
  coEditBaselineCache?: Map<string, string | null>;
  onQuickCommentBlock?: (message: TimelineItem) => void;
  openReductionAnchors?: readonly ReductionAnchorReference[];
  renderInlineCommentSlot?: InlineCommentSlotRenderFn;
  onStartInlineComment?: ComponentProps<typeof LiveBlockEditor>["onStartComment"];
  readingFocus?: ReadingFocusDescriptor;
  onCursorFlagClick?: (
    actor: CursorFlagClickActor,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => void;
  onJumpToMessage?: (messageId: string, sequence?: number) => void;
  onHandleApprovalInSidePanel?: (messageId?: string) => void;
  turnContinued?: boolean;
  stalledNoticeState?: {
    readonly settled: boolean;
    readonly canStop: boolean;
    readonly resolvedAddress?: string;
  };
  handoffLiveState?: UsageLimitHandoffLiveState;
  prReviewStates?: ReadonlyMap<string, PrReviewState>;
  renderConnectorGroup?: (group: TimelineItem) => ReactNode;
  blockFoldExpanded?: boolean;
  onToggleBlockFold?: (groupId: string) => void;
  liveEditActive?: boolean;
  liveEditFocused?: boolean;
  liveEditCaret?: LiveBlockCaretTarget;
  liveEditInitialBody?: string;
  liveEditBaselineBody?: string;
  liveEditInitialFiles?: readonly File[];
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
  onLiveFocusChange?: (blockId: string, focused: boolean) => void;
  onMergeBlockWithPrevious?: (message: TimelineItem, currentBody: string) => boolean;
  onMergeBlockWithNext?: (message: TimelineItem, currentBody: string) => boolean;
  onSelectAllFlowDocument?: () => boolean;
  onNavigateAdjacentBlock?: (message: TimelineItem, direction: "up" | "down", goalX: number) => boolean;
  onOpenHumanProfile: (userId: string) => void;
} & MessageRowProps;

function hasCursorActivity(cursorAssignment: BlockCursorAssignment | undefined): boolean {
  return Boolean(
    cursorAssignment?.hasWorkingCursor
    || cursorAssignment?.primaryWorkingCursor
    || cursorAssignment?.extraActiveCursors?.length
    || cursorAssignment?.parkedCursors?.length
    || cursorAssignment?.readingRecord
    || cursorAssignment?.blockPresenceRecords.length,
  );
}

function sharedFastRowFlags(
  props: FullMessageRowProps,
  blockStreamEntry: ReturnType<typeof useBlockStreamEntry>,
  cursorAssignment: BlockCursorAssignment | undefined,
) {
  return {
    hasBlockStreamEntry: blockStreamEntry !== undefined,
    hasCursorAssignmentActivity: hasCursorActivity(cursorAssignment),
    inPageMargin: Boolean(props.inPageMargin),
    contextOnly: Boolean(props.contextOnly),
    foldsDiscussionHead: Boolean(props.foldsDiscussionHead),
    waitsOnReader: Boolean(props.waitsOnReader),
    isJumpHighlighted: Boolean(props.isJumpHighlighted),
    hasOpenReductionAnchors: Boolean(props.openReductionAnchors?.length),
    hasReadingFocus: Boolean(props.readingFocus),
    hasPageEdits: Boolean(props.pageEdits?.length),
    hasMemoryEmbeds: Boolean(props.memoryEmbeds?.length),
    hasLinkedMemory: Boolean(props.linkedMemory),
  };
}

function canRenderFastRestingProseRow(
  props: FullMessageRowProps,
  blockStreamEntry: ReturnType<typeof useBlockStreamEntry>,
  cursorAssignment: BlockCursorAssignment | undefined,
): boolean {
  const m = props.message;
  const displayBody = normalizeMessageBodyForDisplay(m.body, m.senderKind);
  const { hasPageEdits: _ignoredPageEdits, ...proseSharedFlags } = sharedFastRowFlags(props, blockStreamEntry, cursorAssignment);
  return wvm.wvmCanRenderFastRestingProseRow({
    ...proseSharedFlags,
    isJoined: Boolean(props.isJoined),
    liveEditActive: Boolean(props.liveEditActive),
    liveEditFocused: Boolean(props.liveEditFocused),
    hasRemoteEditDraft: Boolean(props.remoteEditDraft),
    hasCollaborativeSelections: Boolean(props.collaborativeSelections?.length),
    hasInvocationActivity: Boolean(
      props.agentLaunches?.length || props.invocationRejections?.length || props.agentStops?.length
      || props.continuationInvocations?.length || props.messageTargetEvidence?.executions?.length,
    ),
    hasMessageId: Boolean(m.messageId),
    senderKind: m.senderKind ?? "",
    hasBlockingMessageFlags: Boolean(m.recalledAt || m.writing || m.sendStatus || m.localSave || m.isEvent || m.githubSlip),
    hasMetadataOrCardProps: Boolean(m.provenance === "system_fact" || m.metadata || m.problem || m.linkOrigin),
    hasRichAttachmentsOrTraces: Boolean(
      m.threadReplyCount || m.threadReplies?.length || m.attachments?.length || m.uploads?.length || m.reactions?.length
      || m.attachedWorkTraces?.length || m.attachedConnectorTraces?.length || m.ledgerEvaluationTraces?.length
      || m.commandNotices?.length || m.interruptedInstances?.length || m.reusedInstances?.length
      || m.foldedWorkTraces?.length || m.foldedStalledNotices?.length
      || m.connectorCalls?.length || m.connectorResults?.length,
    ),
    isFastBodyEligible: isFastPlainSingleLineRowBody(displayBody) || isFastRestingMarkdownRowBody(displayBody),
  });
}

const FAST_RESTING_SURFACE_CLASS_NAME = cn("ProseMirror", LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS, RICH_MESSAGE_CLASS_NAME);
const FAST_RESTING_MARKDOWN_SURFACE_CLASS_NAME = cn("ProseMirror", LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS);
const FLOW_AUTHOR_GUTTER_CLASS_NAME = cn(BLOCK_AUTHOR_GUTTER_FLOW_POSITION_CLASS_NAME, "top-[4px]");
const FAST_ROW_CLASS_DEFAULT = cn(MESSAGE_ROW_CLASS_NAME, DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME);
const FAST_ROW_CLASS_WRITE_TARGET = cn(MESSAGE_ROW_CLASS_NAME, DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME, "bg-foreground/[0.035]");
const FAST_ROW_CLASS_COMPACT = cn("app-message-row group/row relative block px-5", DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME);
const FAST_ROW_CLASS_COMPACT_WRITE_TARGET = cn(
  "app-message-row group/row relative block px-5",
  DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
  "bg-foreground/[0.035]",
);
const FAST_ROW_CONTENT_CLASS_NAME = cn("relative", MESSAGE_COLUMN_CLASS_NAME);
const FAST_DORMANT_GUTTER_CLASS_NAME = cn(
  "app-block-author-gutter select-none outline-none transition-opacity duration-150 focus-visible:ring-1 focus-visible:ring-ring rounded-md",
  "flex-col items-center justify-start gap-1 @[1000px]/doc-surface:items-end",
  "pointer-events-none opacity-0 group-hover/row:pointer-events-auto group-hover/row:opacity-100 hover:pointer-events-auto hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100",
  FLOW_AUTHOR_GUTTER_CLASS_NAME,
);

function useRowAuthorGutterData(message: TimelineItem) {
  const authors = useMemo(() => blockAuthorsOfItems([message]), [message]);
  const meta = useMemo(
    () => (message.editedAt ? `Edited ${formatMessageTimestamp(message.editedAt)}` : undefined),
    [message.editedAt],
  );
  return { authors, meta };
}

type InitialContextMenuReturnFocus = "resting_block" | "author_gutter" | { readonly external: HTMLElement };

function HydratedFastRowGutter({
  message,
  autoFocus,
}: {
  readonly message: TimelineItem;
  readonly autoFocus: boolean;
}) {
  const gutter = useRowAuthorGutterData(message);
  return (
    <BlockAuthorGutter
      authors={gutter.authors}
      timestamp={message.sentAt}
      meta={gutter.meta}
      autoFocus={autoFocus}
      className={FLOW_AUTHOR_GUTTER_CLASS_NAME}
    />
  );
}

function FastRowOuterShell({
  props,
  onOpenContextMenu,
  hasCardBody = false,
  preloadEditorOnMenu = false,
  wrapGutterInRelative = false,
  children,
}: {
  readonly props: FullMessageRowProps;
  readonly onOpenContextMenu: (point: BlockContextMenuPoint, returnFocus: InitialContextMenuReturnFocus) => void;
  readonly hasCardBody?: boolean;
  readonly preloadEditorOnMenu?: boolean;
  readonly wrapGutterInRelative?: boolean;
  readonly children: ReactNode;
}) {
  "use no memo";
  const { message } = props;
  const [gutterState, setGutterState] = useState<"dormant" | "hovered" | "focused">("dormant");
  const reportReadingCursor = useReportHumanWorkingCursor();
  const excludedSelector = wvm.wvmFastContextMenuExcludedSelector(hasCardBody);
  const fastRowClassMap = {
    compact_write: FAST_ROW_CLASS_COMPACT_WRITE_TARGET,
    compact: FAST_ROW_CLASS_COMPACT,
    default_write: FAST_ROW_CLASS_WRITE_TARGET,
    default: FAST_ROW_CLASS_DEFAULT,
  } as const;
  const fastRowClassName = fastRowClassMap[
    wvm.wvmFastRowClassVariant(Boolean(props.compactLayout), Boolean(props.isWriteTarget)) as keyof typeof fastRowClassMap
  ];

  const allowRowContextMenu = (target: EventTarget | null): boolean => {
    const hasHover = typeof window.matchMedia === "function" && window.matchMedia("(hover: hover)").matches;
    if (!hasHover) return false;
    if (target instanceof Element && target.closest(excludedSelector)) return false;
    return window.getSelection()?.isCollapsed !== false;
  };

  const dormantAuthors = message.paragraphCoauthors || message.editedBy ? blockAuthorsOfItems([message]) : undefined;
  const gutterNode = !props.compactLayout && !props.hideAuthorGutter && Boolean(message.author)
    ? (gutterState !== "dormant" ? (
        <HydratedFastRowGutter message={message} autoFocus={gutterState === "focused"} />
      ) : (
        <div
          data-testid="block-author-gutter"
          data-gutter-revealed="hover"
          data-gutter-authors={dormantAuthors?.length ?? 1}
          tabIndex={0}
          role="group"
          aria-label={dormantAuthors?.map(author => author.name).join(" · ") ?? message.author}
          onFocus={() => setGutterState("focused")}
          className={FAST_DORMANT_GUTTER_CLASS_NAME}
        />
      ))
    : null;

  return (
    <div
      onMouseEnter={!props.compactLayout && !props.hideAuthorGutter && gutterState === "dormant" ? () => setGutterState("hovered") : undefined}
      onClick={() => {
        if (message.messageId) reportReadingCursor({ blockId: message.messageId, verb: "reading" });
      }}
      onMouseDown={(event) => {
        if (event.button !== 2 && !(event.button === 0 && isAppleContextMenuCtrlClick(event))) return;
        if (allowRowContextMenu(event.target)) event.preventDefault();
      }}
      onContextMenu={(event) => {
        if (!allowRowContextMenu(event.target)) return;
        event.preventDefault();
        if (preloadEditorOnMenu) void preloadLiveBlockEditor();
        const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const targetEl = event.target instanceof Element ? event.target : null;
        const onGutter =
          Boolean(targetEl?.closest("[data-testid='block-author-gutter']"))
          || Boolean(active && event.currentTarget.contains(active) && active.dataset.testid === "block-author-gutter");
        const focusKind = wvm.wvmResolveFastContextMenuReturnFocus(
          onGutter,
          Boolean(targetEl?.closest("[data-live-block-resting='true']")),
          Boolean(active),
          active === document.body,
          Boolean(active && event.currentTarget.contains(active)),
        );
        const returnFocus: InitialContextMenuReturnFocus = focusKind === "author_gutter"
          ? "author_gutter"
          : focusKind === "resting_block"
            ? "resting_block"
            : { external: active! };
        const rect = event.currentTarget.getBoundingClientRect();
        const point = wvm.wvmResolveRowContextMenuPoint(event.clientX, event.clientY, rect.left, rect.top);
        onOpenContextMenu(point, returnFocus);
      }}
      data-continuation={message.continuation ? "true" : undefined}
      data-has-card-body={hasCardBody ? "true" : undefined}
      className={fastRowClassName}
    >
      <div data-message-row-content="true" className={FAST_ROW_CONTENT_CLASS_NAME}>
        {wrapGutterInRelative ? (
          <div className="relative">
            {gutterNode}
            {children}
          </div>
        ) : (
          <>
            {gutterNode}
            {children}
          </>
        )}
      </div>
    </div>
  );
}

function FastRestingProseMessageRow({
  props,
  onOpenContextMenu,
  onPromoteToFull,
}: {
  readonly props: FullMessageRowProps;
  readonly onOpenContextMenu: (point: BlockContextMenuPoint, returnFocus: InitialContextMenuReturnFocus) => void;
  readonly onPromoteToFull: () => void;
}) {
  "use no memo";
  const { message } = props;
  const messageId = message.messageId!;
  const draftId = `edit:${props.channel?.id ?? "ch"}:${messageId}`;
  const displayBody = normalizeMessageBodyForDisplay(message.body, message.senderKind);
  const isPlainSingleLine = isFastPlainSingleLineRowBody(displayBody);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    pressedInBlock: boolean;
    nonPrimaryPress: boolean;
    touchSwipeStart: { x: number; y: number; moved: boolean; canceled: boolean } | null;
    suppressTouchClick: boolean;
  }>({
    pressedInBlock: false,
    nonPrimaryPress: false,
    touchSwipeStart: null,
    suppressTouchClick: false,
  });
  const [swipeState, setSwipeState] = useState<{ offsetPx: number; triggered: boolean } | null>(null);

  const promoteEdit = (caret: LiveBlockCaretTarget) => {
    void preloadLiveBlockEditor();
    if (props.onRequestLiveEdit) {
      flushSync(() => {
        props.onRequestLiveEdit!(messageId, caret);
      });
      return;
    }
    onPromoteToFull();
  };

  return (
    <FastRowOuterShell props={props} onOpenContextMenu={onOpenContextMenu} preloadEditorOnMenu>
          <div
            className="relative"
            data-coeditable-block="true"
            style={swipeState ? { transform: `translateX(${swipeState.offsetPx}px)`, transition: "none" } : undefined}
            onTouchStart={(event: ReactTouchEvent<HTMLDivElement>) => {
              if (event.touches.length !== 1) {
                gestureRef.current.touchSwipeStart = null;
                return;
              }
              const touch = event.touches[0]!;
              gestureRef.current.touchSwipeStart = { x: touch.clientX, y: touch.clientY, moved: false, canceled: false };
              gestureRef.current.suppressTouchClick = false;
            }}
            onTouchMove={(event: ReactTouchEvent<HTMLDivElement>) => {
              const start = gestureRef.current.touchSwipeStart;
              if (!start || event.touches.length !== 1) return;
              const touch = event.touches[0]!;
              const dx = touch.clientX - start.x;
              const dy = touch.clientY - start.y;
              if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
                start.moved = true;
                gestureRef.current.pressedInBlock = false;
              }
              if (!props.onQuickCommentBlock || start.canceled) return;
              const result = evaluateSwipeCommentGesture(dx, dy);
              if (!result.active) {
                if (Math.abs(dy) > 14) start.canceled = true;
                setSwipeState((prev) => (prev ? null : prev));
                return;
              }
              setSwipeState({ offsetPx: result.offsetPx, triggered: result.triggered });
            }}
            onTouchEnd={() => {
              const start = gestureRef.current.touchSwipeStart;
              const shouldTriggerComment = Boolean(swipeState?.triggered && props.onQuickCommentBlock);
              gestureRef.current.touchSwipeStart = null;
              if (swipeState) setSwipeState(null);
              if (start?.moved || shouldTriggerComment) {
                gestureRef.current.suppressTouchClick = true;
                gestureRef.current.pressedInBlock = false;
              }
              if (shouldTriggerComment) {
                props.onQuickCommentBlock!(message);
              }
            }}
            onTouchCancel={() => {
              gestureRef.current.touchSwipeStart = null;
              gestureRef.current.pressedInBlock = false;
              if (swipeState) setSwipeState(null);
            }}
            {...{ [MESSAGE_BODY_ATTRIBUTE]: messageId }}
          >
            {swipeState && (
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute -left-8 top-1 inline-flex size-6 items-center justify-center rounded-full border text-xs transition-colors",
                  swipeState.triggered
                    ? "border-[var(--m-ink-attention,var(--accent))] bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_16%,transparent)] text-[var(--m-ink-attention,var(--accent))]"
                    : "border-border bg-background/90 text-muted-foreground",
                )}
              >
                <MessageSquare className="size-3.5" />
              </span>
            )}
            <div className="relative" data-testid="live-block-editor-shell">
                <div
                  ref={rootRef}
                  role="textbox"
                  aria-multiline="true"
                  tabIndex={0}
                  data-live-block-editor="edit"
                  data-live-block-id={messageId}
                  data-live-block-resting="true"
                  className={isPlainSingleLine ? FAST_RESTING_SURFACE_CLASS_NAME : FAST_RESTING_MARKDOWN_SURFACE_CLASS_NAME}
                  onPointerDown={(event: ReactPointerEvent<HTMLDivElement>) => {
                    if (
                      event.target instanceof Element
                      && event.target.closest("a:not([data-prose-link]), button, summary, [data-inline-edit-bypass='true']")
                    ) {
                      gestureRef.current.pressedInBlock = false;
                      return;
                    }
                    if (event.button !== 0 || isAppleContextMenuCtrlClick(event)) {
                      gestureRef.current.nonPrimaryPress = true;
                      gestureRef.current.pressedInBlock = false;
                      return;
                    }
                    gestureRef.current.suppressTouchClick = false;
                    gestureRef.current.nonPrimaryPress = false;
                    gestureRef.current.pressedInBlock = true;
                    void preloadLiveBlockEditor();
                    armPointerDownEditIntent(
                      { targetKey: draftId, anchor: null, clientX: event.clientX, clientY: event.clientY },
                      event.currentTarget.ownerDocument,
                    );
                  }}
                  onPointerUp={() => { gestureRef.current.nonPrimaryPress = false; }}
                  onPointerCancel={() => {
                    gestureRef.current.nonPrimaryPress = false;
                    gestureRef.current.pressedInBlock = false;
                  }}
                  onMouseDown={(event: ReactMouseEvent<HTMLDivElement>) => {
                    if (event.button === 0 && isCrossDocumentPointerIntent(draftId, event.currentTarget.ownerDocument)) {
                      event.preventDefault();
                      event.stopPropagation();
                    }
                  }}
                  onMouseUp={(event: ReactMouseEvent<HTMLDivElement>) => {
                    if (
                      event.target instanceof Element
                      && event.target.closest("a, button, summary, [data-inline-edit-bypass='true']")
                    ) {
                      gestureRef.current.pressedInBlock = false;
                      return;
                    }
                    if (event.button !== 0 || isAppleContextMenuCtrlClick(event)) return;
                    const wasPressed = gestureRef.current.pressedInBlock;
                    gestureRef.current.pressedInBlock = false;
                    if (gestureRef.current.suppressTouchClick) return;
                    const root = rootRef.current;
                    if (!root || isCrossDocumentPointerIntent(draftId, root.ownerDocument)) return;
                    const sel = root.ownerDocument.defaultView?.getSelection?.();
                    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
                      if (!sel.anchorNode || !sel.focusNode || !root.contains(sel.anchorNode) || !root.contains(sel.focusNode)) {
                        return;
                      }
                      const range = sel.getRangeAt(0);
                      const offsets = resolveDomSelectionRangeInMarkdown(root, displayBody, range);
                      if (offsets && offsets.end > offsets.start) {
                        promoteEdit({ kind: "range", ...offsets });
                      }
                      return;
                    }
                    if (wasPressed) promoteEdit({ kind: "coords", left: event.clientX, top: event.clientY });
                  }}
                  onClick={(event: ReactMouseEvent<HTMLDivElement>) => {
                    if (
                      event.target instanceof Element
                      && event.target.closest("a:not([data-prose-link]), button, summary, [data-inline-edit-bypass='true']")
                    ) {
                      gestureRef.current.pressedInBlock = false;
                      return;
                    }
                    const root = rootRef.current;
                    if (!root || event.button !== 0 || isAppleContextMenuCtrlClick(event)) return;
                    if (gestureRef.current.suppressTouchClick) {
                      gestureRef.current.suppressTouchClick = false;
                      event.preventDefault();
                      event.stopPropagation();
                      clearPointerDownEditIntent(root.ownerDocument);
                      return;
                    }
                    if (isCrossDocumentPointerIntent(draftId, root.ownerDocument)) {
                      event.preventDefault();
                      event.stopPropagation();
                      clearPointerDownEditIntent(root.ownerDocument);
                      return;
                    }
                    const sel = root.ownerDocument.defaultView?.getSelection?.();
                    if (sel && !sel.isCollapsed) return;
                    const resolution = resolveClickEditCaretTarget(
                      draftId,
                      root,
                      displayBody,
                      event.clientX,
                      event.clientY,
                    );
                    if (resolution.action === "abort") return;
                    promoteEdit({ kind: "coords", left: event.clientX, top: event.clientY });
                  }}
                  onFocus={(event: ReactFocusEvent<HTMLDivElement>) => {
                    if (event.target !== rootRef.current) return;
                    if (rootRef.current.dataset.liveBlockFocusReturn === "true") {
                      delete rootRef.current.dataset.liveBlockFocusReturn;
                      return;
                    }
                    if (gestureRef.current.nonPrimaryPress) {
                      gestureRef.current.nonPrimaryPress = false;
                      return;
                    }
                    if (gestureRef.current.pressedInBlock) return;
                    promoteEdit({ kind: "end" });
                  }}
                  onBlur={() => { gestureRef.current.nonPrimaryPress = false; }}
                  onKeyDown={(event: ReactKeyboardEvent<HTMLDivElement>) => {
                    if (event.target instanceof Element && event.target.closest("a[href]")) return;
                    if (wvm.wvmIsFastRestingEditKey(event.key)) {
                      promoteEdit({ kind: "end" });
                    }
                  }}
                >
                  {isPlainSingleLine ? (
                    <p>{displayBody}</p>
                  ) : (
                    <RichMessageContent body={displayBody} onOpenInternalAppLink={props.onOpenInternalAppLink} />
                  )}
                </div>
            </div>
          </div>
          {props.pageEdits?.length && props.channel ? (
            <PageEditCards edits={props.pageEdits} channelId={props.channel.id} messageId={messageId} />
          ) : null}
          {message.ownedConnectorGroups?.length && props.renderConnectorGroup ? (
            <FlowUnplacedEmbeddedCards
              connectorGroups={message.ownedConnectorGroups}
              renderConnectorGroup={props.renderConnectorGroup}
            />
          ) : null}
    </FastRowOuterShell>
  );
}

function canRenderFastGitHubSlipRow(
  props: FullMessageRowProps,
  blockStreamEntry: ReturnType<typeof useBlockStreamEntry>,
  cursorAssignment: BlockCursorAssignment | undefined,
): boolean {
  const m = props.message;
  return wvm.wvmCanRenderFastGitHubSlipRow({
    ...sharedFastRowFlags(props, blockStreamEntry, cursorAssignment),
    hasGitHubSlip: Boolean(m.githubSlip),
    hasMessageId: Boolean(m.messageId),
    hasBlockingMessageFlags: Boolean(m.recalledAt || m.writing || m.sendStatus || m.localSave || m.isEvent || m.problem || m.linkOrigin),
    hasAttachmentsOrThread: Boolean(m.threadReplyCount || m.threadReplies?.length || m.attachments?.length || m.uploads?.length || m.reactions?.length),
    hasAttachedTraces: Boolean(m.attachedWorkTraces?.length || m.attachedConnectorTraces?.length || m.ledgerEvaluationTraces?.length),
  });
}

function FastGitHubSlipMessageRow({
  props,
  onOpenContextMenu,
}: {
  readonly props: FullMessageRowProps;
  readonly onOpenContextMenu: (point: BlockContextMenuPoint, returnFocus: InitialContextMenuReturnFocus) => void;
}) {
  "use no memo";
  return (
    <FastRowOuterShell props={props} onOpenContextMenu={onOpenContextMenu} hasCardBody wrapGutterInRelative>
      <div className="relative">
        <PullRequestSlip entries={props.message.githubSlip!} reviewStatesByPr={props.prReviewStates} />
      </div>
    </FastRowOuterShell>
  );
}

type RowPromotedState = {
  readonly id: string;
  readonly menuPoint: BlockContextMenuPoint | null;
  readonly returnFocus: InitialContextMenuReturnFocus | null;
};

function renderResolvedMessageRow(
  props: FullMessageRowProps,
  blockStreamEntry: ReturnType<typeof useBlockStreamEntry>,
  cursorAssignment: BlockCursorAssignment | undefined,
  promotedState: RowPromotedState | null,
  setPromotedState: (next: RowPromotedState | null) => void,
) {
  if (promotedState?.id !== props.message.id) {
    if (canRenderFastRestingProseRow(props, blockStreamEntry, cursorAssignment)) {
      return (
        <FastRestingProseMessageRow
          props={props}
          onOpenContextMenu={(point, returnFocus) => {
            flushSync(() => {
              setPromotedState({ id: props.message.id, menuPoint: point, returnFocus });
            });
          }}
          onPromoteToFull={() => {
            flushSync(() => {
              setPromotedState({ id: props.message.id, menuPoint: null, returnFocus: null });
            });
          }}
        />
      );
    }
    if (canRenderFastGitHubSlipRow(props, blockStreamEntry, cursorAssignment)) {
      return (
        <FastGitHubSlipMessageRow
          props={props}
          onOpenContextMenu={(point, returnFocus) => {
            flushSync(() => {
              setPromotedState({ id: props.message.id, menuPoint: point, returnFocus });
            });
          }}
        />
      );
    }
  }
  const activePromotion = promotedState?.id === props.message.id ? promotedState : null;
  return (
    <FullMessageRow
      {...props}
      initialContextMenu={activePromotion?.menuPoint ?? null}
      initialContextMenuReturnFocus={activePromotion?.returnFocus ?? null}
    />
  );
}

// Keep the same child mounted when a block joins or leaves the stream.
// Remounting loses the editor's selection, cursor baseline and open menu.
function MessageRowContent({
  props,
  promotedState,
  setPromotedState,
}: {
  readonly props: FullMessageRowProps;
  readonly promotedState: RowPromotedState | null;
  readonly setPromotedState: (next: RowPromotedState | null) => void;
}) {
  const blockStreamEntry = useBlockStreamEntry(props.message.messageId);
  const cursorAssignment = use(RowCursorContext);
  return renderResolvedMessageRow(props, blockStreamEntry, cursorAssignment, promotedState, setPromotedState);
}

export const MessageRow = memo(function MessageRow(props: FullMessageRowProps) {
  "use no memo";
  const [promotedState, setPromotedState] = useState<RowPromotedState | null>(null);
  return <MessageRowContent props={props} promotedState={promotedState} setPromotedState={setPromotedState} />;
});

function FullMessageRow({
  initialContextMenu = null,
  initialContextMenuReturnFocus = null,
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
  onAnswerAgentlessMessage,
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
  collaborativeSelections,
  coEditEditorColor,
  coEditBaselineCache,
  onQuickCommentBlock,
  openReductionAnchors,
  renderInlineCommentSlot,
  onStartInlineComment,
  readingFocus,
  onCursorFlagClick,
  onJumpToMessage,
  onHandleApprovalInSidePanel,
  turnContinued = false,
  stalledNoticeState,
  handoffLiveState,
  prReviewStates,
  renderConnectorGroup,
  blockFoldExpanded,
  onToggleBlockFold,
  liveEditActive = false,
  liveEditFocused = false,
  liveEditCaret,
  liveEditInitialBody,
  liveEditBaselineBody,
  liveEditInitialFiles,
  liveEditSeed = 0,
  liveEditCrdtConfig,
  remoteEditDraft,
  onRequestLiveEdit,
  onPrewarmLiveEdit,
  onCancelLiveEdit,
  onLiveFocusChange,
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
  onDismissProblem,
  onUnsentAction,
  onOpenThread,
  onMentionSender,
  onRebornSender,
  reborningSender,
  onQuestionnaireAnswer,
  onOpenAgentTrace,
  onOpenHumanProfile,
  onOpenInternalAppLink,
}: FullMessageRowProps & {
  readonly initialContextMenu?: BlockContextMenuPoint | null;
  readonly initialContextMenuReturnFocus?: InitialContextMenuReturnFocus | null;
}) {
  const rowScopeRef = useMountScope("visit", "message-row");
  const viewerUserId = wvm.wvmStripUserPrefix(currentUserIdentityId);

  // A reply watched while it was written stays open once its message stands here, so it does not fold under its reader.
  const [expanded, setExpanded] = useState(initiallyExpanded || Boolean(message.writing));
  const [dismissingProblem, setDismissingProblem] = useState(false);
  const [proofOpen, setProofOpen] = useState(false);
  const toggleProof = useCallback(() => setProofOpen((open) => !open), []);
  const proofGroups = useMemo(
    () => buildProofTermActorGroups(message.attachedWorkTraces, message.attachedConnectorTraces, message.ledgerEvaluationTraces),
    [message.attachedWorkTraces, message.attachedConnectorTraces, message.ledgerEvaluationTraces],
  );
  const proofSummary = useMemo(() => summarizeProofTermGroups(proofGroups), [proofGroups]);
  const [copied, setCopied] = useState(false);
  const [copiedAttachmentId, setCopiedAttachmentId] = useState<string | null>(null);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [failedAttachmentCopyId, setFailedAttachmentCopyId] = useState<string | null>(null);
  const actionsRef = useRef<HTMLDivElement | null>(null);
  const [contextMenu, setContextMenu] = useState<BlockContextMenuPoint | null>(initialContextMenu);
  const contextMenuReturnFocusRef = useRef<HTMLElement | null>(null);
  const initialMenuReturnFocusRef = useRef<InitialContextMenuReturnFocus | null>(
    initialContextMenu ? (initialContextMenuReturnFocus ?? "resting_block") : null,
  );
  const closeContextMenu = useCallback((reason?: "escape") => {
    const explicitTarget = contextMenuReturnFocusRef.current;
    const initialFallback = initialMenuReturnFocusRef.current;
    contextMenuReturnFocusRef.current = null;
    initialMenuReturnFocusRef.current = null;
    const returnTarget =
      (explicitTarget?.isConnected ? explicitTarget : null)
      ?? (initialFallback === "author_gutter"
        ? actionsRef.current?.querySelector<HTMLElement>("[data-testid='block-author-gutter']") ?? null
        : initialFallback === "resting_block"
          ? actionsRef.current?.querySelector<HTMLElement>("[data-live-block-resting='true']") ?? null
          : initialFallback && "external" in initialFallback
            ? (actionsRef.current?.querySelector<HTMLElement>("[data-live-block-resting='true']") ?? initialFallback.external)
            : null);
    setContextMenu(null);
    if (reason === "escape" && returnTarget?.isConnected) {
      if (returnTarget.dataset.liveBlockResting === "true") {
        returnTarget.dataset.liveBlockFocusReturn = "true";
        try {
          returnTarget.focus({ preventScroll: true });
        } finally {
          delete returnTarget.dataset.liveBlockFocusReturn;
        }
      } else {
        returnTarget.focus({ preventScroll: true });
      }
    }
  }, []);
  const [openAttachment, setOpenAttachment] = useState<ChannelAttachment | null>(null);
  const [, setAttachmentMediaRevision] = useState(0);
  const [rebornControlVisible, setRebornControlVisible] = useState(false);
  const [rebornSenderArmed, setRebornSenderArmed] = useState(false);
  const [rebornToolbarPosition, setRebornToolbarPosition] = useState<CSSProperties>({ left: 0, top: 0 });
  const blockStreamStore = useContext(ChannelBlockStreamContext);
  const flowSync = useContext(FlowSyncContext);
  const readerLocale = useReaderLocale();

  const imageAttachments = useMemo(
    () => (message.attachments ?? []).filter((a) => presentationAttachmentKind(a) === "image"),
    [message.attachments],
  );
  useSystemBackHandler(Boolean(openAttachment), () => {
    setOpenAttachment(null);
    return true;
  });

  const attachmentMediaMountedRef = useRef(true);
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
  const humanSenderUserId = message.senderKind === "user" && message.senderId ? wvm.wvmStripUserPrefix(message.senderId) : null;

  // A reply still being written has no words of its own: this row alone reads them as they come, and lets a
  // frame that arrives while it is busy drawing the last one wait.
  const writing = Boolean(message.writing);
  // A row for work in progress is a presence mark: who, and what they are doing now. Who owns the Instance,
  // its machine, model and effort do not change while it works, so they wait behind its name.
  const [liveIdentityOpen, setLiveIdentityOpen] = useState(false);
  const identityShown = !writing || liveIdentityOpen;
  // A reply being written is announced inline by its collaborative caret + ink wash (no duplicate "Writing" header line).
  const liveMark = null;
  // Unified `block_stream_v1` monotonic lattice + channel-scoped local commit overlay.
  // Always subscribed unconditionally: local click/edit UI state MUST NEVER sever or
  // blank the unidirectional stream projection (`DO -> ChannelBlockStreamStore -> Row`).
  const blockStreamEntry = useBlockStreamEntry(message.messageId);
  const blockStreamProjection = resolveBlockStreamProjection(blockStreamEntry, message);
  const blockStreamView = blockStreamProjection.view;
  const persistedStreamOverlayBody = blockStreamProjection.persistedOverlayBody;
  // A peer's transient prose and selection belong to the reader. Never sync
  // them into a mounted editor or displace a local edit waiting to be saved.
  const previewRemoteEdit = Boolean(
    remoteEditDraft && !message.localSave && !liveEditActive && !liveEditFocused
    && blockStreamView?.text === undefined && persistedStreamOverlayBody === undefined,
  );
  const rawMessageBody = blockStreamView?.text
    ?? persistedStreamOverlayBody
    ?? (previewRemoteEdit ? remoteEditDraft?.draft.body : undefined)
    ?? message.body;
  const unifiedStream = useSmoothStreamState(
    rawMessageBody,
    Boolean(blockStreamView?.streaming),
  );
  const isActivelyStreaming = writing || blockStreamProjection.streaming || unifiedStream.advancing;
  const messageBody = unifiedStream.text ?? rawMessageBody;
  const committedDisplayBody = normalizeMessageBodyForDisplay(
    persistedStreamOverlayBody ?? message.body,
    message.senderKind,
  );
  const answerFrom = message.senderKind === "system" ? message.metadata?.nornAnswerFrom : undefined;
  const displayBody = normalizeMessageBodyForDisplay(
    foldsDiscussionHead ? foldedDiscussionBody(messageBody)
      : typeof answerFrom === "number" && answerFrom > 0 ? messageBody.slice(0, answerFrom) : messageBody,
    message.senderKind,
  );
  const nonOperationalRanges = useMemo(() => (/[@＠]/u.test(displayBody) ? nonOperationalMentionRanges(displayBody) : []), [displayBody]);
  const connectorInvocation = useMemo(() => (contextOnly || message.editedAt ? undefined : parseConnectorInvocation(displayBody)),
    [contextOnly, message.editedAt, displayBody]);

  const nornDelivery = useMemo(() => {
    if (contextOnly || message.editedAt || !message.messageId || typeof answerFrom !== "number" || answerFrom <= 0) return;
    const address = displayBody.split("\n", 1)[0]!;
    if (existingInstanceMentionScanner().exec(address)?.[0] !== address) return;
    const [ref] = requestReferenceSpans(displayBody);
    if (ref) return { address, ref: ref.requestRef, messageId: message.messageId,
      target: invocationTargets?.find(target => target.sourceMention === address) };
  }, [answerFrom, contextOnly, displayBody, invocationTargets, message.editedAt, message.messageId]);

  const mentionReadMessageScope = useMemo<MentionReadMessageScope>(() => buildMentionReadMessageScope({
    contextOnly,
    displayBody,
    rawBody: message.body,
    nonOperationalRanges,
    messageId: message.messageId,
    own: message.own,
    sentAt: message.sentAt,
    editedAt: message.editedAt,
    sequence: message.sequence,
    mentionReadStatuses: message.mentionReadStatuses,
    commandNotices: message.commandNotices,
    interruptedInstances: message.interruptedInstances,
    reusedInstances: message.reusedInstances,
    nornDelivery,
    launches: agentLaunches,
    stops: agentStops,
    stopReceiptsLoaded,
    rejections: invocationRejections,
    continuations: continuationInvocations,
    executions: messageTargetEvidence?.executions,
    launchStatusUnavailable,
    onRetryLaunch: onRetryAgentLaunch,
    onLaunchAnyway,
    onRunCommand,
  }), [
    message.mentionReadStatuses, message.sequence, agentLaunches, agentStops, stopReceiptsLoaded, invocationRejections,
    message.commandNotices, message.interruptedInstances, message.reusedInstances, continuationInvocations, messageTargetEvidence,
    launchStatusUnavailable, onRetryAgentLaunch, onLaunchAnyway, onRunCommand, contextOnly, displayBody, nonOperationalRanges, nornDelivery,
    message.editedAt, message.own, message.messageId, message.body, message.sentAt,
  ]);

  const privateEventOwner = message.senderKind === "app" && message.provenance !== "system_fact"
    && typeof message.metadata?.xmatrixPrivateConnectorResultOwner === "string";
  const githubFact = useMemo(() => {
    const fact = timelineItemGitHubFact(message);
    return fact?.event === "reviewed" || fact?.event === "commented" ? fact : undefined;
  }, [message]);
  const spaceFlowFeed = useMemo(
    () => (message.senderKind === "system" && !message.recalledAt ? spaceFlowFeedFactOf(message.metadata) : undefined),
    [message.senderKind, message.recalledAt, message.metadata],
  );
  const spacePageFeed = useMemo(
    () => (message.senderKind === "system" && !message.recalledAt ? spacePageFeedFactOf(message.metadata) : undefined),
    [message.senderKind, message.recalledAt, message.metadata],
  );
  const workActivity = useMemo(() => {
    const activity = message.recalledAt ? undefined : timelineItemActivity(message);
    return activity?.kind === "work" ? activity : undefined;
  }, [message]);
  const eventCard = useMemo(() => {
    if (!wvm.wvmShouldCheckEventCard(
      message.senderKind ?? "",
      message.provenance === "system_fact",
      privateEventOwner,
      Boolean(message.githubSlip),
      Boolean(githubFact),
      Boolean(workActivity),
    )) return undefined;
    const stored = eventCardOf(message.metadata);
    if (stored) return stored;
    if (message.senderId === "app:stripe") {
      const legacy = legacyStripeEventFacts(message.body);
      if (legacy) return stripeEventWords(legacy).card;
    }
    return legacyConnectorEventCard(message.senderId, message.body);
  }, [
    message.senderKind, message.provenance, privateEventOwner, message.githubSlip,
    githubFact, workActivity, message.senderId, message.metadata, message.body,
  ]);
  const connectorReceipt = useMemo(() => (message.senderKind !== "app" ? undefined
    : message.provenance === "system_fact" ? parseConnectorReceipt(message.body)
    : privateEventOwner ? [{ subject: "New update", detail: "", private: true }] : undefined),
  [message.senderKind, message.provenance, message.body, privateEventOwner]);

  const questionnaire = questionnaireMetadata(message.metadata);
  const hubMetadata = message.provenance === "system_fact" ? message.metadata : undefined;
  const onboardingStage = onboardingStageOf(hubMetadata);
  const signedOutNotice = harnessSignedOutNoticeOf(hubMetadata);
  const offlineNotice = signedOutNotice ? null : machineOfflineNoticeOf(hubMetadata);
  const turnFailure = signedOutNotice ? null : turnFailureEvidenceOf(message.metadata);
  const stalledTurn = signedOutNotice || turnFailure ? null : stalledTurnNoticeInfoOf(message.metadata);
  const quotaRetryId = (message.problem?.latest ?? message).problemUpdate?.retryId
    ?? quotaRetryOfferId(message.problem?.retry?.metadata) ?? quotaRetryOfferId(message.metadata);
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

  const recoverAttachmentMedia = useCallback(async (attachment: ChannelAttachment) => {
    const recovered = await recoverChannelAttachmentStreamMedia(attachmentMediaContext(), attachment);
    if (!recovered) return null;
    setOpenAttachment((cur) => (cur?.id === attachment.id && mediaStore.active && !mediaStore.released
      ? { ...recovered, kind: presentationAttachmentKind(recovered) } : cur));
    return attachmentSource(recovered);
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
      if (openAttachment.kind === "image" && isLightboxCopyImageShortcut(event)) {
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

  const downloadError = downloadFailed && <span role="alert" className="rounded-md bg-destructive px-2 py-1 text-sm text-white">
    Download failed. Try again.
  </span>;

  function attachmentLightbox(open: ChannelAttachment) {
    const openId = relayV2AttachmentMediaIdentity(open);
    const openProgress = openId ? mediaStore.progress.get(openId) : undefined;
    const copyTitle = attachmentCopyLabel(open.name, failedAttachmentCopyId === open.id, copiedAttachmentId === open.id);
    const actions = (
      <>
        <button type="button" onClick={() => void downloadMessageAttachment(open)}
          title={`Download ${open.name}`} aria-label={`Download ${open.name}`}
          className={cn("app-attachment-lightbox-download absolute left-1 top-1 size-10", LIGHTBOX_BUTTON_CLASS)}>
          <Download className="size-5" />
        </button>
        {downloadError && <span className="absolute left-1 top-14">{downloadError}</span>}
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
    setDownloadFailed(false);
    try {
      const resolved = await resolveChannelAttachmentDownload(attachmentMediaContext(), attachment);
      if (!resolved) throw new Error("Attachment unavailable");
      const anchor = document.createElement("a");
      anchor.href = resolved.href;
      anchor.download = attachmentDownloadName(resolved.attachment);
      anchor.hidden = true;
      document.body.append(anchor);
      try { anchor.click(); } finally { anchor.remove(); }
    } catch {
      setDownloadFailed(true);
      rowScopeRef.current?.timeout(() => setDownloadFailed(false), 4000);
    }
  }

  const resolveEditSeed = () => {
    // Z3-proved edit-entry seed & baseline plan (`channel_edit_seed_plan`):
    // refuses active streams unconditionally and preserves persisted DO overlays
    // as clean baselines (`initialDirty = false`) ahead of `historyBook`.
    const seedPlan = channelEditSeedPlan({
      isWritingNew: writing,
      isStreamActive: blockStreamProjection.streaming,
      isSmoothDraining: unifiedStream.advancing,
      hasPersistedOverlay: persistedStreamOverlayBody !== undefined,
      hasRemoteDraft: previewRemoteEdit,
      seedDiffersFromHistory: (previewRemoteEdit ? displayBody : committedDisplayBody) !== message.body,
    });
    if (seedPlan === "block_entry_streaming") return null;
    return { seedPlan, baseBody: committedDisplayBody };
  };

  const openLiveEditAt = (caret: LiveBlockCaretTarget) => {
    if (!message.messageId) return;
    const seed = resolveEditSeed();
    if (!seed) return;
    if (seed.seedPlan === "seed_from_persisted_overlay") {
      onRequestLiveEdit?.(message.messageId, caret, seed.baseBody, seed.baseBody);
    } else {
      // Clicking a preview does not adopt another person's unsaved text.
      // Passing it as an override would mark the local editor dirty on focus.
      onRequestLiveEdit?.(message.messageId, caret);
    }
  };

  const requestEdit = () => {
    openLiveEditAt({ kind: "end" });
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
  function canOpenRowMenu(event: ReactMouseEvent<HTMLDivElement>): boolean {
    const hasHover = typeof window.matchMedia === "function" && window.matchMedia("(hover: hover)").matches;
    const isExcluded = Boolean(event.target instanceof Element && event.target.closest("a, img, video, audio, input, textarea, select, [data-live-block-editor='insert']"));
    return wvm.wvmCanOpenFullRowContextMenu(
      hasHover,
      recalled,
      isOutboundPending,
      liveEditActive,
      Boolean(contextMenu),
      isExcluded,
      window.getSelection()?.isCollapsed === false,
    );
  }

  function handleRowMouseDown(event: ReactMouseEvent<HTMLDivElement>) {
    if (event.button !== 2 && !(event.button === 0 && isAppleContextMenuCtrlClick(event))) return;
    // Focusing a live editor changes the virtualized range. Keep the pressed
    // row under the pointer until the browser sends its contextmenu event.
    if (canOpenRowMenu(event)) event.preventDefault();
  }

  function handleRowContextMenu(event: ReactMouseEvent<HTMLDivElement>) {
    if (!canOpenRowMenu(event)) return;
    event.preventDefault();
    const targetElement = event.target instanceof Element ? event.target : null;
    const restingBlock =
      targetElement?.closest<HTMLElement>("[data-live-block-resting='true']")
      ?? actionsRef.current?.querySelector<HTMLElement>("[data-live-block-resting='true']")
      ?? null;
    const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    contextMenuReturnFocusRef.current =
      restingBlock
      ?? (active && actionsRef.current?.contains(active) ? active : null)
      ?? (active && active !== document.body ? active : null);
    const rect = event.currentTarget.getBoundingClientRect();
    setContextMenu(wvm.wvmResolveRowContextMenuPoint(event.clientX, event.clientY, rect.left, rect.top));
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
    const tileVm = wvm.wvmBuildAttachmentTileModel(
      display.kind,
      display.name,
      display.mimeType ?? undefined,
      Boolean(source),
      Boolean(upload),
      Boolean(mediaProgress),
    );
    return (
      <div key={attachment.id} className={cn("group/attachment relative min-w-0",
        tileVm.isWideSpan && "col-span-2 sm:col-span-3")}>
        {playableMediaKind(display.mimeType, display.name) === "audio" ? (
          <div data-inline-edit-bypass="true" className="app-paper-tile p-3">
            <div className="mb-2 truncate text-sm font-medium">{display.name}</div>
            {source ? <MediaPlayer kind="audio" src={source} name={display.name} onRecoverSource={() => recoverAttachmentMedia(display)} />
              : mediaLoadFailed ? <AttachmentMediaUnavailable />
              : <MediaDownloadProgress label={tileVm.audioProgressLabel} progress={mediaProgress} className="min-h-16 text-muted-foreground" />}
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
          <button type="button" title={tileVm.buttonTitle}
            aria-label={tileVm.buttonTitle}
            onClick={() => void (tileVm.primaryAction === "open" ? openMessageAttachment : downloadMessageAttachment)(display)}
            className="app-paper-tile flex w-full min-w-0 items-center gap-3 px-3 py-3 text-left transition-colors">
            <span className="flex size-10 shrink-0 items-center justify-center text-muted-foreground">
              {display.kind === "markdown" ? <FileText className="size-5" /> : <Paperclip className="size-5" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-foreground">{display.name}</span>
              <span className="block text-xs text-muted-foreground">{tileVm.subtitleKind} - {formatFileSize(display.size)}</span>
            </span>
            {upload ? <SentUploadProgress upload={upload} media={false} />
              : display.kind === "markdown" ? <Maximize2 className="size-4 shrink-0 text-muted-foreground" /> : <Download className="size-4 shrink-0 text-muted-foreground" />}
          </button>
        ) : (
          <button type="button" aria-label={`Open ${display.name}`}
            onClick={() => { if (!isFlowMediaDragClickSuppressed()) void openMessageAttachment(display); }}
            data-lightbox-origin={display.id}
            className={MESSAGE_IMAGE_ATTACHMENT_CLASS}>
            {upload && <SentUploadProgress upload={upload} media />}
            {imageSurfaceState === "media" ? <LoadingImage src={source} alt={display.name} draggable={false} className="block aspect-square w-full object-cover" />
              : imageSurfaceState === "unavailable" ? <AttachmentMediaUnavailable />
              : <MediaSkeleton label="Loading image" className="app-media-skeleton-image aspect-square min-h-0" />}
          </button>
        )}
        {tileVm.showImageHoverActions && (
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
  const handleAttachedCursorClick = useCallback(
    (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => {
      onCursorFlagClick?.(toCursorFlagActor(cursor), event);
    },
    [onCursorFlagClick],
  );
  const cursorBlockId = message.messageId ?? message.id;
  const problemLatest = message.problem?.latest ?? message;
  const problemHandoff = problemLatest.problemUpdate?.handoff ?? message.problemUpdate?.handoff;
  const problemSourceInstanceId = problemLatest.senderInstanceId ?? message.senderInstanceId;
  const problemSourceHarness = (problemLatest.face.kind === "agent" ? problemLatest.face.harness : (message.face.kind === "agent" ? message.face.harness : undefined)) ?? undefined;
  const problemSourceMachineId = problemLatest.senderMachineId ?? message.senderMachineId;
  const problemSourceOwnerUserId = problemLatest.senderMachineOwnerUserId ?? message.senderMachineOwnerUserId;
  const renderRecovery = (entry: TimelineItem, body: string, retryId?: string): ReactNode => {
    const metadata = entry.provenance === "system_fact" ? entry.metadata : undefined;
    const signedOut = harnessSignedOutNoticeOf(metadata);
    const offline = machineOfflineNoticeOf(metadata);
    const rejection = launchRejectionNoticeOf(metadata, body);
    const isLatestProblemEntry = entry.id === message.problem?.latest.id || entry === message;
    if (retryId && channel) {
      const entryFailure = turnFailureEvidenceOf(entry.metadata) ?? (isLatestProblemEntry ? turnFailure : null);
      return (
        <QuotaRetryNotice
          key={retryId}
          id={retryId}
          channelId={channel.id}
          body={body}
          handoff={isLatestProblemEntry ? problemHandoff : entry.problemUpdate?.handoff}
          handoffLiveState={isLatestProblemEntry ? handoffLiveState : undefined}
          sourceInstanceId={entry.senderInstanceId ?? (isLatestProblemEntry ? problemSourceInstanceId : undefined)}
          sourceAgent={entry.author || message.author}
          sourceHarness={(entry.face.kind === "agent" ? entry.face.harness : (isLatestProblemEntry ? problemSourceHarness : undefined)) ?? undefined}
          sourceMachineId={entry.senderMachineId ?? (isLatestProblemEntry ? problemSourceMachineId : undefined)}
          sourceOwnerUserId={entry.senderMachineOwnerUserId ?? (isLatestProblemEntry ? problemSourceOwnerUserId : undefined)}
          resetsAt={entryFailure?.usageLimit?.resetsAt}
          onJumpToMessage={onJumpToMessage ? (targetId: string) => onJumpToMessage(targetId) : undefined}
          spaceId={channel.spaceId ?? null}
          token={token}
          userId={viewerUserId}
          footerAction={isLatestProblemEntry ? subtleSupportOffer : undefined}
        />
      );
    } else if (signedOut) {
      return (
        <HarnessSignedOutNotice signedOut={signedOut.signedOut} requestedBy={signedOut.requestedBy}
          spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId} onHandleInSidePanel={onHandleApprovalInSidePanel ? () => onHandleApprovalInSidePanel(entry.messageId) : undefined}
          onSignedIn={signedOut.summon && onResendRefusedSummon && (() => onResendRefusedSummon(signedOut.summon!.sourceMessageId, signedOut.summon!.sourceMention))}
          notice={<RichMessageContent body={body} onOpenInternalAppLink={onOpenInternalAppLink} />} />
      );
    } else if (offline) {
      return (
        <MachineOfflineNotice offline={offline.offline} sourceMention={offline.summon?.sourceMention}
          spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId}
          onResend={offline.summon && onResendRefusedSummon && ownsRefusedSummon?.(offline.summon.sourceMessageId)
            ? () => onResendRefusedSummon(offline.summon!.sourceMessageId, offline.summon!.sourceMention) : undefined} />
      );
    } else if (rejection) {
      return (
        <LaunchRejectionNotice code={rejection.code} hubBody={rejection.hubBody}
          spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId}
          onResend={rejection.summon && onResendRefusedSummon && ownsRefusedSummon?.(rejection.summon.sourceMessageId)
            ? () => onResendRefusedSummon(rejection.summon!.sourceMessageId, rejection.summon!.sourceMention) : undefined} />
      );
    }
    return null;
  };
  const composeActions = useContext(DocumentComposeActionsContext);
  const machineRunFailure = isMachineRunFailureNotice(message);
  const cardRoute = wvm.wvmResolveCardBodyRoute({
    hasOnboardingStage: Boolean(onboardingStage),
    hasSupportHandoff: Boolean(supportHandoff),
    hasCrossSpaceRead: Boolean(crossSpaceRead),
    hasNornRequest: Boolean(nornRequest),
    hasChannel: Boolean(channel),
    hasSettingsRequest: Boolean(settingsRequest),
    hasToken: Boolean(token),
    hasMessageId: Boolean(message.messageId),
    hasSequence: Boolean(message.sequence),
    hasSecretRequest: Boolean(secretRequest),
    hasSecretAccessRequest: Boolean(secretAccessRequest),
    hasQuestionnaire: Boolean(questionnaire),
    hasRoutingDecision: Boolean(routingDecision),
    hasQuotaRetryId: Boolean(quotaRetryId),
    hasSignedOutNotice: Boolean(signedOutNotice),
    hasOfflineNotice: Boolean(offlineNotice),
    hasLaunchRejection: Boolean(launchRejection),
    hasTurnFailure: Boolean(turnFailure),
    hasStalledTurn: Boolean(stalledTurn),
    hasSpaceFlowFeed: Boolean(spaceFlowFeed),
    hasSpacePageFeed: Boolean(spacePageFeed),
    hasEventCard: Boolean(eventCard),
    hasGitHubSlip: Boolean(message.githubSlip),
    hasGitHubFact: Boolean(githubFact),
    hasWorkActivity: Boolean(workActivity),
    hasConnectorReceipt: Boolean(connectorReceipt),
    isMachineRunFailure: machineRunFailure,
    problemCount: message.problem?.count ?? 0,
    canReportFailure,
    isEvent: Boolean(message.isEvent),
  });
  let baseCardBody: ReactNode = null;
  switch (cardRoute.kind) {
    case "onboarding": {
      const connectSourceId = onboardingStage === "connect-agents"
        ? (message.replyToMessageId ?? message.replyTo?.messageId)
        : undefined;
      const canAnswerConnectSource = Boolean(
        connectSourceId && onAnswerAgentlessMessage && (!ownsRefusedSummon || ownsRefusedSummon(connectSourceId)),
      );
      baseCardBody = (
        <OnboardingMessage
          stage={onboardingStage!}
          spaceId={channel?.spaceId ?? null}
          token={token}
          userId={viewerUserId}
          onStartFlow={composeActions?.onStartFlow}
          recoverGuide={composeActions?.recoverWelcomeGuide}
          onAnswerSourceMessage={canAnswerConnectSource && connectSourceId && onAnswerAgentlessMessage
            ? (harness) => onAnswerAgentlessMessage(connectSourceId, harness)
            : undefined}
        />
      );
      break;
    }
    case "support_handoff":
      baseCardBody = (
        <SupportHandoffCard card={supportHandoff!} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel}
          body={<RichMessageContent body={displayBody} onOpenInternalAppLink={onOpenInternalAppLink} />} />
      );
      break;
    case "cross_space_read":
      baseCardBody = <CrossSpaceReadCard request={crossSpaceRead!} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel} />;
      break;
    case "norn_request": {
      const activeCardCursors: NornCardLiveCursor[] = (recalled ? [] : attachedFor(use(RowCursorContext))).map((cursor) => ({
        actorKind: cursor.actorKind,
        actorId: cursor.actorId,
        color: cursor.color,
        label: cursor.label,
        verbText: cursor.verbText,
        face: cursor.face,
        liveInstanceId: cursor.liveInstanceId,
        live: cursor.showCaret,
        onClick: onCursorFlagClick ? (event) => onCursorFlagClick(toCursorFlagActor(cursor), event) : undefined,
      }));
      const nornNotice = message.commandNotices?.[0];
      const nornActivityFooter = !recalled && proofSummary ? (
        <div
          className="mt-2.5 border-t border-foreground/[0.06] pt-2"
          data-testid="norn-card-activity-footer"
        >
          <button
            type="button"
            data-testid="norn-card-activity-toggle"
            aria-expanded={proofOpen}
            title={proofSummary.fullLabel}
            onClick={(event) => {
              event.stopPropagation();
              toggleProof();
            }}
            className="inline-flex max-w-full cursor-pointer items-center gap-1.5 text-[12px] leading-[1.4] tabular-nums text-[var(--app-panel-ink-muted,var(--muted-foreground))] transition-colors hover:text-foreground"
          >
            <ChevronRight
              aria-hidden="true"
              className={cn("size-3.5 shrink-0 opacity-75 transition-transform", proofOpen && "rotate-90")}
            />
            <span className="min-w-0 truncate">{proofSummary.fullLabel}</span>
          </button>
          {proofOpen && proofGroups.length > 0 ? <BlockProofTermPanel groups={proofGroups} /> : null}
        </div>
      ) : undefined;
      baseCardBody = (
        <NornRequestCard request={nornRequest!} channelId={channel!.id} token={token} userId={viewerUserId}
          render={(text) => <RichMessageContent body={text} onOpenInternalAppLink={onOpenInternalAppLink} />}
          onHandleInSidePanel={handleThisCardInSidePanel}
          activityFooter={nornActivityFooter}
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
                }))}
                onCursorClick={onCursorFlagClick ? handleAttachedCursorClick : undefined}
              />
            ),
          } : {})}
          {...(nornNotice?.body ? { outcome: nornNotice.body } : {})}
          {...(nornNotice?.nornResolution ? { resolution: nornNotice.nornResolution } : {})}
          {...(onJumpToMessage ? { onJumpToMessage: (targetId: string) => onJumpToMessage(targetId) } : {})} />
      );
      break;
    }
    case "settings_request":
      baseCardBody = (
        <SettingsCard channelId={channel!.id} messageId={message.messageId!} sequence={message.sequence!} token={token!}
          userId={viewerUserId} agentName={settingsRequest!.agentName} onHandleInSidePanel={handleThisCardInSidePanel}
          {...(settingsRequest!.reason ? { reason: settingsRequest!.reason } : {})} />
      );
      break;
    case "secret_request":
      baseCardBody = <SecretRequestCardView request={secretRequest!} messageId={message.messageId} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel} />;
      break;
    case "secret_access_request":
      baseCardBody = <SecretAccessRequestCardView request={secretAccessRequest!} messageId={message.messageId} token={token} userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel} />;
      break;
    case "questionnaire":
      baseCardBody = <QuestionnaireMessage questionnaire={questionnaire!} message={message} onAnswer={onQuestionnaireAnswer} onHandleInSidePanel={handleThisCardInSidePanel} />;
      break;
    case "routing_decision":
      baseCardBody = (
        <details className="group/routing text-xs text-muted-foreground" data-testid="routing-decision-proof">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 py-0.5 hover:text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronDown aria-hidden="true" className="size-3 shrink-0 -rotate-90 transition-transform group-open/routing:rotate-0" />
            <span>Routing decision</span>
          </summary>
          <div className="mt-1.5">
            <RoutingDecisionBoard decision={routingDecision!} />
          </div>
        </details>
      );
      break;
    case "recovery":
      baseCardBody = renderRecovery(message.problem?.latest ?? message, displayBody, quotaRetryId);
      break;
    case "turn_failure": {
      const upstreamFailure = isUpstreamTurnProblem(turnFailure!);
      baseCardBody = (
        <TurnFailureNotice
          evidence={turnFailure!}
          agent={message.author}
          body={displayBody}
          continued={turnContinued}
          handoff={problemHandoff}
          handoffLiveState={handoffLiveState}
          sourceInstanceId={problemSourceInstanceId}
          sourceHarness={problemSourceHarness}
          sourceMachineId={problemSourceMachineId}
          sourceOwnerUserId={problemSourceOwnerUserId}
          channelId={channel?.id}
          onJumpToMessage={onJumpToMessage ? (targetId: string) => onJumpToMessage(targetId) : undefined}
          spaceId={channel?.spaceId ?? null}
          token={token}
          userId={viewerUserId}
          {...(upstreamFailure ? { footerAction: subtleSupportOffer } : { actions: supportOffer })}
        />
      );
      break;
    }
    case "stalled_turn":
      baseCardBody = (
        <StalledTurnNotice
          info={stalledTurn!}
          body={displayBody}
          foldedNotices={message.foldedStalledNotices}
          settled={stalledNoticeState?.settled ?? turnContinued}
          canStop={stalledNoticeState?.canStop ?? false}
          resolvedAddress={stalledNoticeState?.resolvedAddress}
          spaceId={channel?.spaceId ?? null}
          token={token}
          userId={viewerUserId}
          footerAction={subtleSupportOffer}
        />
      );
      break;
    case "space_flow_feed":
      baseCardBody = (
        <SpaceFlowFeedSlip
          fact={spaceFlowFeed!}
          messageId={message.messageId}
          expanded={blockFoldExpanded}
          onToggle={message.messageId && onToggleBlockFold ? () => onToggleBlockFold(blockFoldGroupId(message.messageId!)) : undefined}
          onOpenInternalAppLink={onOpenInternalAppLink}
        />
      );
      break;
    case "space_page_feed":
      baseCardBody = (
        <SpacePageFeedSlip
          fact={spacePageFeed!}
          messageId={message.messageId}
          expanded={blockFoldExpanded}
          onToggle={message.messageId && onToggleBlockFold ? () => onToggleBlockFold(blockFoldGroupId(message.messageId!)) : undefined}
          onOpenInternalAppLink={onOpenInternalAppLink}
        />
      );
      break;
    case "event_card":
      baseCardBody = (
        <EventCard
          card={eventCard!}
          providerId={message.face.kind === "app" ? message.face.id : undefined}
          spaceId={channel?.spaceId ?? null}
          token={token}
          userId={viewerUserId}
        />
      );
      break;
    case "github_slip":
      baseCardBody = <PullRequestSlip entries={message.githubSlip!} reviewStatesByPr={prReviewStates} />;
      break;
    case "github_fact":
      baseCardBody = <GitHubWordsSlip fact={githubFact!} />;
      break;
    case "work_activity": {
      const who = { name: message.author, face: message.face };
      baseCardBody = message.foldedWorkTraces?.length
        ? <FoldedWorkActivityRow traces={message.foldedWorkTraces} />
        : <WorkActivityFold activity={workActivity!} who={who} />;
      break;
    }
    case "connector_receipt":
      baseCardBody = (
        <div {...(message.messageId && !connectorReceipt!.some((e) => e.private) ? { [MESSAGE_BODY_ATTRIBUTE]: message.messageId } : {})}>
          <ConnectorReceiptCard entries={connectorReceipt!} collapsed={receiptCollapsible && !expanded} onOpenInternalAppLink={onOpenInternalAppLink}
            {...(channel && message.messageId && typeof message.metadata?.xmatrixPrivateConnectorResultOwner === "string"
              ? { privateResult: { channelId: channel.id, messageId: message.messageId, ownerUserId: message.metadata.xmatrixPrivateConnectorResultOwner, token } } : {})} />
          {channel && token && !contextOnly && message.messageId && message.sequence && connectorReceiptFixesOf(message.metadata).length ? (
            <SettingsCard channelId={channel.id} messageId={message.messageId} sequence={message.sequence} token={token}
              userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel} />
          ) : null}
        </div>
      );
      break;
    case "machine_run_failure":
      baseCardBody = <NamedMachineRunFailureNotice body={displayBody} metadata={message.metadata} spaceId={channel?.spaceId} token={token} userId={viewerUserId} actions={supportOffer} />;
      break;
  }

  if (cardRoute.wrapProblemHistory && baseCardBody) {
    baseCardBody = <ProblemHistory item={message} renderAction={renderRecovery} standalone={Boolean(signedOutNotice)}
      spaceId={channel?.spaceId ?? null} token={token} userId={viewerUserId}>{baseCardBody}</ProblemHistory>;
  }

  const parsedReductionRequest = useMemo(
    () => (!recalled && !cardRoute.hasCardBody ? parseReductionRequestBlock(displayBody) : null),
    [displayBody, cardRoute.hasCardBody, recalled],
  );
  const resolvedBlockFold = useMemo(
    () => (!recalled && !cardRoute.hasCardBody && !parsedReductionRequest
      ? resolveBlockFold({ body: displayBody, metadata: message.metadata })
      : null),
    [displayBody, cardRoute.hasCardBody, message.metadata, parsedReductionRequest, recalled],
  );
  const isVoiceBlock = Boolean(
    !recalled
    && !cardRoute.hasCardBody
    && !parsedReductionRequest
    && isVoiceTranscriptBlock({ body: displayBody, metadata: message.metadata }),
  );
  const isMetadataFoldedBlock = Boolean(blockFoldOf(message.metadata));
  // A comment added while editing must not unmount the editor under the user.
  const [startsWithComments] = useState(() => Boolean(openReductionAnchors?.length));
  const rowCaps = wvm.wvmPlanRowCapabilities({
    isJoined: Boolean(isJoined),
    contextOnly,
    inPageMargin,
    recalled,
    writing,
    sendStatus: message.sendStatus ?? undefined,
    hasLocalSave: Boolean(message.localSave),
    streamActive: blockStreamProjection.streaming,
    smoothAdvancing: unifiedStream.advancing,
    hasRemoteEditDraft: Boolean(remoteEditDraft),
    liveEditActive,
    liveEditFocused,
    hasBlockStreamText: blockStreamView?.text !== undefined,
    hasPersistedStreamOverlay: persistedStreamOverlayBody !== undefined,
    isHumanReadOnly: isHumanReadOnlyBlock(message),
    hasMessageId: Boolean(message.messageId),
    hasOnDismissProblem: Boolean(onDismissProblem),
    hasSignedOutRequestedBy: Boolean(signedOutNotice?.requestedBy),
    isDismissibleProblemMetadata: isDismissibleProblemNoticeMetadata(message.metadata),
    hasAnyProblemNotice: Boolean(
      quotaRetryId || turnFailure || stalledTurn || signedOutNotice || offlineNotice || launchRejection || machineRunFailure || message.problem,
    ),
    hasCardBody: cardRoute.hasCardBody,
    hasWorkActivity: Boolean(workActivity),
    isEvent: Boolean(message.isEvent),
    hasGitHubSlip: Boolean(message.githubSlip),
    hasConnectorInvocation: Boolean(connectorInvocation),
    hasGoalCommand: Boolean(goalCommand),
    senderKind: message.senderKind ?? "",
    own: Boolean(message.own),
    hasParsedReductionRequest: Boolean(parsedReductionRequest),
    hasResolvedBlockFold: Boolean(resolvedBlockFold),
    isVoiceBlock,
    displayBody,
    plainTextMaxLength: PLAIN_TEXT_MESSAGE_LENGTH,
    startsWithComments,
    hasOpenReductionAnchors: Boolean(openReductionAnchors?.length),
    hasInstanceMentionInMultiPara: displayBody.includes("\n\n") && existingInstanceMentionScanner().test(displayBody),
    hasContinuationInvocations: Boolean(continuationInvocations?.length),
    isDirectHttpsMediaLink: displayBody.startsWith("https://") && Boolean(directMediaLink(displayBody)),
    hasQuotedAttachmentImage: Boolean(message.attachments?.length && /^>.*!\[.*\]\(attachment:/mu.test(displayBody)),
    carriesNorn: carriesNornBlock(displayBody),
  });
  const canDismissProblemNotice = rowCaps.canDismissProblemNotice;
  const handleDismissProblem = useCallback(() => {
    if (!canDismissProblemNotice || !onDismissProblem || dismissingProblem) return;
    setDismissingProblem(true);
    void onDismissProblem(message).finally(() => setDismissingProblem(false));
  }, [canDismissProblemNotice, dismissingProblem, message, onDismissProblem]);
  const problemDismissValue = useMemo(
    () => (canDismissProblemNotice
      ? { onDismiss: handleDismissProblem, pending: dismissingProblem, label: "Dismiss" }
      : null),
    [canDismissProblemNotice, dismissingProblem, handleDismissProblem],
  );
  const rawCardBody = cardRoute.wrapSupportOfferOutside && supportOffer ? (
    <div className="app-paper-card space-y-2">
      {baseCardBody ?? <RichMessageContent body={displayBody} onOpenInternalAppLink={onOpenInternalAppLink} />}
      {supportOffer}
    </div>
  ) : baseCardBody;
  const cardBody = rawCardBody && problemDismissValue
    ? <ProblemDismissContext.Provider value={problemDismissValue}>{rawCardBody}</ProblemDismissContext.Provider>
    : rawCardBody;
  const hasCardBody = cardRoute.hasCardBody;
  // Only cards draw cursors outside of the prose/live-editor surface.
  const attachedAssignment = !recalled && hasCardBody && !(nornRequest && channel)
    ? use(RowCursorContext) : undefined;
  const attachedCursors = useMemo(() => attachedFor(attachedAssignment), [attachedAssignment]);
  const canCoEditBlock = rowCaps.canCoEditBlock;
  const isAlwaysLiveSurface = rowCaps.isAlwaysLiveSurface;
  const editorChunkReady = useLiveBlockEditorReady();
  const [fullGutterState, setFullGutterState] = useState<"dormant" | "hovered" | "focused">(() =>
    initialContextMenuReturnFocus === "author_gutter" ? "focused" : "dormant",
  );
  const canUseDormantFullGutter = !inPageMargin && !proofSummary && initialContextMenuReturnFocus !== "author_gutter";
  const wasEditingRef = useRef(false);
  const editRequested = rowCaps.editRequested;
  const editing = channelEditStreamSurfaceMode({
    editRequested,
    editorChunkReady,
    isWritingNew: writing,
    isStreamActive: blockStreamProjection.streaming,
    isSmoothDraining: unifiedStream.advancing,
    wasAlreadyEditing: wasEditingRef.current,
  }) === "edit";
  useEffect(() => {
    if (editRequested && !editorChunkReady && (!isActivelyStreaming || wasEditingRef.current)) {
      void preloadLiveBlockEditor();
    }
  }, [editRequested, editorChunkReady, isActivelyStreaming]);
  wasEditingRef.current = editing;
  useEffect(() => {
    if (liveEditActive && !editing && isActivelyStreaming && message.messageId) {
      onCancelLiveEdit?.(message.messageId);
    }
  }, [editing, isActivelyStreaming, liveEditActive, message.messageId, onCancelLiveEdit]);
  const canRecallMessage = rowCaps.canRecallMessage;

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

  const flowEditIntentKey = message.messageId ? `flow:${message.messageId}` : "";

  const ownsTaskBox = (box: Element) => {
    const root = readCommentBodyRef.current;
    return root && box.closest(`[${MESSAGE_BODY_ATTRIBUTE}]`) === root
      && !root.contains(box.closest(FOREIGN_EDITOR_UI_SELECTOR));
  };

  const handleProsePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.matches("[data-task-checkbox]") && ownsTaskBox(event.target)) {
      rememberTaskPress(event.target, committedDisplayBody);
    }
    if (!wvm.wvmCanStartProseInteraction(canCoEditBlock, editing, isVoiceBlock, Boolean(message.messageId), event.button)) return;
    if (
      isInlineEditBypassTarget(event.target)
      || (event.target instanceof Element && Boolean(event.target.closest(FOREIGN_EDITOR_UI_SELECTOR)))
    ) {
      return;
    }
    const anchor = captureReadCaretAnchor(event.currentTarget, committedDisplayBody, event.clientX, event.clientY);
    armPointerDownEditIntent({
      targetKey: flowEditIntentKey,
      anchor,
      clientX: event.clientX,
      clientY: event.clientY,
    }, event.currentTarget.ownerDocument);
  };

  // HTTP edits enter the same in-memory document as inline controls.
  // The row owns neither a second copy nor a rollback on failure.
  const submitHttpEdit = (body: string, options: Parameters<typeof onEdit>[2]) => onEdit(message, body, options);

  // Cached React chunks and the resting serializer both return an edit against
  // the exact source they drew. Validate it again at the Channel write boundary.
  const commitTaskEdit = (edit: TaskCheckboxEdit) => {
    if (!canCoEditBlock || !message.messageId) return;
    const seed = resolveEditSeed();
    if (!seed || seed.seedPlan === "seed_from_remote_draft" || seed.baseBody !== edit.baseBody) return;
    if (blockStreamStore?.entry(message.messageId) !== blockStreamEntry) return;
    void submitHttpEdit(edit.body, { baseBody: edit.baseBody })?.catch(() => undefined);
  };

  const handleProseClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!wvm.wvmCanStartProseInteraction(canCoEditBlock, editing, isVoiceBlock, Boolean(message.messageId), event.button)) return;
    const taskBox = event.target instanceof Element ? event.target.closest("[data-task-checkbox]") : null;
    if (taskBox) {
      if (!ownsTaskBox(taskBox)) return;
      event.preventDefault();
      event.stopPropagation();
      const edit = readTaskEdit(taskBox, committedDisplayBody, richMessageBody);
      if (edit) commitTaskEdit(edit);
      return;
    }
    if (
      isInlineEditBypassTarget(event.target)
      || hasNonEmptyDocumentSelection()
      || Boolean(openReductionAnchors?.some((anchor) => anchor.commentMessageId === "__draft__"))
      || (event.target instanceof Element && Boolean(event.target.closest(FOREIGN_EDITOR_UI_SELECTOR)))
    ) return;
    const resolution = resolveClickEditCaretTarget(
      flowEditIntentKey,
      event.currentTarget,
      committedDisplayBody,
      event.clientX,
      event.clientY,
    );
    if (resolution.action === "abort") return;
    tableScrollOffsetsRef.current = captureTableScrollOffsets(event.currentTarget);
    openLiveEditAt(resolution.caret);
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
  const stableReadingFocus = recalled || (editing && !isAlwaysLiveSurface) || hasCardBody || writing ? undefined : readingFocus;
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
  const coEditTraceEnabled = wvm.wvmIsCoEditTraceEnabled(
    recalled,
    editing,
    isAlwaysLiveSurface,
    hasCardBody,
    writing,
    Boolean(coEditEditorColor),
    isPendingHumanCoEdit(message),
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
      const span = anchor.detached ? null : resolveLiveCommentAnchorRange({
        exactRange: anchor.exactRange,
        body: displayBody,
        quote: anchor.quote,
        range: anchor.range,
        previousBody: message.previousBody,
      });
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
  }, [displayBody, editing, hasCardBody, message.previousBody, openReductionAnchors, recalled]);
  const readCommentBodyRef = useRef<HTMLDivElement | null>(null);
  const readInlineComments = useReadInlineCommentLayout({
    containerRef: readCommentBodyRef,
    enabled: Boolean(!editing && !hasCardBody && !parsedReductionRequest && matchedAnchors.length > 0),
    matchedAnchors,
    bodyKey: displayBody,
    renderSlot: renderInlineCommentSlot,
  });
  const liveCollaborativeSelections = useMemo<readonly CollaborativeSelectionRange[] | undefined>(() => {
    const out: CollaborativeSelectionRange[] = [];
    if (coEditSelections && coEditSelections.length > 0) out.push(...coEditSelections);
    if (activeReadingSelection) out.push(activeReadingSelection);
    if (collaborativeSelections && collaborativeSelections.length > 0) out.push(...collaborativeSelections);
    return out.length > 0 ? out : undefined;
  }, [activeReadingSelection, coEditSelections, collaborativeSelections]);
  const mergedCollaborativeSelections = useMemo<readonly CollaborativeSelectionRange[] | undefined>(() => {
    if (!anchorSelections?.length) return liveCollaborativeSelections;
    return liveCollaborativeSelections ? [...anchorSelections, ...liveCollaborativeSelections] : anchorSelections;
  }, [anchorSelections, liveCollaborativeSelections]);


  const richMessageBody = wvm.wvmSelectRichMessageBody(
    hasCardBody,
    parsedReductionRequest?.content,
    resolvedBlockFold?.displayBody,
    displayBody,
  );
  const prose = useMemo<RowProseInput>(() => ({
    message, displayBody, writing, recalled, editing, hasCardBody, remoteEditDraft,
    stableReadingFocus, readingFocusSpan, onCursorFlagClick,
    streamActive: Boolean(blockStreamView?.streaming), advancing: unifiedStream.advancing,
    content: {
      body: richMessageBody,
      streaming: isActivelyStreaming,
      streamFadeDurationMs: unifiedStream.fadeDurationMs,
      streamFadeFloorOffset: unifiedStream.fadeFloorOffset,
      onOpenInternalAppLink,
      connector: connectorInvocation,
      connectorChip,
      collaborativeSelections: mergedCollaborativeSelections,
      visualLineBreaks: readInlineComments.visualLineBreaks,
    },
  }), [
    message, displayBody, writing, recalled, editing, hasCardBody, remoteEditDraft,
    stableReadingFocus, readingFocusSpan, onCursorFlagClick, blockStreamView?.streaming, unifiedStream.advancing,
    richMessageBody, isActivelyStreaming, unifiedStream.fadeDurationMs, unifiedStream.fadeFloorOffset,
    onOpenInternalAppLink, connectorInvocation, connectorChip, mergedCollaborativeSelections, readInlineComments.visualLineBreaks,
  ]);
  // A row with media also needs the exact set of inline pictures to lay out
  // remaining attachments. Prepare that body once, sharing the result below.
  const mediaProse = usePreparedRowProse(message.attachments?.length ? prose : undefined);
  const renderAttachmentRef = useRef(renderAttachment);
  renderAttachmentRef.current = renderAttachment;
  const drawPicture = useCallback((place: number | string) => {
    const attachment = mediaPlace(message.attachments, place);
    if (attachment) return renderAttachmentRef.current(attachment);
    if (typeof place !== "string") return null;
    const media = parseChannelMedia(place);
    const url = media && documentMediaUrl(channel?.id ?? message.channelId, place);
    if (!media || !url) return null;
    return media.video
      ? <video controls preload="metadata" className="max-w-full" src={url} />
      : <img loading="lazy" className="max-w-full" src={url} alt={media.file} />;
  }, [message.attachments, channel?.id, message.channelId]);
  const renderInlineAttachment = (refId: string): ReactNode =>
    wvm.wvmIsPositiveAttachmentIndex(refId) ? drawPicture(Number(refId)) : drawPicture(refId);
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
  const requestEditRef = useRef<() => void>(() => {});
  requestEditRef.current = requestEdit;
  const removeDeclarationRef = useRef<(declarationText: string) => void>(() => {});
  removeDeclarationRef.current = (declarationText: string) => {
    const seed = resolveEditSeed();
    if (!seed || seed.seedPlan === "seed_from_remote_draft") return;
    if (message.messageId && blockStreamStore?.entry(message.messageId) !== blockStreamEntry) return;
    const current = committedDisplayBody;
    const plan = wvm.wvmPlanRemoveDeclaration(
      current,
      removeDeclarationFromMarkdown(current, declarationText),
      Boolean(message.attachments?.length),
      canRecallMessage,
    );
    if (plan.action === "recall") {
      onRecall(message);
    } else if (plan.action === "edit") {
      void submitHttpEdit(plan.nextBody, { baseBody: seed.baseBody })?.catch(() => undefined);
    }
  };
  const readScopeWithDeclarationActions = useMemo<MentionReadMessageScope>(() => {
    if (!canCoEditBlock || editing || recalled || contextOnly || !message.messageId) {
      return mentionReadMessageScope;
    }
    return {
      ...mentionReadMessageScope,
      onEditDeclaration: () => {
        requestEditRef.current();
      },
      onRemoveDeclaration: (declarationText: string) => {
        removeDeclarationRef.current(declarationText);
      },
    };
  }, [
    canCoEditBlock,
    contextOnly,
    editing,
    mentionReadMessageScope,
    message.messageId,
    recalled,
  ]);
  const blockFoldStoreRef = useRef<DocumentBlockFoldStore | null>(null);
  if (!blockFoldStoreRef.current) {
    blockFoldStoreRef.current = createDocumentBlockFoldStore();
  }
  const blockFoldStore = blockFoldStoreRef.current;

  const inlineEmbedItems = useMemo<MessageInlineEmbedItems>(
    () => ({
      memoryEmbeds,
      pageEdits,
      ownedGitHubSlips: message.ownedGitHubSlips,
      ownedConnectorGroups: message.ownedConnectorGroups,
    }),
    [memoryEmbeds, message.ownedConnectorGroups, message.ownedGitHubSlips, pageEdits],
  );
  // Computed identically across BOTH Read and Edit modes (no `!editing` branch) so inline
  // Memory windows, PageEdit cards, GitHub slips, and Connector groups never teleport to
  // the footer or unmount when clicking into a paragraph to edit.
  const inlineEmbedLayout = useMemo(
    () => (
      !recalled && !hasCardBody && channel && message.messageId
        ? planMessageParagraphEmbeds({
            body: richMessageBody,
            ...inlineEmbedItems,
          })
        : null
    ),
    [
      channel,
      hasCardBody,
      inlineEmbedItems,
      message.messageId,
      recalled,
      richMessageBody,
    ],
  );
  const inlineEmbedsBaseContext = useMemo<Omit<FlowInlineEmbedsContextValue, "getSlotHost"> | undefined>(
    () => (
      inlineEmbedLayout && inlineEmbedLayout.orderedSlots.length > 0 && channel && message.messageId
        ? {
            channelId: channel.id,
            messageId: message.messageId,
            layout: inlineEmbedLayout,
            items: inlineEmbedItems,
            prReviewStates,
            renderConnectorGroup,
          }
        : undefined
    ),
    [channel, inlineEmbedItems, inlineEmbedLayout, message.messageId, prReviewStates, renderConnectorGroup],
  );
  const inlineEmbedPortals = useFlowInlineEmbedPortals(inlineEmbedsBaseContext);
  const inlineEmbedsContextValue = useMemo<FlowInlineEmbedsContextValue | undefined>(
    () => (
      inlineEmbedsBaseContext
        ? { ...inlineEmbedsBaseContext, getSlotHost: inlineEmbedPortals.getSlotHost }
        : undefined
    ),
    [inlineEmbedPortals.getSlotHost, inlineEmbedsBaseContext],
  );
  const editInlineEmbedsConfig = useMemo<FlowEditInlineEmbedsConfig | undefined>(
    () => (
      inlineEmbedsBaseContext
        ? { items: inlineEmbedItems, getSlotHost: inlineEmbedPortals.getSlotHost }
        : undefined
    ),
    [inlineEmbedItems, inlineEmbedPortals.getSlotHost, inlineEmbedsBaseContext],
  );
  const footerPageEdits = inlineEmbedLayout ? inlineEmbedLayout.unplacedPageEdits : pageEdits;
  const footerMemoryEmbeds = inlineEmbedLayout ? inlineEmbedLayout.unplacedMemoryEmbeds : memoryEmbeds;
  const footerGitHubSlips = inlineEmbedLayout ? inlineEmbedLayout.unplacedGitHubSlips : message.ownedGitHubSlips;
  const footerConnectorGroups = inlineEmbedLayout ? inlineEmbedLayout.unplacedConnectorGroups : message.ownedConnectorGroups;
  const renderedProseContent = (
    <MentionReadMessageScopeProvider scope={readScopeWithDeclarationActions}>
      <div
        ref={readCommentBodyRef}
        {...(message.messageId && !recalled && !parsedReductionRequest ? { [MESSAGE_BODY_ATTRIBUTE]: message.messageId } : {})}
      >
        <DocumentBlockFoldProvider value={blockFoldStore}>
        <FlowGitHubFileContext.Provider value={readGitHubFile}>
        <FlowInlineEmbedsProvider value={inlineEmbedsContextValue}>
        <DocumentChannelContext.Provider value={channel?.id ?? message.channelId}>
        <MessagePicturesContext.Provider value={drawPicture}>
          <InlineCommentSlotProvider value={readInlineComments.slotContextValue}>
            <RowProse input={prose} prepared={mediaProse}>{(richMessage) => (
              <ExecutableBlockSurface displayBody={displayBody} connectorInvocation={connectorInvocation} connectorResults={connectorResults}
                ownedNornCards={message.ownedNornCards}
                allowReplCell={!recalled && !hasCardBody && !parsedReductionRequest} channelId={channel?.id} programSpaceId={programSpaceId}
                messageId={message.messageId} token={token} userId={viewerUserId} hasRunBlocks={richMessage.nornRunBlockCount > 0}
                nornStartRefusal={message.commandNotices?.find((notice) => notice.code === "norn_start_refused")?.body}
                parameterControlNotes={message.commandNotices?.filter((notice) => notice.code === "parameter_control" && Boolean(notice.body)).map((notice) => notice.body)}
                renderProgramText={renderProgramText} onOpenInternalAppLink={onOpenInternalAppLink}>
                {richMessage.content}
              </ExecutableBlockSurface>
            )}</RowProse>
          </InlineCommentSlotProvider>
        </MessagePicturesContext.Provider>
        </DocumentChannelContext.Provider>
        </FlowInlineEmbedsProvider>
        </FlowGitHubFileContext.Provider>
        </DocumentBlockFoldProvider>
        {readInlineComments.portals}
      </div>
    </MentionReadMessageScopeProvider>
  );
  const orphanCommentId = parsedReductionRequest ? commentItemIdentity(message) : null;
  const blockFoldToggleHandler = useMemo(
    () => (message.messageId && onToggleBlockFold
      ? () => onToggleBlockFold(blockFoldGroupId(message.messageId!))
      : undefined),
    [message.messageId, onToggleBlockFold],
  );
  const isBlockFoldOpen = Boolean(resolvedBlockFold && (blockFoldExpanded || editing));
  const presentedBody = cardBody ?? (
    orphanCommentId && renderInlineCommentSlot
      ? (renderInlineCommentSlot([orphanCommentId]) ?? renderedProseContent)
      : isVoiceBlock
        ? (
            <VoiceTranscriptBlock
              messageId={message.messageId}
              body={displayBody}
              metadata={message.metadata}
              fold={resolvedBlockFold}
              sentAt={message.sentAt}
              expanded={resolvedBlockFold ? isBlockFoldOpen : undefined}
              onToggle={resolvedBlockFold ? blockFoldToggleHandler : undefined}
            />
          )
        : resolvedBlockFold
          ? (
              <CollapsibleBlockFold
                fold={resolvedBlockFold}
                expanded={isBlockFoldOpen}
                onToggle={blockFoldToggleHandler}
              >
                {renderedProseContent}
              </CollapsibleBlockFold>
            )
          : renderedProseContent
  );
  const canToggleDefaultBlockFold = rowCaps.canToggleDefaultBlockFold;
  const handleToggleDefaultBlockFold = useCallback(() => {
    if (!canToggleDefaultBlockFold) return;
    if (isMetadataFoldedBlock) {
      void onEdit(message, message.body, { fold: null });
      return;
    }
    void onEdit(message, message.body, {
      fold: {
        defaultCollapsed: true,
        summary: deriveDefaultBlockFoldSummary(message.body),
        kind: "context",
      },
    });
  }, [canToggleDefaultBlockFold, isMetadataFoldedBlock, message, onEdit]);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const [swipeState, setSwipeState] = useState<{ offsetPx: number; triggered: boolean } | null>(null);
  const canSwipeComment = wvm.wvmCanSwipeCommentRow(
    Boolean(onQuickCommentBlock),
    editing,
    recalled,
    hasCardBody,
    Boolean(parsedReductionRequest),
    Boolean(resolvedBlockFold),
    isBlockFoldOpen,
    Boolean(message.messageId),
  );
  const handleProseTouchStart = useCallback((event: ReactTouchEvent<HTMLDivElement>) => {
    if (!canSwipeComment || event.touches.length !== 1) {
      swipeStartRef.current = null;
      return;
    }
    const touch = event.touches[0]!;
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  }, [canSwipeComment]);
  const handleProseTouchMove = useCallback((event: ReactTouchEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current || event.touches.length !== 1) return;
    const touch = event.touches[0]!;
    const dx = touch.clientX - swipeStartRef.current.x;
    const dy = touch.clientY - swipeStartRef.current.y;
    const result = evaluateSwipeCommentGesture(dx, dy);
    if (!result.active) {
      if (Math.abs(dy) > 14) swipeStartRef.current = null;
      setSwipeState((prev) => (prev ? null : prev));
      return;
    }
    setSwipeState({ offsetPx: result.offsetPx, triggered: result.triggered });
  }, []);
  const handleProseTouchEnd = useCallback(() => {
    const shouldTrigger = Boolean(swipeState?.triggered);
    swipeStartRef.current = null;
    setSwipeState(null);
    if (shouldTrigger && onQuickCommentBlock) {
      onQuickCommentBlock(message);
    }
  }, [message, onQuickCommentBlock, swipeState?.triggered]);
  const browserPage = message.own ? browserPageOf(message.metadata) : null;
  const showBrowserPageFooter = wvm.wvmShouldShowBrowserPageFooter(
    recalled,
    Boolean(browserPage),
    foldsDiscussionHead,
    Boolean(browserPage && hasAttributedQuoteForHref(displayBody, browserPage.href)),
  );
  const underWords = (message.attachments ?? []).filter((file, i) => !shownInline(mediaProse?.picturedPlaces, file, i));
  const { authors: gutterAuthors, meta: gutterMeta } = useRowAuthorGutterData(message);

  const authorClickAction = wvm.wvmResolveAuthorClickAction(
    writing,
    message.senderKind ?? "",
    Boolean(message.reservedSystemAgent),
    Boolean(humanSenderUserId),
  );
  const onAuthorClick = authorClickAction === "toggle_live_identity"
    ? () => setLiveIdentityOpen((open) => !open)
    : authorClickAction === "open_agent_trace"
      ? () => onOpenAgentTrace({
        id: message.senderId, instanceId: message.senderInstanceId,
        instanceIds: message.senderInstanceId ? [message.senderInstanceId] : undefined,
        exactInstanceIds: message.senderInstanceId ? [message.senderInstanceId] : undefined,
        instanceScoped: Boolean(message.senderInstanceId), channelId: channel?.id,
        name: message.author, status: senderStatus, goal: message.senderGoal, face: message.face,
      })
      : authorClickAction === "open_human_profile" ? () => onOpenHumanProfile(humanSenderUserId!) : undefined;
  const rebornBtnVm = wvm.wvmBuildRebornButtonModel(message.author, rebornSenderArmed);

  const needsBlockMeta = Boolean(contextMenu) || foldsDiscussionHead;
  const authorTriggerNode = needsBlockMeta ? (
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
          <PaperPopover ref={rebornToolbarRef} className="app-agent-work-action-menu flex w-max items-center gap-0.5 rounded-lg p-1 shadow-none! backdrop-filter-none!" role="toolbar" aria-label={`Reborn controls for ${message.author}`}
            onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()} onFocus={positionRebornToolbar}>
            <button type="button" aria-label={rebornBtnVm.ariaLabel}
              disabled={reborningSender || !isJoined} className={AGENT_WORK_ACTION_CLASS} data-action="reborn" data-armed={rebornSenderArmed || undefined}
              onClick={(e) => {
                e.preventDefault(); e.stopPropagation();
                if (!rebornSenderArmed) { setRebornSenderArmed(true); return; }
                setRebornSenderArmed(false); onRebornSender(message);
              }}>
              {reborningSender ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
              <span>{rebornBtnVm.label}</span>
            </button>
          </PaperPopover>
        </div>
      )}
    </div>
  ) : null;

  /* Who wrote the block, when, and the Agent's identity tags. A fine pointer opens them from the
     block's right-click menu. A page's margin thread still shows them as each comment's head.
     A tap on a phone does not open a bar of actions under the block. */
  const blockMeta = needsBlockMeta ? (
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
          {message.provenance && wvm.wvmShouldShowRowProvenanceBadge(
            shouldShowProvenanceBadge(message.provenance),
            Boolean(onboardingStage),
            Boolean(connectorReceipt),
            Boolean(nornRequest),
            Boolean(signedOutNotice),
            Boolean(offlineNotice),
            Boolean(launchRejection),
            Boolean(turnFailure),
            Boolean(quotaRetryId),
          ) && (
            <span className={provenanceBadgeClass(message.provenance, message.body)} title={provenanceTitle(message.provenance, message.body)}>
              {provenanceLabel(message.provenance, message.body)}
            </span>
          )}
          {message.senderKind === "agent" && !message.reservedSystemAgent && senderStatus === "offline" && (
            <span className={tagClass("app-sender-instance-stale-badge")} title="This block was written by an agent instance that is no longer live in this Flow.">
              instance offline
            </span>
          )}
          {message.senderKind === "agent" && <GoalStatusBadge goal={message.senderGoal} />}
          {message.senderKind === "agent" && message.senderGitBranch && <BranchBadge branch={message.senderGitBranch} />}
          {message.senderKind === "agent" && message.senderStatusChips?.map((c) => <StatusChipBadge key={c.id} chip={c} />)}
        </span>
      </div>
  ) : null;

  const highlightVariant = wvm.wvmFullRowHighlightVariant(isJumpHighlighted, hasCardBody, Boolean(contextMenu), isWriteTarget);

  return (
    <div ref={actionsRef}
      onMouseEnter={!compactLayout && !foldsDiscussionHead && !hideAuthorGutter && canUseDormantFullGutter && fullGutterState === "dormant" ? () => setFullGutterState("hovered") : undefined}
      onClick={handleRowClick} onMouseDown={handleRowMouseDown} onContextMenu={handleRowContextMenu}
      data-actions-open={contextMenu ? true : undefined}
      data-continuation={message.continuation ? "true" : undefined}
      data-has-card-body={hasCardBody ? "true" : undefined}
      className={cn(
        compactLayout ? "app-message-row group/row relative block px-5" : MESSAGE_ROW_CLASS_NAME,
        workActivity
          ? (attachedWorkRow ? "pt-0 pb-1 -mt-1" : "py-0.5")
          : DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
        highlightVariant === "jump_card" && MESSAGE_JUMP_CARD_HIGHLIGHT_CLASS_NAME,
        highlightVariant === "context_menu" && "bg-foreground/[0.045]",
        highlightVariant === "write_target" && "bg-foreground/[0.035]",
      )}>
      {contextMenu && !recalled && !isOutboundPending && !workActivity && (
        <BlockContextMenu point={contextMenu} copied={copied} onClose={closeContextMenu}
          provenance={blockMeta}
          onCopy={() => void copyMessage()}
          onWriteAtBlock={onWriteAtBlock ? () => onWriteAtBlock(message) : undefined}
          onRerunCommand={onRerunCommand ? () => onRerunCommand(message) : undefined}
          onReact={(emoji) => onReact(message, emoji)}
          blockFolded={isMetadataFoldedBlock}
          onToggleFold={canToggleDefaultBlockFold ? handleToggleDefaultBlockFold : undefined}
          onDismiss={canDismissProblemNotice ? handleDismissProblem : undefined}
          onRecall={!canDismissProblemNotice && canRecallMessage ? () => onRecall(message) : undefined}
          proofLabel={proofSummary?.compactLabel}
          proofOpen={proofOpen}
          onToggleProof={proofSummary ? toggleProof : undefined} />
      )}
      <div data-message-row-content="true" className={cn("relative", MESSAGE_COLUMN_CLASS_NAME)}>
        {liveMark && <div className="group/live mb-0.5 flex min-w-0">{liveMark}</div>}
        {foldsDiscussionHead && !workActivity && (
          <div className={cn(MESSAGE_HEAD_CLASS_NAME, compactLayout && "left-5")}>
            {blockMeta}
          </div>
        )}
        <div className="relative">
        {wvm.wvmShouldShowFullAuthorGutter(
          compactLayout,
          foldsDiscussionHead,
          hideAuthorGutter,
          recalled,
          Boolean(workActivity),
          Boolean(message.isEvent),
          Boolean(message.author),
        ) && (
          canUseDormantFullGutter && fullGutterState === "dormant" ? (
            <div
              data-testid="block-author-gutter"
              data-gutter-revealed="hover"
              data-gutter-authors={gutterAuthors.length}
              tabIndex={0}
              role="group"
              aria-label={gutterAuthors.map(author => author.name).join(" · ")}
              onFocus={() => setFullGutterState("focused")}
              className={FAST_DORMANT_GUTTER_CLASS_NAME}
            />
          ) : (
            <BlockAuthorGutter
              authors={gutterAuthors}
              timestamp={message.sentAt}
              meta={gutterMeta}
              proofSummary={proofSummary}
              proofOpen={proofOpen}
              onToggleProof={proofSummary ? toggleProof : undefined}
              autoFocus={initialContextMenuReturnFocus === "author_gutter" || fullGutterState === "focused"}
              className={cn(BLOCK_AUTHOR_GUTTER_FLOW_POSITION_CLASS_NAME, "top-[4px]")}
            />
          )
        )}
        {recalled ? null : editing && message.messageId ? (
          <div
            className="relative"
            data-coeditable-block={canCoEditBlock ? "true" : undefined}
            {...{ [MESSAGE_BODY_ATTRIBUTE]: message.messageId }}
          >
            <RowLiveBlockEditorWithCursors
              key={message.messageId}
              draftId={`edit:${channel?.id ?? "ch"}:${message.messageId}`}
              mode="edit"
              persistent={isAlwaysLiveSurface}
              autoFocus={!isAlwaysLiveSurface || liveEditActive}
              blockId={message.messageId}
              initialBody={liveEditInitialBody ?? committedDisplayBody}
              initialBaselineBody={liveEditBaselineBody}
              initialFiles={liveEditInitialFiles}
              initialDirty={Boolean(liveEditInitialBody !== undefined && liveEditInitialBody !== liveEditBaselineBody)}
              initialCaret={liveEditCaret}
              focusRequest={
                liveEditActive && liveEditSeed > 0
                  ? {
                      seed: liveEditSeed,
                      caret: liveEditCaret,
                      ...(liveEditInitialBody !== undefined ? { bodyOverride: liveEditInitialBody } : {}),
                      ...(liveEditBaselineBody !== undefined ? { baselineBody: liveEditBaselineBody } : {}),
                      ...(liveEditInitialFiles?.length ? { files: liveEditInitialFiles } : {}),
                    }
                  : null
              }
              onFocusChange={
                onLiveFocusChange && message.messageId
                  ? (focused) => onLiveFocusChange(message.messageId!, focused)
                  : undefined
              }
              onOpenInternalAppLink={onOpenInternalAppLink}
              cursorInput={prose}
              collaborativeSelections={liveCollaborativeSelections}
              initialTableScrollOffsets={tableScrollOffsetsRef.current ?? undefined}
              commentAnchors={openReductionAnchors}
              commentSourceBody={persistedStreamOverlayBody ?? message.body}
              commentPreviousBody={message.previousBody}
              renderCommentSlot={renderInlineCommentSlot}
              onStartComment={onStartInlineComment}
              onCaptureTableScrollOffsets={(offsets) => {
                tableScrollOffsetsRef.current = offsets.length > 0 ? offsets : null;
              }}
              existingAttachments={buildLiveBlockExistingAttachments(message.attachments, mediaStore)}
              renderExistingAttachment={renderInlineAttachment}
              crdtSession={liveEditCrdtConfig && (!message.localSave || message.localSave === "flushing")
                ? {
                    ...liveEditCrdtConfig,
                    ...(typeof blockStreamProjection.authoritativeEntityVersion === "number"
                      ? { expectedEntityVersion: blockStreamProjection.authoritativeEntityVersion }
                      : {}),
                    onAttachAttachments: (attachments) => Promise.resolve(
                      onEdit(message, "", { attachments, attachmentsOnly: true }),
                    ).then(() => undefined),
                  }
                : undefined}
              readGitHubFile={readGitHubFile}
              inlineEmbeds={editInlineEmbedsConfig}
              blockFoldStore={blockFoldStore}
              programs={editPrograms}
              onOpenConversation={(id) => { onOpenInternalAppLink?.(`/channels/${encodeURIComponent(id)}`); }}
              onTaskEdit={commitTaskEdit}
              onCommit={(body, meta) => {
                const targetChannelId = channel?.id ?? message.channelId;
                const commitPlan = wvm.wvmPlanLiveEditCommit({
                  body,
                  rawText: meta.rawText,
                  baseBody: meta.baseBody,
                  committedDisplayBody,
                  originalMessageBody: message.body,
                  reason: meta.reason,
                  keepOpen: Boolean(meta.keepOpen),
                  hasFlushId: Boolean(meta.flushId),
                  hasEditAttachments: Boolean(meta.attachments?.length),
                  hasExistingAttachments: Boolean(message.attachments?.length),
                  hasRecoveryOpIds: Boolean(meta.recoveryOpIds?.length),
                  isAlwaysLiveSurface,
                  hasTargetChannelId: Boolean(targetChannelId),
                  hasMessageId: Boolean(message.messageId),
                });
                let pending: void | Promise<LiveBlockOpeningReceipt | void> = undefined;
                if (commitPlan.action === "record_flush") {
                  flowSync?.recordFlush(targetChannelId!, message.messageId!, commitPlan.flushBody, commitPlan.flushBaseBody, meta.flushId!);
                } else if (commitPlan.action === "submit_http_edit") {
                  pending = submitHttpEdit(commitPlan.effectiveBody, {
                    ...(meta.baseBody !== undefined ? { baseBody: meta.baseBody } : {}),
                    ...(meta.attachments?.length ? { attachments: meta.attachments } : {}),
                    ...(meta.recoveryOpIds?.length ? { recoveryOpIds: meta.recoveryOpIds } : {}),
                  });
                }
                if (commitPlan.shouldCloseEditor) {
                  onCancelLiveEdit?.(message.messageId);
                }
                return pending;
              }}
              onDeleteEmptyBlock={canRecallMessage ? (meta) => {
                onCancelLiveEdit?.(message.messageId);
                onRecall(message, meta);
              } : undefined}
              onCancel={cancelEdit}
              onMergeWithPrevious={onMergeBlockWithPrevious
                ? (currentBody) => onMergeBlockWithPrevious(message, currentBody)
                : undefined}
              onMergeWithNext={onMergeBlockWithNext
                ? (currentBody) => onMergeBlockWithNext(message, currentBody)
                : undefined}
              onSelectAllDocument={onSelectAllFlowDocument}
              onNavigateAdjacent={onNavigateAdjacentBlock
                ? (direction, goalX) => onNavigateAdjacentBlock(message, direction, goalX)
                : undefined}
            />
          </div>
        ) : (
          <div
            ref={viewBodyRef}
            {...prewarmHandlers}
            onPointerDown={handleProsePointerDown}
            onClick={handleProseClick}
            onTouchStart={canSwipeComment ? handleProseTouchStart : undefined}
            onTouchMove={canSwipeComment ? handleProseTouchMove : undefined}
            onTouchEnd={canSwipeComment ? handleProseTouchEnd : undefined}
            onTouchCancel={canSwipeComment ? () => { swipeStartRef.current = null; setSwipeState(null); } : undefined}
            data-coeditable-block={canCoEditBlock ? "true" : undefined}
            style={swipeState ? { transform: `translateX(${swipeState.offsetPx}px)`, transition: "none" } : undefined}
            className={cn(
              "relative",
              canCoEditBlock && "[@media(hover:hover)]:cursor-text",
              canCoEditBlock && !displayBody.trim() && underWords.length === 0 && !hasCardBody && "min-h-[1.75em]",
              unsentStatus && "app-message-unsent-body opacity-50",
            )}
          >
            {swipeState && (
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute -left-8 top-1 inline-flex size-6 items-center justify-center rounded-full border text-xs transition-colors",
                  swipeState.triggered
                    ? "border-[var(--m-ink-attention,var(--accent))] bg-[color-mix(in_oklab,var(--m-ink-attention,var(--accent))_16%,transparent)] text-[var(--m-ink-attention,var(--accent))]"
                    : "border-border bg-background/90 text-muted-foreground",
                )}
              >
                <MessageSquare className="size-3.5" />
              </span>
            )}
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
        {inlineEmbedPortals.portals}
        {!hasCardBody && channel && token && !contextOnly && !recalled && message.messageId && message.sequence &&
          connectorResults?.some((receipt) => connectorReceiptFixesOf(receipt.metadata).length > 0) ? (
          <SettingsCard channelId={channel.id} messageId={message.messageId} sequence={message.sequence} token={token}
            userId={viewerUserId} onHandleInSidePanel={handleThisCardInSidePanel} />
        ) : null}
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
        {footerPageEdits?.length && !recalled && message.messageId && channel ? <PageEditCards edits={footerPageEdits} channelId={channel.id} messageId={message.messageId} /> : null}
        {footerMemoryEmbeds?.length && !recalled && message.messageId && channel ? <MessageMemoryEmbeds targets={footerMemoryEmbeds} channelId={channel.id} messageId={message.messageId} /> : null}
        {!recalled && (footerGitHubSlips?.length || footerConnectorGroups?.length) ? (
          <FlowUnplacedEmbeddedCards
            githubSlips={footerGitHubSlips}
            connectorGroups={footerConnectorGroups}
            prReviewStates={prReviewStates}
            renderConnectorGroup={renderConnectorGroup}
          />
        ) : null}
        {linkedMemory && !recalled && channel ? <FlowLinkedMemoryStrip bundle={linkedMemory} channelId={channel.id} messageId={message.messageId} canWriteFlow={isJoined} /> : null}
        {!recalled && proofSummary && !foldsDiscussionHead && cardRoute.kind !== "norn_request" && (
          <BlockProofTermMobileTrigger
            summary={proofSummary}
            open={proofOpen}
            onToggle={toggleProof}
            hideOnDesktop={!compactLayout && !hideAuthorGutter && cardRoute.kind !== "github_slip"}
          />
        )}
        {!recalled && proofOpen && proofGroups.length > 0 && cardRoute.kind !== "norn_request" ? (
          <BlockProofTermPanel groups={proofGroups} />
        ) : null}
        {!recalled && receiptCollapsible && expanded && (
          <button type="button" onClick={() => setExpanded((c) => !c)} aria-expanded={true}
            className="message-collapse-button mt-1.5 inline-flex h-11 select-none items-center gap-1 px-4 text-xs font-bold text-muted-foreground transition hover:text-foreground md:h-8">
            <ChevronDown aria-hidden="true" className="pointer-events-none size-3.5 shrink-0 rotate-180" />
            <span className="pointer-events-none">Show less</span>
          </button>
        )}
        {!recalled && underWords.length > 0 && (
          <div ref={attachmentGridRef} data-attachment-grid="true" className="mt-2 grid w-full max-w-[min(42rem,100%)] min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
            {underWords.map(renderAttachment)}
          </div>
        )}
        {showBrowserPageFooter && browserPage && (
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
        {message.localSave === "failed" && !contextOnly && (() => {
          if (!recalled && isAutoMergeableFlowFailure(message.localFailure)) {
            return (
              <div
                data-flow-save="syncing"
                className="mt-1 flex items-center gap-2 text-xs text-muted-foreground"
              >
                <span>{readerLocale === "zh" ? "正在后台合并同步…" : "Syncing merge in background…"}</span>
              </div>
            );
          }
          const failureVm = wvm.wvmBuildLocalSaveFailureModel(
            message.localFailure ?? undefined,
            message.conflictingBody !== undefined,
            recalled,
          );
          return (
            <div
              role="alert"
              data-flow-save="failed"
              className="mt-1 flex flex-wrap items-center gap-3 text-sm text-destructive"
              onMouseDown={(event) => {
                // Blurring an adjacent editor can move this button between
                // mouse-down and click. Keep native keyboard activation intact.
                if (event.target instanceof Element && event.target.closest("button")) event.preventDefault();
              }}
            >
              <span>{failureVm.messageText}</span>
              {failureVm.showConflictDetails && (
                <details className="w-full text-foreground">
                  <summary>{failureVm.conflictSummary}</summary>
                  <p className="whitespace-pre-wrap break-words">{message.conflictingBody}</p>
                </details>
              )}
              {failureVm.showRetryButton && (
                <button type="button" className="py-2 underline" onClick={() => onUnsentAction(message, "retry")}>
                  {failureVm.retryLabel}
                </button>
              )}
              <button type="button" className="py-2 underline" onClick={() => onUnsentAction(message, "discard")}>
                {failureVm.discardLabel}
              </button>
            </div>
          );
        })()}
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
      {openAttachment ? attachmentLightbox(openAttachment) : downloadError}
    </div>
  );
}
