"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  workingPresenceActorKey,
  type LiveBlockDraftInput,
  type LiveBlockDraftRecord,
  type WorkingPresenceInput,
  type WorkingPresenceRecord,
} from "@xmatrix/protocol";
import type { ChannelLive } from "./channel-live";
import type { LiveBlockDraftStore } from "./live-block-draft-state";
import { cursorElementLookup } from "./working-cursor-elements";
import { createPostPaintScheduler } from "./post-paint-scheduler";
import {
  AUTO_FOLLOW_WORKING_CURSOR,
  isOffscreenNotablePresence,
  partitionWorkingCursorsByViewport,
  resolveRecentOffscreenUpdateActor,
  type BlockVerticalBounds,
  type RecentOffscreenUpdate,
  type RecentOffscreenUpdateRowInput,
  type WorkingCursorStore,
  type WorkingCursorViewportPartition,
} from "./working-cursor-state";

interface WorkingCursorContextValue {
  readonly store: WorkingCursorStore;
  readonly drafts?: LiveBlockDraftStore;
  readonly reportHumanPresence: ChannelLive["reportHumanPresence"];
  readonly sendLiveBlockDraft?: ChannelLive["sendLiveBlockDraft"];
}

export const WorkingCursorContext = createContext<WorkingCursorContextValue | null>(null);

const NO_CURSORS: readonly WorkingPresenceRecord[] = [];
const NO_EVICTED_AGENT_IDS: readonly string[] = [];
const NO_LIVE_DRAFTS: readonly LiveBlockDraftRecord[] = [];
const NO_PARTITION: WorkingCursorViewportPartition = {
  above: [],
  inView: [],
  below: [],
  aboveBlockIds: [],
  belowBlockIds: [],
  topClippedBlockIds: [],
};
const noopUnsubscribe = () => {};

function useWorkingCursorStoreValue<T>(read: (store: WorkingCursorStore) => T, fallback: T): T {
  const ctx = useContext(WorkingCursorContext);
  const subscribe = useCallback(
    (notify: () => void) => (ctx ? ctx.store.subscribe(notify) : noopUnsubscribe),
    [ctx],
  );
  const snapshot = useCallback(() => (ctx ? read(ctx.store) : fallback), [ctx, read, fallback]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** All active working-presence records for the focused Channel (from `working_presence` + `instance_live`). */
export function useWorkingCursors(): readonly WorkingPresenceRecord[] {
  return useWorkingCursorStoreValue(
    useCallback((store: WorkingCursorStore) => store.records(), []),
    NO_CURSORS,
  );
}

/** Agent instance IDs explicitly evicted from the focused Channel via unanchored `verb: "idle"` (e.g. moved to another Channel). */
export function useEvictedWorkingAgentIds(): ReadonlySet<string> | readonly string[] {
  return useWorkingCursorStoreValue<ReadonlySet<string> | readonly string[]>(
    useCallback((store: WorkingCursorStore) => store.evictedAgentIds(), []),
    NO_EVICTED_AGENT_IDS,
  );
}

/** Active working-presence record for one Agent Instance in the focused Channel. */
export function useWorkingCursorForAgent(instanceId: string | undefined): WorkingPresenceRecord | undefined {
  return useWorkingCursorStoreValue(
    useCallback(
      (store: WorkingCursorStore) => (instanceId ? store.recordFor({ kind: "agent", id: instanceId }) : undefined),
      [instanceId],
    ),
    undefined,
  );
}

/** All active transient `channel_live_block_draft` records for the focused Channel. */
export function useLiveBlockDrafts(): readonly LiveBlockDraftRecord[] {
  const ctx = useContext(WorkingCursorContext);
  const subscribe = useCallback(
    (notify: () => void) => (ctx?.drafts ? ctx.drafts.subscribe(notify) : noopUnsubscribe),
    [ctx],
  );
  const snapshot = useCallback(() => (ctx?.drafts ? ctx.drafts.records() : NO_LIVE_DRAFTS), [ctx]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** Sends a transient `user_live_block_draft` frame over the focused Channel socket. */
export function useSendLiveBlockDraft(): (draft: LiveBlockDraftInput) => boolean {
  const ctx = useContext(WorkingCursorContext);
  return useCallback(
    (draft: LiveBlockDraftInput) => (ctx?.sendLiveBlockDraft ? ctx.sendLiveBlockDraft(draft) : false),
    [ctx],
  );
}

/**
 * Returns a deduplicated reporter for the viewing Human's working cursor
 * (`user_working_presence`). Emits immediately on block/verb change and avoids
 * duplicate frames for identical `(blockId, verb)` pairs within a short window.
 */
export function useReportHumanWorkingCursor(): (input: WorkingPresenceInput) => void {
  const ctx = useContext(WorkingCursorContext);
  const lastSentRef = useRef<{ key: string; at: number } | null>(null);
  return useCallback(
    (input: WorkingPresenceInput) => {
      if (!ctx) return;
      const key = `${input.verb}:${input.blockId ?? ""}:${input.object ?? ""}`;
      const now = Date.now();
      const prev = lastSentRef.current;
      // Re-send at most once per 30s for unchanged cursor (keeps 60s Human TTL fresh), immediately on change.
      if (prev && prev.key === key && now - prev.at < 30_000) return;
      if (ctx.reportHumanPresence(input)) {
        lastSentRef.current = { key, at: now };
      }
    },
    [ctx],
  );
}

const NO_RECENT_OFFSCREEN_UPDATES: readonly RecentOffscreenUpdate[] = [];
const RECENT_OFFSCREEN_UPDATE_TTL_MS = 12_000;

export function findBlockElement(scrollRoot: HTMLElement, blockId: string): HTMLElement | null {
  return cursorElementLookup(scrollRoot, 1).block(blockId);
}

export function findCursorElement(scrollRoot: HTMLElement, blockId: string, actorKey: string) {
  const lookup = cursorElementLookup(scrollRoot, 1);
  const blockEl = lookup.block(blockId);
  return { blockEl, caretEl: lookup.caret(blockEl, actorKey) };
}

const SCROLL_MEASURE_MIN_INTERVAL_MS = 96;

interface RowPaddingCache {
  width: number;
  paddingLeft: number;
}

function readCachedRowPaddingLeft(hostRow: HTMLElement, rowWidth: number, cache?: RowPaddingCache): number {
  const roundedWidth = Math.round(rowWidth);
  if (cache && roundedWidth === cache.width) return cache.paddingLeft;
  const paddingLeft = Number.parseFloat(getComputedStyle(hostRow).paddingLeft || "0") || 0;
  if (cache) {
    cache.width = roundedWidth;
    cache.paddingLeft = paddingLeft;
  }
  return paddingLeft;
}

interface GlideOffset {
  readonly dx: number;
  readonly dy: number;
}

const ZERO_GLIDE_OFFSET: GlideOffset = { dx: 0, dy: 0 };

function parseComputedTransformOffset(transform: string): GlideOffset {
  if (!transform || transform === "none") return ZERO_GLIDE_OFFSET;
  if (transform.startsWith("matrix3d(")) {
    const parts = transform.slice(9, -1).split(",");
    if (parts.length === 16) {
      return {
        dx: Number.parseFloat(parts[12]!) || 0,
        dy: Number.parseFloat(parts[13]!) || 0,
      };
    }
  } else if (transform.startsWith("matrix(")) {
    const parts = transform.slice(7, -1).split(",");
    if (parts.length === 6) {
      return {
        dx: Number.parseFloat(parts[4]!) || 0,
        dy: Number.parseFloat(parts[5]!) || 0,
      };
    }
  }
  return ZERO_GLIDE_OFFSET;
}

export function readActiveGlideOffset(
  caretEl: HTMLElement | null,
  observedAnimations?: WeakSet<Animation>,
  onGlideSettled?: () => void,
): GlideOffset {
  if (!caretEl || typeof caretEl.getAnimations !== "function") {
    return ZERO_GLIDE_OFFSET;
  }
  const running = caretEl.getAnimations().filter(
    (anim) => anim.playState === "running" && !("animationName" in anim),
  );
  if (running.length === 0) return ZERO_GLIDE_OFFSET;
  if (observedAnimations && onGlideSettled) {
    for (const anim of running) {
      if (observedAnimations.has(anim)) continue;
      observedAnimations.add(anim);
      void anim.finished.then(onGlideSettled, () => {});
    }
  }
  return parseComputedTransformOffset(getComputedStyle(caretEl).transform);
}

/**
 * Measures the horizontal offset (px) of an actor's in-document cursor flag relative to the
 * document column's content left edge so off-viewport edge pills align with the exact X
 * position the cursor holds while on screen.
 */
function measureBlockCursorAnchorX(
  blockEl: HTMLElement | null,
  caretEl: HTMLElement | null,
  caretRect: DOMRect | undefined,
  glideDx: number,
  rectByElement: Map<HTMLElement, DOMRect>,
  contentLeftByRow: Map<HTMLElement, number>,
  paddingCache?: RowPaddingCache,
): number | undefined {
  if (!caretEl) return undefined;
  const hostRow = blockEl?.classList.contains("app-message-row")
    ? blockEl
    : blockEl?.querySelector<HTMLElement>(":scope > .app-message-row")
      ?? caretEl.closest<HTMLElement>(".app-message-row")
      ?? blockEl;
  if (!hostRow) return undefined;
  // A margin-docked flag shares a fixed X with unrelated rows. Use its actual
  // insertion point when packing the full-size labels at the viewport edge.
  const flagEl = caretEl.querySelector<HTMLElement>(
    '[data-working-cursor-flag="true"]:not([data-margin-docked]):not([data-margin-avatar])',
  ) ?? caretEl;
  const flagRect = flagEl === caretEl && caretRect ? caretRect : flagEl.getBoundingClientRect();
  if (flagRect.width === 0 && flagRect.height === 0) return undefined;
  let contentLeft = contentLeftByRow.get(hostRow);
  if (contentLeft === undefined) {
    let rowRect = rectByElement.get(hostRow);
    if (!rowRect) {
      rowRect = hostRow.getBoundingClientRect();
      rectByElement.set(hostRow, rowRect);
    }
    const paddingLeft = readCachedRowPaddingLeft(hostRow, rowRect.width, paddingCache);
    contentLeft = rowRect.left + paddingLeft;
    contentLeftByRow.set(hostRow, contentLeft);
  }
  return Math.max(0, Math.round(flagRect.left - glideDx - contentLeft));
}

function measureActorCursorRect(
  caretEl: HTMLElement | null,
  hostRect: DOMRect,
  glideDy = 0,
): { bounds: BlockVerticalBounds; rect: DOMRect } | undefined {
  if (!caretEl) return undefined;
  const rect = caretEl.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return undefined;
  return {
    bounds: {
      top: rect.top - glideDy - hostRect.top,
      bottom: rect.bottom - glideDy - hostRect.top,
    },
    rect,
  };
}

function measureBlockSide(
  el: HTMLElement | null,
  hostRect: DOMRect,
  blockId: string,
  indexByBlockId: ReadonlyMap<string, number>,
  getVisibleRange: () => { minVisibleIdx: number; maxVisibleIdx: number },
  rectByElement?: Map<HTMLElement, DOMRect>,
  assumeUnloadedAbove = false,
  assumeUnloadedBelow = false,
): { side: "above" | "inView" | "below"; bounds?: BlockVerticalBounds } {
  if (el) {
    let rect = rectByElement?.get(el);
    if (!rect) {
      rect = el.getBoundingClientRect();
      rectByElement?.set(el, rect);
    }
    const bounds = { top: rect.top - hostRect.top, bottom: rect.bottom - hostRect.top };
    if (bounds.bottom < 0) return { side: "above", bounds };
    if (bounds.top > hostRect.height) return { side: "below", bounds };
    return { side: "inView", bounds };
  }
  const { minVisibleIdx, maxVisibleIdx } = getVisibleRange();
  const idx = indexByBlockId.get(blockId);
  if (idx !== undefined && maxVisibleIdx >= 0) {
    if (idx < minVisibleIdx) return { side: "above", bounds: { top: -100, bottom: -50 } };
    if (idx > maxVisibleIdx) return { side: "below", bounds: { top: hostRect.height + 50, bottom: hostRect.height + 100 } };
  }
  // When only the recent history window is loaded (`hasOlderMessages`), an existing blockId
  // absent from `rows` belongs to older history above the viewport.
  if (idx === undefined && assumeUnloadedAbove && maxVisibleIdx >= 0) {
    return { side: "above", bounds: { top: -100, bottom: -50 } };
  }
  // When a live "writing" presence frame arrives for a brand-new tail block before its row
  // mounts while the reader is scrolled up, surface it as a below-viewport indicator instead
  // of silently treating it as inView.
  if (idx === undefined && assumeUnloadedBelow && maxVisibleIdx >= 0) {
    return { side: "below", bounds: { top: hostRect.height + 50, bottom: hostRect.height + 100 } };
  }
  return { side: "inView" };
}

function visibleRowIndexRange(
  scrollRoot: HTMLElement,
  hostRect: DOMRect,
  indexByBlockId: ReadonlyMap<string, number>,
): { minVisibleIdx: number; maxVisibleIdx: number } {
  let minVisibleIdx = Number.POSITIVE_INFINITY;
  let maxVisibleIdx = -1;
  const listRoot = scrollRoot.querySelector<HTMLElement>('[data-testid="virtuoso-item-list"]');
  const nodes = listRoot
    ? listRoot.querySelectorAll<HTMLElement>("[data-timeline-row-id]")
    : scrollRoot.querySelectorAll<HTMLElement>("[data-timeline-row-id]");
  for (const node of nodes) {
    if (!listRoot && node.closest(".app-message-timeline-opening-tail")) continue;
    const rowId = node.getAttribute("data-timeline-row-id");
    if (!rowId) continue;
    const idx = indexByBlockId.get(rowId);
    if (idx === undefined) continue;
    const rect = node.getBoundingClientRect();
    if (rect.top > hostRect.bottom) break;
    if (rect.bottom >= hostRect.top) {
      if (idx < minVisibleIdx) minVisibleIdx = idx;
      if (idx > maxVisibleIdx) maxVisibleIdx = idx;
    }
  }
  return { minVisibleIdx, maxVisibleIdx };
}

function partitionSignature(part: WorkingCursorViewportPartition): string {
  const encodeRecords = (list: readonly WorkingPresenceRecord[]) => list
    .map((rec) => {
      const actorKey = workingPresenceActorKey(rec.actor);
      const x = Math.round(part.anchorXByActor?.get(actorKey) ?? 0);
      return `${actorKey}|${rec.actor.name ?? ""}|${rec.blockId ?? ""}|${rec.charOffset ?? ""}:${rec.charEnd ?? ""}|${rec.verb}|${rec.object ?? ""}|${rec.waitingOn?.kind ?? ""}:${rec.waitingOn?.id ?? ""}|${x}`;
    })
    .join(";");
  return [
    encodeRecords(part.above),
    encodeRecords(part.below),
    part.topClippedBlockIds.join(","),
    String(part.inView.length),
  ].join("\n");
}

function buildRowBlockIndex(
  rows: readonly { id: string; messageId?: string }[],
  blockAliases?: ReadonlyMap<string, string>,
): Map<string, number> {
  const indexByBlockId = new Map<string, number>();
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;
    indexByBlockId.set(row.id, i);
    if (row.messageId) indexByBlockId.set(row.messageId, i);
  }
  if (blockAliases) {
    for (const [aliasId, hostId] of blockAliases) {
      if (indexByBlockId.has(aliasId)) continue;
      const hostIdx = indexByBlockId.get(hostId);
      if (hostIdx !== undefined) indexByBlockId.set(aliasId, hostIdx);
    }
  }
  return indexByBlockId;
}

function sameRowBlockIndex(
  prev: ReadonlyMap<string, number>,
  next: ReadonlyMap<string, number>,
): boolean {
  if (prev.size !== next.size) return false;
  for (const [key, value] of next) {
    if (prev.get(key) !== value) return false;
  }
  return true;
}

/**
 * Measures where each active working cursor's target block sits relative to `scrollRoot`
 * (combining exact DOM bounds for mounted rows and timeline index order for Virtuoso-virtualized
 * off-screen rows) without ever auto-scrolling the viewport.
 */
export function useWorkingCursorViewportPartition(
  scrollRoot: HTMLElement | null,
  rows: readonly { id: string; messageId?: string }[],
  records: readonly WorkingPresenceRecord[],
  options: {
    channelId?: string | null;
    excludeUserId?: string;
    hasOlderMessages?: boolean;
    blockAliases?: ReadonlyMap<string, string>;
  } = {},
): WorkingCursorViewportPartition {
  const [partition, setPartition] = useState<WorkingCursorViewportPartition>(NO_PARTITION);
  const channelId = options.channelId ?? null;
  const excludeUserId = options.excludeUserId;
  const hasOlderMessages = Boolean(options.hasOlderMessages);
  const blockAliases = options.blockAliases;
  const anchorCacheRef = useRef<Map<string, { blockId: string; x: number }>>(new Map());
  const cachedScrollRootRef = useRef<HTMLElement | null>(null);
  const cachedChannelIdRef = useRef<string | null>(null);
  const rowIndexStateRef = useRef<{ map: Map<string, number>; version: number }>({
    map: new Map(),
    version: 0,
  });
  const nextIndexMap = buildRowBlockIndex(rows, blockAliases);
  if (!sameRowBlockIndex(rowIndexStateRef.current.map, nextIndexMap)) {
    rowIndexStateRef.current = {
      map: nextIndexMap,
      version: rowIndexStateRef.current.version + 1,
    };
  }
  const rowIndexVersion = rowIndexStateRef.current.version;
  const scrollScheduleRef = useRef<(() => void) | null>(null);
  const resizeMeasureRef = useRef<(() => void) | null>(null);
  const hasRelevantCursors = records.some(
    (record) => isOffscreenNotablePresence(record)
      && !(record.actor.kind === "user" && excludeUserId && record.actor.id === excludeUserId),
  );

  // Bind scroll and ResizeObserver once per scrollRoot so incoming messages or
  // cursor moves do not recreate ResizeObserver (which fires a redundant initial
  // W3C observe callback even when scrollRoot's dimensions did not change).
  useEffect(() => {
    if (!scrollRoot || !hasRelevantCursors) return;
    const scheduleMeasure = () => scrollScheduleRef.current?.();
    scrollRoot.addEventListener("scroll", scheduleMeasure, { passive: true });
    let lastWidth = Math.round(scrollRoot.clientWidth);
    let lastHeight = Math.round(scrollRoot.clientHeight);
    const observer = typeof ResizeObserver === "function"
      ? new ResizeObserver((entries) => {
          const rect = entries[0]?.contentRect;
          const nextWidth = rect ? Math.round(rect.width) : Math.round(scrollRoot.clientWidth);
          const nextHeight = rect ? Math.round(rect.height) : Math.round(scrollRoot.clientHeight);
          if (nextWidth === lastWidth && nextHeight === lastHeight) return;
          lastWidth = nextWidth;
          lastHeight = nextHeight;
          resizeMeasureRef.current?.();
        })
      : null;
    observer?.observe(scrollRoot);
    // A comment fold moves the caret without scrolling, resizing the viewport
    // or receiving another presence frame. Read its new position after layout.
    const folds = new MutationObserver(scheduleMeasure);
    folds.observe(scrollRoot, {
      subtree: true,
      attributeFilter: ["data-comment-body-clamped", "data-hidden-count"],
    });
    return () => {
      folds.disconnect();
      scrollRoot.removeEventListener("scroll", scheduleMeasure);
      observer?.disconnect();
    };
  }, [scrollRoot, hasRelevantCursors]);

  useEffect(() => {
    if (cachedScrollRootRef.current !== scrollRoot || cachedChannelIdRef.current !== channelId) {
      cachedScrollRootRef.current = scrollRoot;
      cachedChannelIdRef.current = channelId;
      anchorCacheRef.current.clear();
    }
    const relevant = records.filter(
      (record) => isOffscreenNotablePresence(record)
        && !(record.actor.kind === "user" && excludeUserId && record.actor.id === excludeUserId),
    );
    if (!scrollRoot || relevant.length === 0) {
      scrollScheduleRef.current = null;
      resizeMeasureRef.current = null;
      setPartition(NO_PARTITION);
      return;
    }

    const indexByBlockId = rowIndexStateRef.current.map;
    let disposed = false;
    let portalRetryCount = 0;
    const paddingCache: RowPaddingCache = { width: -1, paddingLeft: 0 };
    const observedAnimations = new WeakSet<Animation>();
    const onGlideSettled = () => {
      if (!disposed) scheduler.schedule();
    };
    const measure = () => {
      scheduler.markRan();
      const hostRect = scrollRoot.getBoundingClientRect();
      const bounds = new Map<string, BlockVerticalBounds>();
      const actorBounds = new Map<string, BlockVerticalBounds>();
      const rectByElement = new Map<HTMLElement, DOMRect>();
      const contentLeftByRow = new Map<HTMLElement, number>();
      const lookup = cursorElementLookup(scrollRoot, relevant.length);
      const seen = new Set<string>();
      // Compute mounted visible row range lazily — only if at least one cursor's
      // target block is unmounted (virtualized offscreen).
      let cachedVisibleRange: { minVisibleIdx: number; maxVisibleIdx: number } | null = null;
      const getVisibleRange = () => {
        if (cachedVisibleRange === null) {
          cachedVisibleRange = visibleRowIndexRange(scrollRoot, hostRect, indexByBlockId);
        }
        return cachedVisibleRange;
      };
      const anchorXByActor = new Map<string, number>();
      let needsPortalRetry = false;

      for (const record of relevant) {
        if (!record.blockId) continue;
        const blockEl = lookup.block(record.blockId);
        if (!seen.has(record.blockId)) {
          seen.add(record.blockId);
          const assumeUnloadedAbove = hasOlderMessages && record.verb !== "writing";
          const distanceFromBottom = scrollRoot.scrollHeight - scrollRoot.scrollTop - scrollRoot.clientHeight;
          const assumeUnloadedBelow = record.verb === "writing" && distanceFromBottom > 60;
          const measured = measureBlockSide(
            blockEl,
            hostRect,
            record.blockId,
            indexByBlockId,
            getVisibleRange,
            rectByElement,
            assumeUnloadedAbove,
            assumeUnloadedBelow,
          );
          if (measured.bounds) bounds.set(record.blockId, measured.bounds);
        }
        const actorKey = workingPresenceActorKey(record.actor);
        const caretEl = lookup.caret(blockEl, actorKey);
        const glideOffset = readActiveGlideOffset(caretEl, observedAnimations, onGlideSettled);
        const cursorMeasured = measureActorCursorRect(caretEl, hostRect, glideOffset.dy);
        if (cursorMeasured) actorBounds.set(actorKey, cursorMeasured.bounds);
        const measuredX = measureBlockCursorAnchorX(
          blockEl,
          caretEl,
          cursorMeasured?.rect,
          glideOffset.dx,
          rectByElement,
          contentLeftByRow,
          paddingCache,
        );
        if (measuredX !== undefined) {
          anchorCacheRef.current.set(actorKey, { blockId: record.blockId, x: measuredX });
          anchorXByActor.set(actorKey, measuredX);
        } else {
          if (blockEl !== null) {
            needsPortalRetry = true;
          }
          const cached = anchorCacheRef.current.get(actorKey);
          if (cached && cached.blockId === record.blockId) {
            anchorXByActor.set(actorKey, cached.x);
          } else {
            if (cached) anchorCacheRef.current.delete(actorKey);
            anchorXByActor.set(actorKey, 0);
          }
        }
      }

      const base = partitionWorkingCursorsByViewport(relevant, bounds, 0, hostRect.height, actorBounds);
      const next: WorkingCursorViewportPartition = { ...base, anchorXByActor };
      if (AUTO_FOLLOW_WORKING_CURSOR) {
        const firstOffscreen = next.aboveBlockIds[0] ?? next.belowBlockIds[0];
        if (firstOffscreen) {
          document.getElementById(`message:${firstOffscreen}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
      setPartition((prev) => (partitionSignature(prev) === partitionSignature(next) ? prev : next));
      if (needsPortalRetry && portalRetryCount < 3) {
        portalRetryCount += 1;
        scheduler.enqueue();
      }
    };

    const scheduler = createPostPaintScheduler(measure, SCROLL_MEASURE_MIN_INTERVAL_MS);
    scrollScheduleRef.current = scheduler.schedule;
    resizeMeasureRef.current = measure;

    if (typeof requestAnimationFrame === "function") {
      scheduler.enqueue();
    } else {
      measure();
    }
    return () => {
      disposed = true;
      if (scrollScheduleRef.current === scheduler.schedule) scrollScheduleRef.current = null;
      if (resizeMeasureRef.current === measure) resizeMeasureRef.current = null;
      scheduler.cancel();
    };
  }, [scrollRoot, channelId, rowIndexVersion, records, excludeUserId, hasOlderMessages]);

  return partition;
}

export interface RecentOffscreenRowSnapshot extends RecentOffscreenUpdateRowInput {
  readonly id: string;
  readonly messageId?: string;
  readonly body: string;
  readonly editedAt?: string;
  readonly recalledAt?: string;
  readonly isEvent?: boolean;
  readonly folded?: unknown;
  readonly isLiveWork?: boolean;
}

type PendingOffscreenPulse = Omit<RecentOffscreenUpdate, "direction" | "anchorX">;

/**
 * Tracks brief off-viewport new messages and in-place edits from other Humans or AI Agents
 * so even fast updates without a persistent `working_presence` record surface as sliding
 * edge avatars until scrolled into view or expired.
 */
export function useRecentOffscreenUpdates(params: {
  readonly channelId: string | null | undefined;
  readonly opening: boolean;
  readonly scrollRoot: HTMLElement | null;
  readonly rows: readonly RecentOffscreenRowSnapshot[];
  readonly blockAliases?: ReadonlyMap<string, string>;
  readonly currentUserIdentityId: string;
}): readonly RecentOffscreenUpdate[] {
  const { channelId, opening, scrollRoot, rows, blockAliases, currentUserIdentityId } = params;
  const [updates, setUpdates] = useState<readonly RecentOffscreenUpdate[]>(NO_RECENT_OFFSCREEN_UPDATES);
  const seenRef = useRef<{
    channelId: string | null;
    initialized: boolean;
    firstRowId: string | undefined;
    byId: Map<string, { body: string; editedAt?: string }>;
  }>({ channelId: null, initialized: false, firstRowId: undefined, byId: new Map() });
  const pulsesRef = useRef<Map<string, PendingOffscreenPulse>>(new Map());

  const projectPulses = useCallback((root: HTMLElement | null, currentRows: readonly RecentOffscreenRowSnapshot[]) => {
    const now = Date.now();
    for (const [key, pulse] of pulsesRef.current) {
      if (now - pulse.updatedAt >= RECENT_OFFSCREEN_UPDATE_TTL_MS) pulsesRef.current.delete(key);
    }
    if (!root || pulsesRef.current.size === 0) {
      setUpdates((prev) => (prev.length === 0 ? prev : NO_RECENT_OFFSCREEN_UPDATES));
      return;
    }
    const indexByBlockId = buildRowBlockIndex(currentRows, blockAliases);
    const hostRect = root.getBoundingClientRect();
    const rectByElement = new Map<HTMLElement, DOMRect>();
    const contentLeftByRow = new Map<HTMLElement, number>();
    const paddingCache: RowPaddingCache = { width: -1, paddingLeft: 0 };
    let cachedVisibleRange: { minVisibleIdx: number; maxVisibleIdx: number } | null = null;
    const getVisibleRange = () => {
      if (cachedVisibleRange === null) {
        cachedVisibleRange = visibleRowIndexRange(root, hostRect, indexByBlockId);
      }
      return cachedVisibleRange;
    };
    const lookup = cursorElementLookup(root, pulsesRef.current.size);
    const next: RecentOffscreenUpdate[] = [];
    for (const [key, pulse] of pulsesRef.current) {
      const blockEl = lookup.block(pulse.blockId);
      const measured = measureBlockSide(blockEl, hostRect, pulse.blockId, indexByBlockId, getVisibleRange, rectByElement);
      if (measured.side === "inView") {
        pulsesRef.current.delete(key);
        continue;
      }
      const caretEl = lookup.caret(blockEl, pulse.actorKey);
      const glideOffset = readActiveGlideOffset(caretEl);
      const anchorX = measureBlockCursorAnchorX(
        blockEl,
        caretEl,
        undefined,
        glideOffset.dx,
        rectByElement,
        contentLeftByRow,
        paddingCache,
      ) ?? 0;
      next.push({ ...pulse, direction: measured.side, anchorX });
    }
    setUpdates((prev) => {
      if (prev.length === next.length && prev.every((item, i) => {
        const cand = next[i]!;
        return item.actorKey === cand.actorKey
          && item.blockId === cand.blockId
          && item.direction === cand.direction
          && item.kind === cand.kind
          && Math.round(item.anchorX) === Math.round(cand.anchorX);
      })) {
        return prev;
      }
      return next.length === 0 ? NO_RECENT_OFFSCREEN_UPDATES : next;
    });
  }, [blockAliases]);

  useEffect(() => {
    const normalizedChannel = channelId ?? null;
    if (opening || seenRef.current.channelId !== normalizedChannel) {
      seenRef.current = { channelId: normalizedChannel, initialized: false, firstRowId: undefined, byId: new Map() };
      pulsesRef.current.clear();
      setUpdates(NO_RECENT_OFFSCREEN_UPDATES);
    }
    if (!normalizedChannel || opening) return;

    const seen = seenRef.current;
    if (!seen.initialized) {
      seen.initialized = true;
      seen.firstRowId = rows[0]?.id;
      seen.byId.clear();
      for (const row of rows) {
        const key = row.messageId || row.id;
        seen.byId.set(key, { body: row.body, editedAt: row.editedAt });
      }
      return;
    }

    const oldFirstIdx = seen.firstRowId ? rows.findIndex((row) => row.id === seen.firstRowId) : -1;
    const prependedOlderCount = oldFirstIdx > 0 ? oldFirstIdx : 0;
    const now = Date.now();

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i]!;
      const blockId = row.messageId || row.id;
      const prev = seen.byId.get(blockId);
      seen.byId.set(blockId, { body: row.body, editedAt: row.editedAt });

      // Skip rows prepended by older-history paging.
      if (!prev && i < prependedOlderCount) continue;
      if (row.folded || row.isEvent || row.recalledAt || row.isLiveWork) continue;

      const isNew = !prev;
      const isEdited = Boolean(prev && (prev.editedAt !== row.editedAt || prev.body !== row.body));
      if (!isNew && !isEdited) continue;

      const kind: "sent" | "edited" = isEdited ? "edited" : "sent";
      const actor = resolveRecentOffscreenUpdateActor(row, kind, currentUserIdentityId);
      if (!actor) continue;
      pulsesRef.current.set(actor.actorKey, {
        ...actor,
        blockId,
        kind,
        updatedAt: now,
      });
    }
    seen.firstRowId = rows[0]?.id;
    // Virtuoso receives a row before it mounts it. Wait one frame to check
    // the viewport so a visible reply never needs a temporary "below" pill.
    // Rows still outside the virtual window use the existing index fallback.
    if (!scrollRoot || !pulsesRef.current.size || typeof requestAnimationFrame !== "function") {
      projectPulses(scrollRoot, rows);
      return;
    }
    const frame = requestAnimationFrame(() => projectPulses(scrollRoot, rows));
    return () => cancelAnimationFrame(frame);
  }, [channelId, opening, rows, scrollRoot, currentUserIdentityId, projectPulses]);

  useEffect(() => {
    if (!channelId || opening || !scrollRoot || updates.length === 0) return;
    let rafId: number | null = null;
    const schedule = () => {
      if (rafId !== null) return;
      const flush = () => {
        rafId = null;
        projectPulses(scrollRoot, rows);
      };
      rafId = typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(flush)
        : window.setTimeout(flush, 16);
    };
    const nextExpiryMs = Math.max(
      250,
      Math.min(
        ...Array.from(pulsesRef.current.values(), (pulse) => RECENT_OFFSCREEN_UPDATE_TTL_MS - (Date.now() - pulse.updatedAt)),
      ),
    );
    const timer = window.setTimeout(() => projectPulses(scrollRoot, rows), nextExpiryMs);
    scrollRoot.addEventListener("scroll", schedule, { passive: true });
    const resize = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
    const list = scrollRoot.querySelector('[data-testid="virtuoso-item-list"]');
    resize?.observe(scrollRoot);
    if (list) resize?.observe(list);
    return () => {
      window.clearTimeout(timer);
      resize?.disconnect();
      scrollRoot.removeEventListener("scroll", schedule);
      if (rafId !== null) {
        if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
        else window.clearTimeout(rafId);
      }
    };
  }, [channelId, opening, scrollRoot, rows, updates, projectPulses]);

  return updates;
}
