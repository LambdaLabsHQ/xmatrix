/**
 * Pure functional state model for Fresh Ink (新墨迹), inline before/after diffs,
 * single-column Ripple Receipts (轻波纹回执), and touch swipe-to-comment geometry.
 */

import { normalizeUserActorId } from "./coedit-inline-trace";

export interface FreshInkMessageSnapshot {
  readonly id: string;
  readonly messageId?: string;
  readonly sequence?: number;
  readonly body: string;
  readonly previousBody?: string;
  readonly entityVersion?: number;
  readonly recalled?: boolean;
  readonly senderKind?: "agent" | "app" | "user" | "system";
  readonly senderId?: string;
  readonly author?: string;
  readonly editedAt?: string;
  readonly editedBy?: {
    readonly kind?: string;
    readonly userId?: string;
    readonly identityId?: string;
    readonly instanceId?: string;
    readonly label?: string;
    readonly agentName?: string;
  };
  readonly sourceExecutionId?: string;
}

export interface FreshInkEntry {
  readonly blockId: string;
  readonly sequence?: number;
  readonly previousBody: string;
  readonly currentBody: string;
  readonly entityVersion?: number;
  readonly actorLabel: string;
  readonly sourceExecutionId?: string;
  readonly updatedAt: number;
  readonly kind: "edited" | "added";
}

export interface FreshInkDiffLine {
  readonly kind: "removed" | "added";
  readonly text: string;
}

export interface RippleReceiptItem {
  readonly blockId: string;
  readonly sequence?: number;
  readonly label: string;
  readonly kind: "edited" | "added";
  readonly entityVersion?: number;
}

export interface RippleReceiptSummary {
  readonly waveKey: string;
  readonly actorLabel: string;
  readonly items: readonly RippleReceiptItem[];
  readonly undoableBlockIds: readonly string[];
}

const RIPPLE_WAVE_WINDOW_MS = 20_000;
const MAX_FRESH_INK_ENTRIES = 32;
const MAX_DIFF_LINES = 24;

function isSelfAuthoredChange(
  message: FreshInkMessageSnapshot,
  viewerUserId: string | undefined,
  isEdit: boolean,
): boolean {
  const viewer = normalizeUserActorId(viewerUserId);
  if (!viewer) return false;
  if (isEdit && message.editedBy) {
    if (message.editedBy.kind !== "user") return false;
    const editorId = normalizeUserActorId(message.editedBy.userId || message.editedBy.identityId);
    return Boolean(editorId && editorId === viewer);
  }
  if (message.senderKind !== "user") return false;
  return normalizeUserActorId(message.senderId) === viewer;
}

function resolveChangeActorLabel(message: FreshInkMessageSnapshot, isEdit: boolean): string {
  if (isEdit && message.editedBy) {
    const editedLabel = (message.editedBy.label || message.editedBy.agentName || "").trim();
    if (editedLabel) return editedLabel;
  }
  const author = (message.author ?? "").trim();
  return author || (message.senderKind === "agent" ? "Agent" : "Collaborator");
}

function isTrackableBlock(message: FreshInkMessageSnapshot): boolean {
  if (message.recalled) return false;
  const blockId = (message.messageId ?? message.id).trim();
  if (!blockId || blockId.startsWith("xmatrix-summon:")) return false;
  if (message.senderKind === "system" || message.senderKind === "app") return false;
  return message.body.trim().length > 0;
}

/**
 * Purely reconciles live message snapshots into the active Fresh Ink map.
 * - Initial channel load seeds `baselineBodies` without flagging historical blocks.
 * - Subsequent edits or additions from Agents / other collaborators record Fresh Ink
 *   while preserving the earliest unseen `previousBody` across consecutive updates.
 * - Edits made by the current human viewer clear stale Fresh Ink on that block.
 */
export function reconcileFreshInkState(input: {
  readonly previousEntries: ReadonlyMap<string, FreshInkEntry>;
  readonly previousBodies: ReadonlyMap<string, { readonly body: string; readonly entityVersion?: number }>;
  readonly messages: readonly FreshInkMessageSnapshot[];
  readonly viewerUserId?: string;
  readonly nowMs: number;
  readonly initialized: boolean;
}): {
  readonly entries: Map<string, FreshInkEntry>;
  readonly bodies: Map<string, { readonly body: string; readonly entityVersion?: number }>;
} {
  const nextBodies = new Map<string, { readonly body: string; readonly entityVersion?: number }>();
  const nextEntries = new Map<string, FreshInkEntry>(input.previousEntries);

  for (const message of input.messages) {
    const blockId = (message.messageId ?? message.id).trim();
    if (!blockId) continue;
    nextBodies.set(blockId, { body: message.body, entityVersion: message.entityVersion });

    if (!input.initialized || !isTrackableBlock(message)) {
      if (message.recalled) nextEntries.delete(blockId);
      continue;
    }

    const prior = input.previousBodies.get(blockId);
    if (!prior) {
      // Newly appeared block while the channel is already open.
      if (!isSelfAuthoredChange(message, input.viewerUserId, false)) {
        nextEntries.set(blockId, {
          blockId,
          sequence: message.sequence,
          previousBody: "",
          currentBody: message.body,
          entityVersion: message.entityVersion,
          actorLabel: resolveChangeActorLabel(message, false),
          sourceExecutionId: message.sourceExecutionId,
          updatedAt: input.nowMs,
          kind: "added",
        });
      }
      continue;
    }

    if (prior.body !== message.body) {
      if (isSelfAuthoredChange(message, input.viewerUserId, true)) {
        nextEntries.delete(blockId);
        continue;
      }
      const existing = nextEntries.get(blockId);
      const baseline = existing
        ? existing.previousBody
        : (typeof message.previousBody === "string" && message.previousBody !== message.body
          ? message.previousBody
          : prior.body);
      if (baseline === message.body) {
        nextEntries.delete(blockId);
        continue;
      }
      nextEntries.set(blockId, {
        blockId,
        sequence: message.sequence,
        previousBody: baseline,
        currentBody: message.body,
        entityVersion: message.entityVersion,
        actorLabel: resolveChangeActorLabel(message, true),
        sourceExecutionId: message.sourceExecutionId ?? existing?.sourceExecutionId,
        updatedAt: input.nowMs,
        kind: existing?.kind === "added" ? "added" : "edited",
      });
    }
  }

  // Bound total entries to keep memory and rendering strictly O(1).
  if (nextEntries.size > MAX_FRESH_INK_ENTRIES) {
    const sorted = [...nextEntries.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    nextEntries.clear();
    for (const entry of sorted.slice(0, MAX_FRESH_INK_ENTRIES)) {
      nextEntries.set(entry.blockId, entry);
    }
  }

  return { entries: nextEntries, bodies: nextBodies };
}

/**
 * Projects active Fresh Ink entries into a single-column Ripple Receipt pill
 * covering the most recent reactive propagation wave (same execution or within
 * `RIPPLE_WAVE_WINDOW_MS`). Prioritizes edited blocks so readers immediately see
 * downstream refreshes before tail additions.
 */
export function buildRippleReceipt(
  entries: ReadonlyMap<string, FreshInkEntry>,
): RippleReceiptSummary | null {
  if (entries.size === 0) return null;
  const all = [...entries.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  const newest = all[0]!;

  const wave = all.filter((entry) => {
    if (newest.sourceExecutionId && entry.sourceExecutionId) {
      return entry.sourceExecutionId === newest.sourceExecutionId;
    }
    return newest.updatedAt - entry.updatedAt <= RIPPLE_WAVE_WINDOW_MS;
  });

  // Sort wave in top-to-bottom document reading order by sequence (unknowns last).
  wave.sort((a, b) => {
    const seqA = a.sequence ?? Number.MAX_SAFE_INTEGER;
    const seqB = b.sequence ?? Number.MAX_SAFE_INTEGER;
    if (seqA !== seqB) return seqA - seqB;
    return a.updatedAt - b.updatedAt;
  });

  const items: RippleReceiptItem[] = wave.map((entry) => ({
    blockId: entry.blockId,
    sequence: entry.sequence,
    label: entry.sequence ? `#${entry.sequence}` : entry.kind === "edited" ? "已改块" : "新块",
    kind: entry.kind,
    entityVersion: entry.entityVersion,
  }));
  const undoableBlockIds = wave
    .filter((entry) => entry.kind === "edited")
    .map((entry) => entry.blockId);

  return {
    waveKey: `${newest.sourceExecutionId ?? "wave"}:${wave.map((e) => `${e.blockId}@${e.entityVersion ?? 0}`).join(",")}`,
    actorLabel: newest.actorLabel,
    items,
    undoableBlockIds,
  };
}

/**
 * Extracts compact changed lines between `previousBody` and `currentBody` for
 * the inline tap-to-diff panel, sharing the editorial visual grammar of Memory diffs.
 */
export function extractFreshInkDiffLines(
  previousBody: string,
  currentBody: string,
): FreshInkDiffLine[] {
  const prevLines = previousBody.split(/\r?\n/u).map((l) => l.trim()).filter(Boolean);
  const currLines = currentBody.split(/\r?\n/u).map((l) => l.trim()).filter(Boolean);
  if (prevLines.length === 0) {
    return currLines.slice(0, MAX_DIFF_LINES).map((text) => ({ kind: "added", text }));
  }

  const prevCounts = new Map<string, number>();
  for (const line of prevLines) prevCounts.set(line, (prevCounts.get(line) ?? 0) + 1);
  const currCounts = new Map<string, number>();
  for (const line of currLines) currCounts.set(line, (currCounts.get(line) ?? 0) + 1);

  const out: FreshInkDiffLine[] = [];
  const consumedPrev = new Map<string, number>();
  for (const line of prevLines) {
    const matched = currCounts.get(line) ?? 0;
    const seen = consumedPrev.get(line) ?? 0;
    if (seen < matched) {
      consumedPrev.set(line, seen + 1);
    } else {
      out.push({ kind: "removed", text: line });
      if (out.length >= MAX_DIFF_LINES) return out;
    }
  }
  const consumedCurr = new Map<string, number>();
  for (const line of currLines) {
    const matched = prevCounts.get(line) ?? 0;
    const seen = consumedCurr.get(line) ?? 0;
    if (seen < matched) {
      consumedCurr.set(line, seen + 1);
    } else {
      out.push({ kind: "added", text: line });
      if (out.length >= MAX_DIFF_LINES) return out;
    }
  }
  return out;
}

export const SWIPE_COMMENT_THRESHOLD_PX = 56;
export const SWIPE_COMMENT_MAX_PREVIEW_PX = 72;

/**
 * Pure horizontal swipe-right classifier for mobile touch gestures on a block.
 * Guards against vertical scroll so normal scrolling never triggers a comment card.
 */
export function evaluateSwipeCommentGesture(
  dx: number,
  dy: number,
): { readonly active: boolean; readonly offsetPx: number; readonly triggered: boolean } {
  if (dx <= 12) return { active: false, offsetPx: 0, triggered: false };
  if (Math.abs(dx) <= Math.abs(dy) * 1.5) {
    return { active: false, offsetPx: 0, triggered: false };
  }
  const offsetPx = Math.min(SWIPE_COMMENT_MAX_PREVIEW_PX, Math.round(dx * 0.65));
  return {
    active: true,
    offsetPx,
    triggered: dx >= SWIPE_COMMENT_THRESHOLD_PX,
  };
}
