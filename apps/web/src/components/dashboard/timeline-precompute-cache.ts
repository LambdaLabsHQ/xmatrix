import {
  channelPresenceInstances,
  isLiveAgentStatus,
  type BlockEvaluationTraceRecord,
  type FaceOf,
  type LiveChannel,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import { shareByKey } from "../../lib/same-value";
import { cn } from "@/lib/utils";
import {
  DOCUMENT_TAIL_TRIGGER_ATTACH_BUTTON_CLASS,
  DOCUMENT_TAIL_TRIGGER_TEXT_CLASS,
  DOCUMENT_TAIL_TRIGGER_TOP_PADDING_CLASS,
} from "@/components/document/document-layout-contract";
import {
  DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME,
} from "./row-frames";
import {
  filterTimelineForAttention,
  projectChannelAttention,
  type ChannelAttentionProjection,
  type CursorDirectoryLike,
  type HostedCommentCursorTarget,
} from "./channel-attention-projection";
import { buildConversationRows, isFoldOnlyTimelineRow } from "./conversation-activity-rows";
import { summarizeConnectorCalls } from "./connector-calls-fold";
import { isFastPlainSingleLineRowBody } from "./fast-resting-prose-row-eligibility";
import { normalizeMessageBodyForDisplay } from "./message-text";
import { isTimelineItemSuppressedByLiveInsert, splitLiveTailRows } from "./document-block-controls";
import { collectInlineCommentThreads, isHostedCommentItem } from "./reduction-request";
import { applyAutoFoldToTimelineRows, collectPrReviewStates } from "./timeline-auto-fold";
import { assignStableTimelineRowKeys, expandPageEditsScope } from "./timeline-view-model";
import { turnFailureHandoffSuccessorReplies, turnFailuresContinuedByLaterSpeech } from "./turn-failure";
import { isOpaqueWorkingActorId } from "./working-cursor-state";
import { pemMayStartCommand } from "#mbt/page_editor_models";
import type { TimelineItem } from "./workspace-shell-message-model";

export const EMPTY_HEIGHT_ESTIMATES: number[] = [];
export const TAIL_TRIGGER_BUTTON_CLASS_NAME = cn(DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME, "cursor-text outline-none");
export const TAIL_TRIGGER_INNER_FLOW_CLASS_NAME = cn(
  DOCUMENT_COLUMN_CLASS_NAME,
  "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]",
  DOCUMENT_TAIL_TRIGGER_TOP_PADDING_CLASS,
  "flex items-center justify-between gap-2",
);
export const TAIL_TRIGGER_TEXT_HIDDEN_DESKTOP_CLASS_NAME = cn(
  DOCUMENT_TAIL_TRIGGER_TEXT_CLASS,
  "md:hidden [@media(hover:none)]:block",
);
export const TAIL_TRIGGER_ATTACH_HIDDEN_DESKTOP_CLASS_NAME = cn(
  DOCUMENT_TAIL_TRIGGER_ATTACH_BUTTON_CLASS,
  "md:hidden [@media(hover:none)]:inline-flex",
);
export const TIMELINE_SCROLLER_BASE_CLASS_NAME =
  "app-message-timeline min-h-0 flex-1 overflow-y-auto [overflow-anchor:none] [scrollbar-gutter:stable]";
export const TIMELINE_SCROLLER_SETTLING_CLASS_NAME = cn(
  TIMELINE_SCROLLER_BASE_CLASS_NAME,
  "[&_[data-testid=virtuoso-item-list]]:invisible",
);
export const TIMELINE_TOP_SLOT_FLOW_CLASS_NAME = cn(
  "flex items-center justify-between gap-2 px-[var(--mobile-content-inset,1.75rem)] py-1.5 empty:hidden md:px-[var(--app-doc-inset,1.25rem)] [&>button]:pointer-events-auto",
  DOCUMENT_COLUMN_CLASS_NAME,
);
export function mayStartCommand(body: string): boolean {
  return pemMayStartCommand(body);
}

export interface PrecomputedOpeningRowHint {
  readonly body: string;
  readonly isCompactRow: boolean;
  readonly isZeroHeightRow?: boolean;
  readonly minAttachmentPx?: number;
}

export interface PrecomputedTimelineBase {
  readonly inlineComments: ReturnType<typeof collectInlineCommentThreads<TimelineItem>>;
  readonly messageById: Map<string, TimelineItem>;
  readonly timelineById: Map<string, TimelineItem>;
  readonly continuedTurnFailures: ReadonlySet<string>;
  readonly handoffSuccessorReplies: ReadonlyMap<string, string>;
  readonly visibleTimeline: readonly TimelineItem[];
  readonly loadedMessageIds: ReadonlySet<string>;
  readonly blockAliases: ReadonlyMap<string, string>;
  readonly commentTargetsByBlockId: ReadonlyMap<string, HostedCommentCursorTarget>;
  readonly baseRows: TimelineItem[];
  readonly defaultFoldedRows: TimelineItem[];
  readonly restingProjection: ChannelAttentionProjection;
  readonly restingRows: TimelineItem[];
  readonly restingMemoryOwnerEligibleIds: Set<string>;
  readonly restingOpeningRowHints: readonly PrecomputedOpeningRowHint[];
  readonly restingAllRowsFoldOnly: boolean;
  readonly restingStableRowKeys: ReturnType<typeof assignStableTimelineRowKeys>;
  readonly prReviewStates: ReturnType<typeof collectPrReviewStates>;
  readonly restingInvocationScopeMessagesById: Map<string, TimelineItem>;
  readonly hasMentionReadStatuses: boolean;
  readonly timelineSenderNames: ReadonlyMap<string, string>;
  readonly timelineSenderFaces: ReadonlyMap<string, FaceOf>;
  readonly restingAgentScopeIds: string[];
}

const precomputedTimelineCache = new WeakMap<readonly TimelineItem[], PrecomputedTimelineBase>();

export function buildMemoryOwnerEligibleIds(rows: readonly TimelineItem[]): Set<string> {
  const ids = new Set<string>();
  for (const row of rows) {
    if (row.connectorCalls?.length || row.autoFold || row.githubSlip || row.id.startsWith("activity:")) continue;
    ids.add(row.messageId || row.id);
  }
  return ids;
}

export function buildOpeningRowHints(rows: readonly TimelineItem[]): PrecomputedOpeningRowHint[] {
  return rows.map((row) => ({
    body: row.body,
    isCompactRow: Boolean(row.autoFold || row.githubSlip || row.isEvent || isFoldOnlyTimelineRow(row)),
    ...(row.attachments?.length ? { minAttachmentPx: 180 } : {}),
  }));
}

export function hasRichMessageRowsToPrewarm(rows: readonly TimelineItem[]): boolean {
  const start = Math.max(0, rows.length - 28);
  for (let i = start; i < rows.length; i += 1) {
    const row = rows[i]!;
    if (!row.body || row.autoFold || row.githubSlip || row.isEvent || row.connectorCalls?.length) continue;
    const displayBody = normalizeMessageBodyForDisplay(row.body, row.senderKind);
    if (!displayBody || isFastPlainSingleLineRowBody(displayBody)) continue;
    return true;
  }
  return false;
}

/**
 * Memoizes all pure timeline view-model derivations on the immutable `TimelineItem[]`
 * array reference so background `/tails` and `/open` warmups pay O(N) folding,
 * inline-comment extraction, and resting attention projection off the `pointerdown`
 * critical path (`0.002 ms` O(1) lookup on switch Frame 0).
 */
export function getPrecomputedTimelineBase(timeline: readonly TimelineItem[]): PrecomputedTimelineBase {
  const cached = precomputedTimelineCache.get(timeline);
  if (cached) return cached;

  const inlineComments = collectInlineCommentThreads<TimelineItem>(timeline);
  const messageById = new Map<string, TimelineItem>();
  const timelineById = new Map<string, TimelineItem>();
  for (const item of timeline) {
    timelineById.set(item.messageId || item.id, item);
    if (item.messageId && !item.recalledAt) {
      messageById.set(item.messageId, item);
    }
  }
  const continuedTurnFailures = turnFailuresContinuedByLaterSpeech(timeline);
  const handoffSuccessorReplies = turnFailureHandoffSuccessorReplies(timeline);
  const { visibleTimeline, loadedMessageIds, blockAliases, commentTargetsByBlockId } = filterTimelineForAttention({
    timeline: timeline as TimelineItem[],
    hostedThreads: inlineComments.threadById.values(),
    hostedMessageIds: inlineComments.hostedMessageIds,
    isFilteredOut: (m) => Boolean(
      (m.recalledAt && m.localSave !== "failed")
      || continuedTurnFailures.has(m.id)
      || isHostedCommentItem(m, inlineComments.hostedMessageIds),
    ),
  });
  const baseRows = buildConversationRows([...visibleTimeline]);
  const emptyStringSet: ReadonlySet<string> = new Set();
  const emptyStringMap: ReadonlyMap<string, string> = new Map();
  const emptyCursorDirectory: CursorDirectoryLike = {
    names: emptyStringMap,
    faces: new Map<string, FaceOf>(),
  };
  const defaultFoldedRows = applyAutoFoldToTimelineRows(baseRows, {
    expandedGroupIds: emptyStringSet,
    prCollapseMode: "multi_event",
  });
  const restingProjection = projectChannelAttention({
    foldedRows: defaultFoldedRows,
    workingCursors: [],
    onlineInstances: [],
    cursorDirectory: emptyCursorDirectory,
    workingCursorColors: emptyStringMap,
    blockAliases,
    commentTargetsByBlockId,
    loadedMessageIds,
  });
  const restingRows = [...restingProjection.visibleRows];
  for (const row of restingRows) {
    if (row.connectorCalls?.length) summarizeConnectorCalls(row.connectorCalls);
    if (row.ownedConnectorGroups?.length) {
      for (const group of row.ownedConnectorGroups) {
        if (group.connectorCalls?.length) summarizeConnectorCalls(group.connectorCalls);
      }
    }
  }
  const restingMemoryOwnerEligibleIds = buildMemoryOwnerEligibleIds(restingRows);
  const restingOpeningRowHints = buildOpeningRowHints(restingRows);
  const restingAllRowsFoldOnly = restingRows.length > 0 && restingRows.every(isFoldOnlyTimelineRow);
  const restingStableRowKeys = assignStableTimelineRowKeys(restingRows, new Map());
  const prReviewStates = collectPrReviewStates(timeline as TimelineItem[]);
  const restingAgentScopeIds = expandPageEditsScope(timeline as TimelineItem[], undefined, undefined);
  const restingInvocationScopeMessagesById = new Map<string, TimelineItem>();
  let hasMentionReadStatuses = false;
  const timelineSenderNames = new Map<string, string>();
  const timelineSenderFaces = new Map<string, FaceOf>();
  const setCleanSenderName = (key: string | undefined, value: string | undefined) => {
    if (!key) return;
    const clean = value?.trim().replace(/^@+/, "") ?? "";
    if (clean && !isOpaqueWorkingActorId(clean)) timelineSenderNames.set(key, clean);
  };
  for (const item of timeline) {
    if (item.mentionReadStatuses?.length) hasMentionReadStatuses = true;
    if (/[@＠]/u.test(item.body)) {
      restingInvocationScopeMessagesById.set(item.messageId || item.id, item);
    }
    if (item.senderInstanceId) {
      setCleanSenderName(`agent:${item.senderInstanceId}`, item.author);
      timelineSenderFaces.set(`agent:${item.senderInstanceId}`, item.face);
    }
    if (item.senderId?.startsWith("user:")) {
      setCleanSenderName(item.senderId, item.author);
      timelineSenderFaces.set(item.senderId, item.face);
    }
  }

  const entry: PrecomputedTimelineBase = {
    inlineComments,
    messageById,
    timelineById,
    continuedTurnFailures,
    handoffSuccessorReplies,
    visibleTimeline,
    loadedMessageIds,
    blockAliases,
    commentTargetsByBlockId,
    baseRows,
    defaultFoldedRows,
    restingProjection,
    restingRows,
    restingMemoryOwnerEligibleIds,
    restingOpeningRowHints,
    restingAllRowsFoldOnly,
    restingStableRowKeys,
    prReviewStates,
    restingInvocationScopeMessagesById,
    hasMentionReadStatuses,
    timelineSenderNames,
    timelineSenderFaces,
    restingAgentScopeIds,
  };
  precomputedTimelineCache.set(timeline, entry);
  return entry;
}

export function computeTimelineRowsAndAttention(input: {
  readonly timeline: TimelineItem[];
  readonly precomputedBase: PrecomputedTimelineBase;
  readonly inlineComments: PrecomputedTimelineBase["inlineComments"];
  readonly suppressedClientMessageIds: ReadonlySet<string> | undefined;
  readonly liveInsertSuppressedIds: ReadonlySet<string>;
  readonly inPageMargin: boolean;
  readonly workingCursors: readonly WorkingPresenceRecord[];
  readonly evictedWorkingAgentIds: ReadonlySet<string> | readonly string[];
  readonly channel: LiveChannel | null | undefined;
  readonly rosterKnown: boolean;
  readonly expandedAutoFoldIds: ReadonlySet<string>;
  readonly cursorDirectory: CursorDirectoryLike;
  readonly workingCursorColors: ReadonlyMap<string, string>;
  readonly viewerUserId: string | null | undefined;
  readonly hasOlderMessages: boolean;
  readonly evaluationTraces: readonly BlockEvaluationTraceRecord[] | undefined;
  readonly heldRowsRef: { current: TimelineItem[] };
  readonly locale?: "en" | "zh";
}) {
  const {
    timeline, precomputedBase, inlineComments, suppressedClientMessageIds, liveInsertSuppressedIds,
    inPageMargin, workingCursors, evictedWorkingAgentIds, channel, rosterKnown,
    expandedAutoFoldIds, cursorDirectory, workingCursorColors, viewerUserId,
    hasOlderMessages, evaluationTraces, heldRowsRef, locale,
  } = input;
  const onlineInstances = channel && channel.presence && "instances" in channel.presence
    ? channelPresenceInstances(channel.presence).filter((instance) => isLiveAgentStatus(instance.status))
    : [];
  const hasInsertSuppressed = liveInsertSuppressedIds.size > 0;
  const canUsePrecomputedFold = !hasInsertSuppressed && !inPageMargin && expandedAutoFoldIds.size === 0;
  const canUsePrecomputedResting =
    inlineComments === precomputedBase.inlineComments
    && canUsePrecomputedFold
    && onlineInstances.length === 0
    && workingCursors.length === 0
    && (!evaluationTraces || evaluationTraces.length === 0)
    && (!suppressedClientMessageIds || suppressedClientMessageIds.size === 0);
  if (canUsePrecomputedResting) {
    const p = precomputedBase.restingProjection;
    const sharedRows = (heldRowsRef.current = heldRowsRef.current.length === 0
      ? precomputedBase.restingRows
      : shareByKey(heldRowsRef.current, precomputedBase.restingRows, (row) => row.id));
    return {
      rows: sharedRows,
      editorIndex: -1,
      liveInstanceById: new Map<string, (typeof onlineInstances)[number]>(),
      stalledInstanceIds: new Set<string>(),
      filteredBlockAliases: precomputedBase.blockAliases,
      commentTargetsByBlockId: precomputedBase.commentTargetsByBlockId,
      persistedWorkByInstance: p.persistedWorkByInstance,
      agentCursorsByBlock: p.agentCursorsByBlock,
      humanCursorsByBlock: p.humanCursorsByBlock,
      hostRowIdByBlockKey: p.hostRowIdByBlockKey,
      commentCursorsByThread: p.commentCursorsByThread,
      tailAgentCursors: p.tailAgentCursors,
      liveMemoryCursors: p.liveMemoryCursors,
      effectiveWorkingCursors: p.effectiveWorkingCursors,
    };
  }
  const { visibleTimeline, loadedMessageIds, blockAliases, commentTargetsByBlockId } = hasInsertSuppressed || inlineComments !== precomputedBase.inlineComments
    ? filterTimelineForAttention({
        timeline,
        hostedThreads: inlineComments.threadById.values(),
        hostedMessageIds: inlineComments.hostedMessageIds,
        isFilteredOut: (m) => Boolean(
          (m.recalledAt && m.localSave !== "failed")
          || precomputedBase.continuedTurnFailures.has(m.id)
          || isTimelineItemSuppressedByLiveInsert(m, liveInsertSuppressedIds)
          || isHostedCommentItem(m, inlineComments.hostedMessageIds),
        ),
      })
    : precomputedBase;
  const baseRows = hasInsertSuppressed ? buildConversationRows([...visibleTimeline]) : precomputedBase.baseRows;
  const foldedRows = inPageMargin
    ? baseRows
    : (canUsePrecomputedFold
        ? precomputedBase.defaultFoldedRows
        : applyAutoFoldToTimelineRows(baseRows, {
            expandedGroupIds: expandedAutoFoldIds,
            prCollapseMode: "multi_event",
          }));
  const liveInstanceById = new Map<string, (typeof onlineInstances)[number]>(
    onlineInstances.map((instance) => [String(instance.id), instance] as const),
  );
  const stalledInstanceIds = new Set<string>(
    onlineInstances
      .filter((instance) => instance.runtimeState?.status === "running" && instance.runtimeState?.issue?.kind === "stalled")
      .map((instance) => String(instance.id)),
  );
  const projection = projectChannelAttention({
    foldedRows,
    workingCursors,
    onlineInstances,
    evictedAgentIds: evictedWorkingAgentIds,
    rosterKnown,
    cursorDirectory,
    workingCursorColors,
    viewerUserId,
    hasOlderMessages,
    blockAliases,
    commentTargetsByBlockId,
    loadedMessageIds,
    evaluationTraces,
    locale,
  });
  const { items, editorIndex } = splitLiveTailRows(projection.visibleRows, suppressedClientMessageIds);
  const sharedRows = (heldRowsRef.current = shareByKey(heldRowsRef.current, items, (row) => row.id));
  return {
    rows: sharedRows,
    editorIndex,
    liveInstanceById,
    stalledInstanceIds,
    filteredBlockAliases: blockAliases,
    commentTargetsByBlockId,
    persistedWorkByInstance: projection.persistedWorkByInstance,
    agentCursorsByBlock: projection.agentCursorsByBlock,
    humanCursorsByBlock: projection.humanCursorsByBlock,
    hostRowIdByBlockKey: projection.hostRowIdByBlockKey,
    commentCursorsByThread: projection.commentCursorsByThread,
    tailAgentCursors: projection.tailAgentCursors,
    liveMemoryCursors: projection.liveMemoryCursors,
    effectiveWorkingCursors: projection.effectiveWorkingCursors,
  };
}
