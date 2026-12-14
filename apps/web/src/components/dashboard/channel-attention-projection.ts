/**
 * Pure functional timeline projection for Channel collaborative cursors.
 *
 * Input: ONE authoritative `working_presence` stream (already guaranteed <= 1 record
 * per `(actor.kind, actor.id)` by Hub's per-Instance `createAgentAttentionPipe` and
 * Web's `createChannelFrameStream`).
 *
 * Output: 1:1 placement onto rendered content blocks (or the single timeline tail slot
 * when a brand-new empty Channel has no content blocks yet). Zero priority arbiters,
 * zero client-side history parking guesses, zero synthetic `liveWork` rows.
 */

import { cursorAgentPlacementSlot, cursorFallbackBlockChoice, evalTraceSurfaceMode } from "@xmatrix/core-mbt";
import {
  isActiveWorkingPresenceVerb,
  pipeValue,
  workingPresenceActorKey,
  type AgentInstancePresence,
  type BlockEvaluationTraceRecord,
  type ChannelActivity,
  type FaceOf,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import { timelineItemActivity } from "./conversation-activity-rows";
import { extractWorkingPresenceSelection } from "./collaborative-selection";
import { timelineRowMemberKeys } from "./timeline-view-model";
import {
  formatWorkingCursorAction,
  isOpaqueWorkingActorId,
  resolveWorkingActorDisplayName,
  resolveWorkingCursorColor,
} from "./working-cursor-state";
import type { TimelineItem } from "./workspace-shell-message-model";

export interface CursorDirectoryLike {
  readonly names: ReadonlyMap<string, string>;
  readonly faces: ReadonlyMap<string, FaceOf>;
}

export interface InlineRowCursorDescriptor {
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly color: string;
  readonly label: string;
  readonly verbText: string;
  readonly showCaret: boolean;
  readonly face?: FaceOf;
  readonly liveInstanceId?: string;
  readonly charOffset?: number;
  readonly charEnd?: number;
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
}

export interface PlacedAgentCursor {
  readonly instanceId: string;
  readonly blockId?: string;
  readonly descriptor: InlineRowCursorDescriptor;
  readonly record: WorkingPresenceRecord;
  readonly resting: boolean;
}

/** A live Agent cursor currently reading or editing a Memory page/section from this Flow. */
export interface PlacedMemoryCursor {
  readonly instanceId: string;
  readonly pageId: string;
  readonly blockId: string;
  readonly descriptor: InlineRowCursorDescriptor;
  readonly record: WorkingPresenceRecord;
}

export interface HostedCommentCursorTarget {
  readonly threadId: string;
  readonly targetMessageId: string;
  readonly entryId?: string;
}

export interface PlacedCommentCursor {
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly threadId: string;
  readonly entryId?: string;
  readonly descriptor: InlineRowCursorDescriptor;
  readonly record: WorkingPresenceRecord;
  readonly resting: boolean;
}

export interface PersistedLiveWorkMeta {
  readonly activity: Extract<ChannelActivity, { kind: "work" }>;
  readonly messageId?: string;
}

export interface ChannelAttentionProjection {
  /** Timeline rows with online Agents' in-progress persisted work rows hidden (folded into their cursor). */
  readonly visibleRows: readonly TimelineItem[];
  /** Agent cursors placed on rendered content blocks (`blockId -> list`, every instanceId <= 1 globally). */
  readonly agentCursorsByBlock: ReadonlyMap<string, readonly PlacedAgentCursor[]>;
  /** Active remote Human cursors placed on rendered host blocks (`blockId -> list`, every userId <= 1 globally). */
  readonly humanCursorsByBlock: ReadonlyMap<string, readonly WorkingPresenceRecord[]>;
  /** Canonical top-level host `row.id` owning each renderable host block key (enforces 1-to-1 rendered ownership). */
  readonly hostRowIdByBlockKey: ReadonlyMap<string, string>;
  /** Agent and remote Human cursors placed inside hosted inline comment threads (`threadId -> list`). */
  readonly commentCursorsByThread: ReadonlyMap<string, readonly PlacedCommentCursor[]>;
  /** Remote Human user IDs currently placed inside a hosted inline comment thread (excluded from parent prose block). */
  readonly commentPlacedUserIds: ReadonlySet<string>;
  /** Unanchored active Agent cursors when the Channel has no content blocks yet. */
  readonly tailAgentCursors: readonly PlacedAgentCursor[];
  /** Live Agent cursors currently focused on a Memory page/section from this Flow. */
  readonly liveMemoryCursors: readonly PlacedMemoryCursor[];
  /** Authoritative working_presence records remapped to rendered host blocks (for viewport edge counters). */
  readonly effectiveWorkingCursors: readonly WorkingPresenceRecord[];
  /** Latest persisted in-progress work activity per Agent (for CursorInstancePopover details on click). */
  readonly persistedWorkByInstance: ReadonlyMap<string, PersistedLiveWorkMeta>;
}

export interface BlockCursorAssignment {
  readonly hasWorkingCursor: boolean;
  readonly primaryWorkingCursor?: InlineRowCursorDescriptor;
  readonly extraActiveCursors?: readonly InlineRowCursorDescriptor[];
  readonly parkedCursors?: readonly InlineRowCursorDescriptor[];
  /** Reading record (Agent or remote Human) anchored on this block for unified reading-focus cues. */
  readonly readingRecord?: WorkingPresenceRecord;
  readonly blockPresenceRecords: readonly WorkingPresenceRecord[];
}

function isRenderableHostBlock(row: TimelineItem): boolean {
  if (row.recalledAt) return false;
  if (timelineItemActivity(row)?.kind === "work") return false;
  return Boolean(row.messageId || row.id);
}

function registerRowAliases(row: TimelineItem, hostKey: string, aliasToHostBlock: Map<string, string>): void {
  aliasToHostBlock.set(hostKey, hostKey);
  for (const memberKey of timelineRowMemberKeys(row)) {
    aliasToHostBlock.set(memberKey, hostKey);
  }
}

function rowBlockKey(row: TimelineItem): string {
  return row.messageId || row.id;
}

function cleanLabel(value: string | undefined): string | undefined {
  const trimmed = value?.trim().replace(/^@+/, "");
  return trimmed && !isOpaqueWorkingActorId(trimmed) ? trimmed : undefined;
}

function resolveAgentDisplay(
  instanceId: string,
  record: WorkingPresenceRecord,
  onlineById: ReadonlyMap<string, AgentInstancePresence>,
  cursorDirectory: CursorDirectoryLike,
  workingCursorColors: ReadonlyMap<string, string>,
): { readonly label: string; readonly color: string; readonly face: FaceOf } {
  const actorKey = `agent:${instanceId}`;
  const online = onlineById.get(instanceId);
  const onlineName = online?.channelInstanceId
    ? `${online.agentName}:${online.channelInstanceId}`
    : (online?.label || online?.agentName);
  const label =
    cleanLabel(cursorDirectory.names.get(actorKey))
    ?? cleanLabel(onlineName)
    ?? cleanLabel(record.actor.name)
    ?? "Agent";
  const face = cursorDirectory.faces.get(actorKey) ?? { kind: "agent", id: instanceId, name: label };
  const color = resolveWorkingCursorColor({ kind: "agent", id: instanceId, name: label }, workingCursorColors);
  return { label, color, face };
}

interface TimelineHostIndex {
  readonly hostBlockIds: ReadonlySet<string>;
  readonly hostRowIdByBlockKey: ReadonlyMap<string, string>;
  readonly hostBlockOrderById: ReadonlyMap<string, number>;
  /** Real rendered host blocks and their folded/absorbed member keys (never recalled/unanchored rows). */
  readonly memberToHostBlock: ReadonlyMap<string, string>;
  readonly aliasToHostBlock: ReadonlyMap<string, string>;
  readonly knownNonHostIds: ReadonlySet<string>;
  readonly lastHostBlockId?: string;
  readonly lastAuthoredHostBlockByInstance: ReadonlyMap<string, string>;
  readonly persistedWorkUpdatedAtMsByInstance: ReadonlyMap<string, number>;
  readonly persistedWorkByInstance: ReadonlyMap<string, PersistedLiveWorkMeta>;
}

function traceTimestampMs(iso: string | undefined): number {
  const parsed = iso ? Date.parse(iso) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
}

function indexTimelineHosts(rows: readonly TimelineItem[]): TimelineHostIndex {
  const hostBlockIds = new Set<string>();
  const hostRowIdByBlockKey = new Map<string, string>();
  const hostBlockOrderById = new Map<string, number>();
  const memberToHostBlock = new Map<string, string>();
  const aliasToHostBlock = new Map<string, string>();
  const knownNonHostIds = new Set<string>();
  const persistedWorkUpdatedAtMsByInstance = new Map<string, number>();
  const persistedWorkByInstance = new Map<string, PersistedLiveWorkMeta>();
  const lastAuthoredHostBlockByInstance = new Map<string, string>();
  let lastHostBlockId: string | undefined;
  let hostBlockOrder = 0;

  for (const row of rows) {
    const recordLiveWork = (trace: TimelineItem) => {
      const traceActivity = trace.recalledAt ? undefined : timelineItemActivity(trace);
      if (traceActivity?.kind !== "work" || !trace.senderInstanceId) return;
      if (traceActivity.inProgress) {
        persistedWorkUpdatedAtMsByInstance.set(
          trace.senderInstanceId,
          Math.max(traceTimestampMs(traceActivity.endedAt), traceTimestampMs(traceActivity.startedAt)),
        );
        persistedWorkByInstance.set(trace.senderInstanceId, {
          activity: traceActivity,
          ...(trace.messageId ? { messageId: trace.messageId } : {}),
        });
      } else {
        // A later finalized work row supersedes any earlier orphaned `inProgress` row.
        persistedWorkUpdatedAtMsByInstance.delete(trace.senderInstanceId);
        persistedWorkByInstance.delete(trace.senderInstanceId);
      }
    };
    if (isRenderableHostBlock(row)) {
      const key = rowBlockKey(row);
      hostBlockIds.add(key);
      hostRowIdByBlockKey.set(key, row.id);
      hostBlockOrderById.set(key, hostBlockOrder);
      hostBlockOrder += 1;
      registerRowAliases(row, key, memberToHostBlock);
      registerRowAliases(row, key, aliasToHostBlock);
      if (row.senderKind === "agent" && row.senderInstanceId) {
        lastAuthoredHostBlockByInstance.set(row.senderInstanceId, key);
      }
      if (row.editedBy?.kind === "agent" && row.editedBy.instanceId) {
        lastAuthoredHostBlockByInstance.set(row.editedBy.instanceId, key);
      }
      for (const trace of row.attachedWorkTraces ?? []) recordLiveWork(trace);
      lastHostBlockId = key;
      continue;
    }
    const key = rowBlockKey(row);
    knownNonHostIds.add(key);
    if (row.id !== key) knownNonHostIds.add(row.id);
    if (row.foldedWorkTraces?.length) {
      for (const trace of row.foldedWorkTraces) {
        if (trace.messageId) knownNonHostIds.add(trace.messageId);
        if (trace.id) knownNonHostIds.add(trace.id);
        recordLiveWork(trace);
      }
    } else {
      recordLiveWork(row);
    }
    if (lastHostBlockId) {
      aliasToHostBlock.set(key, lastHostBlockId);
      if (row.id !== key) aliasToHostBlock.set(row.id, lastHostBlockId);
    }
  }
  // If a work/recalled row appeared before any host block, map it to the last host block once known.
  if (lastHostBlockId) {
    for (const id of knownNonHostIds) {
      if (!aliasToHostBlock.has(id)) aliasToHostBlock.set(id, lastHostBlockId);
    }
  }

  return {
    hostBlockIds,
    hostRowIdByBlockKey,
    hostBlockOrderById,
    memberToHostBlock,
    aliasToHostBlock,
    knownNonHostIds,
    lastHostBlockId,
    lastAuthoredHostBlockByInstance,
    persistedWorkUpdatedAtMsByInstance,
    persistedWorkByInstance,
  };
}

export interface HostedCommentThreadLike {
  readonly id: string;
  readonly targetMessageId: string;
  readonly root: { readonly id?: string; readonly messageId?: string; readonly clientMessageId?: string };
  readonly replies: readonly { readonly id?: string; readonly messageId?: string; readonly clientMessageId?: string }[];
}

/**
 * Filters non-rendered timeline messages while recording `loadedMessageIds` and
 * `blockAliases` (hosted inline comments -> target block, other filtered messages
 * -> nearest preceding visible block) so `projectChannelAttention` and jumps never
 * mistake loaded-but-filtered rows for unloaded older history.
 */
export function filterTimelineForAttention(params: {
  readonly timeline: readonly TimelineItem[];
  readonly hostedThreads: Iterable<HostedCommentThreadLike>;
  readonly hostedMessageIds: ReadonlySet<string>;
  readonly isFilteredOut: (item: TimelineItem) => boolean;
}): {
  readonly visibleTimeline: readonly TimelineItem[];
  readonly loadedMessageIds: ReadonlySet<string>;
  readonly blockAliases: ReadonlyMap<string, string>;
  readonly commentTargetsByBlockId: ReadonlyMap<string, HostedCommentCursorTarget>;
} {
  const { timeline, hostedThreads, hostedMessageIds, isFilteredOut } = params;
  const loadedMessageIds = new Set<string>();
  const blockAliases = new Map<string, string>();
  const commentTargetsByBlockId = new Map<string, HostedCommentCursorTarget>();
  for (const thread of hostedThreads) {
    const rootHosted = hostedMessageIds.has(thread.id)
      || Boolean(thread.root.id && hostedMessageIds.has(thread.root.id))
      || Boolean(thread.root.messageId && hostedMessageIds.has(thread.root.messageId));
    if (!rootHosted) continue;
    const rootTarget: HostedCommentCursorTarget = {
      threadId: thread.id,
      targetMessageId: thread.targetMessageId,
    };
    blockAliases.set(thread.id, thread.targetMessageId);
    commentTargetsByBlockId.set(thread.id, rootTarget);
    if (thread.root.id) {
      blockAliases.set(thread.root.id, thread.targetMessageId);
      commentTargetsByBlockId.set(thread.root.id, rootTarget);
    }
    if (thread.root.messageId) {
      blockAliases.set(thread.root.messageId, thread.targetMessageId);
      commentTargetsByBlockId.set(thread.root.messageId, rootTarget);
    }
    for (const reply of thread.replies) {
      const replyEntryId = reply.messageId || reply.id;
      const replyTarget: HostedCommentCursorTarget = {
        threadId: thread.id,
        targetMessageId: thread.targetMessageId,
        ...(replyEntryId ? { entryId: replyEntryId } : {}),
      };
      if (reply.messageId) {
        blockAliases.set(reply.messageId, thread.targetMessageId);
        commentTargetsByBlockId.set(reply.messageId, replyTarget);
      }
      if (reply.id) {
        blockAliases.set(reply.id, thread.targetMessageId);
        commentTargetsByBlockId.set(reply.id, replyTarget);
      }
    }
  }
  const visibleTimeline: TimelineItem[] = [];
  let lastVisibleKey: string | undefined;
  for (const item of timeline) {
    if (item.id) loadedMessageIds.add(item.id);
    if (item.messageId) loadedMessageIds.add(item.messageId);
    if (isFilteredOut(item)) {
      if (lastVisibleKey) {
        if (item.messageId && !blockAliases.has(item.messageId)) blockAliases.set(item.messageId, lastVisibleKey);
        if (item.id && !blockAliases.has(item.id)) blockAliases.set(item.id, lastVisibleKey);
      }
      continue;
    }
    lastVisibleKey = item.messageId || item.id;
    visibleTimeline.push(item);
  }
  return { visibleTimeline, loadedMessageIds, blockAliases, commentTargetsByBlockId };
}

function stripBlockTextCoordinates(record: WorkingPresenceRecord): WorkingPresenceRecord {
  const raw = record as WorkingPresenceRecord & { selectionStart?: unknown; selectionEnd?: unknown };
  if (
    raw.charOffset === undefined
    && raw.charEnd === undefined
    && raw.selectionStart === undefined
    && raw.selectionEnd === undefined
  ) {
    return record;
  }
  const next = { ...record } as Record<string, unknown>;
  delete next.charOffset;
  delete next.charEnd;
  delete next.selectionStart;
  delete next.selectionEnd;
  return next as unknown as WorkingPresenceRecord;
}

function buildRemoteHumanDescriptor(params: {
  readonly record: WorkingPresenceRecord;
  readonly viewerUserId?: string | null;
  readonly workingCursorColors: ReadonlyMap<string, string>;
  readonly cursorDirectory: CursorDirectoryLike;
  readonly insideComment?: boolean;
}): InlineRowCursorDescriptor {
  const { record, viewerUserId, workingCursorColors, cursorDirectory, insideComment = false } = params;
  const actorKey = workingPresenceActorKey(record.actor);
  const label = resolveWorkingActorDisplayName(record, (r) => cursorDirectory.names.get(workingPresenceActorKey(r.actor)));
  const showCaret = record.verb === "editing" || record.verb === "writing";
  const selection = extractWorkingPresenceSelection(record);
  const effectiveRecord = insideComment && record.object?.trim() === "评论"
    ? { ...record, object: undefined }
    : record;
  return {
    actorKind: "user",
    actorId: record.actor.id,
    color: resolveWorkingCursorColor({ kind: "user", id: record.actor.id, name: label }, workingCursorColors),
    label,
    verbText: formatWorkingCursorAction(effectiveRecord, viewerUserId),
    showCaret,
    face: cursorDirectory.faces.get(actorKey) ?? { kind: "user", id: record.actor.id, name: label },
    ...(record.charOffset !== undefined ? { charOffset: record.charOffset } : {}),
    ...(record.charEnd !== undefined ? { charEnd: record.charEnd } : {}),
    ...selection,
  };
}

/**
 * Pure `pipeValue` projection from the single `working_presence` stream onto rendered
 * timeline blocks. Every Agent Instance maps to at most ONE block (or tail slot).
 */
export function projectChannelAttention(params: {
  readonly foldedRows: readonly TimelineItem[];
  readonly workingCursors: readonly WorkingPresenceRecord[];
  readonly onlineInstances: readonly AgentInstancePresence[];
  /** Agent instance IDs explicitly evicted from this Channel via unanchored `verb: "idle"` (cross-channel move / disconnect). */
  readonly evictedAgentIds?: ReadonlySet<string> | readonly string[];
  /**
   * True when the Channel's authoritative presence roster has hydrated (so an empty
   * `onlineInstances` means zero live Agents rather than "roster not loaded yet").
   */
  readonly rosterKnown?: boolean;
  readonly cursorDirectory: CursorDirectoryLike;
  readonly workingCursorColors: ReadonlyMap<string, string>;
  readonly viewerUserId?: string | null;
  readonly hasOlderMessages?: boolean;
  /** Optional mapping from filtered/hosted message IDs (e.g. inline comments, recalled rows) to a visible host message ID. */
  readonly blockAliases?: ReadonlyMap<string, string>;
  /** Optional mapping from hosted comment/reply message IDs to their inline comment thread slot. */
  readonly commentTargetsByBlockId?: ReadonlyMap<string, HostedCommentCursorTarget>;
  /** Optional set of all loaded message IDs in `timeline` so filtered-out loaded rows are never misclassified as unloaded older history. */
  readonly loadedMessageIds?: ReadonlySet<string>;
  /** Authoritative block-level evaluation traces from `data.block_evaluation_traces` (outside `channel_messages`). */
  readonly evaluationTraces?: readonly BlockEvaluationTraceRecord[];
}): ChannelAttentionProjection {
  const {
    foldedRows,
    workingCursors,
    onlineInstances,
    evictedAgentIds,
    rosterKnown,
    cursorDirectory,
    workingCursorColors,
    viewerUserId,
    hasOlderMessages = false,
    blockAliases,
    commentTargetsByBlockId,
    loadedMessageIds,
    evaluationTraces = [],
  } = params;

  const index = indexTimelineHosts(foldedRows);
  const resolveHostBlock = (rawBlockId: string | undefined): string | undefined => {
    if (!rawBlockId) return undefined;
    const direct = index.aliasToHostBlock.get(rawBlockId);
    if (direct) return direct;
    const aliased = blockAliases?.get(rawBlockId);
    return aliased ? index.aliasToHostBlock.get(aliased) : undefined;
  };
  const isKnownLoadedNonHost = (rawBlockId: string): boolean =>
    index.knownNonHostIds.has(rawBlockId) || Boolean(loadedMessageIds?.has(rawBlockId));
  const onlineById = new Map<string, AgentInstancePresence>();
  for (const inst of onlineInstances) onlineById.set(inst.id, inst);
  const rosterAuthoritative = rosterKnown ?? onlineById.size > 0;
  const isOnlineAgent = (instanceId: string): boolean =>
    rosterAuthoritative ? onlineById.has(instanceId) : true;

  const persistedWorkByInstance = new Map<string, PersistedLiveWorkMeta>(index.persistedWorkByInstance);
  const ledgerTracesByHostKey = new Map<string, BlockEvaluationTraceRecord[]>();
  const newestRunningTraceByInstance = new Map<
    string,
    { readonly ts: number; readonly trace: BlockEvaluationTraceRecord; readonly turn: BlockEvaluationTraceRecord["turns"][number] }
  >();
  const newestSettledTraceMsByInstance = new Map<string, number>();

  for (const trace of evaluationTraces) {
    const hasActiveCursorForActor = Boolean(
      trace.actorInstanceId && isOnlineAgent(trace.actorInstanceId),
    );
    const traceTs = Math.max(
      traceTimestampMs(trace.updatedAt),
      traceTimestampMs(trace.turns[trace.turns.length - 1]?.endedAt),
      traceTimestampMs(trace.turns[trace.turns.length - 1]?.startedAt),
    );
    if (trace.actorInstanceId) {
      if (trace.status === "running") {
        const activeTurn = [...trace.turns].reverse().find((t) => t.inProgress) ?? trace.turns[trace.turns.length - 1];
        if (activeTurn) {
          const prevBest = newestRunningTraceByInstance.get(trace.actorInstanceId);
          // `evaluationTraces` is returned newest-first (`updated_at DESC`); keep
          // the newest running trace rather than letting older rows overwrite it.
          if (!prevBest || traceTs > prevBest.ts) {
            newestRunningTraceByInstance.set(trace.actorInstanceId, { ts: traceTs, trace, turn: activeTurn });
          }
        }
      } else {
        const prevSettled = newestSettledTraceMsByInstance.get(trace.actorInstanceId) ?? Number.NEGATIVE_INFINITY;
        if (traceTs > prevSettled) {
          newestSettledTraceMsByInstance.set(trace.actorInstanceId, traceTs);
        }
      }
    }
    const resolvedSubject = trace.subjectBlockId ? resolveHostBlock(trace.subjectBlockId) : undefined;
    const mode = evalTraceSurfaceMode({
      isRunning: trace.status === "running",
      hasActiveCursorForActor,
      hasSubjectBlock: Boolean(resolvedSubject),
    });
    if (mode !== "block_provenance_badge" || !resolvedSubject) continue;
    const list = ledgerTracesByHostKey.get(resolvedSubject);
    if (list) list.push(trace);
    else ledgerTracesByHostKey.set(resolvedSubject, [trace]);
  }

  for (const [instanceId, settledMs] of newestSettledTraceMsByInstance) {
    const legacyMs = index.persistedWorkUpdatedAtMsByInstance.get(instanceId);
    if (legacyMs !== undefined && settledMs > legacyMs) {
      persistedWorkByInstance.delete(instanceId);
    }
  }
  for (const [instanceId, candidate] of newestRunningTraceByInstance) {
    const newestSettledMs = newestSettledTraceMsByInstance.get(instanceId) ?? Number.NEGATIVE_INFINITY;
    // Ignore abandoned zombie `running` traces once the same Instance has a strictly newer settled trace.
    if (newestSettledMs > candidate.ts) continue;
    persistedWorkByInstance.set(instanceId, {
      activity: {
        kind: "work",
        startedAt: candidate.turn.startedAt,
        endedAt: candidate.turn.endedAt,
        steps: [...candidate.turn.steps],
        inProgress: true,
      },
      messageId: candidate.trace.evaluationId,
    });
  }

  const agentCursorsByBlock = new Map<string, PlacedAgentCursor[]>();
  const humanCursorsByBlock = new Map<string, WorkingPresenceRecord[]>();
  const commentCursorsByThread = new Map<string, PlacedCommentCursor[]>();
  const commentPlacedUserIds = new Set<string>();
  const tailAgentCursors: PlacedAgentCursor[] = [];
  const liveMemoryCursors: PlacedMemoryCursor[] = [];
  const effectiveWorkingCursors: WorkingPresenceRecord[] = [];
  const seenAgentIds = new Set<string>();

  const pushCommentCursor = (placed: PlacedCommentCursor) => {
    const list = commentCursorsByThread.get(placed.threadId);
    if (list) list.push(placed);
    else commentCursorsByThread.set(placed.threadId, [placed]);
  };

  pipeValue(
    workingCursors,
    // 1. Keep only remote humans and online Agents (1:1 from authoritative stream).
    (records) =>
      records.filter((record) => {
        if (record.actor.kind === "user") {
          return !viewerUserId || record.actor.id !== viewerUserId;
        }
        return isOnlineAgent(record.actor.id);
      }),
    // 2. Place each record onto at most one block, inline comment thread, or tail slot.
    (records) => {
      for (const record of records) {
        if (record.actor.kind === "user") {
          const commentTarget = record.blockId ? commentTargetsByBlockId?.get(record.blockId) : undefined;
          const commentHostVisible = Boolean(
            commentTarget && index.hostBlockIds.has(index.aliasToHostBlock.get(commentTarget.targetMessageId) ?? commentTarget.targetMessageId),
          );
          if (commentTarget && commentHostVisible && isActiveWorkingPresenceVerb(record.verb)) {
            commentPlacedUserIds.add(record.actor.id);
            pushCommentCursor({
              actorKind: "user",
              actorId: record.actor.id,
              threadId: commentTarget.threadId,
              ...(commentTarget.entryId ? { entryId: commentTarget.entryId } : {}),
              descriptor: buildRemoteHumanDescriptor({
                record,
                viewerUserId,
                workingCursorColors,
                cursorDirectory,
                insideComment: true,
              }),
              record,
              resting: false,
            });
            effectiveWorkingCursors.push(record);
            continue;
          }
          const memberHostBlock = record.blockId ? index.memberToHostBlock.get(record.blockId) : undefined;
          const unloadedOlderUserBlock = Boolean(
            record.blockId && !memberHostBlock && hasOlderMessages && !isKnownLoadedNonHost(record.blockId),
          );
          const resolvedUserBlockId = memberHostBlock ?? (unloadedOlderUserBlock ? record.blockId : undefined);
          const remapped = resolvedUserBlockId !== record.blockId;
          const baseRecord = remapped ? stripBlockTextCoordinates(record) : record;
          const effectiveUserRecord: WorkingPresenceRecord = remapped
            ? (resolvedUserBlockId ? { ...baseRecord, blockId: resolvedUserBlockId } : { ...baseRecord, blockId: undefined })
            : record;
          if (effectiveUserRecord.blockId) {
            effectiveWorkingCursors.push(effectiveUserRecord);
          }
          if (isActiveWorkingPresenceVerb(record.verb) && memberHostBlock && index.hostBlockIds.has(memberHostBlock)) {
            const list = humanCursorsByBlock.get(memberHostBlock);
            if (list) list.push(effectiveUserRecord);
            else humanCursorsByBlock.set(memberHostBlock, [effectiveUserRecord]);
          }
          continue;
        }
        const instanceId = record.actor.id;
        if (seenAgentIds.has(instanceId)) continue;
        seenAgentIds.add(instanceId);

        const active = isActiveWorkingPresenceVerb(record.verb);
        // Only active Memory edits/writes open live Memory windows in the Flow; read-only
        // Memory cursors remain lightweight inline Flow cursor pills so temporary Memory read
        // blocks never flash into the Flow and disappear.
        const hasLiveMemoryTarget = Boolean(record.targetPageId)
          && (record.verb === "editing" || record.verb === "writing");
        const rawBlockId = record.targetPageId && !hasLiveMemoryTarget ? undefined : record.blockId;
        const commentTarget = rawBlockId ? commentTargetsByBlockId?.get(rawBlockId) : undefined;
        const commentHostVisible = Boolean(
          commentTarget && index.hostBlockIds.has(index.aliasToHostBlock.get(commentTarget.targetMessageId) ?? commentTarget.targetMessageId),
        );
        const directHostBlock = rawBlockId ? resolveHostBlock(rawBlockId) : undefined;
        const unloadedOlder = Boolean(rawBlockId && !directHostBlock && hasOlderMessages && !isKnownLoadedNonHost(rawBlockId));
        const slot = cursorAgentPlacementSlot({
          isOnline: isOnlineAgent(instanceId),
          isActive: active,
          hasTargetPage: hasLiveMemoryTarget,
          hasCommentHost: commentHostVisible,
          hasResolvedHostBlock: Boolean(directHostBlock),
          isUnloadedOlderBlock: unloadedOlder,
          hasLastHostBlock: Boolean(index.lastHostBlockId),
        });
        if (slot === "none") continue;

        if (slot === "live_memory" && record.targetPageId) {
          const display = resolveAgentDisplay(instanceId, record, onlineById, cursorDirectory, workingCursorColors);
          const verbText = record.verb === "writing"
            ? "正在写"
            : record.verb === "editing"
              ? "正在改"
              : formatWorkingCursorAction(record, viewerUserId);
          const targetBlockId = record.blockId && record.blockId !== record.targetPageId
            ? record.blockId
            : "";
          const descriptor: InlineRowCursorDescriptor = {
            actorKind: "agent",
            actorId: instanceId,
            color: display.color,
            label: display.label,
            verbText,
            showCaret: true,
            face: display.face,
            liveInstanceId: instanceId,
            ...(record.charOffset !== undefined ? { charOffset: record.charOffset } : {}),
            ...(record.charEnd !== undefined ? { charEnd: record.charEnd } : {}),
          };
          liveMemoryCursors.push({
            instanceId,
            pageId: record.targetPageId,
            blockId: targetBlockId,
            descriptor,
            record,
          });
          continue;
        }

        const resolvedBlockId =
          slot === "comment_thread" ? rawBlockId
            : slot === "host_block" ? directHostBlock
              : slot === "unloaded_older_offscreen" ? rawBlockId
                : slot === "fallback_last_host" ? index.lastHostBlockId
                  : undefined;

        const remappedAgentBlock = resolvedBlockId !== record.blockId;
        const baseAgentRecord = remappedAgentBlock ? stripBlockTextCoordinates(record) : record;
        const effectiveRecord: WorkingPresenceRecord = remappedAgentBlock
          ? (resolvedBlockId ? { ...baseAgentRecord, blockId: resolvedBlockId } : { ...baseAgentRecord, blockId: undefined })
          : record;
        if (effectiveRecord.blockId) {
          effectiveWorkingCursors.push(effectiveRecord);
        }

        const display = resolveAgentDisplay(instanceId, record, onlineById, cursorDirectory, workingCursorColors);
        const isReading = record.verb === "reading";
        const showCaret = active && !isReading;
        const formatSource = slot === "comment_thread" && record.object?.trim() === "评论"
          ? { ...record, object: undefined }
          : record;
        const verbText = !active
          ? ""
          : record.verb === "writing"
            ? "正在写"
            : record.verb === "editing"
              ? "正在改"
              : formatWorkingCursorAction(formatSource, viewerUserId);

        const descriptor: InlineRowCursorDescriptor = {
          actorKind: "agent",
          actorId: instanceId,
          color: display.color,
          label: display.label,
          verbText,
          showCaret,
          face: display.face,
          ...(showCaret && record.verb !== "waiting" ? { liveInstanceId: instanceId } : {}),
          ...(!remappedAgentBlock && record.charOffset !== undefined ? { charOffset: record.charOffset } : {}),
          ...(!remappedAgentBlock && record.charEnd !== undefined ? { charEnd: record.charEnd } : {}),
        };

        if (slot === "comment_thread" && commentTarget) {
          pushCommentCursor({
            actorKind: "agent",
            actorId: instanceId,
            threadId: commentTarget.threadId,
            ...(commentTarget.entryId ? { entryId: commentTarget.entryId } : {}),
            descriptor,
            record: effectiveRecord,
            resting: !active,
          });
          continue;
        }

        const placed: PlacedAgentCursor = {
          instanceId,
          ...(resolvedBlockId ? { blockId: resolvedBlockId } : {}),
          descriptor,
          record: effectiveRecord,
          resting: !active,
        };

        if ((slot === "host_block" || slot === "fallback_last_host") && resolvedBlockId && index.hostBlockIds.has(resolvedBlockId)) {
          const list = agentCursorsByBlock.get(resolvedBlockId);
          if (list) list.push(placed);
          else agentCursorsByBlock.set(resolvedBlockId, [placed]);
        } else if (slot === "tail_slot") {
          tailAgentCursors.push(placed);
        }
      }
      return undefined;
    },
  );

  // Exact-1 Permanence: every live online Agent Instance in this Channel MUST have a
  // visible cursor as soon as it exists (resting at its last authored/active block or
  // latest host block, or the tail slot on an empty channel) until explicitly stopped/offline.
  const evictedSet = evictedAgentIds instanceof Set
    ? evictedAgentIds
    : Array.isArray(evictedAgentIds) && evictedAgentIds.length > 0
      ? new Set(evictedAgentIds)
      : undefined;
  for (const inst of onlineInstances) {
    const instanceId = String(inst.id);
    if (!instanceId || seenAgentIds.has(instanceId) || evictedSet?.has(instanceId)) continue;
    seenAgentIds.add(instanceId);

    const activeMsgId = inst.runtimeState?.activeMessageId;
    const resolvedActiveBlockId = resolveHostBlock(activeMsgId);
    const lastAuthoredBlockId = index.lastAuthoredHostBlockByInstance.get(instanceId);
    const fallbackChoice = cursorFallbackBlockChoice({
      hasLastAuthored: Boolean(lastAuthoredBlockId),
      lastAuthoredIdx: lastAuthoredBlockId ? (index.hostBlockOrderById.get(lastAuthoredBlockId) ?? 0) : 0,
      hasActiveMsg: Boolean(resolvedActiveBlockId),
      activeMsgIdx: resolvedActiveBlockId ? (index.hostBlockOrderById.get(resolvedActiveBlockId) ?? 0) : 0,
      hasLastHost: Boolean(index.lastHostBlockId),
    });
    const preferredBlockId =
      fallbackChoice === "last_authored" ? lastAuthoredBlockId
        : fallbackChoice === "active_message" ? resolvedActiveBlockId
          : fallbackChoice === "last_host" ? index.lastHostBlockId
            : undefined;
    const isRunning = inst.runtimeState?.status === "running" || inst.status === "busy";
    const slot = cursorAgentPlacementSlot({
      isOnline: isOnlineAgent(instanceId),
      isActive: isRunning,
      hasTargetPage: false,
      hasCommentHost: false,
      hasResolvedHostBlock: Boolean(preferredBlockId),
      isUnloadedOlderBlock: false,
      hasLastHostBlock: Boolean(index.lastHostBlockId),
    });
    if (slot === "none") continue;

    const resolvedBlockId = slot === "host_block"
      ? preferredBlockId
      : slot === "fallback_last_host"
        ? index.lastHostBlockId
        : undefined;
    const parsedSince = Date.parse(inst.lastSeenAt || inst.connectedAt || "");
    const since = Number.isFinite(parsedSince) ? parsedSince : 0;
    const actorName = inst.channelInstanceId
      ? `${inst.agentName}:${inst.channelInstanceId}`
      : (inst.label || inst.agentName);
    const record: WorkingPresenceRecord = {
      actor: { kind: "agent", id: instanceId, ...(actorName ? { name: actorName } : {}) },
      verb: isRunning ? "thinking" : "idle",
      since,
      ...(resolvedBlockId ? { blockId: resolvedBlockId } : {}),
    };
    if (resolvedBlockId) {
      effectiveWorkingCursors.push(record);
    }
    const display = resolveAgentDisplay(instanceId, record, onlineById, cursorDirectory, workingCursorColors);
    const descriptor: InlineRowCursorDescriptor = {
      actorKind: "agent",
      actorId: instanceId,
      color: display.color,
      label: display.label,
      verbText: isRunning ? formatWorkingCursorAction(record, viewerUserId) : "",
      showCaret: isRunning,
      face: display.face,
      ...(isRunning ? { liveInstanceId: instanceId } : {}),
    };
    const placed: PlacedAgentCursor = {
      instanceId,
      ...(resolvedBlockId ? { blockId: resolvedBlockId } : {}),
      descriptor,
      record,
      resting: !isRunning,
    };
    if ((slot === "host_block" || slot === "fallback_last_host") && resolvedBlockId && index.hostBlockIds.has(resolvedBlockId)) {
      const list = agentCursorsByBlock.get(resolvedBlockId);
      if (list) list.push(placed);
      else agentCursorsByBlock.set(resolvedBlockId, [placed]);
    } else if (slot === "tail_slot") {
      tailAgentCursors.push(placed);
    }
  }

  const isWorkTraceExcludedFromDocumentFlow = (item: TimelineItem, hasSubjectBlock: boolean): boolean => {
    const activity = item.recalledAt ? undefined : timelineItemActivity(item);
    if (activity?.kind !== "work") return false;
    const hasActiveCursorForActor = Boolean(
      item.senderInstanceId && isOnlineAgent(item.senderInstanceId),
    );
    const mode = evalTraceSurfaceMode({
      isRunning: Boolean(activity.inProgress),
      hasActiveCursorForActor,
      hasSubjectBlock,
    });
    return mode !== "block_provenance_badge";
  };

  const visibleRows: TimelineItem[] = [];
  for (const row of foldedRows) {
    // Unanchored work rows (standalone or folded) failed causal host attachment in
    // `buildConversationRows`, so `hasSubjectBlock` is false: `evalTraceSurfaceMode`
    // routes them strictly to `cursor_only` or `instance_popover_only` — never into the
    // document prose stream or document tail.
    if (row.foldedWorkTraces?.length) {
      const visibleFolded = row.foldedWorkTraces.filter(
        (trace) => !isWorkTraceExcludedFromDocumentFlow(trace, false),
      );
      if (visibleFolded.length === 0) continue;
      if (visibleFolded.length === row.foldedWorkTraces.length) {
        visibleRows.push(row);
      } else if (visibleFolded.length === 1) {
        visibleRows.push({ ...visibleFolded[0]!, continuation: true });
      } else {
        visibleRows.push({ ...row, folded: visibleFolded, foldedWorkTraces: visibleFolded });
      }
      continue;
    }
    if (isWorkTraceExcludedFromDocumentFlow(row, false)) continue;
    const hostKey = rowBlockKey(row);
    const ledgerTraces = ledgerTracesByHostKey.get(hostKey);
    const rowHasSubject = Boolean(row.messageId || row.id);
    const visibleTraces = row.attachedWorkTraces?.length
      ? row.attachedWorkTraces.filter((trace) => !isWorkTraceExcludedFromDocumentFlow(trace, rowHasSubject))
      : undefined;
    const tracesChanged = Boolean(
      row.attachedWorkTraces?.length && visibleTraces && visibleTraces.length !== row.attachedWorkTraces.length,
    );
    if (!tracesChanged && !ledgerTraces?.length) {
      visibleRows.push(row);
    } else {
      visibleRows.push({
        ...row,
        ...(tracesChanged ? { attachedWorkTraces: visibleTraces && visibleTraces.length > 0 ? visibleTraces : undefined } : {}),
        ...(ledgerTraces?.length ? { ledgerEvaluationTraces: ledgerTraces } : {}),
      });
    }
  }

  return {
    visibleRows,
    agentCursorsByBlock,
    humanCursorsByBlock,
    hostRowIdByBlockKey: index.hostRowIdByBlockKey,
    commentCursorsByThread,
    commentPlacedUserIds,
    tailAgentCursors,
    liveMemoryCursors,
    effectiveWorkingCursors,
    persistedWorkByInstance,
  };
}

/**
 * Pure host-ownership selector for one rendered timeline row node.
 *
 * Cursors projected by `projectChannelAttention` belong exclusively to the exact
 * top-level host row (`hostRowIdByBlockKey.get(messageKey) === row.id`) and never
 * to nested children rendered inside a fold/group (`insideFold: true`). This
 * enforces Exact-1 rendered cursors by construction even when an expanded container
 * row (such as `ConnectorCallsFoldRow`) shares `first.messageId` with its first child.
 */
export function selectProjectedRowCursors(
  projection: Pick<ChannelAttentionProjection, "agentCursorsByBlock" | "humanCursorsByBlock" | "hostRowIdByBlockKey">,
  row: Pick<TimelineItem, "id" | "messageId">,
  options?: { readonly insideFold?: boolean },
): {
  readonly messageKey: string;
  readonly agentCursors: readonly PlacedAgentCursor[] | undefined;
  readonly humanRecords: readonly WorkingPresenceRecord[] | undefined;
} {
  const messageKey = row.messageId || row.id;
  if (options?.insideFold || projection.hostRowIdByBlockKey.get(messageKey) !== row.id) {
    return { messageKey, agentCursors: undefined, humanRecords: undefined };
  }
  return {
    messageKey,
    agentCursors: projection.agentCursorsByBlock.get(messageKey),
    humanRecords: projection.humanCursorsByBlock.get(messageKey),
  };
}

/**
 * Pure per-block projection turning a block's placed Agent cursors and remote Human
 * records into `MessageRow`'s render props.
 */
export function resolveBlockCursorAssignment(params: {
  readonly row: TimelineItem;
  readonly agentCursors: readonly PlacedAgentCursor[] | undefined;
  readonly humanRecords: readonly WorkingPresenceRecord[] | undefined;
  readonly viewerUserId?: string | null;
  readonly workingCursorColors: ReadonlyMap<string, string>;
  readonly cursorDirectory: CursorDirectoryLike;
}): BlockCursorAssignment {
  const { row, agentCursors, humanRecords, viewerUserId, workingCursorColors, cursorDirectory } = params;
  const activeAgentSlots = (agentCursors ?? []).filter((slot) => !slot.resting);
  const restingAgentSlots = (agentCursors ?? []).filter((slot) => slot.resting);
  const humans = (humanRecords ?? []).filter(
    (record) => record.actor.kind === "user" && (!viewerUserId || record.actor.id !== viewerUserId),
  );

  const humanDescriptors: InlineRowCursorDescriptor[] = humans.map((record) =>
    buildRemoteHumanDescriptor({
      record,
      viewerUserId,
      workingCursorColors,
      cursorDirectory,
    }),
  );

  // Primary cursor: active agent (writing/editing/tool/thinking/waiting/reading) > active human > resting agent.
  const activeDescriptors: InlineRowCursorDescriptor[] = [
    ...activeAgentSlots.map((slot) => slot.descriptor),
    ...humanDescriptors,
  ];
  const restingDescriptors: InlineRowCursorDescriptor[] = restingAgentSlots.map((slot) => slot.descriptor);
  const readingRecord = activeAgentSlots.find((slot) => slot.record.verb === "reading")?.record
    ?? humans.find((record) => record.verb === "reading");

  const blockPresenceRecords: WorkingPresenceRecord[] = [
    ...humans,
    ...(agentCursors ?? []).map((slot) => slot.record),
  ];

  // If this row is actively streaming text (`row.writing`) and its author Agent is placed here, prefer that Agent first.
  const orderedActive = row.writing && row.senderInstanceId
    ? [
        ...activeDescriptors.filter((d) => d.actorKind === "agent" && d.actorId === row.senderInstanceId),
        ...activeDescriptors.filter((d) => !(d.actorKind === "agent" && d.actorId === row.senderInstanceId)),
      ]
    : activeDescriptors;

  const [primaryActive, ...restActive] = orderedActive;
  const primaryWorkingCursor = primaryActive ?? restingDescriptors[0];
  const extraActiveCursors = primaryActive ? restActive : undefined;
  const parkedCursors = primaryActive ? restingDescriptors : restingDescriptors.slice(1);

  return {
    hasWorkingCursor: orderedActive.length > 0,
    ...(primaryWorkingCursor ? { primaryWorkingCursor } : {}),
    ...(extraActiveCursors && extraActiveCursors.length > 0 ? { extraActiveCursors } : {}),
    ...(parkedCursors.length > 0 ? { parkedCursors } : {}),
    ...(readingRecord ? { readingRecord } : {}),
    blockPresenceRecords,
  };
}
