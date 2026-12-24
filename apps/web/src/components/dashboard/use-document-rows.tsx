"use client";

import {
  computeMergedBlockBody,
  findAdjacentCoEditableRow,
  isCoEditableFlowRow,
} from "@/components/document/document-flow-continuity";
import { paragraphJoin } from "@/components/document/document-range";
import { useDocumentTransactions } from "@/components/document/use-document-transactions";
import { useFlowAllSelection } from "@/components/document/use-flow-all-selection";
import { ErrorSlip } from "@/components/ui/error-notice";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { cn } from "@/lib/utils";
import {
  type FaceOf,
  type LiveBlockDraftRecord,
  type SerializedAgentContinuation,
  type SerializedAgentInvocationRejection,
  type SerializedAgentLaunch,
  type SerializedAgentStop,
} from "@xmatrix/protocol";
import {
  memo,
  useCallback,
  useMemo,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { sameValue, shareByKey } from "../../lib/same-value";
import { resolveBlockCursorAssignment, selectProjectedRowCursors } from "./channel-attention-projection";
import { isPendingHumanCoEdit } from "./coedit-inline-trace";
import { extractWorkingPresenceSelection } from "./collaborative-selection";
import { blockFoldGroupId } from "./collapsible-block-fold";
import { ConnectorCallsFoldRow } from "./connector-calls-fold-row";
import { timelineItemActivity } from "./conversation-activity-rows";
import { buildBoundEditOptions, resolveBoundTimelineItem } from "./document-block-controls";
import { FlowTimelineMemoryHeader } from "./flow-linked-memory";
import { remoteEditDraftForBlock } from "./live-block-draft-state";
import { RemoteLiveInsertBlock } from "./live-block-slots";
import { channelMentionCandidates } from "./mention-complete";
import {
  buildMentionReadMessageScope,
  type ChannelBlockInvocationSource,
  type MentionReadChannelScope,
} from "./mention-read-chip";
import {
  buildMentionReadIndex,
  machineOfflineMentionSubjects,
  withInvocationMentionTargets,
  type MentionReadIndex,
} from "./mention-read-state";
import { channelWaitingMessageId } from "./message-needs-you-bar";
import { OlderMessagesSkeletonSlot } from "./message-row-chrome";
import { type ReadingFocusDescriptor } from "./message-row-selection-hooks";
import {
  buildMobileHumanCursorPopover,
  useMobileCaretPositions,
  useMobileInspectedCaretHighlight,
  type MobileCursorRailItem,
} from "./mobile-cursor-rail";
import { buildMobileRailAnchorPoint } from "./mobile-cursor-rail-layout";
import { commentItemIdentity } from "./reduction-request";
import { isReplCommandBlock, parseGoalCommandStatement } from "./repl-command-blocks";
import {
  DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME,
  MESSAGE_COLUMN_CLASS_NAME,
  MESSAGE_JUMP_HIGHLIGHT_CLASS_NAME,
  MESSAGE_ROW_CLASS_NAME,
  TIMELINE_TOP_PADDING_CLASS_NAME,
} from "./row-frames";
import { PrLifecycleFoldRow } from "./timeline-auto-fold-rows";
import { buildTimelineMobileCaretSignature, buildTimelineMobileCursorRailItems } from "./timeline-mobile-cursor-rail";
import { mayStartCommand } from "./timeline-precompute-cache";
import { isStopCommand, messageAnchorId } from "./timeline-view-model";
import { resolveUsageLimitHandoffLiveState, stalledTurnNoticeInfoOf, type UsageLimitHandoffLiveState } from "./turn-failure";
import { useChannelInlineComments } from "./use-channel-inline-comments";
import { type useDocumentViewport } from "./use-document-viewport";
import { TIMELINE_ARRIVAL_FRESH_MS, type MountedMessageRowProps, type useFlowDocument } from "./use-flow-document";
import { useRecentOffscreenUpdates, useWorkingCursorViewportPartition } from "./use-working-cursor";
import {
  BlockAttachedCursors,
  collectBlockAttachedCursors,
  type BlockAttachedCursorItem,
} from "./working-cursor-row";
import {
  buildOffscreenActivityItems,
  collaborativeSelectionsForBlock,
  isOpaqueWorkingActorId,
  resolveWorkingCursorColor,
} from "./working-cursor-state";
import {
  LiveBlockEditorWithCompose,
  MessageRow,
  RowCursorContext,
  TIMELINE_ROW_ID_ATTRIBUTE,
  toCursorFlagActor,
  type CursorFlagClickActor,
} from "./workspace-message-row";
import { useStableCallback } from "./workspace-shell-helpers";
import { isHumanReadOnlyBlock, type TimelineItem } from "./workspace-shell-message-model";

const NO_LAUNCHES: readonly SerializedAgentLaunch[] = [];
const NO_REJECTIONS: readonly SerializedAgentInvocationRejection[] = [];
const NO_CONTINUATIONS: readonly SerializedAgentContinuation[] = [];
const NO_STOPS: readonly SerializedAgentStop[] = [];
const PLACEMENT_OPTIONS = [["under", "Under block"], ["after", "After block"]] as const;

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
  readonly handoffLiveState: UsageLimitHandoffLiveState | undefined;
  readonly insideFold?: boolean;
  readonly blockFoldExpanded?: boolean;
  readonly renderConnectorGroup?: MountedMessageRowProps["renderConnectorGroup"];
  readonly renderRow: (props: TimelineVirtualRowProps) => ReactNode;
}

const TimelineVirtualRow = memo(function TimelineVirtualRow(props: TimelineVirtualRowProps) {
  return props.renderRow(props);
});

function FoldAttachedCursors({
  blockId,
  cursors,
  compactLayout,
  inPageMargin,
  insideFold,
  onCursorClick,
}: {
  readonly blockId: string;
  readonly cursors: readonly BlockAttachedCursorItem[];
  readonly compactLayout: boolean;
  readonly inPageMargin: boolean;
  readonly insideFold?: boolean;
  readonly onCursorClick: (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => void;
}) {
  if (cursors.length === 0) return null;
  const compact = compactLayout || inPageMargin;
  return (
    <div
      className={cn(
        !compact && !insideFold && DOCUMENT_COLUMN_CLASS_NAME,
        insideFold
          ? (compactLayout ? "pl-3 pr-5" : "pl-3 pr-[var(--mobile-content-inset,1.75rem)] md:pr-[var(--app-doc-inset,1.25rem)]")
          : (compact ? "px-5" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]"),
        "pb-0.5",
      )}
    >
      <BlockAttachedCursors blockId={blockId} cursors={cursors} onCursorClick={onCursorClick} />
    </div>
  );
}

/** Bind cursors, comments and editing commands to the document renderers. */
export function useDocumentRows(
  model: ReturnType<typeof useFlowDocument>,
  viewport: ReturnType<typeof useDocumentViewport>,
) {
  const { props, callbacks, invocationMaps } = model;
  const {
    channel: catalogChannel,
    space,
    token,
    localContext,
    isJoined,
    timeline,
    hasWorkDock,
    hasOlderMessages,
    olderLoadFailed = false,
    error,
    onDismissError,
    timelineScrollRef,
    onRunChannelCommand,
    currentUserIdentityId,
    writeTargetMessageId,
    reborningSenderKeys,
    onOpenPage,
    openingFrameVersion,
    highlightMessageId,
    threadRootMessage,
    threadRootChannel,
    inPageMargin = false,
    compactLayout = false,
    mobileHeaderSlot,
    documentHeaderSlot,
    provisional = false,
    onFocusTailComposer,
    onHandleApprovalInSidePanel,
    onPromoteCommentToChannel,
  } = props;
  const {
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
    postPaintSecondaryQueriesEnabled,
    agentLaunchQuery,
    precomputedBase,
    pageEditsByMessage,
    invocationQueryData,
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
    isRowStreaming,
    openLiveEditBlock,
    focusSubmittedEdit,
    closeLiveEditBlock,
    handleLiveBlockFocusChange,
    closeLiveInsert,
    commitActiveInsert,
    stableOnWriteAtBlock,
    stableOnRerunCommand,
    timelineScrollRoot,
    timelineUserGestureRef,
    olderSkeletonHostRef,
    expandedAutoFoldIds,
    toggleAutoFoldGroup,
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
    continuedTurnFailures,
    handoffSuccessorReplies,
    rows,
    liveInstanceById,
    stalledInstanceIds,
    filteredBlockAliases,
    persistedWorkByInstance,
    agentCursorsByBlock,
    humanCursorsByBlock,
    hostRowIdByBlockKey,
    commentCursorsByThread,
    tailAgentCursors,
    effectiveWorkingCursors,
    loadingMemoryTrail,
    inlineMemoryEmbedsByMessage,
    linkedMemoryAssignment,
    remoteInsertDraftsMap,
    liveInsertVisualAnchorId,
    prReviewStates,
    handleQuickCommentBlock,
    isThread,
    canCommentOnRow,
    startInlineComment,
    leadingSuppressedTail,
    hasEditorAtEnd,
  } = model;
  const {
    stableTimelineItemKey, opening, arrivedAt, capTailSpacerActive, storedCapTailSpacerPx,
    nextTimelineFirstItemIndex, showOlderSkeleton, handleOlderSkeletonLayoutCommit,
  } = viewport;

  const hasOnMarkDone = Boolean(props.onMarkDone);
  const hasOnDismissProblem = Boolean(props.onDismissProblem);

  const launchedMentions = invocationQueryData?.launches;
  const emptyMentionIndexRef = useRef<MentionReadIndex | null>(null);
  const mentionIndexRef = useRef<MentionReadIndex | null>(null);
  const mentionIndex = useMemo(() => {
    if (
      !postPaintSecondaryQueriesEnabled && inlineComments.threadById.size === 0
      && !precomputedBase.hasMentionReadStatuses && precomputedBase.restingInvocationScopeMessagesById.size === 0
      && !launchedMentions?.length
    ) {
      return (emptyMentionIndexRef.current ??= buildMentionReadIndex([]));
    }
    const next = withInvocationMentionTargets(
      buildMentionReadIndex(channelMentionCandidates(channel, localContext, [], space), channel?.presence),
      launchedMentions ?? [],
    );
    const held = mentionIndexRef.current;
    return (mentionIndexRef.current = held && sameValue(held, next) ? held : next);
  }, [channel, inlineComments.threadById.size, launchedMentions, localContext, postPaintSecondaryQueriesEnabled, precomputedBase.hasMentionReadStatuses, precomputedBase.restingInvocationScopeMessagesById.size, space]);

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
    if (activeEditBlockId === undefined && focusedLiveBlockId === null) return precomputedBase.restingInvocationScopeMessagesById;
    const relevant = shareByKey(
      heldInvocationMessagesRef.current,
      timeline.filter((item) => /[@＠]/u.test(item.body) || item.messageId === activeEditBlockId || item.messageId === focusedLiveBlockId),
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
          displayBody: body,
          nonOperationalRanges,
          own: true,
          localLandedAt,
          launchStatusUnavailable: agentLaunchQuery.isError,
          onRetryLaunch: retryAgentLaunch,
          onRunCommand: onRunChannelCommand,
        });
      }
      const message = invocationScopeMessagesById.get(blockId);
      const key = message ? (message.messageId || message.id) : blockId;
      return buildMentionReadMessageScope({
        displayBody: body, nonOperationalRanges, rawBody: message?.body ?? body,
        messageId: message?.messageId ?? blockId, own: message ? message.own : true,
        sentAt: message?.sentAt, editedAt: message?.editedAt, localLandedAt,
        sequence: message?.sequence, mentionReadStatuses: message?.mentionReadStatuses,
        commandNotices: message?.commandNotices, interruptedInstances: message?.interruptedInstances,
        reusedInstances: message?.reusedInstances,
        launches: invocationMaps.launches.get(key) ?? NO_LAUNCHES,
        stops: invocationMaps.stops.get(key) ?? NO_STOPS,
        stopReceiptsLoaded: message && isStopCommand(message) ? stopReceiptsReady : true,
        rejections: invocationMaps.rejections.get(key) ?? NO_REJECTIONS,
        continuations: invocationMaps.continuations.get(key) ?? NO_CONTINUATIONS,
        executions: invocationMaps.evidence.get(key)?.executions,
        launchStatusUnavailable: agentLaunchQuery.isError,
        onRetryLaunch: retryAgentLaunch, onLaunchAnyway: launchAnyway, onRunCommand: onRunChannelCommand,
      });
    },
  }), [invocationScopeMessagesById, invocationMaps, stopReceiptsReady, agentLaunchQuery.isError, retryAgentLaunch, launchAnyway, onRunChannelCommand]);

  const pageReferenceScope = useMemo(() => {
    const spaceId = space?.id ?? channel?.spaceId;
    return spaceId && (token || provisional) ? { spaceId, token: token ?? "", onOpenPage, loadingMemoryTrail } : null;
  }, [space?.id, channel?.spaceId, token, provisional, onOpenPage, loadingMemoryTrail]);

  const timelineFooterClassName = cn("app-message-timeline-scroll-end pb-4", hasWorkDock && "app-message-timeline-scroll-end-work-dock");
  const coEditBaselineCache = useMemo(() => {
    void channel?.id;
    void token;
    return new Map<string, string | null>();
  }, [channel?.id, token]);
  const sharedRowProps = useMemo(() => ({
    onRetryAgentLaunch: retryAgentLaunch, compactLayout, onHandleApprovalInSidePanel,
    onMarkDone: hasOnMarkDone ? callbacks.onMarkDone : undefined,
    currentUserIdentityId, token, mediaStore, isJoined, coEditBaselineCache,
    onReact: callbacks.onReact, onEdit: callbacks.onEdit, onRecall: callbacks.onRecall,
    onDismissProblem: hasOnDismissProblem ? callbacks.onDismissProblem : undefined,
    onUnsentAction: callbacks.onUnsentAction, onOpenThread: callbacks.onOpenThread,
    onMentionSender: callbacks.onMentionSender, onRebornSender: callbacks.onRebornSender,
    onQuestionnaireAnswer: callbacks.onQuestionnaireAnswer, onOpenAgentTrace: callbacks.onOpenAgentTrace,
    onOpenHumanProfile: callbacks.onOpenHumanProfile, onOpenInternalAppLink: callbacks.onOpenInternalAppLink,
  }), [retryAgentLaunch, compactLayout, onHandleApprovalInSidePanel, hasOnMarkDone, currentUserIdentityId, token, mediaStore, isJoined, coEditBaselineCache, hasOnDismissProblem, callbacks]);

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
              callbacks.onNearTop();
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
              message={threadRootMessage}
              agentLaunches={NO_LAUNCHES}
              agentStops={NO_STOPS}
              invocationRejections={NO_REJECTIONS}
              launchStatusUnavailable={false}
              contextOnly
              initiallyExpanded
              channel={threadRootChannel}
              reborningSender={false}
            />
          </div>
        )}
        <FlowTimelineMemoryHeader
          documentHeaderSlot={documentHeaderSlot} channelId={channel?.id ?? null}
          headerEntries={linkedMemoryAssignment.headerEntries} canWriteFlow={isJoined}
        />
      </div>
      <OlderMessagesSkeletonSlot
        visible={showOlderSkeleton} compactLayout={compactLayout} inPageMargin={inPageMargin}
        hostRef={olderSkeletonHostRef} onLayoutCommit={handleOlderSkeletonLayoutCommit}
      />
      {capTailSpacerActive && <div
        aria-hidden="true"
        data-testid="timeline-cap-tail-spacer"
        style={{ height: `${storedCapTailSpacerPx}px` }}
      />}
    </section>
  ), [olderSkeletonHostRef, timelineUserGestureRef, mobileHeaderSlot, compactLayout, inPageMargin, error, onDismissError, olderLoadFailed, hasOlderMessages, showOlderSkeleton, handleOlderSkeletonLayoutCommit, callbacks, threadRootMessage, threadRootChannel, sharedRowProps, documentHeaderSlot, channel, linkedMemoryAssignment.headerEntries, isJoined, capTailSpacerActive, storedCapTailSpacerPx]);
  const timelineHeader = leadingSuppressedTail ? null : documentHeader;

  const buildAgentCursorDetails = useCallback((input: {
    readonly actorId: string;
    readonly name: string;
    readonly face?: FaceOf;
    readonly color?: string;
    readonly statusText?: string;
    readonly persistedWork?: CursorFlagClickActor["persistedWork"];
    readonly workMessageId?: string;
    readonly actorKind?: "agent";
  }) => {
    const instance = cursorInstancesById.get(input.actorId);
    const persistedMeta = persistedWorkByInstance.get(input.actorId);
    const persistedWork = input.persistedWork ?? persistedMeta?.activity;
    const workMessageId = input.workMessageId ?? persistedMeta?.messageId;
    const face: FaceOf = input.face ?? cursorDirectory.faces.get(`agent:${input.actorId}`) ?? {
      kind: "agent", id: input.actorId, name: input.name, harness: instance?.registration?.harness ?? null,
    };
    return {
      ...(input.actorKind ? { actorKind: input.actorKind } : {}),
      instanceId: input.actorId, name: input.name, face, color: input.color,
      status: instance?.status, statusText: input.statusText,
      machine: instance?.hostname || instance?.machineId, model: instance?.model,
      effort: instance?.effort, gitBranch: instance?.gitBranch, goal: instance?.goal?.objective,
      ...(persistedWork ? { persistedWork } : {}),
      ...(workMessageId ? { workMessageId } : {}),
    };
  }, [cursorDirectory.faces, cursorInstancesById, persistedWorkByInstance]);

  const handleCursorFlagClick = useStableCallback((actor: CursorFlagClickActor, event: ReactMouseEvent<HTMLButtonElement>) => {
    if (actor.actorKind === "user") {
      const userId = actor.actorId.replace(/^user:/, "");
      if (userId) callbacks.onOpenHumanProfile(userId);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    setOpenCursorPopover({
      point: { x: rect.left, y: rect.bottom },
      details: buildAgentCursorDetails({
        actorId: actor.actorId, name: actor.label, face: actor.face, color: actor.color,
        statusText: actor.statusText, persistedWork: actor.persistedWork, workMessageId: actor.workMessageId,
      }),
    });
  });

  const cursorPartition = useWorkingCursorViewportPartition(
    opening ? null : timelineScrollRoot, rows, effectiveWorkingCursors,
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
  const resolveOffscreenActor = useCallback((actor: {
    kind: "agent" | "user";
    id: string;
    name?: string
  }) => {
    const key = `${actor.kind}:${actor.id}`;
    const explicitName = actor.name?.trim().replace(/^@+/, "");
    const name = (explicitName && !isOpaqueWorkingActorId(explicitName) ? explicitName : undefined)
      ?? cursorDirectory.names.get(key)
      ?? (actor.kind === "user" ? "Member" : "Agent");
    const face: FaceOf = cursorDirectory.faces.get(key) ?? { kind: actor.kind, id: actor.id, name };
    return { name, face };
  }, [cursorDirectory]);

  const readerLocale = useReaderLocale();
  const offscreenItemsFor = useCallback((direction: "above" | "below") => buildOffscreenActivityItems({
    records: direction === "above" ? cursorPartition.above : cursorPartition.below,
    recentUpdates: recentOffscreenUpdates,
    direction,
    viewerUserId,
    actorColors: workingCursorColors,
    anchorXByActor: cursorPartition.anchorXByActor,
    resolveActor: resolveOffscreenActor,
    locale: readerLocale,
  }), [cursorPartition.above, cursorPartition.below, cursorPartition.anchorXByActor, readerLocale, recentOffscreenUpdates, viewerUserId, workingCursorColors, resolveOffscreenActor]);
  const aboveOffscreenItems = useMemo(() => offscreenItemsFor("above"), [offscreenItemsFor]);
  const belowOffscreenItems = useMemo(() => offscreenItemsFor("below"), [offscreenItemsFor]);

  const inspectedMobileActorKey = mobileCursorRailEnabled && openCursorPopover
    ? (openCursorPopover.mobileAnchor?.actorKey ?? `agent:${openCursorPopover.details.instanceId}`)
    : null;
  useMobileInspectedCaretHighlight(mobileCursorRailEnabled ? timelineScrollRoot : null, inspectedMobileActorKey);
  const mobileCaretSignature = useMemo(() => buildTimelineMobileCaretSignature({
    enabled: mobileCursorRailEnabled,
    agentCursorsByBlock,
    tailAgentCursors,
    commentCursorsByThread,
    humanCursorsByBlock,
    liveBlockDrafts,
  }), [agentCursorsByBlock, commentCursorsByThread, humanCursorsByBlock, liveBlockDrafts, mobileCursorRailEnabled, tailAgentCursors]);
  const mobileCaretPositions = useMobileCaretPositions(opening ? null : timelineScrollRoot, mobileCursorRailEnabled, mobileCaretSignature);
  const mobileCursorRailItems = useMemo<readonly MobileCursorRailItem[]>(() => buildTimelineMobileCursorRailItems({
    enabled: mobileCursorRailEnabled,
    viewerUserId,
    locale: readerLocale,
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
  }), [aboveOffscreenItems, agentCursorsByBlock, belowOffscreenItems, commentCursorsByThread, cursorDirectory, humanCursorsByBlock, liveBlockDrafts, localCrdtUserColor, mobileCaretPositions, mobileCursorRailEnabled, readerLocale, resolveOffscreenActor, resolveRemoteDraftPresentation, tailAgentCursors, viewerUserId, workingCursorColors]);

  const handleMobileRailJump = useCallback((item: MobileCursorRailItem) => {
    closeCursorPopover();
    if (item.blockId) callbacks.onJumpToMessage(item.blockId, undefined, item.actorKey);
  }, [closeCursorPopover, callbacks]);
  const handleMobileRailInspect = useCallback((item: MobileCursorRailItem, event: ReactMouseEvent<HTMLButtonElement>) => {
    if (inspectedMobileActorKey === item.actorKey) {
      closeCursorPopover();
      return;
    }
    if (item.actorKind === "user") {
      setOpenCursorPopover(buildMobileHumanCursorPopover(item, event.currentTarget.getBoundingClientRect()));
      return;
    }
    setOpenCursorPopover({
      ...buildMobileRailAnchorPoint(event.currentTarget.getBoundingClientRect(), item.actorKey),
      details: buildAgentCursorDetails({
        actorKind: "agent", actorId: item.actorId, name: item.name, face: item.face,
        color: item.waitingOnViewer ? "#b45309" : item.color, statusText: item.statusText,
      }),
    });
  }, [setOpenCursorPopover, closeCursorPopover, buildAgentCursorDetails, inspectedMobileActorKey]);

  const cursorAssignmentCacheRef = useRef(new Map<string, {
    readonly agentCursors: ReturnType<typeof agentCursorsByBlock.get>;
    readonly humanRecords: ReturnType<typeof humanCursorsByBlock.get>;
    readonly row: TimelineItem;
    readonly viewerUserId: string | null | undefined;
    readonly readerLocale: "en" | "zh";
    readonly workingCursorColors: typeof workingCursorColors;
    readonly cursorDirectory: typeof cursorDirectory;
    readonly cursorAssignment: ReturnType<typeof resolveBlockCursorAssignment> | undefined;
    readonly blockSelections: ReturnType<typeof collaborativeSelectionsForBlock> | undefined;
  }>());
  const resolveTimelineRowCursors = useCallback((message: TimelineItem, options?: { readonly insideFold?: boolean }) => {
    const { messageKey, agentCursors: blockAgentSlots, humanRecords: blockHumanRecords } = selectProjectedRowCursors(
      { agentCursorsByBlock, humanCursorsByBlock, hostRowIdByBlockKey }, message, options,
    );
    if (!blockAgentSlots?.length && !blockHumanRecords?.length) {
      if (!options?.insideFold) cursorAssignmentCacheRef.current.delete(message.id);
      return { messageKey, cursorAssignment: undefined, blockSelections: undefined };
    }
    const cached = cursorAssignmentCacheRef.current.get(message.id);
    if (
      cached && cached.agentCursors === blockAgentSlots && cached.humanRecords === blockHumanRecords
      && cached.row === message && cached.viewerUserId === viewerUserId && cached.readerLocale === readerLocale
      && cached.workingCursorColors === workingCursorColors && cached.cursorDirectory === cursorDirectory
    ) {
      return {
        messageKey,
        cursorAssignment: cached.cursorAssignment,
        blockSelections: cached.blockSelections,
      };
    }
    const cursorAssignment = resolveBlockCursorAssignment({
      row: message, agentCursors: blockAgentSlots, humanRecords: blockHumanRecords,
      viewerUserId, workingCursorColors, cursorDirectory, locale: readerLocale,
    });
    const blockSelections = cursorAssignment.blockPresenceRecords?.length
      ? collaborativeSelectionsForBlock(cursorAssignment.blockPresenceRecords, {
          actorColors: workingCursorColors,
          resolveActorName: (record) => resolveCursorActorName(record)
            ?? (record.actor.kind === "agent" && message.senderInstanceId === record.actor.id ? message.author : undefined),
        })
      : undefined;
    const stableAssignment = cached?.cursorAssignment && sameValue(cached.cursorAssignment, cursorAssignment) ? cached.cursorAssignment : cursorAssignment;
    const stableSelections = cached && sameValue(cached.blockSelections, blockSelections) ? cached.blockSelections : blockSelections;
    cursorAssignmentCacheRef.current.set(message.id, {
      agentCursors: blockAgentSlots,
      humanRecords: blockHumanRecords,
      row: message,
      viewerUserId,
      readerLocale,
      workingCursorColors,
      cursorDirectory,
      cursorAssignment: stableAssignment,
      blockSelections: stableSelections,
    });
    return { messageKey, cursorAssignment: stableAssignment, blockSelections: stableSelections };
  }, [agentCursorsByBlock, cursorDirectory, hostRowIdByBlockKey, humanCursorsByBlock, readerLocale, resolveCursorActorName, viewerUserId, workingCursorColors]);

  const handleTimelineAttachedCursorClick = useCallback(
    (cursor: BlockAttachedCursorItem, event: ReactMouseEvent<HTMLButtonElement>) => handleCursorFlagClick(toCursorFlagActor(cursor), event),
    [handleCursorFlagClick],
  );
  const localCommentCursor = useMemo(() => {
    const label = cursorDirectory.names.get(`user:${viewerUserId}`) ?? "You";
    return {
      label,
      color: localCrdtUserColor,
      face: cursorDirectory.faces.get(`user:${viewerUserId}`) ?? {
        kind: "user" as const,
        id: viewerUserId,
        name: label,
      },
    };
  }, [cursorDirectory, localCrdtUserColor, viewerUserId]);

  const { resolveRowCommentState, renderInlineCommentSlot } = useChannelInlineComments({
    refreshDocument: openingFrameVersion?.refreshHistory,
    refreshSourceComments: model.refreshSourceComments,
    channel,
    token,
    isJoined: isJoined && !provisional,
    inPageMargin,
    mediaStore,
    activeReductionComposer,
    commentTarget: activeReductionComposer ? precomputedBase.messageById.get(activeReductionComposer.blockId) : undefined,
    setActiveReductionComposer,
    threadById: inlineComments.threadById,
    threadsByTarget: inlineComments.threadsByTarget,
    cursorsByThread: commentCursorsByThread,
    localCursor: localCommentCursor,
    onCursorClick: handleTimelineAttachedCursorClick,
    onUnsentAction: callbacks.onUnsentAction,
    onPromoteCommentToChannel,
    onOpenInternalAppLink: callbacks.onOpenInternalAppLink,
  });

  const transactions = useDocumentTransactions({
    channelId, userId: viewerUserId, token: isJoined && !provisional && !inPageMargin ? token : null,
    container: timelineScrollRef, refresh: openingFrameVersion?.refreshHistory,
    evict: (id, blockId) => {
      closeLiveEditBlock(blockId);
      crdtSessionPool.evict(id, blockId);
    },
    focus: focusSubmittedEdit,
  });

  const joinParagraphs = useStableCallback((
    first: TimelineItem,
    left: string,
    last: TimelineItem,
    right: string,
  ) => {
    if (!first.messageId || !last.messageId || !isCoEditableFlowRow(first, isRowStreaming) || !isCoEditableFlowRow(last, isRowStreaming)) return false;
    const { selection, insertText } = paragraphJoin({
      blockId: first.messageId,
      body: left,
    }, {
      blockId: last.messageId,
      body: right,
    });
    void transactions.replace(selection, insertText);
    return true;
  });
  const mergeSavedInsert = useStableCallback((blockId: string, body: string): boolean => {
    const source = timelineRef.current.find((item) => item.messageId === blockId);
    if (!source?.own || source.recalledAt || source.body !== body) return false;
    const previous = findAdjacentCoEditableRow(timelineRef.current, blockId, "up", isRowStreaming);
    return Boolean(previous?.messageId && channelId && joinParagraphs(previous, previous.body, source, body));
  });
  const handleMergeBlockWithPrevious = useStableCallback((message: TimelineItem, currentBody: string): boolean => {
    if (!message.messageId || message.recalledAt || (!message.own && !isCoEditableFlowRow(message, isRowStreaming))) return false;
    const prev = findAdjacentCoEditableRow(rows, message.messageId, "up", isRowStreaming);
    if (!prev?.messageId) {
      if (currentBody.trim().length > 0 || message.attachments?.length) return false;
      if (channel?.id) crdtSessionPool.evict(channel.id, message.messageId);
      closeLiveEditBlock(message.messageId);
      callbacks.onRecall(message);
      return true;
    }
    return joinParagraphs(prev, prev.body, message, currentBody);
  });
  const handleMergeBlockWithNext = useStableCallback((message: TimelineItem, currentBody: string): boolean => {
    if (!message.messageId) return false;
    const next = findAdjacentCoEditableRow(rows, message.messageId, "down", isRowStreaming);
    if (!next?.messageId || next.recalledAt || (!next.own && !isCoEditableFlowRow(next, isRowStreaming))) return false;
    return joinParagraphs(message, currentBody, next, next.body);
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

  const { flowAllSelected, selectAllFlow: selectCurrentFlow } = useFlowAllSelection(rows, channel?.id, timelineScrollRef, () => {
    setActiveLiveEdit(null);
    setFocusedLiveBlockId(null);
    setActiveLiveInsert(null);
  }, { hasOlder: hasOlderMessages && !threadRootMessage, token: isJoined && !provisional ? token : null });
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
    highlightMessageId && (
      message.messageId === highlightMessageId
      || message.connectorResults?.some((r) => r.messageId === highlightMessageId)
      || (message.problem && message.folded?.some((n) => n.messageId === highlightMessageId))
      || message.foldedStalledNotices?.some((n) => n.messageId === highlightMessageId)
      || message.ownedNornCards?.some((c) => c.messageId === highlightMessageId)
      || message.ownedGitHubSlips?.some((s) => s.kind === "workflow_run" ? s.item.messageId === highlightMessageId : s.items.some((i) => i.messageId === highlightMessageId))
      || message.attachedWorkTraces?.some((t) => t.messageId === highlightMessageId)
      || message.attachedConnectorTraces?.some((t) => t.messageId === highlightMessageId || t.connectorResults?.some((r) => r.messageId === highlightMessageId))
      || Boolean(message.messageId && filteredBlockAliases.get(highlightMessageId) === message.messageId)
    ),
  ), [filteredBlockAliases, highlightMessageId]);

  const renderMemoizedLeafRow = useCallback((rp: TimelineVirtualRowProps): ReactNode => {
    const { message, messageKey, cursorAssignment, insideFold = false, blockFoldExpanded = false } = rp;
    const hasWorkingCursor = cursorAssignment?.hasWorkingCursor ?? false;
    const coEditEditorColor = isPendingHumanCoEdit(message) && message.editedBy
      ? resolveWorkingCursorColor({
          kind: "user",
          id: message.editedBy.userId || message.editedBy.identityId || message.editedBy.label || "editor",
          name: message.editedBy.label,
        }, workingCursorColors)
      : undefined;
    const readingRecord = cursorAssignment?.readingRecord;
    const readingFocus: ReadingFocusDescriptor | undefined = readingRecord
      ? (() => {
          const actorName = cursorDirectory.names.get(`${readingRecord.actor.kind}:${readingRecord.actor.id}`)
            ?? (readingRecord.actor.kind === "agent" && message.senderInstanceId === readingRecord.actor.id ? message.author : undefined)
            ?? readingRecord.actor.name ?? readingRecord.actor.id;
          return {
            actorId: readingRecord.actor.id, actorName,
            color: resolveWorkingCursorColor({
              kind: readingRecord.actor.kind,
              id: readingRecord.actor.id,
              name: actorName,
            }, workingCursorColors),
            since: readingRecord.since,
            ...extractWorkingPresenceSelection(readingRecord),
          };
        })()
      : undefined;
    const isCoEditableRow = Boolean(
      isJoined && !isHumanReadOnlyBlock(message) && !inPageMargin && !insideFold && !message.autoFold && !message.recalledAt
      && !message.isEvent && !message.githubSlip && !message.writing && !rp.isWorkRow
      && message.senderKind !== "system" && message.senderKind !== "app"
      && message.sendStatus !== "pending" && message.sendStatus !== "unconfirmed" && message.sendStatus !== "failed"
      && message.messageId && !(mayStartCommand(message.body) && parseGoalCommandStatement(message.body)),
    );
    const remoteEditPresentation = rp.remoteEditDraft ? resolveRemoteDraftPresentation(rp.remoteEditDraft) : undefined;
    const stalledNoticeState = rp.stalledSettled !== undefined && rp.stalledCanStop !== undefined
      ? {
        settled: rp.stalledSettled,
        canStop: rp.stalledCanStop,
        ...(rp.stalledAddress ? { resolvedAddress: rp.stalledAddress } : {}),
      }
      : undefined;
    const needsRowWrapperCn = Boolean(rp.isJumpHighlighted || rp.isFlowSelectedRow || message.connectorResults?.length || rp.isWriteTarget || hasWorkingCursor);
    const rowOuterClassName = needsRowWrapperCn
      ? cn(
          !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
          rp.isJumpHighlighted && MESSAGE_JUMP_HIGHLIGHT_CLASS_NAME,
          rp.isFlowSelectedRow && "rounded-md bg-primary/10",
          (Boolean(message.connectorResults?.length) || rp.isWriteTarget || hasWorkingCursor) && "relative",
          hasWorkingCursor && "group/cursor",
        )
      : (!compactLayout && !inPageMargin ? DOCUMENT_COLUMN_CLASS_NAME : undefined);

    return (
      <div key={message.id} className="flow-root">
        <div
          id={messageAnchorId(message)}
          {...buildRowTrackingProps(message, rp.arrivedFresh)}
          data-working-cursor-active={hasWorkingCursor ? "true" : undefined}
          data-mobile-write-target={rp.isWriteTarget ? "true" : undefined}
          data-flow-all-selected={rp.isFlowSelectedRow ? "true" : undefined}
          className={rowOuterClassName}
        >
          {rp.isWriteTarget && (
            <span aria-hidden="true" data-write-target-line=""
              className="pointer-events-none absolute inset-y-1.5 left-[calc(var(--mobile-content-inset,1.75rem)-0.75rem)] z-10 w-[2.5px] rounded-full bg-[oklch(0.48_0.11_66)] md:left-[calc(var(--app-doc-inset,1.25rem)-0.75rem)]" />
          )}
          {message.connectorResults?.map((receipt) => (
            <span
              key={receipt.id}
              id={messageAnchorId(receipt)}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
            />
          ))}
          {(message.problem ? message.folded : message.foldedStalledNotices)
            ?.filter((entry) => entry.messageId && entry.messageId !== message.messageId)
            .map((entry) => <span
              key={entry.id}
              id={messageAnchorId(entry)}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
            />)}
          <RowCursorContext.Provider value={cursorAssignment}>
            <MessageRow
              {...sharedRowProps}
              message={message}
              channel={rowChannel}
              agentLaunches={invocationMaps.launches.get(messageKey) ?? NO_LAUNCHES}
              pageEdits={rp.pageEdits}
              memoryEmbeds={rp.memoryEmbeds}
              linkedMemory={rp.linkedMemory}
              agentStops={invocationMaps.stops.get(messageKey) ?? NO_STOPS}
              stopReceiptsLoaded={mayStartCommand(message.body) && isStopCommand(message) ? stopReceiptsReady : true}
              invocationRejections={invocationMaps.rejections.get(messageKey) ?? NO_REJECTIONS}
              continuationInvocations={invocationMaps.continuations.get(messageKey) ?? NO_CONTINUATIONS}
              messageTargetEvidence={invocationMaps.evidence.get(messageKey)}
              invocationTargets={invocationMaps.targets.get(messageKey)}
              launchStatusUnavailable={agentLaunchQuery.isError}
              onLaunchAnyway={launchAnyway}
              onRunCommand={onRunChannelCommand}
              onResendRefusedSummon={resendRefusedSummon}
              onAnswerAgentlessMessage={answerAgentlessMessage}
              ownsRefusedSummon={ownsRefusedSummon}
              initiallyExpanded={isThread && rp.index < (hasThreadRootMessage ? 1 : 2)}
              foldsDiscussionHead={inPageMargin}
              inPageMargin={inPageMargin}
              onWriteAtBlock={unifiedDocumentFlow && message.messageId ? stableOnWriteAtBlock : undefined}
              onRerunCommand={unifiedDocumentFlow && message.messageId && mayStartCommand(message.body) && isReplCommandBlock(message.body) ? stableOnRerunCommand : undefined}
              isWriteTarget={rp.isWriteTarget}
              isJumpHighlighted={rp.isJumpHighlighted}
              waitsOnReader={rp.waitsOnReader}
              attachedWorkRow={rp.attachedWorkRow}
              hideAuthorGutter={insideFold}
              collaborativeSelections={rp.blockSelections?.length ? rp.blockSelections : undefined}
              coEditEditorColor={coEditEditorColor}
              onQuickCommentBlock={canCommentOnRow ? handleQuickCommentBlock : undefined}
              openReductionAnchors={rp.openReductionAnchors}
              renderInlineCommentSlot={rp.renderCommentSlot}
              onStartInlineComment={startInlineComment}
              readingFocus={readingFocus}
              onCursorFlagClick={handleCursorFlagClick}
              onJumpToMessage={callbacks.onJumpToMessage}
              turnContinued={rp.turnContinued}
              stalledNoticeState={stalledNoticeState}
              handoffLiveState={rp.handoffLiveState}
              prReviewStates={rp.prReviewStatesForRow}
              renderConnectorGroup={rp.renderConnectorGroup}
              blockFoldExpanded={blockFoldExpanded}
              onToggleBlockFold={toggleAutoFoldGroup}
              liveEditActive={rp.isLiveEditingRow}
              liveEditFocused={rp.isFocusedLiveRow}
              liveEditCaret={rp.isLiveEditingRow ? activeLiveEdit?.caret : undefined}
              liveEditInitialBody={rp.isLiveEditingRow ? activeLiveEdit?.initialBodyOverride : undefined}
              liveEditBaselineBody={rp.isLiveEditingRow ? activeLiveEdit?.initialBaselineBody : undefined}
              liveEditInitialFiles={rp.isLiveEditingRow ? activeLiveEdit?.initialFiles : undefined}
              liveEditSeed={rp.isLiveEditingRow ? (activeLiveEdit?.seed ?? 0) : 0}
              liveEditCrdtConfig={liveEditCrdtConfig}
              remoteEditDraft={rp.remoteEditDraft && remoteEditPresentation ? {
                draft: rp.remoteEditDraft,
                ...remoteEditPresentation,
              } : undefined}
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
          </RowCursorContext.Provider>
          {rp.isInsertingAtBlock && activeLiveInsert && message.messageId && (
            <div
              data-live-insert-slot={message.messageId}
              data-document-placement={activeLiveInsert.placement}
              className={cn(compactLayout ? "px-5" : MESSAGE_ROW_CLASS_NAME, DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME)}
            >
              <div data-cursor-bounds="prose" className={MESSAGE_COLUMN_CLASS_NAME}>
                {activeLiveInsert.showPlacementToggle && (
                  <div
                    className="mb-1 flex items-center gap-1 text-[11px] text-muted-foreground"
                    role="group"
                    aria-label="Block placement"
                  >
                    {PLACEMENT_OPTIONS.map(([placement, label]) => (
                      <button
                        key={placement}
                        type="button"
                        data-placement={placement}
                        aria-pressed={activeLiveInsert.placement === placement}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => setActiveLiveInsert((cur) => (cur ? { ...cur, placement } : null))}
                        className={cn(
                          "rounded px-1.5 py-0.5 font-medium transition-colors",
                          activeLiveInsert.placement === placement ? "bg-foreground/10 text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        {label}
                      </button>
                    ))}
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
                  onCommit={(body, meta) => commitActiveInsert(activeLiveInsert, activeLiveInsert.anchorBlockId, body, meta)}
                  onBindBlock={(blockId) => inlineInsertOwner.bindBlock(blockId)}
                  onEditBoundBlock={(blockId, body, meta) => callbacks.onEdit(
                    resolveBoundTimelineItem(timelineRef.current, blockId, activeLiveInsert.anchorChannelId, currentUserIdentityId),
                    body,
                    buildBoundEditOptions(meta),
                  )}
                  onDeleteBoundBlock={(blockId) => {
                    inlineInsertOwner.release(blockId);
                    closeLiveInsert();
                    callbacks.onRecall(resolveBoundTimelineItem(timelineRef.current, blockId, activeLiveInsert.anchorChannelId, currentUserIdentityId));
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
                      void callbacks.onEdit(target, merged, { baseBody: target.body });
                      focusSubmittedEdit(target.messageId, joinOffset, merged);
                    } else {
                      openLiveEditBlock(target.messageId, { kind: "end" });
                    }
                    return true;
                  }}
                  onSelectAllDocument={!inPageMargin ? selectAllFlow : undefined}
                  onNavigateAdjacent={(direction, goalX): boolean => {
                    const target = direction === "up"
                      ? (isCoEditableRow && !isRowStreaming(message) ? message : findAdjacentCoEditableRow(rowsRef.current, message.messageId!, "up", isRowStreaming))
                      : findAdjacentCoEditableRow(rowsRef.current, message.messageId!, "down", isRowStreaming);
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
          {rp.remoteInsertsAfter?.map((draft) => {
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
    setActiveLiveInsert, timelineRef, activeLiveEdit, activeLiveInsert, agentLaunchQuery.isError,
    invocationMaps, buildRowTrackingProps, canCommentOnRow, channelId, closeLiveEditBlock, closeLiveInsert,
    commitActiveInsert, compactLayout, crdtSessionPool, currentUserIdentityId, cursorDirectory.names,
    handleCursorFlagClick, handleLiveBlockFocusChange, handleMergeBlockWithNext, handleMergeBlockWithPrevious,
    mergeSavedInsert, handleNavigateAdjacentBlock, handleQuickCommentBlock, startInlineComment,
    hasThreadRootMessage, inPageMargin, inlineInsertOwner, isJoined, isRowStreaming, isThread, launchAnyway,
    liveEditCrdtConfig, localCrdtUserColor, onRunChannelCommand, focusSubmittedEdit, openLiveEditBlock,
    ownsRefusedSummon, prewarmBlockCrdt, reborningSenderKeys, resendRefusedSummon, answerAgentlessMessage,
    resolveRemoteDraftPresentation, rowChannel, selectAllFlow, sharedRowProps, callbacks,
    stableOnRerunCommand, stableOnWriteAtBlock, stopReceiptsReady, toggleAutoFoldGroup, unifiedDocumentFlow,
    workingCursorColors,
  ]);

  const buildLeafVirtualRowProps = useCallback((
    index: number,
    message: TimelineItem,
    insideFold: boolean,
    renderConnectorGroup?: MountedMessageRowProps["renderConnectorGroup"],
  ): TimelineVirtualRowProps => {
    const { messageKey, cursorAssignment, blockSelections } = resolveTimelineRowCursors(message, { insideFold });
    const { openReductionAnchors } = resolveRowCommentState(
      message.messageId,
      message.messageId ? inlineComments.threadsByTarget.get(message.messageId) : undefined,
    );
    const rowCommentKey = inlineComments.threadById.size > 0 ? commentItemIdentity(message) : null;
    const isOrphanCommentRow = Boolean(rowCommentKey && inlineComments.threadById.has(rowCommentKey));
    const rowActivity = message.recalledAt
      || (!message.metadata && message.senderKind === "user" && !message.attachedWorkTraces?.length && !message.foldedWorkTraces?.length)
      ? undefined
      : timelineItemActivity(message);
    const isWorkRow = rowActivity?.kind === "work";
    const listIndex = index - nextTimelineFirstItemIndex;
    const prevRow = !insideFold && listIndex > 0 ? rows[listIndex - 1] : undefined;
    const attachedWorkRow = Boolean(
      isWorkRow && prevRow && !prevRow.autoFold
      && ((message.senderInstanceId && prevRow.senderInstanceId === message.senderInstanceId) || (message.author && prevRow.author === message.author)),
    );
    const turnContinued = continuedTurnFailures.has(message.id);
    const stalledInfo = stalledTurnNoticeInfoOf(message.metadata);
    const liveMatch = stalledInfo?.instanceId ? liveInstanceById.get(stalledInfo.instanceId) : undefined;
    const isLiveStalled = Boolean(stalledInfo?.instanceId && stalledInstanceIds.has(stalledInfo.instanceId));
    const problemHandoff = (message.problem?.latest ?? message).problemUpdate?.handoff;
    const successorLive = problemHandoff?.successorInstanceId
      ? liveInstanceById.get(problemHandoff.successorInstanceId)
      : undefined;
    const handoffLiveState = resolveUsageLimitHandoffLiveState(
      problemHandoff,
      successorLive,
      handoffSuccessorReplies.get(message.id),
    );
    return {
      index, message, messageKey, isWorkRow, attachedWorkRow,
      arrivedFresh: !message.writing && arrivedAt.size > 0 && Date.now() - (arrivedAt.get(message.id) ?? 0) < TIMELINE_ARRIVAL_FRESH_MS,
      waitsOnReader: Boolean(message.messageId && message.messageId === waitingMessageId),
      isWriteTarget: Boolean(writeTargetMessageId && (message.messageId === writeTargetMessageId || message.id === writeTargetMessageId)),
      isJumpHighlighted: isRowJumpHighlighted(message),
      isLiveEditingRow: Boolean(message.messageId && activeLiveEdit?.blockId === message.messageId),
      isFocusedLiveRow: Boolean(message.messageId && focusedLiveBlockId === message.messageId),
      isInsertingAtBlock: Boolean(message.messageId && activeLiveInsert && liveInsertVisualAnchorId === message.messageId),
      isFlowSelectedRow: flowAllSelected && isCoEditableFlowRow(message),
      turnContinued, openReductionAnchors,
      renderCommentSlot: openReductionAnchors || isOrphanCommentRow ? renderInlineCommentSlot : undefined,
      cursorAssignment, blockSelections,
      remoteEditDraft: message.messageId ? remoteEditDraftForBlock(liveBlockDrafts, message.messageId, viewerUserId) : undefined,
      remoteInsertsAfter: message.messageId ? remoteInsertDraftsMap.get(message.messageId) : undefined,
      memoryEmbeds: inlineMemoryEmbedsByMessage.get(messageKey),
      linkedMemory: linkedMemoryAssignment.byMessageId.get(messageKey),
      pageEdits: pageEditsByMessage.get(messageKey),
      prReviewStatesForRow: (message.githubSlip || message.ownedGitHubSlips?.length) ? prReviewStates : undefined,
      stalledSettled: stalledInfo ? (turnContinued || (rosterKnown && (stalledInfo.instanceId ? !isLiveStalled : stalledInstanceIds.size === 0))) : undefined,
      stalledCanStop: stalledInfo ? Boolean(liveMatch) : undefined,
      stalledAddress: stalledInfo
        ? (stalledInfo.address ?? (liveMatch ? `@${liveMatch.agentName}${liveMatch.channelInstanceId ? `:${liveMatch.channelInstanceId}` : ""}` : undefined))
        : undefined,
      handoffLiveState,
      insideFold,
      blockFoldExpanded: Boolean(message.messageId && expandedAutoFoldIds.has(blockFoldGroupId(message.messageId))),
      renderConnectorGroup,
      renderRow: renderMemoizedLeafRow,
    };
  }, [
    activeLiveEdit?.blockId, activeLiveInsert, arrivedAt, continuedTurnFailures, expandedAutoFoldIds,
    flowAllSelected, focusedLiveBlockId, handoffSuccessorReplies, inlineComments.threadById, inlineComments.threadsByTarget,
    inlineMemoryEmbedsByMessage, isRowJumpHighlighted, linkedMemoryAssignment.byMessageId, liveBlockDrafts,
    liveInsertVisualAnchorId, liveInstanceById, nextTimelineFirstItemIndex, pageEditsByMessage, prReviewStates,
    remoteInsertDraftsMap, renderInlineCommentSlot, renderMemoizedLeafRow, resolveRowCommentState,
    resolveTimelineRowCursors, rosterKnown, rows, stalledInstanceIds, viewerUserId, waitingMessageId,
    writeTargetMessageId,
  ]);

  const isConnectorGroupHighlighted = useCallback((calls: readonly TimelineItem[]) => Boolean(
    highlightMessageId && calls.some((call) => call.messageId === highlightMessageId || call.connectorResults?.some((r) => r.messageId === highlightMessageId)),
  ), [highlightMessageId]);

  const renderLeafTimelineRow = useCallback((
    index: number,
    message: TimelineItem,
    options?: { readonly insideFold?: boolean },
  ): ReactNode => {
    const renderCallsFold = (group: TimelineItem, calls: readonly TimelineItem[], insideFold: boolean) => (
      <ConnectorCallsFoldRow
        message={group} calls={calls} expanded={expandedAutoFoldIds.has(group.id)}
        compactLayout={compactLayout} inPageMargin={inPageMargin} insideFold={insideFold}
        isJumpHighlighted={isConnectorGroupHighlighted(calls)} onToggle={toggleAutoFoldGroup}
        renderItem={(child) => renderLeafTimelineRow(index, {
          ...child,
          continuation: true,
        }, { insideFold: true })}
      />
    );
    if (message.connectorCalls?.length) {
      const { messageKey, cursorAssignment } = resolveTimelineRowCursors(message, options);
      const arrivedFresh = !message.writing && arrivedAt.size > 0 && Date.now() - (arrivedAt.get(message.id) ?? 0) < TIMELINE_ARRIVAL_FRESH_MS;
      const cursors = collectBlockAttachedCursors(cursorAssignment?.primaryWorkingCursor, cursorAssignment?.extraActiveCursors, cursorAssignment?.parkedCursors);
      return (
        <div
          key={stableTimelineItemKey(message)}
          id={!options?.insideFold ? messageAnchorId(message) : undefined}
          {...buildRowTrackingProps(message, arrivedFresh)}
          data-working-cursor-active={cursorAssignment?.hasWorkingCursor ? "true" : undefined}
          className="flow-root"
        >
          {renderCallsFold(message, message.connectorCalls, Boolean(options?.insideFold))}
          <FoldAttachedCursors
            blockId={messageKey} cursors={cursors} compactLayout={compactLayout} inPageMargin={inPageMargin}
            insideFold={options?.insideFold} onCursorClick={handleTimelineAttachedCursorClick}
          />
        </div>
      );
    }
    const connectorGroupRenderer: MountedMessageRowProps["renderConnectorGroup"] = message.ownedConnectorGroups?.length
      ? (group) => renderCallsFold(group, group.connectorCalls ?? [group], true)
      : undefined;
    return renderMemoizedLeafRow(buildLeafVirtualRowProps(index, message, Boolean(options?.insideFold), connectorGroupRenderer));
  }, [arrivedAt, buildLeafVirtualRowProps, buildRowTrackingProps, compactLayout, expandedAutoFoldIds, handleTimelineAttachedCursorClick, inPageMargin, isConnectorGroupHighlighted, renderMemoizedLeafRow, resolveTimelineRowCursors, stableTimelineItemKey, toggleAutoFoldGroup]);

  const renderTimelineRow = useCallback((index: number, message: TimelineItem) => {
    const fold = message.autoFold;
    if (!fold && !message.connectorCalls?.length && !message.ownedConnectorGroups?.length) {
      return <TimelineVirtualRow key={message.id} {...buildLeafVirtualRowProps(index, message, false)} />;
    }
    if (!fold) return renderLeafTimelineRow(index, message);
    const maxSeq = Math.max(0, ...fold.items.map((i) => (typeof i.sequence === "number" && Number.isFinite(i.sequence) ? i.sequence : 0)));
    const { messageKey, cursorAssignment } = resolveTimelineRowCursors(message);
    const cursors = cursorAssignment
      ? collectBlockAttachedCursors(cursorAssignment.primaryWorkingCursor, cursorAssignment.extraActiveCursors, cursorAssignment.parkedCursors)
      : [];
    return (
      <div
        key={message.id}
        id={messageAnchorId(message)}
        {...{ [TIMELINE_ROW_ID_ATTRIBUTE]: message.id }}
        ref={handleTimelineRowMount}
        data-working-cursor-active={cursorAssignment?.hasWorkingCursor ? "true" : undefined}
        data-exposure-channel={message.channelId ?? channelId}
        data-exposure-sequence={maxSeq > 0 ? maxSeq : undefined}
      >
        <PrLifecycleFoldRow
          entry={fold}
          compactLayout={compactLayout || inPageMargin}
          onToggle={toggleAutoFoldGroup}
        />
        <FoldAttachedCursors
          blockId={messageKey} cursors={cursors} compactLayout={compactLayout} inPageMargin={inPageMargin}
          onCursorClick={handleTimelineAttachedCursorClick}
        />
      </div>
    );
  }, [buildLeafVirtualRowProps, channelId, compactLayout, handleTimelineAttachedCursorClick, handleTimelineRowMount, inPageMargin, renderLeafTimelineRow, resolveTimelineRowCursors, toggleAutoFoldGroup]);

  return {
    mentionReadScope, channelBlockInvocationSource, pageReferenceScope, timelineFooterClassName,
    documentHeader, timelineHeader, handleCursorFlagClick, cursorPartition, aboveOffscreenItems,
    belowOffscreenItems, inspectedMobileActorKey, mobileCursorRailItems, handleMobileRailJump,
    handleMobileRailInspect, transactions, mergeSavedInsert, renderTimelineRow,
  };
}
