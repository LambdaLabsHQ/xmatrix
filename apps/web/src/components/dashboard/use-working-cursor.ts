"use client";

import {
  wceDiffRecentOffscreenRows,
  wceMeasureBlockSide,
  wceParseTransformOffset,
  wcePartitionSignature,
  wceReconcileOffscreenPulses,
  wceShouldReportPresence,
} from "#mbt/component_engines";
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
  above: [], inView: [], below: [], aboveBlockIds: [], belowBlockIds: [], topClippedBlockIds: [],
};
const noopUnsubscribe = () => {};

function useWorkingCursorStoreValue<T>(read: (store: WorkingCursorStore) => T, fallback: T): T {
  const ctx = useContext(WorkingCursorContext);
  const subscribe = useCallback((notify: () => void) => (ctx ? ctx.store.subscribe(notify) : noopUnsubscribe), [ctx]);
  const snapshot = useCallback(() => (ctx ? read(ctx.store) : fallback), [ctx, read, fallback]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

export function useWorkingCursors(): readonly WorkingPresenceRecord[] {
  return useWorkingCursorStoreValue(useCallback((store: WorkingCursorStore) => store.records(), []), NO_CURSORS);
}

export function useEvictedWorkingAgentIds(): ReadonlySet<string> | readonly string[] {
  return useWorkingCursorStoreValue<ReadonlySet<string> | readonly string[]>(
    useCallback((store: WorkingCursorStore) => store.evictedAgentIds(), []),
    NO_EVICTED_AGENT_IDS,
  );
}

export function useWorkingCursorForAgent(instanceId: string | undefined): WorkingPresenceRecord | undefined {
  return useWorkingCursorStoreValue(
    useCallback((store: WorkingCursorStore) => (instanceId ? store.recordFor({ kind: "agent", id: instanceId }) : undefined), [instanceId]),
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
    const now = Date.now();
    const prev = lastSentRef.current;
    const plan = JSON.parse(wceShouldReportPresence(
      input.verb, input.blockId ?? "", input.object ?? "", Boolean(prev), prev?.key ?? "", prev?.at ?? 0, now,
    )) as { key: string; shouldSend: boolean };
    if (plan.shouldSend && ctx.reportHumanPresence(input)) {
      lastSentRef.current = { key: plan.key, at: now };
    }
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

interface RowPaddingCache { width: number; paddingLeft: number; }
interface GlideOffset { readonly dx: number; readonly dy: number; }
const ZERO_GLIDE_OFFSET: GlideOffset = { dx: 0, dy: 0 };

function readCachedRowPaddingLeft(hostRow: HTMLElement, rowWidth: number, cache?: RowPaddingCache): number {
  const roundedWidth = Math.round(rowWidth);
  if (cache && roundedWidth === cache.width) return cache.paddingLeft;
  const paddingLeft = Number.parseFloat(getComputedStyle(hostRow).paddingLeft || "0") || 0;
  if (cache) { cache.width = roundedWidth; cache.paddingLeft = paddingLeft; }
  return paddingLeft;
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
      if (!observedAnimations.has(anim)) {
        observedAnimations.add(anim);
        void anim.finished.then(onGlideSettled, () => {});
      }
    }
  }
  return JSON.parse(wceParseTransformOffset(getComputedStyle(caretEl).transform)) as GlideOffset;
}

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
    : blockEl?.querySelector<HTMLElement>(":scope > .app-message-row") ?? caretEl.closest<HTMLElement>(".app-message-row") ?? blockEl;
  if (!hostRow) return undefined;
  const flagEl = caretEl.querySelector<HTMLElement>('[data-working-cursor-flag="true"]:not([data-margin-docked]):not([data-margin-avatar])') ?? caretEl;
  const flagRect = flagEl === caretEl && caretRect ? caretRect : flagEl.getBoundingClientRect();
  if (flagRect.width === 0 && flagRect.height === 0) return undefined;
  let contentLeft = contentLeftByRow.get(hostRow);
  if (contentLeft === undefined) {
    let rowRect = rectByElement.get(hostRow);
    if (!rowRect) { rowRect = hostRow.getBoundingClientRect(); rectByElement.set(hostRow, rowRect); }
    contentLeft = rowRect.left + readCachedRowPaddingLeft(hostRow, rowRect.width, paddingCache);
    contentLeftByRow.set(hostRow, contentLeft);
  }
  return Math.max(0, Math.round(flagRect.left - glideDx - contentLeft));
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
  let elTop = 0;
  let elBottom = 0;
  if (el) {
    let rect = rectByElement?.get(el);
    if (!rect) { rect = el.getBoundingClientRect(); rectByElement?.set(el, rect); }
    elTop = rect.top;
    elBottom = rect.bottom;
  }
  const vis = el ? { minVisibleIdx: 0, maxVisibleIdx: -1 } : getVisibleRange();
  const idx = el ? undefined : indexByBlockId.get(blockId);
  const res = JSON.parse(wceMeasureBlockSide(JSON.stringify({
    hasEl: Boolean(el), hostTop: hostRect.top, hostHeight: hostRect.height, elTop, elBottom,
    hasIdx: idx !== undefined, idx: idx ?? -1,
    minVisibleIdx: Number.isFinite(vis.minVisibleIdx) ? vis.minVisibleIdx : 2147483647,
    maxVisibleIdx: vis.maxVisibleIdx, assumeUnloadedAbove, assumeUnloadedBelow,
  }))) as { side: "above" | "inView" | "below"; hasBounds: boolean; top?: number; bottom?: number };
  return res.hasBounds ? { side: res.side, bounds: { top: res.top!, bottom: res.bottom! } } : { side: res.side };
}

function visibleRowIndexRange(scrollRoot: HTMLElement, hostRect: DOMRect, indexByBlockId: ReadonlyMap<string, number>) {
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

function partitionSignature(part: WorkingCursorViewportPartition): string {
  const mapList = (list: readonly WorkingPresenceRecord[]) => list.map((rec) => {
    const actorKey = workingPresenceActorKey(rec.actor);
    return {
      actorKey, actorName: rec.actor.name ?? "", blockId: rec.blockId ?? "",
      charOffset: rec.charOffset !== undefined ? String(rec.charOffset) : "",
      charEnd: rec.charEnd !== undefined ? String(rec.charEnd) : "",
      verb: rec.verb, object: rec.object ?? "",
      waitingKind: rec.waitingOn?.kind ?? "", waitingId: rec.waitingOn?.id ?? "",
      anchorX: part.anchorXByActor?.get(actorKey) ?? 0,
    };
  });
  return wcePartitionSignature(JSON.stringify({
    above: mapList(part.above), below: mapList(part.below),
    topClippedBlockIds: part.topClippedBlockIds, inViewCount: part.inView.length,
  }));
}

function buildRowBlockIndex(rows: readonly { id: string; messageId?: string }[], blockAliases?: ReadonlyMap<string, string>) {
  const indexByBlockId = new Map<string, number>();
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;
    indexByBlockId.set(row.id, i);
    if (row.messageId) indexByBlockId.set(row.messageId, i);
  }
  if (blockAliases) {
    for (const [aliasId, hostId] of blockAliases) {
      if (!indexByBlockId.has(aliasId)) {
        const hostIdx = indexByBlockId.get(hostId);
        if (hostIdx !== undefined) indexByBlockId.set(aliasId, hostIdx);
      }
    }
  }
  return indexByBlockId;
}

export function useWorkingCursorViewportPartition(
  scrollRoot: HTMLElement | null,
  rows: readonly { id: string; messageId?: string }[],
  records: readonly WorkingPresenceRecord[],
  options: { channelId?: string | null; excludeUserId?: string; hasOlderMessages?: boolean; blockAliases?: ReadonlyMap<string, string> } = {},
): WorkingCursorViewportPartition {
  const [partition, setPartition] = useState<WorkingCursorViewportPartition>(NO_PARTITION);
  const channelId = options.channelId ?? null;
  const excludeUserId = options.excludeUserId;
  const hasOlderMessages = Boolean(options.hasOlderMessages);
  const anchorCacheRef = useRef<Map<string, { blockId: string; x: number }>>(new Map());
  const cachedRef = useRef<{ root: HTMLElement | null; channelId: string | null }>({ root: null, channelId: null });
  const rowIndexStateRef = useRef<{ map: Map<string, number>; version: number }>({ map: new Map(), version: 0 });
  const nextIndexMap = buildRowBlockIndex(rows, options.blockAliases);
  const prevMap = rowIndexStateRef.current.map;
  let sameIndex = prevMap.size === nextIndexMap.size;
  if (sameIndex) { for (const [k, v] of nextIndexMap) { if (prevMap.get(k) !== v) { sameIndex = false; break; } } }
  if (!sameIndex) rowIndexStateRef.current = { map: nextIndexMap, version: rowIndexStateRef.current.version + 1 };
  const rowIndexVersion = rowIndexStateRef.current.version;
  const scrollScheduleRef = useRef<(() => void) | null>(null);
  const resizeMeasureRef = useRef<(() => void) | null>(null);
  const hasRelevantCursors = records.some((r) => isOffscreenNotablePresence(r) && !(r.actor.kind === "user" && excludeUserId && r.actor.id === excludeUserId));

  useEffect(() => {
    if (!scrollRoot || !hasRelevantCursors) return;
    const scheduleMeasure = () => scrollScheduleRef.current?.();
    scrollRoot.addEventListener("scroll", scheduleMeasure, { passive: true });
    let lastW = Math.round(scrollRoot.clientWidth);
    let lastH = Math.round(scrollRoot.clientHeight);
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      const nw = Math.round(rect ? rect.width : scrollRoot.clientWidth);
      const nh = Math.round(rect ? rect.height : scrollRoot.clientHeight);
      if (nw !== lastW || nh !== lastH) { lastW = nw; lastH = nh; resizeMeasureRef.current?.(); }
    }) : null;
    observer?.observe(scrollRoot);
    const folds = new MutationObserver(scheduleMeasure);
    folds.observe(scrollRoot, { subtree: true, attributeFilter: ["data-comment-body-clamped", "data-hidden-count"] });
    return () => { folds.disconnect(); scrollRoot.removeEventListener("scroll", scheduleMeasure); observer?.disconnect(); };
  }, [scrollRoot, hasRelevantCursors]);

  useEffect(() => {
    if (cachedRef.current.root !== scrollRoot || cachedRef.current.channelId !== channelId) {
      cachedRef.current = { root: scrollRoot, channelId };
      anchorCacheRef.current.clear();
    }
    const relevant = records.filter((r) => isOffscreenNotablePresence(r) && !(r.actor.kind === "user" && excludeUserId && r.actor.id === excludeUserId));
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
      const hostRect = scrollRoot.getBoundingClientRect();
      const bounds = new Map<string, BlockVerticalBounds>();
      const actorBounds = new Map<string, BlockVerticalBounds>();
      const rectByElement = new Map<HTMLElement, DOMRect>();
      const contentLeftByRow = new Map<HTMLElement, number>();
      const lookup = cursorElementLookup(scrollRoot, relevant.length);
      const seen = new Set<string>();
      let cachedVis: { minVisibleIdx: number; maxVisibleIdx: number } | null = null;
      const getVis = () => (cachedVis ??= visibleRowIndexRange(scrollRoot, hostRect, indexByBlockId));
      const anchorXByActor = new Map<string, number>();
      let needsPortalRetry = false;
      for (const record of relevant) {
        if (!record.blockId) continue;
        const blockEl = lookup.block(record.blockId);
        if (!seen.has(record.blockId)) {
          seen.add(record.blockId);
          const distBottom = scrollRoot.scrollHeight - scrollRoot.scrollTop - scrollRoot.clientHeight;
          const m = measureBlockSide(blockEl, hostRect, record.blockId, indexByBlockId, getVis, rectByElement, hasOlderMessages && record.verb !== "writing", record.verb === "writing" && distBottom > 60);
          if (m.bounds) bounds.set(record.blockId, m.bounds);
        }
        const actorKey = workingPresenceActorKey(record.actor);
        const caretEl = lookup.caret(blockEl, actorKey);
        const glide = readActiveGlideOffset(caretEl, observedAnimations, onGlideSettled);
        const caretRect = caretEl ? caretEl.getBoundingClientRect() : undefined;
        if (caretRect && (caretRect.width !== 0 || caretRect.height !== 0)) {
          actorBounds.set(actorKey, { top: caretRect.top - glide.dy - hostRect.top, bottom: caretRect.bottom - glide.dy - hostRect.top });
        }
        const measuredX = measureBlockCursorAnchorX(blockEl, caretEl, caretRect && (caretRect.width !== 0 || caretRect.height !== 0) ? caretRect : undefined, glide.dx, rectByElement, contentLeftByRow, paddingCache);
        if (measuredX !== undefined) {
          anchorCacheRef.current.set(actorKey, { blockId: record.blockId, x: measuredX });
          anchorXByActor.set(actorKey, measuredX);
        } else {
          if (blockEl !== null) needsPortalRetry = true;
          const cached = anchorCacheRef.current.get(actorKey);
          if (cached && cached.blockId === record.blockId) anchorXByActor.set(actorKey, cached.x);
          else { if (cached) anchorCacheRef.current.delete(actorKey); anchorXByActor.set(actorKey, 0); }
        }
      }
      const next: WorkingCursorViewportPartition = { ...partitionWorkingCursorsByViewport(relevant, bounds, 0, hostRect.height, actorBounds), anchorXByActor };
      if (AUTO_FOLLOW_WORKING_CURSOR) {
        const firstOffscreen = next.aboveBlockIds[0] ?? next.belowBlockIds[0];
        if (firstOffscreen) document.getElementById(`message:${firstOffscreen}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      setPartition((prev) => (partitionSignature(prev) === partitionSignature(next) ? prev : next));
      if (needsPortalRetry && portalRetryCount < 3) { portalRetryCount += 1; scheduler.enqueue(); }
    };
    const scheduler = createPostPaintScheduler(measure, SCROLL_MEASURE_MIN_INTERVAL_MS);
    scrollScheduleRef.current = scheduler.schedule;
    resizeMeasureRef.current = measure;
    if (typeof requestAnimationFrame === "function") scheduler.enqueue(); else measure();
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
  const seenRef = useRef<{ channelId: string | null; initialized: boolean; firstRowId: string; byId: Record<string, { body: string; editedAt: string }> }>({
    channelId: null, initialized: false, firstRowId: "", byId: {},
  });
  const pulsesRef = useRef<Map<string, PendingOffscreenPulse>>(new Map());
  const nextExpiryRef = useRef<number>(0);

  const projectPulses = useCallback((root: HTMLElement | null, currentRows: readonly RecentOffscreenRowSnapshot[]) => {
    if (!root || pulsesRef.current.size === 0) {
      nextExpiryRef.current = 0;
      setUpdates((prev) => (prev.length === 0 ? prev : NO_RECENT_OFFSCREEN_UPDATES));
      return;
    }
    const now = Date.now();
    const indexByBlockId = buildRowBlockIndex(currentRows, blockAliases);
    const hostRect = root.getBoundingClientRect();
    const rectByElement = new Map<HTMLElement, DOMRect>();
    const contentLeftByRow = new Map<HTMLElement, number>();
    const paddingCache: RowPaddingCache = { width: -1, paddingLeft: 0 };
    let cachedVis: { minVisibleIdx: number; maxVisibleIdx: number } | null = null;
    const getVis = () => (cachedVis ??= visibleRowIndexRange(root, hostRect, indexByBlockId));
    const lookup = cursorElementLookup(root, pulsesRef.current.size);
    const measuredByKey = new Map<string, RecentOffscreenUpdate>();
    const pulseInputs: Record<string, unknown>[] = [];
    for (const [key, pulse] of pulsesRef.current) {
      const blockEl = lookup.block(pulse.blockId);
      const side = measureBlockSide(blockEl, hostRect, pulse.blockId, indexByBlockId, getVis, rectByElement).side;
      const caretEl = side === "inView" ? null : lookup.caret(blockEl, pulse.actorKey);
      const anchorX = side === "inView" ? 0 : (measureBlockCursorAnchorX(blockEl, caretEl, undefined, readActiveGlideOffset(caretEl).dx, rectByElement, contentLeftByRow, paddingCache) ?? 0);
      pulseInputs.push({ key, actorKey: pulse.actorKey, blockId: pulse.blockId, side, kind: pulse.kind, anchorX, updatedAt: pulse.updatedAt });
      if (side !== "inView") measuredByKey.set(key, { ...pulse, direction: side, anchorX });
    }
    setUpdates((prev) => {
      const plan = JSON.parse(wceReconcileOffscreenPulses(JSON.stringify({
        now, ttlMs: RECENT_OFFSCREEN_UPDATE_TTL_MS, pulses: pulseInputs, prev,
      }))) as { dropKeys: string[]; keptKeys: string[]; unchanged: boolean; nextExpiryMs: number };
      for (const k of plan.dropKeys) pulsesRef.current.delete(k);
      nextExpiryRef.current = plan.nextExpiryMs;
      if (plan.unchanged) return prev;
      return plan.keptKeys.length === 0 ? NO_RECENT_OFFSCREEN_UPDATES : plan.keptKeys.map((k) => measuredByKey.get(k)!);
    });
  }, [blockAliases]);

  useEffect(() => {
    const normalizedChannel = channelId ?? null;
    if (opening || seenRef.current.channelId !== normalizedChannel) {
      seenRef.current = { channelId: normalizedChannel, initialized: false, firstRowId: "", byId: {} };
      pulsesRef.current.clear();
      setUpdates(NO_RECENT_OFFSCREEN_UPDATES);
    }
    if (!normalizedChannel || opening) return;
    const diff = JSON.parse(wceDiffRecentOffscreenRows(JSON.stringify({
      initialized: seenRef.current.initialized,
      prevFirstRowId: seenRef.current.firstRowId,
      prevById: seenRef.current.byId,
      rows: rows.map((r) => ({
        id: r.id, messageId: r.messageId ?? "", body: r.body, editedAt: r.editedAt ?? "",
        skip: Boolean(r.folded || r.isEvent || r.recalledAt || r.isLiveWork),
      })),
    }))) as { firstRowId: string; nextById: Record<string, { body: string; editedAt: string }>; candidates: { rowIndex: number; blockId: string; kind: "sent" | "edited" }[] };
    const wasInit = seenRef.current.initialized;
    seenRef.current = { channelId: normalizedChannel, initialized: true, firstRowId: diff.firstRowId, byId: diff.nextById };
    if (!wasInit) return;
    const now = Date.now();
    for (const c of diff.candidates) {
      const actor = resolveRecentOffscreenUpdateActor(rows[c.rowIndex]!, c.kind, currentUserIdentityId);
      if (actor) pulsesRef.current.set(actor.actorKey, { ...actor, blockId: c.blockId, kind: c.kind, updatedAt: now });
    }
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
      const flush = () => { rafId = null; projectPulses(scrollRoot, rows); };
      rafId = typeof requestAnimationFrame === "function" ? requestAnimationFrame(flush) : window.setTimeout(flush, 16);
    };
    const nextExpiryMs = nextExpiryRef.current > 0
      ? nextExpiryRef.current
      : Math.max(250, Math.min(...Array.from(pulsesRef.current.values(), (p) => RECENT_OFFSCREEN_UPDATE_TTL_MS - (Date.now() - p.updatedAt))));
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
      if (rafId !== null) { if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId); else window.clearTimeout(rafId); }
    };
  }, [channelId, opening, scrollRoot, rows, updates, projectPulses]);

  return updates;
}
