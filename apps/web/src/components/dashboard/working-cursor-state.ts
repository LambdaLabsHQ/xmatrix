import {
  HUMAN_WORKING_PRESENCE_TTL_MS,
  isActiveWorkingPresenceVerb,
  parseWorkingPresenceRecord,
  workingPresenceActorKey,
  workingPresenceFromLiveFrame,
  workingPresenceFromRuntimeWaiting,
  type AgentRuntimeWaiting,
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

export interface WorkingCursorState {
  readonly records: ReadonlyMap<string, WorkingPresenceRecord>;
}

export const NO_WORKING_CURSORS: WorkingCursorState = { records: new Map() };

export function isWorkingPresenceFrame(value: unknown): value is HumanWorkingPresenceMessage {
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
export function keepLiveWorkingCursorAgents(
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
    }
  }

  return {
    above,
    inView,
    below,
    aboveBlockIds: [...aboveBlocks],
    belowBlockIds: [...belowBlocks],
  };
}

/**
 * Merges live working-presence records with fallback `AgentRuntimeWaiting` states
 * from channel presence so Agents waiting on CI / background tasks always appear
 * even before any `live_output` frame arrives.
 */
export function mergeWorkingPresenceWithRuntimeWaiting(
  liveRecords: readonly WorkingPresenceRecord[],
  waitingAgents: readonly {
    instanceId: string;
    name?: string;
    waiting: AgentRuntimeWaiting;
    blockId?: string;
  }[],
): readonly WorkingPresenceRecord[] {
  const byKey = new Map<string, WorkingPresenceRecord>();
  for (const record of liveRecords) {
    if (!isActiveWorkingPresenceVerb(record.verb)) continue;
    byKey.set(workingPresenceActorKey(record.actor), record);
  }
  for (const item of waitingAgents) {
    const key = workingPresenceActorKey({ kind: "agent", id: item.instanceId });
    if (byKey.has(key)) continue;
    byKey.set(
      key,
      workingPresenceFromRuntimeWaiting(
        { kind: "agent", id: item.instanceId, ...(item.name ? { name: item.name } : {}) },
        item.waiting,
        { blockId: item.blockId },
      ),
    );
  }
  return [...byKey.values()];
}

/** Maps active Agent working cursors by target `blockId` for document-body thin accent side lines. */
export function activeAgentCursorsByBlock(
  records: readonly WorkingPresenceRecord[],
): ReadonlyMap<string, readonly WorkingPresenceRecord[]> {
  const grouped = new Map<string, WorkingPresenceRecord[]>();
  for (const record of records) {
    if (record.actor.kind !== "agent" || !isActiveWorkingPresenceVerb(record.verb) || !record.blockId) continue;
    const list = grouped.get(record.blockId);
    if (list) list.push(record);
    else grouped.set(record.blockId, [record]);
  }
  return grouped;
}

export interface WorkingCursorStoreOptions {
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
      commit(applyWorkingPresenceRecord(state, record));
    },
    /** Derives an Agent's working-presence record from an `instance_live` frame. */
    receiveLive(frame: unknown): void {
      if (focusedChannelId === null || !isInstanceLiveFrame(frame) || frame.channelId !== focusedChannelId) return;
      const at = now();
      const key = workingPresenceActorKey({ kind: "agent", id: frame.instanceId });
      const prev = state.records.get(key);
      const derived = workingPresenceFromLiveFrame(frame, prev?.since ?? at, prev?.actor.name);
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
      commit(NO_WORKING_CURSORS);
    },
    instances(channelId: string | null, ids: ReadonlySet<string>): void {
      live = { channelId, ids };
      if (channelId === focusedChannelId) {
        commit(keepLiveWorkingCursorAgents(state, ids));
      }
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    clear: () => {
      focusedChannelId = null;
      live = { channelId: null, ids: new Set() };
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
