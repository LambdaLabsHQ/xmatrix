/**
 * Pure functional server-authoritative state model for Fresh Ink (新墨迹),
 * inline before/after diffs, single-column Ripple Receipts (轻波纹回执),
 * and touch swipe-to-comment geometry.
 *
 * All Fresh Ink visibility is derived strictly from server-authoritative block
 * coordinates (`sequence`, `sentAt`, `editedAt`) and the user's server-synced
 * `ChannelFreshInkReadState` (`seenAt`, `readAt`, `seenBlocks`) + `readSequence`
 * from `data.delivery_cursors` — never from client-local memory diffs or client
 * wall-clock `Date.now()`.
 */

import {
  parseFreshInkIsoMs,
  type ChannelFreshInkReadState,
} from "@xmatrix/protocol";
import {
  normalizeUserActorId,
  type ChannelBlockRevisionsPayload,
} from "./coedit-inline-trace";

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
  readonly sentAt?: string;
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
  /** Authoritative server epoch ms (`editedAt` for edits, `sentAt` for additions). */
  readonly updatedAt: number;
  /** Canonical server ISO UTC timestamp sent back to Hub when marked seen. */
  readonly changeAtIso: string;
  /** Viewer's server `seenAt` ISO watermark used when lazily resolving `/revisions` diff baseline. */
  readonly seenAtIso?: string;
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
  /** Newest server ISO UTC timestamp covered by this receipt (persisted on dismiss). */
  readonly latestChangeAtIso: string;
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
 * Purely projects unseen Fresh Ink entries from server-authoritative message
 * snapshots and the viewer's multi-device `ChannelFreshInkReadState` + `readSequence`.
 *
 * Guarantees:
 * - Without a server read baseline (first-ever visit or not yet hydrated), returns
 *   empty instead of guessing from client cache or pagination deltas.
 * - Immune to cache-to-server catch-up, scroll-up pagination, page reloads, and
 *   client clock skew.
 * - Newly created blocks that were edited during their turn and subsequently read
 *   on screen (`sequence <= readSequence`, `sentAt > seenAt`, `editedAt <= readAt`)
 *   are treated as read across all devices, while older blocks edited in place
 *   (`sentAt <= seenAt`, `editedAt > seenAt`) stay highlighted until explicitly
 *   marked seen or dismissed.
 */
export function projectFreshInkState(input: {
  readonly messages: readonly FreshInkMessageSnapshot[];
  readonly readState: ChannelFreshInkReadState | undefined;
  readonly readSequence: number | undefined;
  readonly viewerUserId?: string;
  readonly livePreviousBodies?: ReadonlyMap<string, string>;
}): Map<string, FreshInkEntry> {
  const entries = new Map<string, FreshInkEntry>();
  if (!input.readState) return entries;

  const seenAtMs = parseFreshInkIsoMs(input.readState.seenAt) ?? parseFreshInkIsoMs(input.readState.readAt);
  if (seenAtMs === null) return entries;
  const readAtMs = parseFreshInkIsoMs(input.readState.readAt) ?? seenAtMs;
  const seenBlocks = input.readState.seenBlocks;
  const hasReadSequence = typeof input.readSequence === "number" &&
    Number.isFinite(input.readSequence) &&
    input.readSequence > 0;

  for (const message of input.messages) {
    if (!isTrackableBlock(message)) continue;
    const blockId = (message.messageId ?? message.id).trim();
    if (!blockId) continue;

    const blockSeenMs = seenBlocks ? parseFreshInkIsoMs(seenBlocks[blockId]) : null;
    const effectiveSeenMs = blockSeenMs !== null ? Math.max(seenAtMs, blockSeenMs) : seenAtMs;
    const sentMs = parseFreshInkIsoMs(message.sentAt);
    const editedMs = parseFreshInkIsoMs(message.editedAt);

    if (editedMs !== null) {
      const alreadyReadNewBlockEdit = hasReadSequence &&
        typeof message.sequence === "number" &&
        message.sequence <= input.readSequence! &&
        sentMs !== null &&
        sentMs > seenAtMs &&
        editedMs <= readAtMs;

      if (!alreadyReadNewBlockEdit && editedMs > effectiveSeenMs) {
        if (!isSelfAuthoredChange(message, input.viewerUserId, true)) {
          const livePrev = input.livePreviousBodies?.get(blockId);
          const previousBody = typeof livePrev === "string" && livePrev !== message.body
            ? livePrev
            : typeof message.previousBody === "string" && message.previousBody !== message.body
              ? message.previousBody
              : "";
          entries.set(blockId, {
            blockId,
            sequence: message.sequence,
            previousBody,
            currentBody: message.body,
            entityVersion: message.entityVersion,
            actorLabel: resolveChangeActorLabel(message, true),
            sourceExecutionId: message.sourceExecutionId,
            updatedAt: editedMs,
            changeAtIso: new Date(editedMs).toISOString(),
            seenAtIso: new Date(seenAtMs).toISOString(),
            kind: "edited",
          });
        }
        continue;
      }
    }

    if (
      hasReadSequence &&
      typeof message.sequence === "number" &&
      message.sequence > input.readSequence! &&
      sentMs !== null &&
      sentMs > effectiveSeenMs &&
      !isSelfAuthoredChange(message, input.viewerUserId, false)
    ) {
      entries.set(blockId, {
        blockId,
        sequence: message.sequence,
        previousBody: "",
        currentBody: message.body,
        entityVersion: message.entityVersion,
        actorLabel: resolveChangeActorLabel(message, false),
        sourceExecutionId: message.sourceExecutionId,
        updatedAt: sentMs,
        changeAtIso: new Date(sentMs).toISOString(),
        kind: "added",
      });
    }
  }

  if (entries.size > MAX_FRESH_INK_ENTRIES) {
    const sorted = [...entries.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    entries.clear();
    for (const entry of sorted.slice(0, MAX_FRESH_INK_ENTRIES)) {
      entries.set(entry.blockId, entry);
    }
  }

  return entries;
}

/**
 * Projects active Fresh Ink entries into a single-column Ripple Receipt pill.
 * - `items` covers every active unseen Fresh Ink entry in top-to-bottom document
 *   order so stepping (`1/N ↓`) reaches every update and dismissing (`×`)
 *   persists `latestChangeAtIso` across all devices.
 * - `undoableBlockIds` is scoped to edited blocks in the newest propagation wave
 *   (same `sourceExecutionId` or within `RIPPLE_WAVE_WINDOW_MS`) so 1-click Undo
 *   only reverts the latest reactive wave.
 */
export function buildRippleReceipt(
  entries: ReadonlyMap<string, FreshInkEntry>,
): RippleReceiptSummary | null {
  if (entries.size === 0) return null;
  const byRecency = [...entries.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  const newest = byRecency[0]!;

  const ordered = [...entries.values()].sort((a, b) => {
    const seqA = a.sequence ?? Number.MAX_SAFE_INTEGER;
    const seqB = b.sequence ?? Number.MAX_SAFE_INTEGER;
    if (seqA !== seqB) return seqA - seqB;
    return a.updatedAt - b.updatedAt;
  });

  const items: RippleReceiptItem[] = ordered.map((entry) => ({
    blockId: entry.blockId,
    sequence: entry.sequence,
    label: entry.sequence ? `#${entry.sequence}` : entry.kind === "edited" ? "已改块" : "新块",
    kind: entry.kind,
    entityVersion: entry.entityVersion,
  }));

  const editedByRecency = byRecency.filter((entry) => entry.kind === "edited");
  const newestEdited = editedByRecency[0];
  const undoableWave = newestEdited
    ? editedByRecency
        .filter((entry) => {
          if (newestEdited.sourceExecutionId && entry.sourceExecutionId) {
            return entry.sourceExecutionId === newestEdited.sourceExecutionId;
          }
          return newestEdited.updatedAt - entry.updatedAt <= RIPPLE_WAVE_WINDOW_MS;
        })
        .sort((a, b) => {
          const seqA = a.sequence ?? Number.MAX_SAFE_INTEGER;
          const seqB = b.sequence ?? Number.MAX_SAFE_INTEGER;
          if (seqA !== seqB) return seqA - seqB;
          return a.updatedAt - b.updatedAt;
        })
    : [];

  return {
    waveKey: ordered.map((e) => `${e.blockId}@${e.entityVersion ?? 0}:${e.updatedAt}`).join(","),
    actorLabel: newest.actorLabel,
    items,
    undoableBlockIds: undoableWave.map((entry) => entry.blockId),
    latestChangeAtIso: newest.changeAtIso,
  };
}

/**
 * Resolves the pre-edit baseline body from `/revisions` for a Fresh Ink edited
 * block when live WS `previousBody` is no longer in memory (e.g., after a page
 * refresh or when opening the channel on another device).
 */
export function resolveFreshInkRevisionBaselineBody(
  payload: Pick<ChannelBlockRevisionsPayload, "revisions"> | null | undefined,
  currentBody: string,
  seenAtIso?: string,
): string | null {
  if (!payload || !Array.isArray(payload.revisions) || payload.revisions.length === 0) {
    return null;
  }
  const sorted = [...payload.revisions].sort((a, b) => b.revision - a.revision);
  const seenAtMs = parseFreshInkIsoMs(seenAtIso);

  if (seenAtMs !== null) {
    for (const rev of sorted.slice(1)) {
      const revMs = parseFreshInkIsoMs(rev.updatedAt) ?? parseFreshInkIsoMs(rev.createdAt);
      if (revMs !== null && revMs <= seenAtMs && typeof rev.body === "string" && rev.body !== currentBody) {
        return rev.body;
      }
    }
  }

  for (const rev of sorted.slice(1)) {
    if (typeof rev.body === "string" && rev.body !== currentBody) {
      return rev.body;
    }
  }
  return null;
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
