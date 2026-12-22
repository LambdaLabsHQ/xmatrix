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
const NO_RECENT_OFFSCREEN_UPDATES: readonly RecentOffscreenUpdate[] = [];
const RECENT_OFFSCREEN_UPDATE_TTL_MS = 12_000;
const SCROLL_MEASURE_MIN_INTERVAL_MS = 96;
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
  const subscribe = useCallback((notify: () => void) => (ctx ? ctx.store.subscribe(notify) : noopUnsubscribe), [ctx]);
  const snapshot = useCallback(() => (ctx ? read(ctx.store) : fallback), [ctx, read, fallback]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

const readRecords = (store: WorkingCursorStore) => store.records();
const readEvictedAgentIds = (store: WorkingCursorStore) => store.evictedAgentIds();

export function useWorkingCursors(): readonly WorkingPresenceRecord[] {
  return useWorkingCursorStoreValue(readRecords, NO_CURSORS);
}

export function useEvictedWorkingAgentIds(): ReadonlySet<string> | readonly string[] {
  return useWorkingCursorStoreValue<ReadonlySet<string> | readonly string[]>(readEvictedAgentIds, NO_EVICTED_AGENT_IDS);
}

export function useWorkingCursorForAgent(instanceId: string | undefined): WorkingPresenceRecord | undefined {
  return useWorkingCursorStoreValue(
    useCallback((store: WorkingCursorStore) => (instanceId ? store.recordFor({
      kind: "agent",
      id: instanceId,
    }) : undefined), [instanceId]),
    undefined,
  );
}

export function useLiveBlockDrafts(): readonly LiveBlockDraftRecord[] {
  const ctx = useContext(WorkingCursorContext);
  const subscribe = useCallback((notify: () => void) => (ctx?.drafts ? ctx.drafts.subscribe(notify) : noopUnsubscribe), [ctx]);
  const snapshot = useCallback(() => (ctx?.drafts ? ctx.drafts.records() : NO_LIVE_DRAFTS), [ctx]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function useSendLiveBlockDraft(): (draft: LiveBlockDraftInput) => boolean {
  const ctx = useContext(WorkingCursorContext);
  return useCallback((draft: LiveBlockDraftInput) => (ctx?.sendLiveBlockDraft ? ctx.sendLiveBlockDraft(draft) : false), [ctx]);
}

export function useReportHumanWorkingCursor(): (input: WorkingPresenceInput) => void {
  const ctx = useContext(WorkingCursorContext);
  const lastSentRef = useRef<{ key: string; at: number } | null>(null);
  return useCallback((input: WorkingPresenceInput) => {
    if (!ctx) return;
    const key = `${input.verb}:${input.blockId ?? ""}:${input.object ?? ""}`;
    const now = Date.now();
    const prev = lastSentRef.current;
    if (prev && prev.key === key && now - prev.at < 30_000) return;
    if (ctx.reportHumanPresence(input)) lastSentRef.current = { key, at: now };
  }, [ctx]);
}

export function findBlockElement(scrollRoot: HTMLElement, blockId: string): HTMLElement | null {
  return cursorElementLookup(scrollRoot, 1).block(blockId);
}

export function findCursorElement(scrollRoot: HTMLElement, blockId: string, actorKey: string) {
  const lookup = cursorElementLookup(scrollRoot, 1);
  const blockEl = lookup.block(blockId);
  return { blockEl, caretEl: lookup.caret(blockEl, actorKey) };
}

interface RowPaddingCache {
  width: number;
  paddingLeft: number;
}
interface GlideOffset {
  readonly dx: number;
  readonly dy: number;
}
const ZERO_GLIDE_OFFSET: GlideOffset = { dx: 0, dy: 0 };

function parseComputedTransformOffset(transform: string): GlideOffset {
  if (!transform || transform === "none") return ZERO_GLIDE_OFFSET;
  const is3d = transform.startsWith("matrix3d(");
  if (!is3d && !transform.startsWith("matrix(")) return ZERO_GLIDE_OFFSET;
  const parts = transform.slice(is3d ? 9 : 7, -1).split(",");
  const expected = is3d ? 16 : 6;
  if (parts.length !== expected) return ZERO_GLIDE_OFFSET;
  const dxIdx = is3d ? 12 : 4;
  return { dx: Number.parseFloat(parts[dxIdx]!) || 0, dy: Number.parseFloat(parts[dxIdx + 1]!) || 0 };
}

export function readActiveGlideOffset(
  caretEl: HTMLElement | null,
  observedAnimations?: WeakSet<Animation>,
  onGlideSettled?: () => void,
): GlideOffset {
  if (!caretEl || typeof caretEl.getAnimations !== "function") return ZERO_GLIDE_OFFSET;
  const running = caretEl.getAnimations().filter((anim) => anim.playState === "running" && !("animationName" in anim));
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

function visibleRowIndexRange(
  scrollRoot: HTMLElement,
  hostRect: DOMRect,
  indexByBlockId: ReadonlyMap<string, number>,
) {
  let minVisibleIdx = Number.POSITIVE_INFINITY;
  let maxVisibleIdx = -1;
  const listRoot = scrollRoot.querySelector<HTMLElement>('[data-testid="virtuoso-item-list"]');
  const nodes = (listRoot ?? scrollRoot).querySelectorAll<HTMLElement>("[data-timeline-row-id]");
  for (const node of nodes) {
    if (!listRoot && node.closest(".app-message-timeline-opening-tail")) continue;
    const rowId = node.getAttribute("data-timeline-row-id");
    const idx = rowId ? indexByBlockId.get(rowId) : undefined;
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

function createViewportMeasureCtx(
  scrollRoot: HTMLElement,
  indexByBlockId: ReadonlyMap<string, number>,
  hintCount: number,
  paddingCache: RowPaddingCache = { width: -1, paddingLeft: 0 },
) {
  const hostRect = scrollRoot.getBoundingClientRect();
  const rectByElement = new Map<HTMLElement, DOMRect>();
  const contentLeftByRow = new Map<HTMLElement, number>();
  const lookup = cursorElementLookup(scrollRoot, hintCount);
  let cachedVisibleRange: { minVisibleIdx: number; maxVisibleIdx: number } | null = null;
  const getVisibleRange = () => (cachedVisibleRange ??= visibleRowIndexRange(scrollRoot, hostRect, indexByBlockId));

  const getRect = (el: HTMLElement): DOMRect => {
    let rect = rectByElement.get(el);
    if (!rect) {
      rect = el.getBoundingClientRect();
      rectByElement.set(el, rect);
    }
    return rect;
  };

  const measureBlockSide = (
    el: HTMLElement | null,
    blockId: string,
    assumeUnloadedAbove = false,
    assumeUnloadedBelow = false,
  ): { side: "above" | "inView" | "below"; bounds?: BlockVerticalBounds } => {
    if (el) {
      const rect = getRect(el);
      const bounds = { top: rect.top - hostRect.top, bottom: rect.bottom - hostRect.top };
      return {
        side: bounds.bottom < 0 ? "above" : bounds.top > hostRect.height ? "below" : "inView",
        bounds,
      };
    }
    const { minVisibleIdx, maxVisibleIdx } = getVisibleRange();
    if (maxVisibleIdx < 0) return { side: "inView" };
    const idx = indexByBlockId.get(blockId);
    if ((idx !== undefined && idx < minVisibleIdx) || (idx === undefined && assumeUnloadedAbove)) {
      return { side: "above", bounds: { top: -100, bottom: -50 } };
    }
    if ((idx !== undefined && idx > maxVisibleIdx) || (idx === undefined && assumeUnloadedBelow)) {
      return { side: "below", bounds: { top: hostRect.height + 50, bottom: hostRect.height + 100 } };
    }
    return { side: "inView" };
  };

  const measureAnchorX = (
    blockEl: HTMLElement | null,
    caretEl: HTMLElement | null,
    caretRect: DOMRect | undefined,
    glideDx: number,
  ): number | undefined => {
    if (!caretEl) return undefined;
    const hostRow = blockEl?.classList.contains("app-message-row")
      ? blockEl
      : blockEl?.querySelector<HTMLElement>(":scope > .app-message-row")
        ?? caretEl.closest<HTMLElement>(".app-message-row")
        ?? blockEl;
    if (!hostRow) return undefined;
    const flagEl = caretEl.querySelector<HTMLElement>(
      '[data-working-cursor-flag="true"]:not([data-margin-docked]):not([data-margin-avatar])',
    ) ?? caretEl;
    const flagRect = flagEl === caretEl && caretRect ? caretRect : flagEl.getBoundingClientRect();
    if (flagRect.width === 0 && flagRect.height === 0) return undefined;
    let contentLeft = contentLeftByRow.get(hostRow);
    if (contentLeft === undefined) {
      const rowRect = getRect(hostRow);
      const roundedWidth = Math.round(rowRect.width);
      if (roundedWidth !== paddingCache.width) {
        paddingCache.width = roundedWidth;
        paddingCache.paddingLeft = Number.parseFloat(getComputedStyle(hostRow).paddingLeft || "0") || 0;
      }
      contentLeft = rowRect.left + paddingCache.paddingLeft;
      contentLeftByRow.set(hostRow, contentLeft);
    }
    return Math.max(0, Math.round(flagRect.left - glideDx - contentLeft));
  };

  const measureCursorRect = (caretEl: HTMLElement | null, glideDy = 0) => {
    if (!caretEl) return undefined;
    const rect = caretEl.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return undefined;
    return {
      bounds: { top: rect.top - glideDy - hostRect.top, bottom: rect.bottom - glideDy - hostRect.top },
      rect,
    };
  };

  return { hostRect, lookup, measureBlockSide, measureAnchorX, measureCursorRect };
}

function partitionSignature(part: WorkingCursorViewportPartition): string {
  const encode = (list: readonly WorkingPresenceRecord[]) => list.map((rec) => {
    const actorKey = workingPresenceActorKey(rec.actor);
    const x = Math.round(part.anchorXByActor?.get(actorKey) ?? 0);
    return `${actorKey}|${rec.actor.name ?? ""}|${rec.blockId ?? ""}|${rec.charOffset ?? ""}:${rec.charEnd ?? ""}|${rec.verb}|${rec.object ?? ""}|${rec.waitingOn?.kind ?? ""}:${rec.waitingOn?.id ?? ""}|${x}`;
  }).join(";");
  return `${encode(part.above)}\n${encode(part.below)}\n${part.topClippedBlockIds.join(",")}\n${part.inView.length}`;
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
  for (const [aliasId, hostId] of blockAliases ?? []) {
    if (indexByBlockId.has(aliasId)) continue;
    const hostIdx = indexByBlockId.get(hostId);
    if (hostIdx !== undefined) indexByBlockId.set(aliasId, hostIdx);
  }
  return indexByBlockId;
}

function sameRowBlockIndex(prev: ReadonlyMap<string, number>, next: ReadonlyMap<string, number>): boolean {
  if (prev.size !== next.size) return false;
  for (const [key, value] of next) if (prev.get(key) !== value) return false;
  return true;
}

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
  const anchorCacheRef = useRef<Map<string, { blockId: string; x: number }>>(new Map());
  const scopeRef = useRef<{
    root: HTMLElement | null;
    channelId: string | null
  }>({
    root: null,
    channelId: null,
  });
  const rowIndexStateRef = useRef<{
    map: Map<string, number>;
    version: number
  }>({
    map: new Map(),
    version: 0,
  });
  const nextIndexMap = buildRowBlockIndex(rows, options.blockAliases);
  if (!sameRowBlockIndex(rowIndexStateRef.current.map, nextIndexMap)) {
    rowIndexStateRef.current = { map: nextIndexMap, version: rowIndexStateRef.current.version + 1 };
  }
  const rowIndexVersion = rowIndexStateRef.current.version;
  const scrollScheduleRef = useRef<(() => void) | null>(null);
  const resizeMeasureRef = useRef<(() => void) | null>(null);
  const hasRelevantCursors = records.some(
    (record) => isOffscreenNotablePresence(record) && !(record.actor.kind === "user" && excludeUserId && record.actor.id === excludeUserId),
  );

  useEffect(() => {
    if (!scrollRoot || !hasRelevantCursors) return;
    const scheduleMeasure = () => scrollScheduleRef.current?.();
    scrollRoot.addEventListener("scroll", scheduleMeasure, { passive: true });
    let lastW = Math.round(scrollRoot.clientWidth);
    let lastH = Math.round(scrollRoot.clientHeight);
    const observer = typeof ResizeObserver === "function"
      ? new ResizeObserver((entries) => {
          const rect = entries[0]?.contentRect;
          const nextW = Math.round(rect ? rect.width : scrollRoot.clientWidth);
          const nextH = Math.round(rect ? rect.height : scrollRoot.clientHeight);
          if (nextW === lastW && nextH === lastH) return;
          lastW = nextW;
          lastH = nextH;
          resizeMeasureRef.current?.();
        })
      : null;
    observer?.observe(scrollRoot);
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
    if (scopeRef.current.root !== scrollRoot || scopeRef.current.channelId !== channelId) {
      scopeRef.current = { root: scrollRoot, channelId };
      anchorCacheRef.current.clear();
    }
    const relevant = records.filter(
      (record) => isOffscreenNotablePresence(record) && !(record.actor.kind === "user" && excludeUserId && record.actor.id === excludeUserId),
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
    const onGlideSettled = () => { if (!disposed) scheduler.schedule(); };
    const measure = () => {
      scheduler.markRan();
      const ctx = createViewportMeasureCtx(scrollRoot, indexByBlockId, relevant.length, paddingCache);
      const bounds = new Map<string, BlockVerticalBounds>();
      const actorBounds = new Map<string, BlockVerticalBounds>();
      const seen = new Set<string>();
      const anchorXByActor = new Map<string, number>();
      let needsPortalRetry = false;

      for (const record of relevant) {
        if (!record.blockId) continue;
        const blockEl = ctx.lookup.block(record.blockId);
        if (!seen.has(record.blockId)) {
          seen.add(record.blockId);
          const distanceFromBottom = scrollRoot.scrollHeight - scrollRoot.scrollTop - scrollRoot.clientHeight;
          const measured = ctx.measureBlockSide(
            blockEl, record.blockId,
            hasOlderMessages && record.verb !== "writing",
            record.verb === "writing" && distanceFromBottom > 60,
          );
          if (measured.bounds) bounds.set(record.blockId, measured.bounds);
        }
        const actorKey = workingPresenceActorKey(record.actor);
        const caretEl = ctx.lookup.caret(blockEl, actorKey);
        const glide = readActiveGlideOffset(caretEl, observedAnimations, onGlideSettled);
        const cursorMeasured = ctx.measureCursorRect(caretEl, glide.dy);
        if (cursorMeasured) actorBounds.set(actorKey, cursorMeasured.bounds);
        const measuredX = ctx.measureAnchorX(blockEl, caretEl, cursorMeasured?.rect, glide.dx);
        if (measuredX !== undefined) {
          anchorCacheRef.current.set(actorKey, { blockId: record.blockId, x: measuredX });
          anchorXByActor.set(actorKey, measuredX);
        } else {
          if (blockEl !== null) needsPortalRetry = true;
          const cached = anchorCacheRef.current.get(actorKey);
          if (cached && cached.blockId === record.blockId) anchorXByActor.set(actorKey, cached.x);
          else {
            if (cached) anchorCacheRef.current.delete(actorKey);
            anchorXByActor.set(actorKey, 0);
          }
        }
      }

      const next: WorkingCursorViewportPartition = {
        ...partitionWorkingCursorsByViewport(relevant, bounds, 0, ctx.hostRect.height, actorBounds),
        anchorXByActor,
      };
      if (AUTO_FOLLOW_WORKING_CURSOR) {
        const firstOffscreen = next.aboveBlockIds[0] ?? next.belowBlockIds[0];
        if (firstOffscreen) document.getElementById(`message:${firstOffscreen}`)?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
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
    if (typeof requestAnimationFrame === "function") scheduler.enqueue();
    else measure();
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
    byId: Map<string, { body: string; editedAt?: string }>
  }>({
    channelId: null, initialized: false, firstRowId: undefined, byId: new Map(),
  });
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
    const ctx = createViewportMeasureCtx(root, buildRowBlockIndex(currentRows, blockAliases), pulsesRef.current.size);
    const next: RecentOffscreenUpdate[] = [];
    for (const [key, pulse] of pulsesRef.current) {
      const blockEl = ctx.lookup.block(pulse.blockId);
      const measured = ctx.measureBlockSide(blockEl, pulse.blockId);
      if (measured.side === "inView") {
        pulsesRef.current.delete(key);
        continue;
      }
      const caretEl = ctx.lookup.caret(blockEl, pulse.actorKey);
      const anchorX = ctx.measureAnchorX(blockEl, caretEl, undefined, readActiveGlideOffset(caretEl).dx) ?? 0;
      next.push({ ...pulse, direction: measured.side, anchorX });
    }
    setUpdates((prev) => (
      prev.length === next.length && prev.every((item, i) => {
        const cand = next[i]!;
        return item.actorKey === cand.actorKey && item.blockId === cand.blockId
          && item.direction === cand.direction && item.kind === cand.kind
          && Math.round(item.anchorX) === Math.round(cand.anchorX);
      }) ? prev : (next.length === 0 ? NO_RECENT_OFFSCREEN_UPDATES : next)
    ));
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
      for (const row of rows) seen.byId.set(row.messageId || row.id, {
        body: row.body,
        editedAt: row.editedAt,
      });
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
      if ((!prev && i < prependedOlderCount) || row.folded || row.isEvent || row.recalledAt || row.isLiveWork) continue;
      const isEdited = Boolean(prev && (prev.editedAt !== row.editedAt || prev.body !== row.body));
      if (prev && !isEdited) continue;
      const kind: "sent" | "edited" = isEdited ? "edited" : "sent";
      const actor = resolveRecentOffscreenUpdateActor(row, kind, currentUserIdentityId);
      if (actor) pulsesRef.current.set(actor.actorKey, { ...actor, blockId, kind, updatedAt: now });
    }
    seen.firstRowId = rows[0]?.id;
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
      rafId = typeof requestAnimationFrame === "function" ? requestAnimationFrame(flush) : window.setTimeout(flush, 16);
    };
    const nextExpiryMs = Math.max(
      250,
      Math.min(...Array.from(pulsesRef.current.values(), (p) => RECENT_OFFSCREEN_UPDATE_TTL_MS - (Date.now() - p.updatedAt))),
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
