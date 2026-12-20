"use client";

import {
  computeMergedBlockBody,
  findAdjacentCoEditableRow,
  isCoEditableFlowRow
} from "@/components/document/document-flow-continuity";
import { paragraphJoin } from "@/components/document/document-range";
import { useDocumentTransactions } from "@/components/document/use-document-transactions";
import { useFlowAllSelection } from "@/components/document/use-flow-all-selection";
import { ErrorSlip } from "@/components/ui/error-notice";
import { cn } from "@/lib/utils";
import {
  type FaceOf,
  type LiveBlockDraftRecord,
  type SerializedAgentContinuation,
  type SerializedAgentInvocationRejection,
  type SerializedAgentLaunch,
  type SerializedAgentStop
} from "@xmatrix/protocol";
import {
  memo,
  useCallback,
  useMemo,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type ReactNode
} from "react";
import { sameValue, shareByKey } from "../../lib/same-value";
import {
  resolveBlockCursorAssignment,
  selectProjectedRowCursors,
} from "./channel-attention-projection";
import { isPendingHumanCoEdit } from "./coedit-inline-trace";
import {
  extractWorkingPresenceSelection
} from "./collaborative-selection";
import { blockFoldGroupId } from "./collapsible-block-fold";
import { ConnectorCallsFoldRow } from "./connector-calls-fold-row";
import { timelineItemActivity } from "./conversation-activity-rows";
import {
  buildBoundEditOptions,
  resolveBoundTimelineItem
} from "./document-block-controls";
import { FlowTimelineMemoryHeader } from "./flow-linked-memory";
import { hasUnplacedAttachments } from "./inline-attachments";
import {
  remoteEditDraftForBlock
} from "./live-block-draft-state";
import { RemoteLiveInsertBlock } from "./live-block-slots";
import { channelMentionCandidates } from "./mention-complete";
import {
  buildMentionReadMessageScope,
  type ChannelBlockInvocationSource,
  type MentionReadChannelScope
} from "./mention-read-chip";
import {
  buildMentionReadIndex,
  machineOfflineMentionSubjects,
  withInvocationMentionTargets,
  type MentionReadIndex,
} from "./mention-read-state";
import { channelWaitingMessageId } from "./message-needs-you-bar";
import {
  OlderMessagesSkeletonSlot
} from "./message-row-chrome";
import {
  type ReadingFocusDescriptor
} from "./message-row-selection-hooks";
import {
  buildMobileHumanCursorPopover,
  useMobileCaretPositions,
  useMobileInspectedCaretHighlight,
  type MobileCursorRailItem
} from "./mobile-cursor-rail";
import { buildMobileRailAnchorPoint } from "./mobile-cursor-rail-layout";
import {
  commentItemIdentity
} from "./reduction-request";
import {
  isReplCommandBlock,
  parseGoalCommandStatement
} from "./repl-command-blocks";
import {
  DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME, MESSAGE_COLUMN_CLASS_NAME, MESSAGE_JUMP_HIGHLIGHT_CLASS_NAME, MESSAGE_ROW_CLASS_NAME, TIMELINE_TOP_PADDING_CLASS_NAME
} from "./row-frames";
import { PrLifecycleFoldRow } from "./timeline-auto-fold-rows";
import {
  buildTimelineMobileCaretSignature,
  buildTimelineMobileCursorRailItems,
} from "./timeline-mobile-cursor-rail";
import {
  mayStartCommand
} from "./timeline-precompute-cache";
import {
  isStopCommand,
  messageAnchorId
} from "./timeline-view-model";
import { stalledTurnNoticeInfoOf } from "./turn-failure";
import { useChannelInlineComments } from "./use-channel-inline-comments";
import { type useDocumentViewport } from "./use-document-viewport";
import { TIMELINE_ARRIVAL_FRESH_MS, type MountedMessageRowProps, type useFlowDocument } from "./use-flow-document";
import {
  useRecentOffscreenUpdates,
  useWorkingCursorViewportPartition
} from "./use-working-cursor";
import {
  BlockAttachedCursors,
  collectBlockAttachedCursors,
  type BlockAttachedCursorItem
} from "./working-cursor-row";
import {
  buildOffscreenActivityItems,
  collaborativeSelectionsForBlock,
  isOpaqueWorkingActorId,
  resolveWorkingCursorColor
} from "./working-cursor-state";
import { LiveBlockEditorWithCompose, MessageRow, RowCursorContext, TIMELINE_ROW_ID_ATTRIBUTE, toCursorFlagActor, type CursorFlagClickActor } from "./workspace-message-row";
import {
  useStableCallback
} from "./workspace-shell-helpers";
import { isHumanReadOnlyBlock, type TimelineItem } from "./workspace-shell-message-model";

const NO_LAUNCHES: readonly SerializedAgentLaunch[] = [];
const NO_REJECTIONS: readonly SerializedAgentInvocationRejection[] = [];
const NO_CONTINUATIONS: readonly SerializedAgentContinuation[] = [];
const NO_STOPS: readonly SerializedAgentStop[] = [];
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


/** Bind cursors, comments and editing commands to the document renderers. */
export function useDocumentRows(
  model: ReturnType<typeof useFlowDocument>,
  viewport: ReturnType<typeof useDocumentViewport>,
) {
  const {
    catalogChannel, space, token, localContext, isJoined, timeline, hasWorkDock, hasOlderMessages,
    olderLoadFailed, error, onDismissError, timelineScrollRef, onRunChannelCommand, currentUserIdentityId,
    writeTargetMessageId, reborningSenderKeys, onOpenPage, openingFrameVersion, highlightMessageId,
    threadRootMessage, threadRootChannel, inPageMargin, compactLayout, mobileHeaderSlot,
    documentHeaderSlot, provisional, onFocusTailComposer, onHandleApprovalInSidePanel,
    onPromoteCommentToChannel, channel, rosterKnown, unifiedDocumentFlow, activeLiveEdit,
    setActiveLiveEdit, focusedLiveBlockId, setFocusedLiveBlockId, activeLiveInsert, setActiveLiveInsert,
    inlineInsertOwner, postPaintSecondaryQueriesEnabled, agentLaunchQuery, precomputedBase,
    pageEditsByMessage, invocationQueryData, agentLaunchesByMessage, invocationRejectionsByMessage,
    stopsByMessage, continuationsByMessage, invocationTargetsByMessage, messageTargetEvidence, channelId,
    rowChannel, retryAgentLaunch, launchAnyway, timelineRef, resendRefusedSummon, ownsRefusedSummon,
    mediaStore, handleTimelineRowMount, composeContext, liveBlockDrafts, activeReductionComposer,
    setActiveReductionComposer, inlineComments, messageById, isRowStreaming, openLiveEditBlock,
    focusSubmittedEdit, closeLiveEditBlock, handleLiveBlockFocusChange, closeLiveInsert,
    commitActiveInsert, stableOnWriteAtBlock, stableOnRerunCommand, stableOnReact, stableOnMarkDone,
    hasOnMarkDone, stableOnEdit, stableOnRecall, stableOnDismissProblem, hasOnDismissProblem,
    stableOnUnsentAction, stableOnOpenThread, stableOnMentionSender, stableOnRebornSender,
    stableOnQuestionnaireAnswer, stableOnOpenAgentTrace, stableOnOpenHumanProfile,
    stableOnOpenInternalAppLink, stableOnJumpToMessage, stableOnNearTop, timelineScrollRoot,
    timelineUserGestureRef, olderSkeletonHostRef, expandedAutoFoldIds, toggleAutoFoldGroup, viewerUserId,
    mobileCursorRailEnabled, openCursorPopover, setOpenCursorPopover, closeCursorPopover,
    cursorInstancesById, cursorDirectory, resolveCursorActorName, workingCursorColors,
    resolveRemoteDraftPresentation, localCrdtUserColor, crdtSessionPool, prewarmBlockCrdt,
    liveEditCrdtConfig, continuedTurnFailures, rows, liveInstanceById, stalledInstanceIds,
    filteredBlockAliases, persistedWorkByInstance, agentCursorsByBlock, humanCursorsByBlock,
    hostRowIdByBlockKey, commentCursorsByThread, tailAgentCursors, effectiveWorkingCursors,
    loadingMemoryTrail, inlineMemoryEmbedsByMessage, linkedMemoryAssignment, remoteInsertDraftsMap,
    liveInsertVisualAnchorId, prReviewStates, handleQuickCommentBlock, isThread, canCommentOnRow,
    startInlineComment, leadingSuppressedTail, hasEditorAtEnd,
  } = model;
  const {
    stableTimelineItemKey, opening, arrivedAt, capTailSpacerActive, storedCapTailSpacerPx,
    nextTimelineFirstItemIndex, showOlderSkeleton, handleOlderSkeletonLayoutCommit,
  } = viewport;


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
  ), [olderSkeletonHostRef, timelineUserGestureRef, mobileHeaderSlot, compactLayout, inPageMargin, error, onDismissError, olderLoadFailed, hasOlderMessages, showOlderSkeleton, handleOlderSkeletonLayoutCommit, stableOnNearTop, threadRootMessage, threadRootChannel, sharedRowProps, documentHeaderSlot, channel, linkedMemoryAssignment.headerEntries, isJoined, capTailSpacerActive, storedCapTailSpacerPx]);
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
    setOpenCursorPopover,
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
    refreshDocument: openingFrameVersion?.refreshHistory,
    channel,
    token,
    isJoined: isJoined && !provisional,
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

  const joinParagraphs = useStableCallback((first: TimelineItem, left: string, last: TimelineItem, right: string) => {
    if (!first.messageId || !last.messageId || !isCoEditableFlowRow(first, isRowStreaming)
      || !isCoEditableFlowRow(last, isRowStreaming)) return false;
    const { selection, insertText } = paragraphJoin(
      { blockId: first.messageId, body: left }, { blockId: last.messageId, body: right },
    );
    void transactions.replace(selection, insertText);
    return true;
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
    if (!previous.attachments?.length) return joinParagraphs(previous, previous.body, source, body);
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
    if (!message.attachments?.length && !prev.attachments?.length) {
      return joinParagraphs(prev, prev.body, message, currentBody);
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
    if (!message.attachments?.length && !next.attachments?.length) {
      return joinParagraphs(message, currentBody, next, next.body);
    }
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

  const { flowAllSelected, selectAllFlow: selectCurrentFlow } = useFlowAllSelection(rows, channel?.id, timelineScrollRef, () => {
    setActiveLiveEdit(null);
    setFocusedLiveBlockId(null);
    setActiveLiveInsert(null);
  }, { hasOlder: hasOlderMessages && !threadRootMessage, token: isJoined && !provisional ? token : null });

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
    setActiveLiveInsert, timelineRef,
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

  return {
    mentionReadScope, channelBlockInvocationSource, pageReferenceScope, timelineFooterClassName,
    documentHeader, timelineHeader, handleCursorFlagClick, cursorPartition, aboveOffscreenItems,
    belowOffscreenItems, inspectedMobileActorKey, mobileCursorRailItems, handleMobileRailJump,
    handleMobileRailInspect, transactions, saveMergedText, removeMergedSource, mergeSavedInsert,
    renderTimelineRow,
  };
}
