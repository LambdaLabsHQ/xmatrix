import {
  HUMAN_WORKING_PRESENCE_TTL_MS,
  isActiveWorkingPresenceVerb,
  parseWorkingPresenceRecord,
  workingPresenceActorKey,
  workingPresenceFromLiveFrame,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import type { HumanWorkingPresenceMessage } from "@xmatrix/protocol/connections/human";
import { isInstanceLiveFrame } from "./instance-live-state";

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
  if (!isActiveWorkingPresenceVerb(record.verb)) {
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
  "#3668c4", // Codex cobalt blue
  "#287f62", // Cursor emerald green
  "#7c4fb3", // Gemini violet purple
  "#c04372", // Grok crimson magenta
  "#4d7226", // forest olive
  "#1c7487", // ocean cyan
  "#8f5b22", // burnt umber
] as const;

const VENDOR_PREFERRED_SLOTS: ReadonlyArray<readonly [RegExp, number]> = [
  [/^claude\b/i, 0],
  [/^codex\b/i, 1],
  [/^cursor\b/i, 2],
  [/^gemini\b/i, 3],
  [/^grok\b/i, 4],
];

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
    const preferred = preferredWorkingCursorSlot(actorKey, record.actor.name);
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

/**
 * Finds the common prefix length between a block's pre-edit text and its current text
 * so in-place appends/rewrites tint only the newly written segment (e.g. `2.4 ✓`).
 */
export function collaborativeInkStartOffset(previousBody: string | undefined, currentBody: string): number {
  if (!previousBody || previousBody === currentBody) return 0;
  const max = Math.min(previousBody.length, currentBody.length);
  let idx = 0;
  while (idx < max && previousBody.charCodeAt(idx) === currentBody.charCodeAt(idx)) {
    idx += 1;
  }
  // If almost the whole line changed (prefix < 4 chars), tint the full rewritten text.
  return idx >= 4 && idx < currentBody.length ? idx : 0;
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
  readonly waitingOnViewer: boolean;
  readonly color: string;
  readonly actorKind: "agent" | "user";
  /** True when the actor is actively writing/editing/working on the block (renders a blinking inline caret). */
  readonly showCaret: boolean;
}

export interface WorkingCursorPresentationOptions {
  readonly resolveActorName?: (record: WorkingPresenceRecord) => string | undefined;
  readonly actorColors?: ReadonlyMap<string, string>;
}

const RAW_WORKING_ACTOR_ID_RE = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?::\S+)?|user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/iu;

function cleanActorNameCandidate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const cleaned = value.trim().replace(/^@+/, "");
  if (!cleaned || RAW_WORKING_ACTOR_ID_RE.test(cleaned)) return undefined;
  return cleaned;
}

/**
 * Resolves a human-readable display name for a working-presence actor and
 * guarantees raw channel/instance UUIDs (`d2efd7ec-...:8`) never leak into UI.
 */
export function resolveWorkingActorDisplayName(
  record: WorkingPresenceRecord,
  resolveActorName?: (record: WorkingPresenceRecord) => string | undefined,
): string {
  return (
    cleanActorNameCandidate(record.actor.name)
    ?? cleanActorNameCandidate(resolveActorName?.(record))
    ?? cleanActorNameCandidate(record.actor.id)
    ?? (record.actor.kind === "user" ? "Member" : "Agent")
  );
}

/**
 * Full block-level collaborative cursor presentation (left vertical bar color,
 * top-left flag text, waiting highlight, and inline blinking caret flag) shared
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
    case "reading":
      verbText = "在看";
      break;
    case "waiting":
      verbText = waitingOnViewer ? "在等你" : primary.waitingOn?.kind === "ci" ? "在等 CI" : "等待中";
      break;
    default:
      verbText = "在干活";
      break;
  }
  const suffix = records.length > 1 ? ` +${records.length - 1}` : "";
  const showCaret = primary.verb !== "reading" && primary.verb !== "waiting";
  return {
    text: `${rawName} ${verbText}${suffix}`,
    actorName: rawName,
    waitingOnViewer,
    color: workingCursorColor(primary, options?.actorColors),
    actorKind: primary.actor.kind,
    showCaret,
  };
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
    if (!isActiveWorkingPresenceVerb(record.verb) || !record.blockId) continue;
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

const NO_RECORDS: readonly WorkingPresenceRecord[] = [];

/**
 * Lightweight store holding unified `WorkingPresenceRecord`s for the focused Channel,
 * fed by both `working_presence` frames (including late-joiner snapshots) and `instance_live` frames.
 */
export function createWorkingCursorStore(options: WorkingCursorStoreOptions = {}) {
  const now = options.now ?? Date.now;
  const listeners = new Set<() => void>();
  let state: WorkingCursorState = NO_WORKING_CURSORS;
  let snapshot: readonly WorkingPresenceRecord[] = NO_RECORDS;
  let focusedChannelId: string | null = null;
  let live: { channelId: string | null; ids: ReadonlySet<string> } = { channelId: null, ids: new Set() };
  let knownNames = new Map<string, string>();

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
    snapshot = pruned.records.size === 0 ? NO_RECORDS : [...pruned.records.values()];
    for (const notify of listeners) notify();
  }

  return {
    /** Accepts a Hub `working_presence` frame (snapshot or incremental delta). */
    receive(frame: unknown): void {
      if (focusedChannelId === null || !isWorkingPresenceFrame(frame) || frame.channelId !== focusedChannelId) return;
      const record = parseWorkingPresenceRecord(frame.record);
      if (!record) return;
      commit(applyWorkingPresenceRecord(state, enrichActorName(record)));
    },
    /** Derives an Agent's working-presence record from an `instance_live` frame. */
    receiveLive(frame: unknown): void {
      if (focusedChannelId === null || !isInstanceLiveFrame(frame) || frame.channelId !== focusedChannelId) return;
      const at = now();
      const key = workingPresenceActorKey({ kind: "agent", id: frame.instanceId });
      const prev = state.records.get(key);
      const actorName = cleanActorNameCandidate((frame as { actorName?: string }).actorName)
        ?? cleanActorNameCandidate(knownNames.get(frame.instanceId))
        ?? cleanActorNameCandidate(prev?.actor.name);
      const derived = workingPresenceFromLiveFrame(frame, prev?.since ?? at, actorName);
      const nextSince = frame.workingPresence?.since
        ?? (prev && isActiveWorkingPresenceVerb(prev.verb) && isActiveWorkingPresenceVerb(derived.verb)
          && (prev.verb === "waiting") === (derived.verb === "waiting")
          ? prev.since
          : at);
      commit(applyWorkingPresenceRecord(state, { ...derived, since: nextSince }));
    },
    focus(channelId: string | null): void {
      if (channelId === focusedChannelId) return;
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
