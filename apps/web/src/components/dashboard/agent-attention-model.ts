import {
  isActiveWorkingPresenceVerb,
  type AgentInstancePresence,
  type ChannelActivity,
  type FaceOf,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import { extractWorkingPresenceSelection } from "./collaborative-selection";
import { timelineItemActivity } from "./conversation-activity-rows";
import type { LiveReplyRef } from "./instance-live-state";
import { liveWorkOf } from "./live-reply-rows";
import {
  formatWorkingCursorAction,
  isWorkingCursorWaitingOnViewer,
  resolveFoldedLiveWorkPresence,
  resolveWorkingActorDisplayName,
  resolveWorkingCursorColor,
  workingCursorBlockPresentation,
} from "./working-cursor-state";
import type { TimelineItem } from "./workspace-shell-message-model";

export interface InlineRowCursorDescriptor {
  readonly actorId: string;
  readonly color: string;
  readonly actorKind: "agent" | "user";
  readonly label: string;
  readonly verbText?: string;
  readonly liveInstanceId?: string;
  readonly persistedWorkStartedAt?: string;
  readonly face?: FaceOf;
  readonly showCaret: boolean;
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
}

export interface FoldedLiveWorkEntry {
  readonly instanceId: string;
  readonly label: string;
  readonly face: FaceOf;
  readonly color: string;
  readonly persistedWork?: Extract<ChannelActivity, { kind: "work" }>;
  readonly workMessageId?: string;
}

export type AgentAttentionMode =
  | "writing"
  | "active"
  | "folded-work"
  | "standalone-work"
  | "settling"
  | "resting"
  | "parked";

/**
 * Single authoritative attention slot for one Agent Instance in a Channel.
 *
 * Single-Attention Axiom: every Agent Instance maps to AT MOST ONE slot across
 * the entire Channel — feeding in-document cursors, standalone work row retention,
 * reading focus, and off-viewport edge pills from one canonical projection.
 */
export interface ResolvedAgentAttention {
  readonly instanceId: string;
  readonly blockId: string;
  readonly mode: AgentAttentionMode;
  readonly descriptor: InlineRowCursorDescriptor;
  /** Canonical presence record for off-viewport edge rails & reading focus. */
  readonly presenceRecord?: WorkingPresenceRecord;
  /** True when the slot lacks a concrete static action and lets LiveAgentCursorStatus own text. */
  readonly suppressStaticEdgeAction?: boolean;
  /** Exact TimelineItem.id kept visible when `mode === "standalone-work"`. */
  readonly standaloneWorkRowId?: string;
}

export interface ChannelAttentionDirectory {
  readonly names: ReadonlyMap<string, string>;
  readonly faces: ReadonlyMap<string, FaceOf>;
  readonly instances: ReadonlyMap<string, AgentInstancePresence>;
}

export interface ChannelAttentionProjection {
  readonly visibleRows: readonly TimelineItem[];
  readonly agentAttentionByInstance: ReadonlyMap<string, ResolvedAgentAttention>;
  readonly agentCursorsByBlock: ReadonlyMap<string, readonly ResolvedAgentAttention[]>;
  readonly effectiveWorkingCursors: readonly WorkingPresenceRecord[];
  readonly liveWorkByInstanceId: ReadonlyMap<string, FoldedLiveWorkEntry>;
  readonly persistedWorkStartedAtByInstance: ReadonlyMap<string, string>;
  readonly noStaticActionAgentIds: ReadonlySet<string>;
  readonly standaloneWorkRowIds: ReadonlySet<string>;
}

export function isProseCursorHostRow(row: TimelineItem): boolean {
  if (row.autoFold || row.recalledAt || row.isEvent || row.githubSlip || row.connectorCalls) return false;
  if (liveWorkOf(row.metadata)) return false;
  if (timelineItemActivity(row)?.kind === "work") return false;
  return Boolean(row.writing || row.body.trim());
}

interface WorkRowCandidate {
  readonly row: TimelineItem;
  readonly persistedWork?: Extract<ChannelActivity, { kind: "work" }>;
  readonly isSyntheticLiveWork: boolean;
}

function rowBlockKey(row: TimelineItem): string {
  return row.messageId || row.id;
}

function safeParseTimeMs(iso: string | undefined, fallback: number): number {
  const parsed = iso ? Date.parse(iso) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isLiveWorkCandidateRow(
  row: TimelineItem,
  instances: ReadonlyMap<string, AgentInstancePresence>,
): { instanceId: string; persistedWork?: Extract<ChannelActivity, { kind: "work" }>; isSyntheticLiveWork: boolean } | null {
  if (row.autoFold || row.recalledAt) return null;
  const lw = row.writing ? liveWorkOf(row.metadata) : undefined;
  const act = timelineItemActivity(row);
  const instanceId = lw?.instanceId ?? row.senderInstanceId;
  if (!instanceId) return null;
  const inst = instances.get(instanceId);
  const persistedLive = Boolean(
    act?.kind === "work" && act.inProgress && (inst?.status === "busy" || Boolean(inst?.runtimeState?.waiting)),
  );
  if (!lw && !persistedLive) return null;
  return {
    instanceId,
    ...(act?.kind === "work" ? { persistedWork: act } : {}),
    isSyntheticLiveWork: Boolean(lw),
  };
}

function resolveDescriptorFromWorkingRecord(
  record: WorkingPresenceRecord,
  params: {
    readonly instanceId: string;
    readonly label: string;
    readonly face?: FaceOf;
    readonly color: string;
    readonly viewerUserId: string;
    readonly persistedWorkStartedAt?: string;
  },
): InlineRowCursorDescriptor {
  const pres = workingCursorBlockPresentation([record], params.viewerUserId, {
    actorColors: new Map([[`agent:${params.instanceId}`, params.color]]),
    resolveActorName: () => params.label,
  });
  const selection = extractWorkingPresenceSelection(record);
  const active = isActiveWorkingPresenceVerb(record.verb);
  return {
    actorId: params.instanceId,
    color: params.color,
    actorKind: "agent",
    label: params.label,
    verbText: pres?.verbText ?? (active ? formatWorkingCursorAction(record, params.viewerUserId) : ""),
    ...(active
      ? {
          liveInstanceId: params.instanceId,
          ...(params.persistedWorkStartedAt ? { persistedWorkStartedAt: params.persistedWorkStartedAt } : {}),
        }
      : {}),
    ...(params.face ? { face: params.face } : {}),
    showCaret: pres?.showCaret ?? (active && record.verb !== "reading" && record.verb !== "waiting"),
    ...selection,
  };
}

/**
 * Projects a Channel's timeline rows, live replies, `working_presence` records,
 * and online Agent presence into a single canonical attention map where every
 * Agent Instance holds AT MOST ONE attention slot across the entire Channel.
 */
export function projectChannelAttention(params: {
  readonly foldedRows: readonly TimelineItem[];
  readonly workingCursors: readonly WorkingPresenceRecord[];
  readonly liveReplies?: readonly LiveReplyRef[];
  readonly onlineInstances?: readonly AgentInstancePresence[];
  readonly cursorDirectory: ChannelAttentionDirectory;
  readonly workingCursorColors: ReadonlyMap<string, string>;
  readonly viewerUserId: string;
  readonly expandedAutoFoldIds?: ReadonlySet<string>;
  readonly now?: () => number;
}): ChannelAttentionProjection {
  const {
    foldedRows,
    workingCursors,
    liveReplies = [],
    onlineInstances = [],
    cursorDirectory,
    workingCursorColors,
    viewerUserId,
    expandedAutoFoldIds,
    now = Date.now,
  } = params;

  const settlingReplyIds = new Set<string>();
  const activeReplyByInstance = new Map<string, string>();
  for (const reply of liveReplies) {
    if (reply.settling) {
      settlingReplyIds.add(reply.replyMessageId);
    } else {
      activeReplyByInstance.set(reply.instanceId, reply.replyMessageId);
    }
  }

  const proseHostIds = new Set<string>();
  const renderedHostIds = new Set<string>();
  const rowAuthorByBlockId = new Map<string, { author: string; face: FaceOf; senderInstanceId?: string }>();
  const latestProseByAgent = new Map<string, string>();
  const latestCommittedProseByAgent = new Map<string, string>();
  const activeStreamingReplyByAgent = new Map<string, TimelineItem>();
  const settlingReplyByAgent = new Map<string, TimelineItem>();
  const workRowsByAgent = new Map<string, WorkRowCandidate[]>();
  const allWorkRowIds = new Set<string>();
  const liveWorkByInstanceId = new Map<string, FoldedLiveWorkEntry>();
  const persistedWorkStartedAtByInstance = new Map<string, string>();

  for (const row of foldedRows) {
    const workCandidate = isLiveWorkCandidateRow(row, cursorDirectory.instances);
    if (workCandidate) {
      allWorkRowIds.add(row.id);
      const list = workRowsByAgent.get(workCandidate.instanceId) ?? [];
      list.push({
        row,
        ...(workCandidate.persistedWork ? { persistedWork: workCandidate.persistedWork } : {}),
        isSyntheticLiveWork: workCandidate.isSyntheticLiveWork,
      });
      workRowsByAgent.set(workCandidate.instanceId, list);
      const label = cursorDirectory.names.get(`agent:${workCandidate.instanceId}`) ?? row.author;
      const face = cursorDirectory.faces.get(`agent:${workCandidate.instanceId}`) ?? row.face;
      const color = resolveWorkingCursorColor(
        { kind: "agent", id: workCandidate.instanceId, name: label },
        workingCursorColors,
      );
      const prevEntry = liveWorkByInstanceId.get(workCandidate.instanceId);
      const persistedWork = workCandidate.persistedWork ?? prevEntry?.persistedWork;
      liveWorkByInstanceId.set(workCandidate.instanceId, {
        instanceId: workCandidate.instanceId,
        label,
        face,
        color,
        ...(persistedWork ? { persistedWork } : {}),
        ...(row.messageId ? { workMessageId: row.messageId } : prevEntry?.workMessageId ? { workMessageId: prevEntry.workMessageId } : {}),
      });
      if (workCandidate.persistedWork?.startedAt) {
        persistedWorkStartedAtByInstance.set(workCandidate.instanceId, workCandidate.persistedWork.startedAt);
      }
      continue;
    }

    if (row.connectorCalls?.length) {
      if (expandedAutoFoldIds?.has(row.id)) {
        for (const child of row.connectorCalls) {
          if (child.recalledAt) continue;
          const childKey = rowBlockKey(child);
          renderedHostIds.add(childKey);
          if (child.id !== childKey) renderedHostIds.add(child.id);
          rowAuthorByBlockId.set(childKey, {
            author: child.author,
            face: child.face,
            ...(child.senderInstanceId ? { senderInstanceId: child.senderInstanceId } : {}),
          });
        }
      }
      continue;
    }

    if (isProseCursorHostRow(row)) {
      const key = rowBlockKey(row);
      proseHostIds.add(key);
      renderedHostIds.add(key);
      if (row.id !== key) {
        proseHostIds.add(row.id);
        renderedHostIds.add(row.id);
      }
      rowAuthorByBlockId.set(key, {
        author: row.author,
        face: row.face,
        ...(row.senderInstanceId ? { senderInstanceId: row.senderInstanceId } : {}),
      });
      if (row.senderInstanceId) {
        latestProseByAgent.set(row.senderInstanceId, key);
        if (!row.writing) {
          latestCommittedProseByAgent.set(row.senderInstanceId, key);
        }
      }
      if (row.writing && row.senderKind === "agent" && row.senderInstanceId) {
        const instId = row.senderInstanceId;
        const activeIdForInst = activeReplyByInstance.get(instId);
        const isSettling = settlingReplyIds.has(key) || (activeIdForInst !== undefined && activeIdForInst !== key);
        if (isSettling) {
          settlingReplyByAgent.set(instId, row);
        } else {
          activeStreamingReplyByAgent.set(instId, row);
        }
      }
    }
  }

  const workingRecordByAgent = new Map<string, WorkingPresenceRecord>();
  const humanWorkingCursors: WorkingPresenceRecord[] = [];
  for (const record of workingCursors) {
    if (record.actor.kind === "agent") {
      workingRecordByAgent.set(record.actor.id, record);
    } else {
      humanWorkingCursors.push(record);
    }
  }

  const onlineNonRestingById = new Map<string, AgentInstancePresence>();
  for (const instance of onlineInstances) {
    if (instance.status !== "offline" && !instance.rest) {
      onlineNonRestingById.set(instance.id, instance);
    }
  }

  const candidateAgentIds = new Set<string>();
  for (const id of activeStreamingReplyByAgent.keys()) candidateAgentIds.add(id);
  for (const id of workingRecordByAgent.keys()) candidateAgentIds.add(id);
  for (const id of workRowsByAgent.keys()) candidateAgentIds.add(id);
  for (const id of settlingReplyByAgent.keys()) candidateAgentIds.add(id);
  for (const id of onlineNonRestingById.keys()) candidateAgentIds.add(id);

  const agentAttentionByInstance = new Map<string, ResolvedAgentAttention>();
  const standaloneWorkRowIds = new Set<string>();
  const noStaticActionAgentIds = new Set<string>();
  const offscreenOnlyRecords = new Map<string, WorkingPresenceRecord>();
  const currentNow = now();

  for (const instId of candidateAgentIds) {
    const existingRecord = workingRecordByAgent.get(instId);
    const activeExisting = existingRecord && isActiveWorkingPresenceVerb(existingRecord.verb)
      ? existingRecord
      : undefined;
    const workCandidates = workRowsByAgent.get(instId);
    const latestWork = workCandidates?.[workCandidates.length - 1];
    const activeReplyRow = activeStreamingReplyByAgent.get(instId);
    const settlingReplyRow = settlingReplyByAgent.get(instId);
    const inst = cursorDirectory.instances.get(instId) ?? onlineNonRestingById.get(instId);
    const liveWorkEntry = liveWorkByInstanceId.get(instId);
    const persistedWorkStartedAt = persistedWorkStartedAtByInstance.get(instId);

    const rowHint = activeReplyRow ?? latestWork?.row ?? settlingReplyRow;
    const label =
      cursorDirectory.names.get(`agent:${instId}`)
      ?? (existingRecord ? resolveWorkingActorDisplayName(existingRecord, () => cursorDirectory.names.get(`agent:${instId}`)) : undefined)
      ?? liveWorkEntry?.label
      ?? rowHint?.author
      ?? inst?.label
      ?? inst?.agentName
      ?? "Agent";
    const face =
      cursorDirectory.faces.get(`agent:${instId}`)
      ?? liveWorkEntry?.face
      ?? rowHint?.face;
    const color = resolveWorkingCursorColor({ kind: "agent", id: instId, name: label }, workingCursorColors);

    // 1. Active streaming reply (non-settling): writing a new block always owns the Agent's attention.
    if (activeReplyRow) {
      const blockId = rowBlockKey(activeReplyRow);
      const since = activeExisting?.since ?? safeParseTimeMs(activeReplyRow.sentAt, currentNow);
      const presenceRecord: WorkingPresenceRecord = {
        actor: { kind: "agent", id: instId, name: label },
        blockId,
        verb: "writing",
        since,
      };
      agentAttentionByInstance.set(instId, {
        instanceId: instId,
        blockId,
        mode: "writing",
        descriptor: {
          actorId: instId,
          color,
          actorKind: "agent",
          label,
          verbText: "正在写",
          liveInstanceId: instId,
          ...(persistedWorkStartedAt ? { persistedWorkStartedAt } : {}),
          ...(face ? { face } : {}),
          showCaret: true,
        },
        presenceRecord,
      });
      continue;
    }

    const resolveBlockMeta = (blockId: string) => {
      const blockMeta = rowAuthorByBlockId.get(blockId);
      const resolvedLabel =
        cursorDirectory.names.get(`agent:${instId}`)
        ?? (blockMeta?.senderInstanceId === instId ? blockMeta.author : undefined)
        ?? label;
      const resolvedFace = face ?? (blockMeta?.senderInstanceId === instId ? blockMeta.face : undefined);
      return { resolvedLabel, resolvedFace };
    };

    // 2. Active working_presence targeting a rendered non-work host block in the loaded timeline.
    if (activeExisting?.blockId && renderedHostIds.has(activeExisting.blockId)) {
      const { resolvedLabel, resolvedFace } = resolveBlockMeta(activeExisting.blockId);
      const descriptor = resolveDescriptorFromWorkingRecord(activeExisting, {
        instanceId: instId,
        label: resolvedLabel,
        ...(resolvedFace ? { face: resolvedFace } : {}),
        color,
        viewerUserId,
        ...(persistedWorkStartedAt ? { persistedWorkStartedAt } : {}),
      });
      agentAttentionByInstance.set(instId, {
        instanceId: instId,
        blockId: activeExisting.blockId,
        mode: "active",
        descriptor,
        presenceRecord: activeExisting,
      });
      continue;
    }

    // 3 & 4. Folded live work onto a prose host, or single standalone-work row fallback.
    if (latestWork || (activeExisting && (!activeExisting.blockId || !renderedHostIds.has(activeExisting.blockId)))) {
      const candidateAnchorId = latestWork
        ? (latestWork.row.afterMessageId ?? latestWork.row.parentMessageId ?? latestWork.row.replyTo?.messageId)
        : undefined;
      const replyAnchor = candidateAnchorId && proseHostIds.has(candidateAnchorId)
        ? candidateAnchorId
        : undefined;
      const targetBlockId = replyAnchor ?? latestProseByAgent.get(instId);
      const persistedWork = latestWork?.persistedWork ?? liveWorkEntry?.persistedWork;
      const safeSince = persistedWork
        ? safeParseTimeMs(persistedWork.startedAt, currentNow)
        : latestWork
          ? safeParseTimeMs(latestWork.row.sentAt, currentNow)
          : (activeExisting?.since ?? currentNow);
      const latestStep = persistedWork?.steps?.[persistedWork.steps.length - 1];

      // If an active working_presence points to a committed block outside the loaded history slice
      // (and there is no local live-work row forcing a fold), keep it on the offscreen edge rail
      // without fabricating a duplicate in-doc cursor.
      if (!latestWork && activeExisting?.blockId && !allWorkRowIds.has(activeExisting.blockId)) {
        offscreenOnlyRecords.set(instId, activeExisting);
        continue;
      }

      const workDestination = targetBlockId
        ? { mode: "folded-work" as const, blockId: targetBlockId, standaloneWorkRowId: undefined }
        : latestWork
          ? { mode: "standalone-work" as const, blockId: rowBlockKey(latestWork.row), standaloneWorkRowId: latestWork.row.id }
          : undefined;
      if (workDestination) {
        if (workDestination.standaloneWorkRowId) {
          standaloneWorkRowIds.add(workDestination.standaloneWorkRowId);
        }
        const resolved = resolveFoldedLiveWorkPresence({
          instanceId: instId,
          label,
          targetBlockId: workDestination.blockId,
          since: safeSince,
          ...(activeExisting ? { existing: activeExisting } : {}),
          ...(inst?.runtimeState?.waiting ? { waiting: inst.runtimeState.waiting } : {}),
          ...(latestStep ? { latestStep } : {}),
        });
        if (!resolved.hasConcreteAction) noStaticActionAgentIds.add(instId);
        const fallbackVerbText = resolved.hasConcreteAction
          ? formatWorkingCursorAction(resolved.record, viewerUserId)
          : undefined;
        agentAttentionByInstance.set(instId, {
          instanceId: instId,
          blockId: workDestination.blockId,
          mode: workDestination.mode,
          descriptor: {
            actorId: instId,
            color,
            actorKind: "agent",
            label,
            ...(fallbackVerbText ? { verbText: fallbackVerbText } : {}),
            liveInstanceId: instId,
            ...(persistedWork?.startedAt ? { persistedWorkStartedAt: persistedWork.startedAt } : {}),
            ...(face ? { face } : {}),
            showCaret: workDestination.mode === "standalone-work"
              ? true
              : resolved.record.verb !== "reading" && resolved.record.verb !== "waiting",
          },
          presenceRecord: resolved.record,
          suppressStaticEdgeAction: !resolved.hasConcreteAction,
          ...(workDestination.standaloneWorkRowId ? { standaloneWorkRowId: workDestination.standaloneWorkRowId } : {}),
        });
        continue;
      }
    }

    // 5. Settling reply (ONLY when the Agent has no active work, no active presence, and no newer reply).
    if (settlingReplyRow) {
      const blockId = rowBlockKey(settlingReplyRow);
      const since = existingRecord?.since ?? safeParseTimeMs(settlingReplyRow.sentAt, currentNow);
      agentAttentionByInstance.set(instId, {
        instanceId: instId,
        blockId,
        mode: "settling",
        descriptor: {
          actorId: instId,
          color,
          actorKind: "agent",
          label,
          verbText: "正在写",
          liveInstanceId: instId,
          ...(face ? { face } : {}),
          showCaret: true,
        },
        presenceRecord: {
          actor: { kind: "agent", id: instId, name: label },
          blockId,
          verb: "writing",
          since,
        },
      });
      continue;
    }

    // 6. Resting idle working_presence anchored on a rendered host block.
    if (existingRecord && !isActiveWorkingPresenceVerb(existingRecord.verb) && existingRecord.blockId && renderedHostIds.has(existingRecord.blockId)) {
      const { resolvedLabel, resolvedFace } = resolveBlockMeta(existingRecord.blockId);
      agentAttentionByInstance.set(instId, {
        instanceId: instId,
        blockId: existingRecord.blockId,
        mode: "resting",
        descriptor: {
          actorId: instId,
          color,
          actorKind: "agent",
          label: resolvedLabel,
          verbText: "",
          ...(resolvedFace ? { face: resolvedFace } : {}),
          showCaret: false,
        },
        presenceRecord: existingRecord,
      });
      continue;
    }

    // 7. Parked online non-resting Agent resting on its latest committed prose block.
    if (onlineNonRestingById.has(instId)) {
      const parkedBlockId = latestCommittedProseByAgent.get(instId);
      if (parkedBlockId) {
        const blockMeta = rowAuthorByBlockId.get(parkedBlockId);
        const resolvedLabel = cursorDirectory.names.get(`agent:${instId}`) ?? blockMeta?.author ?? label;
        const resolvedFace = face ?? blockMeta?.face;
        agentAttentionByInstance.set(instId, {
          instanceId: instId,
          blockId: parkedBlockId,
          mode: "parked",
          descriptor: {
            actorId: instId,
            color,
            actorKind: "agent",
            label: resolvedLabel,
            ...(resolvedFace ? { face: resolvedFace } : {}),
            showCaret: false,
          },
        });
      }
    }
  }

  // Group resolved single-attention slots by blockId. Because `agentAttentionByInstance`
  // is keyed by `instanceId`, every Agent Instance appears in AT MOST ONE block bucket.
  const agentCursorsByBlock = new Map<string, ResolvedAgentAttention[]>();
  const effectiveWorkingCursors: WorkingPresenceRecord[] = [...humanWorkingCursors];
  for (const slot of agentAttentionByInstance.values()) {
    const list = agentCursorsByBlock.get(slot.blockId);
    if (list) list.push(slot);
    else agentCursorsByBlock.set(slot.blockId, [slot]);
    if (slot.presenceRecord) effectiveWorkingCursors.push(slot.presenceRecord);
  }
  for (const record of offscreenOnlyRecords.values()) {
    effectiveWorkingCursors.push(record);
  }

  // Keep every non-work row plus AT MOST ONE standalone-work row per Agent that lacked a prose host.
  const visibleRows: TimelineItem[] = [];
  for (const row of foldedRows) {
    if (allWorkRowIds.has(row.id) && !standaloneWorkRowIds.has(row.id)) continue;
    visibleRows.push(row);
  }

  return {
    visibleRows,
    agentAttentionByInstance,
    agentCursorsByBlock,
    effectiveWorkingCursors,
    liveWorkByInstanceId,
    persistedWorkStartedAtByInstance,
    noStaticActionAgentIds,
    standaloneWorkRowIds,
  };
}

export interface BlockCursorAssignment {
  readonly hasWorkingCursor: boolean;
  readonly primaryWorkingCursor?: InlineRowCursorDescriptor;
  readonly extraActiveCursors?: readonly InlineRowCursorDescriptor[];
  readonly parkedCursors?: readonly InlineRowCursorDescriptor[];
  readonly readingAgentRecord?: WorkingPresenceRecord;
  readonly standaloneWorkSlot?: ResolvedAgentAttention;
  readonly humanBlockRecords?: readonly WorkingPresenceRecord[];
}

function cursorPriority(slot: ResolvedAgentAttention, viewerUserId: string): number {
  const rec = slot.presenceRecord;
  if (rec && isWorkingCursorWaitingOnViewer(rec, viewerUserId)) return 6;
  if (slot.mode === "writing") return 5;
  if (rec?.verb === "editing") return 4;
  if (rec?.verb === "writing" || slot.mode === "settling") return 3;
  if (slot.descriptor.showCaret) return 2;
  if (slot.mode === "active" || slot.mode === "folded-work" || slot.mode === "standalone-work") return 1;
  return 0;
}

/**
 * Combines a block's canonical Agent attention slots (`<= 1` per instance channel-wide)
 * and remote Human `working_presence` records into the exact row props `MessageRow` renders.
 */
export function resolveBlockCursorAssignment(params: {
  readonly row: TimelineItem;
  readonly agentSlots?: readonly ResolvedAgentAttention[];
  readonly humanRecords?: readonly WorkingPresenceRecord[];
  readonly viewerUserId: string;
  readonly workingCursorColors: ReadonlyMap<string, string>;
  readonly cursorDirectory: ChannelAttentionDirectory;
}): BlockCursorAssignment {
  const { row, agentSlots, humanRecords, viewerUserId, workingCursorColors, cursorDirectory } = params;

  const standaloneWorkSlot = agentSlots?.find(
    (slot) => slot.mode === "standalone-work" && slot.standaloneWorkRowId === row.id,
  );
  const inlineAgentSlots = (agentSlots ?? []).filter((slot) => slot.mode !== "standalone-work");
  const filteredHumans = (humanRecords ?? []).filter(
    (record) => record.actor.kind === "user" && record.actor.id !== viewerUserId,
  );

  const activeAgentSlots = inlineAgentSlots
    .filter((slot) => slot.mode !== "resting" && slot.mode !== "parked")
    .sort((a, b) => cursorPriority(b, viewerUserId) - cursorPriority(a, viewerUserId));
  const passiveAgentSlots = inlineAgentSlots.filter((slot) => slot.mode === "resting" || slot.mode === "parked");

  const humanPresentation = filteredHumans.length > 0
    ? workingCursorBlockPresentation(filteredHumans, viewerUserId, {
        actorColors: workingCursorColors,
        resolveActorName: (record) => cursorDirectory.names.get(`user:${record.actor.id}`),
      })
    : null;
  const humanPrimaryDescriptor: InlineRowCursorDescriptor | undefined = humanPresentation
    ? {
        actorId: humanPresentation.actorId,
        color: humanPresentation.color,
        actorKind: "user",
        label: humanPresentation.actorName,
        verbText: humanPresentation.verbText,
        face: cursorDirectory.faces.get(`user:${humanPresentation.actorId}`),
        showCaret: humanPresentation.showCaret,
        ...(typeof humanPresentation.selectionStart === "number" && typeof humanPresentation.selectionEnd === "number"
          ? { selectionStart: humanPresentation.selectionStart, selectionEnd: humanPresentation.selectionEnd }
          : {}),
      }
    : undefined;

  // Choose one primary inline cursor (active Agent or remote Human, then resting Agent),
  // and place every other distinct collaborator on this block into extraActive / parked.
  const activeDescriptors: InlineRowCursorDescriptor[] = activeAgentSlots.map((slot) => slot.descriptor);
  if (humanPrimaryDescriptor) {
    // Active human editing/writing takes priority ahead of passive reading/thinking agents,
    // while waitingOnViewer and actively writing agents stay first.
    const humanTakesLead = activeAgentSlots.length === 0
      || (humanPrimaryDescriptor.showCaret && cursorPriority(activeAgentSlots[0]!, viewerUserId) < 2);
    if (humanTakesLead) activeDescriptors.unshift(humanPrimaryDescriptor);
    else activeDescriptors.push(humanPrimaryDescriptor);
  }

  let primaryWorkingCursor: InlineRowCursorDescriptor | undefined;
  let extraActiveCursors: InlineRowCursorDescriptor[] = [];
  const parkedCursors: InlineRowCursorDescriptor[] = [];

  if (activeDescriptors.length > 0) {
    primaryWorkingCursor = activeDescriptors[0];
    extraActiveCursors = activeDescriptors.slice(1);
    for (const slot of passiveAgentSlots) parkedCursors.push(slot.descriptor);
  } else if (passiveAgentSlots.length > 0) {
    const restingSlot = passiveAgentSlots.find((slot) => slot.mode === "resting");
    if (restingSlot) {
      primaryWorkingCursor = restingSlot.descriptor;
      for (const slot of passiveAgentSlots) {
        if (slot !== restingSlot) parkedCursors.push(slot.descriptor);
      }
    } else {
      for (const slot of passiveAgentSlots) parkedCursors.push(slot.descriptor);
    }
  }

  const readingAgentRecord = activeAgentSlots.find(
    (slot) => slot.presenceRecord?.verb === "reading",
  )?.presenceRecord;

  const hasWorkingCursor = Boolean(
    standaloneWorkSlot
    || activeAgentSlots.length > 0
    || filteredHumans.length > 0,
  );

  return {
    hasWorkingCursor,
    ...(primaryWorkingCursor ? { primaryWorkingCursor } : {}),
    ...(extraActiveCursors.length > 0 ? { extraActiveCursors } : {}),
    ...(parkedCursors.length > 0 ? { parkedCursors } : {}),
    ...(readingAgentRecord ? { readingAgentRecord } : {}),
    ...(standaloneWorkSlot ? { standaloneWorkSlot } : {}),
    ...(filteredHumans.length > 0 ? { humanBlockRecords: filteredHumans } : {}),
  };
}
