import {
  wcAssignCursorColors,
  wcCleanActorName,
  wcFormatAction,
  wcFormatElapsed,
  wcIsOpaqueActorId,
  wcIsWaitingOnViewer,
  wcLayoutOffscreenCursorOffsets,
  wcMapRawRangeToRendered,
  wcReconcileEvictions,
  wcResolveActorDisplayName,
  wcResolveCursorColor,
  wcResolveRecentOffscreenActor,
  wcSortOffscreenItems,
} from "#mbt/dashboard_models";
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
  return wcIsWaitingOnViewer(
    record.verb,
    record.waitingOn?.kind ?? "",
    record.waitingOn?.id ?? "",
    currentUserId ?? "",
  );
}

/**
 * Formats a concise human-readable action phrase (`verb + object`) for one working cursor.
 * Any unknown future verb renders cleanly as "在干活" so newer runtimes never break older UIs.
 */
export function formatWorkingCursorAction(
  record: WorkingPresenceRecord,
  currentUserId?: string | null,
  locale: "en" | "zh" = "zh",
): string {
  if (locale === "en") {
    const obj = (record.object ?? "").trim();
    const hasObj = obj.length > 0;
    switch (record.verb) {
      case "editing": return hasObj ? `Editing · ${obj}` : "Editing";
      case "writing": return hasObj ? `Writing · ${obj}` : "Writing";
      case "tool": return hasObj ? obj : "Running tool";
      case "thinking": return "Thinking";
      case "reading": return hasObj ? `Viewing · ${obj}` : "Viewing";
      case "waiting": {
        if (isWorkingCursorWaitingOnViewer(record, currentUserId)) {
          return hasObj ? `Waiting on you · ${obj}` : "Waiting on you";
        }
        const kind = record.waitingOn?.kind ?? "";
        if (kind === "ci") return hasObj ? `Waiting on ${obj}` : "Waiting on CI";
        if (kind === "agent") return hasObj ? `Waiting on ${obj}` : "Waiting on peer";
        if (kind === "user") return hasObj ? `Waiting on others · ${obj}` : "Waiting on others";
        return hasObj ? `Waiting on ${obj}` : "Waiting";
      }
      case "idle": return "Idle";
      default: return hasObj ? `Working · ${obj}` : "Working";
    }
  }
  return wcFormatAction(
    record.verb,
    record.object ?? "",
    record.waitingOn?.kind ?? "",
    record.waitingOn?.id ?? "",
    currentUserId ?? "",
  );
}

/**
 * True when `value` is an internal UUID / channel-instance identifier (such as
 * `d2efd7ec-f81b-21e8-0d96-169886005dad:8`) that must never be shown as a human-facing
 * cursor flag label.
 */
export function isOpaqueWorkingActorId(value: string | null | undefined): boolean {
  return wcIsOpaqueActorId(value ?? "");
}

function cleanActorNameCandidate(value: string | null | undefined): string | undefined {
  return wcCleanActorName(value ?? "");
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
  return wcResolveActorDisplayName(
    resolveActorName?.(record) ?? "",
    record.actor.name ?? "",
    record.actor.id,
    record.actor.kind === "user",
  );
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
  const inputs = records.map((record) => ({
    actorKey: workingPresenceActorKey(record.actor),
    isAgent: record.actor.kind === "agent",
    isActive: isActiveWorkingPresenceVerb(record.verb),
    since: record.since,
    resolvedName: options?.resolveActorName?.(record) ?? "",
    actorName: record.actor.name ?? "",
    actorId: record.actor.id,
  }));
  const colors = new Map<string, string>();
  for (const entry of wcAssignCursorColors(inputs)) {
    colors.set(entry.actorKey, entry.color);
  }
  return colors;
}

/** Resolves one actor's ink color, preferring the channel's collision-free color map. */
export function resolveWorkingCursorColor(
  actor: { kind: "agent" | "user"; id: string; name?: string },
  actorColors?: ReadonlyMap<string, string>,
): string {
  const key = workingPresenceActorKey(actor);
  return actorColors?.get(key) ?? wcResolveCursorColor(key, actor.name ?? "");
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
  return cursorInkSpanBounds(currentBody.length, prefix, suffix);
}

/**
 * Maps a raw Markdown `[rawStart, rawEnd)` edit range onto the concatenated rendered
 * text of its HAST tree by aligning characters forward from the start and backward from
 * the end. Runs in O(n) with zero extra Markdown parsing.
 */
export function mapRawRangeToRendered(
  rawText: string,
  renderedText: string,
  rawStart: number,
  rawEnd: number,
): CollaborativeInkRange {
  const mapped = wcMapRawRangeToRendered(rawText, renderedText, rawStart, rawEnd);
  return { start: mapped.start, end: mapped.end };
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
      color: resolveWorkingCursorColor(record.actor, options?.actorColors),
      actorId: record.actor.id,
      actorKind: record.actor.kind,
      label: resolveWorkingActorDisplayName(record, options?.resolveActorName),
    });
  }
  return ranges;
}

/** Formats elapsed time since `since` ms into compact `12s` / `3m 15s` / `1h 5m`. */
export function formatWorkingCursorElapsed(since: number, now: number): string {
  return wcFormatElapsed(since, now);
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
  const resolved = wcResolveRecentOffscreenActor({
    isEdited: kind === "edited",
    own: Boolean(row.own),
    senderKind: row.senderKind ?? "",
    senderId: row.senderId ?? "",
    senderInstanceId: row.senderInstanceId ?? "",
    author: row.author,
    hasEditedBy: Boolean(row.editedBy),
    editedByKind: row.editedBy?.kind ?? "",
    editedByUserId: row.editedBy?.userId ?? "",
    editedByIdentityId: row.editedBy?.identityId ?? "",
    editedByInstanceId: row.editedBy?.instanceId ?? "",
    editedByLabel: row.editedBy?.label ?? "",
    editedByAgentName: row.editedBy?.agentName ?? "",
    currentUserIdentityId,
  });
  if (!resolved) return null;
  return {
    actorKey: resolved.actorKey,
    actorKind: resolved.actorKind === "agent" ? "agent" : "user",
    actorId: resolved.actorId,
    name: resolved.name,
    ...(resolved.keepRowFace ? { face: row.face } : {}),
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
  const entries = items.map((item, priority) => {
    const width = Math.max(0, item.width);
    return {
      key: item.key,
      width,
      desiredX: cursorClampAnchorX(item.anchorX, width, availableWidth),
      priority,
    };
  });
  const laidOut = wcLayoutOffscreenCursorOffsets(entries, availableWidth, gap);
  for (const o of laidOut.offsets) {
    offsets.set(o.key, o.x);
  }
  return { positioned: laidOut.positioned, offsets };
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
  readonly locale?: "en" | "zh";
}): readonly OffscreenActivityItem[] {
  const {
    records,
    recentUpdates,
    direction,
    viewerUserId,
    actorColors,
    anchorXByActor,
    resolveActor,
    locale,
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
    const action = formatWorkingCursorAction(record, viewerUserId, locale);
    const preferActionFallback = record.verb === "waiting";
    const color = resolveWorkingCursorColor(
      { kind: record.actor.kind, id: record.actor.id, name: displayName },
      actorColors,
    );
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
        anchorX: anchorXByActor?.get(actorKey) ?? 0,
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
          action: locale === "en"
            ? (update.kind === "edited" ? "Just edited" : "Just added a block")
            : (update.kind === "edited" ? "刚改了内容" : "刚添加了区块"),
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

  const values = [...byActor.values()];
  const sortedIndices = wcSortOffscreenItems(
    values.map((entry, index) => ({
      index,
      priority: cursorOffscreenPriority(entry.item.waitingOnViewer, entry.verb, entry.item.active),
      since: entry.item.since,
      actorKey: entry.item.actorKey,
    })),
  );
  return sortedIndices.map((idx) => values[idx]!.item);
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

interface WorkingCursorStoreOptions {
  now?: () => number;
}

/**
 * Single-stream functional channel attention reader fed EXCLUSIVELY by Hub's
 * authoritative `working_presence` frames (`createChannelFrameStream`).
 */
export function createWorkingCursorStore(options: WorkingCursorStoreOptions = {}) {
  let live: { channelId: string | null; ids: ReadonlySet<string>; rosterKnown: boolean } = {
    channelId: null,
    ids: new Set(),
    rosterKnown: false,
  };
  let knownNames = new Map<string, string>();
  const emptyEvictedAgents: ReadonlySet<string> = new Set();
  let evictedAgents: ReadonlySet<string> = emptyEvictedAgents;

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
    evictedAgents = next.size === 0 ? emptyEvictedAgents : next;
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
      evictedAgents = emptyEvictedAgents;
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
        const reconciled = wcReconcileEvictions(
          [...evictedAgents],
          prevIds !== undefined,
          prevIds ? [...prevIds] : [],
          [...ids],
        );
        if (reconciled.changed) {
          evictedAgents = reconciled.evictedIds.length === 0
            ? emptyEvictedAgents
            : new Set(reconciled.evictedIds);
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
      evictedAgents = emptyEvictedAgents;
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
