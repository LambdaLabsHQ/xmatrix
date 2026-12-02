import {
  HUMAN_WORKING_PRESENCE_TTL_MS,
  isActiveWorkingPresenceVerb,
  parseWorkingPresenceRecord,
  workingPresenceActorKey,
  workingPresenceFromLiveFrame,
  workingPresenceFromRuntimeWaiting,
  type AgentRuntimeWaiting,
  type FaceOf,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import type { HumanWorkingPresenceMessage } from "@xmatrix/protocol/connections/human";
import {
  extractWorkingPresenceSelection,
  type CollaborativeSelectionRange,
} from "./collaborative-selection";
import { isInstanceLiveFrame } from "./instance-live-state";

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

interface WorkingCursorState {
  readonly records: ReadonlyMap<string, WorkingPresenceRecord>;
}

export const NO_WORKING_CURSORS: WorkingCursorState = { records: new Map() };

function isWorkingPresenceFrame(value: unknown): value is HumanWorkingPresenceMessage {
  if (!value || typeof value !== "object") return false;
  const frame = value as Partial<HumanWorkingPresenceMessage>;
  if (frame.type !== "working_presence" || typeof frame.channelId !== "string" || frame.channelId.length === 0) {
    return false;
  }
  return parseWorkingPresenceRecord(frame.record) !== undefined;
}

/**
 * Applies a `WorkingPresenceRecord` to the channel's active presence map.
 * One record per `(actor.kind, actor.id)` — newer overwrites older, `"idle"` clears,
 * and unknown non-idle verbs are kept as active working for forward compatibility.
 */
export function applyWorkingPresenceRecord(
  state: WorkingCursorState,
  record: WorkingPresenceRecord,
): WorkingCursorState {
  const key = workingPresenceActorKey(record.actor);
  const keepRestingAgent = !isActiveWorkingPresenceVerb(record.verb) &&
    record.actor.kind === "agent" && Boolean(record.blockId);
  if (!isActiveWorkingPresenceVerb(record.verb) && !keepRestingAgent) {
    if (!state.records.has(key)) return state;
    const records = new Map(state.records);
    records.delete(key);
    return { records };
  }
  const records = new Map(state.records);
  records.set(key, record);
  return { records };
}

function filterWorkingCursorRecords(
  state: WorkingCursorState,
  shouldKeep: (record: WorkingPresenceRecord) => boolean,
): WorkingCursorState {
  let dropped = false;
  for (const record of state.records.values()) {
    if (!shouldKeep(record)) {
      dropped = true;
      break;
    }
  }
  if (!dropped) return state;
  const records = new Map<string, WorkingPresenceRecord>();
  for (const [key, record] of state.records) {
    if (shouldKeep(record)) records.set(key, record);
  }
  return { records };
}

/** Prunes expired Human (`actor.kind === "user"`) records; Agent records never expire on TTL. */
export function pruneExpiredHumanWorkingPresence(
  state: WorkingCursorState,
  now: number,
): WorkingCursorState {
  return filterWorkingCursorRecords(
    state,
    (record) => record.actor.kind !== "user" || now - record.since < HUMAN_WORKING_PRESENCE_TTL_MS,
  );
}

/** Drops Agent presence records whose Instance is no longer live in the focused Channel. */
function keepLiveWorkingCursorAgents(
  state: WorkingCursorState,
  liveInstanceIds: ReadonlySet<string>,
): WorkingCursorState {
  return filterWorkingCursorRecords(
    state,
    (record) => record.actor.kind !== "agent" || liveInstanceIds.has(record.actor.id),
  );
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
  [/^codex\b/i, 1],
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
    if (!isActiveWorkingPresenceVerb(record.verb)) continue;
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

  const minLen = Math.min(previousBody.length, currentBody.length);
  let prefix = 0;
  while (prefix < minLen && previousBody.charCodeAt(prefix) === currentBody.charCodeAt(prefix)) {
    prefix += 1;
  }
  if (prefix > 0 && prefix < currentBody.length) {
    const code = currentBody.charCodeAt(prefix);
    if (code >= 0xdc00 && code <= 0xdfff) prefix -= 1;
  }

  let suffix = 0;
  const maxSuffix = minLen - prefix;
  while (
    suffix < maxSuffix &&
    previousBody.charCodeAt(previousBody.length - 1 - suffix) === currentBody.charCodeAt(currentBody.length - 1 - suffix)
  ) {
    suffix += 1;
  }
  if (suffix > 0 && currentBody.length - suffix < currentBody.length) {
    const code = currentBody.charCodeAt(currentBody.length - suffix);
    if (code >= 0xdc00 && code <= 0xdfff) suffix -= 1;
  }

  const start = prefix >= 4 ? prefix : 0;
  const end = suffix >= 4 && currentBody.length - suffix >= start
    ? currentBody.length - suffix
    : currentBody.length;
  // If an in-place edit only deleted characters (empty span), place the caret at `start`.
  return { start, end };
}

/**
 * Maps a raw Markdown `[rawStart, rawEnd)` edit range onto the concatenated rendered
 * text of its HAST tree by aligning characters forward from the start and backward from
 * the end (skipping raw Markdown syntax such as `#`, `*`, `_`, `` ` ``, extra `\n`, and
 * link destinations). Runs in O(n) with zero extra Markdown parsing.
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
  const clampedStart = Math.max(0, Math.min(rawStart, rawText.length));
  while (r < clampedStart && v < renderedText.length) {
    if (rawText.charCodeAt(r) === renderedText.charCodeAt(v)) {
      r += 1;
      v += 1;
    } else if (renderedText.charCodeAt(v) === 10 && rawText.charCodeAt(r) !== 10) {
      // HAST may insert a single structural newline between elements that wasn't at this raw char.
      v += 1;
    } else {
      r += 1;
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
    if (rawText.charCodeAt(rb) === renderedText.charCodeAt(vb)) {
      rb -= 1;
      vb -= 1;
    } else if (renderedText.charCodeAt(vb) === 10 && rawText.charCodeAt(rb) !== 10) {
      vb -= 1;
    } else {
      rb -= 1;
    }
  }
  const end = Math.max(start, vb + 1);
  return { start, end };
}
function pickPrimaryWorkingCursor(
  records: readonly WorkingPresenceRecord[],
  currentUserId?: string | null,
): WorkingPresenceRecord | null {
  if (records.length === 0) return null;
  const priority = (record: WorkingPresenceRecord): number => {
    if (isWorkingCursorWaitingOnViewer(record, currentUserId)) return 4;
    if (record.verb === "editing") return 3;
    if (record.verb === "writing") return 2;
    if (!isActiveWorkingPresenceVerb(record.verb)) return 0;
    return 1;
  };
  let primary = records[0]!;
  for (let index = 1; index < records.length; index += 1) {
    const candidate = records[index]!;
    if (priority(candidate) > priority(primary) || (priority(candidate) === priority(primary) && candidate.since > primary.since)) {
      primary = candidate;
    }
  }
  return primary;
}

export interface WorkingCursorBlockPresentation {
  readonly text: string;
  readonly actorName: string;
  readonly actorId: string;
  readonly verbText: string;
  readonly waitingOnViewer: boolean;
  readonly color: string;
  readonly actorKind: "agent" | "user";
  /** True when the actor is actively writing/editing/working on the block (renders a blinking inline caret). */
  readonly showCaret: boolean;
  /** Optional active selection start offset when `selectionStart < selectionEnd`. */
  readonly selectionStart?: number;
  /** Optional active selection end offset when `selectionStart < selectionEnd`. */
  readonly selectionEnd?: number;
}

export interface WorkingCursorPresentationOptions {
  readonly resolveActorName?: (record: WorkingPresenceRecord) => string | undefined;
  readonly actorColors?: ReadonlyMap<string, string>;
}

/**
 * Full block-level collaborative cursor presentation (inline breathing caret,
 * persistent flag with avatar + actor name + verb, and waiting highlight) shared
 * by both Agent and Human cursors.
 */
export function workingCursorBlockPresentation(
  records: readonly WorkingPresenceRecord[],
  currentUserId?: string | null,
  options?: WorkingCursorPresentationOptions,
): WorkingCursorBlockPresentation | null {
  const primary = pickPrimaryWorkingCursor(records, currentUserId);
  if (!primary) return null;
  const waitingOnViewer = isWorkingCursorWaitingOnViewer(primary, currentUserId);
  const rawName = resolveWorkingActorDisplayName(primary, options?.resolveActorName);
  let verbText: string;
  switch (primary.verb) {
    case "editing":
      verbText = "正在改";
      break;
    case "writing":
      verbText = "正在写";
      break;
    case "thinking":
      verbText = "思考中";
      break;
    case "tool":
      verbText = primary.object?.trim() ? primary.object.trim().slice(0, 28) : "运行工具";
      break;
    case "reading":
      verbText = "在看";
      break;
    case "waiting":
      verbText = waitingOnViewer ? "在等你" : primary.waitingOn?.kind === "ci" ? "在等 CI" : "等待中";
      break;
    case "idle":
      verbText = "";
      break;
    default:
      verbText = "在干活";
      break;
  }
  const suffix = records.length > 1 ? ` +${records.length - 1}` : "";
  const showCaret = isActiveWorkingPresenceVerb(primary.verb) &&
    primary.verb !== "reading" && primary.verb !== "waiting";
  const primarySelection = extractWorkingPresenceSelection(primary);
  const formattedVerb = verbText ? `${verbText}${suffix}` : suffix.trim();
  return {
    text: formattedVerb ? `${rawName} ${formattedVerb}` : rawName,
    actorName: rawName,
    actorId: primary.actor.id,
    verbText: formattedVerb,
    waitingOnViewer,
    color: workingCursorColor(primary, options?.actorColors),
    actorKind: primary.actor.kind,
    showCaret,
    ...primarySelection,
  };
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

/**
 * True when an Agent's working cursor targets its OWN in-progress work row:
 * the work row already states who is doing what, so the duplicate cursor flag
 * is suppressed (the inline streaming caret inside the work row stays).
 */
export function isCursorOnOwnWorkRow(
  row: { recalledAt?: string; isLiveWork: boolean; senderInstanceId?: string; author?: string },
  record: WorkingPresenceRecord,
): boolean {
  if (!row.isLiveWork || row.recalledAt || record.actor.kind !== "agent") return false;
  if (row.senderInstanceId && record.actor.id === row.senderInstanceId) return true;
  const actorName = record.actor.name?.trim().replace(/^@+/, "");
  return Boolean(actorName && row.author && actorName === row.author.trim());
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
  /** Optional persisted work start ISO timestamp matching the in-document cursor. */
  readonly persistedWorkStartedAt?: string;
  /** Keep structured `action` (e.g. waiting states) ahead of live progress. */
  readonly preferActionFallback?: boolean;
  readonly name: string;
  readonly face: FaceOf;
  readonly action: string;
  readonly blockId: string;
  /** Optional message sequence for jump targets outside the loaded history window. */
  readonly sequence?: number;
  /** Optional test id when the pill represents a merged navigation jump (e.g. `timeline-human-above`). */
  readonly testId?: string;
  /** Optional explicit accessible label override. */
  readonly ariaLabel?: string;
  readonly color: string;
  readonly waitingOnViewer: boolean;
  /** True when the actor is actively mutating/working. */
  readonly active: boolean;
  /** Document-column-relative horizontal offset (px) matching the cursor's in-view X position. */
  readonly anchorX: number;
  readonly since: number;
}

/** Formats the latest concrete tool step from persisted work history (`Tool · detail`), if any. */
export function latestPersistedWorkStepLabel(
  steps: readonly { readonly tool: string; readonly detail?: string }[] | undefined,
): string | undefined {
  if (!steps || steps.length === 0) return undefined;
  const last = steps[steps.length - 1];
  if (!last) return undefined;
  const tool = last.tool.trim();
  const detail = last.detail?.trim();
  if (!tool) return detail || undefined;
  return detail ? `${tool} · ${detail}` : tool;
}

export interface FoldedLiveWorkPresence {
  readonly record: WorkingPresenceRecord;
  readonly hasConcreteAction: boolean;
}

/**
 * Resolves a folded live-work row's presence record anchored onto its host prose block:
 * prefers any active `working_presence` / `instance_live` record, then structured runtime
 * waiting state, then the latest persisted work step — never fabricating a generic
 * `"working"` ("在干活") verb.
 */
export function resolveFoldedLiveWorkPresence(params: {
  readonly instanceId: string;
  readonly label: string;
  readonly targetBlockId: string;
  readonly since: number;
  readonly existing?: WorkingPresenceRecord;
  readonly waiting?: AgentRuntimeWaiting;
  readonly latestStep?: { readonly tool: string; readonly detail?: string };
}): FoldedLiveWorkPresence {
  const { instanceId, label, targetBlockId, since, existing, waiting, latestStep } = params;
  if (existing && isActiveWorkingPresenceVerb(existing.verb)) {
    return {
      record: {
        ...existing,
        actor: { ...existing.actor, name: label },
        blockId: targetBlockId,
      },
      hasConcreteAction: true,
    };
  }
  if (waiting) {
    return {
      record: workingPresenceFromRuntimeWaiting(
        { kind: "agent", id: instanceId, name: label },
        waiting,
        { blockId: targetBlockId },
      ),
      hasConcreteAction: true,
    };
  }
  const stepLabel = latestStep ? latestPersistedWorkStepLabel([latestStep]) : undefined;
  if (stepLabel) {
    return {
      record: {
        actor: { kind: "agent", id: instanceId, name: label },
        verb: "tool",
        object: stepLabel,
        blockId: targetBlockId,
        since,
      },
      hasConcreteAction: true,
    };
  }
  return {
    record: {
      actor: { kind: "agent", id: instanceId, name: label },
      verb: "thinking",
      blockId: targetBlockId,
      since,
    },
    hasConcreteAction: false,
  };
}

/**
 * Replaces dangling agent records whose original live-work row was folded onto a prose
 * block, avoiding duplicate records for the same actor while keeping other records intact.
 */
export function mergeFoldedWorkingCursors(
  workingCursors: readonly WorkingPresenceRecord[],
  foldedByAgent: ReadonlyMap<string, WorkingPresenceRecord>,
): readonly WorkingPresenceRecord[] {
  if (foldedByAgent.size === 0) return workingCursors;
  const merged: WorkingPresenceRecord[] = [];
  const emitted = new Set<string>();
  for (const record of workingCursors) {
    if (record.actor.kind === "agent") {
      const replacement = foldedByAgent.get(record.actor.id);
      if (replacement) {
        if (!emitted.has(record.actor.id)) {
          merged.push(replacement);
          emitted.add(record.actor.id);
        }
        continue;
      }
    }
    merged.push(record);
  }
  for (const [agentId, record] of foldedByAgent) {
    if (!emitted.has(agentId)) merged.push(record);
  }
  return merged;
}

export interface RecentOffscreenUpdate {
  readonly actorKey: string;
  readonly actorKind: "agent" | "user";
  readonly actorId: string;
  readonly name: string;
  readonly face: FaceOf;
  readonly blockId: string;
  readonly direction: "above" | "below";
  readonly kind: "sent" | "edited";
  readonly updatedAt: number;
  readonly anchorX: number;
}

/** True when a presence record represents an update/work worth surfacing at the viewport edge. */
export function isOffscreenNotablePresence(record: WorkingPresenceRecord): boolean {
  if (!isActiveWorkingPresenceVerb(record.verb)) return false;
  // Passive human reading is not an off-viewport update; editing/writing/working is.
  if (record.actor.kind === "user" && record.verb === "reading") return false;
  return true;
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
    const maxX = Math.max(0, availableWidth - width);
    const desiredX = Number.isFinite(item.anchorX) ? Math.max(0, Math.min(maxX, item.anchorX)) : 0;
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
  if (item.waitingOnViewer) return 5;
  if (item.verb === "editing" || item.verb === "writing") return 4;
  if (item.verb === "tool" || item.verb === "thinking") return 3;
  if (item.active) return 2;
  return 1;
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
  readonly persistedWorkStartedAtByInstance?: ReadonlyMap<string, string>;
  readonly noStaticActionAgentIds?: ReadonlySet<string>;
  readonly resolveActor: (actor: { kind: "agent" | "user"; id: string; name?: string }) => { name: string; face: FaceOf };
}): readonly OffscreenActivityItem[] {
  const {
    records,
    recentUpdates,
    direction,
    viewerUserId,
    actorColors,
    anchorXByActor,
    persistedWorkStartedAtByInstance,
    noStaticActionAgentIds,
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
    const suppressStaticAction = Boolean(liveInstanceId && noStaticActionAgentIds?.has(liveInstanceId));
    const action = suppressStaticAction ? "" : formatWorkingCursorAction(record, viewerUserId);
    const persistedWorkStartedAt = liveInstanceId
      ? persistedWorkStartedAtByInstance?.get(liveInstanceId)
      : undefined;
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
        ...(persistedWorkStartedAt ? { persistedWorkStartedAt } : {}),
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
      const color = resolveWorkingCursorColor(
        { kind: update.actorKind, id: update.actorId, name: update.name },
        actorColors,
      );
      byActor.set(update.actorKey, {
        item: {
          actorKey: update.actorKey,
          actorKind: update.actorKind,
          actorId: update.actorId,
          name: update.name,
          face: update.face,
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
 * Splits active records into above / in-view / below buckets using each target block's
 * vertical bounds inside the scroll container, counting distinct blocks at each edge.
 */
export function partitionWorkingCursorsByViewport(
  records: readonly WorkingPresenceRecord[],
  blockBounds: ReadonlyMap<string, BlockVerticalBounds>,
  viewportTop: number,
  viewportBottom: number,
): WorkingCursorViewportPartition {
  const above: WorkingPresenceRecord[] = [];
  const inView: WorkingPresenceRecord[] = [];
  const below: WorkingPresenceRecord[] = [];
  const aboveBlocks = new Set<string>();
  const belowBlocks = new Set<string>();
  const topClippedBlocks = new Set<string>();

  for (const record of records) {
    if (!isActiveWorkingPresenceVerb(record.verb)) continue;
    const bounds = record.blockId ? blockBounds.get(record.blockId) : undefined;
    if (!bounds) {
      inView.push(record);
      continue;
    }
    if (bounds.bottom < viewportTop) {
      above.push(record);
      if (record.blockId) aboveBlocks.add(record.blockId);
    } else if (bounds.top > viewportBottom) {
      below.push(record);
      if (record.blockId) belowBlocks.add(record.blockId);
    } else {
      inView.push(record);
      if (record.blockId && bounds.top < viewportTop - 2 && bounds.bottom > viewportTop + 4) {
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

/** Trailing debounce (ms) absorbing transient cross-block non-writing cursor hops. */
export const WORKING_CURSOR_MOVE_DEBOUNCE_MS = 260;

export interface WorkingCursorTimerScheduler {
  readonly setTimeout: (fn: () => void, ms: number) => unknown;
  readonly clearTimeout: (handle: unknown) => void;
}

interface WorkingCursorStoreOptions {
  now?: () => number;
  /** Cross-block non-writing move trailing debounce in ms (defaults to 260ms; `0` disables). */
  moveDebounceMs?: number;
  /** Optional custom timer scheduler for deterministic virtual-clock tests. */
  scheduler?: WorkingCursorTimerScheduler;
}

const DEFAULT_TIMER_SCHEDULER: WorkingCursorTimerScheduler = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>),
};

const NO_RECORDS: readonly WorkingPresenceRecord[] = [];

type WorkingPresenceSource = "working_presence" | "instance_live";

interface PendingCursorMove {
  readonly handle: unknown;
  readonly record: WorkingPresenceRecord;
  readonly source: WorkingPresenceSource;
}

function shouldApplyCursorMoveImmediately(
  prev: WorkingPresenceRecord | undefined,
  next: WorkingPresenceRecord,
  moveDebounceMs: number,
): boolean {
  if (moveDebounceMs <= 0) return true;
  if (!prev || !prev.blockId) return true;
  if (!next.blockId) return true;
  if (prev.blockId === next.blockId) return true;
  if (next.verb === "writing" || next.verb === "editing") return true;
  return false;
}

/**
 * Lightweight store holding unified `WorkingPresenceRecord`s for the focused Channel,
 * fed by both `working_presence` frames (including late-joiner snapshots) and `instance_live` frames.
 */
export function createWorkingCursorStore(options: WorkingCursorStoreOptions = {}) {
  const now = options.now ?? Date.now;
  const moveDebounceMs = Math.max(0, options.moveDebounceMs ?? WORKING_CURSOR_MOVE_DEBOUNCE_MS);
  const scheduler = options.scheduler ?? DEFAULT_TIMER_SCHEDULER;
  const listeners = new Set<() => void>();
  let state: WorkingCursorState = NO_WORKING_CURSORS;
  let snapshot: readonly WorkingPresenceRecord[] = NO_RECORDS;
  let focusedChannelId: string | null = null;
  let live: { channelId: string | null; ids: ReadonlySet<string> } = { channelId: null, ids: new Set() };
  let knownNames = new Map<string, string>();
  const pendingMoves = new Map<string, PendingCursorMove>();
  const actorSources = new Map<string, WorkingPresenceSource>();

  function cancelPendingMove(key: string): void {
    const existing = pendingMoves.get(key);
    if (!existing) return;
    scheduler.clearTimeout(existing.handle);
    pendingMoves.delete(key);
  }

  function cancelAllPendingMoves(): void {
    for (const existing of pendingMoves.values()) {
      scheduler.clearTimeout(existing.handle);
    }
    pendingMoves.clear();
  }

  function enrichActorName(record: WorkingPresenceRecord): WorkingPresenceRecord {
    if (record.actor.kind !== "agent" || cleanActorNameCandidate(record.actor.name)) return record;
    const known = cleanActorNameCandidate(knownNames.get(record.actor.id));
    if (!known) return record;
    return { ...record, actor: { ...record.actor, name: known } };
  }

  function commit(next: WorkingCursorState): void {
    const pruned = pruneExpiredHumanWorkingPresence(next, now());
    if (pruned === state) return;
    state = pruned;
    for (const key of actorSources.keys()) {
      if (!pruned.records.has(key)) actorSources.delete(key);
    }
    snapshot = pruned.records.size === 0 ? NO_RECORDS : [...pruned.records.values()];
    for (const notify of listeners) notify();
  }

  function applyRecord(record: WorkingPresenceRecord, source: WorkingPresenceSource): void {
    const key = workingPresenceActorKey(record.actor);
    const prev = state.records.get(key);
    if (shouldApplyCursorMoveImmediately(prev, record, moveDebounceMs)) {
      cancelPendingMove(key);
      const nextState = applyWorkingPresenceRecord(state, record);
      if (nextState.records.has(key)) actorSources.set(key, source);
      else actorSources.delete(key);
      commit(nextState);
      return;
    }

    // Trailing debounce: absorb intermediate cross-block hops (A -> B -> C within 260ms)
    // and settle smoothly onto the stable destination block.
    cancelPendingMove(key);
    const expectedChannelId = focusedChannelId;
    const handle = scheduler.setTimeout(() => {
      const pending = pendingMoves.get(key);
      if (!pending || pending.handle !== handle) return;
      pendingMoves.delete(key);
      if (focusedChannelId !== expectedChannelId) return;
      const hydrated = enrichActorName(pending.record);
      const nextState = applyWorkingPresenceRecord(state, hydrated);
      if (nextState.records.has(key)) actorSources.set(key, pending.source);
      else actorSources.delete(key);
      commit(nextState);
    }, moveDebounceMs);
    pendingMoves.set(key, { handle, record, source });
  }

  return {
    /** Accepts a Hub `working_presence` frame (snapshot or incremental delta). */
    receive(frame: unknown): void {
      if (focusedChannelId === null || !isWorkingPresenceFrame(frame) || frame.channelId !== focusedChannelId) return;
      const record = parseWorkingPresenceRecord(frame.record);
      if (!record) return;
      const selection = extractWorkingPresenceSelection(frame.record);
      const enriched: WorkingPresenceRecordWithSelection = {
        ...enrichActorName(record),
        ...selection,
      };
      applyRecord(enriched, "working_presence");
    },
    /** Derives an Agent's working-presence record from an `instance_live` frame. */
    receiveLive(frame: unknown): void {
      if (focusedChannelId === null || !isInstanceLiveFrame(frame) || frame.channelId !== focusedChannelId) return;
      const at = now();
      const key = workingPresenceActorKey({ kind: "agent", id: frame.instanceId });
      const prev = state.records.get(key);
      const pending = pendingMoves.get(key);
      const effectivePrev = pending?.record ?? prev;
      const effectiveSource = pending?.source ?? actorSources.get(key);
      const actorName = cleanActorNameCandidate((frame as { actorName?: string }).actorName)
        ?? cleanActorNameCandidate(knownNames.get(frame.instanceId))
        ?? cleanActorNameCandidate(effectivePrev?.actor.name);
      const derived = workingPresenceFromLiveFrame(frame, effectivePrev?.since ?? at, actorName);
      const hasExplicitLiveTarget = Boolean(
        frame.workingPresence?.blockId || frame.anchorMessageId || frame.replyMessageId,
      );
      // Do not let a fallback-only `instance_live` frame (carrying only an older `replyToMessageId`)
      // snap the cursor backward from a newer block established by `working_presence`.
      const preservePresenceBlock = !hasExplicitLiveTarget
        && Boolean(derived.blockId)
        && effectiveSource === "working_presence"
        && Boolean(effectivePrev?.blockId)
        && derived.blockId !== effectivePrev?.blockId;
      const nextSince = frame.workingPresence?.since
        ?? (effectivePrev && isActiveWorkingPresenceVerb(effectivePrev.verb) && isActiveWorkingPresenceVerb(derived.verb)
          && (effectivePrev.verb === "waiting") === (derived.verb === "waiting")
          ? effectivePrev.since
          : at);
      const nextRecord: WorkingPresenceRecord = {
        ...derived,
        ...(preservePresenceBlock && effectivePrev?.blockId ? { blockId: effectivePrev.blockId } : {}),
        since: nextSince,
      };
      applyRecord(nextRecord, preservePresenceBlock ? "working_presence" : "instance_live");
    },
    focus(channelId: string | null): void {
      if (channelId === focusedChannelId) return;
      cancelAllPendingMoves();
      actorSources.clear();
      focusedChannelId = channelId;
      knownNames = new Map();
      commit(NO_WORKING_CURSORS);
    },
    instances(channelId: string | null, ids: ReadonlySet<string>, names?: ReadonlyMap<string, string>): void {
      live = { channelId, ids };
      if (channelId === focusedChannelId) {
        if (names) {
          knownNames = new Map();
          for (const [id, name] of names) {
            const clean = cleanActorNameCandidate(name);
            if (clean) knownNames.set(id, clean);
          }
        }
        for (const [key, pending] of pendingMoves.entries()) {
          if (pending.record.actor.kind === "agent" && !ids.has(pending.record.actor.id)) {
            cancelPendingMove(key);
          }
        }
        let nextState = keepLiveWorkingCursorAgents(state, ids);
        let backfilled = false;
        for (const [key, record] of nextState.records) {
          const enriched = enrichActorName(record);
          if (enriched !== record) {
            if (!backfilled) {
              nextState = { records: new Map(nextState.records) };
              backfilled = true;
            }
            (nextState.records as Map<string, WorkingPresenceRecord>).set(key, enriched);
          }
        }
        commit(nextState);
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    clear: () => {
      cancelAllPendingMoves();
      actorSources.clear();
      focusedChannelId = null;
      live = { channelId: null, ids: new Set() };
      knownNames = new Map();
      commit(NO_WORKING_CURSORS);
    },
    records: (): readonly WorkingPresenceRecord[] => snapshot,
    recordFor(actor: { kind: "agent" | "user"; id: string }): WorkingPresenceRecord | undefined {
      return state.records.get(workingPresenceActorKey(actor));
    },
    liveIds: (): ReadonlySet<string> => (live.channelId === focusedChannelId ? live.ids : new Set()),
  };
}

export type WorkingCursorStore = ReturnType<typeof createWorkingCursorStore>;
