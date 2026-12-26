"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";

import { createPostPaintScheduler } from "./post-paint-scheduler";
import { restingMarkdownPoint } from "./resting-markdown-point";

/* A conversation opens on its last screen of messages or around a pending
   item or working cursor, drawn here in the commit that opens it. Landing
   on its last row takes it four frames, a scroll, a render of the rows there
   and a 150ms settle, and it keeps its rows hidden until then, so a channel
   opened onto an empty timeline for a quarter of a second and then filled in
   one frame.

   While the tail is up the list works behind it, unseen, in two steps. It
   lands on blank rows of the heights measured here. Then it renders the rows
   it will show around them and measures those, because a row it first draws
   at the handover has only an estimated height, and the list moves every row
   by the error for a frame before its total height follows. Once a frame has
   passed in which nothing in the list changed size, and the blanks are as
   tall as the rows here are now, the list takes over in place: its rows sit
   exactly where these were, so nothing moves.

   The rows are rendered once. Each lives in a node of its own (its host),
   which the tail holds first and the list's item adopts when it takes over,
   so a row keeps its DOM and its state across the handover. */

/**
 * Re-attaches native media controls after `moveBefore`. Chromium leaves the
 * user-agent Shadow DOM of `<audio controls>` / `<video controls>` blank and
 * unclickable when an ancestor moves with `moveBefore`; toggling `controls`
 * synchronously rebuilds the native bar without pausing playback or dropping
 * focus.
 */
function refreshMediaControlsAfterMove(host: ParentNode): void {
  for (const media of host.querySelectorAll<HTMLMediaElement>("audio[controls], video[controls]")) {
    if (!media.controls) continue;
    media.controls = false;
    media.controls = true;
  }
}

type ComposerFieldHostElement = HTMLElement & {
  composerField?: {
    readonly selectionStart: number;
    readonly selectionEnd: number;
    focus(options?: FocusOptions): void;
    setSelectionRange(start: number, end: number): void;
  };
};

/** Marks a timeline host while being reparented so fallback `appendChild` synthetic blur never dismisses an active editor. */
export const TIMELINE_HOST_REPARENTING_ATTR = "data-timeline-host-reparenting";

const resolvedVisibilityRoots = new WeakSet<HTMLElement>();

/** @testonly */
export function adoptTimelineRowHost(slot: HTMLElement, host: HTMLElement): void {
  if (host.parentElement === slot) return;
  if (!host.isConnected || host.firstChild === null) {
    slot.appendChild(host);
    return;
  }
  const doc = host.ownerDocument;
  const active = doc?.activeElement as ComposerFieldHostElement | null | undefined;
  const activeInHost = Boolean(active && typeof host.contains === "function" && host.contains(active));
  const activeComposer = activeInHost ? active?.composerField : undefined;
  const savedSelection = activeComposer
    ? { start: activeComposer.selectionStart, end: activeComposer.selectionEnd }
    : null;
  // A DOM Range follows the removal and collapses in the old slot. Snapshot
  // the actual endpoints instead, including the direction of a drag.
  // A reader can select prose before the handover without focusing an editor.
  // Keep an editor's caret, or a nonempty selection owned by this row.
  const editor = activeInHost && active?.isContentEditable ? active : null;
  const scope = editor ?? host;
  const selection = host.isConnected ? doc?.getSelection?.() : null;
  const bookmark = selection && (editor || !selection.isCollapsed)
    && scope.contains(selection.anchorNode) && scope.contains(selection.focusNode)
    ? { anchor: selection.anchorNode, from: selection.anchorOffset, focus: selection.focusNode, to: selection.focusOffset }
    : null;
  // A move keeps the row's focus, hover and running animations;
  // where the browser has none, or the host is not in the page yet, it is
  // appended.
  const movable = slot as HTMLElement & { moveBefore?: (node: Node, before: Node | null) => void };
  if (activeInHost) host.setAttribute?.(TIMELINE_HOST_REPARENTING_ATTR, "true");
  try {
    if (movable.moveBefore && host.isConnected && slot.isConnected) {
      // The virtual list drops its `invisible` class in the same commit that
      // mounts these slots. Resolve the ancestor list's style ONCE per microtask
      // commit instead of interleaved per row (eliminating N× forced style/layout
      // thrash while still preventing Chromium from dropping `:hover` on moveBefore).
      // Only `<Virtuoso>` (`[data-virtuoso-scroller]`) cycles `invisible`; skip
      // forced style recalc when adopting into `<TimelineOpeningTail>` on Frame 0.
      const virtuosoRoot = slot.closest?.("[data-virtuoso-scroller]") as HTMLElement | null;
      if (virtuosoRoot && !resolvedVisibilityRoots.has(virtuosoRoot)) {
        resolvedVisibilityRoots.add(virtuosoRoot);
        void slot.ownerDocument.defaultView?.getComputedStyle(slot).visibility;
        const clear = () => { resolvedVisibilityRoots.delete(virtuosoRoot); };
        if (typeof queueMicrotask === "function") queueMicrotask(clear);
        else void Promise.resolve().then(clear);
      }
      movable.moveBefore(host, null);
      refreshMediaControlsAfterMove(host);
    } else {
      slot.appendChild(host);
    }
    // Only restore focus/selection when the move actually dropped focus (e.g.
    // browsers without `moveBefore`). Calling `setSelectionRange` after a
    // focus-preserving `moveBefore` dispatches a ProseMirror transaction that
    // aborts active CJK IME / voice composition.
    const focusPreserved = activeInHost && doc?.activeElement === active;
    if (!focusPreserved) {
      if (activeComposer && savedSelection) {
        activeComposer.focus({ preventScroll: true });
        activeComposer.setSelectionRange(savedSelection.start, savedSelection.end);
      } else if (activeInHost && active instanceof HTMLElement) {
        active.focus({ preventScroll: true });
      }
    }
    // Chromium can keep focus but strand the selection in the empty opening
    // row. Leave intact selections, including live composition, untouched.
    if (bookmark && selection && doc.activeElement === active
      && bookmark.anchor && bookmark.focus && scope.contains(bookmark.anchor) && scope.contains(bookmark.focus)
      && (!scope.contains(selection.anchorNode) || !scope.contains(selection.focusNode))) {
      selection.setBaseAndExtent(bookmark.anchor, bookmark.from, bookmark.focus, bookmark.to);
    }
  } finally {
    if (activeInHost) host.removeAttribute?.(TIMELINE_HOST_REPARENTING_ATTR);
  }
}

/** Where one row's host sits: in the tail, then in the virtual list's item. */
export const TimelineRowSlot = memo(function TimelineRowSlot({
  host,
  onRelease,
  ...attributes
}: { host: HTMLElement; onRelease?: () => void } & HTMLAttributes<HTMLDivElement>) {
  "use no memo";
  const onReleaseRef = useRef(onRelease);
  onReleaseRef.current = onRelease;
  const adopt = useCallback((slot: HTMLDivElement | null) => {
    if (!slot) return;
    adoptTimelineRowHost(slot, host);
  }, [host]);
  useEffect(() => () => {
    onReleaseRef.current?.();
  }, [host]);
  return <div ref={adopt} {...attributes} />;
});

/** What the tail measured, for the virtual list to land on. */
export interface TimelineOpeningMeasure {
  rowHeights: ReadonlyMap<string, number>;
  headerHeight: number;
  footerHeight: number;
  /** How many of the tail's rows, counted from the last, were on screen. */
  screenRows: number;
  /** The preview intersects a row whose Memory layout is still unknown. */
  layoutPending: boolean;
}

/** A row the tail drew; its id keys the height the virtual list lands on. */
export const TIMELINE_OPENING_ROW_ATTRIBUTE = "data-timeline-opening-row";

const VIRTUAL_ITEM_LIST = "[data-testid='virtuoso-item-list']";

/** Heights differ by a rounding of the same layout, not by a row that grew. */
const SAME_HEIGHT_PX = 0.5;

export interface OpeningRowHeightHint {
  readonly body: string;
  readonly isCompactRow: boolean;
  readonly isZeroHeightRow?: boolean;
  readonly minAttachmentPx?: number;
}

function countVisualLines(
  body: string,
  charsPerLine: number,
  maxLines: number,
  emptyLineWeight: number,
): { readonly visualLines: number; readonly explicitLines: number } {
  let visualLines = 0;
  let explicitLines = 0;
  let start = 0;
  while (start <= body.length && visualLines < maxLines) {
    const nl = body.indexOf("\n", start);
    const end = nl < 0 ? body.length : nl;
    explicitLines += 1;
    if (end === start) {
      visualLines += emptyLineWeight;
    } else {
      let cols = 0;
      for (let k = start; k < end; k += 1) {
        cols += body.charCodeAt(k) > 0x2e7f ? 1.8 : 1;
      }
      visualLines += 1 + Math.floor(Math.max(0, cols - 1) / charsPerLine);
    }
    if (nl < 0) break;
    start = nl + 1;
  }
  return { visualLines: Math.min(visualLines, maxLines), explicitLines };
}

/**
 * Conservative lower-bound row count for initial tail opening when no exact
 * measured `openingScreenRows` cache entry exists yet. Short 1-line rows keep
 * the full `fallbackCount` so they never pay a second local-expansion pass,
 * while long multi-paragraph rows stop mounting dozens of off-screen rows
 * before Frame 0. Folded 0-px member rows (`isZeroHeightRow`) contribute 0 px
 * and do not consume the visible-row scan cap so connector-heavy stretches
 * include enough visible rows on the first pass.
 */
export function estimateOpeningTailRowCount(
  rows: readonly OpeningRowHeightHint[],
  viewportHeightPx: number,
  viewportWidthPx: number,
  fallbackCount: number,
  minRowPx: number,
  spareRows: number,
): number {
  if (rows.length <= 6 || viewportHeightPx <= 0) return Math.min(rows.length, fallbackCount);
  const charsPerLine = viewportWidthPx >= 1280 ? 84 : viewportWidthPx >= 768 ? 72 : 44;
  const targetPx = viewportHeightPx * 1.25;
  let accumulatedPx = 0;
  let rawSpan = 0;
  let visibleCount = 0;
  for (let i = rows.length - 1; i >= 0 && visibleCount < fallbackCount; i -= 1) {
    const row = rows[i]!;
    rawSpan += 1;
    if (row.isZeroHeightRow) {
      continue;
    }
    visibleCount += 1;
    if (row.isCompactRow) {
      accumulatedPx += minRowPx;
    } else {
      const { visualLines, explicitLines } = countVisualLines(row.body, charsPerLine, 32, 0.35);
      const linePx = explicitLines > 1 || visualLines > 1 ? 22 : 15;
      const conservativePx = Math.min(320, Math.max(minRowPx, Math.floor(visualLines * linePx) + 14));
      accumulatedPx += conservativePx + (row.minAttachmentPx ?? 0);
    }
    if (accumulatedPx >= targetPx && visibleCount >= 6) break;
  }
  if (accumulatedPx < targetPx) return rawSpan;
  let spareRemaining = spareRows;
  let cursor = rows.length - 1 - rawSpan;
  while (cursor >= 0 && spareRemaining > 0) {
    rawSpan += 1;
    if (!rows[cursor]!.isZeroHeightRow) spareRemaining -= 1;
    cursor -= 1;
  }
  return Math.min(rows.length, Math.max(6, rawSpan));
}

/**
 * Conservative lower bound for the combined painted height of already-selected
 * opening rows. Counts explicit non-empty breaks plus conservative wrapped
 * visual lines (strictly below actual `leading-[1.6]` + row padding height, and
 * capped so collapsed/long code blocks can never over-estimate) so multi-line
 * rich messages with `hasOlderMessages` do not force a hidden pre-paint pass
 * or synchronous `getBoundingClientRect()` layout reflow on Frame 0.
 */
export function estimateOpeningRowsLowerBoundPx(
  rows: readonly {
    readonly body?: string;
    readonly isCompactRow: boolean;
    readonly isZeroHeightRow?: boolean;
    readonly minAttachmentPx?: number;
  }[],
  viewportWidthPx = 1280,
): number {
  const charsPerLine = viewportWidthPx >= 1024 ? 96 : viewportWidthPx >= 768 ? 80 : 48;
  let total = 0;
  for (const row of rows) {
    if (row.isZeroHeightRow) continue;
    if (row.isCompactRow) {
      total += 28;
      continue;
    }
    const { visualLines } = countVisualLines(row.body ?? "", charsPerLine, 10, 0);
    const proseMinPx = visualLines > 1 ? Math.min(220, visualLines * 20 + 12) : 31;
    total += proseMinPx + (row.minAttachmentPx ?? 0);
  }
  return total;
}
/* Settling takes the list a few frames. One whose rows never stop changing
   size takes over as it is after this long: the tail does not scroll, and a
   jump to a message waits for the list. */
const SETTLE_WITHIN_MS = 1_000;
const OPENING_TAIL_SECTION_VISIBLE_CLASS = "app-message-timeline-opening-tail sticky top-0 z-[1] block h-0";
const OPENING_TAIL_SECTION_HIDDEN_CLASS =
  "app-message-timeline-opening-tail sticky top-0 z-[1] block h-0 invisible pointer-events-none";
const OPENING_TAIL_VIEWPORT_BOTTOM_CLASS = "absolute inset-x-0 top-0 flex flex-col overflow-hidden bg-background justify-end";
const OPENING_TAIL_VIEWPORT_CENTER_CLASS = "absolute inset-x-0 top-0 flex flex-col overflow-hidden bg-background";

function sameOpeningMeasure(left: TimelineOpeningMeasure, right: TimelineOpeningMeasure): boolean {
  if (left.layoutPending !== right.layoutPending || left.rowHeights.size !== right.rowHeights.size) return false;
  if (Math.abs(left.headerHeight - right.headerHeight) > SAME_HEIGHT_PX) return false;
  if (Math.abs(left.footerHeight - right.footerHeight) > SAME_HEIGHT_PX) return false;
  for (const [rowId, height] of left.rowHeights) {
    const other = right.rowHeights.get(rowId);
    if (other === undefined || Math.abs(other - height) > SAME_HEIGHT_PX) return false;
  }
  return true;
}

// Resting blocks have rendered prose but no EditorView. Measure the line
// without activating an editor or disturbing the reader's selection.
function changedLine(target: HTMLElement, edit: { body: string; start?: number }): DOMRect | undefined {
  const prose = target.querySelector<HTMLElement>("[data-message-body] [data-live-block-editor], [data-message-body] .rich-message");
  if (!prose || edit.start === undefined) return;
  const point = restingMarkdownPoint(prose, edit.body, edit.start, "start");
  if (!point) return;
  const range = target.ownerDocument.createRange();
  range.setStart(point.node, point.offset);
  range.collapse(true);
  return range.getClientRects()[0];
}

export function TimelineOpeningTail({ scrollRoot, viewportHeightPx, includesHeader, focusIndex, edit, hidden = false, holdSettle = false, deferCapGesture = false, guaranteedViewportFilled = false, measureKey, header, footer, footerClassName, children, onMeasured, onListLanded, onSettled }: {
  scrollRoot: HTMLElement;
  /** Passively observed viewport height to avoid forcing synchronous layout reads during render. */
  viewportHeightPx?: number;
  /** The preview includes the first row and needs the real header above it. */
  includesHeader: boolean;
  /** Zero-based row to center, or null for an ordinary tail opening. */
  focusIndex: number | null;
  edit?: { body: string; start?: number };
  /** Keeps the preview invisible while measuring or awaiting full-viewport history fill. */
  hidden?: boolean;
  /** Prevents premature handover to the virtual list while filling the opening viewport. */
  holdSettle?: boolean;
  deferCapGesture?: boolean;
  /** Lower-bound height of rendered rows already guarantees the viewport is filled without pre-paint measurement. */
  guaranteedViewportFilled?: boolean;
  /** Changes whenever the set of rendered opening rows changes, triggering synchronous re-measurement before paint. */
  measureKey?: string;
  header: ReactNode;
  footer?: ReactNode;
  footerClassName: string;
  children: ReactNode;
  /** The heights of the rows drawn here, again whenever one of them changes. */
  onMeasured: (measure: TimelineOpeningMeasure) => void;
  /** The virtual list has landed on the opening row; it can render its own rows now. */
  onListLanded: () => void;
  /** The list's rows are where the tail's are and no longer change size. */
  onSettled: () => void;
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const measureNowRef = useRef<(() => void) | null>(null);
  const measuredKeyRef = useRef<string | undefined>(undefined);
  const measureKeyRef = useRef(measureKey);
  measureKeyRef.current = measureKey;
  const onMeasuredRef = useRef(onMeasured);
  onMeasuredRef.current = onMeasured;
  const onListLandedRef = useRef(onListLanded);
  onListLandedRef.current = onListLanded;
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;
  const [listAttachTick, setListAttachTick] = useState(0);
  const guaranteedViewportFilledRef = useRef(guaranteedViewportFilled);
  guaranteedViewportFilledRef.current = guaranteedViewportFilled;
  const userInteractedRef = useRef(false);
  const initialViewportHeight = viewportHeightPx !== undefined && viewportHeightPx > 0
    ? viewportHeightPx
    : scrollRoot.clientHeight;
  const initialViewportHeightRef = useRef(initialViewportHeight);
  initialViewportHeightRef.current = initialViewportHeight;

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    const footerNode = footerRef.current;
    if (!viewport || !content || !footerNode) {
      // Never invoke `onSettled()` (which calls `flushSync`) synchronously inside `useLayoutEffect`.
      const frame = requestAnimationFrame(() => onSettledRef.current());
      return () => cancelAnimationFrame(frame);
    }
    const list = holdSettle ? null : scrollRoot.querySelector<HTMLElement>(VIRTUAL_ITEM_LIST);
    const syncViewportHeight = () => {
      const nextHeight = `${scrollRoot.clientHeight}px`;
      if (viewport.style.height !== nextHeight) viewport.style.height = nextHeight;
    };

    // Both scrollports clamp at their own edges. A question near the top or
    // bottom stays as close to the center as the document allows.
    const center = (root: HTMLElement, target: HTMLElement | null) => {
      if (!target) return;
      const box = target.getBoundingClientRect();
      const line = edit && box.height > root.clientHeight ? changedLine(target, edit) : undefined;
      const focus = line && line.height > 0 ? line : box;
      const delta = focus.top - root.getBoundingClientRect().top + (focus.height - root.clientHeight) / 2;
      if (Math.abs(delta) >= 1) root.scrollTop += delta;
    };
    const centerPreview = () => {
      if (focusIndex !== null) center(viewport, content.querySelector(`[data-opening-index="${focusIndex}"]`));
    };
    const measure = (): TimelineOpeningMeasure => {
      centerPreview();
      // A row's height is the distance to the next one, so margins between rows count.
      const rows: HTMLElement[] = [];
      const contentChildren = content.children;
      for (let i = 0; i < contentChildren.length; i += 1) {
        const child = contentChildren[i] as HTMLElement;
        if (child.hasAttribute(TIMELINE_OPENING_ROW_ATTRIBUTE)) rows.push(child);
      }
      const tops = [...rows, footerNode].map((element) => element.getBoundingClientRect().top);
      const rowHeights = new Map<string, number>();
      rows.forEach((row, index) => {
        rowHeights.set(row.getAttribute(TIMELINE_OPENING_ROW_ATTRIBUTE) ?? "", tops[index + 1]! - tops[index]!);
      });
      // How many rows, counted from the last, it took to fill the screen.
      const viewportHeight = scrollRoot.clientHeight;
      let screenRows = 0;
      for (let filled = tops[rows.length]! - tops[0]!, index = 0; index < rows.length; index += 1) {
        screenRows = rows.length - index;
        filled -= rowHeights.get(rows[index]!.getAttribute(TIMELINE_OPENING_ROW_ATTRIBUTE) ?? "") ?? 0;
        if (filled < viewportHeight) break;
      }
      // Only a visible row can delay this screen. A zero-height edit card
      // and an inline label can both reflow the rest of their containing row.
      // Fast-path the common case where no subtree inside header/content is pending.
      const headerHasPending = Boolean(headerRef.current?.querySelector("[data-flow-layout-pending]"));
      const contentHasPending = Boolean(content.querySelector("[data-flow-layout-pending]"));
      let layoutPending = false;
      if (headerHasPending || contentHasPending) {
        const view = viewport.getBoundingClientRect();
        const headerPending = headerHasPending && (tops[0] ?? view.bottom) >= view.top;
        layoutPending = Boolean(headerPending) || (contentHasPending && rows.some((row, index) =>
          tops[index]! < view.bottom && tops[index + 1]! > view.top
          && (row.hasAttribute("data-flow-layout-pending") || Boolean(row.querySelector("[data-flow-layout-pending]")))));
      }
      return {
        layoutPending,
        rowHeights,
        headerHeight: headerRef.current?.getBoundingClientRect().height ?? 0,
        footerHeight: footerNode.getBoundingClientRect().height,
        screenRows,
      };
    };
    const canDeferInitialMeasure =
      !holdSettle
      && !list
      && focusIndex === null
      && !deferCapGesture
      && guaranteedViewportFilledRef.current
      && initialViewportHeightRef.current > 0
      && !headerRef.current?.querySelector("[data-flow-layout-pending]")
      && !content.querySelector("[data-flow-layout-pending]");
    let measured: TimelineOpeningMeasure | null = null;
    /** Says so when a row here is no longer the height the list was told. */
    const measureAgain = (): boolean => {
      const current = measure();
      measuredKeyRef.current = measureKeyRef.current;
      if (measured && sameOpeningMeasure(measured, current)) return false;
      measured = current;
      onMeasuredRef.current(current);
      return true;
    };
    if (!canDeferInitialMeasure) {
      syncViewportHeight();
      measureAgain();
    } else {
      measuredKeyRef.current = measureKeyRef.current;
    }
    measureNowRef.current = () => {
      syncViewportHeight();
      measureAgain();
    };
    if (scrollRoot.hasAttribute("data-opening-user-scroll")) {
      userInteractedRef.current = true;
    }
    if (holdSettle || !list) {
      const noteEarlyScrollGesture = () => {
        if (!deferCapGesture) userInteractedRef.current = true;
      };
      scrollRoot.addEventListener("wheel", noteEarlyScrollGesture, { passive: true });
      scrollRoot.addEventListener("touchmove", noteEarlyScrollGesture, { passive: true });
      let holdSizes: ResizeObserver | null = null;
      const attachHoldSizes = () => {
        if (holdSizes) return;
        holdSizes = new ResizeObserver(() => {
          syncViewportHeight();
          measureAgain();
        });
        for (const element of [content, footerNode, scrollRoot]) {
          holdSizes.observe(element, { box: "border-box" });
        }
      };
      let deferredMeasure: ReturnType<typeof createPostPaintScheduler> | null = null;
      if (canDeferInitialMeasure) {
        deferredMeasure = createPostPaintScheduler(() => {
          if (!measured) {
            syncViewportHeight();
            measureAgain();
          }
          attachHoldSizes();
        });
        deferredMeasure.enqueue();
      } else {
        attachHoldSizes();
      }
      if (holdSettle) {
        // A label can resolve to the same width or an unavailable card
        // disappear without resizing anything. Observe only while held.
        const dependencies = new MutationObserver(measureAgain);
        dependencies.observe(content, {
          subtree: true, childList: true, attributes: true, attributeFilter: ["data-flow-layout-pending"],
        });
        return () => {
          scrollRoot.removeEventListener("wheel", noteEarlyScrollGesture);
          scrollRoot.removeEventListener("touchmove", noteEarlyScrollGesture);
          deferredMeasure?.cancel();
          dependencies.disconnect();
          measureNowRef.current = null;
          holdSizes?.disconnect();
        };
      }
      // Virtuoso mounts on a later animation frame. A busy or background
      // tab can run timers first. Only start the settling deadline after the
      // list has landed, otherwise a timeout can remove the only visible rows.
      const waitObserver = new MutationObserver(() => {
        if (!scrollRoot.querySelector(VIRTUAL_ITEM_LIST)) return;
        waitObserver.disconnect();
        if (!measured) {
          syncViewportHeight();
          measureAgain();
        }
        setListAttachTick((n) => n + 1);
      });
      waitObserver.observe(scrollRoot, { childList: true, subtree: true });
      return () => {
        scrollRoot.removeEventListener("wheel", noteEarlyScrollGesture);
        scrollRoot.removeEventListener("touchmove", noteEarlyScrollGesture);
        deferredMeasure?.cancel();
        measureNowRef.current = null;
        holdSizes?.disconnect();
        waitObserver.disconnect();
      };
    }

    /* The list has settled once a whole frame passes in which nothing it lays
       out changed. Its measurements reach the page a task after it takes
       them, so what it laid out is read again when the frame is over: a
       change that has not been observed yet still holds the handover back. */
    let landed = false;
    let settled = false;
    let pointerActive = false;
    let pendingFinish = false;
    let settleBy = 0;
    let quietFrame = 0;
    let finishTimer: number | null = null;
    const alignTail = () => {
      if (userInteractedRef.current || focusIndex !== null) return;
      const end = scrollRoot.scrollHeight - scrollRoot.clientHeight;
      if (Math.abs(scrollRoot.scrollTop - end) >= 1) scrollRoot.scrollTop = end;
    };
    const finish = () => {
      if (settled) return;
      if (pointerActive) {
        pendingFinish = true;
        cancelAnimationFrame(quietFrame);
        return;
      }
      // WebKit can apply another row-height correction after landing.
      // Transfer the preview's current position before exposing those rows.
      alignTail();
      if (!userInteractedRef.current && focusIndex !== null) {
        const slot = list.querySelector<HTMLElement>(`[data-index="${focusIndex}"]`);
        const preview = edit && content.querySelector<HTMLElement>(`[data-opening-index="${focusIndex}"]`);
        if (slot && preview) {
          // The virtual row is still an empty spacer. Match the actual
          // preview position, including any clamping near the document edge.
          const delta = slot.getBoundingClientRect().top - preview.getBoundingClientRect().top;
          if (Math.abs(delta) >= 1) scrollRoot.scrollTop += delta;
        } else {
          center(scrollRoot, slot);
        }
      }
      settled = true;
      pendingFinish = false;
      cancelAnimationFrame(quietFrame);
      if (finishTimer !== null) {
        window.clearTimeout(finishTimer);
        finishTimer = null;
      }
      onSettledRef.current();
    };
    const isScrollbarPointerTarget = (event: PointerEvent): boolean => {
      if (event.target instanceof Element && event.target.closest(".overlay-scrollbar-thumb")) return true;
      if (event.target === scrollRoot) {
        const rect = scrollRoot.getBoundingClientRect();
        return event.clientX >= rect.left + scrollRoot.clientWidth;
      }
      return false;
    };
    const onPointerDown = (event: PointerEvent) => {
      if (isScrollbarPointerTarget(event)) {
        onUserScrollGesture();
        return;
      }
      pointerActive = true;
      if (finishTimer !== null) {
        window.clearTimeout(finishTimer);
        finishTimer = null;
      }
    };
    const onPointerEnd = () => {
      if (!pointerActive) return;
      pointerActive = false;
      if (pendingFinish && !settled) {
        finishTimer = window.setTimeout(() => {
          finishTimer = null;
          if (!settled) finish();
        }, 0);
      }
    };
    const onUserScrollGesture = () => {
      // An underfilled capped tail has no scroll travel. Its first gesture
      // requests a prepend after handover, so keep the end alignment intact.
      if (deferCapGesture) return;
      userInteractedRef.current = true;
      // Release immediately once the virtual list has rendered visible rows;
      // if it is still hidden while landing, let the landing observer hand over
      // without resetting scrollTop so we never flash a blank frame.
      if (landed || (list.style.visibility !== "hidden" && list.childElementCount > 0)) {
        finish();
      }
    };
    const listLayout = () =>
      `${scrollRoot.scrollHeight}:${scrollRoot.scrollTop}:${list.offsetHeight}:${list.style.paddingTop}`;
    const awaitQuietFrame = () => {
      if (!landed || settled) return;
      if (performance.now() > settleBy) {
        finish();
        return;
      }
      cancelAnimationFrame(quietFrame);
      const armed = listLayout();
      quietFrame = requestAnimationFrame(() => {
        if (settled) return;
        if (performance.now() > settleBy) {
          finish();
          return;
        }
        quietFrame = requestAnimationFrame(() => {
          if (settled) return;
          if (measureAgain() || listLayout() !== armed) awaitQuietFrame();
          else finish();
        });
      });
    };
    const onScroll = () => {
      if (userInteractedRef.current && landed && !deferCapGesture) {
        finish();
        return;
      }
      awaitQuietFrame();
    };
    const sizes = new ResizeObserver(() => {
      if (settled) return;
      // A row here that grew is a blank the list has to grow as well.
      measureAgain();
      awaitQuietFrame();
    });
    // Border boxes: a row the list swaps for spacing changes its padding only.
    for (const element of [content, footerNode, list, list.parentElement]) {
      if (element) sizes.observe(element, { box: "border-box" });
    }
    scrollRoot.addEventListener("scroll", onScroll, { passive: true });
    scrollRoot.addEventListener("wheel", onUserScrollGesture, { passive: true });
    scrollRoot.addEventListener("touchmove", onUserScrollGesture, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointerup", onPointerEnd, true);
    window.addEventListener("pointercancel", onPointerEnd, true);
    window.addEventListener("blur", onPointerEnd);

    // The list hides its rows until it has landed at the requested position.
    let hidden = list.style.visibility === "hidden";
    let landingFallbackTimer: number | null = null;
    const markLanded = () => {
      if (landed || settled) return;
      landing.disconnect();
      if (landingFallbackTimer !== null) {
        window.clearTimeout(landingFallbackTimer);
        landingFallbackTimer = null;
      }
      landed = true;
      /* The tail draws the last screen, so the list takes over at its end.
         A scroll while the list was hidden (a reader who scrolled before it
         landed) and a landing that stopped short of a total height still
         settling moved nothing on screen, yet place the list's rows away
         from these: at the handover the reader's message jumped that far. */
      alignTail();
      settleBy = performance.now() + SETTLE_WITHIN_MS;
      onListLandedRef.current();
      if (userInteractedRef.current) {
        finish();
        return;
      }
      awaitQuietFrame();
    };
    const landing = new MutationObserver(() => {
      if (settled) {
        landing.disconnect();
        return;
      }
      if (list.style.visibility === "hidden") {
        hidden = true;
        return;
      }
      if (!hidden || list.childElementCount === 0) return;
      markLanded();
    });
    landing.observe(list, { attributes: true, attributeFilter: ["style"], childList: true });
    landingFallbackTimer = window.setTimeout(() => {
      landingFallbackTimer = null;
      if (!settled && !landed && list.style.visibility !== "hidden" && list.childElementCount > 0) {
        markLanded();
      }
    }, SETTLE_WITHIN_MS);
    // If `<Virtuoso>` was already mounted and visible before this opening tail
    // mounted (e.g. transitioning from 0 -> N rows), its `visibility` will
    // never cycle through `"hidden"`; hand over after two animation frames once
    // Virtuoso has had its chance to hide the list for an initial tail jump.
    let alreadyLandedFrame1 = 0;
    let alreadyLandedFrame2 = 0;
    const checkAlreadyLanded = () => {
      if (settled || landed || hidden) return;
      if (list.style.visibility === "hidden") {
        hidden = true;
        return;
      }
      if (list.childElementCount > 0) {
        markLanded();
      }
    };
    alreadyLandedFrame1 = requestAnimationFrame(() => {
      if (settled || landed || hidden) return;
      if (list.style.visibility === "hidden") {
        hidden = true;
        return;
      }
      alreadyLandedFrame2 = requestAnimationFrame(checkAlreadyLanded);
    });
    // The composer and the bars around the timeline settle after it mounts.
    const resize = new ResizeObserver(() => {
      syncViewportHeight();
      centerPreview();
    });
    resize.observe(scrollRoot);
    return () => {
      measureNowRef.current = null;
      settled = true;
      cancelAnimationFrame(alreadyLandedFrame1);
      cancelAnimationFrame(alreadyLandedFrame2);
      cancelAnimationFrame(quietFrame);
      if (landingFallbackTimer !== null) {
        window.clearTimeout(landingFallbackTimer);
        landingFallbackTimer = null;
      }
      if (finishTimer !== null) {
        window.clearTimeout(finishTimer);
        finishTimer = null;
      }
      scrollRoot.removeEventListener("scroll", onScroll);
      scrollRoot.removeEventListener("wheel", onUserScrollGesture);
      scrollRoot.removeEventListener("touchmove", onUserScrollGesture);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("pointerup", onPointerEnd, true);
      window.removeEventListener("pointercancel", onPointerEnd, true);
      window.removeEventListener("blur", onPointerEnd);
      landing.disconnect();
      sizes.disconnect();
      resize.disconnect();
    };
  }, [deferCapGesture, edit, focusIndex, holdSettle, listAttachTick, scrollRoot]);

  useLayoutEffect(() => {
    if (measuredKeyRef.current === measureKey) return;
    measureNowRef.current?.();
  }, [measureKey]);

  return (
    // Not a div: the stylesheet pads the scroll root's div children, and the
    // virtual list draws over that padding, so the tail must not have it.
    <section
      data-opening-hidden={hidden ? "true" : undefined}
      className={hidden ? OPENING_TAIL_SECTION_HIDDEN_CLASS : OPENING_TAIL_SECTION_VISIBLE_CLASS}
    >
      <div
        ref={viewportRef}
        style={initialViewportHeight > 0 ? { height: `${initialViewportHeight}px` } : undefined}
        className={focusIndex === null ? OPENING_TAIL_VIEWPORT_BOTTOM_CLASS : OPENING_TAIL_VIEWPORT_CENTER_CLASS}
      >
        <div ref={contentRef} className={includesHeader ? "shrink-0 min-h-full" : "shrink-0"}>
          {includesHeader && <div ref={headerRef}>{header}</div>}
          {children}
          <div ref={footerRef} className={footerClassName}>{footer}</div>
        </div>
      </div>
    </section>
  );
}
