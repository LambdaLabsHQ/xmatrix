import { capPlanCursorPlacements } from "#mbt/component_engines";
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

export interface HostedCommentThreadLike {
  readonly legacy?: true;
  readonly id: string;
  readonly blockId: string;
  readonly root: { readonly id?: string; readonly messageId?: string; readonly clientMessageId?: string };
  readonly replies: readonly { readonly id?: string; readonly messageId?: string; readonly clientMessageId?: string }[];
}

const isRenderableHostBlock = (row: TimelineItem) => !row.recalledAt && timelineItemActivity(row)?.kind !== "work" && Boolean(row.messageId || row.id);
const rowBlockKey = (row: TimelineItem) => row.messageId || row.id;
const traceTimestampMs = (iso: string | undefined) => { const p = iso ? Date.parse(iso) : Number.NaN; return Number.isFinite(p) ? p : Number.NEGATIVE_INFINITY; };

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
    cursorDirectory.names.get(actorKey) ?? "", online?.agentName ?? "", online?.channelInstanceId ?? "",
    online?.label ?? "", record.actor.name ?? "",
  );
  const face = cursorDirectory.faces.get(actorKey) ?? { kind: "agent", id: instanceId, name: label };
  return { label, face, color: resolveWorkingCursorColor({ kind: "agent", id: instanceId, name: label }, workingCursorColors) };
}

export function filterTimelineForAttention(params: {
  readonly timeline: readonly TimelineItem[];
  readonly hostedThreads: Iterable<HostedCommentThreadLike>;
  readonly hostedMessageIds: ReadonlySet<string>;
  readonly isFilteredOut: (item: TimelineItem) => boolean;
}) {
  const { timeline, hostedThreads, hostedMessageIds, isFilteredOut } = params;
  const res = capFilterTimelineForAttention(
    timeline.map((item, index) => ({ index, id: item.id, messageId: item.messageId ?? "", filteredOut: isFilteredOut(item) })),
    Array.from(hostedThreads, (t) => ({
      legacy: Boolean(t.legacy), id: t.id, blockId: t.blockId, rootId: t.root.id ?? "", rootMessageId: t.root.messageId ?? "",
      replies: t.replies.map((r) => ({ id: r.id ?? "", messageId: r.messageId ?? "" })),
    })),
    [...hostedMessageIds],
  );
  const blockAliases = new Map(res.blockAliases.map((p) => [p.key, p.value]));
  const commentTargetsByBlockId = new Map<string, HostedCommentCursorTarget>(
    res.commentTargets.map((t) => [t.blockKey, { threadId: t.threadId, blockId: t.blockId, ...(t.entryId ? { entryId: t.entryId } : {}) }]),
  );
  return { visibleTimeline: res.visibleIndices.map((idx) => timeline[idx]!), loadedMessageIds: new Set(res.loadedMessageIds), blockAliases, commentTargetsByBlockId };
}

function remapPresenceRecord(record: WorkingPresenceRecord, remapped: boolean, resolvedBlockId: string): WorkingPresenceRecord {
  if (!remapped) return record;
  const next = { ...record } as Record<string, unknown>;
  delete next.charOffset;
  delete next.charEnd;
  delete next.selectionStart;
  delete next.selectionEnd;
  next.blockId = resolvedBlockId || undefined;
  return next as unknown as WorkingPresenceRecord;
}

function buildRemoteHumanDescriptor(params: {
  readonly record: WorkingPresenceRecord;
  readonly viewerUserId?: string | null;
  readonly workingCursorColors: ReadonlyMap<string, string>;
  readonly cursorDirectory: CursorDirectoryLike;
  readonly insideComment?: boolean;
  readonly locale?: "en" | "zh";
}): InlineRowCursorDescriptor {
  const { record, viewerUserId, workingCursorColors, cursorDirectory, insideComment = false, locale = "zh" } = params;
  const actorKey = workingPresenceActorKey(record.actor);
  const label = resolveWorkingActorDisplayName(record, (r) => cursorDirectory.names.get(workingPresenceActorKey(r.actor)));
  const effective = insideComment && record.object?.trim() === "评论" ? { ...record, object: undefined } : record;
  return {
    actorKind: "user", actorId: record.actor.id, label,
    color: resolveWorkingCursorColor({ kind: "user", id: record.actor.id, name: label }, workingCursorColors),
    verbText: formatWorkingCursorAction(effective, viewerUserId, locale),
    showCaret: record.verb === "editing" || record.verb === "writing",
    face: cursorDirectory.faces.get(actorKey) ?? { kind: "user", id: record.actor.id, name: label },
    ...(record.charOffset !== undefined ? { charOffset: record.charOffset } : {}),
    ...(record.charEnd !== undefined ? { charEnd: record.charEnd } : {}),
    ...extractWorkingPresenceSelection(record),
  };
}

function extractWorkTraceMeta(trace: TimelineItem, sourceKind: string, rowIndex: number, subIndex: number) {
  const act = trace.recalledAt ? undefined : timelineItemActivity(trace);
  if (act?.kind !== "work" || !trace.senderInstanceId) return null;
  return {
    senderInstanceId: trace.senderInstanceId, isInProgress: Boolean(act.inProgress),
    updatedAtMs: Math.max(traceTimestampMs(act.endedAt), traceTimestampMs(act.startedAt)),
    traceMessageId: trace.messageId ?? "", sourceKind, rowIndex, subIndex,
  };
}

function formatAgentVerbText(
  active: boolean,
  record: WorkingPresenceRecord,
  viewerUserId: string | null | undefined,
  isCommentThread: boolean,
  locale: "en" | "zh",
): string {
  if (!active) return "";
  if (locale === "en") {
    const eff = isCommentThread && record.object?.trim() === "评论"
      ? { ...record, object: undefined }
      : record;
    return formatWorkingCursorAction(eff, viewerUserId, "en");
  }
  return capAgentVerbText(
    true,
    record.verb,
    record.object ?? "",
    record.waitingOn?.kind ?? "",
    record.waitingOn?.id ?? "",
    viewerUserId ?? "",
    isCommentThread,
  );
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
  readonly locale?: "en" | "zh";
}): ChannelAttentionProjection {
  const {
    foldedRows, workingCursors, onlineInstances, evictedAgentIds, rosterKnown, cursorDirectory,
    workingCursorColors, viewerUserId, hasOlderMessages = false, blockAliases, commentTargetsByBlockId,
    loadedMessageIds, evaluationTraces = [], locale = "zh",
  } = params;

  const indexed = capIndexTimelineHosts(foldedRows.map((row, rowIndex) => {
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
        const t = row.foldedWorkTraces[i]!;
        if (t.messageId) nonHostExtraIds.push(t.messageId);
        if (t.id) nonHostExtraIds.push(t.id);
        const m = extractWorkTraceMeta(t, "folded", rowIndex, i);
        if (m) workTraces.push(m);
      }
    } else {
      const m = extractWorkTraceMeta(row, "row", rowIndex, 0);
      if (m) workTraces.push(m);
    }
    return {
      rowIndex, id: row.id, messageId: row.messageId ?? "", isRenderableHost: renderable,
      memberKeys: renderable ? [...timelineRowMemberKeys(row)] : [],
      authoredAgentInstanceId: renderable && row.senderKind === "agent" && row.senderInstanceId ? row.senderInstanceId : "",
      editedAgentInstanceId: renderable && row.editedBy?.kind === "agent" && row.editedBy.instanceId ? row.editedBy.instanceId : "",
      nonHostExtraIds, workTraces,
    };
  }));

  const hostBlockIds = new Set(indexed.hostBlockIds);
  const hostRowIdByBlockKey = new Map(indexed.hostRowIdByBlockKey.map((p) => [p.key, p.value]));
  const hostBlockOrderById = new Map(indexed.hostBlockOrderById.map((p) => [p.key, p.value]));
  const aliasToHostBlock = new Map(indexed.aliasToHostBlock.map((p) => [p.key, p.value]));
  const knownNonHostIds = new Set(indexed.knownNonHostIds);
  const lastHostBlockId = indexed.lastHostBlockId;
  const lastAuthoredByInst = new Map(indexed.lastAuthoredHostBlockByInstance.map((p) => [p.key, p.value]));

  const resolveHostBlock = (raw: string | undefined) => {
    if (!raw) return undefined;
    const direct = aliasToHostBlock.get(raw);
    if (direct) return direct;
    const aliased = blockAliases?.get(raw);
    return aliased ? aliasToHostBlock.get(aliased) : undefined;
  };
  const onlineById = new Map<string, AgentInstancePresence>(onlineInstances.map((inst) => [String(inst.id), inst]));
  const rosterAuthoritative = rosterKnown ?? onlineById.size > 0;
  const isOnlineAgent = (id: string) => (rosterAuthoritative ? onlineById.has(id) : true);

  const legacyWorkByInstance = new Map<string, PersistedLiveWorkMeta>();
  for (const ref of indexed.persistedWork) {
    const row = foldedRows[ref.rowIndex]!;
    const src = ref.sourceKind === "attached" ? row.attachedWorkTraces![ref.subIndex]! : ref.sourceKind === "folded" ? row.foldedWorkTraces![ref.subIndex]! : row;
    const act = timelineItemActivity(src);
    if (act?.kind === "work") legacyWorkByInstance.set(ref.instanceId, { activity: act, ...(ref.traceMessageId ? { messageId: ref.traceMessageId } : {}) });
  }

  const evalAgg = capAggregateEvalTraces(evaluationTraces.map((trace, traceIndex) => {
    const lastTurn = trace.turns[trace.turns.length - 1];
    const traceTsMs = Math.max(traceTimestampMs(trace.updatedAt), traceTimestampMs(lastTurn?.endedAt), traceTimestampMs(lastTurn?.startedAt));
    let activeTurnIndex = -1;
    if (trace.status === "running" && trace.turns.length > 0) {
      for (let i = trace.turns.length - 1; i >= 0; i -= 1) { if (trace.turns[i]!.inProgress) { activeTurnIndex = i; break; } }
      if (activeTurnIndex < 0) activeTurnIndex = trace.turns.length - 1;
    }
    const resolvedSubject = trace.subjectBlockId ? resolveHostBlock(trace.subjectBlockId) : undefined;
    const surfaceMode = evalTraceSurfaceMode({
      isRunning: trace.status === "running",
      hasActiveCursorForActor: Boolean(trace.actorInstanceId && isOnlineAgent(trace.actorInstanceId)),
      hasSubjectBlock: Boolean(resolvedSubject),
    });
    return {
      traceIndex, actorInstanceId: trace.actorInstanceId ?? "", isRunning: trace.status === "running", traceTsMs,
      hasActiveTurn: activeTurnIndex >= 0, activeTurnIndex, resolvedSubjectBlock: resolvedSubject ?? "", surfaceMode, evaluationId: trace.evaluationId,
    };
  }), indexed.persistedWork);

  const persistedWorkByInstance = new Map<string, PersistedLiveWorkMeta>();
  for (const id of evalAgg.keptLegacyInstances) { const leg = legacyWorkByInstance.get(id); if (leg) persistedWorkByInstance.set(id, leg); }
  for (const ov of evalAgg.runningOverrides) {
    const turn = evaluationTraces[ov.traceIndex]!.turns[ov.turnIndex]!;
    persistedWorkByInstance.set(ov.instanceId, {
      activity: { kind: "work", startedAt: turn.startedAt, endedAt: turn.endedAt, steps: [...turn.steps], inProgress: true },
      messageId: ov.evaluationId,
    });
  }
  const ledgerTracesByHostKey = new Map(evalAgg.ledgerBindings.map((b) => [b.hostBlockKey, b.traceIndices.map((i) => evaluationTraces[i]!)]));

  const fallbackMeta = onlineInstances.map((inst) => {
    const instanceId = String(inst.id);
    const resolvedActive = resolveHostBlock(inst.runtimeState?.activeMessageId);
    const lastAuthored = lastAuthoredByInst.get(instanceId);
    const choice = cursorFallbackBlockChoice({
      hasLastAuthored: Boolean(lastAuthored), lastAuthoredIdx: lastAuthored ? (hostBlockOrderById.get(lastAuthored) ?? 0) : 0,
      hasActiveMsg: Boolean(resolvedActive), activeMsgIdx: resolvedActive ? (hostBlockOrderById.get(resolvedActive) ?? 0) : 0,
      hasLastHost: Boolean(lastHostBlockId),
    });
    const preferredBlockId = choice === "last_authored" ? lastAuthored : choice === "active_message" ? resolvedActive : choice === "last_host" ? lastHostBlockId : undefined;
    const isRunning = inst.runtimeState?.status === "running" || inst.status === "busy";
    const slot = cursorAgentPlacementSlot({
      isOnline: isOnlineAgent(instanceId), isActive: isRunning, hasTargetPage: false, hasCommentHost: false,
      hasResolvedHostBlock: Boolean(preferredBlockId), isUnloadedOlderBlock: false, hasLastHostBlock: Boolean(lastHostBlockId),
    });
    return { inst, instanceId, preferredBlockId: preferredBlockId ?? "", isRunning, slot };
  });

  const cursorPlan = JSON.parse(capPlanCursorPlacements(JSON.stringify({
    viewerUserId: viewerUserId ?? "", hasOlderMessages, lastHostBlockId: lastHostBlockId ?? "", rosterAuthoritative,
    hostBlockIds: indexed.hostBlockIds, knownNonHostIds: indexed.knownNonHostIds, loadedMessageIds: loadedMessageIds ? [...loadedMessageIds] : [],
    onlineAgentIds: onlineInstances.map((i) => String(i.id)),
    evictedAgentIds: evictedAgentIds ? [...evictedAgentIds] : [],
    memberToHostBlock: Object.fromEntries(indexed.memberToHostBlock.map((p) => [p.key, p.value])),
    aliasToHostBlock: Object.fromEntries(indexed.aliasToHostBlock.map((p) => [p.key, p.value])),
    blockAliases: blockAliases ? Object.fromEntries(blockAliases) : {},
    commentTargets: commentTargetsByBlockId ? Object.fromEntries(commentTargetsByBlockId) : {},
    workingCursors: workingCursors.map((rec) => {
      const active = isActiveWorkingPresenceVerb(rec.verb);
      const isAgent = rec.actor.kind === "agent";
      const hasLiveMem = isAgent && Boolean(rec.targetPageId) && (rec.verb === "editing" || rec.verb === "writing");
      const rawBlock = isAgent && rec.targetPageId && !hasLiveMem ? undefined : rec.blockId;
      const ct = rawBlock ? commentTargetsByBlockId?.get(rawBlock) : undefined;
      const ctVis = Boolean(ct && hostBlockIds.has(aliasToHostBlock.get(ct.blockId) ?? ct.blockId));
      const directHost = rawBlock ? resolveHostBlock(rawBlock) : undefined;
      const unloadedOlder = Boolean(rawBlock && !directHost && hasOlderMessages && !knownNonHostIds.has(rawBlock) && !loadedMessageIds?.has(rawBlock));
      const slot = isAgent ? cursorAgentPlacementSlot({
        isOnline: isOnlineAgent(rec.actor.id), isActive: active, hasTargetPage: hasLiveMem,
        hasCommentHost: ctVis, hasResolvedHostBlock: Boolean(directHost), isUnloadedOlderBlock: unloadedOlder, hasLastHostBlock: Boolean(lastHostBlockId),
      }) : "none";
      return { actorKind: rec.actor.kind, actorId: rec.actor.id, verb: rec.verb, isActive: active, blockId: rec.blockId ?? "", targetPageId: rec.targetPageId ?? "", slot };
    }),
    onlineFallbacks: fallbackMeta.map(({ instanceId, preferredBlockId, isRunning, slot }) => ({ instanceId, preferredBlockId, isRunning, slot })),
  }))) as {
    humanBlockPlacements: { hostBlockId: string; cursorIndex: number; remapped: boolean; resolvedBlockId: string }[];
    commentPlacements: { kind: "user" | "agent"; cursorIndex: number; instanceId?: string; threadId: string; entryId: string; resting: boolean; remapped: boolean; resolvedBlockId: string; showCaret?: boolean }[];
    commentUserIds: string[];
    agentBlockPlacements: { source: "cursor" | "fallback"; cursorIndex?: number; fallbackIndex?: number; instanceId: string; resolvedBlockId: string; remapped?: boolean; resting: boolean; showCaret: boolean }[];
    tailAgentPlacements: { source: "cursor" | "fallback"; cursorIndex?: number; fallbackIndex?: number; instanceId: string; resolvedBlockId: string; remapped?: boolean; resting: boolean; showCaret: boolean }[];
    liveMemoryPlacements: { cursorIndex: number; instanceId: string; pageId: string; blockId: string }[];
    effectiveCursorOps: { cursorIndex: number; remapped: boolean; resolvedBlockId: string }[];
  };

  const agentCursorsByBlock = new Map<string, PlacedAgentCursor[]>();
  const humanCursorsByBlock = new Map<string, WorkingPresenceRecord[]>();
  const commentCursorsByThread = new Map<string, PlacedCommentCursor[]>();
  const effectiveWorkingCursors: WorkingPresenceRecord[] = cursorPlan.effectiveCursorOps.map((op) =>
    remapPresenceRecord(workingCursors[op.cursorIndex]!, op.remapped, op.resolvedBlockId),
  );

  for (const hp of cursorPlan.humanBlockPlacements) {
    const rec = remapPresenceRecord(workingCursors[hp.cursorIndex]!, hp.remapped, hp.resolvedBlockId);
    const list = humanCursorsByBlock.get(hp.hostBlockId);
    if (list) list.push(rec); else humanCursorsByBlock.set(hp.hostBlockId, [rec]);
  }

  const buildAgentCursor = (p: (typeof cursorPlan.agentBlockPlacements)[number]): PlacedAgentCursor => {
    if (p.source === "fallback") {
      const fb = fallbackMeta[p.fallbackIndex!]!;
      const since = Date.parse(fb.inst.lastSeenAt || fb.inst.connectedAt || "");
      const actorName = fb.inst.channelInstanceId ? `${fb.inst.agentName}:${fb.inst.channelInstanceId}` : (fb.inst.label || fb.inst.agentName);
      const record: WorkingPresenceRecord = {
        actor: { kind: "agent", id: p.instanceId, ...(actorName ? { name: actorName } : {}) },
        verb: fb.isRunning ? "thinking" : "idle", since: Number.isFinite(since) ? since : 0,
        ...(p.resolvedBlockId ? { blockId: p.resolvedBlockId } : {}),
      };
      if (p.resolvedBlockId) effectiveWorkingCursors.push(record);
      const d = resolveAgentDisplay(p.instanceId, record, onlineById, cursorDirectory, workingCursorColors);
      return {
        instanceId: p.instanceId, ...(p.resolvedBlockId ? { blockId: p.resolvedBlockId } : {}), record, resting: p.resting,
        descriptor: { actorKind: "agent", actorId: p.instanceId, color: d.color, label: d.label, verbText: fb.isRunning ? formatWorkingCursorAction(record, viewerUserId, locale) : "", showCaret: p.showCaret, face: d.face, ...(fb.isRunning ? { liveInstanceId: p.instanceId } : {}) },
      };
    }
    const rawRec = workingCursors[p.cursorIndex!]!;
    const effRec = remapPresenceRecord(rawRec, Boolean(p.remapped), p.resolvedBlockId);
    const d = resolveAgentDisplay(p.instanceId, rawRec, onlineById, cursorDirectory, workingCursorColors);
    const verbText = formatAgentVerbText(!p.resting, rawRec, viewerUserId, false, locale);
    return {
      instanceId: p.instanceId, ...(p.resolvedBlockId ? { blockId: p.resolvedBlockId } : {}), record: effRec, resting: p.resting,
      descriptor: {
        actorKind: "agent", actorId: p.instanceId, color: d.color, label: d.label, verbText, showCaret: p.showCaret, face: d.face,
        ...(p.showCaret && rawRec.verb !== "waiting" ? { liveInstanceId: p.instanceId } : {}),
        ...(!p.remapped && rawRec.charOffset !== undefined ? { charOffset: rawRec.charOffset } : {}),
        ...(!p.remapped && rawRec.charEnd !== undefined ? { charEnd: rawRec.charEnd } : {}),
      },
    };
  };

  for (const ap of cursorPlan.agentBlockPlacements) {
    const placed = buildAgentCursor(ap);
    const list = agentCursorsByBlock.get(ap.resolvedBlockId);
    if (list) list.push(placed); else agentCursorsByBlock.set(ap.resolvedBlockId, [placed]);
  }
  const tailAgentCursors = cursorPlan.tailAgentPlacements.map(buildAgentCursor);
  const liveMemoryCursors: PlacedMemoryCursor[] = cursorPlan.liveMemoryPlacements.map((lp) => {
    const rec = workingCursors[lp.cursorIndex]!;
    const d = resolveAgentDisplay(lp.instanceId, rec, onlineById, cursorDirectory, workingCursorColors);
    return {
      instanceId: lp.instanceId, pageId: lp.pageId, blockId: lp.blockId, record: rec,
      descriptor: {
        actorKind: "agent", actorId: lp.instanceId, color: d.color, label: d.label, showCaret: true, face: d.face, liveInstanceId: lp.instanceId,
        verbText: formatAgentVerbText(true, rec, viewerUserId, false, locale),
        ...(rec.charOffset !== undefined ? { charOffset: rec.charOffset } : {}),
        ...(rec.charEnd !== undefined ? { charEnd: rec.charEnd } : {}),
      },
    };
  });
  for (const cp of cursorPlan.commentPlacements) {
    const rawRec = workingCursors[cp.cursorIndex]!;
    const placed: PlacedCommentCursor = cp.kind === "user"
      ? {
          actorKind: "user", actorId: rawRec.actor.id, threadId: cp.threadId, ...(cp.entryId ? { entryId: cp.entryId } : {}),
          descriptor: buildRemoteHumanDescriptor({ record: rawRec, viewerUserId, workingCursorColors, cursorDirectory, insideComment: true, locale }),
          record: rawRec, resting: false,
        }
      : (() => {
          const eff = remapPresenceRecord(rawRec, cp.remapped, cp.resolvedBlockId);
          const d = resolveAgentDisplay(cp.instanceId!, rawRec, onlineById, cursorDirectory, workingCursorColors);
          const showCaret = Boolean(cp.showCaret);
          return {
            actorKind: "agent" as const, actorId: cp.instanceId!, threadId: cp.threadId, ...(cp.entryId ? { entryId: cp.entryId } : {}),
            record: eff, resting: cp.resting,
            descriptor: {
              actorKind: "agent" as const, actorId: cp.instanceId!, color: d.color, label: d.label, showCaret, face: d.face,
              verbText: formatAgentVerbText(!cp.resting, rawRec, viewerUserId, true, locale),
              ...(showCaret && rawRec.verb !== "waiting" ? { liveInstanceId: cp.instanceId! } : {}),
              ...(!cp.remapped && rawRec.charOffset !== undefined ? { charOffset: rawRec.charOffset } : {}),
              ...(!cp.remapped && rawRec.charEnd !== undefined ? { charEnd: rawRec.charEnd } : {}),
            },
          };
        })();
    const list = commentCursorsByThread.get(cp.threadId);
    if (list) list.push(placed); else commentCursorsByThread.set(cp.threadId, [placed]);
  }

  const isWorkTraceExcluded = (item: TimelineItem, hasSubjectBlock: boolean) => {
    const act = item.recalledAt ? undefined : timelineItemActivity(item);
    return act?.kind === "work" && evalTraceSurfaceMode({
      isRunning: Boolean(act.inProgress), hasActiveCursorForActor: Boolean(item.senderInstanceId && isOnlineAgent(item.senderInstanceId)), hasSubjectBlock,
    }) !== "block_provenance_badge";
  };

  const visibleRows: TimelineItem[] = capPlanVisibleRows(foldedRows.map((row, rowIndex) => {
    const hostKey = rowBlockKey(row);
    const hasSubj = Boolean(row.messageId || row.id);
    return {
      rowIndex, hostKey, hasFoldedWork: Boolean(row.foldedWorkTraces?.length),
      foldedExcluded: (row.foldedWorkTraces ?? []).map((t) => isWorkTraceExcluded(t, false)),
      standaloneExcluded: !row.foldedWorkTraces?.length && isWorkTraceExcluded(row, false),
      hasAttachedWork: Boolean(row.attachedWorkTraces?.length),
      attachedExcluded: (row.attachedWorkTraces ?? []).map((t) => isWorkTraceExcluded(t, hasSubj)),
      hasLedgerTraces: Boolean(ledgerTracesByHostKey.get(hostKey)?.length),
    };
  })).map((act) => {
    const row = foldedRows[act.rowIndex]!;
    if (act.action === "keep") return row;
    if (act.action === "folded_single") return { ...row.foldedWorkTraces![act.keptIndices[0]!]!, continuation: true };
    if (act.action === "folded_shrink") {
      const f = act.keptIndices.map((i) => row.foldedWorkTraces![i]!);
      return { ...row, folded: f, foldedWorkTraces: f };
    }
    const ledgerTraces = act.attachLedger ? ledgerTracesByHostKey.get(rowBlockKey(row)) : undefined;
    const tracesChanged = act.action === "update_traces";
    const visibleTraces = tracesChanged ? act.keptIndices.map((i) => row.attachedWorkTraces![i]!) : undefined;
    return {
      ...row,
      ...(tracesChanged ? { attachedWorkTraces: visibleTraces?.length ? visibleTraces : undefined } : {}),
      ...(ledgerTraces?.length ? { ledgerEvaluationTraces: ledgerTraces } : {}),
    };
  });

  return {
    visibleRows, agentCursorsByBlock, humanCursorsByBlock, hostRowIdByBlockKey, commentCursorsByThread,
    commentPlacedUserIds: new Set(cursorPlan.commentUserIds), tailAgentCursors, liveMemoryCursors, effectiveWorkingCursors, persistedWorkByInstance,
  };
}

export function selectProjectedRowCursors(
  projection: Pick<ChannelAttentionProjection, "agentCursorsByBlock" | "humanCursorsByBlock" | "hostRowIdByBlockKey">,
  row: Pick<TimelineItem, "id" | "messageId">,
  options?: { readonly insideFold?: boolean },
) {
  const messageKey = row.messageId || row.id;
  if (!capSelectProjectedRowCursors(row.id, projection.hostRowIdByBlockKey.get(messageKey) ?? "", Boolean(options?.insideFold))) {
    return { messageKey, agentCursors: undefined, humanRecords: undefined };
  }
  return { messageKey, agentCursors: projection.agentCursorsByBlock.get(messageKey), humanRecords: projection.humanCursorsByBlock.get(messageKey) };
}

export function resolveBlockCursorAssignment(params: {
  readonly row: TimelineItem;
  readonly agentCursors: readonly PlacedAgentCursor[] | undefined;
  readonly humanRecords: readonly WorkingPresenceRecord[] | undefined;
  readonly viewerUserId?: string | null;
  readonly workingCursorColors: ReadonlyMap<string, string>;
  readonly cursorDirectory: CursorDirectoryLike;
  readonly locale?: "en" | "zh";
}): BlockCursorAssignment {
  const { row, agentCursors, humanRecords, viewerUserId, workingCursorColors, cursorDirectory, locale } = params;
  const agents = agentCursors ?? [];
  const humans = (humanRecords ?? []).filter((r) => r.actor.kind === "user" && (!viewerUserId || r.actor.id !== viewerUserId));
  const humanDescriptors = humans.map((record) => buildRemoteHumanDescriptor({ record, viewerUserId, workingCursorColors, cursorDirectory, locale }));
  const plan = capResolveBlockCursorAssignment(
    agents.map((s, index) => ({ index, resting: s.resting, actorId: s.descriptor.actorId, isReading: s.record.verb === "reading" })),
    humans.map((r) => r.verb === "reading"), Boolean(row.writing), row.senderInstanceId ?? "",
  );
  const pick = (isAgent: boolean, i: number) => (isAgent ? agents[i]!.descriptor : humanDescriptors[i]!);
  const primaryWorkingCursor = plan.hasPrimary ? pick(plan.primaryIsAgent, plan.primaryIndex) : undefined;
  const extraActiveCursors = plan.extraActiveIndices.length > 0 ? plan.extraActiveIndices.map((idx, i) => pick(plan.extraActiveIsAgent[i]!, idx)) : undefined;
  const parkedCursors = plan.parkedAgentIndices.map((idx) => agents[idx]!.descriptor);
  const readingRecord = plan.hasReading ? (plan.readingIsAgent ? agents[plan.readingIndex]!.record : humans[plan.readingIndex]) : undefined;
  return {
    hasWorkingCursor: plan.hasWorkingCursor,
    ...(primaryWorkingCursor ? { primaryWorkingCursor } : {}),
    ...(extraActiveCursors ? { extraActiveCursors } : {}),
    ...(parkedCursors.length > 0 ? { parkedCursors } : {}),
    ...(readingRecord ? { readingRecord } : {}),
    blockPresenceRecords: [...humans, ...agents.map((s) => s.record)],
  };
}
