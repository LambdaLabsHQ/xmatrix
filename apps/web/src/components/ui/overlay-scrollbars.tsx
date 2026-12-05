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

interface Scroller {
  element: Element;
  thumbs: Partial<Record<Axis, HTMLDivElement>>;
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
  // Paper tables and fenced code keep a native thin bar (globals.css); drawing
  // an overlay thumb on top would double the gutter and hide the affordance.
  if (element instanceof HTMLElement && element.matches(".message-table-scroll, .page-table-scroll, .message-code-scroll")) {
    return [];
  }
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

    const release = (scroller: Scroller) => {
      window.clearTimeout(scroller.hideTimer);
      for (const thumb of Object.values(scroller.thumbs)) thumb?.remove();
      active.delete(scroller.element);
    };

    const scheduleHide = (scroller: Scroller) => {
      window.clearTimeout(scroller.hideTimer);
      if (scroller.held) return;
      scroller.hideTimer = window.setTimeout(() => {
        for (const thumb of Object.values(scroller.thumbs)) thumb?.removeAttribute("data-visible");
        scroller.hideTimer = window.setTimeout(() => release(scroller), 200);
      }, HIDE_AFTER_MS);
    };

    const placeAll = () => {
      frame = 0;
      // Batch every layout read across active scrollers before mutating thumb
      // styles so multiple scrollers do not interleave read/write reflows.
      const updates: Array<{
        thumb: HTMLDivElement;
        visible: boolean;
        left: string;
        top: string;
        width: string;
        height: string;
      }> = [];
      for (const scroller of active.values()) {
        const { element } = scroller;
        if (!element.isConnected) {
          release(scroller);
          continue;
        }
        const box = viewportBox(element);
        for (const [axis, thumb] of Object.entries(scroller.thumbs) as [Axis, HTMLDivElement][]) {
          const vertical = axis === "y";
          const track = trackLength(scroller, axis, box);
          const geometry = overlayThumb(vertical ? element.clientHeight : element.clientWidth,
            vertical ? element.scrollHeight : element.scrollWidth,
            scrollFraction(element, axis, scroller.reversed[axis]), track);
          if (!geometry) {
            updates.push({ thumb, visible: false, left: "", top: "", width: "", height: "" });
            continue;
          }
          updates.push({
            thumb,
            visible: true,
            left: `${vertical ? box.left + box.width - THICKNESS : box.left + INSET + geometry.start}px`,
            top: `${vertical ? box.top + INSET + geometry.start : box.top + box.height - THICKNESS}px`,
            width: `${vertical ? THICKNESS : geometry.length}px`,
            height: `${vertical ? geometry.length : THICKNESS}px`,
          });
        }
      }
      for (const u of updates) {
        if (!u.visible) {
          if (u.thumb.hasAttribute("data-visible")) u.thumb.removeAttribute("data-visible");
          continue;
        }
        if (u.thumb.style.left !== u.left) u.thumb.style.left = u.left;
        if (u.thumb.style.top !== u.top) u.thumb.style.top = u.top;
        if (u.thumb.style.width !== u.width) u.thumb.style.width = u.width;
        if (u.thumb.style.height !== u.height) u.thumb.style.height = u.height;
        if (!u.thumb.hasAttribute("data-visible")) u.thumb.setAttribute("data-visible", "");
      }
    };
    const schedulePlace = () => {
      if (!frame) frame = window.requestAnimationFrame(placeAll);
    };

    const drag = (scroller: Scroller, axis: Axis, thumb: HTMLDivElement, event: PointerEvent) => {
      if (event.button !== 0) return;
      event.preventDefault();
      thumb.setPointerCapture(event.pointerId);
      const { element } = scroller;
      const vertical = axis === "y";
      const start = vertical ? event.clientY : event.clientX;
      const from = vertical ? element.scrollTop : element.scrollLeft;
      const length = vertical ? thumb.offsetHeight : thumb.offsetWidth;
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
        thumb.className = "overlay-scrollbar-thumb absolute opacity-0 transition-opacity duration-200 ease-out data-[visible]:opacity-100 data-[visible]:duration-0 data-[visible]:pointer-events-auto before:content-[''] before:absolute before:rounded-full before:bg-[oklch(0.3_0_0/0.42)] before:transition-[width,height,background-color] before:duration-120 before:ease-out data-[axis=y]:before:inset-y-0 data-[axis=y]:before:right-[2px] data-[axis=y]:before:w-[6px] data-[axis=x]:before:inset-x-0 data-[axis=x]:before:bottom-[2px] data-[axis=x]:before:h-[6px] data-[axis=y]:hover:before:w-[9px] data-[axis=y]:data-[dragging]:before:w-[9px] data-[axis=x]:hover:before:h-[9px] data-[axis=x]:data-[dragging]:before:h-[9px] hover:before:bg-[oklch(0.3_0_0/0.58)] data-[dragging]:before:bg-[oklch(0.3_0_0/0.58)]";
        thumb.dataset.axis = axis;
        thumb.addEventListener("pointerenter", () => {
          scroller.held = true;
          window.clearTimeout(scroller.hideTimer);
        });
        thumb.addEventListener("pointerleave", () => {
          if (thumb.hasAttribute("data-dragging")) return;
          scroller.held = false;
          scheduleHide(scroller);
        });
        thumb.addEventListener("pointerdown", (event) => drag(scroller, axis, thumb, event));
        layer.appendChild(thumb);
        scroller.thumbs[axis] = thumb;
      }
      active.set(element, scroller);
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

  return <div ref={layerRef} className="overlay-scrollbars fixed inset-0 z-[2147483647] overflow-hidden pointer-events-none" aria-hidden="true" />;
}
