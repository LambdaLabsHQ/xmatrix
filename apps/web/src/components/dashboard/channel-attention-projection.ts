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

import {
  capAgentVerbText,
  capAggregateEvalTraces,
  capFilterTimelineForAttention,
  capIndexTimelineHosts,
  capPlanVisibleRows,
  capResolveAgentDisplayLabel,
  capResolveBlockCursorAssignment,
  capSelectProjectedRowCursors,
} from "#mbt/dashboard_models";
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
  readonly blockId: string;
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
  readonly visibleRows: readonly TimelineItem[];
  readonly agentCursorsByBlock: ReadonlyMap<string, readonly PlacedAgentCursor[]>;
  readonly humanCursorsByBlock: ReadonlyMap<string, readonly WorkingPresenceRecord[]>;
  readonly hostRowIdByBlockKey: ReadonlyMap<string, string>;
  readonly commentCursorsByThread: ReadonlyMap<string, readonly PlacedCommentCursor[]>;
  readonly commentPlacedUserIds: ReadonlySet<string>;
  readonly tailAgentCursors: readonly PlacedAgentCursor[];
  readonly liveMemoryCursors: readonly PlacedMemoryCursor[];
  readonly effectiveWorkingCursors: readonly WorkingPresenceRecord[];
  readonly persistedWorkByInstance: ReadonlyMap<string, PersistedLiveWorkMeta>;
}

export interface BlockCursorAssignment {
  readonly hasWorkingCursor: boolean;
  readonly primaryWorkingCursor?: InlineRowCursorDescriptor;
  readonly extraActiveCursors?: readonly InlineRowCursorDescriptor[];
  readonly parkedCursors?: readonly InlineRowCursorDescriptor[];
  readonly readingRecord?: WorkingPresenceRecord;
  readonly blockPresenceRecords: readonly WorkingPresenceRecord[];
}

function isRenderableHostBlock(row: TimelineItem): boolean {
  if (row.recalledAt) return false;
  if (timelineItemActivity(row)?.kind === "work") return false;
  return Boolean(row.messageId || row.id);
}

function rowBlockKey(row: TimelineItem): string {
  return row.messageId || row.id;
}

function traceTimestampMs(iso: string | undefined): number {
  const parsed = iso ? Date.parse(iso) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : Number.NEGATIVE_INFINITY;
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
  const label = capResolveAgentDisplayLabel(
    cursorDirectory.names.get(actorKey) ?? "",
    online?.agentName ?? "",
    online?.channelInstanceId ?? "",
    online?.label ?? "",
    record.actor.name ?? "",
  );
  const face = cursorDirectory.faces.get(actorKey) ?? { kind: "agent", id: instanceId, name: label };
  const color = resolveWorkingCursorColor({ kind: "agent", id: instanceId, name: label }, workingCursorColors);
  return { label, color, face };
}

export interface HostedCommentThreadLike {
  readonly legacy?: true;
  readonly id: string;
  readonly blockId: string;
  readonly root: { readonly id?: string; readonly messageId?: string; readonly clientMessageId?: string };
  readonly replies: readonly { readonly id?: string; readonly messageId?: string; readonly clientMessageId?: string }[];
}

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
  const res = capFilterTimelineForAttention(
    timeline.map((item, index) => ({
      index,
      id: item.id,
      messageId: item.messageId ?? "",
      filteredOut: isFilteredOut(item),
    })),
    Array.from(hostedThreads, (t) => ({
      legacy: Boolean(t.legacy),
      id: t.id,
      blockId: t.blockId,
      rootId: t.root.id ?? "",
      rootMessageId: t.root.messageId ?? "",
      replies: t.replies.map((r) => ({ id: r.id ?? "", messageId: r.messageId ?? "" })),
    })),
    [...hostedMessageIds],
  );
  const blockAliases = new Map<string, string>();
  for (const p of res.blockAliases) blockAliases.set(p.key, p.value);
  const commentTargetsByBlockId = new Map<string, HostedCommentCursorTarget>();
  for (const t of res.commentTargets) {
    commentTargetsByBlockId.set(t.blockKey, {
      threadId: t.threadId,
      blockId: t.blockId,
      ...(t.entryId ? { entryId: t.entryId } : {}),
    });
  }
  return {
    visibleTimeline: res.visibleIndices.map((idx) => timeline[idx]!),
    loadedMessageIds: new Set(res.loadedMessageIds),
    blockAliases,
    commentTargetsByBlockId,
  };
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

function extractWorkTraceMeta(trace: TimelineItem, sourceKind: string, rowIndex: number, subIndex: number) {
  const act = trace.recalledAt ? undefined : timelineItemActivity(trace);
  if (act?.kind !== "work" || !trace.senderInstanceId) return null;
  return {
    senderInstanceId: trace.senderInstanceId,
    isInProgress: Boolean(act.inProgress),
    updatedAtMs: Math.max(traceTimestampMs(act.endedAt), traceTimestampMs(act.startedAt)),
    traceMessageId: trace.messageId ?? "",
    sourceKind,
    rowIndex,
    subIndex,
  };
}

export function projectChannelAttention(params: {
  readonly foldedRows: readonly TimelineItem[];
  readonly workingCursors: readonly WorkingPresenceRecord[];
  readonly onlineInstances: readonly AgentInstancePresence[];
  readonly evictedAgentIds?: ReadonlySet<string> | readonly string[];
  readonly rosterKnown?: boolean;
  readonly cursorDirectory: CursorDirectoryLike;
  readonly workingCursorColors: ReadonlyMap<string, string>;
  readonly viewerUserId?: string | null;
  readonly hasOlderMessages?: boolean;
  readonly blockAliases?: ReadonlyMap<string, string>;
  readonly commentTargetsByBlockId?: ReadonlyMap<string, HostedCommentCursorTarget>;
  readonly loadedMessageIds?: ReadonlySet<string>;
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

  const indexed = capIndexTimelineHosts(
    foldedRows.map((row, rowIndex) => {
      const renderable = isRenderableHostBlock(row);
      const workTraces = [];
      const nonHostExtraIds: string[] = [];
      if (renderable) {
        for (let i = 0; i < (row.attachedWorkTraces?.length ?? 0); i += 1) {
          const m = extractWorkTraceMeta(row.attachedWorkTraces![i]!, "attached", rowIndex, i);
          if (m) workTraces.push(m);
        }
      } else if (row.foldedWorkTraces?.length) {
        for (let i = 0; i < row.foldedWorkTraces.length; i += 1) {
          const trace = row.foldedWorkTraces[i]!;
          if (trace.messageId) nonHostExtraIds.push(trace.messageId);
          if (trace.id) nonHostExtraIds.push(trace.id);
          const m = extractWorkTraceMeta(trace, "folded", rowIndex, i);
          if (m) workTraces.push(m);
        }
      } else {
        const m = extractWorkTraceMeta(row, "row", rowIndex, 0);
        if (m) workTraces.push(m);
      }
      return {
        rowIndex,
        id: row.id,
        messageId: row.messageId ?? "",
        isRenderableHost: renderable,
        memberKeys: renderable ? [...timelineRowMemberKeys(row)] : [],
        authoredAgentInstanceId: renderable && row.senderKind === "agent" && row.senderInstanceId ? row.senderInstanceId : "",
        editedAgentInstanceId: renderable && row.editedBy?.kind === "agent" && row.editedBy.instanceId ? row.editedBy.instanceId : "",
        nonHostExtraIds,
        workTraces,
      };
    }),
  );

  const hostBlockIds = new Set<string>(indexed.hostBlockIds);
  const hostRowIdByBlockKey = new Map<string, string>(indexed.hostRowIdByBlockKey.map((p) => [p.key, p.value]));
  const hostBlockOrderById = new Map<string, number>(indexed.hostBlockOrderById.map((p) => [p.key, p.value]));
  const memberToHostBlock = new Map<string, string>(indexed.memberToHostBlock.map((p) => [p.key, p.value]));
  const aliasToHostBlock = new Map<string, string>(indexed.aliasToHostBlock.map((p) => [p.key, p.value]));
  const knownNonHostIds = new Set<string>(indexed.knownNonHostIds);
  const lastHostBlockId = indexed.lastHostBlockId;
  const lastAuthoredHostBlockByInstance = new Map<string, string>(
    indexed.lastAuthoredHostBlockByInstance.map((p) => [p.key, p.value]),
  );

  const resolveHostBlock = (rawBlockId: string | undefined): string | undefined => {
    if (!rawBlockId) return undefined;
    const direct = aliasToHostBlock.get(rawBlockId);
    if (direct) return direct;
    const aliased = blockAliases?.get(rawBlockId);
    return aliased ? aliasToHostBlock.get(aliased) : undefined;
  };
  const isKnownLoadedNonHost = (rawBlockId: string): boolean =>
    knownNonHostIds.has(rawBlockId) || Boolean(loadedMessageIds?.has(rawBlockId));

  const onlineById = new Map<string, AgentInstancePresence>();
  for (const inst of onlineInstances) onlineById.set(inst.id, inst);
  const rosterAuthoritative = rosterKnown ?? onlineById.size > 0;
  const isOnlineAgent = (instanceId: string): boolean =>
    rosterAuthoritative ? onlineById.has(instanceId) : true;

  // Resolve persisted work + ledger evaluation traces using MoonBit aggregation & core-mbt evalTraceSurfaceMode.
  const legacyWorkByInstance = new Map<string, PersistedLiveWorkMeta>();
  for (const ref of indexed.persistedWork) {
    const row = foldedRows[ref.rowIndex]!;
    const srcItem = ref.sourceKind === "attached"
      ? row.attachedWorkTraces![ref.subIndex]!
      : ref.sourceKind === "folded"
        ? row.foldedWorkTraces![ref.subIndex]!
        : row;
    const act = timelineItemActivity(srcItem);
    if (act?.kind === "work") {
      legacyWorkByInstance.set(ref.instanceId, {
        activity: act,
        ...(ref.traceMessageId ? { messageId: ref.traceMessageId } : {}),
      });
    }
  }

  const evalAgg = capAggregateEvalTraces(
    evaluationTraces.map((trace, traceIndex) => {
      const hasActiveCursorForActor = Boolean(trace.actorInstanceId && isOnlineAgent(trace.actorInstanceId));
      const traceTsMs = Math.max(
        traceTimestampMs(trace.updatedAt),
        traceTimestampMs(trace.turns[trace.turns.length - 1]?.endedAt),
        traceTimestampMs(trace.turns[trace.turns.length - 1]?.startedAt),
      );
      let activeTurnIndex = -1;
      if (trace.status === "running" && trace.turns.length > 0) {
        for (let i = trace.turns.length - 1; i >= 0; i -= 1) {
          if (trace.turns[i]!.inProgress) {
            activeTurnIndex = i;
            break;
          }
        }
        if (activeTurnIndex < 0) activeTurnIndex = trace.turns.length - 1;
      }
      const resolvedSubject = trace.subjectBlockId ? resolveHostBlock(trace.subjectBlockId) : undefined;
      const surfaceMode = evalTraceSurfaceMode({
        isRunning: trace.status === "running",
        hasActiveCursorForActor,
        hasSubjectBlock: Boolean(resolvedSubject),
      });
      return {
        traceIndex,
        actorInstanceId: trace.actorInstanceId ?? "",
        isRunning: trace.status === "running",
        traceTsMs,
        hasActiveTurn: activeTurnIndex >= 0,
        activeTurnIndex,
        resolvedSubjectBlock: resolvedSubject ?? "",
        surfaceMode,
        evaluationId: trace.evaluationId,
      };
    }),
    indexed.persistedWork,
  );

  const persistedWorkByInstance = new Map<string, PersistedLiveWorkMeta>();
  for (const instId of evalAgg.keptLegacyInstances) {
    const legacy = legacyWorkByInstance.get(instId);
    if (legacy) persistedWorkByInstance.set(instId, legacy);
  }
  for (const ov of evalAgg.runningOverrides) {
    const turn = evaluationTraces[ov.traceIndex]!.turns[ov.turnIndex]!;
    persistedWorkByInstance.set(ov.instanceId, {
      activity: {
        kind: "work",
        startedAt: turn.startedAt,
        endedAt: turn.endedAt,
        steps: [...turn.steps],
        inProgress: true,
      },
      messageId: ov.evaluationId,
    });
  }
  const ledgerTracesByHostKey = new Map<string, BlockEvaluationTraceRecord[]>();
  for (const binding of evalAgg.ledgerBindings) {
    ledgerTracesByHostKey.set(
      binding.hostBlockKey,
      binding.traceIndices.map((idx) => evaluationTraces[idx]!),
    );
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
    (records) =>
      records.filter((record) => {
        if (record.actor.kind === "user") {
          return !viewerUserId || record.actor.id !== viewerUserId;
        }
        return isOnlineAgent(record.actor.id);
      }),
    (records) => {
      for (const record of records) {
        if (record.actor.kind === "user") {
          const commentTarget = record.blockId ? commentTargetsByBlockId?.get(record.blockId) : undefined;
          const commentHostVisible = Boolean(
            commentTarget && hostBlockIds.has(aliasToHostBlock.get(commentTarget.blockId) ?? commentTarget.blockId),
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
          const memberHostBlock = record.blockId ? memberToHostBlock.get(record.blockId) : undefined;
          const unloadedOlderUserBlock = Boolean(
            record.blockId && !memberHostBlock && hasOlderMessages && !isKnownLoadedNonHost(record.blockId),
          );
          const resolvedUserBlockId = memberHostBlock ?? (unloadedOlderUserBlock ? record.blockId : undefined);
          const remapped = resolvedUserBlockId !== record.blockId;
          const baseRecord = remapped ? stripBlockTextCoordinates(record) : record;
          const effectiveUserRecord: WorkingPresenceRecord = remapped
            ? (resolvedUserBlockId ? { ...baseRecord, blockId: resolvedUserBlockId } : { ...baseRecord, blockId: undefined })
            : record;
          if (effectiveUserRecord.blockId) effectiveWorkingCursors.push(effectiveUserRecord);
          if (isActiveWorkingPresenceVerb(record.verb) && memberHostBlock && hostBlockIds.has(memberHostBlock)) {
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
        const hasLiveMemoryTarget = Boolean(record.targetPageId)
          && (record.verb === "editing" || record.verb === "writing");
        const rawBlockId = record.targetPageId && !hasLiveMemoryTarget ? undefined : record.blockId;
        const commentTarget = rawBlockId ? commentTargetsByBlockId?.get(rawBlockId) : undefined;
        const commentHostVisible = Boolean(
          commentTarget && hostBlockIds.has(aliasToHostBlock.get(commentTarget.blockId) ?? commentTarget.blockId),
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
          hasLastHostBlock: Boolean(lastHostBlockId),
        });
        if (slot === "none") continue;

        if (slot === "live_memory" && record.targetPageId) {
          const display = resolveAgentDisplay(instanceId, record, onlineById, cursorDirectory, workingCursorColors);
          const verbText = capAgentVerbText(
            true,
            record.verb,
            record.object ?? "",
            record.waitingOn?.kind ?? "",
            record.waitingOn?.id ?? "",
            viewerUserId ?? "",
            false,
          );
          const targetBlockId = record.blockId && record.blockId !== record.targetPageId ? record.blockId : "";
          liveMemoryCursors.push({
            instanceId,
            pageId: record.targetPageId,
            blockId: targetBlockId,
            descriptor: {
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
            },
            record,
          });
          continue;
        }

        const resolvedBlockId =
          slot === "comment_thread" ? rawBlockId
            : slot === "host_block" ? directHostBlock
              : slot === "unloaded_older_offscreen" ? rawBlockId
                : slot === "fallback_last_host" ? lastHostBlockId
                  : undefined;

        const remappedAgentBlock = resolvedBlockId !== record.blockId;
        const baseAgentRecord = remappedAgentBlock ? stripBlockTextCoordinates(record) : record;
        const effectiveRecord: WorkingPresenceRecord = remappedAgentBlock
          ? (resolvedBlockId ? { ...baseAgentRecord, blockId: resolvedBlockId } : { ...baseAgentRecord, blockId: undefined })
          : record;
        if (effectiveRecord.blockId) effectiveWorkingCursors.push(effectiveRecord);

        const display = resolveAgentDisplay(instanceId, record, onlineById, cursorDirectory, workingCursorColors);
        const showCaret = active && record.verb !== "reading";
        const verbText = capAgentVerbText(
          active,
          record.verb,
          record.object ?? "",
          record.waitingOn?.kind ?? "",
          record.waitingOn?.id ?? "",
          viewerUserId ?? "",
          slot === "comment_thread",
        );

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

        if ((slot === "host_block" || slot === "fallback_last_host") && resolvedBlockId && hostBlockIds.has(resolvedBlockId)) {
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

  // Exact-1 Permanence for online Agent instances without a live working_presence frame.
  const evictedSet = evictedAgentIds instanceof Set
    ? evictedAgentIds
    : Array.isArray(evictedAgentIds) && evictedAgentIds.length > 0
      ? new Set(evictedAgentIds)
      : undefined;
  for (const inst of onlineInstances) {
    const instanceId = String(inst.id);
    if (!instanceId || seenAgentIds.has(instanceId) || evictedSet?.has(instanceId)) continue;
    seenAgentIds.add(instanceId);

    const resolvedActiveBlockId = resolveHostBlock(inst.runtimeState?.activeMessageId);
    const lastAuthoredBlockId = lastAuthoredHostBlockByInstance.get(instanceId);
    const fallbackChoice = cursorFallbackBlockChoice({
      hasLastAuthored: Boolean(lastAuthoredBlockId),
      lastAuthoredIdx: lastAuthoredBlockId ? (hostBlockOrderById.get(lastAuthoredBlockId) ?? 0) : 0,
      hasActiveMsg: Boolean(resolvedActiveBlockId),
      activeMsgIdx: resolvedActiveBlockId ? (hostBlockOrderById.get(resolvedActiveBlockId) ?? 0) : 0,
      hasLastHost: Boolean(lastHostBlockId),
    });
    const preferredBlockId =
      fallbackChoice === "last_authored" ? lastAuthoredBlockId
        : fallbackChoice === "active_message" ? resolvedActiveBlockId
          : fallbackChoice === "last_host" ? lastHostBlockId
            : undefined;
    const isRunning = inst.runtimeState?.status === "running" || inst.status === "busy";
    const slot = cursorAgentPlacementSlot({
      isOnline: isOnlineAgent(instanceId),
      isActive: isRunning,
      hasTargetPage: false,
      hasCommentHost: false,
      hasResolvedHostBlock: Boolean(preferredBlockId),
      isUnloadedOlderBlock: false,
      hasLastHostBlock: Boolean(lastHostBlockId),
    });
    if (slot === "none") continue;

    const resolvedBlockId = slot === "host_block"
      ? preferredBlockId
      : slot === "fallback_last_host"
        ? lastHostBlockId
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
    if (resolvedBlockId) effectiveWorkingCursors.push(record);
    const display = resolveAgentDisplay(instanceId, record, onlineById, cursorDirectory, workingCursorColors);
    const placed: PlacedAgentCursor = {
      instanceId,
      ...(resolvedBlockId ? { blockId: resolvedBlockId } : {}),
      descriptor: {
        actorKind: "agent",
        actorId: instanceId,
        color: display.color,
        label: display.label,
        verbText: isRunning ? formatWorkingCursorAction(record, viewerUserId) : "",
        showCaret: isRunning,
        face: display.face,
        ...(isRunning ? { liveInstanceId: instanceId } : {}),
      },
      record,
      resting: !isRunning,
    };
    if ((slot === "host_block" || slot === "fallback_last_host") && resolvedBlockId && hostBlockIds.has(resolvedBlockId)) {
      const list = agentCursorsByBlock.get(resolvedBlockId);
      if (list) list.push(placed);
      else agentCursorsByBlock.set(resolvedBlockId, [placed]);
    } else if (slot === "tail_slot") {
      tailAgentCursors.push(placed);
    }
  }

  const isWorkTraceExcluded = (item: TimelineItem, hasSubjectBlock: boolean): boolean => {
    const activity = item.recalledAt ? undefined : timelineItemActivity(item);
    if (activity?.kind !== "work") return false;
    const mode = evalTraceSurfaceMode({
      isRunning: Boolean(activity.inProgress),
      hasActiveCursorForActor: Boolean(item.senderInstanceId && isOnlineAgent(item.senderInstanceId)),
      hasSubjectBlock,
    });
    return mode !== "block_provenance_badge";
  };

  const visibleActions = capPlanVisibleRows(
    foldedRows.map((row, rowIndex) => {
      const hostKey = rowBlockKey(row);
      const rowHasSubject = Boolean(row.messageId || row.id);
      return {
        rowIndex,
        hostKey,
        hasFoldedWork: Boolean(row.foldedWorkTraces?.length),
        foldedExcluded: (row.foldedWorkTraces ?? []).map((t) => isWorkTraceExcluded(t, false)),
        standaloneExcluded: !row.foldedWorkTraces?.length && isWorkTraceExcluded(row, false),
        hasAttachedWork: Boolean(row.attachedWorkTraces?.length),
        attachedExcluded: (row.attachedWorkTraces ?? []).map((t) => isWorkTraceExcluded(t, rowHasSubject)),
        hasLedgerTraces: Boolean(ledgerTracesByHostKey.get(hostKey)?.length),
      };
    }),
  );

  const visibleRows: TimelineItem[] = visibleActions.map((act) => {
    const row = foldedRows[act.rowIndex]!;
    if (act.action === "keep") return row;
    if (act.action === "folded_single") {
      return { ...row.foldedWorkTraces![act.keptIndices[0]!]!, continuation: true };
    }
    if (act.action === "folded_shrink") {
      const visibleFolded = act.keptIndices.map((idx) => row.foldedWorkTraces![idx]!);
      return { ...row, folded: visibleFolded, foldedWorkTraces: visibleFolded };
    }
    const ledgerTraces = act.attachLedger ? ledgerTracesByHostKey.get(rowBlockKey(row)) : undefined;
    const tracesChanged = act.action === "update_traces";
    const visibleTraces = tracesChanged ? act.keptIndices.map((idx) => row.attachedWorkTraces![idx]!) : undefined;
    return {
      ...row,
      ...(tracesChanged ? { attachedWorkTraces: visibleTraces && visibleTraces.length > 0 ? visibleTraces : undefined } : {}),
      ...(ledgerTraces?.length ? { ledgerEvaluationTraces: ledgerTraces } : {}),
    };
  });

  return {
    visibleRows,
    agentCursorsByBlock,
    humanCursorsByBlock,
    hostRowIdByBlockKey,
    commentCursorsByThread,
    commentPlacedUserIds,
    tailAgentCursors,
    liveMemoryCursors,
    effectiveWorkingCursors,
    persistedWorkByInstance,
  };
}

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
  if (!capSelectProjectedRowCursors(row.id, projection.hostRowIdByBlockKey.get(messageKey) ?? "", Boolean(options?.insideFold))) {
    return { messageKey, agentCursors: undefined, humanRecords: undefined };
  }
  return {
    messageKey,
    agentCursors: projection.agentCursorsByBlock.get(messageKey),
    humanRecords: projection.humanCursorsByBlock.get(messageKey),
  };
}

export function resolveBlockCursorAssignment(params: {
  readonly row: TimelineItem;
  readonly agentCursors: readonly PlacedAgentCursor[] | undefined;
  readonly humanRecords: readonly WorkingPresenceRecord[] | undefined;
  readonly viewerUserId?: string | null;
  readonly workingCursorColors: ReadonlyMap<string, string>;
  readonly cursorDirectory: CursorDirectoryLike;
}): BlockCursorAssignment {
  const { row, agentCursors, humanRecords, viewerUserId, workingCursorColors, cursorDirectory } = params;
  const agents = agentCursors ?? [];
  const humans = (humanRecords ?? []).filter(
    (record) => record.actor.kind === "user" && (!viewerUserId || record.actor.id !== viewerUserId),
  );
  const humanDescriptors: InlineRowCursorDescriptor[] = humans.map((record) =>
    buildRemoteHumanDescriptor({ record, viewerUserId, workingCursorColors, cursorDirectory }),
  );
  const plan = capResolveBlockCursorAssignment(
    agents.map((slot, index) => ({
      index,
      resting: slot.resting,
      actorId: slot.descriptor.actorId,
      isReading: slot.record.verb === "reading",
    })),
    humans.map((r) => r.verb === "reading"),
    Boolean(row.writing),
    row.senderInstanceId ?? "",
  );
  const pickDescriptor = (isAgent: boolean, index: number): InlineRowCursorDescriptor =>
    isAgent ? agents[index]!.descriptor : humanDescriptors[index]!;
  const primaryWorkingCursor = plan.hasPrimary ? pickDescriptor(plan.primaryIsAgent, plan.primaryIndex) : undefined;
  const extraActiveCursors = plan.extraActiveIndices.length > 0
    ? plan.extraActiveIndices.map((idx, i) => pickDescriptor(plan.extraActiveIsAgent[i]!, idx))
    : undefined;
  const parkedCursors = plan.parkedAgentIndices.map((idx) => agents[idx]!.descriptor);
  const readingRecord = plan.hasReading
    ? (plan.readingIsAgent ? agents[plan.readingIndex]!.record : humans[plan.readingIndex])
    : undefined;

  return {
    hasWorkingCursor: plan.hasWorkingCursor,
    ...(primaryWorkingCursor ? { primaryWorkingCursor } : {}),
    ...(extraActiveCursors ? { extraActiveCursors } : {}),
    ...(parkedCursors.length > 0 ? { parkedCursors } : {}),
    ...(readingRecord ? { readingRecord } : {}),
    blockPresenceRecords: [...humans, ...agents.map((slot) => slot.record)],
  };
}
