"use client";

import { useSourceComments } from "../document/use-source-comments";
import { canOpenFlowBlockEditor, type TimelineEditBridge } from "@/components/document/document-flow-continuity";
import type { ConversationPage } from "@/components/pages/conversation-page-cards";
import { isExtensionInlinePopover } from "@/lib/extension-embed";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { faceDirectory } from "@/lib/faces/face-directory";
import { errorFromResponse, xmatrixRawResponse } from "@/lib/query/api-client";
import { useQueryClient } from "@tanstack/react-query";
import { liveInsertScopeEditAction, type ChannelFrameVersion } from "@xmatrix/core-mbt";
import {
  channelPresenceInstances,
  faceKey,
  isLiveAgentStatus,
  isLiveOverviewTimeline,
  parseMessageInteraction,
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
  type WorkingPresenceRecord,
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
  type ReactNode,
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
  type DocumentInlinePlacement,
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
import { remoteInsertDraftsByAnchor } from "./live-block-draft-state";
import { collectOpenRedexes, resolveDocumentOpeningAnchor } from "./live-redex-index";
import { type MentionLocalContext } from "./mention-complete";
import { InvocationAccessError } from "./mention-invocation-query";
import {
  holdMessageAttachmentMediaStore,
  letGoMessageAttachmentMediaStore,
  messageAttachmentMediaStoreFor,
} from "./message-attachment-media-store";
import { useIsMobileCursorViewport } from "./mobile-cursor-rail";
import { useMessagePageEdits } from "./page-edit-cards";
import { type PageReferenceScope } from "./page-reference-chip";
import { useChannelForComposer, useRealtimeChannelValue } from "./realtime-channels";
import { blockCommentDraft, type CommentDraftAnchor } from "./reduction-request";
import { buildCommandRerunDraft } from "./repl-command-blocks";
import {
  buildMemoryOwnerEligibleIds,
  computeTimelineRowsAndAttention,
  getPrecomputedTimelineBase,
} from "./timeline-precompute-cache";
import { useTimelineReadingAnchor } from "./timeline-reading-anchor";
import { playSentRowEntrance } from "./timeline-send-rise";
import {
  assignStableTimelineRowKeys,
  expandInvocationScope,
  expandPageEditsScope,
  groupBySourceMessageId,
  shareMapValues,
  useChannelAgentLaunches,
} from "./timeline-view-model";
import { useChannelBlockYjsPool } from "./use-channel-block-yjs-pool";
import { useChannelEvaluationTraces } from "./use-channel-evaluation-traces";
import { ChannelBlockStreamContext } from "./use-channel-live";
import { findTimelineJumpRowIndex, type TimelineJumpTarget } from "./use-message-jump";
import {
  useEvictedWorkingAgentIds,
  useLiveBlockDrafts,
  useWorkingCursors,
} from "./use-working-cursor";
import {
  assignWorkingCursorColors,
  isOpaqueWorkingActorId,
  resolveWorkingCursorColor,
} from "./working-cursor-state";
import { MessageRow } from "./workspace-message-row";
import {
  useStableCallback,
  type MessageRowChannel,
  type MessageRowProps,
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

export type FlowDocumentProps = {
  channel: ChannelSnapshot | null;
  space: SerializedSpace | null;
  token: string | null;
  localContext?: MentionLocalContext | null;
  isJoined: boolean;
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
  onJumpToMessage: (messageId: string, sequence?: number, actorKey?: string, target?: TimelineJumpTarget) => void;
  onMessageExposed: (channelId: string, sequence: number) => void;
  openingJumpTarget?: FlowOpeningTarget;
  highlightMessageId?: string;
  threadRootMessage?: TimelineItem;
  threadRootChannel?: ChannelSnapshot;
  inPageMargin?: boolean;
  forceMobileCursorRail?: boolean;
  compactLayout?: boolean;
  mobileHeaderSlot?: ReactNode;
  documentHeaderSlot?: ReactNode;
  linkedMemoryPages?: readonly ConversationPage[];
  pendingMemoryPages?: readonly FlowLinkedMemoryCandidate[] | null;
  desktopDocumentFlow?: boolean;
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
} & Pick<
  MessageRowProps,
  "onReact" | "onEdit" | "onRecall" | "onDismissProblem" | "onUnsentAction" | "onOpenThread"
  | "onMentionSender" | "onRebornSender" | "onQuestionnaireAnswer" | "onOpenInternalAppLink"
>;

function syncInvMap<T extends { sourceMessageId: string }>(prev: Map<string, T[]>, items: readonly T[] | undefined): Map<string, T[]> {
  return !items?.length ? (prev.size === 0 ? prev : new Map<string, T[]>()) : shareMapValues(prev, groupBySourceMessageId(items));
}

/** Resolve the Flow document, its placements, permissions and editing context. */
export function useFlowDocument(rawProps: FlowDocumentProps) {
  const {
    channel: catalogChannel, space, token, isJoined, loading, timeline, hasOlderMessages,
    olderLoadFailed = false, timelineScrollRef, currentUserIdentityId, openingFrameVersion,
    openingJumpTarget, threadRootMessage, inPageMargin = false, forceMobileCursorRail = false,
    compactLayout = false, linkedMemoryPages, pendingMemoryPages, desktopDocumentFlow = false,
    draftChannelMode = false, provisional = false, channelCreating = false,
    suppressedClientMessageIds, renderTailSlot, pendingCrossSpaceGrantIds,
  } = rawProps;

  const propsRef = useRef(rawProps);
  propsRef.current = rawProps;

  const callbacks = useMemo(() => ({
    onReact: ((...a) => propsRef.current.onReact(...a)) as FlowDocumentProps["onReact"],
    onMarkDone: (channelId: string) => propsRef.current.onMarkDone?.(channelId),
    onEdit: ((...a) => propsRef.current.onEdit(...a)) as FlowDocumentProps["onEdit"],
    onRecall: ((...a) => propsRef.current.onRecall(...a)) as FlowDocumentProps["onRecall"],
    onDismissProblem: (message: TimelineItem) =>
      propsRef.current.onDismissProblem ? propsRef.current.onDismissProblem(message) : Promise.resolve(),
    onUnsentAction: ((...a) => propsRef.current.onUnsentAction(...a)) as FlowDocumentProps["onUnsentAction"],
    onOpenThread: ((...a) => propsRef.current.onOpenThread(...a)) as FlowDocumentProps["onOpenThread"],
    onMentionSender: ((...a) => propsRef.current.onMentionSender(...a)) as FlowDocumentProps["onMentionSender"],
    onRebornSender: ((...a) => propsRef.current.onRebornSender(...a)) as FlowDocumentProps["onRebornSender"],
    onQuestionnaireAnswer: ((...a) => propsRef.current.onQuestionnaireAnswer(...a)) as FlowDocumentProps["onQuestionnaireAnswer"],
    onOpenAgentTrace: ((...a) => propsRef.current.onOpenAgentTrace(...a)) as FlowDocumentProps["onOpenAgentTrace"],
    onOpenHumanProfile: ((...a) => propsRef.current.onOpenHumanProfile(...a)) as FlowDocumentProps["onOpenHumanProfile"],
    onOpenInternalAppLink: ((...a) => propsRef.current.onOpenInternalAppLink?.(...a) ?? false) as NonNullable<FlowDocumentProps["onOpenInternalAppLink"]>,
    onMessageExposed: ((...a) => propsRef.current.onMessageExposed(...a)) as FlowDocumentProps["onMessageExposed"],
    onJumpToMessage: ((...a) => propsRef.current.onJumpToMessage(...a)) as FlowDocumentProps["onJumpToMessage"],
    onScrollPositionChange: ((...a) => propsRef.current.onScrollPositionChange(...a)) as FlowDocumentProps["onScrollPositionChange"],
    onScrollGesture: () => propsRef.current.onScrollGesture(),
    onNearTop: () => propsRef.current.onNearTop(),
    onLoadOlder: () => (propsRef.current.onLoadOlder ? propsRef.current.onLoadOlder() : propsRef.current.onNearTop()),
    onConsumePrefetchedOlder: () => Boolean(propsRef.current.onConsumePrefetchedOlder?.()),
    onJumpCanLand: () => propsRef.current.onJumpCanLand?.(),
    onInlineDraftOpenChange: (open: boolean) => propsRef.current.onInlineDraftOpenChange?.(open),
    onInlineDraftStateChange: (state: {
      readonly editOpen: boolean;
      readonly insertOpen: boolean
    }) =>
      propsRef.current.onInlineDraftStateChange?.(state),
  }), []);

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
    isJoined && !provisional && !inPageMargin && messageById.size ? channel?.id : undefined,
    token, messageById, precomputedBase.inlineComments, timelineScrollRoot, openingFrameVersion?.history?.contentRevision,
  );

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
    const prev = expandedInvocationScopeRef.current.channelId === channel?.id ? expandedInvocationScopeRef.current.ids : undefined;
    const hasPinned = Boolean(
      activeLiveEdit?.blockId || focusedLiveBlockId || suppressedClientMessageIds?.size || inlineInsertOwner.suppressedIds.size,
    );
    const scopedVisibleIds = hasPinned
      ? [
          ...(visibleInvocationIds ?? []),
          ...(activeLiveEdit?.blockId ? [activeLiveEdit.blockId] : []),
          ...(focusedLiveBlockId ? [focusedLiveBlockId] : []),
          ...(suppressedClientMessageIds ? [...suppressedClientMessageIds] : []),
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

  const pageEditsState = useMessagePageEdits(
    isLiveOverviewFlow ? null : (channel?.id ?? null),
    token, effectiveAgentScopeIds, openingFrameVersion?.history?.contentRevision, openingFrameVersion?.visitId,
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
  const timelineById = useMemo(() => new Map(timeline.map((m) => [m.messageId || m.id, m] as const)), [timeline]);

  const heldInvocationMapsRef = useRef<{
    launches: Map<string, SerializedAgentLaunch[]>;
    rejections: Map<string, SerializedAgentInvocationRejection[]>;
    stops: Map<string, SerializedAgentStop[]>;
    continuations: Map<string, SerializedAgentContinuation[]>;
    targets: Map<string, NonNullable<AgentInvocationQueryPage["targets"]>>;
    evidence: Map<string, { executions: NonNullable<AgentInvocationQueryPage["executions"]> }>;
  }>({
    launches: new Map(), rejections: new Map(), stops: new Map(),
    continuations: new Map(), targets: new Map(), evidence: new Map(),
  });
  const invocationMaps = useMemo(() => {
    const held = heldInvocationMapsRef.current;
    held.launches = syncInvMap(held.launches, invocationQueryData?.launches);
    held.rejections = syncInvMap(held.rejections, invocationQueryData?.rejections);
    held.stops = syncInvMap(held.stops, invocationQueryData?.stops);
    held.continuations = syncInvMap(held.continuations, invocationQueryData?.continuations);
    held.targets = syncInvMap(held.targets, invocationQueryData?.targets);
    held.evidence = !invocationQueryData?.executions?.length
      ? (held.evidence.size === 0 ? held.evidence : new Map())
      : shareMapValues(
          held.evidence,
          new Map([...groupBySourceMessageId(invocationQueryData.executions)].map(([k, executions]) => [k, { executions }] as const)),
        );
    return { ...held };
  }, [invocationQueryData]);

  const channelId = channel?.id;
  const channelSpaceId = channel?.spaceId;
  const rowChannel = useMemo<MessageRowChannel | null>(
    () => (channelId && channelSpaceId ? { id: channelId, spaceId: channelSpaceId } : null),
    [channelId, channelSpaceId],
  );

  const postInvocation = useCallback(async (url: string, payload: Record<string, unknown>) => {
    if (!token || !channelId) return;
    const response = await xmatrixRawResponse(url, {
      method: "POST", cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw await errorFromResponse(response);
    await refetchAgentLaunches();
  }, [channelId, refetchAgentLaunches, token]);

  const retryAgentLaunch = useCallback(
    (launch: SerializedAgentLaunch) => channelId ? postInvocation(WEB_PROXY_ROUTES.agent_launch_retry(launch.launchId), { channelId }) : Promise.resolve(),
    [channelId, postInvocation],
  );
  const launchAnyway = useCallback(
    (messageId: string, body: string, sourceMention: string) =>
      channelId ? postInvocation(WEB_PROXY_ROUTES.channel_message_launch_anyway(channelId, messageId), {
        body,
        sourceMention,
      }) : Promise.resolve(),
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
  const answerAgentlessMessage = useCallback(async (sourceMessageId: string, harness: string) => {
    const source = timelineRef.current.find((i) => i.messageId === sourceMessageId);
    if (!source?.own || !channelId) return false;
    try {
      const plan = parseMessageInteraction(source.body);
      if (plan.launches.length > 0) {
        await launchAnyway(sourceMessageId, source.body, plan.launches[0]!.text);
      } else {
        await postInvocation(WEB_PROXY_ROUTES.channel_message_launch_choice(channelId, sourceMessageId), {
          body: source.body,
          harness,
          ask: true,
        });
      }
      return true;
    } catch {
      return false;
    }
  }, [channelId, launchAnyway, postInvocation]);
  const ownsRefusedSummon = useCallback(
    (sourceMessageId: string) => timelineRef.current.find((i) => i.messageId === sourceMessageId)?.own === true,
    [],
  );

  const mediaStore = useMemo(
    () => messageAttachmentMediaStoreFor({
      channelId: channel?.id ?? null,
      viewerId: currentUserIdentityId,
      authenticated: token !== null,
    }),
    [channel?.id, currentUserIdentityId, token],
  );
  useLayoutEffect(() => {
    holdMessageAttachmentMediaStore(mediaStore);
    return () => letGoMessageAttachmentMediaStore(mediaStore);
  }, [mediaStore]);

  const handleTimelineRowMount = useCallback((row: HTMLDivElement | null) => {
    if (row?.dataset.timelineRiseRow === "sent") playSentRowEntrance(timelineScrollRef.current, row);
  }, [timelineScrollRef]);

  const composeContext = useContext(DocumentComposeActionsContext);
  const blockStreamStore = useContext(ChannelBlockStreamContext);
  const liveBlockDrafts = useLiveBlockDrafts();
  const [activeReductionComposer, setActiveReductionComposer] = useState<CommentDraftAnchor | null>(null);
  const inlineEditingActiveRef = useRef(false);
  inlineEditingActiveRef.current = Boolean(focusedLiveBlockId || activeLiveEdit || activeLiveInsert || activeReductionComposer);

  const prevChannelScopeRef = useRef({ channelId: channel?.id, unified: unifiedDocumentFlow });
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
    callbacks.onInlineDraftOpenChange(editOpen || insertOpen);
    callbacks.onInlineDraftStateChange({ editOpen, insertOpen });
  }, [activeLiveEdit, activeLiveInsert, focusedLiveBlockId, callbacks]);
  useEffect(() => () => {
    callbacks.onInlineDraftOpenChange(false);
    callbacks.onInlineDraftStateChange({ editOpen: false, insertOpen: false });
  }, [callbacks]);

  const isRowStreaming = useCallback(
    (item: TimelineItem) => Boolean(item.writing || (item.messageId && blockStreamStore?.isStreaming(item.messageId, item.entityVersion))),
    [blockStreamStore],
  );
  const openLiveEditBlock = useStableCallback((
    blockId: string,
    caret?: LiveBlockCaretTarget,
    initialBodyOverride?: string,
    initialBaselineBody?: string,
    initialFiles?: readonly File[],
  ): boolean => {
    if (!canOpenFlowBlockEditor(timelineById.get(blockId), Boolean(initialFiles?.length), isRowStreaming)) return false;
    setActiveLiveInsert(null);
    setActiveLiveEdit({
      blockId, caret,
      ...(initialBodyOverride !== undefined ? { initialBodyOverride } : {}),
      ...(initialBaselineBody !== undefined ? { initialBaselineBody } : {}),
      ...(initialFiles?.length ? { initialFiles } : {}),
      seed: (inlineSeedRef.current += 1),
    });
    return true;
  });
  const focusSubmittedEdit = useStableCallback((blockId: string, offset: number, body?: string) => {
    openLiveEditBlock(blockId, { kind: "offset", offset }, body, body);
  });
  const closeLiveEditBlock = useStableCallback((blockId?: string) => {
    setActiveLiveEdit((cur) => (!blockId || cur?.blockId === blockId ? null : cur));
    setFocusedLiveBlockId((cur) => (!blockId || cur === blockId ? null : cur));
  });
  const handleLiveBlockFocusChange = useStableCallback((blockId: string, focused: boolean) => {
    setFocusedLiveBlockId((cur) => (focused ? blockId : cur === blockId ? null : cur));
    if (!focused) setActiveLiveEdit((cur) => (cur?.blockId === blockId ? null : cur));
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
    const rerunDraft = message.messageId ? buildCommandRerunDraft(message) : null;
    if (rerunDraft && message.messageId) {
      openLiveInsert({
        anchorBlockId: message.messageId,
        placement: "after",
        initialBody: rerunDraft.initialText,
      });
    }
  });

  const timelineVirtuosoRef = useRef<VirtuosoHandle | null>(null);
  const timelineUserGestureRef = useRef(false);
  const postPrependWaitForUpwardGestureRef = useRef(false);
  const olderSkeletonHostRef = useRef<HTMLDivElement | null>(null);
  const prependSettlingRef = useRef(false);
  const lastOlderRequestAtRef = useRef(0);
  const prependSettleFramesRef = useRef<{ f1: number; f2: number }>({ f1: 0, f2: 0 });
  const stableFoldKeyRef = useRef<{ channelId?: string; byMemberId: Map<string, string> }>({ byMemberId: new Map() });
  const [openingFillHold, setOpeningFillHold] = useState<{ listKey: string; holding: boolean }>({ listKey: "", holding: false });
  const cancelAutoFillPin = useCallback(() => {}, []);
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
  const updateAutoFoldGroup = useCallback((groupId: string, toggle: boolean) => {
    setExpandedAutoFold((cur) => {
      const base = cur.channelId === channel?.id ? cur.ids : new Set<string>();
      if (!toggle && base.has(groupId)) return cur;
      const next = new Set(base);
      if (toggle && next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return { channelId: channel?.id, ids: next };
    });
  }, [channel?.id]);
  const toggleAutoFoldGroup = useCallback((groupId: string) => updateAutoFoldGroup(groupId, true), [updateAutoFoldGroup]);
  const expandAutoFoldGroup = useCallback((groupId: string) => updateAutoFoldGroup(groupId, false), [updateAutoFoldGroup]);

  const viewerUserId = currentUserIdentityId.replace(/^user:/, "");
  const isMobileCursorViewport = useIsMobileCursorViewport();
  const mobileCursorRailEnabled = (forceMobileCursorRail || isMobileCursorViewport) && !inPageMargin;
  const [openCursorPopover, setOpenCursorPopover] = useState<{
    point: { x: number; y: number };
    mobileAnchor?: { centerX: number; centerY: number; actorKey?: string };
    details: CursorInstanceDetails;
  } | null>(null);
  useEffect(() => { setOpenCursorPopover(null); }, [channel?.id]);
  const closeCursorPopover = useCallback(() => setOpenCursorPopover(null), []);

  const cursorInstancesById = useMemo(
    () => new Map<string, ReturnType<typeof channelPresenceInstances>[number]>(
      channelPresenceInstances(channel?.presence).map((inst) => [inst.id, inst] as const),
    ),
    [channel?.presence],
  );
  const heldCursorDirectoryRef = useRef<{
    readonly names: Map<string, string>;
    readonly faces: Map<string, FaceOf>
  } | null>(null);
  const cursorDirectory = useMemo(() => {
    const names = new Map<string, string>(precomputedBase.timelineSenderNames);
    const faces = new Map<string, FaceOf>(precomputedBase.timelineSenderFaces);
    const setCleanName = (key: string, value: string | undefined) => {
      const clean = value?.trim().replace(/^@+/, "") ?? "";
      if (clean && !isOpaqueWorkingActorId(clean)) names.set(key, clean);
    };
    for (const member of space?.members ?? []) {
      const display = member.name || member.handle;
      setCleanName(`user:${member.userId}`, display);
      faces.set(`user:${member.userId}`, { kind: "user", id: member.userId, name: display || "Member" });
    }
    for (const instance of channelPresenceInstances(channel?.presence)) {
      const base = (instance.agentName || instance.label || instance.registration?.harness || "").trim().replace(/^@+/, "");
      const ordinal = instance.channelInstanceId?.trim();
      const formatted = base && !isOpaqueWorkingActorId(base)
        ? (!ordinal || base.endsWith(`:${ordinal}`) ? base : `${base}:${ordinal}`)
        : undefined;
      setCleanName(`agent:${instance.id}`, formatted);
      faces.set(`agent:${instance.id}`, {
        kind: "agent", id: instance.id, name: formatted || base || "Agent",
        harness: instance.registration?.harness ?? null,
      });
    }
    const prev = heldCursorDirectoryRef.current;
    if (prev && sameValue(prev.names, names) && sameValue(prev.faces, faces)) return prev;
    return (heldCursorDirectoryRef.current = { names, faces });
  }, [channel?.presence, precomputedBase, space?.members]);

  const resolveCursorActorName = useCallback(
    (record: (typeof workingCursors)[number]) => cursorDirectory.names.get(`${record.actor.kind}:${record.actor.id}`),
    [cursorDirectory],
  );
  const heldWorkingCursorColorsRef = useRef<ReturnType<typeof assignWorkingCursorColors> | null>(null);
  const workingCursorColors = useMemo(() => {
    let allRecords: readonly WorkingPresenceRecord[] = workingCursors;
    if (channel) {
      const seenAgentIds = new Set(workingCursors.filter((r) => r.actor.kind === "agent").map((r) => r.actor.id));
      const extraOnline: WorkingPresenceRecord[] = [];
      for (const inst of channelPresenceInstances(channel.presence)) {
        if (!isLiveAgentStatus(inst.status) || seenAgentIds.has(String(inst.id))) continue;
        const since = Date.parse(inst.connectedAt || inst.lastSeenAt || "");
        const name = inst.channelInstanceId ? `${inst.agentName}:${inst.channelInstanceId}` : (inst.label || inst.agentName);
        extraOnline.push({
          actor: { kind: "agent", id: String(inst.id), ...(name ? { name } : {}) },
          verb: "idle",
          since: Number.isFinite(since) ? since : 0,
        });
      }
      if (extraOnline.length > 0) allRecords = [...workingCursors, ...extraOnline];
    }
    const next = assignWorkingCursorColors(allRecords, { resolveActorName: resolveCursorActorName });
    const prev = heldWorkingCursorColorsRef.current;
    return prev && sameValue(prev, next) ? prev : (heldWorkingCursorColorsRef.current = next);
  }, [channel, workingCursors, resolveCursorActorName]);

  const resolveRemoteDraftPresentation = useCallback((draft: LiveBlockDraftRecord) => {
    const key = `user:${draft.actor.id}`;
    const label = draft.actor.name?.trim() || cursorDirectory.names.get(key) || "Collaborator";
    const face: FaceOf = cursorDirectory.faces.get(key) ?? { kind: "user", id: draft.actor.id, name: label };
    const color = resolveWorkingCursorColor({ kind: "user", id: draft.actor.id, name: label }, workingCursorColors);
    return { label, face, color };
  }, [cursorDirectory, workingCursorColors]);

  const resolveCrdtCursorFace = useStableCallback(
    (peerUser: PageCursorAwarenessUser): PageCursorRenderOptions | undefined => {
      const actorKind = peerUser.kind === "agent" ? "agent" : "user";
      const face: FaceOf | null =
        (peerUser.id ? cursorDirectory.faces.get(`${actorKind}:${peerUser.id}`) : undefined)
        ?? (actorKind === "agent"
          ? { kind: "agent", name: peerUser.name ?? "Agent", harness: peerUser.harness ?? null, id: peerUser.id ?? null }
          : peerUser.id ? { kind: "user", id: peerUser.id, name: peerUser.name ?? "Someone" } : null);
      if (!face) return undefined;
      const imageUrl = staticFace(face)?.imageUrl
        ?? (face.kind === "user" || face.kind === "agent"
          ? faceDirectory.get(faceKey(face))?.imageUrl ?? null
          : face.kind === "external" ? face.imageUrl ?? null : null);
      return { face, imageUrl };
    },
  );
  const viewerDisplayName = cursorDirectory.names.get(`user:${viewerUserId}`) ?? "You";
  const localCrdtUserColor = useMemo(
    () => resolveWorkingCursorColor({
      kind: "user",
      id: viewerUserId,
      name: viewerDisplayName,
    }, workingCursorColors),
    [viewerDisplayName, viewerUserId, workingCursorColors],
  );
  const { pool: crdtSessionPool, prewarmBlock: prewarmBlockCrdt } = useChannelBlockYjsPool({
    spaceId: channel?.spaceId,
    channelId: channel?.id,
    token,
    viewerUserId,
    viewerDisplayName,
    localCrdtUserColor,
  });
  const liveEditCrdtConfig = useMemo<LiveBlockCrdtSessionConfig | undefined>(
    () => channel?.id && token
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

  const readerLocale = useReaderLocale();
  const evaluationTraces = useChannelEvaluationTraces(channel?.id, token, !draftChannelMode && postPaintSecondaryQueriesEnabled);
  const heldRowsRef = useRef<TimelineItem[]>([]);
  const attention = useMemo(
    () => computeTimelineRowsAndAttention({
      timeline, precomputedBase, inlineComments, suppressedClientMessageIds,
      liveInsertSuppressedIds: inlineInsertOwner.suppressedIds, inPageMargin, workingCursors,
      evictedWorkingAgentIds, channel, rosterKnown, expandedAutoFoldIds, cursorDirectory,
      workingCursorColors, viewerUserId, hasOlderMessages, evaluationTraces, heldRowsRef,
      locale: readerLocale,
    }),
    [
      timeline, precomputedBase, inlineComments, suppressedClientMessageIds, inlineInsertOwner.suppressedIds,
      inPageMargin, workingCursors, evictedWorkingAgentIds, channel, rosterKnown, expandedAutoFoldIds,
      cursorDirectory, workingCursorColors, viewerUserId, hasOlderMessages, evaluationTraces, readerLocale,
    ],
  );
  const { rows, editorIndex, filteredBlockAliases, agentCursorsByBlock, liveMemoryCursors } = attention;
  const memoryOwnerEligibleIds = useMemo(
    () => (rows === precomputedBase.restingRows ? precomputedBase.restingMemoryOwnerEligibleIds : buildMemoryOwnerEligibleIds(rows)),
    [precomputedBase, rows],
  );
  const memoryEmbeds = useTimelineMemoryEmbeds({
    channelId: channel?.id ?? null,
    spaceId: channel?.spaceId ?? space?.id ?? null,
    token,
    inPageMargin,
    suppressMemoryEmbeds: isLiveOverviewFlow,
    timeline,
    hasOlderMessages,
    ownerEligibleIds: memoryOwnerEligibleIds,
    pageEditsByMessage: pageEditsState.pageEditsByMessage,
    linkedMemoryPages,
    pendingMemoryPages,
    liveMemoryCursors,
  });

  const remoteInsertDraftsMap = useMemo(() => remoteInsertDraftsByAnchor(liveBlockDrafts, viewerUserId, rows), [liveBlockDrafts, viewerUserId, rows]);
  const liveInsertVisualAnchorId = useMemo(
    () => (activeLiveInsert
      ? (resolveVisualInsertAnchorId(
          rows,
          activeLiveInsert.placement === "under" ? { underBlockId: activeLiveInsert.anchorBlockId } : { afterBlockId: activeLiveInsert.anchorBlockId },
        ) ?? activeLiveInsert.anchorBlockId)
      : undefined),
    [activeLiveInsert, rows],
  );
  const openRedexes = useMemo(() => collectOpenRedexes(rows, {
    viewerUserId,
    pendingCrossSpaceGrantIds,
    locale: readerLocale,
  }), [rows, viewerUserId, pendingCrossSpaceGrantIds, readerLocale]);
  const activeCursorBlockIds = useMemo(() => {
    const ids = new Set<string>();
    for (const [blockId, placed] of agentCursorsByBlock) {
      if (placed.some((entry) => !entry.resting)) ids.add(blockId);
    }
    return ids;
  }, [agentCursorsByBlock]);
  const openingTargetRowIndex = useMemo(
    () => (openingJumpTarget?.messageId ? findTimelineJumpRowIndex(rows, openingJumpTarget.messageId, filteredBlockAliases) : -1),
    [filteredBlockAliases, openingJumpTarget?.messageId, rows],
  );
  const openingAnchor = useMemo(
    () => resolveDocumentOpeningAnchor({
      edit: openingJumpTarget?.editedAt ? {
        body: rows[openingTargetRowIndex]?.body ?? "",
        start: rows[openingTargetRowIndex]?.messageId === openingJumpTarget.messageId ? openingJumpTarget.editStart : undefined,
      } : undefined,
      rows, openRedexes, activeCursorBlockIds,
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
    callbacks.onJumpToMessage(openRedexes[idx]!.blockId);
  }, [openRedexes, callbacks]);

  const handleQuickCommentBlock = useCallback((target: TimelineItem) => {
    if (!target.messageId) return;
    const rawBody = target.body ?? "";
    const quote = (rawBody.split(/\r?\n/u).find((line) => line.trim().length > 0)?.trim() ?? "").slice(0, 72);
    if (!quote) return;
    const start = rawBody.indexOf(quote);
    const range: CommentDraftAnchor["range"] = start >= 0
      ? { start, end: start + quote.length }
      : { start: 0, end: Math.min(rawBody.length, quote.length) };
    setActiveReductionComposer(blockCommentDraft(target.messageId, rawBody, { quote, range }));
  }, []);

  const isThread = Boolean(channel && isThreadChannel(channel));
  const readingAnchor = useTimelineReadingAnchor(timelineScrollRoot);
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
  const hasSuppressedTailBlock = Boolean(suppressedClientMessageIds?.size);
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
  const listRows = useMemo(
    () => (editorAboveReplies && !leadingSuppressedTail ? rows.slice(0, editorIndex) : rows),
    [editorAboveReplies, editorIndex, leadingSuppressedTail, rows],
  );
  const rowsAfterEditor = useMemo(() => rows.slice(listRows.length), [listRows.length, rows]);
  const hasEditorAtEnd = Boolean(effectiveTailSlot && !editorAboveReplies);

  const settledEmptyListKeyRef = useRef<string | null>(null);
  if (settledEmptyListKeyRef.current !== null && settledEmptyListKeyRef.current !== timelineListKey) {
    settledEmptyListKeyRef.current = null;
  }
  if (!draftChannelMode && channel?.id && rows.length === 0 && (hasSuppressedTailBlock || (!loading && (catalogChannel?.messageCount ?? 0) === 0))) {
    settledEmptyListKeyRef.current = timelineListKey;
  }
  const openingFillHoldActive = openingFillHold.listKey === timelineListKey && openingFillHold.holding && hasOlderMessages && !olderLoadFailed && !inPageMargin;
  const waitingForPreview = !inPageMargin && openingJumpTarget?.source === "preview"
    && openingTargetRowIndex < 0 && hasOlderMessages && !olderLoadFailed
    && openingJumpTarget.sequence !== undefined && !timeline.some((item) => item.messageId === openingJumpTarget.messageId);
  const openingDecisionRef = useRef<{ listKey: string; anchor: typeof openingAnchor } | null>(null);
  if (rows.length === 0 && openingDecisionRef.current?.listKey === timelineListKey) {
    openingDecisionRef.current = null;
  } else if (rows.length > 0 && !waitingForPreview && (openingDecisionRef.current?.listKey !== timelineListKey || openingFillHoldActive)) {
    openingDecisionRef.current = { listKey: timelineListKey, anchor: openingAnchor };
  }
  const initialOpeningAnchor = openingDecisionRef.current?.listKey === timelineListKey ? openingDecisionRef.current.anchor : openingAnchor;
  const [openingMeasure, setOpeningMeasure] = useState<OpeningRowMeasure | null>(null);
  const openingMeasureRef = useRef<OpeningRowMeasure | null>(null);
  if (openingMeasureRef.current && openingMeasureRef.current.listKey !== timelineListKey) openingMeasureRef.current = null;

  const openingLocalOutbox = channelCreating && timeline.length > 0 && timeline.every((item) => item.own && item.sendStatus && !item.messageId);
  const skipTailOpening =
    (isExtensionInlinePopover() && initialOpeningAnchor.useTailOpening)
    || leadingSuppressedTail || editorAboveReplies || openingLocalOutbox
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
    props: rawProps,
    callbacks,
    channel,
    rosterKnown,
    unifiedDocumentFlow,
    activeLiveEdit,
    setActiveLiveEdit,
    focusedLiveBlockId,
    setFocusedLiveBlockId,
    activeLiveInsert,
    setActiveLiveInsert,
    inlineInsertOwner,
    timelineListKey,
    listProgress,
    setListProgress,
    listStep,
    openingVirtuosoReadyKey,
    setOpeningVirtuosoReadyKey,
    postPaintSecondaryQueriesEnabled,
    setVisibleInvocationScope,
    agentLaunchQuery,
    setVisibleAgentScope,
    precomputedBase,
    effectiveAgentScopeIds,
    ...pageEditsState,
    invocationQueryData,
    timelineById,
    invocationMaps,
    channelId,
    rowChannel,
    retryAgentLaunch,
    launchAnyway,
    timelineRef,
    resendRefusedSummon,
    answerAgentlessMessage,
    ownsRefusedSummon,
    mediaStore,
    handleTimelineRowMount,
    liveBlockDrafts,
    activeReductionComposer,
    setActiveReductionComposer,
    inlineComments,
    refreshSourceComments,
    messageById,
    inlineEditingActiveRef,
    isRowStreaming,
    openLiveEditBlock,
    focusSubmittedEdit,
    closeLiveEditBlock,
    handleLiveBlockFocusChange,
    closeLiveInsert,
    commitActiveInsert,
    stableOnWriteAtBlock,
    stableOnRerunCommand,
    timelineVirtuosoRef,
    timelineScrollRoot,
    setTimelineScrollRootElement,
    timelineUserGestureRef,
    postPrependWaitForUpwardGestureRef,
    olderSkeletonHostRef,
    prependSettlingRef,
    lastOlderRequestAtRef,
    prependSettleFramesRef,
    stableFoldKeyRef,
    openingFillHold,
    setOpeningFillHold,
    cancelAutoFillPin,
    cancelPrependSettle,
    hasTimelineContent,
    expandedAutoFoldIds,
    toggleAutoFoldGroup,
    expandAutoFoldGroup,
    viewerUserId,
    mobileCursorRailEnabled,
    openCursorPopover,
    setOpenCursorPopover,
    closeCursorPopover,
    cursorInstancesById,
    cursorDirectory,
    resolveCursorActorName,
    workingCursorColors,
    resolveRemoteDraftPresentation,
    localCrdtUserColor,
    crdtSessionPool,
    prewarmBlockCrdt,
    liveEditCrdtConfig,
    continuedTurnFailures: precomputedBase.continuedTurnFailures,
    handoffSuccessorReplies: precomputedBase.handoffSuccessorReplies,
    ...attention,
    memoryOwnerEligibleIds,
    ...memoryEmbeds,
    remoteInsertDraftsMap,
    liveInsertVisualAnchorId,
    prReviewStates: precomputedBase.prReviewStates,
    openRedexes,
    jumpToNextOpenRedex,
    handleQuickCommentBlock,
    isThread,
    readingAnchor,
    canCommentOnRow,
    startInlineComment,
    effectiveTailSlot,
    hasSuppressedTailBlock,
    tailDraftHostRef,
    tailDraftHost,
    emptyTailSlotRef,
    openingTailSlotRef,
    virtuosoTailSlotRef,
    leadingSuppressedTail,
    editorAboveReplies,
    listRows,
    rowsAfterEditor,
    hasEditorAtEnd,
    openingFillHoldActive,
    waitingForPreview,
    openingDecisionRef,
    initialOpeningAnchor,
    openingMeasure,
    setOpeningMeasure,
    openingMeasureRef,
    openingLocalOutbox,
    skipTailOpening,
    stableRowKeyById,
  };
}
