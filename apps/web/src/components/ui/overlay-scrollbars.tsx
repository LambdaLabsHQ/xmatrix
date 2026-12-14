"use client";

import { useEffect, useRef } from "react";
import { OVERLAY_SCROLLBARS_ATTRIBUTE } from "./overlay-scrollbars-mode";

/**
 * Scrollbars that float over the content the way macOS and iOS draw them.
 *
 * Where the platform already overlays its scrollbars (macOS, iOS, Android)
 * nothing changes. Where it reserves a permanent gutter (Chrome and Electron on
 * Windows and Linux, or macOS set to always show them) the root layout marks
 * the document with `data-overlay-scrollbars`, globals.css hides the native
 * bars, and this layer draws a thin thumb over whatever is scrolling, fading
 * out shortly after it stops. A thumb under the pointer stays, widens and can
 * be dragged. Scrollers styled `scrollbar-width: none` keep no scrollbar.
 */

const HIDE_AFTER_MS = 900;
/** The hit area across the thumb; the visible pill sits inside it. */
const THICKNESS = 12;
const MIN_LENGTH = 28;
const INSET = 2;

/** Where a thumb sits along a track of `track` pixels, or null when nothing overflows. */
export function overlayThumb(viewport: number, content: number, fraction: number, track: number) {
  if (content - viewport < 1 || track <= 0) return null;
  const length = Math.min(track, Math.max(MIN_LENGTH, (track * viewport) / content));
  return { start: (track - length) * Math.min(1, Math.max(0, fraction)), length };
}

type Axis = "y" | "x";

interface ThumbState {
  element: HTMLDivElement;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
}

interface Scroller {
  element: Element;
  thumbs: Partial<Record<Axis, ThumbState>>;
  reversed: Partial<Record<Axis, boolean>>;
  hideTimer: number | undefined;
  held: boolean;
}

function scrollingElementOf(target: EventTarget | null): Element | null {
  if (target === document) return document.scrollingElement;
  return target instanceof Element ? target : null;
}

function scrollAxes(element: Element, style: CSSStyleDeclaration): Axis[] {
  if (style.getPropertyValue("scrollbar-width") === "none") return [];
  const root = element === document.scrollingElement;
  const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll" || (root && overflow === "visible");
  const axes: Axis[] = [];
  if (scrolls(style.overflowY)) axes.push("y");
  if (scrolls(style.overflowX)) axes.push("x");
  return axes;
}

/** The scroller's padding box in viewport coordinates. */
function viewportBox(element: Element) {
  if (element === document.scrollingElement) {
    return { left: 0, top: 0, width: document.documentElement.clientWidth, height: document.documentElement.clientHeight };
  }
  const rect = element.getBoundingClientRect();
  return { left: rect.left + element.clientLeft, top: rect.top + element.clientTop,
    width: element.clientWidth, height: element.clientHeight };
}

/** How far along the scroller is, 0 at the start; reversed flex columns count their negative offsets from the end. */
function scrollFraction(element: Element, axis: Axis, reversed: boolean | undefined) {
  const offset = axis === "y" ? element.scrollTop : element.scrollLeft;
  const max = axis === "y" ? element.scrollHeight - element.clientHeight : element.scrollWidth - element.clientWidth;
  if (max <= 0) return 0;
  return reversed ? 1 + offset / max : offset / max;
}

function overflows(element: Element, axis: Axis) {
  return axis === "y" ? element.scrollHeight - element.clientHeight >= 1 : element.scrollWidth - element.clientWidth >= 1;
}

/** The thumb's track, leaving the corner to the other thumb only when that axis overflows too. */
function trackLength(scroller: Scroller, axis: Axis, box: ReturnType<typeof viewportBox>) {
  const other: Axis = axis === "y" ? "x" : "y";
  const corner = scroller.thumbs[other] && overflows(scroller.element, other) ? THICKNESS : 0;
  return (axis === "y" ? box.height : box.width) - 2 * INSET - corner;
}

export function OverlayScrollbars() {
  const layerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const active = new Map<Element, Scroller>();
    let frame = 0;

    const syncLayerVisibility = () => {
      layer.classList.toggle("hidden", active.size === 0);
    };

    const release = (scroller: Scroller) => {
      window.clearTimeout(scroller.hideTimer);
      for (const state of Object.values(scroller.thumbs)) state?.element.remove();
      active.delete(scroller.element);
      syncLayerVisibility();
    };

    const scheduleHide = (scroller: Scroller) => {
      window.clearTimeout(scroller.hideTimer);
      if (scroller.held) return;
      scroller.hideTimer = window.setTimeout(() => {
        for (const state of Object.values(scroller.thumbs)) {
          if (!state) continue;
          state.visible = false;
          state.element.removeAttribute("data-visible");
        }
        scroller.hideTimer = window.setTimeout(() => release(scroller), 200);
      }, HIDE_AFTER_MS);
    };

    const placeAll = () => {
      frame = 0;
      // Batch every layout read across active scrollers before mutating thumb
      // styles so multiple scrollers do not interleave read/write reflows, and
      // move thumbs via GPU translate3d rather than layout-dirtying left/top.
      const updates: Array<{
        state: ThumbState;
        visible: boolean;
        x: number;
        y: number;
        width: number;
        height: number;
      }> = [];
      for (const scroller of active.values()) {
        const { element } = scroller;
        if (!element.isConnected) {
          release(scroller);
          continue;
        }
        const box = viewportBox(element);
        for (const [axis, state] of Object.entries(scroller.thumbs) as [Axis, ThumbState][]) {
          const vertical = axis === "y";
          const track = trackLength(scroller, axis, box);
          const geometry = overlayThumb(vertical ? element.clientHeight : element.clientWidth,
            vertical ? element.scrollHeight : element.scrollWidth,
            scrollFraction(element, axis, scroller.reversed[axis]), track);
          if (!geometry) {
            updates.push({ state, visible: false, x: 0, y: 0, width: 0, height: 0 });
            continue;
          }
          updates.push({
            state,
            visible: true,
            x: vertical ? box.left + box.width - THICKNESS : box.left + INSET + geometry.start,
            y: vertical ? box.top + INSET + geometry.start : box.top + box.height - THICKNESS,
            width: vertical ? THICKNESS : geometry.length,
            height: vertical ? geometry.length : THICKNESS,
          });
        }
      }
      for (const u of updates) {
        const { state } = u;
        const thumb = state.element;
        if (!u.visible) {
          if (state.visible) {
            state.visible = false;
            thumb.removeAttribute("data-visible");
          }
          continue;
        }
        if (state.width !== u.width) {
          state.width = u.width;
          thumb.style.width = `${u.width}px`;
        }
        if (state.height !== u.height) {
          state.height = u.height;
          thumb.style.height = `${u.height}px`;
        }
        if (state.x !== u.x || state.y !== u.y) {
          state.x = u.x;
          state.y = u.y;
          thumb.style.transform = `translate3d(${u.x}px, ${u.y}px, 0)`;
        }
        if (!state.visible) {
          state.visible = true;
          thumb.setAttribute("data-visible", "");
        }
      }
    };
    const schedulePlace = () => {
      if (!frame) frame = window.requestAnimationFrame(placeAll);
    };

    const drag = (scroller: Scroller, axis: Axis, state: ThumbState, event: PointerEvent) => {
      if (event.button !== 0) return;
      const thumb = state.element;
      event.preventDefault();
      thumb.setPointerCapture(event.pointerId);
      const { element } = scroller;
      const vertical = axis === "y";
      const start = vertical ? event.clientY : event.clientX;
      const from = vertical ? element.scrollTop : element.scrollLeft;
      const length = vertical ? (state.height || thumb.offsetHeight) : (state.width || thumb.offsetWidth);
      const track = trackLength(scroller, axis, viewportBox(element));
      const max = vertical ? element.scrollHeight - element.clientHeight : element.scrollWidth - element.clientWidth;
      const ratio = track > length ? max / (track - length) : 0;
      thumb.setAttribute("data-dragging", "");
      const move = (next: PointerEvent) => {
        const to = from + ((vertical ? next.clientY : next.clientX) - start) * ratio;
        if (vertical) element.scrollTop = to;
        else element.scrollLeft = to;
      };
      const end = () => {
        thumb.removeAttribute("data-dragging");
        thumb.removeEventListener("pointermove", move);
        thumb.removeEventListener("pointerup", end);
        thumb.removeEventListener("pointercancel", end);
        if (!thumb.matches(":hover")) {
          scroller.held = false;
          scheduleHide(scroller);
        }
      };
      thumb.addEventListener("pointermove", move);
      thumb.addEventListener("pointerup", end);
      thumb.addEventListener("pointercancel", end);
    };

    const track = (element: Element): Scroller | null => {
      const existing = active.get(element);
      if (existing) return existing;
      const style = getComputedStyle(element);
      const axes = scrollAxes(element, style);
      if (axes.length === 0) return null;
      const reversed = style.flexDirection;
      const scroller: Scroller = { element, thumbs: {}, hideTimer: undefined, held: false,
        reversed: { y: reversed === "column-reverse", x: reversed === "row-reverse" } };
      for (const axis of axes) {
        const thumb = document.createElement("div");
        thumb.className = "overlay-scrollbar-thumb absolute left-0 top-0 will-change-transform opacity-0 transition-opacity duration-200 ease-out data-[visible]:opacity-100 data-[visible]:duration-0 data-[visible]:pointer-events-auto before:content-[''] before:absolute before:rounded-full before:bg-[oklch(0.3_0_0/0.42)] before:transition-[width,height,background-color] before:duration-120 before:ease-out data-[axis=y]:before:inset-y-0 data-[axis=y]:before:right-[2px] data-[axis=y]:before:w-[6px] data-[axis=x]:before:inset-x-0 data-[axis=x]:before:bottom-[2px] data-[axis=x]:before:h-[6px] data-[axis=y]:hover:before:w-[9px] data-[axis=y]:data-[dragging]:before:w-[9px] data-[axis=x]:hover:before:h-[9px] data-[axis=x]:data-[dragging]:before:h-[9px] hover:before:bg-[oklch(0.3_0_0/0.58)] data-[dragging]:before:bg-[oklch(0.3_0_0/0.58)]";
        thumb.dataset.axis = axis;
        const state: ThumbState = { element: thumb, x: Number.NaN, y: Number.NaN, width: -1, height: -1, visible: false };
        thumb.addEventListener("pointerenter", () => {
          scroller.held = true;
          window.clearTimeout(scroller.hideTimer);
        });
        thumb.addEventListener("pointerleave", () => {
          if (thumb.hasAttribute("data-dragging")) return;
          scroller.held = false;
          scheduleHide(scroller);
        });
        thumb.addEventListener("pointerdown", (event) => drag(scroller, axis, state, event));
        layer.appendChild(thumb);
        scroller.thumbs[axis] = state;
      }
      active.set(element, scroller);
      syncLayerVisibility();
      return scroller;
    };

    const onScroll = (event: Event) => {
      if (!document.documentElement.hasAttribute(OVERLAY_SCROLLBARS_ATTRIBUTE)) return;
      const element = scrollingElementOf(event.target);
      const scroller = element && track(element);
      if (scroller) scheduleHide(scroller);
      if (active.size > 0) schedulePlace();
    };
    const onResize = () => {
      if (active.size > 0) schedulePlace();
    };

    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onResize);
      window.cancelAnimationFrame(frame);
      for (const scroller of active.values()) release(scroller);
    };
  }, []);

  return <div ref={layerRef} className="overlay-scrollbars fixed inset-0 z-[2147483647] overflow-hidden pointer-events-none hidden" aria-hidden="true" />;
}
