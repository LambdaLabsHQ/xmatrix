"use client";

import { useQueryClient } from "@tanstack/react-query";
import { markStartup } from "@/lib/startup-timing";
import { hasBundledAgentLaunches } from "./channel-open-bundle-cache";
import { useOpeningHostPool } from "./opening-host-pool";

import {
  decideChannelFrame,
  liveInsertScopeEditAction,
  pinOpeningRequiredVersion,
  type ChannelFrameVersion,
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
  type CSSProperties,
  type ComponentProps,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { ErrorSlip } from "@/components/ui/error-notice";
import { LiveChannelVoiceBlock } from "@/components/voice/voice-transcript-block";
import { Virtuoso, type Components as VirtuosoComponents, type ListItem, type VirtuosoHandle } from "react-virtuoso";
import {
  channelPresenceInstances,
  faceKey,
  isLiveAgentStatus,
  isLiveOverviewTimeline,
  resolveBlockFold,
  resolveVisualInsertAnchorId,
  isSpaceLiveSourceMetadata,
  staticFace,
  WEB_PROXY_ROUTES,
  type AgentInvocationQueryPage,
  type ChannelSnapshot,
  type FaceOf,
  type LiveBlockDraftRecord,
  type SerializedAgentContinuation,
  type SerializedAgentInvocationRejection,
  type SerializedAgentLaunch,
  type SerializedAgentStop,
  type SerializedSpace,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import { ImagePlus } from "lucide-react";
import { isExtensionInlinePopover } from "@/lib/extension-embed";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { openBrowserFileInput,openNativeAttachmentPanel } from "./composer-attachment-picker";
import { errorFromResponse,xmatrixRawResponse } from "@/lib/query/api-client";
import { cn } from "@/lib/utils";
import { setBounded } from "../../lib/bounded-collection";
import { sameValue,shareByKey } from "../../lib/same-value";
import { channelTitle } from "./channel-links";
import { channelWaitingMessageId } from "./message-needs-you-bar";
import { blockFoldGroupId } from "./collapsible-block-fold";
import { ConnectorCallsFoldRow } from "./connector-calls-fold-row";
import { isFoldOnlyTimelineRow, timelineItemActivity } from "./conversation-activity-rows";
import { useChannelEvaluationTraces } from "./use-channel-evaluation-traces";
import {
  buildBoundEditOptions,
  buildInlineBlockCommitInput,
  DocumentComposeActionsContext,
  DocumentJumpToTail,
  resolveBoundTimelineItem,
  useLiveInsertCommitOwner,
  type DocumentInlinePlacement,
} from "./document-block-controls";
import {
  clearPointerDownEditIntent,
  hasNonEmptyDocumentSelection,
} from "./live-block-dom-helpers";
import { useChannelBlockYjsPool } from "./use-channel-block-yjs-pool";
import {
  preloadLiveBlockEditor,
  type LiveBlockCaretTarget,
  type LiveBlockCommitMeta,
  type LiveBlockCrdtSessionConfig,
} from "./lazy-live-block-editor";
import { faceDirectory } from "@/lib/faces/face-directory";
import type { PageCursorAwarenessUser,PageCursorRenderOptions } from "../pages/page-cursor-dom";
import {
remoteEditDraftForBlock,
remoteInsertDraftsByAnchor,TAIL_INSERT_ANCHOR_KEY
} from "./live-block-draft-state";
import { RemoteLiveInsertBlock } from "./live-block-slots";
import {
buildCommandRerunDraft,
isReplCommandBlock,
parseGoalCommandStatement,
} from "./repl-command-blocks";
import { CursorInstancePopover,type CursorInstanceDetails } from "./cursor-instance-popover";
import type { HandoffActionResult } from "./handoff-candidates";
import {
canOpenFlowBlockEditor,
computeMergedBlockBody,
findAdjacentCoEditableRow,
findLastCoEditableRow,
isCoEditableFlowRow,
type TimelineEditBridge,
} from "@/components/document/document-flow-continuity";
import { useFlowAllSelection } from "@/components/document/use-flow-all-selection";
import { SelectionToolbarPopover } from "@/components/ui/selection-toolbar-popover";
import { useDocumentTransactions } from "@/components/document/use-document-transactions";
import { useFlowSelectionDelete, type RangeComment } from "@/components/document/use-flow-selection-delete";
import type { FlowSelectionDeletePlan } from "@/components/document/flow-selection-delete-plan";
import { hasUnplacedAttachments } from "./inline-attachments";
import { channelMentionCandidates,type MentionLocalContext } from "./mention-complete";
import { InvocationAccessError } from "./mention-invocation-query";
import {
buildMentionReadMessageScope,
ChannelBlockInvocationProvider,
MentionReadChannelScopeProvider,
type ChannelBlockInvocationSource,
type MentionReadChannelScope,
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
messageAttachmentMediaStoreFor
} from "./message-attachment-media-store";
import type { FlowOpeningTarget } from "./flow-preview";
import { collectOpenRedexes,resolveDocumentOpeningAnchor } from "./live-redex-index";
import {
EmptyConversation,MessageTimelineSkeleton,OlderMessagesSkeletonSlot,TimelineHeightProbe
} from "./message-row-chrome";
import { useOpeningFrameRecovery } from "./use-opening-frame-recovery";
import { useMessagePageEdits } from "./page-edit-cards";
import { FlowActiveMemoryCursorWindows,FlowTimelineMemoryHeader,useTimelineMemoryEmbeds } from "./flow-linked-memory";
import type { FlowLinkedMemoryCandidate } from "./flow-linked-memory-model";
import type { ConversationPage } from "@/components/pages/conversation-page-cards";
import { PageReferenceScopeProvider,type PageReferenceScope } from "./page-reference-chip";
import { AnsweredQuestionnairesProvider } from "./questionnaire-card";
import { useChannelForComposer,useRealtimeChannelValue } from "./realtime-channels";
import { ChannelBlockStreamContext } from "./use-channel-live";
import {
resolveBlockCursorAssignment,
selectProjectedRowCursors,
} from "./channel-attention-projection";
import {
findTimelineJumpRowIndex,
isTimelineJumpTargetLanded,
resolveTimelineJumpTarget,
scrollTimelineJumpTarget,
shouldAutoExpandFoldForJump,
timelineJumpKey,
type TimelineJumpTarget,
} from "./use-message-jump";
import {
useEvictedWorkingAgentIds,
useLiveBlockDrafts,
useRecentOffscreenUpdates,useWorkingCursors,
useWorkingCursorViewportPartition
} from "./use-working-cursor";
import {
  BlockAttachedCursors,
  collectBlockAttachedCursors,
  WORKING_CURSOR_STRIP_CLASS_NAME,
  WorkingCursorEdgeCounter,
  type BlockAttachedCursorItem,
} from "./working-cursor-row";
import {
  buildMobileHumanCursorPopover,
  MobileCursorRail,
  useIsMobileCursorViewport,
  useMobileCaretPositions,
  useMobileInspectedCaretHighlight,
  type MobileCursorRailItem,
} from "./mobile-cursor-rail";
import {
  buildTimelineMobileCaretSignature,
  buildTimelineMobileCursorRailItems,
} from "./timeline-mobile-cursor-rail";
import { buildMobileRailAnchorPoint } from "./mobile-cursor-rail-layout";
import {
  assignWorkingCursorColors,
  buildOffscreenActivityItems,
  isOpaqueWorkingActorId,
  resolveWorkingCursorColor,
  collaborativeSelectionsForBlock,
} from "./working-cursor-state";
import { isPendingHumanCoEdit } from "./coedit-inline-trace";
import {
extractWorkingPresenceSelection
} from "./collaborative-selection";
import {
type ReadingFocusDescriptor
} from "./message-row-selection-hooks";
import {
commentItemIdentity,selectedAnchorQuoteRange,
type CommentDraftAnchor
} from "./reduction-request";
import { useChannelInlineComments } from "./use-channel-inline-comments";
import { ReductionRequestSelectionPopover } from "./reduction-request-selection";
import { PageCollaborativeCursor } from "../pages/collaborative-cursor";
import { CursorMotionScopeProvider } from "../pages/cursor-motion";
import {
  DOCUMENT_TAIL_TRIGGER_ATTACH_BUTTON_CLASS,
  DOCUMENT_TAIL_TRIGGER_TEXT_CLASS,
  DOCUMENT_TAIL_TRIGGER_TOP_PADDING_CLASS,
} from "@/components/document/document-layout-contract";
import {
DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME,
DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
DOCUMENT_COLUMN_CLASS_NAME,MESSAGE_COLUMN_CLASS_NAME,MESSAGE_JUMP_HIGHLIGHT_CLASS_NAME,MESSAGE_ROW_CLASS_NAME,TIMELINE_TOP_PADDING_CLASS_NAME
} from "./row-frames";
import { PrLifecycleFoldRow } from "./timeline-auto-fold-rows";
import {
adoptTimelineRowHost,
estimateOpeningTailRowCount,
TIMELINE_OPENING_ROW_ATTRIBUTE,
TimelineOpeningTail,
TimelineRowSlot,
type TimelineOpeningMeasure,
} from "./timeline-opening-tail";
import { useTimelineReadingAnchor } from "./timeline-reading-anchor";
import { createPostPaintScheduler } from "./post-paint-scheduler";
import { SCROLLING_MOVES_NO_ROWS, timelineScrollRest } from "./timeline-scroll-rest";
import { beginTimelineSendRise,isJustSentRow,playSentRowEntrance } from "./timeline-send-rise";
import {
assignStableTimelineRowKeys,
collectVisibleRowScopes,
computeExposedHighWater,
estimateTimelineRowHeight,
expandInvocationScope,
expandPageEditsScope,
groupBySourceMessageId,
hasNonTailRowStructureChange,
heldScope,
isStopCommand,
messageAnchorId,resolveNextFirstItemIndex,
shareMapValues,
timelineRowMemberKeys,
useChannelAgentLaunches
} from "./timeline-view-model";
import { TimelineVirtuosoScroller } from "./timeline-virtuoso-scroller";
import {
  buildMemoryOwnerEligibleIds,
  buildOpeningRowHints,
  computeTimelineRowsAndAttention,
  EMPTY_HEIGHT_ESTIMATES,
  getPrecomputedTimelineBase,
  mayStartCommand,
  TAIL_TRIGGER_ATTACH_HIDDEN_DESKTOP_CLASS_NAME,
  TAIL_TRIGGER_BUTTON_CLASS_NAME,
  TAIL_TRIGGER_INNER_FLOW_CLASS_NAME,
  TAIL_TRIGGER_TEXT_HIDDEN_DESKTOP_CLASS_NAME,
  TIMELINE_SCROLLER_BASE_CLASS_NAME,
  TIMELINE_SCROLLER_SETTLING_CLASS_NAME,
  TIMELINE_TOP_SLOT_FLOW_CLASS_NAME,
} from "./timeline-precompute-cache";
import { stalledTurnNoticeInfoOf } from "./turn-failure";
import {
TIMELINE_OPENING_ROW_MIN_PX,
TIMELINE_OPENING_TAIL_ROWS,
TIMELINE_VIRTUAL_MIN_OVERSCAN_ITEMS,
TIMELINE_VIRTUAL_VIEWPORT_PRELOAD_PX
} from "./workspace-shell-constants";
import {
isTimelineNearBottom,scrollTimelineToBottom,
timelineRowIsInFullView,
useStableCallback,
type MessageRowChannel,
type MessageRowProps
} from "./workspace-shell-helpers";
import { isThreadChannel } from "./workspace-shell-helpers-extra";
import { isHumanReadOnlyBlock, type AgentTraceTarget, type TimelineItem } from "./workspace-shell-message-model";
const MOBILE_VIRTUAL_VIEWPORT_PRELOAD_PX = { top: 320, bottom: 240 };
const EMPTY_INVOCATION_SCOPE_IDS: readonly string[] = [];

export type { TimelineItem } from "./workspace-shell-message-model";
export { timelineBelongsToChannel } from "./timeline-view-model";

export type TimelineJumpOutcome = "landed" | "settling" | "opening" | "unavailable";
export type TimelineJumpOptions = {
  readonly target?: TimelineJumpTarget;
  readonly requestId?: number;
  readonly source?: "explicit" | "preview";
};
export type TimelineJumpHandle = {
  scrollToMessage: (messageId: string, options?: TimelineJumpOptions) => TimelineJumpOutcome;
  isTailRow?: (messageId: string) => boolean;
};

interface TimelineVirtuosoContext {
  header: ReactNode;
  footer: ReactNode;
}
interface OpeningRowMeasure {
  listKey: string;
  visitKey: string;
  memoryPlacementKey: string;
  layoutPending: boolean;
  rowHeights: ReadonlyMap<string, number>;
  headerHeight: number;
  footerHeight: number;
}




const TIMELINE_VIRTUOSO_COMPONENTS: VirtuosoComponents<TimelineItem, TimelineVirtuosoContext> = {
  Header: ({ context }) => context.header,
  Footer: ({ context }) => context.footer,
  Scroller: TimelineVirtuosoScroller,
};

const OPENING_SCREEN_ROWS_LIMIT = 200;
const OPENING_SCREEN_ROWS_SPARE = 2;
const MAX_OPENING_VIEWPORT_FILL_ROUNDS = 6;
const TIMELINE_ARRIVAL_FRESH_MS = 1_500;
const openingScreenRows = new Map<string, number>();
const NO_LAUNCHES: readonly SerializedAgentLaunch[] = [];
const NO_REJECTIONS: readonly SerializedAgentInvocationRejection[] = [];
const NO_CONTINUATIONS: readonly SerializedAgentContinuation[] = [];
const NO_STOPS: readonly SerializedAgentStop[] = [];

const exactTimelineRowHeight = (row: HTMLElement): number => row.getBoundingClientRect().height;

import { LiveBlockEditorWithCompose, MessageRow, RowCursorContext, TIMELINE_ROW_ID_ATTRIBUTE, toCursorFlagActor, type CursorFlagClickActor } from "./workspace-message-row";

type MountedMessageRowProps = ComponentProps<typeof MessageRow>;

interface TimelineVirtualRowProps {
  readonly index: number;
  readonly message: TimelineItem;
  readonly messageKey: string;
  readonly isWorkRow: boolean;
  readonly attachedWorkRow: boolean;
  readonly arrivedFresh: boolean;
  readonly waitsOnReader: boolean;
  readonly isWriteTarget: boolean;
  readonly isJumpHighlighted: boolean;
  readonly isLiveEditingRow: boolean;
  readonly isFocusedLiveRow: boolean;
  readonly isInsertingAtBlock: boolean;
  readonly isFlowSelectedRow: boolean;
  readonly turnContinued: boolean;
  readonly openReductionAnchors: MountedMessageRowProps["openReductionAnchors"];
  readonly renderCommentSlot: MountedMessageRowProps["renderInlineCommentSlot"];
  readonly cursorAssignment: ReturnType<typeof resolveBlockCursorAssignment> | undefined;
  readonly blockSelections: ReturnType<typeof collaborativeSelectionsForBlock> | undefined;
  readonly remoteEditDraft: LiveBlockDraftRecord | undefined;
  readonly remoteInsertsAfter: readonly LiveBlockDraftRecord[] | undefined;
  readonly memoryEmbeds: MountedMessageRowProps["memoryEmbeds"];
  readonly linkedMemory: MountedMessageRowProps["linkedMemory"];
  readonly pageEdits: MountedMessageRowProps["pageEdits"];
  readonly prReviewStatesForRow: MountedMessageRowProps["prReviewStates"];
  readonly stalledSettled: boolean | undefined;
  readonly stalledCanStop: boolean | undefined;
  readonly stalledAddress: string | undefined;
  readonly insideFold?: boolean;
  readonly blockFoldExpanded?: boolean;
  readonly renderConnectorGroup?: MountedMessageRowProps["renderConnectorGroup"];
  readonly renderRow: (props: TimelineVirtualRowProps) => ReactNode;
}

const TimelineVirtualRow = memo(function TimelineVirtualRow(props: TimelineVirtualRowProps) {
  return props.renderRow(props);
});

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
  onDismissError,
  timelineScrollRef,
  timelineJumpRef,
  onJumpCanLand,
  messagesEndRef,
  onScrollPositionChange,
  onScrollGesture,
  onNearTop,
  onLoadOlder,
  onConsumePrefetchedOlder,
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
  onDismissProblem,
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
  openingFrameVersion,
  openingJumpTarget,
  highlightMessageId,
  threadRootMessage,
  threadRootChannel,
  inPageMargin = false,
  forceMobileCursorRail = false,
  compactLayout = false,
  mobileHeaderSlot,
  documentHeaderSlot,
  linkedMemoryPages,
  pendingMemoryPages,
  desktopDocumentFlow = false,
  draftChannelMode = false,
  provisional = false,
  channelCreating = false,
  suppressedClientMessageIds,
  renderTailSlot,
  onOpenTailDraft,
  onInlineDraftOpenChange,
  onInlineDraftStateChange,
  onFocusTailComposer,
  timelineEditBridgeRef,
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
  /** True while rendering an unverified local snapshot in read-only mode before Hub confirms membership. */
  provisional?: boolean;
  loading: boolean;
  openingFrameVersion?: {
    readonly visitId: number;
    readonly refreshHistory: () => Promise<void>;
    readonly onVisible?: () => void;
    readonly required: ChannelFrameVersion;
    readonly history: ChannelFrameVersion | null;
  };
  timeline: TimelineItem[];
  hasWorkDock: boolean;
  hasChannels: boolean;
  hasOlderMessages: boolean;
  olderLoading: boolean;
  olderLoadFailed?: boolean;
  error: string | null;
  onDismissError?: () => void;
  timelineScrollRef: React.RefObject<HTMLDivElement | null>;
  timelineJumpRef: React.RefObject<TimelineJumpHandle | null>;
  onJumpCanLand?: () => void;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
  onScrollPositionChange: (pinned: boolean, scrollTop: number) => void;
  onScrollGesture: () => void;
  onNearTop: () => void;
  onLoadOlder?: () => void;
  onConsumePrefetchedOlder?: () => boolean;
  onOpenAgentTrace: (target: AgentTraceTarget) => void;
  onRunChannelCommand?: (body: string) => Promise<void>;
  onInterruptAgentInstance?: (target: string, instanceId?: string, ordinal?: number) => void;
  onHandoffCursorInstance?: (
    instanceId: string,
    name: string,
    channelId?: string,
    successorAgent?: string,
  ) => Promise<HandoffActionResult> | HandoffActionResult | void;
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
  openingJumpTarget?: FlowOpeningTarget;
  highlightMessageId?: string;
  threadRootMessage?: TimelineItem;
  threadRootChannel?: ChannelSnapshot;
  inPageMargin?: boolean;
  /** Forces the mobile right-edge avatar rail even inside a wider viewport (e.g. homepage phone frame). */
  forceMobileCursorRail?: boolean;
  compactLayout?: boolean;
  mobileHeaderSlot?: ReactNode;
  documentHeaderSlot?: ReactNode;
  linkedMemoryPages?: readonly ConversationPage[];
  pendingMemoryPages?: readonly FlowLinkedMemoryCandidate[] | null;
  desktopDocumentFlow?: boolean;
  /** True while drafting a brand-new conversation inside this unified channel surface. */
  draftChannelMode?: boolean;
  channelCreating?: boolean;
  suppressedClientMessageIds?: ReadonlySet<string>;
  renderTailSlot?: (atDocumentEnd: boolean, onStartComment: MountedMessageRowProps["onStartInlineComment"]) => ReactNode;
  onOpenTailDraft?: (files?: readonly File[]) => void;
  onInlineDraftOpenChange?: (open: boolean) => void;
  onInlineDraftStateChange?: (state: { readonly editOpen: boolean; readonly insertOpen: boolean }) => void;
  onFocusTailComposer?: () => boolean;
  timelineEditBridgeRef?: React.MutableRefObject<TimelineEditBridge | null>;
  onHandleApprovalInSidePanel?: (messageId?: string) => void;
  onMarkDone?: (channelId: string) => void;
  onPromoteCommentToChannel?: (input: { readonly openingBody: string }) => Promise<{ readonly channelId: string; readonly open?: () => void } | null>;
  pendingCrossSpaceGrantIds?: ReadonlySet<string>;
} & Pick<MessageRowProps,
  "onReact" | "onEdit" | "onRecall" | "onDismissProblem" | "onUnsentAction" | "onOpenThread" | "onMentionSender" |
  "onRebornSender" | "onQuestionnaireAnswer" | "onOpenInternalAppLink"
>) {
  const channel = useChannelForComposer(catalogChannel);
  const rosterKnown = useRealtimeChannelValue(catalogChannel, (live) => Boolean(live?.presence));
  const unifiedDocumentFlow = !inPageMargin && !compactLayout;
  const inlineSeedRef = useRef(0);
  const [activeLiveEdit, setActiveLiveEdit] = useState<{
    blockId: string;
    caret?: LiveBlockCaretTarget;
    initialBodyOverride?: string;
    initialBaselineBody?: string;
    initialFiles?: readonly File[];
    seed: number;
  } | null>(null);
  const [focusedLiveBlockId, setFocusedLiveBlockId] = useState<string | null>(null);
  const [activeLiveInsert, setActiveLiveInsert] = useState<{
    anchorChannelId: string;
    anchorBlockId: string;
    placement: DocumentInlinePlacement;
    initialBody?: string;
    showPlacementToggle?: boolean;
    draftId: string;
    seed: number;
  } | null>(null);
  const inlineInsertOwner = useLiveInsertCommitOwner(`${channel?.id ?? ""}:${unifiedDocumentFlow ? 1 : 0}`);
  const queryClient = useQueryClient();
  const timelineListKey = channel?.id || "channel";
  const [listProgress, setListProgress] = useState<{ listKey: string; step: "settling" | "open" } | null>(null);
  const listStep = listProgress?.listKey === timelineListKey ? listProgress.step : "landing";
  const [openingVirtuosoReadyKey, setOpeningVirtuosoReadyKey] = useState<string | null>(null);
  const postPaintSecondaryQueriesEnabled =
    timeline.length === 0 || listStep === "open" || openingVirtuosoReadyKey === timelineListKey;
  const shouldExpandInvocationScope =
    postPaintSecondaryQueriesEnabled || hasBundledAgentLaunches(queryClient, currentUserIdentityId, channel?.id);
  const [visibleInvocationScope, setVisibleInvocationScope] = useState<{ channelId: string; ids: string[] } | null>(null);
  const visibleInvocationIds = visibleInvocationScope?.channelId === channel?.id ? visibleInvocationScope?.ids : undefined;
  const expandedInvocationScopeRef = useRef<{ channelId?: string; ids: string[] }>({ ids: [] });
  const effectiveInvocationIds = useMemo(() => {
    if (!shouldExpandInvocationScope) return EMPTY_INVOCATION_SCOPE_IDS;
    const prev = expandedInvocationScopeRef.current.channelId === channel?.id
      ? expandedInvocationScopeRef.current.ids
      : undefined;
    const hasPinned = Boolean(
      activeLiveEdit?.blockId
      || focusedLiveBlockId
      || (suppressedClientMessageIds && suppressedClientMessageIds.size > 0)
      || inlineInsertOwner.suppressedIds.size > 0,
    );
    const scopedVisibleIds = hasPinned
      ? [
          ...(visibleInvocationIds ?? []), ...(activeLiveEdit?.blockId ? [activeLiveEdit.blockId] : []),
          ...(focusedLiveBlockId ? [focusedLiveBlockId] : []), ...(suppressedClientMessageIds ? [...suppressedClientMessageIds] : []),
          ...inlineInsertOwner.suppressedIds,
        ]
      : visibleInvocationIds;
    const next = expandInvocationScope(timeline, scopedVisibleIds, prev);
    if (prev && prev.length === next.length && prev.every((id, i) => id === next[i])) return prev;
    expandedInvocationScopeRef.current = { channelId: channel?.id, ids: next };
    return next;
  }, [shouldExpandInvocationScope, channel?.id, timeline, visibleInvocationIds, activeLiveEdit?.blockId, focusedLiveBlockId, suppressedClientMessageIds, inlineInsertOwner.suppressedIds]);
  const agentLaunchQuery = useChannelAgentLaunches(
    channel, token, timeline, effectiveInvocationIds, currentUserIdentityId, postPaintSecondaryQueriesEnabled,
  );
  const [visibleAgentScope, setVisibleAgentScope] = useState<{ channelId: string; ids: string[] } | null>(null);
  const visibleAgentIds = visibleAgentScope?.channelId === channel?.id ? visibleAgentScope?.ids : undefined;
  const expandedAgentScopeRef = useRef<{ channelId?: string; ids: string[] }>({ ids: [] });
  const precomputedBase = useMemo(() => getPrecomputedTimelineBase(timeline), [timeline]);
  const isLiveOverviewFlow = useMemo(() => isLiveOverviewTimeline(channel, space?.metadata, timeline), [channel, space?.metadata, timeline]);
  const effectiveAgentScopeIds = useMemo(() => {
    if (isLiveOverviewFlow) return (expandedAgentScopeRef.current = { channelId: channel?.id, ids: [] }).ids;
    const prev = expandedAgentScopeRef.current.channelId === channel?.id ? expandedAgentScopeRef.current.ids : undefined;
    if (!prev && visibleAgentIds === undefined) {
      return (expandedAgentScopeRef.current = { channelId: channel?.id, ids: precomputedBase.restingAgentScopeIds }).ids;
    }
    const next = expandPageEditsScope(timeline, visibleAgentIds, prev);
    if (prev && prev.length === next.length && prev.every((id, i) => id === next[i])) return prev;
    return (expandedAgentScopeRef.current = { channelId: channel?.id, ids: next }).ids;
  }, [channel?.id, isLiveOverviewFlow, precomputedBase.restingAgentScopeIds, timeline, visibleAgentIds]);
  const { pageEditsByMessage, loadingPageEdits, pageEditsDependency, pageEditsFailed, refetchPageEdits } = useMessagePageEdits(
    isLiveOverviewFlow ? null : (channel?.id ?? null),
    token,
    effectiveAgentScopeIds,
    openingFrameVersion?.history?.contentRevision,
    openingFrameVersion?.visitId,
  );
  useEffect(() => {
    if (!isJoined || !channel?.id || inPageMargin) return;
    let timer: number | null = null;
    const raf = window.requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        timer = null;
        void preloadLiveBlockEditor();
      }, 0);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [channel?.id, inPageMargin, isJoined]);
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
  const heldInv = heldInvocationMapsRef.current;
  const syncInvMap = <T extends { sourceMessageId: string }>(prev: Map<string, T[]>, items: readonly T[] | undefined) =>
    !items?.length ? (prev.size === 0 ? prev : new Map<string, T[]>()) : shareMapValues(prev, groupBySourceMessageId(items));
  const agentLaunchesByMessage = useMemo(() => (heldInv.launches = syncInvMap(heldInv.launches, invocationQueryData?.launches)), [heldInv, invocationQueryData]);
  const invocationRejectionsByMessage = useMemo(() => (heldInv.rejections = syncInvMap(heldInv.rejections, invocationQueryData?.rejections)), [heldInv, invocationQueryData]);
  const stopsByMessage = useMemo(() => (heldInv.stops = syncInvMap(heldInv.stops, invocationQueryData?.stops)), [heldInv, invocationQueryData]);
  const continuationsByMessage = useMemo(() => (heldInv.continuations = syncInvMap(heldInv.continuations, invocationQueryData?.continuations)), [heldInv, invocationQueryData]);
  const invocationTargetsByMessage = useMemo(() => (heldInv.targets = syncInvMap(heldInv.targets, invocationQueryData?.targets)), [heldInv, invocationQueryData]);
  const messageTargetEvidence = useMemo(() => {
    if (!invocationQueryData?.executions?.length) return (heldInv.evidence = heldInv.evidence.size === 0 ? heldInv.evidence : new Map());
    const byMsg = groupBySourceMessageId(invocationQueryData.executions);
    return (heldInv.evidence = shareMapValues(heldInv.evidence, new Map([...byMsg].map(([k, executions]) => [k, { executions }] as const))));
  }, [heldInv, invocationQueryData]);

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
  const blockStreamStore = useContext(ChannelBlockStreamContext);
  const liveBlockDrafts = useLiveBlockDrafts();
  const [activeReductionComposer, setActiveReductionComposer] = useState<CommentDraftAnchor | null>(null);
  const inlineComments = precomputedBase.inlineComments;
  const messageById = precomputedBase.messageById;
  const inlineEditingActiveRef = useRef(false);
  inlineEditingActiveRef.current = Boolean(focusedLiveBlockId || activeLiveEdit || activeLiveInsert || activeReductionComposer);
  const stableOnInlineDraftOpenChange = useStableCallback((open: boolean) => onInlineDraftOpenChange?.(open));
  const stableOnInlineDraftStateChange = useStableCallback((state: { readonly editOpen: boolean; readonly insertOpen: boolean }) =>
    onInlineDraftStateChange?.(state),
  );
  const prevChannelScopeRef = useRef<{ channelId: string | undefined; unified: boolean }>({
    channelId: channel?.id,
    unified: unifiedDocumentFlow,
  });
  useEffect(() => {
    const prev = prevChannelScopeRef.current;
    const changed = prev.channelId !== channel?.id || prev.unified !== unifiedDocumentFlow;
    prevChannelScopeRef.current = { channelId: channel?.id, unified: unifiedDocumentFlow };
    if (liveInsertScopeEditAction(changed, false) === "keep_current") return;
    setActiveLiveInsert(null);
    setActiveReductionComposer(null);
    setActiveLiveEdit(null);
    setFocusedLiveBlockId(null);
  }, [channel?.id, unifiedDocumentFlow]);
  useLayoutEffect(() => {
    const editOpen = Boolean(focusedLiveBlockId || activeLiveEdit);
    const insertOpen = Boolean(activeLiveInsert);
    stableOnInlineDraftOpenChange(editOpen || insertOpen);
    stableOnInlineDraftStateChange({ editOpen, insertOpen });
  }, [activeLiveEdit, activeLiveInsert, focusedLiveBlockId, stableOnInlineDraftOpenChange, stableOnInlineDraftStateChange]);
  useEffect(() => () => {
    stableOnInlineDraftOpenChange(false);
    stableOnInlineDraftStateChange({ editOpen: false, insertOpen: false });
  }, [stableOnInlineDraftOpenChange, stableOnInlineDraftStateChange]);
  const isRowStreaming = useCallback(
    (item: TimelineItem): boolean => Boolean(
      item.writing
      || (item.messageId && blockStreamStore?.isStreaming(item.messageId, item.entityVersion)),
    ),
    [blockStreamStore],
  );
  const openLiveEditBlock = useStableCallback((
    blockId: string,
    caret?: LiveBlockCaretTarget,
    initialBodyOverride?: string,
    initialBaselineBody?: string,
    initialFiles?: readonly File[],
  ): boolean => {
    const targetRow = timelineById.get(blockId);
    if (!canOpenFlowBlockEditor(targetRow, Boolean(initialFiles?.length), isRowStreaming)) return false;
    setActiveLiveInsert(null);
    setActiveLiveEdit({
      blockId,
      caret,
      ...(initialBodyOverride !== undefined ? { initialBodyOverride } : {}),
      ...(initialBaselineBody !== undefined ? { initialBaselineBody } : {}),
      ...(initialFiles?.length ? { initialFiles } : {}),
      seed: (inlineSeedRef.current += 1),
    });
    return true;
  });
  // The command already published this body. Focus starts clean at that
  // exact text so only subsequent typing schedules another save.
  const focusSubmittedEdit = useStableCallback((blockId: string, offset: number, body?: string) => {
    openLiveEditBlock(blockId, { kind: "offset", offset }, body, body);
  });
  const closeLiveEditBlock = useStableCallback((blockId?: string) => {
    setActiveLiveEdit((current) => (!blockId || current?.blockId === blockId ? null : current));
    setFocusedLiveBlockId((current) => (!blockId || current === blockId ? null : current));
  });
  const handleLiveBlockFocusChange = useStableCallback((blockId: string, focused: boolean) => {
    setFocusedLiveBlockId((current) => (focused ? blockId : current === blockId ? null : current));
    if (!focused) {
      setActiveLiveEdit((current) => (current?.blockId === blockId ? null : current));
    }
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
  const stableOnDismissProblem = useStableCallback((message: TimelineItem) =>
    onDismissProblem ? onDismissProblem(message) : Promise.resolve(),
  );
  const hasOnDismissProblem = Boolean(onDismissProblem);
  const stableOnUnsentAction = useStableCallback(onUnsentAction);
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
  const stableOnLoadOlder = useStableCallback(() => (onLoadOlder ? onLoadOlder() : onNearTop()));
  const stableOnConsumePrefetchedOlder = useStableCallback(() => Boolean(onConsumePrefetchedOlder?.()));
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
  const previousOlderSkeletonRef = useRef<{ channelId?: string; visible: boolean }>({ visible: false });
  const olderSkeletonHostRef = useRef<HTMLDivElement | null>(null);
  const [iosOlderSkeletonChannelId, setIosOlderSkeletonChannelId] = useState<string | null>(null);
  const prependSettlingRef = useRef(false);
  const lastOlderRequestAtRef = useRef(0);
  const prependSettleFramesRef = useRef<{ f1: number; f2: number }>({ f1: 0, f2: 0 });
  const autoFillStateRef = useRef<{ channelId?: string; count: number }>({ count: 0 });
  const stableFoldKeyRef = useRef<{ channelId?: string; byMemberId: Map<string, string> }>({ byMemberId: new Map() });
  const [openingMinRowCount, setOpeningMinRowCount] = useState<{ listKey: string; count: number }>({ listKey: "", count: 0 });
  const [openingFillHold, setOpeningFillHold] = useState<{ listKey: string; holding: boolean }>({ listKey: "", holding: false });
  const [capTailSpacer, setCapTailSpacer] = useState<{ listKey: string; heightPx: number; ready: boolean; active: boolean }>({
    listKey: "",
    heightPx: 0,
    ready: false,
    active: false,
  });
  const openingFillRef = useRef<{
    listKey: string;
    rounds: number;
    requestedTimelineLen: number;
    requestedFirstId: string | undefined;
    consumedPrefetch: boolean;
    exhausted: boolean;
  }>({ listKey: "", rounds: 0, requestedTimelineLen: -1, requestedFirstId: undefined, consumedPrefetch: false, exhausted: false });
  const cancelAutoFillPin = useCallback(() => {
    // Kept as a no-op hook: older prepends preserve viewport position via readingAnchor.
  }, []);
  const cancelPrependSettle = useCallback(() => {
    cancelAnimationFrame(prependSettleFramesRef.current.f1);
    cancelAnimationFrame(prependSettleFramesRef.current.f2);
    prependSettleFramesRef.current = { f1: 0, f2: 0 };
    prependSettlingRef.current = false;
  }, []);
  const hasTimelineContent = timeline.length > 0 || Boolean(threadRootMessage);

  const workingCursors = useWorkingCursors();
  const evictedWorkingAgentIds = useEvictedWorkingAgentIds();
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
  const isMobileCursorViewport = useIsMobileCursorViewport();
  const mobileCursorRailEnabled = (forceMobileCursorRail || isMobileCursorViewport) && !inPageMargin;
  const [openCursorPopover, setOpenCursorPopover] = useState<{
    point: { x: number; y: number };
    mobileAnchor?: { centerX: number; centerY: number; actorKey?: string };
    details: CursorInstanceDetails;
  } | null>(null);
  useEffect(() => {
    setOpenCursorPopover(null);
  }, [channel?.id]);
  const closeCursorPopover = useCallback(() => setOpenCursorPopover(null), []);

  const cursorInstancesById = useMemo(() => {
    const instances = new Map<string, ReturnType<typeof channelPresenceInstances>[number]>();
    for (const instance of channelPresenceInstances(channel?.presence)) {
      instances.set(instance.id, instance);
    }
    return instances;
  }, [channel?.presence]);

  const heldCursorDirectoryRef = useRef<{
    readonly names: Map<string, string>;
    readonly faces: Map<string, FaceOf>;
  } | null>(null);
  const cursorDirectory = useMemo(() => {
    const names = new Map<string, string>();
    const faces = new Map<string, FaceOf>();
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
    for (const [key, name] of precomputedBase.timelineSenderNames) {
      names.set(key, name);
    }
    for (const [key, face] of precomputedBase.timelineSenderFaces) {
      faces.set(key, face);
    }
    for (const instance of channelPresenceInstances(channel?.presence)) {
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
    const prev = heldCursorDirectoryRef.current;
    if (prev && sameValue(prev.names, names) && sameValue(prev.faces, faces)) {
      return prev;
    }
    const next = { names, faces };
    heldCursorDirectoryRef.current = next;
    return next;
  }, [channel?.presence, precomputedBase, space?.members]);

  const resolveCursorActorName = useCallback(
    (record: (typeof workingCursors)[number]) => cursorDirectory.names.get(`${record.actor.kind}:${record.actor.id}`),
    [cursorDirectory],
  );
  const heldWorkingCursorColorsRef = useRef<ReturnType<typeof assignWorkingCursorColors> | null>(null);
  const workingCursorColors = useMemo(() => {
    let next: ReturnType<typeof assignWorkingCursorColors>;
    if (!channel) {
      next = assignWorkingCursorColors(workingCursors, { resolveActorName: resolveCursorActorName });
    } else {
      const seenAgentIds = new Set<string>();
      for (const record of workingCursors) {
        if (record.actor.kind === "agent") seenAgentIds.add(record.actor.id);
      }
      const extraOnline: WorkingPresenceRecord[] = [];
      for (const inst of channelPresenceInstances(channel.presence)) {
        if (!isLiveAgentStatus(inst.status) || seenAgentIds.has(String(inst.id))) continue;
        const since = Date.parse(inst.connectedAt || inst.lastSeenAt || "");
        const name = inst.channelInstanceId
          ? `${inst.agentName}:${inst.channelInstanceId}`
          : (inst.label || inst.agentName);
        extraOnline.push({
          actor: { kind: "agent", id: String(inst.id), ...(name ? { name } : {}) },
          verb: "idle",
          since: Number.isFinite(since) ? since : 0,
        });
      }
      const allRecords = extraOnline.length > 0 ? [...workingCursors, ...extraOnline] : workingCursors;
      next = assignWorkingCursorColors(allRecords, { resolveActorName: resolveCursorActorName });
    }
    const prev = heldWorkingCursorColorsRef.current;
    if (prev && sameValue(prev, next)) return prev;
    heldWorkingCursorColorsRef.current = next;
    return next;
  }, [channel, workingCursors, resolveCursorActorName]);
  const resolveRemoteDraftPresentation = useCallback((draft: LiveBlockDraftRecord) => {
    const key = `user:${draft.actor.id}`;
    const label = draft.actor.name?.trim() || cursorDirectory.names.get(key) || "Collaborator";
    const face: FaceOf = cursorDirectory.faces.get(key) ?? { kind: "user", id: draft.actor.id, name: label };
    const color = resolveWorkingCursorColor({ kind: "user", id: draft.actor.id, name: label }, workingCursorColors);
    return { label, face, color };
  }, [cursorDirectory, workingCursorColors]);
  // Yjs asks for a face when it draws a peer cursor. A new timeline row
  // rebuilds the directory but must not invalidate every editor's config.
  const resolveCrdtCursorFace = useStableCallback(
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
    spaceId: channel?.spaceId,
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

  const evaluationTraces = useChannelEvaluationTraces(
    channel?.id,
    token,
    !draftChannelMode && postPaintSecondaryQueriesEnabled,
  );
  const continuedTurnFailures = precomputedBase.continuedTurnFailures;
  const heldRowsRef = useRef<TimelineItem[]>([]);
  const {
    rows,
    editorIndex,
    liveInstanceById,
    stalledInstanceIds,
    filteredBlockAliases,
    commentTargetsByBlockId,
    persistedWorkByInstance,
    agentCursorsByBlock,
    humanCursorsByBlock,
    hostRowIdByBlockKey,
    commentCursorsByThread,
    tailAgentCursors,
    liveMemoryCursors,
    effectiveWorkingCursors,
  } = useMemo(
    () =>
      computeTimelineRowsAndAttention({
        timeline,
        precomputedBase,
        suppressedClientMessageIds,
        liveInsertSuppressedIds: inlineInsertOwner.suppressedIds,
        inPageMargin,
        workingCursors,
        evictedWorkingAgentIds,
        channel,
        rosterKnown,
        expandedAutoFoldIds,
        cursorDirectory,
        workingCursorColors,
        viewerUserId,
        hasOlderMessages,
        evaluationTraces,
        heldRowsRef,
      }),
    [
      timeline,
      precomputedBase,
      suppressedClientMessageIds,
      inlineInsertOwner.suppressedIds,
      inPageMargin,
      workingCursors,
      evictedWorkingAgentIds,
      channel,
      rosterKnown,
      expandedAutoFoldIds,
      cursorDirectory,
      workingCursorColors,
      viewerUserId,
      hasOlderMessages,
      evaluationTraces,
    ],
  );
  const memoryOwnerEligibleIds = useMemo(
    () => (rows === precomputedBase.restingRows ? precomputedBase.restingMemoryOwnerEligibleIds : buildMemoryOwnerEligibleIds(rows)),
    [precomputedBase, rows],
  );
  const { loadingMemoryTrail, pendingPlacement, inlineMemoryEmbedsByMessage, linkedMemoryAssignment, activeLiveMemoryItems } = useTimelineMemoryEmbeds({
    channelId: channel?.id ?? null, token, inPageMargin, suppressMemoryEmbeds: isLiveOverviewFlow, timeline, hasOlderMessages, ownerEligibleIds: memoryOwnerEligibleIds, pageEditsByMessage, linkedMemoryPages, pendingMemoryPages, liveMemoryCursors,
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
  const prReviewStates = precomputedBase.prReviewStates;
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
  const openingTargetRowIndex = useMemo(
    () => (openingJumpTarget?.messageId
      ? findTimelineJumpRowIndex(rows, openingJumpTarget.messageId, filteredBlockAliases)
      : -1),
    [filteredBlockAliases, openingJumpTarget?.messageId, rows],
  );
  const openingAnchor = useMemo(
    () => resolveDocumentOpeningAnchor({
      edit: openingJumpTarget?.editedAt ? {
        body: rows[openingTargetRowIndex]?.body ?? "",
        start: rows[openingTargetRowIndex]?.messageId === openingJumpTarget.messageId
          ? openingJumpTarget.editStart : undefined,
      } : undefined,
      rows,
      openRedexes,
      activeCursorBlockIds,
      targetRowIndex: openingTargetRowIndex >= 0 ? openingTargetRowIndex : null,
      targetSource: openingJumpTarget?.source,
    }),
    [rows, openRedexes, activeCursorBlockIds, openingTargetRowIndex, openingJumpTarget?.source, openingJumpTarget?.editedAt, openingJumpTarget?.editStart, openingJumpTarget?.messageId],
  );
  const redexJumpCursorRef = useRef(0);
  const jumpToNextOpenRedex = useCallback(() => {
    if (openRedexes.length === 0) return;
    const idx = redexJumpCursorRef.current % openRedexes.length;
    redexJumpCursorRef.current = (idx + 1) % openRedexes.length;
    stableOnJumpToMessage(openRedexes[idx]!.blockId);
  }, [openRedexes, stableOnJumpToMessage]);

  const handleQuickCommentBlock = useCallback((target: TimelineItem) => {
    if (!target.messageId) return;
    const rawBody = target.body ?? "";
    const firstNonEmpty = rawBody.split(/\r?\n/u).find((line) => line.trim().length > 0)?.trim() ?? "";
    const quote = firstNonEmpty.slice(0, 72);
    if (!quote) return;
    const start = rawBody.indexOf(quote);
    const range: CommentDraftAnchor["range"] = start >= 0
      ? { start, end: start + quote.length }
      : { start: 0, end: Math.min(rawBody.length, quote.length) };
    setActiveReductionComposer({
      targetMessageId: target.messageId,
      quote,
      range,
    });
  }, []);

  const isThread = Boolean(channel && isThreadChannel(channel));
  const readingAnchor = useTimelineReadingAnchor(timelineScrollRoot);

  // The editor can remain mounted above new rows. Only the actual end of
  // the document owns the attachment control and bottom clearance.
  const rowsFollowEditor = editorIndex >= 0 && editorIndex < rows.length;
  const canCommentOnRow = Boolean(isJoined && channelId && !inPageMargin && composeContext?.commitInlineBlock);
  const startInlineComment = canCommentOnRow ? setActiveReductionComposer : undefined;
  const effectiveTailSlot = useMemo(
    () => activeLiveInsert ? undefined : renderTailSlot?.(!rowsFollowEditor, startInlineComment),
    [activeLiveInsert, rowsFollowEditor, renderTailSlot, startInlineComment],
  );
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
  const leadingSuppressedTail = Boolean(tailDraftHost && editorIndex === 0);
  const editorAboveReplies = Boolean(tailDraftHost && rowsFollowEditor);
  // Reparenting a focused contenteditable cancels native IME composition, even
  // with moveBefore. Leave the editor where typing began. For a follow-up,
  // render only the new suffix after it until the editor releases its row.
  const listRows = useMemo(() => editorAboveReplies && !leadingSuppressedTail
    ? rows.slice(0, editorIndex) : rows, [editorAboveReplies, editorIndex, leadingSuppressedTail, rows]);
  const rowsAfterEditor = useMemo(() => rows.slice(listRows.length), [listRows.length, rows]);
  const hasEditorAtEnd = Boolean(effectiveTailSlot && !editorAboveReplies);
  // Once a channel has settled at 0 visible rows (either genuinely empty or
  // hosting a bound first-block draft while `<Virtuoso>` is already mounted),
  // subsequent `0 -> N` arrivals (e.g. `xmatrix-summon:<id>` or replies) are
  // live updates rather than an initial history open and must skip the opening
  // tail overlay so active editing is never interrupted or wedged.
  const settledEmptyListKeyRef = useRef<string | null>(null);
  if (settledEmptyListKeyRef.current !== null && settledEmptyListKeyRef.current !== timelineListKey) {
    settledEmptyListKeyRef.current = null;
  }
  if (
    !draftChannelMode
    && channel?.id
    && rows.length === 0
    && (hasSuppressedTailBlock || (!loading && (catalogChannel?.messageCount ?? 0) === 0))
  ) {
    settledEmptyListKeyRef.current = timelineListKey;
  }
  const openingFillHoldActive =
    openingFillHold.listKey === timelineListKey
    && openingFillHold.holding
    && hasOlderMessages
    && !olderLoadFailed
    && !inPageMargin;
  // A position-ordered tail may not contain the previewed block. Keep both
  // surfaces hidden through the seek and its position-page fallback. A
  // failed page or an exhausted history releases a stale preview target.
  const waitingForPreview = !inPageMargin && openingJumpTarget?.source === "preview"
    && openingTargetRowIndex < 0 && hasOlderMessages && !olderLoadFailed
    && openingJumpTarget.sequence !== undefined
    && !timeline.some(item => item.messageId === openingJumpTarget.messageId);
  const openingDecisionRef = useRef<{ listKey: string; anchor: typeof openingAnchor } | null>(null);
  if (rows.length === 0 && openingDecisionRef.current?.listKey === timelineListKey) {
    openingDecisionRef.current = null;
  } else if (
    rows.length > 0 && !waitingForPreview
    && (openingDecisionRef.current?.listKey !== timelineListKey || openingFillHoldActive)
  ) {
    openingDecisionRef.current = { listKey: timelineListKey, anchor: openingAnchor };
  }
  const initialOpeningAnchor = openingDecisionRef.current?.listKey === timelineListKey
    ? openingDecisionRef.current.anchor
    : openingAnchor;
  const [openingMeasure, setOpeningMeasure] = useState<OpeningRowMeasure | null>(null);
  const openingMeasureRef = useRef<OpeningRowMeasure | null>(null);
  if (openingMeasureRef.current && openingMeasureRef.current.listKey !== timelineListKey) {
    openingMeasureRef.current = null;
  }
  // A brand-new Flow can consist entirely of the author's local outbox.
  // No history needs admitting, and scrolling an initial row to the end
  // would hide the already visible draft media during Virtuoso's first pass.
  const openingLocalOutbox = channelCreating && timeline.length > 0
    && timeline.every((item) => item.own && item.sendStatus && !item.messageId);
  // Moving an already focused editable from the temporary opening footer
  // into Virtuoso cancels Chromium's native IME range, even with moveBefore.
  // Inline selections always open at the tail. Mount its final host directly.
  const skipTailOpening =
    (isExtensionInlinePopover() && initialOpeningAnchor.useTailOpening)
    || leadingSuppressedTail || editorAboveReplies
    || openingLocalOutbox
    || (settledEmptyListKeyRef.current === timelineListKey && Boolean(effectiveTailSlot));
  const stableRowKeyById = useMemo(() => {
    const state = stableFoldKeyRef.current;
    if (state.channelId !== channel?.id) {
      state.channelId = channel?.id;
      if (rows === precomputedBase.restingRows) {
        state.byMemberId = new Map(precomputedBase.restingStableRowKeys.nextByMemberId);
        return precomputedBase.restingStableRowKeys.rowKeyById;
      }
      state.byMemberId.clear();
    }
    const { rowKeyById, nextByMemberId } = assignStableTimelineRowKeys(rows, state.byMemberId);
    state.byMemberId = nextByMemberId;
    return rowKeyById;
  }, [channel?.id, precomputedBase, rows]);
  const stableTimelineItemKey = useCallback(
    (message: TimelineItem): string => stableRowKeyById.get(message.id) ?? message.id,
    [stableRowKeyById],
  );
  const opening = hasTimelineContent && rows.length > 0 && !skipTailOpening && listStep !== "open";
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

  // A pending question or a working cursor can open in the middle of the
  // document. Paint a screen around that same row while Virtuoso is hidden.
  // The cached row count describes the tail only.
  const openingInitialCountRef = useRef<{ listKey: string; count: number } | null>(null);
  const focusIndex = initialOpeningAnchor.useTailOpening ? null : initialOpeningAnchor.index;
  let openingStart = 0;
  let openingRows = rows;
  if (tailMounted) {
    const cachedCount = focusIndex === null ? openingScreenRows.get(timelineListKey) : undefined;
    const viewportHeight = timelineScrollRoot?.clientHeight ?? 0;
    const viewportWidth = timelineScrollRoot?.clientWidth ?? 0;
    const OPENING_ROW_LOWER_BOUND_PX = 31;
    const defaultCount = viewportHeight > 0
      ? Math.ceil(viewportHeight / OPENING_ROW_LOWER_BOUND_PX) + 2
      : TIMELINE_OPENING_TAIL_ROWS;
    let baseCount: number;
    if (focusIndex === null && openingInitialCountRef.current?.listKey === timelineListKey) {
      baseCount = openingInitialCountRef.current.count;
    } else if (cachedCount !== undefined) {
      baseCount = cachedCount;
      if (focusIndex === null && rows.length > 0 && viewportHeight > 0) {
        openingInitialCountRef.current = { listKey: timelineListKey, count: baseCount };
      }
    } else if (focusIndex === null && viewportHeight > 0 && rows.length > 0) {
      const hints = rows === precomputedBase.restingRows ? precomputedBase.restingOpeningRowHints : buildOpeningRowHints(rows);
      baseCount = estimateOpeningTailRowCount(
        hints,
        viewportHeight,
        viewportWidth,
        defaultCount,
        OPENING_ROW_LOWER_BOUND_PX,
        1,
      );
      openingInitialCountRef.current = { listKey: timelineListKey, count: baseCount };
    } else {
      baseCount = defaultCount;
    }
    const expandedCount = openingMinRowCount.listKey === timelineListKey ? openingMinRowCount.count : 0;
    const count = Math.max(expandedCount, baseCount);
    const start = focusIndex === null ? rows.length - count : focusIndex - Math.floor(count / 2);
    openingStart = Math.max(0, Math.min(start, rows.length - count));
    openingRows = rows.slice(openingStart, openingStart + count);
  }
  const openingIncludesHeader = openingStart === 0;
  const openingViewportHeightPx = timelineScrollRoot?.clientHeight ?? 0;
  const resolvedOpeningMeasure = openingMeasure?.listKey === timelineListKey
    ? openingMeasure
    : (openingMeasureRef.current?.listKey === timelineListKey ? openingMeasureRef.current : null);
  const openingMeasureMatchesList = resolvedOpeningMeasure !== null;
  let openingMeasuredContentPx: number | null = null;
  if (opening && resolvedOpeningMeasure && openingRows.length > 0) {
    let rowsSum = 0;
    let allMeasured = true;
    for (const row of openingRows) {
      const rowHeight = resolvedOpeningMeasure.rowHeights.get(stableTimelineItemKey(row));
      if (rowHeight === undefined) {
        allMeasured = false;
        break;
      }
      rowsSum += rowHeight;
    }
    if (allMeasured) {
      openingMeasuredContentPx = resolvedOpeningMeasure.headerHeight + rowsSum + resolvedOpeningMeasure.footerHeight;
    }
  }
  const openingFillExhausted =
    openingFillRef.current.listKey === timelineListKey && openingFillRef.current.exhausted;
  const capTailSpacerReady = capTailSpacer.listKey === timelineListKey && capTailSpacer.ready;
  const capTailSpacerActive = capTailSpacer.listKey === timelineListKey && capTailSpacer.active;
  const storedCapTailSpacerPx = capTailSpacer.listKey === timelineListKey ? capTailSpacer.heightPx : 0;
  const capExhaustedNeedsBottomAlign =
    openingFillExhausted && hasOlderMessages && !inPageMargin && openingViewportHeightPx > 0;
  const awaitingCapTailSpacer =
    opening && capExhaustedNeedsBottomAlign && !capTailSpacerReady;
  const allRowsFoldOnly = rows === precomputedBase.restingRows
    ? precomputedBase.restingAllRowsFoldOnly
    : (rows.length > 0 && rows.every(isFoldOnlyTimelineRow));
  const capTailSpacerRafRef = useRef(0);
  const reconcileCapTailSpacer = useCallback(() => {
    const root = timelineScrollRef.current;
    if (!root) return;
    const list = root.querySelector<HTMLElement>("[data-testid='virtuoso-item-list']");
    const headerEl = list?.previousElementSibling as HTMLElement | null;
    // Query the live Virtuoso header spacer directly rather than a shared React ref:
    // `timelineHeader` mounts inside both `TimelineOpeningTail` and `Virtuoso`, so
    // unmounting the preview would otherwise null out a shared ref.
    const spacerEl =
      headerEl?.querySelector<HTMLElement>("[data-testid='timeline-cap-tail-spacer']")
      ?? root.querySelector<HTMLElement>("[data-testid='timeline-cap-tail-spacer']");
    if (!spacerEl) return;
    const firstRow = list?.firstElementChild as HTMLElement | null;
    if (!firstRow || firstRow.getBoundingClientRect().height <= 0) {
      return;
    }
    const currentSpacer = spacerEl.getBoundingClientRect().height;
    let contentWithoutSpacer: number;
    if (
      list
      && Number.parseFloat(list.style.paddingTop || "0") < 1
      && Number.parseFloat(list.style.paddingBottom || "0") < 1
    ) {
      const footerEl = list.nextElementSibling as HTMLElement | null;
      const headerWithoutSpacer = Math.max(0, (headerEl?.getBoundingClientRect().height ?? 0) - currentSpacer);
      const footerHeight = footerEl?.getBoundingClientRect().height ?? 0;
      contentWithoutSpacer = headerWithoutSpacer + list.getBoundingClientRect().height + footerHeight;
    } else {
      contentWithoutSpacer = Math.max(0, root.scrollHeight - currentSpacer);
    }
    const targetSpacer = Math.max(0, Math.round(root.clientHeight - contentWithoutSpacer));
    const rawDelta = targetSpacer - currentSpacer;
    if (Math.abs(rawDelta) < 0.5) return;
    // Step below Virtuoso's viewport preload buffer (320px mobile / 640px desktop)
    // and pair each step with `applyHeaderShift` so shrinking a tall cap spacer
    // never outruns Virtuoso's header ResizeObserver or unmounts the anchored row.
    const MAX_CAP_SPACER_STEP_PX = 180;
    const stepDelta = Math.sign(rawDelta) * Math.min(Math.abs(rawDelta), MAX_CAP_SPACER_STEP_PX);
    const nextSpacer = Math.max(0, Math.round(currentSpacer + stepDelta));
    if (Math.abs(nextSpacer - currentSpacer) < 0.5) return;
    const shiftKey = Symbol("cap-tail-spacer");
    readingAnchor.snapshotHeaderShift(shiftKey);
    spacerEl.style.height = `${nextSpacer}px`;
    const applied = readingAnchor.applyHeaderShift(shiftKey);
    if (applied !== 0) {
      lastObservedTimelineScrollTopRef.current = root.scrollTop;
    }
    setCapTailSpacer((prev) => (
      prev.listKey === timelineListKey && prev.heightPx === nextSpacer
        ? prev
        : {
            listKey: timelineListKey,
            heightPx: nextSpacer,
            ready: true,
            active: prev.listKey === timelineListKey ? prev.active : false,
          }
    ));
    if (Math.abs(targetSpacer - nextSpacer) >= 1) {
      cancelAnimationFrame(capTailSpacerRafRef.current);
      capTailSpacerRafRef.current = requestAnimationFrame(() => {
        capTailSpacerRafRef.current = 0;
        reconcileCapTailSpacer();
      });
    }
  }, [readingAnchor, timelineListKey, timelineScrollRef]);
  const openingVisitKey = openingFrameVersion
    ? `${timelineListKey}:v${openingFrameVersion.visitId}`
    : timelineListKey;
  const openingRevealedListKeyRef = useRef<string | null>(null);
  const openingAlreadyRevealed = settling || openingRevealedListKeyRef.current === openingVisitKey;
  const canFillOlderDuringOpening =
    opening
    && !openingAlreadyRevealed
    && !inPageMargin
    && hasOlderMessages
    && !olderLoadFailed
    && !openingFillExhausted
    && openingViewportHeightPx > 0;
  const openingNeedsLocalExpansion =
    opening
    && !openingAlreadyRevealed
    && !inPageMargin
    && openingViewportHeightPx > 0
    && openingStart > 0
    && openingMeasuredContentPx !== null
    && openingMeasuredContentPx < openingViewportHeightPx;
  const openingNeedsOlderFetch =
    canFillOlderDuringOpening
    && openingStart === 0
    && (
      allRowsFoldOnly
      || (openingMeasuredContentPx !== null && openingMeasuredContentPx < openingViewportHeightPx)
    );
  // Do not reveal a partial window before measuring it. Pagination starts
  // only after a measurement establishes that the viewport needs more rows.
  const awaitingViewportMeasure = canFillOlderDuringOpening && openingMeasuredContentPx === null;
  const holdingForViewportFill =
    opening
    && !openingAlreadyRevealed
    && !inPageMargin
    && (
      openingNeedsOlderFetch
      || (openingFillHoldActive && canFillOlderDuringOpening && openingMeasuredContentPx === null)
    );
  const holdingOpeningLayout =
    opening && !openingAlreadyRevealed && !inPageMargin && Boolean(resolvedOpeningMeasure?.layoutPending);
  // A link response can discover new ownership without changing any row
  // IDs. Never use the measurement from before that placement was known.
  const memoryPlacementKey = pendingPlacement
    ? JSON.stringify([pendingPlacement.header, ...pendingPlacement.rows])
    : "";
  const pinnedOpeningKey = `${openingVisitKey}:${provisional ? "p" : "a"}`;
  const pinnedOpeningReqRef = useRef<{ key: string; req: ChannelFrameVersion }>({
    key: "", req: { headSequence: null, contentRevision: null },
  });
  const pinnedOpeningRequired = pinOpeningRequiredVersion({
    sameVisit: pinnedOpeningReqRef.current.key === pinnedOpeningKey,
    alreadyRevealed: openingAlreadyRevealed,
    pinned: pinnedOpeningReqRef.current.req,
    live: openingFrameVersion?.required ?? { headSequence: null, contentRevision: null },
  });
  pinnedOpeningReqRef.current = { key: pinnedOpeningKey, req: pinnedOpeningRequired };
  const openingFrameDecision = decideChannelFrame({
    required: pinnedOpeningRequired,
    history: openingFrameVersion
      ? openingFrameVersion.history
      : (hasTimelineContent ? { headSequence: null, contentRevision: null } : null),
    dependencies: [pageEditsDependency],
    sameOpening: (resolvedOpeningMeasure === null || resolvedOpeningMeasure.visitKey === openingVisitKey)
      && (!pendingPlacement || resolvedOpeningMeasure?.memoryPlacementKey === memoryPlacementKey),
    viewportReady: !awaitingViewportMeasure && !holdingForViewportFill && !openingNeedsLocalExpansion && !awaitingCapTailSpacer,
    layoutPending: holdingOpeningLayout || loadingPageEdits || loadingMemoryTrail || pendingMemoryPages === null,
    alreadyRevealed: openingAlreadyRevealed,
  });
  const retryOpening = useOpeningFrameRecovery({
    visit: openingVisitKey,
    active: opening && !openingAlreadyRevealed && !inPageMargin,
    decision: openingFrameDecision,
    dependency: pageEditsDependency,
    failed: pageEditsFailed,
    refetchEdits: refetchPageEdits,
    refreshHistory: openingFrameVersion?.refreshHistory,
  });
  const seekingPreview = opening && !openingAlreadyRevealed && waitingForPreview;
  const holdOpeningList =
    seekingPreview || holdingForViewportFill
    || openingNeedsLocalExpansion
    || holdingOpeningLayout
    || awaitingCapTailSpacer
    || (
      opening
      && !openingAlreadyRevealed
      && !inPageMargin
      && (openingFrameDecision === "refresh" || openingFrameDecision === "wait")
    );
  const openingHoldActive =
    opening
    && !inPageMargin
    && (seekingPreview || (openingFrameDecision !== "publish" && openingFrameDecision !== "keep"));
  // Messages can be in memory while the reading surface is still hidden
  // for measurement. Count the first presented post-paint frame once per visit.
  const visibleTimeline = !inPageMargin && !openingHoldActive && !holdOpeningList && hasTimelineContent;
  const visibleTimelineRef = useRef(visibleTimeline);
  visibleTimelineRef.current = visibleTimeline;
  const onOpeningVisibleRef = useRef(openingFrameVersion?.onVisible);
  onOpeningVisibleRef.current = openingFrameVersion?.onVisible;
  const reportedVisibleVisitRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!visibleTimeline || reportedVisibleVisitRef.current === openingVisitKey) return;
    let cancelled = false;
    const painted = new MessageChannel();
    painted.port1.onmessage = () => {
      painted.port1.close();
      painted.port2.close();
      if (cancelled || !visibleTimelineRef.current || reportedVisibleVisitRef.current === openingVisitKey) return;
      reportedVisibleVisitRef.current = openingVisitKey;
      markStartup("visible");
      onOpeningVisibleRef.current?.();
    };
    const frame = requestAnimationFrame(() => {
      if (!cancelled) painted.port2.postMessage(null);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      painted.port1.close();
      painted.port2.close();
    };
  }, [openingVisitKey, visibleTimeline]);
  const openingMeasureKey = `${timelineListKey}:${openingStart}:${openingRows.length}:${openingRows[0]?.id ?? ""}:${openingRows[openingRows.length - 1]?.id ?? ""}:${openingIncludesHeader ? 1 : 0}`;
  const openingHostPool = useOpeningHostPool();
  const openingHostsRef = useRef<{ key: string; hosts: Map<string, HTMLDivElement> }>({ key: "", hosts: new Map() });
  const [, setOpeningHostsRevision] = useState(0);
  if (openingHostsRef.current.key !== timelineListKey) {
    openingHostPool.releaseMap(openingHostsRef.current.hosts);
    openingHostsRef.current = { key: timelineListKey, hosts: new Map() };
  }
  const openingHosts = openingHostsRef.current.hosts;
  if (opening && typeof document !== "undefined") {
    for (const row of openingRows) {
      const rowKey = stableTimelineItemKey(row);
      if (!openingHosts.has(rowKey)) openingHosts.set(rowKey, openingHostPool.acquire());
    }
  }
  const openingHostsFlushTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (openingHostsFlushTimerRef.current !== null) {
      window.clearTimeout(openingHostsFlushTimerRef.current);
      openingHostsFlushTimerRef.current = null;
    }
    openingHostPool.releaseMap(openingHostsRef.current.hosts);
  }, [openingHostPool]);
  const releaseOpeningHost = useCallback((rowId: string) => {
    if (openingRef.current || tailHandedOverRef.current) return;
    const host = openingHostsRef.current.hosts.get(rowId);
    if (!host) return;
    openingHostsRef.current.hosts.delete(rowId);
    openingHostPool.release(host);
    if (openingHostsFlushTimerRef.current !== null) return;
    openingHostsFlushTimerRef.current = window.setTimeout(() => {
      openingHostsFlushTimerRef.current = null;
      startTransition(() => {
        setOpeningHostsRevision((rev) => rev + 1);
      });
    }, 80);
  }, [openingHostPool]);

  const openingSyncGatesRef = useRef({
    openingHoldActive: false,
    openingFrameDecision: "publish" as ReturnType<typeof decideChannelFrame>,
    openingStart: 0,
    canFillOlderDuringOpening: false,
    capExhaustedNeedsBottomAlign: false,
    capTailSpacerReady: false,
    hasPendingPlacement: false,
  });
  openingSyncGatesRef.current = {
    openingHoldActive,
    openingFrameDecision,
    openingStart,
    canFillOlderDuringOpening,
    capExhaustedNeedsBottomAlign,
    capTailSpacerReady,
    hasPendingPlacement: Boolean(pendingPlacement),
  };

  const handleOpeningMeasured = useCallback((measure: TimelineOpeningMeasure) => {
    const viewportHeight = timelineScrollRef.current?.clientHeight ?? 0;
    let totalMeasured = measure.headerHeight + measure.footerHeight;
    for (const height of measure.rowHeights.values()) totalMeasured += height;
    if (focusIndex === null && (viewportHeight <= 0 || totalMeasured >= viewportHeight)) {
      setBounded(
        openingScreenRows,
        timelineListKey,
        measure.screenRows + OPENING_SCREEN_ROWS_SPARE,
        OPENING_SCREEN_ROWS_LIMIT,
      );
    }
    const prev = openingMeasureRef.current;
    const nextMeasure: OpeningRowMeasure = (
      prev?.listKey === timelineListKey
      && prev.visitKey === openingVisitKey
      && prev.memoryPlacementKey === memoryPlacementKey
      && prev.layoutPending === measure.layoutPending
      && Math.abs(prev.headerHeight - measure.headerHeight) <= 0.5
      && Math.abs(prev.footerHeight - measure.footerHeight) <= 0.5
      && (() => {
        for (const [rowId, height] of measure.rowHeights) {
          const prevHeight = prev.rowHeights.get(rowId);
          if (prevHeight === undefined || Math.abs(prevHeight - height) > 0.5) return false;
        }
        return true;
      })()
    )
      ? prev
      : {
          listKey: timelineListKey,
          visitKey: openingVisitKey,
          memoryPlacementKey,
          layoutPending: measure.layoutPending,
          headerHeight: measure.headerHeight,
          footerHeight: measure.footerHeight,
          rowHeights: prev?.visitKey === openingVisitKey ? new Map([...prev.rowHeights, ...measure.rowHeights]) : measure.rowHeights,
        };
    openingMeasureRef.current = nextMeasure;
    const gates = openingSyncGatesRef.current;
    const needsSyncState =
      measure.layoutPending
      || gates.openingHoldActive
      || gates.hasPendingPlacement
      || (gates.capExhaustedNeedsBottomAlign && !gates.capTailSpacerReady)
      || (viewportHeight > 0 && totalMeasured < viewportHeight && (gates.openingStart > 0 || gates.canFillOlderDuringOpening));
    if (!needsSyncState) {
      if (openingRef.current && gates.openingFrameDecision === "publish" && viewportHeight > 0) {
        openingRevealedListKeyRef.current = openingVisitKey;
      }
      setOpeningMeasure((current) => (current === null ? null : nextMeasure));
      return;
    }
    setOpeningMeasure((current) => (current === nextMeasure ? current : nextMeasure));
  }, [focusIndex, memoryPlacementKey, openingVisitKey, timelineListKey, timelineScrollRef]);

  const openingRef = useRef(opening);
  openingRef.current = opening;
  const tailHandedOverRef = useRef(tailHandedOver);
  tailHandedOverRef.current = tailHandedOver;

  const jumpAwaitsOpeningRef = useRef(false);
  const rowsLengthRef = useRef(rows.length);
  rowsLengthRef.current = rows.length;
  const leadingSuppressedTailRef = useRef(leadingSuppressedTail);
  leadingSuppressedTailRef.current = leadingSuppressedTail;
  const handleOpeningListLanded = useCallback(() => {
    flushSync(() => setListProgress({ listKey: timelineListKey, step: "settling" }));
  }, [timelineListKey]);
  const handleOpeningSettled = useCallback(() => {
    if (
      rowsLengthRef.current > 0
      && !leadingSuppressedTailRef.current
      && tailDraftHostRef.current
      && virtuosoTailSlotRef.current
    ) {
      adoptTimelineRowHost(virtuosoTailSlotRef.current, tailDraftHostRef.current);
    }
    flushSync(() => { setListProgress({ listKey: timelineListKey, step: "open" }); setTailHandedOver(true); });
    flushSync(() => {
      openingMeasureRef.current = null;
      setTailHandedOver(false);
      setOpeningMeasure(null);
    });
    // A short centered document can already show the end without ever
    // firing a scroll event. Resume normal follow behavior in that case.
    const root = timelineScrollRef.current;
    if (focusIndex !== null && root && !jumpAwaitsOpeningRef.current) {
      stableOnScrollPositionChange(isTimelineNearBottom(root), root.scrollTop);
    }
    if (!jumpAwaitsOpeningRef.current) return;
    jumpAwaitsOpeningRef.current = false;
    stableOnJumpCanLand();
  }, [focusIndex, stableOnJumpCanLand, stableOnScrollPositionChange, timelineListKey, timelineScrollRef]);

  useLayoutEffect(() => {
    if (rows.length === 0 || !skipTailOpening || listStep === "open") return;
    setListProgress({ listKey: timelineListKey, step: "open" });
    if (jumpAwaitsOpeningRef.current) {
      jumpAwaitsOpeningRef.current = false;
      stableOnJumpCanLand();
    }
  }, [listStep, rows.length, skipTailOpening, stableOnJumpCanLand, timelineListKey]);

  useLayoutEffect(() => {
    if (hasTimelineContent) return;
    openingDecisionRef.current = null;
    openingRevealedListKeyRef.current = null;
    openingInitialCountRef.current = null;
    openingHostPool.releaseMap(openingHostsRef.current.hosts);
    if (listProgress !== null) setListProgress(null);
  }, [hasTimelineContent, listProgress, openingHostPool]);

  // Mount `<Virtuoso>` strictly AFTER `TimelineOpeningTail` paints Frame 0
  // (`rAF -> setTimeout(0)`, matching `post-paint-scheduler.ts`) so initial
  // paint and post-paint visibility telemetry never compete with Virtuoso's
  // reactive stream initialization or ResizeObserver handover pass.
  useEffect(() => {
    if (!opening || openingHoldActive || openingVirtuosoReadyKey === timelineListKey) return;
    let timer: number | null = null;
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => {
        timer = null;
        if (!visibleTimelineRef.current) return;
        startTransition(() => {
          setOpeningVirtuosoReadyKey(timelineListKey);
        });
      }, 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [opening, openingHoldActive, openingVirtuosoReadyKey, timelineListKey]);

  useLayoutEffect(() => {
    // Only mark the opening as revealed after `TimelineOpeningTail` has
    // reported measurements for this list with `layoutPending === false` and
    // no opening hold active, so late edit trails, reference titles, and
    // Memory bodies still hold behind the skeleton before first paint while
    // already-revealed content is never re-covered during handover.
    if (
      opening
      && openingFrameDecision === "publish"
      && !openingHoldActive
      && openingViewportHeightPx > 0
      && openingMeasureMatchesList
      && resolvedOpeningMeasure?.visitKey === openingVisitKey
      && openingMeasuredContentPx !== null
      && !resolvedOpeningMeasure.layoutPending
    ) {
      openingRevealedListKeyRef.current = openingVisitKey;
    }
  }, [
    opening,
    openingFrameDecision,
    openingHoldActive,
    resolvedOpeningMeasure?.layoutPending,
    resolvedOpeningMeasure?.visitKey,
    openingMeasureMatchesList,
    openingMeasuredContentPx,
    openingViewportHeightPx,
    openingVisitKey,
  ]);

  useLayoutEffect(() => {
    if (!holdingForViewportFill && !openingNeedsLocalExpansion) return;
    previousTimelineRef.current = { channelId: undefined, itemIds: [], itemMemberKeys: [] };
    readingAnchor.release();
  }, [holdingForViewportFill, openingNeedsLocalExpansion, readingAnchor]);

  const setTimelineScrollRoot = useCallback((node: HTMLDivElement | null) => {
    timelineScrollRef.current = node;
    setTimelineScrollRootElement(node);
  }, [timelineScrollRef]);

  const wasNearBottomRef = useRef(true);
  const lastObservedTimelineScrollTopRef = useRef(0);
  const jumpScrollTargetRef = useRef<string | null>(null);
  const jumpStartRef = useRef<{ key: string; wasInView: boolean } | null>(null);
  useLayoutEffect(() => {
    wasNearBottomRef.current = true;
    timelineUserGestureRef.current = false;
    postPrependWaitForUpwardGestureRef.current = false;
    cancelPrependSettle();
    cancelAutoFillPin();
    autoFillStateRef.current = { channelId: channel?.id, count: 0 };
    stableFoldKeyRef.current = { channelId: channel?.id, byMemberId: new Map() };
    setOpeningMeasure((prev) => (prev === null || prev.listKey === timelineListKey ? prev : null));
    if (openingRevealedListKeyRef.current !== openingVisitKey) {
      openingRevealedListKeyRef.current = null;
    }
    openingInitialCountRef.current = null;
    openingFillRef.current = {
      listKey: timelineListKey,
      rounds: 0,
      requestedTimelineLen: -1,
      requestedFirstId: undefined,
      consumedPrefetch: false,
      exhausted: false,
    };
    setOpeningMinRowCount((prev) => (prev.count === 0 ? prev : { listKey: timelineListKey, count: 0 }));
    setOpeningFillHold((prev) => (!prev.holding ? prev : { listKey: timelineListKey, holding: false }));
    setCapTailSpacer((prev) => (
      prev.heightPx === 0 && !prev.ready && !prev.active
        ? prev
        : { listKey: timelineListKey, heightPx: 0, ready: false, active: false }
    ));
    clearPointerDownEditIntent();
    jumpAwaitsOpeningRef.current = false;
    jumpScrollTargetRef.current = null;
    jumpStartRef.current = null;
    arrivalsRef.current = { at: new Map() };
    previousOlderSkeletonRef.current = { channelId: channel?.id, visible: false };
    readingAnchor.setReadingMode(false);
    readingAnchor.release();
    return () => {
      cancelPrependSettle();
      cancelAutoFillPin();
    };
  }, [cancelAutoFillPin, cancelPrependSettle, channel?.id, openingVisitKey, readingAnchor, timelineListKey]);

  useLayoutEffect(() => {
    // Position-anchor constraint applies from the very first readable frame (even near bottom),
    // never leaving an open gap where above-viewport insertions push currently read lines down.
    readingAnchor.setReadingMode(!opening && !settling && rows.length > 0);
  }, [opening, readingAnchor, rows.length, settling]);

  const resolveTimelineAnchorRowId = useStableCallback((rowId: string): string => {
    if (!rowId.startsWith("message:")) return rowId;
    if (rows.some((row) => messageAnchorId(row) === rowId)) return rowId;
    const rawId = rowId.slice("message:".length);
    const hostRow = rows.find((row) => timelineRowMemberKeys(row).includes(rawId));
    return (hostRow && messageAnchorId(hostRow)) || rowId;
  });

  // Atomic full-viewport opening gate: never paint a half-blank Flow while
  // older history or already-loaded rows above the tail can fill the screen.
  // Expand locally in RAM first; if all loaded rows still fall short while
  // `hasOlderMessages` is true, hold behind the skeleton and pull older pages
  // immediately until the viewport is full (or the beginning of the Flow is reached).
  useLayoutEffect(() => {
    if (!opening || inPageMargin || openingViewportHeightPx <= 0) {
      if (openingFillHold.listKey === timelineListKey && openingFillHold.holding) {
        setOpeningFillHold({ listKey: timelineListKey, holding: false });
      }
      return;
    }
    if (openingNeedsLocalExpansion && openingMeasuredContentPx !== null) {
      const deficitPx = Math.max(0, openingViewportHeightPx - openingMeasuredContentPx);
      const extraRows = Math.max(4, Math.ceil(deficitPx / TIMELINE_OPENING_ROW_MIN_PX) + 2);
      const nextCount = Math.min(rows.length, openingRows.length + extraRows);
      setOpeningMinRowCount((prev) => (
        prev.listKey === timelineListKey && prev.count >= nextCount
          ? prev
          : { listKey: timelineListKey, count: nextCount }
      ));
      return;
    }
    if (openingNeedsOlderFetch) {
      if (openingFillHold.listKey !== timelineListKey || !openingFillHold.holding) {
        setOpeningFillHold({ listKey: timelineListKey, holding: true });
      }
      return;
    }
    if (openingMeasuredContentPx !== null || !canFillOlderDuringOpening) {
      if (openingFillHold.listKey === timelineListKey && openingFillHold.holding) {
        setOpeningFillHold({ listKey: timelineListKey, holding: false });
      }
    }
  }, [
    canFillOlderDuringOpening,
    inPageMargin,
    opening,
    openingFillHold.holding,
    openingFillHold.listKey,
    openingMeasuredContentPx,
    openingNeedsLocalExpansion,
    openingNeedsOlderFetch,
    openingRows.length,
    openingViewportHeightPx,
    rows.length,
    timelineListKey,
  ]);

  useLayoutEffect(() => {
    if (opening && capExhaustedNeedsBottomAlign && !capTailSpacerReady && openingMeasuredContentPx !== null) {
      const nextHeight = Math.max(0, Math.round(openingViewportHeightPx - openingMeasuredContentPx));
      setCapTailSpacer({ listKey: timelineListKey, heightPx: nextHeight, ready: true, active: nextHeight > 0 });
    }
  }, [
    capExhaustedNeedsBottomAlign,
    capTailSpacerReady,
    opening,
    openingMeasuredContentPx,
    openingViewportHeightPx,
    timelineListKey,
  ]);

  useEffect(() => {
    if (opening || !capTailSpacerActive || !timelineScrollRoot) return;
    let cancelled = false;
    let lastHeight = -1;
    let lastTop = -1;
    let quietCount = 0;
    const waitQuietAndReconcile = () => {
      if (cancelled) return;
      const h = timelineScrollRoot.scrollHeight;
      const t = timelineScrollRoot.scrollTop;
      const spacerEl = timelineScrollRoot.querySelector<HTMLElement>("[data-testid='timeline-cap-tail-spacer']");
      const spacerRect = spacerEl?.getBoundingClientRect();
      const rootRect = timelineScrollRoot.getBoundingClientRect();
      const scrollingUpTowardOffscreenSpacer =
        !prependSettlingRef.current
        && lastTop >= 0
        && t < lastTop - 0.5
        && Boolean(spacerRect && spacerRect.height >= 1 && spacerRect.bottom <= rootRect.top);
      if (scrollingUpTowardOffscreenSpacer) {
        capTailSpacerRafRef.current = 0;
        reconcileCapTailSpacer();
        return;
      }
      if (!prependSettlingRef.current && h === lastHeight && Math.abs(t - lastTop) < 0.5) {
        quietCount += 1;
      } else {
        lastHeight = h;
        lastTop = t;
        quietCount = 0;
      }
      if (quietCount >= 2) {
        capTailSpacerRafRef.current = 0;
        reconcileCapTailSpacer();
        return;
      }
      capTailSpacerRafRef.current = requestAnimationFrame(waitQuietAndReconcile);
    };
    const scheduleReconcile = () => {
      quietCount = 0;
      cancelAnimationFrame(capTailSpacerRafRef.current);
      capTailSpacerRafRef.current = requestAnimationFrame(waitQuietAndReconcile);
    };
    const scheduleReconcileIfIdle = () => {
      if (capTailSpacerRafRef.current !== 0) return;
      scheduleReconcile();
    };
    scheduleReconcile();
    const observer = new ResizeObserver(scheduleReconcileIfIdle);
    observer.observe(timelineScrollRoot);
    const list = timelineScrollRoot.querySelector<HTMLElement>("[data-testid='virtuoso-item-list']");
    if (list) observer.observe(list);
    timelineScrollRoot.addEventListener("scroll", scheduleReconcileIfIdle, { passive: true });
    return () => {
      cancelled = true;
      cancelAnimationFrame(capTailSpacerRafRef.current);
      capTailSpacerRafRef.current = 0;
      observer.disconnect();
      timelineScrollRoot.removeEventListener("scroll", scheduleReconcileIfIdle);
    };
  }, [capTailSpacerActive, opening, reconcileCapTailSpacer, rows.length, timelineScrollRoot]);

  useEffect(() => {
    if (
      !holdingForViewportFill
      || !hasOlderMessages
      || olderLoading
      || olderLoadFailed
      || !timelineScrollRoot
      || !channel?.id
    ) return;
    if (openingFillRef.current.listKey !== timelineListKey) {
      openingFillRef.current = {
        listKey: timelineListKey,
        rounds: 0,
        requestedTimelineLen: -1,
        requestedFirstId: undefined,
        consumedPrefetch: false,
        exhausted: false,
      };
    }
    const current = openingFillRef.current;
    if (current.exhausted) return;
    const firstId = timeline[0]?.id;
    if (
      current.rounds > 0
      && current.requestedTimelineLen === timeline.length
      && current.requestedFirstId === firstId
    ) {
      current.exhausted = true;
      setOpeningFillHold({ listKey: timelineListKey, holding: false });
      return;
    }
    if (current.rounds >= MAX_OPENING_VIEWPORT_FILL_ROUNDS) {
      if (!current.consumedPrefetch) {
        current.consumedPrefetch = true;
        if (stableOnConsumePrefetchedOlder()) return;
      }
      current.exhausted = true;
      setOpeningFillHold({ listKey: timelineListKey, holding: false });
      return;
    }
    current.rounds += 1;
    current.requestedTimelineLen = timeline.length;
    current.requestedFirstId = firstId;
    stableOnLoadOlder();
  }, [
    channel?.id,
    hasOlderMessages,
    holdingForViewportFill,
    olderLoadFailed,
    olderLoading,
    stableOnConsumePrefetchedOlder,
    stableOnLoadOlder,
    timeline,
    timelineListKey,
    timelineScrollRoot,
  ]);

  // When the bottom dock appears or changes height (e.g. a Pending approval bar
  // opens or closes), the scrollport clientHeight shrinks/grows. If the reader was
  // anchored near the tail, realign immediately so a shrinking scrollport never
  // leaves a blank viewport below the last message.
  useEffect(() => {
    if (!timelineScrollRoot || opening || settling || editorAboveReplies || rows.length === 0) return;
    let lastClientHeight = timelineScrollRoot.clientHeight;
    const resize = new ResizeObserver(() => {
      const nextClientHeight = timelineScrollRoot.clientHeight;
      if (Math.abs(nextClientHeight - lastClientHeight) < 1) return;
      lastClientHeight = nextClientHeight;
      if (!wasNearBottomRef.current) return;
      if (inlineEditingActiveRef.current) return;
      const activeRow = typeof document !== "undefined" && document.activeElement instanceof Element
        ? document.activeElement.closest("[id^='message:']")
        : null;
      if (activeRow) return;
      if (timelineUserGestureRef.current && !isTimelineNearBottom(timelineScrollRoot)) return;
      timelineVirtuosoRef.current?.scrollToIndex({ index: rows.length - 1, align: "end" });
      scrollTimelineToBottom(timelineScrollRoot, messagesEndRef.current);
      stableOnScrollPositionChange(true, timelineScrollRoot.scrollTop);
    });
    resize.observe(timelineScrollRoot);
    return () => resize.disconnect();
  }, [editorAboveReplies, messagesEndRef, opening, rows.length, settling, stableOnScrollPositionChange, timelineScrollRoot]);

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
    const commentThreadId = commentTargetsByBlockId.get(messageId)?.threadId;
    const resolveTarget = () => resolveTimelineJumpTarget(container, matchedRow, messageId, target, commentThreadId);
    let expandingGroup = false;
    if (shouldAutoExpandFoldForJump(options)) {
      if (matchedRow.autoFold?.collapsed && !expandedAutoFoldIds.has(matchedRow.autoFold.id)) {
        expandAutoFoldGroup(matchedRow.autoFold.id);
        expandingGroup = true;
      }
      if (matchedRow.connectorCalls?.length && !expandedAutoFoldIds.has(matchedRow.id)) {
        expandAutoFoldGroup(matchedRow.id);
        expandingGroup = true;
      }
      if (
        matchedRow.messageId
        && (resolveBlockFold({ body: matchedRow.body, metadata: matchedRow.metadata })
          || isSpaceLiveSourceMetadata(matchedRow.metadata))
      ) {
        const foldId = blockFoldGroupId(matchedRow.messageId);
        if (!expandedAutoFoldIds.has(foldId)) {
          expandAutoFoldGroup(foldId);
          expandingGroup = true;
        }
      }
      if (matchedRow.ownedConnectorGroups?.length) {
        for (const group of matchedRow.ownedConnectorGroups) {
          const calls = group.connectorCalls ?? [group];
          if (
            !expandedAutoFoldIds.has(group.id)
            && calls.some((call) =>
              call.messageId === messageId
              || call.connectorResults?.some((receipt) => receipt.messageId === messageId))
          ) {
            expandAutoFoldGroup(group.id);
            expandingGroup = true;
          }
        }
      }
    }
    const jumpKey = timelineJumpKey(options?.requestId, messageId, target);
    if (jumpStartRef.current?.key !== jumpKey) {
      // A link takes over from earlier scroll gestures. The jump itself
      // requests history until its target is loaded.
      timelineUserGestureRef.current = false;
      jumpScrollTargetRef.current = null;
      const initial = resolveTarget();
      jumpStartRef.current = {
        key: jumpKey,
        wasInView:
          !expandingGroup
          && !isHeadingJump
          && (target.kind !== "cursor" || initial.hasCursorEl)
          && (!commentThreadId || Boolean(initial.hasCommentEl))
          && timelineRowIsInFullView(initial.focusEl, container),
      };
    }
    cancelAutoFillPin();
    readingAnchor.setReadingMode(false);
    readingAnchor.release();
    if (opening) {
      const current = resolveTarget();
      if (!expandingGroup && !isHeadingJump && jumpStartRef.current.wasInView && timelineRowIsInFullView(current.focusEl, container)) {
        jumpStartRef.current = null;
        return "landed";
      }
      jumpAwaitsOpeningRef.current = true;
      return "opening";
    }
    if (expandingGroup) {
      return "settling";
    }
    const holdLanded = (rowEl: HTMLElement | null) => {
      // The scroll event for this landing can arrive after the jump is
      // consumed. It must not start a prepend while the virtualizer is
      // still centering the target by its pre-prepend index.
      if (container) lastObservedTimelineScrollTopRef.current = container.scrollTop;
      jumpScrollTargetRef.current = null;
      jumpStartRef.current = null;
      if (rowEl?.id) readingAnchor.hold(rowEl.id);
    };
    // Replies below the editor are already mounted outside the virtual list.
    const list = index < listRows.length ? timelineVirtuosoRef.current : null;
    const current = resolveTarget();
    if (!list && (!current.focusEl || !container)) return "unavailable";
    if (list && (jumpScrollTargetRef.current === jumpKey
      ? isTimelineJumpTargetLanded(current, container, target)
      : !isHeadingJump && jumpStartRef.current.wasInView && timelineRowIsInFullView(current.focusEl, container))) {
      holdLanded(current.rowEl);
      return "landed";
    }
    scrollTimelineJumpTarget({ list, index, container, target, current, resolveTarget });
    if (list) {
      jumpScrollTargetRef.current = jumpKey;
      // Virtuoso can replay the row seek when the newly mounted block is
      // measured. Confirm the heading's position on the next settle pass,
      // before scrolling again, so a synchronous write cannot end the jump.
      if (isHeadingJump) return "settling";
    }
    const placed = list ? resolveTarget() : current;
    if (isTimelineJumpTargetLanded(placed, container, target)) {
      holdLanded(placed.rowEl);
      return "landed";
    }
    return "settling";
  });

  const isTailRow = useStableCallback((messageId: string): boolean => {
    if (rows.length === 0) return false;
    const index = findTimelineJumpRowIndex(rows, messageId, filteredBlockAliases);
    if (index !== rows.length - 1) return false;
    if (commentTargetsByBlockId.has(messageId)) return false;
    return true;
  });

  useLayoutEffect(() => {
    timelineJumpRef.current = { scrollToMessage, isTailRow };
    return () => { timelineJumpRef.current = null; };
  }, [isTailRow, scrollToMessage, timelineJumpRef]);

  // Cached history can finish loading before this scroll root mounts. In that
  // case the shell deferred the jump and no further history change will wake it.
  useLayoutEffect(() => {
    if (timelineScrollRoot && openingJumpTarget?.messageId) stableOnJumpCanLand();
  }, [timelineScrollRoot, openingJumpTarget?.messageId, stableOnJumpCanLand]);

  const olderPrefetchThresholdPx = Math.max(
    2_400,
    Math.round((timelineScrollRoot?.clientHeight ?? 800) * 3),
  );

  const armPrependSettle = useCallback(() => {
    cancelPrependSettle();
    prependSettlingRef.current = true;
    prependSettleFramesRef.current.f1 = requestAnimationFrame(() => {
      prependSettleFramesRef.current.f2 = requestAnimationFrame(() => {
        prependSettlingRef.current = false;
      });
    });
  }, [cancelPrependSettle]);

  // A wheel/tap can arrive on the first painted preview, before Virtuoso
  // owns its rows. Remember that intent for this visit only. Prepending now
  // would skip the live reading anchor (`!opening`) and shift the preview.
  const pendingCapGestureRef = useRef<string | null>(null);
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
    if (opening && capTailSpacerActive) {
      pendingCapGestureRef.current = openingVisitKey;
      return;
    }
    pendingCapGestureRef.current = null;
    // Arm settle synchronously before firing `onNearTop` so a synchronous RAM
    // staged-page prepend cannot chain into a second load on the immediate scroll event.
    lastOlderRequestAtRef.current = performance.now();
    postPrependWaitForUpwardGestureRef.current = true;
    armPrependSettle();
    stableOnNearTop();
  });

  useLayoutEffect(() => {
    if (pendingCapGestureRef.current !== openingVisitKey || !capTailSpacerActive) {
      pendingCapGestureRef.current = null;
      return;
    }
    if (opening) return;
    const frame = requestAnimationFrame(() => {
      if (pendingCapGestureRef.current !== openingVisitKey) return;
      pendingCapGestureRef.current = null;
      requestOlderHistoryIfEligible();
    });
    return () => cancelAnimationFrame(frame);
  }, [capTailSpacerActive, opening, openingVisitKey, requestOlderHistoryIfEligible]);

  const cancelPendingTailPinRef = useRef<(() => void) | null>(null);
  const handleTimelineScrollGesture = useStableCallback(() => {
    jumpStartRef.current = null;
    jumpScrollTargetRef.current = null;
    timelineUserGestureRef.current = true;
    postPrependWaitForUpwardGestureRef.current = false;
    cancelAutoFillPin();
    cancelPendingTailPinRef.current?.();
    stableOnScrollGesture();
    if (timelineScrollRoot && timelineScrollRoot.scrollTop <= olderPrefetchThresholdPx) {
      requestOlderHistoryIfEligible();
    }
  });
  const handleTimelineScrollStart = useStableCallback(() => {
    clearPointerDownEditIntent(timelineScrollRef.current?.ownerDocument);
    if (settling && !capTailSpacerActive) handleOpeningSettled();
  });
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
  useEffect(() => {
    if (!SCROLLING_MOVES_NO_ROWS || !hasOlderMessages || !olderLoading || opening || !channel?.id || !timelineScrollRoot) {
      setIosOlderSkeletonChannelId(null);
      return;
    }
    const controller = new AbortController();
    const channelId = channel.id;
    void timelineScrollRest(timelineScrollRoot, controller.signal).then(() => {
      if (!controller.signal.aborted) setIosOlderSkeletonChannelId(channelId);
    });
    return () => {
      controller.abort();
    };
  }, [channel?.id, hasOlderMessages, olderLoading, opening, timelineScrollRoot]);
  const wasShowingOlderSkeleton =
    previousOlderSkeletonRef.current.channelId === channel?.id &&
    previousOlderSkeletonRef.current.visible;
  // Only mount the older-history skeleton when the scrollport strictly overflows
  // (`scrollHeight > clientHeight`): when content fits within the viewport, CSS
  // clamps `scrollHeight === clientHeight` (`maxScrollTop === 0`), so inserting
  // a top skeleton cannot be absorbed by `scrollTop` and shifts visible rows down.
  const canCompensateOlderSkeleton = Boolean(
    wasShowingOlderSkeleton ||
    (timelineScrollRoot && timelineScrollRoot.scrollHeight > timelineScrollRoot.clientHeight),
  );
  const showOlderSkeleton = Boolean(
    hasOlderMessages &&
    olderLoading &&
    !opening &&
    canCompensateOlderSkeleton &&
    (!SCROLLING_MOVES_NO_ROWS || iosOlderSkeletonChannelId === channel?.id),
  );
  const olderSkeletonChanged =
    previousOlderSkeletonRef.current.channelId === channel?.id &&
    previousOlderSkeletonRef.current.visible !== showOlderSkeleton;
  const willPrependAnchor =
    !opening && !holdingForViewportFill && !openingNeedsLocalExpansion && (prependedCount > 0 || nonTailStructureChanged);
  const unmountingOlderSkeletonHeightPx =
    olderSkeletonChanged && !showOlderSkeleton
      ? (olderSkeletonHostRef.current?.getBoundingClientRect().height ?? 0)
      : 0;
  if (willPrependAnchor) {
    readingAnchor.snapshot(rows);
  } else if (olderSkeletonChanged && !opening) {
    readingAnchor.snapshotHeaderShift(showOlderSkeleton);
  }
  const handleOlderSkeletonLayoutCommit = useStableCallback((visible: boolean) => {
    const applied = readingAnchor.applyHeaderShift(visible);
    if (applied !== 0 && timelineScrollRoot) {
      lastObservedTimelineScrollTopRef.current = timelineScrollRoot.scrollTop;
    }
  });
  useLayoutEffect(() => {
    previousTimelineRef.current = {
      channelId: channel?.id,
      itemIds: rows.map((m) => m.id),
      itemMemberKeys: rows.map(timelineRowMemberKeys),
    };
    previousOlderSkeletonRef.current = {
      channelId: channel?.id,
      visible: showOlderSkeleton,
    };
    if (prependedCount > 0) {
      // Hold near-top pagination until Virtuoso's 2-frame prepend `scrollBy` +
      // `recalcInProgress` settle completes so pre-shift `scrollTop` cannot chain
      // a runaway second page load. Stored in a ref so the synchronous
      // `setTimelineFirstItemIndex` re-render below never cancels the settle guard.
      postPrependWaitForUpwardGestureRef.current = true;
      armPrependSettle();
    }
    if (willPrependAnchor) {
      readingAnchor.apply(rows, {
        expectedHeaderShrinkPx: unmountingOlderSkeletonHeightPx,
        resolveRowId: resolveTimelineAnchorRowId,
        onMissingAnchor: (rowId, offset) => {
          const list = timelineVirtuosoRef.current;
          if (!list || !rowId.startsWith("message:")) return;
          const rawId = rowId.slice("message:".length);
          const index = rows.findIndex(
            (row) => messageAnchorId(row) === rowId || timelineRowMemberKeys(row).includes(rawId),
          );
          if (index < 0 || index >= listRows.length) return;
          const scrollRoot = timelineScrollRef.current;
          if (index === rows.length - 1 && scrollRoot && offset >= scrollRoot.clientHeight * 0.5) {
            list.scrollToIndex({ index, align: "end" });
            return;
          }
          list.scrollToIndex({ index, align: "start", offset: -Math.round(offset) });
        },
      });
    }
    if (nextTimelineFirstItemIndex !== timelineFirstItemIndex) setTimelineFirstItemIndex(nextTimelineFirstItemIndex);
  }, [
    armPrependSettle,
    channel?.id,
    nextTimelineFirstItemIndex,
    listRows.length,
    nonTailStructureChanged,
    opening,
    prependedCount,
    readingAnchor,
    resolveTimelineAnchorRowId,
    rows,
    showOlderSkeleton,
    timelineFirstItemIndex,
    timelineScrollRef,
    unmountingOlderSkeletonHeightPx,
    willPrependAnchor,
  ]);

  const hasTimelineRows = timeline.length > 0;
  // When an initial tail still folds/filters shorter than the viewport while
  // older history exists (e.g. live collapse after open), automatically fill
  // upward unless opening viewport fill already hit its bounded round cap.
  useEffect(() => {
    if (
      !hasOlderMessages ||
      loading ||
      olderLoading ||
      olderLoadFailed ||
      opening ||
      settling ||
      openingFillExhausted ||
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
        const effectiveContentHeight = timelineScrollRoot.scrollHeight;
        // A full screen already has a reading position. Leave the prefetched
        // page staged until a gesture instead of remeasuring a visible tail.
        if (effectiveContentHeight <= timelineScrollRoot.clientHeight + 1) {
          autoFillStateRef.current.count += 1;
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
    openingFillExhausted,
    rows.length,
    settling,
    stableOnNearTop,
    timeline.length,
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

  const reportRenderedRows = useStableCallback((items: readonly { data?: TimelineItem }[]) => {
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

  // Virtuoso reports only list items. The footer mounts independently, so
  // subscribe on its own commit and feed both surfaces to the same exposure
  // and invocation/page-edit scope calculation.
  const renderedList = useRef<readonly ListItem<TimelineItem>[]>([]);
  const visibleReplies = useRef<readonly { data: TimelineItem }[]>([]);
  const handleTimelineItemsRendered = useStableCallback((items: ListItem<TimelineItem>[]) => {
    renderedList.current = items;
    reportRenderedRows(visibleReplies.current.length ? [...items, ...visibleReplies.current] : items);
  });
  const observeEditorReplies = useCallback((host: HTMLDivElement | null) => {
    if (!host || !timelineScrollRoot) return;
    const byId = new Map(rowsAfterEditor.map((row) => [row.id, row]));
    const visible = new Set<TimelineItem>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const row = byId.get(entry.target.getAttribute(TIMELINE_ROW_ID_ATTRIBUTE) ?? "");
        if (!row) continue;
        if (entry.isIntersecting) visible.add(row);
        else visible.delete(row);
      }
      visibleReplies.current = Array.from(visible, (data) => ({ data }));
      reportRenderedRows([...renderedList.current, ...visibleReplies.current]);
    }, { root: timelineScrollRoot });
    for (const row of host.querySelectorAll(`[${TIMELINE_ROW_ID_ATTRIBUTE}]`)) observer.observe(row);
    return () => {
      observer.disconnect();
      visibleReplies.current = [];
    };
  }, [reportRenderedRows, rowsAfterEditor, timelineScrollRoot]);

  const launchedMentions = invocationQueryData?.launches;
  const emptyMentionIndexRef = useRef<MentionReadIndex | null>(null);
  const mentionIndexRef = useRef<MentionReadIndex | null>(null);
  const mentionIndex = useMemo(() => {
    if (
      !postPaintSecondaryQueriesEnabled
      && !precomputedBase.hasMentionReadStatuses
      && precomputedBase.restingInvocationScopeMessagesById.size === 0
      && (!launchedMentions || launchedMentions.length === 0)
    ) {
      return (emptyMentionIndexRef.current ??= buildMentionReadIndex([]));
    }
    const next = withInvocationMentionTargets(buildMentionReadIndex(channelMentionCandidates(channel, localContext, [], space)), launchedMentions ?? []);
    const held = mentionIndexRef.current;
    return (mentionIndexRef.current = held && sameValue(held, next) ? held : next);
  }, [
    channel,
    launchedMentions,
    localContext,
    postPaintSecondaryQueriesEnabled,
    precomputedBase.hasMentionReadStatuses,
    precomputedBase.restingInvocationScopeMessagesById.size,
    space,
  ]);
  const machineOfflineRef = useRef<ReadonlySet<string> | null>(null);
  const channelPresence = channel?.presence;
  const machineOfflineSubjectIds = useMemo(() => {
    const next = machineOfflineMentionSubjects({ presence: channelPresence });
    const held = machineOfflineRef.current;
    return (machineOfflineRef.current = held && sameValue(held, next) ? held : next);
  }, [channelPresence]);
  const memberReadSequences = catalogChannel?.memberReadSequences;
  const mentionReadScope = useMemo<MentionReadChannelScope>(() => ({
    index: mentionIndex,
    ...(memberReadSequences ? { memberReadSequences } : {}),
    ...(currentUserIdentityId ? { currentUserIdentityId } : {}),
    machineOfflineSubjectIds,
  }), [mentionIndex, memberReadSequences, currentUserIdentityId, machineOfflineSubjectIds]);
  const stopReceiptsReady = agentLaunchQuery.data !== undefined || agentLaunchQuery.isError;
  const heldInvocationMessagesRef = useRef<readonly TimelineItem[]>([]);
  const activeEditBlockId = activeLiveEdit?.blockId;
  const invocationScopeMessagesById = useMemo(() => {
    if (activeEditBlockId === undefined && focusedLiveBlockId === null) {
      return precomputedBase.restingInvocationScopeMessagesById;
    }
    const relevant = shareByKey(
      heldInvocationMessagesRef.current,
      timeline.filter(
        (item) =>
          /[@＠]/u.test(item.body)
          || (activeEditBlockId !== undefined && item.messageId === activeEditBlockId)
          || (focusedLiveBlockId !== null && item.messageId === focusedLiveBlockId),
      ),
      (item) => item.id,
    );
    heldInvocationMessagesRef.current = relevant;
    return new Map(relevant.map((item) => [item.messageId || item.id, item] as const));
  }, [activeEditBlockId, focusedLiveBlockId, precomputedBase.restingInvocationScopeMessagesById, timeline]);
  const channelBlockInvocationSource = useMemo<ChannelBlockInvocationSource>(() => ({
    resolveScope: ({ blockId, body, nonOperationalRanges, localLandedAt }) => {
      if (!blockId) {
        if (!localLandedAt) return null;
        return buildMentionReadMessageScope({
          displayBody: body, nonOperationalRanges,
          own: true,
          localLandedAt,
          launchStatusUnavailable: agentLaunchQuery.isError,
          onRetryLaunch: retryAgentLaunch,
          onRunCommand: onRunChannelCommand,
        });
      }
      const message = invocationScopeMessagesById.get(blockId);
      const messageKey = message ? (message.messageId || message.id) : blockId;
      return buildMentionReadMessageScope({
        displayBody: body, nonOperationalRanges,
        rawBody: message?.body ?? body,
        messageId: message?.messageId ?? blockId,
        own: message ? message.own : true,
        sentAt: message?.sentAt,
        editedAt: message?.editedAt,
        localLandedAt,
        sequence: message?.sequence,
        mentionReadStatuses: message?.mentionReadStatuses,
        commandNotices: message?.commandNotices,
        interruptedInstances: message?.interruptedInstances,
        reusedInstances: message?.reusedInstances,
        launches: agentLaunchesByMessage.get(messageKey) ?? NO_LAUNCHES,
        stops: stopsByMessage.get(messageKey) ?? NO_STOPS,
        stopReceiptsLoaded: message && isStopCommand(message) ? stopReceiptsReady : true,
        rejections: invocationRejectionsByMessage.get(messageKey) ?? NO_REJECTIONS,
        continuations: continuationsByMessage.get(messageKey) ?? NO_CONTINUATIONS,
        executions: messageTargetEvidence.get(messageKey)?.executions,
        launchStatusUnavailable: agentLaunchQuery.isError,
        onRetryLaunch: retryAgentLaunch,
        onLaunchAnyway: launchAnyway,
        onRunCommand: onRunChannelCommand,
      });
    },
  }), [
    invocationScopeMessagesById,
    agentLaunchesByMessage,
    stopsByMessage,
    stopReceiptsReady,
    invocationRejectionsByMessage,
    continuationsByMessage,
    messageTargetEvidence,
    agentLaunchQuery.isError,
    retryAgentLaunch,
    launchAnyway,
    onRunChannelCommand,
  ]);

  const pageReferenceScope = useMemo(() => {
    const spaceId = space?.id ?? channel?.spaceId;
    return spaceId && (token || provisional) ? { spaceId, token: token ?? "", onOpenPage, loadingMemoryTrail } : null;
  }, [space?.id, channel?.spaceId, token, provisional, onOpenPage, loadingMemoryTrail]);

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
    onDismissProblem: hasOnDismissProblem ? stableOnDismissProblem : undefined,
    onUnsentAction: stableOnUnsentAction, onOpenThread: stableOnOpenThread,
    onMentionSender: stableOnMentionSender, onRebornSender: stableOnRebornSender,
    onQuestionnaireAnswer: stableOnQuestionnaireAnswer, onOpenAgentTrace: stableOnOpenAgentTrace,
    onOpenHumanProfile: stableOnOpenHumanProfile, onOpenInternalAppLink: stableOnOpenInternalAppLink,
  }), [
    retryAgentLaunch, compactLayout, onHandleApprovalInSidePanel, hasOnMarkDone, stableOnMarkDone, currentUserIdentityId, token, mediaStore, isJoined,
    coEditBaselineCache,
    stableOnReact, stableOnEdit, stableOnRecall, hasOnDismissProblem, stableOnDismissProblem, stableOnUnsentAction, stableOnOpenThread,
    stableOnMentionSender, stableOnRebornSender, stableOnQuestionnaireAnswer, stableOnOpenAgentTrace,
    stableOnOpenHumanProfile, stableOnOpenInternalAppLink,
  ]);
  const documentHeader = useMemo(() => (
    <section data-timeline-rise-row="">
      {mobileHeaderSlot && <div className="md:hidden">{mobileHeaderSlot}</div>}
      <div className={cn(!compactLayout && !inPageMargin && TIMELINE_TOP_PADDING_CLASS_NAME, !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME)}>
      {error && (
        <ErrorSlip
          className="mx-[var(--mobile-content-inset,1.75rem)] mb-3 md:mx-[var(--app-doc-inset,1.25rem)]"
          message={error}
          onRetry={olderLoadFailed && hasOlderMessages ? () => {
            timelineUserGestureRef.current = true;
            stableOnNearTop();
          } : undefined}
          retryLabel="Retry"
          onDismiss={onDismissError}
        />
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
      <OlderMessagesSkeletonSlot
        visible={showOlderSkeleton}
        compactLayout={compactLayout}
        inPageMargin={inPageMargin}
        hostRef={olderSkeletonHostRef}
        onLayoutCommit={handleOlderSkeletonLayoutCommit}
      />
      {capTailSpacerActive && (
        <div
          aria-hidden="true"
          data-testid="timeline-cap-tail-spacer"
          style={{ height: `${storedCapTailSpacerPx}px` }}
        />
      )}
    </section>
  ), [mobileHeaderSlot, compactLayout, inPageMargin, error, onDismissError, olderLoadFailed, hasOlderMessages, showOlderSkeleton, handleOlderSkeletonLayoutCommit, stableOnNearTop, threadRootMessage, threadRootChannel, sharedRowProps, documentHeaderSlot, channel, linkedMemoryAssignment.headerEntries, isJoined, capTailSpacerActive, storedCapTailSpacerPx]);
  const timelineHeader = leadingSuppressedTail ? null : documentHeader;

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
      const instance = cursorInstancesById.get(actor.actorId);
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
  // Presence may arrive while the opening rows still own the viewport.
  // Measure once the virtual list takes over, even if no new frame or scroll follows.
  const cursorPartition = useWorkingCursorViewportPartition(
    opening ? null : timelineScrollRoot,
    rows,
    effectiveWorkingCursors,
    { channelId: channel?.id ?? null, excludeUserId: viewerUserId, hasOlderMessages, blockAliases: filteredBlockAliases },
  );
  const recentOffscreenUpdates = useRecentOffscreenUpdates({
    channelId: channel?.id,
    opening,
    scrollRoot: timelineScrollRoot,
    rows,
    blockAliases: filteredBlockAliases,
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
      resolveActor: resolveOffscreenActor,
    }),
    [
      cursorPartition.above,
      cursorPartition.anchorXByActor,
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
      resolveActor: resolveOffscreenActor,
    }),
    [
      cursorPartition.below,
      cursorPartition.anchorXByActor,
      recentOffscreenUpdates,
      viewerUserId,
      workingCursorColors,
      resolveOffscreenActor,
    ],
  );

  const inspectedMobileActorKey = mobileCursorRailEnabled && openCursorPopover
    ? (openCursorPopover.mobileAnchor?.actorKey ?? `agent:${openCursorPopover.details.instanceId}`)
    : null;
  useMobileInspectedCaretHighlight(mobileCursorRailEnabled ? timelineScrollRoot : null, inspectedMobileActorKey);

  const mobileCaretSignature = useMemo(
    () => buildTimelineMobileCaretSignature({
      enabled: mobileCursorRailEnabled,
      agentCursorsByBlock,
      tailAgentCursors,
      commentCursorsByThread,
      humanCursorsByBlock,
      liveBlockDrafts,
    }),
    [agentCursorsByBlock, commentCursorsByThread, humanCursorsByBlock, liveBlockDrafts, mobileCursorRailEnabled, tailAgentCursors],
  );

  const mobileCaretPositions = useMobileCaretPositions(
    opening ? null : timelineScrollRoot,
    mobileCursorRailEnabled,
    mobileCaretSignature,
  );

  const mobileCursorRailItems = useMemo<readonly MobileCursorRailItem[]>(
    () => buildTimelineMobileCursorRailItems({
      enabled: mobileCursorRailEnabled,
      viewerUserId,
      aboveOffscreenItems,
      belowOffscreenItems,
      agentCursorsByBlock,
      tailAgentCursors,
      commentCursorsByThread,
      humanCursorsByBlock,
      liveBlockDrafts,
      mobileCaretPositions,
      workingCursorColors,
      cursorDirectory,
      localCrdtUserColor,
      resolveOffscreenActor,
      resolveRemoteDraftPresentation,
    }),
    [
      aboveOffscreenItems,
      agentCursorsByBlock,
      belowOffscreenItems,
      commentCursorsByThread,
      cursorDirectory,
      humanCursorsByBlock,
      liveBlockDrafts,
      localCrdtUserColor,
      mobileCaretPositions,
      mobileCursorRailEnabled,
      resolveOffscreenActor,
      resolveRemoteDraftPresentation,
      tailAgentCursors,
      viewerUserId,
      workingCursorColors,
    ],
  );

  const handleMobileRailJump = useCallback(
    (item: MobileCursorRailItem) => {
      closeCursorPopover();
      if (item.blockId) stableOnJumpToMessage(item.blockId, undefined, item.actorKey);
    },
    [closeCursorPopover, stableOnJumpToMessage],
  );

  const handleMobileRailInspect = useCallback(
    (item: MobileCursorRailItem, event: ReactMouseEvent<HTMLButtonElement>) => {
      if (inspectedMobileActorKey === item.actorKey) {
        closeCursorPopover();
        return;
      }
      if (item.actorKind === "user") {
        setOpenCursorPopover(buildMobileHumanCursorPopover(item, event.currentTarget.getBoundingClientRect()));
        return;
      }
      const anchor = buildMobileRailAnchorPoint(event.currentTarget.getBoundingClientRect(), item.actorKey);
      const instance = cursorInstancesById.get(item.actorId);
      const persistedMeta = persistedWorkByInstance.get(item.actorId);
      setOpenCursorPopover({
        ...anchor,
        details: {
          actorKind: "agent",
          instanceId: item.actorId,
          name: item.name,
          face: item.face,
          color: item.waitingOnViewer ? "#b45309" : item.color,
          status: instance?.status,
          statusText: item.statusText,
          machine: instance?.hostname || instance?.machineId,
          model: instance?.model,
          effort: instance?.effort,
          gitBranch: instance?.gitBranch,
          goal: instance?.goal?.objective,
          ...(persistedMeta?.activity ? { persistedWork: persistedMeta.activity } : {}),
          ...(persistedMeta?.messageId ? { workMessageId: persistedMeta.messageId } : {}),
        },
      });
    },
    [
      closeCursorPopover,
      cursorInstancesById,
      inspectedMobileActorKey,
      persistedWorkByInstance,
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
  const resolveTimelineRowCursors = useCallback((
    message: TimelineItem,
    options?: { readonly insideFold?: boolean },
  ) => {
    const {
      messageKey,
      agentCursors: blockAgentSlots,
      humanRecords: blockHumanRecords,
    } = selectProjectedRowCursors(
      { agentCursorsByBlock, humanCursorsByBlock, hostRowIdByBlockKey },
      message,
      options,
    );
    const hasAnyCursor = Boolean((blockAgentSlots && blockAgentSlots.length > 0) || (blockHumanRecords && blockHumanRecords.length > 0));
    if (!hasAnyCursor) {
      if (!options?.insideFold) {
        cursorAssignmentCacheRef.current.delete(message.id);
      }
      return { messageKey, cursorAssignment: undefined, blockSelections: undefined };
    }
    const cached = cursorAssignmentCacheRef.current.get(message.id);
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
    cursorAssignmentCacheRef.current.set(message.id, {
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
  }, [agentCursorsByBlock, cursorDirectory, hostRowIdByBlockKey, humanCursorsByBlock, resolveCursorActorName, viewerUserId, workingCursorColors]);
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

  // A merge moves unselected text between two blocks. The local operations
  // publish together. Only proof that the destination holds the moved text
  // allows its source to be removed on the server.
  const saveMergedText = useStableCallback((target: TimelineItem, body: string, baseBody: string) =>
    Promise.resolve(stableOnEdit(target, body, { baseBody }))
      .then(receipt => Boolean(receipt && receipt.blockId === target.messageId && receipt.body === body), () => false));

  const removeMergedSource = useStableCallback((source: TimelineItem, afterMerge?: Promise<boolean>) => {
    if (hasUnplacedAttachments(source.body, source.attachments?.length ?? 0)) {
      void Promise.resolve(stableOnEdit(source, "", { baseBody: source.body, afterMerge })).catch(() => undefined);
    } else {
      stableOnRecall(source, { expectedEntityVersion: source.entityVersion, afterMerge });
    }
  });

  // A bound insert is hidden from rendered rows but is still in the timeline.
  // Resolve its actual predecessor, even if another message arrived meanwhile.
  const mergeSavedInsert = useStableCallback((blockId: string, body: string): boolean => {
    const source = timelineRef.current.find((item) => item.messageId === blockId);
    if (!source?.own || source.recalledAt || source.attachments?.length || source.body !== body) return false;
    const previous = findAdjacentCoEditableRow(timelineRef.current, blockId, "up", isRowStreaming);
    if (!previous?.messageId || !channelId) return false;
    const { merged, joinOffset } = computeMergedBlockBody(previous.body, body);
    crdtSessionPool.evict(channelId, previous.messageId);
    crdtSessionPool.evict(channelId, blockId);
    // Keep the saved source on a refusal or a conflicting edit. The shell
    // reports write failures and the original row reappears on release.
    void saveMergedText(previous, merged, previous.body).then(saved => {
      if (saved) removeMergedSource(source);
    });
    focusSubmittedEdit(previous.messageId, joinOffset, merged);
    return true;
  });

  const handleMergeBlockWithPrevious = useStableCallback((message: TimelineItem, currentBody: string): boolean => {
    if (!message.messageId || (!message.own && !isCoEditableFlowRow(message, isRowStreaming))) return false;
    if (message.recalledAt) return false;
    const prev = findAdjacentCoEditableRow(rows, message.messageId, "up", isRowStreaming);
    if (!prev?.messageId) {
      if (currentBody.trim().length > 0) return false;
      if (channel?.id) crdtSessionPool.evict(channel.id, message.messageId);
      closeLiveEditBlock(message.messageId);
      stableOnRecall(message);
      return true;
    }
    const hasCurrentText = currentBody.trim().length > 0;
    const { merged, joinOffset } = computeMergedBlockBody(prev.body, currentBody);
    if (channel?.id) {
      if (hasCurrentText) crdtSessionPool.evict(channel.id, prev.messageId);
      crdtSessionPool.evict(channel.id, message.messageId);
    }
    removeMergedSource(message, hasCurrentText ? saveMergedText(prev, merged, prev.body) : undefined);
    if (hasCurrentText) {
      focusSubmittedEdit(prev.messageId, joinOffset, merged);
    } else {
      openLiveEditBlock(prev.messageId, { kind: "end" });
    }
    return true;
  });
  const handleMergeBlockWithNext = useStableCallback((message: TimelineItem, currentBody: string): boolean => {
    if (!message.messageId) return false;
    const next = findAdjacentCoEditableRow(rows, message.messageId, "down", isRowStreaming);
    if (!next?.messageId || next.recalledAt || (!next.own && !isCoEditableFlowRow(next, isRowStreaming))) return false;
    const hasNextText = next.body.trim().length > 0;
    const { merged, joinOffset } = computeMergedBlockBody(currentBody, next.body);
    if (channel?.id) {
      if (hasNextText) crdtSessionPool.evict(channel.id, message.messageId);
      crdtSessionPool.evict(channel.id, next.messageId);
    }
    removeMergedSource(next, hasNextText ? saveMergedText(message, merged, message.body) : undefined);
    if (hasNextText) {
      focusSubmittedEdit(message.messageId, joinOffset, merged);
    } else {
      openLiveEditBlock(message.messageId, { kind: "end" });
    }
    return true;
  });
  const handleNavigateAdjacentBlock = useStableCallback((message: TimelineItem, direction: "up" | "down", goalX: number): boolean => {
    if (!message.messageId) return false;
    const target = findAdjacentCoEditableRow(rows, message.messageId, direction, isRowStreaming);
    if (!target?.messageId) {
      if (direction === "down" && hasEditorAtEnd && onFocusTailComposer) {
        closeLiveEditBlock(message.messageId);
        onFocusTailComposer();
        return true;
      }
      return false;
    }
    openLiveEditBlock(target.messageId, { kind: "edge", edge: direction === "up" ? "bottom" : "top", goalX });
    return true;
  });

  const { flowAllSelected, selectAllFlow: selectCurrentFlow } = useFlowAllSelection(rows, channel?.id, () => {
    setActiveLiveEdit(null);
    setFocusedLiveBlockId(null);
    setActiveLiveInsert(null);
  });

  // All mounted blocks share this key binding. Read the latest rows on
  // Mod-A without sending a new handler through the whole list on arrival.
  const selectAllFlow = useStableCallback(selectCurrentFlow);

  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const hasThreadRootMessage = Boolean(threadRootMessage);
  const waitingMessageId = channelWaitingMessageId(catalogChannel);

  const buildRowTrackingProps = useCallback((message: TimelineItem, arrivedFresh: boolean) => ({
    [TIMELINE_ROW_ID_ATTRIBUTE]: message.id,
    ref: handleTimelineRowMount,
    "data-timeline-rise-row": arrivedFresh ? "sent" : "",
    "data-exposure-channel": message.channelId ?? channelId,
    "data-exposure-sequence": typeof message.sequence === "number" && Number.isFinite(message.sequence) && message.sequence > 0 ? message.sequence : undefined,
  }), [channelId, handleTimelineRowMount]);

  const isRowJumpHighlighted = useCallback((message: TimelineItem): boolean => Boolean(
    highlightMessageId
      && (message.messageId === highlightMessageId
        || message.connectorResults?.some((r) => r.messageId === highlightMessageId)
        || message.problem && message.folded?.some((n) => n.messageId === highlightMessageId)
        || message.foldedStalledNotices?.some((n) => n.messageId === highlightMessageId)
        || message.ownedNornCards?.some((card) => card.messageId === highlightMessageId)
        || message.ownedGitHubSlips?.some((slip) => (
          slip.kind === "workflow_run"
            ? slip.item.messageId === highlightMessageId
            : slip.items.some((item) => item.messageId === highlightMessageId)
        ))
        || message.attachedWorkTraces?.some((trace) => trace.messageId === highlightMessageId)
        || message.attachedConnectorTraces?.some((trace) =>
          trace.messageId === highlightMessageId
          || trace.connectorResults?.some((receipt) => receipt.messageId === highlightMessageId))
        || Boolean(message.messageId && filteredBlockAliases.get(highlightMessageId) === message.messageId)),
  ), [filteredBlockAliases, highlightMessageId]);

  const renderMemoizedLeafRow = useCallback((rowProps: TimelineVirtualRowProps): ReactNode => {
    const {
      index: _index,
      message,
      messageKey,
      isWorkRow,
      attachedWorkRow,
      arrivedFresh,
      waitsOnReader,
      isWriteTarget,
      isJumpHighlighted,
      isLiveEditingRow,
      isFocusedLiveRow,
      isInsertingAtBlock,
      isFlowSelectedRow,
      turnContinued,
      openReductionAnchors,
      renderCommentSlot,
      cursorAssignment,
      blockSelections,
      remoteEditDraft,
      remoteInsertsAfter,
      memoryEmbeds,
      linkedMemory,
      pageEdits,
      prReviewStatesForRow,
      stalledSettled,
      stalledCanStop,
      stalledAddress,
      insideFold = false,
      blockFoldExpanded = false,
      renderConnectorGroup,
    } = rowProps;
    const hasWorkingCursor = cursorAssignment?.hasWorkingCursor ?? false;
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
    const readingRecord = cursorAssignment?.readingRecord;
    const readingFocus: ReadingFocusDescriptor | undefined = readingRecord
      ? (() => {
          const explicitSelection = extractWorkingPresenceSelection(readingRecord);
          const actorName = cursorDirectory.names.get(`${readingRecord.actor.kind}:${readingRecord.actor.id}`)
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
    const hasInsetLine = isWriteTarget;
    const rowTrackingProps = buildRowTrackingProps(message, arrivedFresh);
    const isCoEditableRow = Boolean(
      isJoined
      && !isHumanReadOnlyBlock(message)
      && !inPageMargin
      && !insideFold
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
      && !(mayStartCommand(message.body) && parseGoalCommandStatement(message.body)),
    );
    const remoteEditPresentation = remoteEditDraft ? resolveRemoteDraftPresentation(remoteEditDraft) : undefined;
    const stalledNoticeState = stalledSettled !== undefined && stalledCanStop !== undefined
      ? { settled: stalledSettled, canStop: stalledCanStop, ...(stalledAddress ? { resolvedAddress: stalledAddress } : {}) }
      : undefined;
    const needsRowWrapperCn = Boolean(
      isJumpHighlighted || isFlowSelectedRow || message.connectorResults?.length || hasInsetLine || hasWorkingCursor,
    );
    const rowOuterClassName = needsRowWrapperCn
      ? cn(
          !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
          isJumpHighlighted && MESSAGE_JUMP_HIGHLIGHT_CLASS_NAME,
          isFlowSelectedRow && "rounded-md bg-primary/10",
          (Boolean(message.connectorResults?.length) || hasInsetLine || hasWorkingCursor) && "relative",
          hasWorkingCursor && "group/cursor",
        )
      : (!compactLayout && !inPageMargin ? DOCUMENT_COLUMN_CLASS_NAME : undefined);
    const messageRowElement = (
        <MessageRow
          {...sharedRowProps}
          message={message}
          channel={rowChannel}
          agentLaunches={agentLaunchesByMessage.get(messageKey) ?? NO_LAUNCHES}
          pageEdits={pageEdits}
          memoryEmbeds={memoryEmbeds}
          linkedMemory={linkedMemory}
          agentStops={stopsByMessage.get(messageKey) ?? NO_STOPS}
          stopReceiptsLoaded={mayStartCommand(message.body) && isStopCommand(message) ? stopReceiptsReady : true}
          invocationRejections={invocationRejectionsByMessage.get(messageKey) ?? NO_REJECTIONS}
          continuationInvocations={continuationsByMessage.get(messageKey) ?? NO_CONTINUATIONS}
          messageTargetEvidence={messageTargetEvidence.get(messageKey)}
          invocationTargets={invocationTargetsByMessage.get(messageKey)}
          launchStatusUnavailable={agentLaunchQuery.isError}
          onLaunchAnyway={launchAnyway} onRunCommand={onRunChannelCommand}
          onResendRefusedSummon={resendRefusedSummon} ownsRefusedSummon={ownsRefusedSummon}
          initiallyExpanded={isThread && _index < (hasThreadRootMessage ? 1 : 2)}
          foldsDiscussionHead={inPageMargin}
          inPageMargin={inPageMargin}
          onWriteAtBlock={unifiedDocumentFlow && message.messageId ? stableOnWriteAtBlock : undefined}
          onRerunCommand={unifiedDocumentFlow && message.messageId && mayStartCommand(message.body) && isReplCommandBlock(message.body) ? stableOnRerunCommand : undefined}
          isWriteTarget={isWriteTarget}
          isJumpHighlighted={isJumpHighlighted}
          waitsOnReader={waitsOnReader}
          attachedWorkRow={attachedWorkRow}
          hideAuthorGutter={insideFold}
          collaborativeSelections={blockSelections && blockSelections.length > 0 ? blockSelections : undefined}
          coEditEditorColor={coEditEditorColor}
          onQuickCommentBlock={canCommentOnRow ? handleQuickCommentBlock : undefined}
          openReductionAnchors={openReductionAnchors}
          renderInlineCommentSlot={renderCommentSlot}
          onStartInlineComment={startInlineComment}
          readingFocus={readingFocus}
          onCursorFlagClick={handleCursorFlagClick}
          onJumpToMessage={stableOnJumpToMessage}
          turnContinued={turnContinued}
          stalledNoticeState={stalledNoticeState}
          prReviewStates={prReviewStatesForRow}
          renderConnectorGroup={renderConnectorGroup}
          blockFoldExpanded={blockFoldExpanded}
          onToggleBlockFold={toggleAutoFoldGroup}
          liveEditActive={isLiveEditingRow}
          liveEditFocused={isFocusedLiveRow}
          liveEditCaret={isLiveEditingRow ? activeLiveEdit?.caret : undefined}
          liveEditInitialBody={isLiveEditingRow ? activeLiveEdit?.initialBodyOverride : undefined}
          liveEditBaselineBody={isLiveEditingRow ? activeLiveEdit?.initialBaselineBody : undefined}
          liveEditInitialFiles={isLiveEditingRow ? activeLiveEdit?.initialFiles : undefined}
          liveEditSeed={isLiveEditingRow ? (activeLiveEdit?.seed ?? 0) : 0}
          liveEditCrdtConfig={liveEditCrdtConfig}
          remoteEditDraft={remoteEditDraft && remoteEditPresentation ? { draft: remoteEditDraft, ...remoteEditPresentation } : undefined}
          onRequestLiveEdit={openLiveEditBlock}
          onPrewarmLiveEdit={prewarmBlockCrdt}
          onCancelLiveEdit={closeLiveEditBlock}
          onLiveFocusChange={handleLiveBlockFocusChange}
          onMergeBlockWithPrevious={message.messageId && !inPageMargin ? handleMergeBlockWithPrevious : undefined}
          onMergeBlockWithNext={message.messageId && !inPageMargin ? handleMergeBlockWithNext : undefined}
          onSelectAllFlowDocument={!inPageMargin ? selectAllFlow : undefined}
          onNavigateAdjacentBlock={message.messageId && !inPageMargin ? handleNavigateAdjacentBlock : undefined}
          reborningSender={reborningSenderKeys.size > 0
            && [message.senderInstanceId, message.senderMention, message.messageId, message.author].some((k) => Boolean(k) && reborningSenderKeys.has(k!))}
        />
    );
    return (
      <div key={message.id} className="flow-root">
      <div
        id={messageAnchorId(message)}
        {...rowTrackingProps}
        data-working-cursor-active={hasWorkingCursor ? "true" : undefined}
        data-mobile-write-target={isWriteTarget ? "true" : undefined}
        data-flow-all-selected={isFlowSelectedRow ? "true" : undefined}
        className={rowOuterClassName}
      >
        {isWriteTarget && (
          <span
            aria-hidden="true"
            data-write-target-line=""
            className="pointer-events-none absolute inset-y-1.5 left-[calc(var(--mobile-content-inset,1.75rem)-0.75rem)] z-10 w-[2.5px] rounded-full bg-[oklch(0.48_0.11_66)] md:left-[calc(var(--app-doc-inset,1.25rem)-0.75rem)]"
          />
        )}
        {message.connectorResults?.map((receipt) => (
          <span key={receipt.id} id={messageAnchorId(receipt)} aria-hidden="true" className="pointer-events-none absolute inset-0" />
        ))}
        {(message.problem ? message.folded : message.foldedStalledNotices)?.filter((entry) => entry.messageId && entry.messageId !== message.messageId).map((entry) => (
          <span key={entry.id} id={messageAnchorId(entry)} aria-hidden="true" className="pointer-events-none absolute inset-0" />
        ))}
        <RowCursorContext.Provider value={cursorAssignment}>{messageRowElement}</RowCursorContext.Provider>
        {isInsertingAtBlock && activeLiveInsert && message.messageId && (
          <div
            data-live-insert-slot={message.messageId}
            data-document-placement={activeLiveInsert.placement}
            className={cn(compactLayout ? "px-5" : MESSAGE_ROW_CLASS_NAME, DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME)}
          >
            <div data-cursor-bounds="prose" className={MESSAGE_COLUMN_CLASS_NAME}>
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
                onStartComment={startInlineComment}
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
                  resolveBoundTimelineItem(timelineRef.current, blockId, activeLiveInsert.anchorChannelId, currentUserIdentityId),
                  body,
                  buildBoundEditOptions(meta),
                )}
                onDeleteBoundBlock={(blockId) => {
                  inlineInsertOwner.release(blockId);
                  closeLiveInsert();
                  stableOnRecall(
                    resolveBoundTimelineItem(timelineRef.current, blockId, activeLiveInsert.anchorChannelId, currentUserIdentityId),
                  );
                }}
                onReleaseBoundBlock={(blockId) => inlineInsertOwner.release(blockId || undefined)}
                onCancel={closeLiveInsert}
                onMergeWithPrevious={(currentBody, boundBlockId): boolean => {
                  if (boundBlockId) {
                    if (!mergeSavedInsert(boundBlockId, currentBody)) return false;
                    closeLiveInsert();
                    return true;
                  }
                  const target = isCoEditableRow && !isRowStreaming(message)
                    ? message
                    : findAdjacentCoEditableRow(rowsRef.current, message.messageId!, "up", isRowStreaming);
                  if (!target?.messageId) return false;
                  closeLiveInsert();
                  if (currentBody.trim().length > 0) {
                    const { merged, joinOffset } = computeMergedBlockBody(target.body, currentBody);
                    if (channelId) crdtSessionPool.evict(channelId, target.messageId);
                    void stableOnEdit(target, merged, { baseBody: target.body });
                    focusSubmittedEdit(target.messageId, joinOffset, merged);
                  } else {
                    openLiveEditBlock(target.messageId, { kind: "end" });
                  }
                  return true;
                }}
                onSelectAllDocument={!inPageMargin ? selectAllFlow : undefined}
                onNavigateAdjacent={(direction, goalX): boolean => {
                  const target = direction === "up"
                    ? (isCoEditableRow && !isRowStreaming(message)
                        ? message
                        : findAdjacentCoEditableRow(rowsRef.current, message.messageId!, "up", isRowStreaming))
                    : findAdjacentCoEditableRow(rowsRef.current, message.messageId!, "down", isRowStreaming);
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
  }, [
    activeLiveEdit,
    activeLiveInsert,
    agentLaunchQuery.isError,
    agentLaunchesByMessage,
    buildRowTrackingProps,
    canCommentOnRow,
    channelId,
    closeLiveEditBlock,
    closeLiveInsert,
    commitActiveInsert,
    compactLayout,
    continuationsByMessage,
    crdtSessionPool,
    currentUserIdentityId,
    cursorDirectory.names,
    handleCursorFlagClick,
    handleLiveBlockFocusChange,
    handleMergeBlockWithNext,
    handleMergeBlockWithPrevious,
    mergeSavedInsert,
    handleNavigateAdjacentBlock,
    handleQuickCommentBlock,
    startInlineComment,
    hasThreadRootMessage,
    inPageMargin,
    inlineInsertOwner,
    invocationRejectionsByMessage,
    invocationTargetsByMessage,
    isJoined,
    isRowStreaming,
    isThread,
    launchAnyway,
    liveEditCrdtConfig,
    localCrdtUserColor,
    messageTargetEvidence,
    onRunChannelCommand,
    focusSubmittedEdit,
    openLiveEditBlock,
    ownsRefusedSummon,
    prewarmBlockCrdt,
    reborningSenderKeys,
    resendRefusedSummon,
    resolveRemoteDraftPresentation,
    rowChannel,
    selectAllFlow,
    sharedRowProps,
    stableOnEdit,
    stableOnJumpToMessage,
    stableOnRecall,
    stableOnRerunCommand,
    stableOnWriteAtBlock,
    stopReceiptsReady,
    stopsByMessage,
    toggleAutoFoldGroup,
    unifiedDocumentFlow,
    workingCursorColors,
  ]);

  const buildLeafVirtualRowProps = useCallback((
    _index: number,
    message: TimelineItem,
    insideFold: boolean,
    renderConnectorGroup?: MountedMessageRowProps["renderConnectorGroup"],
  ): TimelineVirtualRowProps => {
    const { messageKey, cursorAssignment, blockSelections } = resolveTimelineRowCursors(message, { insideFold });
    const rowCommentThreads = message.messageId ? inlineComments.threadsByTarget.get(message.messageId) : undefined;
    const { openReductionAnchors } = resolveRowCommentState(message.messageId, rowCommentThreads);
    const rowCommentKey = inlineComments.threadById.size > 0 ? commentItemIdentity(message) : undefined;
    const isOrphanCommentRow = Boolean(rowCommentKey && inlineComments.threadById.has(rowCommentKey));
    const rowActivity = message.recalledAt
      || (!message.metadata && message.senderKind === "user" && !message.attachedWorkTraces?.length && !message.foldedWorkTraces?.length)
      ? undefined
      : timelineItemActivity(message);
    const isWorkRow = rowActivity?.kind === "work";
    const listIndex = _index - nextTimelineFirstItemIndex;
    const prevRow = !insideFold && listIndex > 0 ? rows[listIndex - 1] : undefined;
    const attachedWorkRow = Boolean(
      isWorkRow
      && prevRow
      && !prevRow.autoFold
      && (
        (message.senderInstanceId && prevRow.senderInstanceId === message.senderInstanceId)
        || (message.author && prevRow.author === message.author)
      ),
    );
    const arrivedFresh = !message.writing && arrivedAt.size > 0 && Date.now() - (arrivedAt.get(message.id) ?? 0) < TIMELINE_ARRIVAL_FRESH_MS;
    const waitsOnReader = Boolean(message.messageId && message.messageId === waitingMessageId);
    const isWriteTarget = Boolean(
      writeTargetMessageId && (message.messageId === writeTargetMessageId || message.id === writeTargetMessageId),
    );
    const isJumpHighlighted = isRowJumpHighlighted(message);
    const isLiveEditingRow = Boolean(message.messageId && activeLiveEdit?.blockId === message.messageId);
    const isFocusedLiveRow = Boolean(message.messageId && focusedLiveBlockId === message.messageId);
    const isInsertingAtBlock = Boolean(message.messageId && activeLiveInsert && liveInsertVisualAnchorId === message.messageId);
    const isFlowSelectedRow = flowAllSelected && isCoEditableFlowRow(message);
    const turnContinued = continuedTurnFailures.has(message.id);
    const remoteEditDraft = message.messageId
      ? remoteEditDraftForBlock(liveBlockDrafts, message.messageId, viewerUserId)
      : undefined;
    const remoteInsertsAfter = message.messageId ? remoteInsertDraftsMap.get(message.messageId) : undefined;
    const stalledInfo = stalledTurnNoticeInfoOf(message.metadata);
    let stalledSettled: boolean | undefined;
    let stalledCanStop: boolean | undefined;
    let stalledAddress: string | undefined;
    if (stalledInfo) {
      const liveMatch = stalledInfo.instanceId ? liveInstanceById.get(stalledInfo.instanceId) : undefined;
      const isLiveStalled = Boolean(stalledInfo.instanceId && stalledInstanceIds.has(stalledInfo.instanceId));
      stalledSettled = turnContinued
        || (rosterKnown && (stalledInfo.instanceId ? !isLiveStalled : stalledInstanceIds.size === 0));
      stalledCanStop = Boolean(liveMatch);
      stalledAddress = stalledInfo.address
        ?? (liveMatch ? `@${liveMatch.agentName}${liveMatch.channelInstanceId ? `:${liveMatch.channelInstanceId}` : ""}` : undefined);
    }
    return {
      index: _index,
      message,
      messageKey,
      isWorkRow,
      attachedWorkRow,
      arrivedFresh,
      waitsOnReader,
      isWriteTarget,
      isJumpHighlighted,
      isLiveEditingRow,
      isFocusedLiveRow,
      isInsertingAtBlock,
      isFlowSelectedRow,
      turnContinued,
      openReductionAnchors,
      renderCommentSlot: openReductionAnchors || isOrphanCommentRow ? renderInlineCommentSlot : undefined,
      cursorAssignment,
      blockSelections,
      remoteEditDraft,
      remoteInsertsAfter,
      memoryEmbeds: inlineMemoryEmbedsByMessage.get(messageKey),
      linkedMemory: linkedMemoryAssignment.byMessageId.get(messageKey),
      pageEdits: pageEditsByMessage.get(messageKey),
      prReviewStatesForRow: (message.githubSlip || message.ownedGitHubSlips?.length) ? prReviewStates : undefined,
      stalledSettled,
      stalledCanStop,
      stalledAddress,
      insideFold,
      blockFoldExpanded: Boolean(message.messageId && expandedAutoFoldIds.has(blockFoldGroupId(message.messageId))),
      renderConnectorGroup,
      renderRow: renderMemoizedLeafRow,
    };
  }, [
    activeLiveEdit?.blockId,
    activeLiveInsert,
    arrivedAt,
    continuedTurnFailures,
    expandedAutoFoldIds,
    flowAllSelected,
    focusedLiveBlockId,
    inlineComments.threadById,
    inlineComments.threadsByTarget,
    inlineMemoryEmbedsByMessage,
    isRowJumpHighlighted,
    linkedMemoryAssignment.byMessageId,
    liveBlockDrafts,
    liveInsertVisualAnchorId,
    liveInstanceById,
    nextTimelineFirstItemIndex,
    pageEditsByMessage,
    prReviewStates,
    remoteInsertDraftsMap,
    renderInlineCommentSlot,
    renderMemoizedLeafRow,
    resolveRowCommentState,
    resolveTimelineRowCursors,
    rosterKnown,
    rows,
    stalledInstanceIds,
    viewerUserId,
    waitingMessageId,
    writeTargetMessageId,
  ]);

  const renderLeafTimelineRow = useCallback((
    _index: number,
    message: TimelineItem,
    options?: { readonly insideFold?: boolean },
  ) => {
    if (message.connectorCalls?.length) {
      const { messageKey, cursorAssignment } = resolveTimelineRowCursors(message, options);
      const hasWorkingCursor = cursorAssignment?.hasWorkingCursor ?? false;
      const arrivedFresh = !message.writing && arrivedAt.size > 0 && Date.now() - (arrivedAt.get(message.id) ?? 0) < TIMELINE_ARRIVAL_FRESH_MS;
      const rowTrackingProps = buildRowTrackingProps(message, arrivedFresh);
      const groupCalls = message.connectorCalls;
      const groupExpanded = expandedAutoFoldIds.has(message.id);
      const groupJumpHighlighted = Boolean(
        highlightMessageId && groupCalls.some((call) =>
          call.messageId === highlightMessageId
          || call.connectorResults?.some((receipt) => receipt.messageId === highlightMessageId)),
      );
      const groupAttachedCursors = collectBlockAttachedCursors(
        cursorAssignment?.primaryWorkingCursor,
        cursorAssignment?.extraActiveCursors,
        cursorAssignment?.parkedCursors,
      );
      return (
        <div
          key={stableTimelineItemKey(message)}
          id={!options?.insideFold ? messageAnchorId(message) : undefined}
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
                  ? (compactLayout ? "pl-3 pr-5" : "pl-3 pr-[var(--mobile-content-inset,1.75rem)] md:pr-[var(--app-doc-inset,1.25rem)]")
                  : (compactLayout ? "px-5" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]"),
                "pb-0.5",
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
    const connectorGroupRenderer: MountedMessageRowProps["renderConnectorGroup"] = message.ownedConnectorGroups?.length
      ? (group) => {
          const groupCalls = group.connectorCalls ?? [group];
          const groupExpanded = expandedAutoFoldIds.has(group.id);
          const groupJumpHighlighted = Boolean(
            highlightMessageId && groupCalls.some((call) =>
              call.messageId === highlightMessageId
              || call.connectorResults?.some((receipt) => receipt.messageId === highlightMessageId)),
          );
          return (
            <ConnectorCallsFoldRow
              message={group}
              calls={groupCalls}
              expanded={groupExpanded}
              compactLayout={compactLayout}
              inPageMargin={inPageMargin}
              insideFold
              isJumpHighlighted={groupJumpHighlighted}
              onToggle={toggleAutoFoldGroup}
              renderItem={(child) => renderLeafTimelineRow(_index, { ...child, continuation: true }, { insideFold: true })}
            />
          );
        }
      : undefined;
    return renderMemoizedLeafRow(
      buildLeafVirtualRowProps(_index, message, Boolean(options?.insideFold), connectorGroupRenderer),
    );
  }, [
    arrivedAt,
    buildLeafVirtualRowProps,
    buildRowTrackingProps,
    compactLayout,
    expandedAutoFoldIds,
    handleTimelineAttachedCursorClick,
    highlightMessageId,
    inPageMargin,
    renderMemoizedLeafRow,
    resolveTimelineRowCursors,
    stableTimelineItemKey,
    toggleAutoFoldGroup,
  ]);

  const renderTimelineRow = useCallback((_index: number, message: TimelineItem) => {
    const fold = message.autoFold;
    if (!fold && !message.connectorCalls?.length && !message.ownedConnectorGroups?.length) {
      return <TimelineVirtualRow key={message.id} {...buildLeafVirtualRowProps(_index, message, false)} />;
    }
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
        data-exposure-channel={message.channelId ?? channelId}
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
              foldCompact ? "px-5" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]",
              "pb-0.5",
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
  }, [
    buildLeafVirtualRowProps,
    channelId,
    compactLayout,
    handleTimelineAttachedCursorClick,
    handleTimelineRowMount,
    inPageMargin,
    renderLeafTimelineRow,
    resolveTimelineRowCursors,
    toggleAutoFoldGroup,
  ]);

  const openingRowHeights = resolvedOpeningMeasure?.rowHeights;
  const measuredRowHeights = openingRowHeights ? Array.from(openingRowHeights.values()) : [];
  const openingFallbackRowHeight = measuredRowHeights.length > 0
    ? measuredRowHeights.reduce((sum, h) => sum + h, 0) / measuredRowHeights.length : 64;

  // A first message still owned by its editor stays pinned in `emptyTailSlotRef`
  // above `<Virtuoso>` even after `xmatrix-summon:<id>` or early Agent replies
  // arrive below it, preserving both document order and uninterrupted focus/IME.
  const tailInList = Boolean(tailDraftHost && rows.length > 0 && !leadingSuppressedTail && timelineScrollRoot);
  const tailHandoverRef = useRef<{ listKey: string; parked: boolean; held: boolean }>({ listKey: "", parked: true, held: false });
  const [, setTailHandoverTick] = useState(0);
  const parkedInEmpty = tailHandoverRef.current.listKey === timelineListKey ? tailHandoverRef.current.parked : true;
  const heldOpeningForHandover = tailHandoverRef.current.listKey === timelineListKey ? tailHandoverRef.current.held : false;
  const effectiveParkedInEmpty = tailInList ? false : parkedInEmpty;
  const keepListForTailHandover = Boolean(tailDraftHost && !tailInList && !effectiveParkedInEmpty && timelineScrollRoot);

  useLayoutEffect(() => {
    if (!tailDraftHost) {
      tailDraftHostRef.current?.remove();
      return;
    }
    if (!tailInList) {
      if (emptyTailSlotRef.current) adoptTimelineRowHost(emptyTailSlotRef.current, tailDraftHost);
      const wasKeepingList = tailHandoverRef.current.listKey === timelineListKey && !tailHandoverRef.current.parked;
      tailHandoverRef.current = { listKey: timelineListKey, parked: true, held: false };
      if (wasKeepingList) setTailHandoverTick((n) => n + 1);
      return;
    }
    tailHandoverRef.current = { listKey: timelineListKey, parked: false, held: tailMounted };
    if (!opening && virtuosoTailSlotRef.current) {
      adoptTimelineRowHost(virtuosoTailSlotRef.current, tailDraftHost);
    }
  }, [opening, tailDraftHost, tailInList, tailMounted, timelineListKey]);

  const hasDesktopTailDraftFlow = desktopDocumentFlow || Boolean(effectiveTailSlot);
  const stableOnAttachTailFiles = useStableCallback((files: readonly File[]) => {
    if (files.length > 0) onOpenTailDraft?.(files);
  });
  const tailAttachInputRef = useRef<HTMLInputElement | null>(null);
  const [tailAttachOwnerId] = useState(() => `tail-attach:${crypto.randomUUID()}`);
  const openTailMediaPicker = useStableCallback(() => {
    if (!onOpenTailDraft) return;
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
    if (hasEditorAtEnd) onFocusTailComposer?.();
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
      !tailInList ||
      editorAboveReplies ||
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
    let cancelled = false;
    let frame = 0;
    let frame2 = 0;
    let timer = 0;
    let timer2 = 0;
    const cancelPendingTailPin = () => {
      if (cancelled) return;
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.cancelAnimationFrame(frame2);
      window.clearTimeout(timer);
      window.clearTimeout(timer2);
      if (cancelPendingTailPinRef.current === cancelPendingTailPin) {
        cancelPendingTailPinRef.current = null;
      }
    };
    cancelPendingTailPinRef.current?.();
    cancelPendingTailPinRef.current = cancelPendingTailPin;
    const pinTailInView = (force = false) => {
      if (cancelled || !wasNearBottomRef.current || inlineEditingActiveRef.current) return;
      const activeRow = typeof document !== "undefined" && document.activeElement instanceof Element
        ? document.activeElement.closest("[id^='message:']")
        : null;
      if (activeRow) return;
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
    frame = window.requestAnimationFrame(() => {
      if (cancelled) return;
      frame2 = window.requestAnimationFrame(() => pinTailInView());
    });
    timer = window.setTimeout(() => pinTailInView(), 80);
    timer2 = window.setTimeout(() => pinTailInView(), 220);
    return cancelPendingTailPin;
  }, [channel?.id, editorAboveReplies, effectiveTailSlot, messagesEndRef, newestRowId, opening, readingAnchor, rows.length, settling, tailInList, timelineScrollRef, timelineScrollRoot]);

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
    stableOnFocusTailComposer();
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
        if (hasEditorAtEnd) {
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
    const anchor = editorAboveReplies ? messagesEndRef.current : tailDraftHost ?? messagesEndRef.current;
    if (!hasDesktopTailDraftFlow || !anchor || !timelineScrollRoot || opening || settling) {
      setTailDraftBelowViewport(false);
      return;
    }
    const update = () => {
      scheduler.markRan();
      const distanceFromBottom = timelineScrollRoot.scrollHeight - timelineScrollRoot.scrollTop - timelineScrollRoot.clientHeight;
      if (distanceFromBottom <= 120 || isTimelineNearBottom(timelineScrollRoot)) {
        setTailDraftBelowViewport(false);
        return;
      }
      const rootRect = timelineScrollRoot.getBoundingClientRect();
      const tailRect = anchor.getBoundingClientRect();
      setTailDraftBelowViewport((editorAboveReplies ? tailRect.bottom : tailRect.top) >= rootRect.bottom - 8);
    };
    const scheduler = createPostPaintScheduler(update, 64);
    scheduler.enqueue();
    timelineScrollRoot.addEventListener("scroll", scheduler.schedule, { passive: true });
    // ResizeObserver already fires strictly post-layout before paint (0ms cached read).
    const resize = new ResizeObserver(update);
    resize.observe(timelineScrollRoot);
    resize.observe(anchor);
    return () => {
      scheduler.cancel();
      timelineScrollRoot.removeEventListener("scroll", scheduler.schedule);
      resize.disconnect();
    };
  }, [editorAboveReplies, hasDesktopTailDraftFlow, messagesEndRef, opening, rows.length, settling, tailDraftHost, timelineScrollRoot]);

  const openingFooterMinHeight = opening && !tailHandedOver && tailDraftHost && resolvedOpeningMeasure
    ? resolvedOpeningMeasure.footerHeight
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

  const applyFlowSelectionDeletePlan = useStableCallback((plan: FlowSelectionDeletePlan) => {
    const destination = plan.movedSuffixFrom ? plan.ops[0] : undefined;
    const target = destination && timelineById.get(destination.blockId);
    if (destination && (!target || destination.kind !== "edit")) return;
    if (destination && channel?.id) crdtSessionPool.evict(channel.id, destination.blockId);
    const saved = destination?.kind === "edit" && target
      ? saveMergedText(target, destination.nextBody, destination.baseBody) : undefined;
    for (const op of plan.ops) {
      if (op === destination) continue;
      const item = timelineById.get(op.blockId);
      if (!item) continue;
      if (channel?.id) crdtSessionPool.evict(channel.id, op.blockId);
      if (op.blockId === plan.movedSuffixFrom) {
        removeMergedSource(item, saved);
      } else if (op.kind === "edit") {
        void saveMergedText(item, op.nextBody, op.baseBody);
      } else {
        stableOnRecall(item);
      }
    }
    if (plan.focusBlockId) {
      focusSubmittedEdit(plan.focusBlockId, plan.focusCaretOffset, plan.focusBodyOverride);
    } else {
      setActiveLiveEdit(null);
      setFocusedLiveBlockId(null);
    }
  });

  const [rangeComment, setRangeComment] = useState<RangeComment | null>(null);
  const transactions = useDocumentTransactions({
    channelId, userId: viewerUserId, token: isJoined && !provisional && !inPageMargin ? token : null,
    container: timelineScrollRef,
    refresh: openingFrameVersion?.refreshHistory,
    evict: (id, blockId) => {
      closeLiveEditBlock(blockId);
      crdtSessionPool.evict(id, blockId);
    },
    focus: focusSubmittedEdit,
  });

  useFlowSelectionDelete({
    containerRef: timelineScrollRef,
    openingTailMounted: tailMounted,
    enabled: Boolean(isJoined && !provisional && !inPageMargin && channel?.id),
    onReplace: transactions.replace,
    onSelection: setRangeComment,
    rows,
    isRowStreaming,
    onApplyPlan: applyFlowSelectionDeletePlan,
  });

  useEffect(() => {
    if (!timelineEditBridgeRef) return;
    timelineEditBridgeRef.current = {
      openBlockEdit: (blockId, caret, initialBodyOverride, initialBaselineBody, initialFiles) => (
        openLiveEditBlock(blockId, caret, initialBodyOverride, initialBaselineBody, initialFiles)
      ),
      closeInlineDrafts: () => {
        setActiveLiveEdit(null);
        setActiveLiveInsert(null);
        setActiveReductionComposer(null);
      },
      focusLastCoEditable: (caret: LiveBlockCaretTarget) => {
        const last = findLastCoEditableRow(rows, isRowStreaming);
        if (!last?.messageId) return false;
        openLiveEditBlock(last.messageId, caret);
        return true;
      },
      mergeTailWithLastCoEditable: (tailBody: string, boundBlockId?: string) => {
        if (boundBlockId) return mergeSavedInsert(boundBlockId, tailBody);
        const last = findLastCoEditableRow(rows, isRowStreaming);
        if (!last?.messageId) return false;
        if (!tailBody.trim()) {
          openLiveEditBlock(last.messageId, { kind: "end" });
          return true;
        }
        const { merged, joinOffset } = computeMergedBlockBody(last.body, tailBody);
        if (channel?.id) crdtSessionPool.evict(channel.id, last.messageId);
        void stableOnEdit(last, merged, { baseBody: last.body });
        focusSubmittedEdit(last.messageId, joinOffset, merged);
        return true;
      },
    };
    return () => {
      timelineEditBridgeRef.current = null;
    };
  }, [channel?.id, crdtSessionPool, focusSubmittedEdit, isRowStreaming, mergeSavedInsert, openLiveEditBlock, rows, stableOnEdit, timelineEditBridgeRef]);

  const showDesktopTailTrigger = Boolean(desktopDocumentFlow && !hasEditorAtEnd && !activeLiveInsert && onOpenTailDraft && channel && isJoined);
  // The inline card already sizes itself to its editor. A desktop refocus
  // target below that editor would push the quote off the top on scroll-to-end.
  const showDesktopTailRefocusSpacer = Boolean(
    desktopDocumentFlow && hasEditorAtEnd && !activeLiveInsert && onOpenTailDraft && channel && isJoined && !isExtensionInlinePopover(),
  );
  const showUnjoinedTailNotice = Boolean(desktopDocumentFlow && channel && !isJoined && !provisional);
  const quietTailCueVisibleOnAll = compactLayout || inPageMargin;
  const openOrFocusTailDraft = useStableCallback(() => {
    if (!desktopDocumentFlow || !onOpenTailDraft || !channel || !isJoined) return;
    if (hasNonEmptyDocumentSelection()) return;
    if (hasEditorAtEnd && onFocusTailComposer?.()) return;
    onOpenTailDraft();
  });
  const handleTimelineCanvasClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!desktopDocumentFlow || !isJoined) return;
    if (!draftChannelMode && (!onOpenTailDraft || !channel)) return;
    if (
      event.button !== 0
      || hasNonEmptyDocumentSelection()
      || prependSettlingRef.current
      || olderLoading
      || performance.now() - lastOlderRequestAtRef.current < 400
    ) {
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (
      target.closest(
        ".app-message-row, [data-testid='timeline-underfilled-top-spacer'], [data-testid='timeline-cap-tail-spacer'], [data-live-block-editor-wrap], [data-testid='document-tail-trigger'], [data-testid='message-selection-menu'], [data-testid='block-context-menu'], a, button, input, textarea, select, [role='button'], [role='link'], [role='menu'], [role='listbox'], [role='dialog']",
      )
    ) {
      return;
    }
    if (draftChannelMode) {
      onFocusTailComposer?.();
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
          compactLayout ? "px-4" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]",
          activeLiveMemoryItems.length > 0 && "py-1.5",
        )}
      >
        {channel && activeLiveMemoryItems.length > 0 && (
          <FlowActiveMemoryCursorWindows items={activeLiveMemoryItems} channelId={channel.id} canWriteFlow={isJoined} className="mt-0" />
        )}
        {tailAgentCursors.length > 0 && (
          <div data-cursor-bounds="prose" data-working-cursor-strip="true" className={WORKING_CURSOR_STRIP_CLASS_NAME}>
            {tailAgentCursors.map((placed) => (
              <PageCollaborativeCursor
                key={`agent:${placed.instanceId}`}
                actorKey={`agent:${placed.instanceId}`}
                blockId="__tail__"
                color={placed.descriptor.color}
                actorKind="agent"
                label={placed.descriptor.label}
                statusText={placed.descriptor.verbText}
                face={placed.descriptor.face}
                liveInstanceId={placed.descriptor.liveInstanceId}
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
        className={TAIL_TRIGGER_BUTTON_CLASS_NAME}
      >
        <div
          className={
            !compactLayout && !inPageMargin
              ? TAIL_TRIGGER_INNER_FLOW_CLASS_NAME
              : cn(
                  compactLayout
                    ? cn("px-5", DOCUMENT_TAIL_TRIGGER_TOP_PADDING_CLASS)
                    : cn("px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]", DOCUMENT_TAIL_TRIGGER_TOP_PADDING_CLASS),
                  "flex items-center justify-between gap-2",
                )
          }
        >
          <span
            className={!quietTailCueVisibleOnAll ? TAIL_TRIGGER_TEXT_HIDDEN_DESKTOP_CLASS_NAME : DOCUMENT_TAIL_TRIGGER_TEXT_CLASS}
          >
            Write, or @agent…
          </span>
          {onOpenTailDraft && (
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
                className={!quietTailCueVisibleOnAll ? TAIL_TRIGGER_ATTACH_HIDDEN_DESKTOP_CLASS_NAME : DOCUMENT_TAIL_TRIGGER_ATTACH_BUTTON_CLASS}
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
        className={cn(DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME, "cursor-text")}
      />
    ) : null
  ), [compactLayout, inPageMargin, onOpenTailDraft, openOrFocusTailDraft, openTailMediaPicker, quietTailCueVisibleOnAll, showDesktopTailRefocusSpacer, showDesktopTailTrigger, stableOnAttachTailFiles]);
  const editorReplies = useMemo(() => rowsAfterEditor.length
    ? (
      <div ref={observeEditorReplies}>
        {rowsAfterEditor.map((row, index) => renderTimelineRow(nextTimelineFirstItemIndex + listRows.length + index, row))}
      </div>
    ) : null, [listRows.length, nextTimelineFirstItemIndex, observeEditorReplies, renderTimelineRow, rowsAfterEditor]);
  const sharedTimelineFooterTrailing = useMemo(() => (
    <>
      {editorReplies}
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
      <LiveChannelVoiceBlock channelId={channel?.id ?? null} compactLayout={compactLayout} inPageMargin={inPageMargin} />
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
    </>
  ), [editorReplies, remoteInsertDraftsMap, resolveRemoteDraftPresentation, compactLayout, inPageMargin, tailAttentionElement, channel?.id, showUnjoinedTailNotice]);
  const virtuosoContext = useMemo(() => ({
    header: opening
      ? openingIncludesHeader
        ? <div style={{ height: resolvedOpeningMeasure?.headerHeight ?? 0 }} />
        : <div className="invisible">{timelineHeader}</div>
      : timelineHeader,
    footer: (
      <div
        ref={messagesEndRef}
        className={timelineFooterClassName}
        style={openingFooterMinHeight !== undefined ? { minHeight: openingFooterMinHeight } : undefined}
      >
        <div ref={attachVirtuosoTailSlot} />
        {sharedTimelineFooterTrailing}
        {tailTriggerElement}
        <TimelineHeightProbe />
      </div>
    ),
  }), [
    opening, openingIncludesHeader, resolvedOpeningMeasure, timelineHeader, messagesEndRef,
    timelineFooterClassName, openingFooterMinHeight, attachVirtuosoTailSlot,
    sharedTimelineFooterTrailing, tailTriggerElement,
  ]);

  const shouldMountVirtuoso = Boolean(
    (hasTimelineContent || keepListForTailHandover)
    && !holdOpeningList
    && (!opening || keepListForTailHandover || (!openingHoldActive && openingVirtuosoReadyKey === timelineListKey))
    && timelineScrollRoot,
  );
  const computeTimelineItemKey = useCallback((_index: number, message: TimelineItem) => stableTimelineItemKey(message), [stableTimelineItemKey]);
  const timelineHeightEstimates = useMemo(
    () => (shouldMountVirtuoso
      ? listRows.map((row) => resolvedOpeningMeasure?.rowHeights.get(stableTimelineItemKey(row)) ?? estimateTimelineRowHeight(row))
      : EMPTY_HEIGHT_ESTIMATES),
    [resolvedOpeningMeasure?.rowHeights, listRows, shouldMountVirtuoso, stableTimelineItemKey],
  );
  const rowEntryById = useMemo(
    () => {
      if (openingHosts.size === 0) return null;
      if (opening && !shouldMountVirtuoso) {
        return new Map(openingRows.map((item, idx) => [stableTimelineItemKey(item), { item, index: openingStart + idx }] as const));
      }
      return new Map(rows.map((item, idx) => [stableTimelineItemKey(item), { item, index: idx }] as const));
    },
    [opening, openingHosts.size, openingRows, openingStart, rows, shouldMountVirtuoso, stableTimelineItemKey],
  );
  const renderVirtuosoItem = useCallback((index: number, message: TimelineItem) => {
    const rowKey = stableTimelineItemKey(message);
    const host = openingHosts.get(rowKey);
    if (opening && (host || !settling)) return <div style={{ height: openingRowHeights?.get(rowKey) ?? openingFallbackRowHeight }} />;
    return host
      ? <TimelineRowSlot host={host} onRelease={() => releaseOpeningHost(rowKey)} />
      : renderTimelineRow(index, message);
  }, [opening, openingFallbackRowHeight, openingHosts, openingRowHeights, releaseOpeningHost, renderTimelineRow, settling, stableTimelineItemKey]);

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
          <ChannelBlockInvocationProvider source={channelBlockInvocationSource}>
            <CursorMotionScopeProvider scopeKey={channel?.id ?? null} scrollContainer={timelineScrollRoot}>
            <div
              data-timeline-frame
              data-mobile-cursor-rail={mobileCursorRailEnabled ? "true" : undefined}
              data-desktop-tail-flow={hasDesktopTailDraftFlow ? "true" : undefined}
              style={bottomDockReserveStyle}
              className="app-message-timeline-frame @container/doc-surface relative flex min-h-0 flex-1 flex-col"
            >
              {!inPageMargin && (
                // Match the timeline's usable width before centering either edge rail.
                // Classic scrollbars reserve a gutter here, overlay scrollbars reserve none.
                <div className="pointer-events-none absolute inset-x-0 top-0 z-20 overflow-hidden [scrollbar-gutter:stable]">
                  <div
                    data-timeline-top-slot
                    data-open-redex-count={openRedexes.length || undefined}
                    className={
                      !compactLayout
                        ? TIMELINE_TOP_SLOT_FLOW_CLASS_NAME
                        : "flex items-center justify-between gap-2 px-[var(--mobile-content-inset,1.75rem)] py-1.5 empty:hidden md:px-[var(--app-doc-inset,1.25rem)] [&>button]:pointer-events-auto"
                    }
                  >
                    {!mobileCursorRailEnabled && (
                      <WorkingCursorEdgeCounter
                        direction="above"
                        blockIds={cursorPartition.aboveBlockIds}
                        items={aboveOffscreenItems}
                        onJump={stableOnJumpToMessage}
                      />
                    )}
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
                </div>
              )}
              <div
                ref={setTimelineScrollRoot}
                data-document-tail-flow={hasDesktopTailDraftFlow ? "true" : undefined}
                data-editor-above-replies={editorAboveReplies ? "" : undefined}
                data-opening-focus={opening && focusIndex !== null ? focusIndex : undefined}
                data-opening-edit={opening && !initialOpeningAnchor.useTailOpening && initialOpeningAnchor.edit ? "" : undefined}
                onClick={handleTimelineCanvasClick}
                onPointerDown={handleTimelinePointerDown}
                onKeyDown={handleTimelineKeyDown}
                onTouchStart={handleTimelineScrollGesture}
                onTouchMove={handleTimelineScrollStart}
                onWheel={() => { handleTimelineScrollGesture(); handleTimelineScrollStart(); }}
                onScroll={(event) => {
                  const scrollTop = event.currentTarget.scrollTop;
                  const nearBottom = isTimelineNearBottom(event.currentTarget);
                  const movedUp = !jumpStartRef.current && scrollTop < lastObservedTimelineScrollTopRef.current - 1;
                  lastObservedTimelineScrollTopRef.current = scrollTop;
                  wasNearBottomRef.current = nearBottom;
                  if (!opening && !settling && !nearBottom && movedUp) {
                    timelineUserGestureRef.current = true;
                    cancelAutoFillPin();
                    cancelPendingTailPinRef.current?.();
                  } else if (!nearBottom) {
                    cancelPendingTailPinRef.current?.();
                  }
                  readingAnchor.setReadingMode(!opening && !settling && rows.length > 0);
                  stableOnScrollPositionChange(nearBottom, scrollTop);
                  const postPrependTopThresholdPx = Math.round((event.currentTarget.clientHeight || 800) * 0.5);
                  const blockedByPostPrepend = postPrependWaitForUpwardGestureRef.current && (prependSettlingRef.current || scrollTop > 200);
                  if (!prependSettlingRef.current && movedUp && scrollTop <= 200) postPrependWaitForUpwardGestureRef.current = false;
                  if (!blockedByPostPrepend && ((movedUp && scrollTop <= olderPrefetchThresholdPx) || scrollTop <= postPrependTopThresholdPx)) {
                    requestOlderHistoryIfEligible();
                  }
                }}
                style={compactLayout ? ({ "--app-message-avatar-size": "2rem" } as CSSProperties) : undefined}
                className={
                  !draftChannelMode && !hasWorkDock && !compactLayout
                    ? (settling ? TIMELINE_SCROLLER_SETTLING_CLASS_NAME : TIMELINE_SCROLLER_BASE_CLASS_NAME)
                    : cn(
                        TIMELINE_SCROLLER_BASE_CLASS_NAME,
                        draftChannelMode && "cursor-text",
                        hasWorkDock && "app-message-timeline-work-dock-offset",
                        compactLayout && "pt-2 [&_.rich-message]:text-[14px] [&_.rich-message]:leading-[1.68] [&_.app-message-meta_.app-shared-chip]:!bg-transparent [&_.app-message-meta_.app-shared-chip]:!px-1 [&_.app-message-meta_.app-shared-chip]:!text-[11px] [&_.app-message-meta_.app-shared-chip]:!shadow-none",
                        settling && "[&_[data-testid=virtuoso-item-list]]:invisible",
                      )
                }
              >
                {!draftChannelMode && !hasSuppressedTailBlock && loading && !hasTimelineContent && (
                  <MessageTimelineSkeleton
                    messageCount={catalogChannel?.messageCount}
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
                      <div className={cn(!compactLayout && !inPageMargin && TIMELINE_TOP_PADDING_CLASS_NAME, !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME)}>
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
      <LiveChannelVoiceBlock channelId={channel?.id ?? null} compactLayout={compactLayout} inPageMargin={inPageMargin} />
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
                {/* The header precedes the first block even when its editor
                    is pinned outside the list to preserve focus and IME. */}
                {leadingSuppressedTail && documentHeader}
                {tailDraftHost && (
                  <section
                    ref={emptyTailSlotRef}
                    data-tail-empty-slot=""
                    data-pending-inline-host={loading || tailInList ? "" : undefined}
                    className={cn(
                      (draftChannelMode || hasSuppressedTailBlock)
                        && !leadingSuppressedTail
                        && !tailInList
                        && !compactLayout
                        && !inPageMargin
                        && TIMELINE_TOP_PADDING_CLASS_NAME,
                    )}
                  />
                )}
                {/* Mount row & tail portals BEFORE TimelineOpeningTail so every persistent
                    LiveBlockEditor creates its ProseMirror EditorView in useLayoutEffect
                    before TimelineOpeningTail adopts hosts and measures first-frame heights. */}
                {openingHosts.size > 0 && rowEntryById && Array.from(openingHosts.entries()).map(([rowId, host]) => {
                  const entry = rowEntryById.get(rowId);
                  return entry ? createPortal(renderTimelineRow(nextTimelineFirstItemIndex + entry.index, entry.item), host, rowId) : null;
                })}
                {tailDraftHost && effectiveTailSlot ? createPortal(effectiveTailSlot, tailDraftHost, "document-tail-slot") : null}
                {(tailMounted || (keepListForTailHandover && heldOpeningForHandover)) && timelineScrollRoot && (
                  <TimelineOpeningTail
                    key={`opening:${timelineListKey}`} scrollRoot={timelineScrollRoot} includesHeader={openingIncludesHeader}
                    focusIndex={focusIndex}
                    edit={initialOpeningAnchor.useTailOpening ? undefined : initialOpeningAnchor.edit}
                    hidden={openingHoldActive}
                    holdSettle={openingHoldActive}
                    deferCapGesture={capTailSpacerActive}
                    guaranteedViewportFilled={
                      openingViewportHeightPx > 0
                      && !pendingPlacement
                      && !loadingPageEdits
                      && (
                        (openingStart === 0 && !canFillOlderDuringOpening)
                        || openingRows.reduce(
                          (sum, row) => sum + (row.autoFold || row.githubSlip || row.isEvent || isFoldOnlyTimelineRow(row) ? 28 : 31),
                          0,
                        ) >= openingViewportHeightPx
                      )
                    }
                    measureKey={openingMeasureKey}
                    header={pendingPlacement?.header ? <><span hidden data-flow-layout-pending />{timelineHeader}</> : timelineHeader}
                    footer={
                      tailDraftHost || showDesktopTailTrigger || showDesktopTailRefocusSpacer || tailAttentionElement || showUnjoinedTailNotice || Boolean(remoteInsertDraftsMap.get(TAIL_INSERT_ANCHOR_KEY)?.length) ? (
                        <>
                          {tailDraftHost ? <div ref={attachOpeningTailSlot} /> : null}
                          {sharedTimelineFooterTrailing}
                          {(showDesktopTailTrigger || showDesktopTailRefocusSpacer) ? (
                            <div aria-hidden="true" className={DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME} />
                          ) : null}
                        </>
                      ) : undefined
                    }
                    footerClassName={timelineFooterClassName}
                    onMeasured={handleOpeningMeasured} onListLanded={handleOpeningListLanded} onSettled={handleOpeningSettled}
                  >
                    {openingRows.map((message, index) => {
                      const rowKey = stableTimelineItemKey(message);
                      const host = openingHosts.get(rowKey);
                      const pendingEdits = loadingPageEdits && message.messageId
                        && memoryOwnerEligibleIds.has(message.messageId) && effectiveAgentScopeIds.includes(message.messageId);
                      return host && (
                        <div
                          key={rowKey}
                          ref={(slot) => {
                            if (slot) adoptTimelineRowHost(slot, host);
                          }}
                          data-flow-layout-pending={pendingEdits || pendingPlacement?.rows.has(message.messageId || message.id) || undefined}
                          data-opening-index={focusIndex === openingStart + index ? focusIndex : undefined}
                          {...{ [TIMELINE_OPENING_ROW_ATTRIBUTE]: rowKey }}
                        />
                      );
                    })}
                  </TimelineOpeningTail>
                )}
                {shouldMountVirtuoso && timelineScrollRoot && (
                  <Virtuoso
                    key={timelineListKey} ref={timelineVirtuosoRef} customScrollParent={timelineScrollRoot}
                    skipAnimationFrameInResizeObserver data={listRows} firstItemIndex={nextTimelineFirstItemIndex}
                    initialTopMostItemIndex={openingLocalOutbox ? 0 : { index: initialOpeningAnchor.index, align: initialOpeningAnchor.align }}
                    initialItemCount={openingLocalOutbox ? listRows.length : 0}
                    heightEstimates={timelineHeightEstimates}
                    increaseViewportBy={
                      (compactLayout || timelineScrollRoot.clientWidth < 768)
                      && !focusedLiveBlockId
                      && !activeLiveEdit
                      && !activeLiveInsert
                        ? MOBILE_VIRTUAL_VIEWPORT_PRELOAD_PX
                        : TIMELINE_VIRTUAL_VIEWPORT_PRELOAD_PX
                    }
                    minOverscanItemCount={TIMELINE_VIRTUAL_MIN_OVERSCAN_ITEMS} atTopThreshold={olderPrefetchThresholdPx}
                    atTopStateChange={handleTimelineAtTopStateChange} computeItemKey={computeTimelineItemKey}
                    itemSize={exactTimelineRowHeight} itemsRendered={handleTimelineItemsRendered}
                    components={TIMELINE_VIRTUOSO_COMPONENTS} context={virtuosoContext} itemContent={renderVirtuosoItem}
                  />
                )}
              </div>
              {!draftChannelMode && !hasSuppressedTailBlock && (holdOpeningList || (hasTimelineContent && !timelineScrollRoot)) && (
                <div className="pointer-events-none absolute inset-0 z-[2] overflow-hidden bg-background">
                  {retryOpening ? (
                    <div role="alert" className="pointer-events-auto flex h-full items-center justify-center gap-3 p-4 text-sm">
                      <span>Couldn’t load the latest conversation.</span>
                      <button type="button" className="font-medium underline" onClick={retryOpening}>Retry</button>
                    </div>
                  ) : (
                    <MessageTimelineSkeleton
                      messageCount={catalogChannel?.messageCount}
                      compactLayout={compactLayout}
                      reserveDesktopTail={showDesktopTailTrigger}
                    />
                  )}
                </div>
              )}
              {!inPageMargin && (
                (!mobileCursorRailEnabled && (belowOffscreenItems.length > 0 || cursorPartition.belowBlockIds.length > 0))
                || tailDraftBelowViewport
              ) && (
                <nav
                  aria-label="Below view"
                  data-timeline-bottom-slot
                  style={bottomDockReserveStyle ? { bottom: bottomDockReserveStyle.paddingBottom } : undefined}
                  className="pointer-events-none absolute inset-x-0 bottom-0 z-20 overflow-hidden [scrollbar-gutter:stable]"
                >
                  <div
                    className={cn(
                      "flex items-center justify-end gap-2 px-[var(--mobile-content-inset,1.75rem)] py-1 md:px-[var(--app-doc-inset,1.25rem)] [&>*]:pointer-events-auto",
                      !compactLayout && DOCUMENT_COLUMN_CLASS_NAME,
                    )}
                  >
                    {!mobileCursorRailEnabled && (belowOffscreenItems.length > 0 || cursorPartition.belowBlockIds.length > 0) && (
                      <WorkingCursorEdgeCounter
                        direction="below"
                        blockIds={cursorPartition.belowBlockIds}
                        items={belowOffscreenItems}
                        onJump={stableOnJumpToMessage}
                      />
                    )}
                    {tailDraftBelowViewport && <DocumentJumpToTail preserveEditor={hasEditorAtEnd} onClick={jumpToTailDraft} />}
                  </div>
                </nav>
              )}
              {mobileCursorRailEnabled && (
                <MobileCursorRail
                  items={mobileCursorRailItems}
                  inspectedActorKey={inspectedMobileActorKey}
                  bottomInsetPx={
                    typeof bottomDockReserveStyle?.paddingBottom === "number"
                      ? bottomDockReserveStyle.paddingBottom
                      : typeof bottomDockReserveStyle?.paddingBottom === "string"
                        ? (Number.parseFloat(bottomDockReserveStyle.paddingBottom) || 0)
                        : 0
                  }
                  onJump={handleMobileRailJump}
                  onInspect={handleMobileRailInspect}
                />
              )}
              {transactions.error && createPortal(
                <div role="alert" className="xmatrix-app fixed bottom-6 left-1/2 z-[var(--z-toast)] -translate-x-1/2 rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-md">
                  {transactions.error}
                  <button type="button" className="ml-3 underline" onClick={transactions.dismiss}>Dismiss</button>
                </div>, document.body,
              )}
              {canCommentOnRow && rangeComment && createPortal(
                <div data-document-range-toolbar="" data-testid="reduction-selection-popover"
                  className="xmatrix-app fixed z-[var(--z-popover)] -translate-x-1/2"
                  style={{ left: "clamp(64px, " + rangeComment.x + "px, 100vw - 64px)", top: Math.max(8, rangeComment.y - 52) }}>
                  <SelectionToolbarPopover primaryAction={{
                    label: "Comment", ariaLabel: "评论", dataAction: "start-reduction-request",
                    onMouseDown: event => event.preventDefault(),
                    onClick: () => {
                      const { anchor, focus, quote } = rangeComment.range;
                      const first = rows.find(row => row.messageId && (row.messageId === anchor.blockId || row.messageId === focus.blockId));
                      if (!first?.messageId || !quote) return;
                      const start = (first.messageId === anchor.blockId ? anchor : focus).charOffset ?? 0;
                      rangeComment.clear();
                      setActiveLiveEdit(null);
                      setActiveLiveInsert(null);
                      setActiveReductionComposer({
                        targetMessageId: first.messageId, quote, range: { start, end: first.body.length },
                        documentRange: rangeComment.range,
                      });
                    },
                  }} />
                </div>, document.body,
              )}
              <ReductionRequestSelectionPopover
                containerRef={timelineScrollRef}
                enabled={canCommentOnRow}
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
                  mobileAnchor={openCursorPopover.mobileAnchor}
                  details={openCursorPopover.details}
                  onClose={closeCursorPopover}
                  onOpenProfile={
                    openCursorPopover.details.actorKind === "user"
                      ? () => {
                          const userId = openCursorPopover.details.instanceId.replace(/^user:/, "");
                          if (userId) stableOnOpenHumanProfile(userId);
                        }
                      : undefined
                  }
                  onOpenTrace={
                    openCursorPopover.details.actorKind === "user"
                      ? undefined
                      : () => {
                          const inst = cursorInstancesById.get(openCursorPopover.details.instanceId);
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
                        }
                  }
                  onMention={
                    openCursorPopover.details.actorKind !== "user" && onComposeMention
                      ? () => onComposeMention(`@${openCursorPopover.details.name}`)
                      : undefined
                  }
                  onInterrupt={
                    openCursorPopover.details.actorKind !== "user" && onInterruptAgentInstance
                      ? () => onInterruptAgentInstance(
                          openCursorPopover.details.name,
                          openCursorPopover.details.instanceId,
                        )
                      : undefined
                  }
                  onHandoff={
                    openCursorPopover.details.actorKind !== "user" && onHandoffCursorInstance
                      ? (successorAgent) => onHandoffCursorInstance(
                          openCursorPopover.details.instanceId,
                          openCursorPopover.details.name,
                          channel?.id,
                          successorAgent,
                        )
                      : undefined
                  }
                />
              )}
            </div>
            </CursorMotionScopeProvider>
          </ChannelBlockInvocationProvider>
        </MentionReadChannelScopeProvider>
      </AnsweredQuestionnairesProvider>
    </PageReferenceScopeProvider>
  );
});
