"use client";

import { useSourceComments } from "../document/use-source-comments";

import {
  canOpenFlowBlockEditor,
  type TimelineEditBridge
} from "@/components/document/document-flow-continuity";
import type { ConversationPage } from "@/components/pages/conversation-page-cards";
import { isExtensionInlinePopover } from "@/lib/extension-embed";
import { faceDirectory } from "@/lib/faces/face-directory";
import { errorFromResponse, xmatrixRawResponse } from "@/lib/query/api-client";
import { useQueryClient } from "@tanstack/react-query";
import {
  liveInsertScopeEditAction,
  type ChannelFrameVersion
} from "@xmatrix/core-mbt";
import {
  channelPresenceInstances,
  faceKey,
  isLiveAgentStatus,
  isLiveOverviewTimeline,
  resolveVisualInsertAnchorId,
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
  type WorkingPresenceRecord
} from "@xmatrix/protocol";
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode
} from "react";
import { type VirtuosoHandle } from "react-virtuoso";
import { sameValue } from "../../lib/same-value";
import type { PageCursorAwarenessUser, PageCursorRenderOptions } from "../pages/page-cursor-dom";
import { hasBundledAgentLaunches } from "./channel-open-bundle-cache";
import { type CursorInstanceDetails } from "./cursor-instance-popover";
import {
  buildInlineBlockCommitInput,
  DocumentComposeActionsContext,
  useLiveInsertCommitOwner,
  type DocumentInlinePlacement
} from "./document-block-controls";
import { useTimelineMemoryEmbeds } from "./flow-linked-memory";
import type { FlowLinkedMemoryCandidate } from "./flow-linked-memory-model";
import type { FlowOpeningTarget } from "./flow-preview";
import type { HandoffActionResult } from "./handoff-candidates";
import {
  preloadLiveBlockEditor,
  type LiveBlockCaretTarget,
  type LiveBlockCommitMeta,
  type LiveBlockCrdtSessionConfig,
} from "./lazy-live-block-editor";
import {
  remoteInsertDraftsByAnchor
} from "./live-block-draft-state";
import { collectOpenRedexes, resolveDocumentOpeningAnchor } from "./live-redex-index";
import { type MentionLocalContext } from "./mention-complete";
import { InvocationAccessError } from "./mention-invocation-query";
import {
  holdMessageAttachmentMediaStore,
  letGoMessageAttachmentMediaStore,
  messageAttachmentMediaStoreFor
} from "./message-attachment-media-store";
import {
  useIsMobileCursorViewport
} from "./mobile-cursor-rail";
import { useMessagePageEdits } from "./page-edit-cards";
import { type PageReferenceScope } from "./page-reference-chip";
import { useChannelForComposer, useRealtimeChannelValue } from "./realtime-channels";
import {
  blockCommentDraft,
  type CommentDraftAnchor
} from "./reduction-request";
import {
  buildCommandRerunDraft
} from "./repl-command-blocks";
import {
  buildMemoryOwnerEligibleIds,
  computeTimelineRowsAndAttention,
  getPrecomputedTimelineBase
} from "./timeline-precompute-cache";
import { useTimelineReadingAnchor } from "./timeline-reading-anchor";
import { playSentRowEntrance } from "./timeline-send-rise";
import {
  assignStableTimelineRowKeys,
  expandInvocationScope,
  expandPageEditsScope,
  groupBySourceMessageId,
  shareMapValues,
  useChannelAgentLaunches
} from "./timeline-view-model";
import { useChannelBlockYjsPool } from "./use-channel-block-yjs-pool";
import { useChannelEvaluationTraces } from "./use-channel-evaluation-traces";
import { ChannelBlockStreamContext } from "./use-channel-live";
import {
  findTimelineJumpRowIndex,
  type TimelineJumpTarget
} from "./use-message-jump";
import {
  useEvictedWorkingAgentIds,
  useLiveBlockDrafts,
  useWorkingCursors
} from "./use-working-cursor";
import {
  assignWorkingCursorColors,
  isOpaqueWorkingActorId,
  resolveWorkingCursorColor
} from "./working-cursor-state";
import { MessageRow } from "./workspace-message-row";
import {
  useStableCallback,
  type MessageRowChannel,
  type MessageRowProps
} from "./workspace-shell-helpers";
import { isThreadChannel } from "./workspace-shell-helpers-extra";
import { type AgentTraceTarget, type TimelineItem } from "./workspace-shell-message-model";

const EMPTY_INVOCATION_SCOPE_IDS: readonly string[] = [];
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

export interface OpeningRowMeasure {
  listKey: string;
  visitKey: string;
  memoryPlacementKey: string;
  layoutPending: boolean;
  rowHeights: ReadonlyMap<string, number>;
  headerHeight: number;
  footerHeight: number;
}

export const TIMELINE_ARRIVAL_FRESH_MS = 1_500;
export type MountedMessageRowProps = ComponentProps<typeof MessageRow>;

/** Resolve the Flow document, its placements, permissions and editing context. */
export function useFlowDocument({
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
  renderTailSlot?: (atDocumentEnd: boolean, onStartComment: MountedMessageRowProps["onStartInlineComment"], session?: LiveBlockCrdtSessionConfig) => ReactNode;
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
  const precomputedBase = useMemo(() => getPrecomputedTimelineBase(timeline), [timeline]);
  const messageById = precomputedBase.messageById;
  const [timelineScrollRoot, setTimelineScrollRootElement] = useState<HTMLDivElement | null>(null);
  const { inlineComments, refreshSourceComments } = useSourceComments(
    isJoined && !provisional && !inPageMargin && messageById.size ? channel?.id : undefined, token, messageById,
    precomputedBase.inlineComments, timelineScrollRoot, openingFrameVersion?.history?.contentRevision,
  );
  // Mention receipts are scoped to their entry IDs. They never turn a
  // comment into a timeline row or put private excerpts in the shared query.
  const invocationSources = useMemo(() => {
    const extra: TimelineItem[] = [];
    for (const thread of inlineComments.threadById.values()) {
      if (thread.legacy || thread.sourceSpans) continue;
      for (const entry of [thread.root, ...thread.replies]) {
        if (/[@＠]/u.test(entry.body)) extra.push(entry);
      }
    }
    return extra.length ? [...timeline, ...extra] : timeline;
  }, [inlineComments, timeline]);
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
    const next = expandInvocationScope(invocationSources, scopedVisibleIds, prev);
    if (prev && prev.length === next.length && prev.every((id, i) => id === next[i])) return prev;
    expandedInvocationScopeRef.current = { channelId: channel?.id, ids: next };
    return next;
  }, [shouldExpandInvocationScope, channel?.id, invocationSources, visibleInvocationIds, activeLiveEdit?.blockId, focusedLiveBlockId, suppressedClientMessageIds, inlineInsertOwner.suppressedIds]);
  const agentLaunchQuery = useChannelAgentLaunches(
    channel, token, invocationSources, effectiveInvocationIds, currentUserIdentityId, postPaintSecondaryQueriesEnabled,
  );
  const [visibleAgentScope, setVisibleAgentScope] = useState<{ channelId: string; ids: string[] } | null>(null);
  const visibleAgentIds = visibleAgentScope?.channelId === channel?.id ? visibleAgentScope?.ids : undefined;
  const expandedAgentScopeRef = useRef<{ channelId?: string; ids: string[] }>({ ids: [] });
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
  const timelineUserGestureRef = useRef(false);
  const postPrependWaitForUpwardGestureRef = useRef(false);
  const olderSkeletonHostRef = useRef<HTMLDivElement | null>(null);
  const prependSettlingRef = useRef(false);
  const lastOlderRequestAtRef = useRef(0);
  const prependSettleFramesRef = useRef<{ f1: number; f2: number }>({ f1: 0, f2: 0 });
  const stableFoldKeyRef = useRef<{ channelId?: string; byMemberId: Map<string, string> }>({ byMemberId: new Map() });
  const [openingFillHold, setOpeningFillHold] = useState<{ listKey: string; holding: boolean }>({ listKey: "", holding: false });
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
        precomputedBase, inlineComments,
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
      precomputedBase, inlineComments,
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
    setActiveReductionComposer(blockCommentDraft(target.messageId, rawBody, { quote, range }));
  }, []);

  const isThread = Boolean(channel && isThreadChannel(channel));
  const readingAnchor = useTimelineReadingAnchor(timelineScrollRoot);

  // The editor can remain mounted above new rows. Only the actual end of
  // the document owns the attachment control and bottom clearance.
  const rowsFollowEditor = editorIndex >= 0 && editorIndex < rows.length;
  const canCommentOnRow = Boolean(isJoined && !provisional && channelId && !inPageMargin && token);
  const startInlineComment = canCommentOnRow ? setActiveReductionComposer : undefined;
  const effectiveTailSlot = useMemo(
    () => activeLiveInsert ? undefined : renderTailSlot?.(!rowsFollowEditor, startInlineComment, liveEditCrdtConfig && {
      ...liveEditCrdtConfig,
      captureAppend: () => () => { void openingFrameVersion?.refreshHistory(); },
    }),
    [activeLiveInsert, rowsFollowEditor, renderTailSlot, startInlineComment, liveEditCrdtConfig, openingFrameVersion],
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

  return {
    catalogChannel, space, token, localContext, isJoined, loading, timeline, hasWorkDock, hasChannels,
    hasOlderMessages, olderLoading, olderLoadFailed, error, onDismissError, timelineScrollRef,
    timelineJumpRef, messagesEndRef, onRunChannelCommand, onInterruptAgentInstance,
    onHandoffCursorInstance, onComposeMention, currentUserIdentityId, writeTargetMessageId,
    reborningSenderKeys, onOpenPage, openingFrameVersion, openingJumpTarget, highlightMessageId,
    threadRootMessage, threadRootChannel, inPageMargin, compactLayout, mobileHeaderSlot,
    documentHeaderSlot, pendingMemoryPages, desktopDocumentFlow, draftChannelMode, provisional,
    onOpenTailDraft, onFocusTailComposer, timelineEditBridgeRef, onHandleApprovalInSidePanel,
    onPromoteCommentToChannel, channel, rosterKnown, unifiedDocumentFlow, activeLiveEdit,
    setActiveLiveEdit, focusedLiveBlockId, setFocusedLiveBlockId, activeLiveInsert, setActiveLiveInsert,
    inlineInsertOwner, timelineListKey, listProgress, setListProgress, listStep, openingVirtuosoReadyKey,
    setOpeningVirtuosoReadyKey, postPaintSecondaryQueriesEnabled, setVisibleInvocationScope,
    agentLaunchQuery, setVisibleAgentScope, precomputedBase, effectiveAgentScopeIds, pageEditsByMessage,
    loadingPageEdits, pageEditsDependency, pageEditsFailed, refetchPageEdits, invocationQueryData,
    timelineById, agentLaunchesByMessage, invocationRejectionsByMessage, stopsByMessage,
    continuationsByMessage, invocationTargetsByMessage, messageTargetEvidence, channelId, rowChannel,
    retryAgentLaunch, launchAnyway, timelineRef, resendRefusedSummon, ownsRefusedSummon, mediaStore,
    handleTimelineRowMount, liveBlockDrafts, activeReductionComposer,
    setActiveReductionComposer, inlineComments, refreshSourceComments, messageById, inlineEditingActiveRef, isRowStreaming,
    openLiveEditBlock, focusSubmittedEdit, closeLiveEditBlock, handleLiveBlockFocusChange,
    closeLiveInsert, commitActiveInsert, stableOnWriteAtBlock, stableOnRerunCommand, stableOnReact,
    stableOnMarkDone, hasOnMarkDone, stableOnEdit, stableOnRecall, stableOnDismissProblem,
    hasOnDismissProblem, stableOnUnsentAction, stableOnOpenThread, stableOnMentionSender,
    stableOnRebornSender, stableOnQuestionnaireAnswer, stableOnOpenAgentTrace, stableOnOpenHumanProfile,
    stableOnOpenInternalAppLink, stableOnMessageExposed, stableOnJumpToMessage,
    stableOnScrollPositionChange, stableOnScrollGesture, stableOnNearTop, stableOnLoadOlder,
    stableOnConsumePrefetchedOlder, stableOnJumpCanLand, timelineVirtuosoRef, timelineScrollRoot,
    setTimelineScrollRootElement, timelineUserGestureRef, postPrependWaitForUpwardGestureRef, olderSkeletonHostRef,
    prependSettlingRef, lastOlderRequestAtRef, prependSettleFramesRef, stableFoldKeyRef,
    openingFillHold, setOpeningFillHold, cancelAutoFillPin, cancelPrependSettle, hasTimelineContent, expandedAutoFoldIds,
    toggleAutoFoldGroup, expandAutoFoldGroup, viewerUserId, mobileCursorRailEnabled, openCursorPopover,
    setOpenCursorPopover, closeCursorPopover, cursorInstancesById, cursorDirectory,
    resolveCursorActorName, workingCursorColors, resolveRemoteDraftPresentation, localCrdtUserColor,
    crdtSessionPool, prewarmBlockCrdt, liveEditCrdtConfig, continuedTurnFailures, rows, liveInstanceById,
    stalledInstanceIds, filteredBlockAliases, commentTargetsByBlockId, persistedWorkByInstance,
    agentCursorsByBlock, humanCursorsByBlock, hostRowIdByBlockKey, commentCursorsByThread,
    tailAgentCursors, effectiveWorkingCursors, memoryOwnerEligibleIds, loadingMemoryTrail,
    pendingPlacement, inlineMemoryEmbedsByMessage, linkedMemoryAssignment, activeLiveMemoryItems,
    remoteInsertDraftsMap, liveInsertVisualAnchorId, prReviewStates, openRedexes, jumpToNextOpenRedex,
    handleQuickCommentBlock, isThread, readingAnchor, canCommentOnRow, startInlineComment,
    effectiveTailSlot, hasSuppressedTailBlock, tailDraftHostRef, tailDraftHost, emptyTailSlotRef,
    openingTailSlotRef, virtuosoTailSlotRef, leadingSuppressedTail, editorAboveReplies, listRows,
    rowsAfterEditor, hasEditorAtEnd, openingFillHoldActive, waitingForPreview, openingDecisionRef,
    initialOpeningAnchor, openingMeasure, setOpeningMeasure, openingMeasureRef, openingLocalOutbox,
    skipTailOpening, stableRowKeyById,
  };
}
