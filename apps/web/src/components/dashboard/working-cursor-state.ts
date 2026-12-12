import {
  attentionIsPresenceAlive,
  attentionShouldKeepChannelPresence,
  cursorClampAnchorX,
  cursorInkSpanBounds,
  cursorIsOffscreenNotable,
  cursorOffscreenPriority,
  cursorViewportBucket,
} from "@xmatrix/core-mbt";
import {
  filterRecords,
  HUMAN_WORKING_PRESENCE_TTL_MS,
  isActiveWorkingPresenceVerb,
  parseWorkingPresenceRecord,
  workingPresenceActorKey,
  type FaceOf,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import type { HumanWorkingPresenceMessage } from "@xmatrix/protocol/connections/human";
import { createChannelFrameStream } from "./channel-frame-stream";
import { commonAffixLengths } from "./coedit-inline-trace";
import {
  extractWorkingPresenceSelection,
  type CollaborativeSelectionRange,
} from "./collaborative-selection";

/**
 * Web-extended `WorkingPresenceRecord` carrying optional remote text-selection
 * offsets (`selectionStart < selectionEnd`) when broadcast by live co-editing.
 */
export type WorkingPresenceRecordWithSelection = WorkingPresenceRecord & {
  readonly selectionStart?: number;
  readonly selectionEnd?: number;
};

/**
 * Single toggleable switch for auto-following active working cursors.
 * Off by default so the viewport never jumps while a person is reading;
 * off-viewport changes appear as clickable edge counters instead.
 */
export const AUTO_FOLLOW_WORKING_CURSOR = false;

function shouldKeepWorkingPresence(record: WorkingPresenceRecord): boolean {
  return attentionShouldKeepChannelPresence(record.verb, record.actor.kind === "agent", Boolean(record.blockId));
}

function isWorkingPresenceAlive(record: WorkingPresenceRecord, now: number): boolean {
  return attentionIsPresenceAlive(record.actor.kind === "user", now, record.since, HUMAN_WORKING_PRESENCE_TTL_MS);
}

function parseWorkingPresenceFrame(value: unknown, channelId: string): WorkingPresenceRecordWithSelection | undefined {
  if (!value || typeof value !== "object") return undefined;
  const frame = value as Partial<HumanWorkingPresenceMessage>;
  if (frame.type !== "working_presence" || frame.channelId !== channelId) return undefined;
  const record = parseWorkingPresenceRecord(frame.record);
  if (!record) return undefined;
  const selection = extractWorkingPresenceSelection(frame.record);
  return selection ? { ...record, ...selection } : record;
}

/** True ONLY when this record is waiting specifically on the currently viewing person. */
export function isWorkingCursorWaitingOnViewer(
  record: WorkingPresenceRecord,
  currentUserId: string | null | undefined,
): boolean {
  if (record.verb !== "waiting" || record.waitingOn?.kind !== "user") return false;
  if (!record.waitingOn.id) return true;
  return Boolean(currentUserId && record.waitingOn.id === currentUserId);
}

/**
 * Formats a concise human-readable action phrase (`verb + object`) for one working cursor.
 * Any unknown future verb renders cleanly as "在干活" so newer runtimes never break older UIs.
 */
export function formatWorkingCursorAction(
  record: WorkingPresenceRecord,
  currentUserId?: string | null,
): string {
  const obj = record.object?.trim();
  switch (record.verb) {
    case "editing":
      return obj ? `正在改 · ${obj}` : "正在改";
    case "writing":
      return obj ? `正在写 · ${obj}` : "正在写";
    case "tool":
      return obj || "运行工具";
    case "thinking":
      return "思考中";
    case "reading":
      return obj ? `在看 · ${obj}` : "在看";
    case "waiting": {
      if (isWorkingCursorWaitingOnViewer(record, currentUserId)) {
        return obj ? `在等你 · ${obj}` : "在等你";
      }
      if (record.waitingOn?.kind === "ci") {
        return obj ? `在等 ${obj}` : "在等 CI";
      }
      if (record.waitingOn?.kind === "agent") {
        return obj ? `在等 ${obj}` : "在等同伴";
      }
      if (record.waitingOn?.kind === "user") {
        return obj ? `在等他人 · ${obj}` : "在等他人";
      }
      return obj ? `在等 ${obj}` : "等待中";
    }
    case "idle":
      return "空闲";
    default:
      // Forward-compatibility rule: unknown non-idle verbs always draw as active working.
      return obj ? `在干活 · ${obj}` : "在干活";
  }
}

/**
 * Distinct warm/cool ink palette for simultaneous collaborative cursors.
 * Matches the 5 signature Agent inks from the Launch live-docs reference video
 * (Claude terracotta, Codex cobalt, Cursor emerald, Gemini violet, Grok magenta)
 * plus 3 high-contrast inks. Every ink maintains >= 4.5:1 contrast with white pill text.
 */
const WORKING_CURSOR_PALETTE = [
  "#d46a3c", // Claude warm terracotta-orange
  "#2563eb", // Codex vivid cobalt blue
  "#059669", // Cursor vivid emerald green
  "#7c3aed", // Gemini vivid violet purple
  "#db2777", // Grok vivid crimson magenta
  "#0891b2", // ocean cyan-teal
  "#d97706", // vivid amber-gold
  "#e11d48", // rose crimson
] as const;

const VENDOR_PREFERRED_SLOTS: ReadonlyArray<readonly [RegExp, number]> = [
  [/^claude\b/i, 0],
  [/^(?:codex|antigravity)\b/i, 1],
  [/^cursor\b/i, 2],
  [/^gemini\b/i, 3],
  [/^grok\b/i, 4],
];

const OPAQUE_UUID_ACTOR_PATTERN = /^(?:agent:|user:)?(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32})(?::\S+)?$/iu;

/**
 * True when `value` is an internal UUID / channel-instance identifier (such as
 * `d2efd7ec-f81b-21e8-0d96-169886005dad:8`) that must never be shown as a human-facing
 * cursor flag label.
 */
export function isOpaqueWorkingActorId(value: string | null | undefined): boolean {
  const trimmed = value?.trim().replace(/^@+/, "") ?? "";
  if (!trimmed) return true;
  return OPAQUE_UUID_ACTOR_PATTERN.test(trimmed);
}

function cleanActorNameCandidate(value: string | null | undefined): string | undefined {
  const cleaned = value?.trim().replace(/^@+/, "") ?? "";
  return cleaned && !isOpaqueWorkingActorId(cleaned) ? cleaned : undefined;
}

/**
 * Resolves a human-readable display name (`agentName:instance` or person name) for a
 * working-presence record, preferring live Channel presence / roster resolution over
 * wire `actor.name` and guaranteeing raw channel/instance UUIDs never leak to the UI.
 */
export function resolveWorkingActorDisplayName(
  record: WorkingPresenceRecord,
  resolveActorName?: (record: WorkingPresenceRecord) => string | undefined,
): string {
  return (
    cleanActorNameCandidate(resolveActorName?.(record))
    ?? cleanActorNameCandidate(record.actor.name)
    ?? cleanActorNameCandidate(record.actor.id)
    ?? (record.actor.kind === "user" ? "Member" : "Agent")
  );
}

function preferredWorkingCursorSlot(actorKey: string, actorName?: string): number {
  const cleanName = actorName?.trim().replace(/^@+/, "") ?? "";
  for (const [pattern, slot] of VENDOR_PREFERRED_SLOTS) {
    if (pattern.test(cleanName)) return slot;
  }
  let hash = 0;
  for (const char of actorKey) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % WORKING_CURSOR_PALETTE.length;
}

/**
 * Assigns a visually distinct ink color to every active actor in the channel.
 * Known Agent vendors take their signature color when free; collisions step to the next
 * unused slot in stable `since`-ascending order so existing cursors do not shift colors
 * when another collaborator joins.
 */
export function assignWorkingCursorColors(
  records: readonly WorkingPresenceRecord[],
  options?: { readonly resolveActorName?: (record: WorkingPresenceRecord) => string | undefined },
): ReadonlyMap<string, string> {
  const byActor = new Map<string, WorkingPresenceRecord>();
  for (const record of records) {
    // Keep resting Agent cursors in the color map so active <-> idle transitions
    // never cause an Agent's ink color to shift or collide with a peer.
    if (!isActiveWorkingPresenceVerb(record.verb) && record.actor.kind !== "agent") continue;
    const key = workingPresenceActorKey(record.actor);
    const prev = byActor.get(key);
    if (!prev || record.since < prev.since) byActor.set(key, record);
  }
  const ordered = [...byActor.entries()].sort(
    ([keyA, recA], [keyB, recB]) => recA.since - recB.since || keyA.localeCompare(keyB),
  );
  const usedSlots = new Set<number>();
  const colors = new Map<string, string>();
  for (const [actorKey, record] of ordered) {
    const resolvedName = resolveWorkingActorDisplayName(record, options?.resolveActorName);
    const preferred = preferredWorkingCursorSlot(actorKey, resolvedName);
    let chosen = preferred;
    for (let offset = 0; offset < WORKING_CURSOR_PALETTE.length; offset += 1) {
      const candidate = (preferred + offset) % WORKING_CURSOR_PALETTE.length;
      if (!usedSlots.has(candidate)) {
        chosen = candidate;
        break;
      }
    }
    usedSlots.add(chosen);
    colors.set(actorKey, WORKING_CURSOR_PALETTE[chosen]!);
  }
  return colors;
}

/** Resolves one actor's ink color, preferring the channel's collision-free color map. */
export function resolveWorkingCursorColor(
  actor: { kind: "agent" | "user"; id: string; name?: string },
  actorColors?: ReadonlyMap<string, string>,
): string {
  const key = workingPresenceActorKey(actor);
  return actorColors?.get(key) ?? WORKING_CURSOR_PALETTE[preferredWorkingCursorSlot(key, actor.name)]!;
}

function workingCursorColor(
  record: WorkingPresenceRecord,
  actorColors?: ReadonlyMap<string, string>,
): string {
  return resolveWorkingCursorColor(record.actor, actorColors);
}

export interface CollaborativeInkRange {
  readonly start: number;
  readonly end: number;
}

/**
 * Isolates the changed `[start, end)` span between `previousBody` and `currentBody`
 * using both common prefix and common suffix so mid-block in-place edits tint only
 * the modified span and place the collaborative caret right at the edit point.
 */
export function collaborativeInkRange(previousBody: string | undefined, currentBody: string): CollaborativeInkRange {
  if (!previousBody) return { start: 0, end: currentBody.length };
  if (previousBody === currentBody) return { start: 0, end: currentBody.length };

  const { prefix, suffix } = commonAffixLengths(previousBody, currentBody);

  // If an in-place edit only deleted characters (empty span), place the caret at `start`.
  return cursorInkSpanBounds(currentBody.length, prefix, suffix);
}

export const MARKDOWN_CONTAINER_BLOCK_PREFIX_RE =
  /^[ \t]*(?:>[ \t]*|(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?)/u;
export const MARKDOWN_HEADING_BLOCK_PREFIX_RE = /^[ \t]*#{1,6}[ \t]+/u;
export const MARKDOWN_CODE_FENCE_OPEN_RE = /^([ \t]*)(`{3,}|~{3,})[^\n]*(?:\n|$)/u;
export const MARKDOWN_CODE_FENCE_CLOSE_RE = /^[ \t]*(`{3,}|~{3,})[ \t]*(?:\n|$)/u;

const MARKDOWN_ESCAPABLE_RE = /^[\\`*_{}[\]()#+\-.!~|<>]/u;

/**
 * If `rawText` at `idx` begins a Markdown inline link/image destination `](...)`
 * (balancing nested parentheses and skipping quoted titles/escapes), returns the
 * index immediately after the closing `)`; otherwise returns `-1`.
 */
function skipMarkdownLinkDestinationForward(rawText: string, idx: number, limit: number): number {
  if (idx + 1 >= rawText.length || rawText.charCodeAt(idx) !== 93 /* ] */ || rawText.charCodeAt(idx + 1) !== 40 /* ( */) {
    return -1;
  }
  let pos = idx + 2;
  let depth = 1;
  while (pos < rawText.length && depth > 0) {
    const ch = rawText.charCodeAt(pos);
    if (ch === 92 /* \ */ && pos + 1 < rawText.length) {
      pos += 2;
      continue;
    }
    if (ch === 10 /* \n */) return -1;
    if (ch === 40 /* ( */) depth += 1;
    else if (ch === 41 /* ) */) depth -= 1;
    pos += 1;
  }
  if (depth !== 0) return -1;
  return pos <= limit ? pos : limit;
}

/**
 * Backward mirror of `skipMarkdownLinkDestinationForward`: if `idx` sits on the
 * closing `)` of a single-line Markdown inline link/image destination `](...)`
 * without crossing `floor`, returns the index before `]`; otherwise `-1`.
 */
function skipMarkdownLinkDestinationBackward(rawText: string, idx: number, floor: number): number {
  if (idx < 2 || rawText.charCodeAt(idx) !== 41 /* ) */) return -1;
  let pos = idx - 1;
  let depth = 1;
  while (pos >= floor && depth > 0) {
    const ch = rawText.charCodeAt(pos);
    if (ch === 10 /* \n */) return -1;
    if (ch === 41 /* ) */) depth += 1;
    else if (ch === 40 /* ( */) depth -= 1;
    pos -= 1;
  }
  if (depth !== 0 || pos < floor || rawText.charCodeAt(pos) !== 93 /* ] */) return -1;
  return pos - 1;
}

/**
 * Maps a raw Markdown `[rawStart, rawEnd)` edit range onto the concatenated rendered
 * text of its HAST tree by aligning characters forward from the start and backward from
 * the end (skipping raw Markdown syntax such as `#`, `*`, `_`, `` ` ``, extra `\n`,
 * escaped punctuation, block list/quote/heading prefixes, code fences, and inline
 * link/image destinations `](...)`). Runs in O(n) with zero extra Markdown parsing.
 */
export function mapRawRangeToRendered(
  rawText: string,
  renderedText: string,
  rawStart: number,
  rawEnd: number,
): CollaborativeInkRange {
  if (rawStart <= 0 && rawEnd >= rawText.length) {
    return { start: 0, end: renderedText.length };
  }

  let r = 0;
  let v = 0;
  let lineStart = true;
  let fenceChar = "";
  let fenceLen = 0;
  let inlineCodeTicks = 0;
  const clampedStart = Math.max(0, Math.min(rawStart, rawText.length));
  while (r < clampedStart && v < renderedText.length) {
    if (lineStart && inlineCodeTicks === 0) {
      const rest = rawText.slice(r);
      if (fenceLen > 0) {
        const closeMatch = MARKDOWN_CODE_FENCE_CLOSE_RE.exec(rest);
        if (closeMatch && closeMatch[1]![0] === fenceChar && closeMatch[1]!.length >= fenceLen) {
          const nextR = r + closeMatch[0].length;
          if (nextR > clampedStart) break;
          r = nextR;
          fenceChar = "";
          fenceLen = 0;
          lineStart = true;
          continue;
        }
      } else {
        const fenceMatch = MARKDOWN_CODE_FENCE_OPEN_RE.exec(rest);
        if (fenceMatch) {
          const nextR = r + fenceMatch[0].length;
          if (nextR > clampedStart) break;
          r = nextR;
          fenceChar = fenceMatch[2]![0]!;
          fenceLen = fenceMatch[2]!.length;
          lineStart = true;
          continue;
        }
        const headingMatch = MARKDOWN_HEADING_BLOCK_PREFIX_RE.exec(rest);
        if (headingMatch) {
          const nextR = r + headingMatch[0].length;
          if (nextR > clampedStart) break;
          r = nextR;
          lineStart = false;
          continue;
        }
        const containerMatch = MARKDOWN_CONTAINER_BLOCK_PREFIX_RE.exec(rest);
        if (containerMatch) {
          const nextR = r + containerMatch[0].length;
          if (nextR > clampedStart) break;
          r = nextR;
          continue;
        }
      }
    }
    const rc = rawText.charCodeAt(r);
    if (fenceLen === 0) {
      if (rc === 96 /* ` */) {
        let tickEnd = r;
        while (tickEnd < rawText.length && rawText.charCodeAt(tickEnd) === 96) tickEnd += 1;
        const tickCount = tickEnd - r;
        if (inlineCodeTicks === 0) {
          inlineCodeTicks = tickCount;
          r = Math.min(tickEnd, clampedStart);
          lineStart = false;
          continue;
        }
        if (tickCount === inlineCodeTicks) {
          inlineCodeTicks = 0;
          r = Math.min(tickEnd, clampedStart);
          lineStart = false;
          continue;
        }
      }
      if (inlineCodeTicks === 0) {
        if (rc === 92 /* \ */ && r + 1 < clampedStart && MARKDOWN_ESCAPABLE_RE.test(rawText[r + 1]!)) {
          r += 1;
          lineStart = false;
          continue;
        }
        if (rc === 93 /* ] */) {
          const afterLink = skipMarkdownLinkDestinationForward(rawText, r, clampedStart);
          if (afterLink >= 0) {
            r = afterLink;
            lineStart = false;
            continue;
          }
        }
      }
    }
    if (rc === renderedText.charCodeAt(v)) {
      r += 1;
      v += 1;
      lineStart = rc === 10;
    } else if (renderedText.charCodeAt(v) === 10 && rc !== 10) {
      // HAST may insert a single structural newline between elements that wasn't at this raw char.
      v += 1;
    } else {
      r += 1;
      lineStart = rc === 10;
    }
  }
  const start = v;

  const clampedEnd = Math.max(clampedStart, Math.min(rawEnd, rawText.length));
  if (clampedEnd >= rawText.length) {
    return { start, end: renderedText.length };
  }

  let rb = rawText.length - 1;
  let vb = renderedText.length - 1;
  while (rb >= clampedEnd && vb >= start) {
    const rbc = rawText.charCodeAt(rb);
    if (rbc === 41 /* ) */) {
      const beforeLink = skipMarkdownLinkDestinationBackward(rawText, rb, clampedEnd);
      if (beforeLink >= clampedEnd - 1) {
        rb = beforeLink;
        continue;
      }
    }
    if (rbc === renderedText.charCodeAt(vb)) {
      rb -= 1;
      vb -= 1;
    } else if (renderedText.charCodeAt(vb) === 10 && rbc !== 10) {
      vb -= 1;
    } else {
      rb -= 1;
    }
  }
  const end = Math.max(start, vb + 1);
  return { start, end };
}
export interface WorkingCursorPresentationOptions {
  readonly resolveActorName?: (record: WorkingPresenceRecord) => string | undefined;
  readonly actorColors?: ReadonlyMap<string, string>;
}

/**
 * Extracts every non-empty remote text selection (`selectionStart < selectionEnd`)
 * active on a block so Channel prose can highlight each collaborator's selected span
 * in their ~22% translucent cursor color (leaving normal typing 100% unhighlighted).
 */
export function collaborativeSelectionsForBlock(
  records: readonly WorkingPresenceRecord[],
  options?: WorkingCursorPresentationOptions,
): readonly CollaborativeSelectionRange[] {
  const ranges: CollaborativeSelectionRange[] = [];
  for (const record of records) {
    if (!isActiveWorkingPresenceVerb(record.verb)) continue;
    const selection = extractWorkingPresenceSelection(record);
    if (!selection) continue;
    ranges.push({
      start: selection.selectionStart,
      end: selection.selectionEnd,
      color: workingCursorColor(record, options?.actorColors),
      actorId: record.actor.id,
      actorKind: record.actor.kind,
      label: resolveWorkingActorDisplayName(record, options?.resolveActorName),
    });
  }
  return ranges;
}

/** Formats elapsed time since `since` ms into compact `12s` / `3m 15s` / `1h 5m`. */
export function formatWorkingCursorElapsed(since: number, now: number): string {
  const totalSeconds = Math.max(0, Math.floor((now - since) / 1_000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (totalMinutes < 60) {
    return seconds > 0 ? `${totalMinutes}m ${seconds}s` : `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

export interface WorkingCursorViewportPartition {
  readonly above: readonly WorkingPresenceRecord[];
  readonly inView: readonly WorkingPresenceRecord[];
  readonly below: readonly WorkingPresenceRecord[];
  /** Distinct active block IDs scrolled above the viewport. */
  readonly aboveBlockIds: readonly string[];
  /** Distinct active block IDs scrolled below the viewport. */
  readonly belowBlockIds: readonly string[];
  /** Distinct active block IDs visible in viewport whose top edge scrolled above the scrollport top. */
  readonly topClippedBlockIds: readonly string[];
  /** Document-column-relative horizontal offset (px) per actorKey matching each cursor's in-view X. */
  readonly anchorXByActor?: ReadonlyMap<string, number>;
}

export interface OffscreenActivityItem {
  readonly actorKey: string;
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  /** Live Agent instance id so off-viewport pills reuse the exact same `LiveAgentCursorStatus` as in-document cursors. */
  readonly liveInstanceId?: string;
  /** Keep structured `action` (e.g. waiting states) ahead of live progress. */
  readonly preferActionFallback?: boolean;
  readonly name: string;
  readonly face: FaceOf;
  readonly action: string;
  readonly blockId: string;
  readonly color: string;
  readonly waitingOnViewer: boolean;
  /** True when the actor is actively mutating/working. */
  readonly active: boolean;
  /** Document-column-relative horizontal offset (px) matching the cursor's in-view X position. */
  readonly anchorX: number;
  readonly since: number;
}

export interface RecentOffscreenUpdate {
  readonly actorKey: string;
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly name: string;
  readonly face?: FaceOf;
  readonly blockId: string;
  readonly direction: "above" | "below";
  readonly kind: "sent" | "edited";
  readonly updatedAt: number;
  readonly anchorX: number;
}

export interface RecentOffscreenUpdateRowInput {
  readonly own?: boolean;
  readonly senderKind?: "user" | "agent" | "system" | "app";
  readonly senderId?: string;
  readonly senderInstanceId?: string;
  readonly author: string;
  readonly face: FaceOf;
  readonly editedBy?: {
    readonly kind?: string;
    readonly userId?: string;
    readonly identityId?: string;
    readonly instanceId?: string;
    readonly label?: string;
    readonly agentName?: string;
  };
}

/**
 * Resolves the actor responsible for a newly arrived or edited off-viewport block,
 * preferring `editedBy` on in-place edits so an Agent editing another author's
 * (including the viewer's own) block surfaces as an offscreen jump pill while
 * self-edits stay silent.
 */
export function resolveRecentOffscreenUpdateActor(
  row: RecentOffscreenUpdateRowInput,
  kind: "sent" | "edited",
  currentUserIdentityId: string,
): {
  readonly actorKey: string;
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly name: string;
  readonly face?: FaceOf;
} | null {
  const viewerUserId = currentUserIdentityId.replace(/^user:/, "");
  if (kind === "edited" && row.editedBy) {
    if (row.editedBy.kind === "agent") {
      const actorId = (
        row.editedBy.instanceId
        || row.editedBy.identityId
        || row.editedBy.agentName
        || row.editedBy.label
        || row.senderInstanceId
        || row.senderId
        || row.author
      ).trim();
      if (!actorId) return null;
      const name = (row.editedBy.label || row.editedBy.agentName || row.author || "Agent").trim();
      const sameAuthor = row.senderKind === "agent" && (row.senderInstanceId === actorId || row.senderId === actorId);
      return {
        actorKey: `agent:${actorId}`,
        actorKind: "agent",
        actorId,
        name,
        ...(sameAuthor ? { face: row.face } : {}),
      };
    }
    if (row.editedBy.kind === "user") {
      const editorId = (row.editedBy.userId || row.editedBy.identityId || "").replace(/^user:/, "").trim();
      if (editorId && viewerUserId && editorId === viewerUserId) return null;
      const actorId = editorId || row.editedBy.label?.trim() || row.author;
      if (!actorId) return null;
      const name = (row.editedBy.label || row.author || "Member").trim();
      const sameAuthor = row.senderKind === "user" && row.senderId?.replace(/^user:/, "") === actorId;
      return {
        actorKey: `user:${actorId}`,
        actorKind: "user",
        actorId,
        name,
        ...(sameAuthor ? { face: row.face } : {}),
      };
    }
  }
  if (row.own) return null;
  if (row.senderKind !== "user" && row.senderKind !== "agent") return null;
  if (row.senderKind === "user") {
    const senderId = row.senderId?.replace(/^user:/, "");
    if (senderId && viewerUserId && senderId === viewerUserId) return null;
  }
  const actorKind: "agent" | "user" = row.senderKind;
  const actorId = actorKind === "agent"
    ? (row.senderInstanceId || row.senderId || row.author)
    : (row.senderId?.replace(/^user:/, "") || row.author);
  if (!actorId) return null;
  return {
    actorKey: `${actorKind}:${actorId}`,
    actorKind,
    actorId,
    name: row.author,
    face: row.face,
  };
}

/** True when a presence record represents an update/work worth surfacing at the viewport edge. */
export function isOffscreenNotablePresence(record: WorkingPresenceRecord): boolean {
  return cursorIsOffscreenNotable(record.verb);
}

export interface OffscreenCursorLayoutItem {
  readonly key: string;
  readonly anchorX: number;
  readonly width: number;
}

export interface OffscreenCursorLayoutResult {
  /** True when every pill fits in `trackWidth` at absolute X coordinates; false falls back to flex packing. */
  readonly positioned: boolean;
  /** Pixel X offset from the track left edge for each pill key. */
  readonly offsets: ReadonlyMap<string, number>;
}

/**
 * Places off-viewport cursor pills at their exact in-document horizontal coordinates (`anchorX`),
 * clamped inside `[0, trackWidth - width]`, resolving collisions with minimal shift while
 * keeping each cursor aligned with where it sits on screen.
 */
export function layoutOffscreenCursorOffsets(
  items: readonly OffscreenCursorLayoutItem[],
  trackWidth: number,
  options: { readonly gapPx?: number; readonly reserveRightPx?: number } = {},
): OffscreenCursorLayoutResult {
  const offsets = new Map<string, number>();
  if (items.length === 0) return { positioned: true, offsets };
  const gap = Math.max(0, options.gapPx ?? 6);
  const reserveRight = Math.max(0, options.reserveRightPx ?? 0);
  const availableWidth = Math.max(0, trackWidth - reserveRight);
  const widths = items.map((item) => Math.max(0, item.width));
  const totalNeeded = widths.reduce((sum, w) => sum + w, 0) + gap * Math.max(0, items.length - 1);

  if (availableWidth <= 0 || totalNeeded > availableWidth) {
    return { positioned: false, offsets };
  }

  const entries = items.map((item, priority) => {
    const width = Math.max(0, item.width);
    const desiredX = cursorClampAnchorX(item.anchorX, width, availableWidth);
    return { key: item.key, width, desiredX, priority, x: desiredX };
  });

  entries.sort((a, b) => a.desiredX - b.desiredX || a.priority - b.priority);

  // Pass 1: push right to eliminate overlaps.
  for (let i = 1; i < entries.length; i += 1) {
    const prev = entries[i - 1]!;
    const cur = entries[i]!;
    const minX = prev.x + prev.width + gap;
    if (cur.x < minX) cur.x = minX;
  }

  // Pass 2: pull left if the right tail overflowed availableWidth.
  const last = entries[entries.length - 1]!;
  if (last.x + last.width > availableWidth) {
    last.x = Math.max(0, availableWidth - last.width);
    for (let i = entries.length - 2; i >= 0; i -= 1) {
      const cur = entries[i]!;
      const next = entries[i + 1]!;
      const maxX = next.x - cur.width - gap;
      if (cur.x > maxX) cur.x = Math.max(0, maxX);
    }
  }

  for (const entry of entries) {
    offsets.set(entry.key, Math.round(entry.x));
  }
  return { positioned: true, offsets };
}

function offscreenActorPriority(item: { waitingOnViewer: boolean; verb?: string; active: boolean }): number {
  return cursorOffscreenPriority(item.waitingOnViewer, item.verb, item.active);
}

/**
 * Merges live off-viewport `WorkingPresenceRecord`s and transient `RecentOffscreenUpdate`s
 * for one viewport edge (`above` or `below`) into sorted, deduplicated avatar items.
 */
export function buildOffscreenActivityItems(params: {
  readonly records: readonly WorkingPresenceRecord[];
  readonly recentUpdates?: readonly RecentOffscreenUpdate[];
  readonly direction: "above" | "below";
  readonly viewerUserId?: string | null;
  readonly actorColors?: ReadonlyMap<string, string>;
  readonly anchorXByActor?: ReadonlyMap<string, number>;
  readonly resolveActor: (actor: { kind: "agent" | "user"; id: string; name?: string }) => { name: string; face: FaceOf };
}): readonly OffscreenActivityItem[] {
  const {
    records,
    recentUpdates,
    direction,
    viewerUserId,
    actorColors,
    anchorXByActor,
    resolveActor,
  } = params;
  const byActor = new Map<string, { item: OffscreenActivityItem; verb?: string }>();

  for (const record of records) {
    if (!record.blockId || !isOffscreenNotablePresence(record)) continue;
    if (record.actor.kind === "user" && viewerUserId && record.actor.id === viewerUserId) continue;
    const actorKey = workingPresenceActorKey(record.actor);
    const resolved = resolveActor(record.actor);
    const displayName = resolveWorkingActorDisplayName(record, () => resolved.name);
    const waitingOnViewer = isWorkingCursorWaitingOnViewer(record, viewerUserId);
    const liveInstanceId = record.actor.kind === "agent" ? record.actor.id : undefined;
    const action = formatWorkingCursorAction(record, viewerUserId);
    const preferActionFallback = record.verb === "waiting";
    const color = resolveWorkingCursorColor(
      { kind: record.actor.kind, id: record.actor.id, name: displayName },
      actorColors,
    );
    const anchorX = anchorXByActor?.get(actorKey) ?? 0;
    byActor.set(actorKey, {
      verb: record.verb,
      item: {
        actorKey,
        actorKind: record.actor.kind,
        actorId: record.actor.id,
        ...(liveInstanceId ? { liveInstanceId } : {}),
        ...(preferActionFallback ? { preferActionFallback: true } : {}),
        name: displayName,
        face: resolved.face,
        action,
        blockId: record.blockId,
        color,
        waitingOnViewer,
        active: record.verb !== "waiting" && record.verb !== "reading",
        anchorX,
        since: record.since,
      },
    });
  }

  if (recentUpdates) {
    for (const update of recentUpdates) {
      if (update.direction !== direction) continue;
      if (update.actorKind === "user" && viewerUserId && update.actorId === viewerUserId) continue;
      if (byActor.has(update.actorKey)) continue;
      const resolved = update.face
        ? { name: update.name, face: update.face }
        : resolveActor({ kind: update.actorKind, id: update.actorId, name: update.name });
      const color = resolveWorkingCursorColor(
        { kind: update.actorKind, id: update.actorId, name: resolved.name },
        actorColors,
      );
      byActor.set(update.actorKey, {
        item: {
          actorKey: update.actorKey,
          actorKind: update.actorKind,
          actorId: update.actorId,
          name: resolved.name,
          face: resolved.face,
          action: update.kind === "edited" ? "刚改了内容" : "刚发了消息",
          blockId: update.blockId,
          color,
          waitingOnViewer: false,
          active: true,
          anchorX: anchorXByActor?.get(update.actorKey) ?? update.anchorX,
          since: update.updatedAt,
        },
      });
    }
  }

  return [...byActor.values()]
    .sort((a, b) => (
      offscreenActorPriority({ waitingOnViewer: b.item.waitingOnViewer, verb: b.verb, active: b.item.active })
      - offscreenActorPriority({ waitingOnViewer: a.item.waitingOnViewer, verb: a.verb, active: a.item.active })
      || b.item.since - a.item.since
      || a.item.actorKey.localeCompare(b.item.actorKey)
    ))
    .map((entry) => entry.item);
}

export interface BlockVerticalBounds {
  readonly top: number;
  readonly bottom: number;
}

/**
 * Splits active records into above / in-view / below buckets using each actor's exact
 * rendered cursor bounds when mounted (falling back to its target block's vertical bounds
 * inside the scroll container), counting distinct blocks at each edge.
 */
export function partitionWorkingCursorsByViewport(
  records: readonly WorkingPresenceRecord[],
  blockBounds: ReadonlyMap<string, BlockVerticalBounds>,
  viewportTop: number,
  viewportBottom: number,
  actorBounds?: ReadonlyMap<string, BlockVerticalBounds>,
): WorkingCursorViewportPartition {
  const above: WorkingPresenceRecord[] = [];
  const inView: WorkingPresenceRecord[] = [];
  const below: WorkingPresenceRecord[] = [];
  const aboveBlocks = new Set<string>();
  const belowBlocks = new Set<string>();
  const topClippedBlocks = new Set<string>();

  for (const record of records) {
    if (!isActiveWorkingPresenceVerb(record.verb)) continue;
    const actorKey = workingPresenceActorKey(record.actor);
    const exactBounds = actorBounds?.get(actorKey);
    const rowBounds = record.blockId ? blockBounds.get(record.blockId) : undefined;
    const effectiveBounds = exactBounds ?? rowBounds;
    if (!effectiveBounds) {
      inView.push(record);
      continue;
    }
    const bucket = cursorViewportBucket(effectiveBounds.top, effectiveBounds.bottom, viewportTop, viewportBottom);
    if (bucket === "above") {
      above.push(record);
      if (record.blockId) aboveBlocks.add(record.blockId);
    } else if (bucket === "below") {
      below.push(record);
      if (record.blockId) belowBlocks.add(record.blockId);
    } else {
      inView.push(record);
      const blockBucket = rowBounds
        ? cursorViewportBucket(rowBounds.top, rowBounds.bottom, viewportTop, viewportBottom)
        : bucket;
      if (blockBucket === "in_view_top_clipped" && record.blockId) {
        topClippedBlocks.add(record.blockId);
      }
    }
  }

  return {
    above,
    inView,
    below,
    aboveBlockIds: [...aboveBlocks],
    belowBlockIds: [...belowBlocks],
    topClippedBlockIds: [...topClippedBlocks],
  };
}

/** Maps active Agent and remote Human working cursors by target `blockId`. */
export function activeWorkingCursorsByBlock(
  records: readonly WorkingPresenceRecord[],
  options: { excludeUserId?: string } = {},
): ReadonlyMap<string, readonly WorkingPresenceRecord[]> {
  const grouped = new Map<string, WorkingPresenceRecord[]>();
  for (const record of records) {
    const isRestingAgent = !isActiveWorkingPresenceVerb(record.verb) && record.actor.kind === "agent";
    if ((!isActiveWorkingPresenceVerb(record.verb) && !isRestingAgent) || !record.blockId) continue;
    if (record.actor.kind === "user" && options.excludeUserId && record.actor.id === options.excludeUserId) continue;
    const list = grouped.get(record.blockId);
    if (list) list.push(record);
    else grouped.set(record.blockId, [record]);
  }
  return grouped;
}

interface WorkingCursorStoreOptions {
  now?: () => number;
}

/**
 * Single-stream functional channel attention reader fed EXCLUSIVELY by Hub's
 * authoritative `working_presence` frames (`createChannelFrameStream`).
 * Zero dual-track `receiveLive`, zero debounce timer state machine, zero mutable Map state.
 */
const EMPTY_EVICTED_AGENT_IDS: ReadonlySet<string> = new Set();

export function createWorkingCursorStore(options: WorkingCursorStoreOptions = {}) {
  let live: { channelId: string | null; ids: ReadonlySet<string>; rosterKnown: boolean } = {
    channelId: null,
    ids: new Set(),
    rosterKnown: false,
  };
  let knownNames = new Map<string, string>();
  let evictedAgents: ReadonlySet<string> = EMPTY_EVICTED_AGENT_IDS;

  function enrichActorName(record: WorkingPresenceRecord): WorkingPresenceRecord {
    if (record.actor.kind !== "agent" || cleanActorNameCandidate(record.actor.name)) return record;
    const known = cleanActorNameCandidate(knownNames.get(record.actor.id));
    if (!known) return record;
    return { ...record, actor: { ...record.actor, name: known } };
  }

  function isAllowedByKnownRoster(record: WorkingPresenceRecord): boolean {
    if (record.actor.kind !== "agent") return true;
    const focused = stream.focusedChannelId();
    if (!focused || live.channelId !== focused) return true;
    if (!live.rosterKnown && live.ids.size === 0) return true;
    return live.ids.has(record.actor.id);
  }

  function updateEvictionForRecord(record: WorkingPresenceRecord): boolean {
    if (record.actor.kind !== "agent") return false;
    const isExplicitEviction = !shouldKeepWorkingPresence(record);
    if (isExplicitEviction) {
      if (evictedAgents.has(record.actor.id)) return false;
      const next = new Set(evictedAgents);
      next.add(record.actor.id);
      evictedAgents = next;
      return true;
    }
    if (!evictedAgents.has(record.actor.id)) return false;
    const next = new Set(evictedAgents);
    next.delete(record.actor.id);
    evictedAgents = next.size === 0 ? EMPTY_EVICTED_AGENT_IDS : next;
    return true;
  }

  const stream = createChannelFrameStream<WorkingPresenceRecord>({
    parse: (frame, channelId) => {
      const parsed = parseWorkingPresenceFrame(frame, channelId);
      return parsed ? enrichActorName(parsed) : undefined;
    },
    keyOf: (record) => workingPresenceActorKey(record.actor),
    shouldKeep: (record) => shouldKeepWorkingPresence(record) && isAllowedByKnownRoster(record),
    isAlive: isWorkingPresenceAlive,
    now: options.now,
  });

  return {
    /** Accepts a Hub `working_presence` frame (snapshot or incremental delta). */
    receive(frame: unknown): void {
      const focused = stream.focusedChannelId();
      const parsed = focused ? parseWorkingPresenceFrame(frame, focused) : undefined;
      const evictionChanged = parsed ? updateEvictionForRecord(parsed) : false;
      const before = stream.records();
      stream.receive(frame);
      // If an explicit unanchored eviction arrived for an online Agent that hadn't sent
      // an earlier frame yet, force a subscriber tick so Exact-1 online fallback clears immediately.
      if (evictionChanged && stream.records() === before) {
        stream.transform((records) => [...records]);
      }
    },
    focus(channelId: string | null): void {
      if (channelId === stream.focusedChannelId()) return;
      if (live.channelId !== channelId) {
        live = { channelId: null, ids: new Set(), rosterKnown: false };
      }
      knownNames = new Map();
      evictedAgents = EMPTY_EVICTED_AGENT_IDS;
      stream.focus(channelId);
    },
    instances(
      channelId: string | null,
      ids: ReadonlySet<string>,
      names?: ReadonlyMap<string, string>,
      rosterKnown = true,
    ): void {
      const prevIds = live.channelId === channelId ? live.ids : undefined;
      live = { channelId, ids, rosterKnown };
      if (channelId !== stream.focusedChannelId()) return;
      if (evictedAgents.size > 0) {
        // Clear eviction markers for any Agent that re-joined or left the roster.
        let changedEviction = false;
        const nextEvicted = new Set<string>();
        for (const id of evictedAgents) {
          const rejoined = ids.has(id) && prevIds !== undefined && !prevIds.has(id);
          if (!ids.has(id) || rejoined) {
            changedEviction = true;
          } else {
            nextEvicted.add(id);
          }
        }
        if (changedEviction) {
          evictedAgents = nextEvicted.size === 0 ? EMPTY_EVICTED_AGENT_IDS : nextEvicted;
        }
      }
      if (names) {
        knownNames = new Map();
        for (const [id, name] of names) {
          const clean = cleanActorNameCandidate(name);
          if (clean) knownNames.set(id, clean);
        }
      }
      stream.transform((records) => {
        const liveOnly = !rosterKnown && ids.size === 0
          ? records
          : filterRecords(records, (record) => record.actor.kind !== "agent" || ids.has(record.actor.id));
        let changed = false;
        const enriched = liveOnly.map((record) => {
          const next = enrichActorName(record);
          if (next !== record) changed = true;
          return next;
        });
        return changed ? enriched : liveOnly;
      });
    },
    subscribe: stream.subscribe,
    clear(): void {
      live = { channelId: null, ids: new Set(), rosterKnown: false };
      knownNames = new Map();
      evictedAgents = EMPTY_EVICTED_AGENT_IDS;
      stream.clear();
    },
    records: stream.records,
    evictedAgentIds: (): ReadonlySet<string> => evictedAgents,
    recordFor(actor: { kind: "agent" | "user"; id: string }): WorkingPresenceRecord | undefined {
      const key = workingPresenceActorKey(actor);
      return stream.records().find((record) => workingPresenceActorKey(record.actor) === key);
    },
    liveIds: (): ReadonlySet<string> => (live.channelId === stream.focusedChannelId() ? live.ids : new Set()),
  };
}

export type WorkingCursorStore = ReturnType<typeof createWorkingCursorStore>;
