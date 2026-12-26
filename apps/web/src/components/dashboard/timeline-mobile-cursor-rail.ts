import type { FaceOf, LiveBlockDraftRecord, WorkingPresenceRecord } from "@xmatrix/protocol";
import type { CursorDirectoryLike, PlacedAgentCursor, PlacedCommentCursor } from "./channel-attention-projection";
import type { MeasuredMobileCaretPosition, MobileCursorRailItem } from "./mobile-cursor-rail";
import {
  formatWorkingCursorAction,
  isWorkingCursorWaitingOnViewer,
  resolveWorkingCursorColor,
  type OffscreenActivityItem,
} from "./working-cursor-state";

export interface TimelineMobileCaretSignatureInput {
  readonly enabled: boolean;
  readonly agentCursorsByBlock: ReadonlyMap<string, readonly PlacedAgentCursor[]>;
  readonly tailAgentCursors: readonly PlacedAgentCursor[];
  readonly commentCursorsByThread: ReadonlyMap<string, readonly PlacedCommentCursor[]>;
  readonly humanCursorsByBlock: ReadonlyMap<string, readonly WorkingPresenceRecord[]>;
  readonly liveBlockDrafts: readonly LiveBlockDraftRecord[];
}

export function buildTimelineMobileCaretSignature(input: TimelineMobileCaretSignatureInput): string {
  if (!input.enabled) return "";
  const parts: string[] = [];
  for (const [blockId, list] of input.agentCursorsByBlock) {
    for (const entry of list) parts.push(`${blockId}:${entry.instanceId}:${entry.resting ? "0" : "1"}`);
  }
  for (const entry of input.tailAgentCursors) parts.push(`tail:${entry.instanceId}:${entry.resting ? "0" : "1"}`);
  for (const [threadId, list] of input.commentCursorsByThread) {
    for (const entry of list) parts.push(`c:${threadId}:${entry.actorKind}:${entry.actorId}:${entry.resting ? "0" : "1"}`);
  }
  for (const [blockId, list] of input.humanCursorsByBlock) {
    for (const rec of list) parts.push(`h:${blockId}:${rec.actor.id}`);
  }
  for (const draft of input.liveBlockDrafts) {
    parts.push(`d:${draft.mode}:${draft.draftId}:${draft.actor.id}`);
  }
  return parts.join("|");
}

export interface TimelineMobileCursorRailInput extends TimelineMobileCaretSignatureInput {
  readonly viewerUserId?: string | null;
  readonly locale?: "en" | "zh";
  readonly aboveOffscreenItems: readonly OffscreenActivityItem[];
  readonly belowOffscreenItems: readonly OffscreenActivityItem[];
  readonly mobileCaretPositions: ReadonlyMap<string, MeasuredMobileCaretPosition>;
  readonly workingCursorColors: ReadonlyMap<string, string>;
  readonly cursorDirectory: CursorDirectoryLike;
  readonly localCrdtUserColor: string;
  readonly resolveOffscreenActor: (actor: WorkingPresenceRecord["actor"]) => { readonly name: string; readonly face: FaceOf };
  readonly resolveRemoteDraftPresentation: (draft: LiveBlockDraftRecord) => {
    readonly label: string;
    readonly face: FaceOf;
    readonly color: string;
  };
}

/**
 * Projects all active, parked, offscreen, comment, draft, and multi-device Yjs
 * collaborative cursors in a Flow Channel onto the mobile fixed-X right-edge avatar rail.
 */
export function buildTimelineMobileCursorRailItems(
  input: TimelineMobileCursorRailInput,
): readonly MobileCursorRailItem[] {
  if (!input.enabled) return [];
  const {
    viewerUserId,
    locale = "zh",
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
  } = input;

  const byKey = new Map<string, MobileCursorRailItem>();

  // 1. Seed offscreen active cursors (may be virtualized out of the DOM).
  const seedOffscreen = (
    list: readonly OffscreenActivityItem[],
    direction: "above" | "below",
    targetY: number,
  ) => {
    for (const item of list) {
      if (item.actorKind === "user" && item.actorId === viewerUserId) continue;
      byKey.set(item.actorKey, {
        actorKey: item.actorKey,
        actorKind: item.actorKind,
        actorId: item.actorId,
        name: item.name,
        face: item.face,
        color: item.color,
        active: item.active,
        waitingOnViewer: item.waitingOnViewer,
        statusText: item.action,
        blockId: item.blockId,
        direction,
        targetY,
        priority: item.waitingOnViewer ? 5 : item.active ? 4 : 2,
      });
    }
  };
  seedOffscreen(aboveOffscreenItems, "above", 0);
  seedOffscreen(belowOffscreenItems, "below", 99_999);

  // 2. Place every mounted Agent cursor (active or parked) at its measured caret Y.
  const upsertPlacedAgent = (placed: {
    readonly instanceId: string;
    readonly blockId?: string;
    readonly descriptor: {
      readonly color: string;
      readonly label: string;
      readonly verbText: string;
      readonly face?: FaceOf;
    };
    readonly record: WorkingPresenceRecord;
    readonly resting: boolean;
  }) => {
    const actorKey = `agent:${placed.instanceId}`;
    const measured = mobileCaretPositions.get(actorKey);
    if (!measured) return;
    if (measured.inlined) {
      byKey.delete(actorKey);
      return;
    }
    const waitingOnViewer = isWorkingCursorWaitingOnViewer(placed.record, viewerUserId);
    const active = !placed.resting;
    const fallbackFace: FaceOf = placed.descriptor.face ?? resolveOffscreenActor({
      kind: "agent",
      id: placed.instanceId,
      name: placed.descriptor.label,
    }).face;
    byKey.set(actorKey, {
      actorKey,
      actorKind: "agent",
      actorId: placed.instanceId,
      name: placed.descriptor.label,
      face: fallbackFace,
      color: placed.descriptor.color,
      active,
      waitingOnViewer,
      statusText: placed.descriptor.verbText || formatWorkingCursorAction(placed.record, viewerUserId, locale),
      blockId: placed.blockId ?? placed.record.blockId,
      direction: measured.direction,
      targetY: measured.targetY,
      priority: waitingOnViewer ? 5 : active ? 4 : 1,
    });
  };

  for (const list of agentCursorsByBlock.values()) {
    for (const entry of list) upsertPlacedAgent(entry);
  }
  for (const entry of tailAgentCursors) upsertPlacedAgent(entry);
  for (const list of commentCursorsByThread.values()) {
    for (const entry of list) {
      if (entry.actorKind === "agent") {
        upsertPlacedAgent({
          instanceId: entry.actorId,
          blockId: entry.entryId ?? entry.threadId,
          descriptor: entry.descriptor,
          record: entry.record,
          resting: entry.resting,
        });
        continue;
      }
      if (entry.actorId === viewerUserId) continue;
      const actorKey = `user:${entry.actorId}`;
      const measured = mobileCaretPositions.get(actorKey);
      if (!measured) continue;
      if (measured.inlined) {
        byKey.delete(actorKey);
        continue;
      }
      const active = !entry.resting;
      byKey.set(actorKey, {
        actorKey,
        actorKind: "user",
        actorId: entry.actorId,
        name: entry.descriptor.label,
        face: entry.descriptor.face ?? resolveOffscreenActor(entry.record.actor).face,
        color: entry.descriptor.color,
        active,
        statusText: entry.descriptor.verbText || formatWorkingCursorAction(entry.record, viewerUserId, locale),
        blockId: entry.entryId ?? entry.threadId,
        direction: measured.direction,
        targetY: measured.targetY,
        priority: active ? 3 : 1,
      });
    }
  }

  // 3. Place mounted remote Human cursors at their measured caret Y.
  for (const list of humanCursorsByBlock.values()) {
    for (const rec of list) {
      if (rec.actor.id === viewerUserId) continue;
      const actorKey = `user:${rec.actor.id}`;
      const measured = mobileCaretPositions.get(actorKey);
      if (!measured) continue;
      if (measured.inlined) {
        byKey.delete(actorKey);
        continue;
      }
      const resolved = resolveOffscreenActor(rec.actor);
      const color = workingCursorColors.get(actorKey) ?? resolveWorkingCursorColor(rec.actor);
      const active = rec.verb !== "idle";
      byKey.set(actorKey, {
        actorKey,
        actorKind: "user",
        actorId: rec.actor.id,
        name: resolved.name,
        face: resolved.face,
        color,
        active,
        statusText: formatWorkingCursorAction(rec, viewerUserId, locale),
        blockId: rec.blockId,
        direction: measured.direction,
        targetY: measured.targetY,
        priority: active ? 3 : 1,
      });
    }
  }

  // 4. Place remote human live insert/edit drafts (may not yet appear in `humanCursorsByBlock`).
  for (const draft of liveBlockDrafts) {
    if (draft.actor.id === viewerUserId) continue;
    const actorKey = `user:${draft.actor.id}`;
    const measured = mobileCaretPositions.get(actorKey);
    if (!measured) continue;
    if (measured.inlined) {
      byKey.delete(actorKey);
      continue;
    }
    const presented = resolveRemoteDraftPresentation(draft);
    byKey.set(actorKey, {
      actorKey,
      actorKind: "user",
      actorId: draft.actor.id,
      name: presented.label,
      face: presented.face,
      color: presented.color,
      active: true,
      statusText: locale === "en"
        ? (draft.mode === "edit" ? "Editing" : "Writing")
        : (draft.mode === "edit" ? "正在改" : "正在写"),
      blockId: draft.blockId ?? draft.afterBlockId ?? draft.underBlockId ?? draft.draftId,
      direction: measured.direction,
      targetY: measured.targetY,
      priority: 3,
    });
  }

  // 5. Same-account multi-device Yjs co-editing carets mounted in DOM.
  if (viewerUserId) {
    const selfKey = `user:${viewerUserId}`;
    const selfMeasured = mobileCaretPositions.get(selfKey);
    if (selfMeasured && !selfMeasured.inlined && !byKey.has(selfKey)) {
      const selfName = cursorDirectory.names.get(selfKey) ?? "You";
      const selfFace: FaceOf = cursorDirectory.faces.get(selfKey) ?? { kind: "user", id: viewerUserId, name: selfName };
      byKey.set(selfKey, {
        actorKey: selfKey,
        actorKind: "user",
        actorId: viewerUserId,
        name: selfName,
        face: selfFace,
        color: localCrdtUserColor,
        active: true,
        statusText: locale === "en" ? "Editing" : "正在改",
        direction: selfMeasured.direction,
        targetY: selfMeasured.targetY,
        priority: 3,
      });
    }
  }

  return Array.from(byKey.values());
}
