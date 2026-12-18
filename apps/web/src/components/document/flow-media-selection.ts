import type { Node as DocNode } from "prosemirror-model";
import { Plugin, PluginKey, TextSelection, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

const MEDIA_DRAG_THRESHOLD_PX = 6;
const VIDEO_NATIVE_CONTROLS_BAND_PX = 48;
const MEDIA_SWEEP_MIN_BAND_PX = 4;
const DRAG_CLICK_SUPPRESS_MS = 400;

const SELECTABLE_MEDIA_SELECTOR =
  "[data-attachment-src], .page-media, .message-image-attachment, .message-video-attachment, .message-markdown-image, img, video";

/** Tailwind utilities for ProseMirror inline media selection highlight (`data-media-selected="true"`). */
export const PM_MEDIA_SELECTED_CLASS =
  "data-[media-selected=true]:relative data-[media-selected=true]:rounded-xl data-[media-selected=true]:outline-2 data-[media-selected=true]:outline-offset-2 data-[media-selected=true]:outline-primary data-[media-selected=true]:after:content-[''] data-[media-selected=true]:after:absolute data-[media-selected=true]:after:inset-0 data-[media-selected=true]:after:z-15 data-[media-selected=true]:after:pointer-events-none data-[media-selected=true]:after:rounded-[inherit] data-[media-selected=true]:after:bg-accent/25";

/** Tailwind utilities for Flow cross-block and under-words media selection highlight (`data-flow-media-selected="true"`). */
export const FLOW_MEDIA_SELECTED_CLASS =
  "data-[flow-media-selected=true]:relative data-[flow-media-selected=true]:rounded-xl data-[flow-media-selected=true]:outline-2 data-[flow-media-selected=true]:outline-offset-2 data-[flow-media-selected=true]:outline-primary data-[flow-media-selected=true]:after:content-[''] data-[flow-media-selected=true]:after:absolute data-[flow-media-selected=true]:after:inset-0 data-[flow-media-selected=true]:after:z-15 data-[flow-media-selected=true]:after:pointer-events-none data-[flow-media-selected=true]:after:rounded-[inherit] data-[flow-media-selected=true]:after:bg-accent/25";

export const FLOW_MEDIA_SELECTED_CLASSES: readonly string[] = FLOW_MEDIA_SELECTED_CLASS.split(" ");

const suppressedClickUntilByScope = new WeakMap<object, number>();

function suppressionScope(doc?: Document | null): object {
  if (doc) return doc;
  return typeof document !== "undefined" ? document : globalThis;
}

/**
 * Suppresses a single trailing `click` event right after a pointer drag over an
 * image or video so releasing a marquee selection never opens the lightbox or
 * toggles playback.
 */
export function suppressFlowMediaClickAfterDrag(now = Date.now(), doc?: Document | null): void {
  const scope = suppressionScope(doc);
  const current = suppressedClickUntilByScope.get(scope) ?? 0;
  suppressedClickUntilByScope.set(scope, Math.max(current, now + DRAG_CLICK_SUPPRESS_MS));
}

/** True immediately after a marquee drag over media until the trailing click settles. */
export function isFlowMediaDragClickSuppressed(now = Date.now(), doc?: Document | null): boolean {
  const until = suppressedClickUntilByScope.get(suppressionScope(doc)) ?? 0;
  return now < until;
}

/** @testonly */
export function resetFlowMediaDragClickSuppression(doc?: Document | null): void {
  suppressedClickUntilByScope.delete(suppressionScope(doc));
}

export interface ClientRectLike {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface DragSweepPoints {
  readonly startX: number;
  readonly startY: number;
  readonly endX: number;
  readonly endY: number;
}

/**
 * Pure 2D intersection check between a pointer drag sweep rectangle and a media
 * element's bounding box. Horizontal/vertical single-axis drags are expanded to
 * a minimal 4px band so sweeping sideways across an image or video always hits.
 */
export function rectIntersectsDragSweep(
  rect: ClientRectLike,
  sweep: DragSweepPoints,
): boolean {
  if (rect.right <= rect.left || rect.bottom <= rect.top) return false;
  let minX = Math.min(sweep.startX, sweep.endX);
  let maxX = Math.max(sweep.startX, sweep.endX);
  let minY = Math.min(sweep.startY, sweep.endY);
  let maxY = Math.max(sweep.startY, sweep.endY);
  if (maxX - minX < MEDIA_SWEEP_MIN_BAND_PX) {
    const midX = (minX + maxX) / 2;
    minX = midX - MEDIA_SWEEP_MIN_BAND_PX / 2;
    maxX = midX + MEDIA_SWEEP_MIN_BAND_PX / 2;
  }
  if (maxY - minY < MEDIA_SWEEP_MIN_BAND_PX) {
    const midY = (minY + maxY) / 2;
    minY = midY - MEDIA_SWEEP_MIN_BAND_PX / 2;
    maxY = midY + MEDIA_SWEEP_MIN_BAND_PX / 2;
  }
  return rect.left <= maxX && rect.right >= minX && rect.top <= maxY && rect.bottom >= minY;
}

function isMainImageTrigger(el: Element): boolean {
  return (
    el.classList.contains("message-image-attachment")
    || el.classList.contains("message-markdown-image")
    || el.hasAttribute("data-lightbox-origin")
  );
}

/**
 * True when a pointer event landed on a media chrome control (Copy / Download /
 * Remove / fullscreen button, `<audio>`, link, or a `<video controls>` native
 * transport bar) rather than the selectable image or video surface itself.
 */
export function isMediaControlHit(target: EventTarget | null, clientY?: number): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest("a[href], audio")) return true;
  const btn = target.closest("button, [role='button']");
  if (btn && !isMainImageTrigger(btn)) return true;
  const video = target.closest("video");
  if (video && video.controls && typeof clientY === "number") {
    const rect = video.getBoundingClientRect();
    if (rect.height > 0 && clientY >= rect.bottom - VIDEO_NATIVE_CONTROLS_BAND_PX) {
      return true;
    }
  }
  return false;
}

/**
 * Shared NodeView pointer-event filter for Flow and Memory media views.
 * Returns `false` for drag continuation/end events, `isMediaControlHit(...)`
 * for pointer/mouse down events, and `null` for non-pointer events.
 */
export function resolveMediaPointerStopEvent(event: Event): boolean | null {
  if (
    event.type === "pointermove"
    || event.type === "mousemove"
    || event.type === "pointerup"
    || event.type === "mouseup"
    || event.type === "pointercancel"
  ) {
    return false;
  }
  if (event.type === "pointerdown" || event.type === "mousedown") {
    const clientY = "clientY" in event && typeof (event as MouseEvent).clientY === "number"
      ? (event as MouseEvent).clientY
      : undefined;
    return isMediaControlHit(event.target, clientY);
  }
  return null;
}

export interface MediaNodeBounds {
  readonly pos: number;
  readonly endPos: number;
  readonly rect: ClientRectLike;
}

/**
 * Purely expands a ProseMirror `[anchorPos, focusPos]` drag span to include
 * every media node whose bounding box intersects the pointer drag sweep.
 */
export function computeMediaDragSelectionSpan(input: {
  readonly anchorPos: number | null;
  readonly focusPos: number | null;
  readonly mediaNodes: readonly MediaNodeBounds[];
  readonly sweep: DragSweepPoints;
}): { readonly from: number; readonly to: number } | null {
  let minPos = Number.POSITIVE_INFINITY;
  let maxPos = -1;
  let hitMedia = false;

  for (const media of input.mediaNodes) {
    if (!rectIntersectsDragSweep(media.rect, input.sweep)) continue;
    hitMedia = true;
    if (media.pos < minPos) minPos = media.pos;
    if (media.endPos > maxPos) maxPos = media.endPos;
  }

  if (!hitMedia) return null;

  if (input.anchorPos !== null && input.focusPos !== null) {
    const lo = Math.min(input.anchorPos, input.focusPos);
    const hi = Math.max(input.anchorPos, input.focusPos);
    minPos = Math.min(minPos, lo);
    maxPos = Math.max(maxPos, hi);
  }

  return maxPos > minPos ? { from: minPos, to: maxPos } : null;
}

function docHasImageNode(doc: DocNode): boolean {
  let found = false;
  doc.descendants((node) => {
    if (found) return false;
    if (node.type.name === "image") {
      found = true;
      return false;
    }
    return true;
  });
  return found;
}

function collectMediaNodeBounds(view: EditorView): MediaNodeBounds[] {
  const out: MediaNodeBounds[] = [];
  view.state.doc.descendants((node, pos) => {
    if (node.type.name !== "image") return true;
    const dom = view.nodeDOM(pos);
    if (dom instanceof HTMLElement) {
      out.push({ pos, endPos: pos + node.nodeSize, rect: dom.getBoundingClientRect() });
    }
    return false;
  });
  return out;
}

/**
 * Selects any inline `image` (image/video) nodes inside `editorView` whose DOM
 * boxes intersect `sweep`, focusing the editor so Backspace/Delete works
 * immediately even when the drag started on surrounding row padding.
 */
export function selectInlineMediaByDragSweep(
  editorView: EditorView,
  sweep: DragSweepPoints,
  anchorPos: number | null = null,
): boolean {
  if (editorView.isDestroyed) return false;
  const mediaNodes = collectMediaNodeBounds(editorView);
  if (mediaNodes.length === 0) return false;
  const focusFound = editorView.posAtCoords({ left: sweep.endX, top: sweep.endY });
  const focusPos = focusFound
    ? Math.max(0, Math.min(focusFound.pos, editorView.state.doc.content.size))
    : null;
  const span = computeMediaDragSelectionSpan({
    anchorPos,
    focusPos,
    mediaNodes,
    sweep,
  });
  if (!span) return false;
  const clampedFrom = Math.max(0, Math.min(span.from, editorView.state.doc.content.size));
  const clampedTo = Math.max(clampedFrom, Math.min(span.to, editorView.state.doc.content.size));
  if (
    editorView.state.selection.from !== clampedFrom
    || editorView.state.selection.to !== clampedTo
  ) {
    const sel = TextSelection.create(editorView.state.doc, clampedFrom, clampedTo);
    editorView.dispatch(editorView.state.tr.setSelection(sel));
  }
  if (!editorView.hasFocus()) {
    editorView.dom.focus({ preventScroll: true });
    editorView.focus();
  }
  return true;
}

function buildSelectedMediaDecorations(state: EditorState): DecorationSet {
  const { selection, doc } = state;
  if (selection.empty) return DecorationSet.empty;
  const decorations: Decoration[] = [];
  doc.nodesBetween(selection.from, selection.to, (node, pos) => {
    if (node.type.name === "image" && pos >= selection.from && pos + node.nodeSize <= selection.to) {
      decorations.push(Decoration.node(pos, pos + node.nodeSize, {
        "data-media-selected": "true",
        class: PM_MEDIA_SELECTED_CLASS,
      }));
    }
    return true;
  });
  return decorations.length > 0 ? DecorationSet.create(doc, decorations) : DecorationSet.empty;
}

const LIVE_BLOCK_MEDIA_SELECTION_KEY = new PluginKey<DecorationSet>("live-block-media-selection");

/**
 * Enables marquee/drag selection ("框选") across inline images and videos inside
 * a single `LiveBlockEditor` and renders `[data-media-selected="true"]` on every
 * `image` (image or inline video) node covered by the active ProseMirror selection.
 */
export function liveBlockMediaSelectionPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: LIVE_BLOCK_MEDIA_SELECTION_KEY,
    state: {
      init: (_config, state) => buildSelectedMediaDecorations(state),
      apply: (tr, prev, _old, state) =>
        tr.docChanged || tr.selectionSet ? buildSelectedMediaDecorations(state) : prev,
    },
    props: {
      decorations: (state) => LIVE_BLOCK_MEDIA_SELECTION_KEY.getState(state) ?? DecorationSet.empty,
    },
    view(editorView) {
      const ownerDoc = editorView.dom.ownerDocument;
      let drag: {
        readonly startX: number;
        readonly startY: number;
        readonly anchorPos: number | null;
        readonly startedOnMedia: boolean;
        readonly ownRow: Element | null;
        activated: boolean;
      } | null = null;

      const stopDocListeners = () => {
        ownerDoc.removeEventListener("pointermove", onPointerMove, true);
        ownerDoc.removeEventListener("pointerup", onPointerEnd, true);
        ownerDoc.removeEventListener("pointercancel", onPointerEnd, true);
      };

      const onPointerMove = (event: PointerEvent) => {
        if (!drag || editorView.isDestroyed) return;
        if ((event.buttons & 1) === 0) {
          onPointerEnd();
          return;
        }
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.activated && Math.hypot(dx, dy) <= MEDIA_DRAG_THRESHOLD_PX) return;

        // If the pointer crossed into another timeline row, yield immediately to `useFlowSelectionDelete`.
        const hit = ownerDoc.elementFromPoint(event.clientX, event.clientY);
        const hitRow = hit?.closest("[data-timeline-row-id]") ?? null;
        if (drag.ownRow && hitRow && hitRow !== drag.ownRow) {
          drag = null;
          stopDocListeners();
          return;
        }

        const selected = selectInlineMediaByDragSweep(
          editorView,
          {
            startX: drag.startX,
            startY: drag.startY,
            endX: event.clientX,
            endY: event.clientY,
          },
          drag.anchorPos,
        );
        if (!selected) return;

        drag.activated = true;
        suppressFlowMediaClickAfterDrag();
        event.preventDefault();
      };

      const onPointerEnd = () => {
        if (drag?.activated) {
          suppressFlowMediaClickAfterDrag();
        }
        drag = null;
        stopDocListeners();
      };

      const onPointerDown = (event: PointerEvent) => {
        if (event.button !== 0 || event.pointerType === "touch" || editorView.isDestroyed) return;
        if (!docHasImageNode(editorView.state.doc)) return;
        if (isMediaControlHit(event.target, event.clientY)) return;

        const targetEl = event.target instanceof Element ? event.target : null;
        const startedOnMedia = Boolean(targetEl?.closest(SELECTABLE_MEDIA_SELECTOR));
        const anchorFound = editorView.posAtCoords({ left: event.clientX, top: event.clientY });
        const anchorPos = anchorFound
          ? Math.max(0, Math.min(anchorFound.pos, editorView.state.doc.content.size))
          : null;
        drag = {
          startX: event.clientX,
          startY: event.clientY,
          anchorPos,
          startedOnMedia,
          ownRow: editorView.dom.closest("[data-timeline-row-id]"),
          activated: false,
        };
        ownerDoc.addEventListener("pointermove", onPointerMove, true);
        ownerDoc.addEventListener("pointerup", onPointerEnd, true);
        ownerDoc.addEventListener("pointercancel", onPointerEnd, true);
      };

      const onClickCapture = (event: MouseEvent) => {
        if (!isFlowMediaDragClickSuppressed()) return;
        const targetEl = event.target instanceof Element ? event.target : null;
        if (targetEl?.closest(SELECTABLE_MEDIA_SELECTOR)) {
          event.preventDefault();
          event.stopPropagation();
        }
      };

      const onDragStart = (event: DragEvent) => {
        const targetEl = event.target instanceof Element ? event.target : null;
        if (targetEl?.closest(SELECTABLE_MEDIA_SELECTOR)) {
          event.preventDefault();
        }
      };

      editorView.dom.addEventListener("pointerdown", onPointerDown, true);
      editorView.dom.addEventListener("click", onClickCapture, true);
      editorView.dom.addEventListener("dragstart", onDragStart, true);

      return {
        destroy() {
          drag = null;
          stopDocListeners();
          editorView.dom.removeEventListener("pointerdown", onPointerDown, true);
          editorView.dom.removeEventListener("click", onClickCapture, true);
          editorView.dom.removeEventListener("dragstart", onDragStart, true);
        },
      };
    },
  });
}
