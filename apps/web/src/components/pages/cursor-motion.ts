"use client";

import {
  createContext,
  createElement,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";

export const CURSOR_GLIDE_MAX_AGE_MS = 2_000;
export const CURSOR_GLIDE_MIN_DELTA_PX = 2;
export const CURSOR_GLIDE_SAME_LINE_MAX_DY_PX = 4;
export const CURSOR_GLIDE_SAME_LINE_MAX_DX_PX = 160;
export const CURSOR_GLIDE_SAME_LINE_MS = 95;
export const CURSOR_GLIDE_CROSS_BLOCK_MS = 260;
export const CURSOR_GLIDE_FAR_DISTANCE_PX = 480;
export const CURSOR_GLIDE_FAR_CLAMP_PX = 140;
export const CURSOR_GLIDE_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";

export interface CursorGlidePlan {
  readonly dx: number;
  readonly dy: number;
  readonly durationMs: number;
  readonly easing: string;
  readonly fromOpacity: number;
}

/**
 * Pure FLIP motion planner for collaborative cursor transitions:
 * - Skips when reduced-motion is enabled, delta < 2px, or stored coordinate is stale (> 2s).
 * - Uses crisp 95ms character-tracking glide for small same-line steps.
 * - Uses smooth 260ms glide for cross-line / cross-block moves, clamping far off-viewport
 *   entrances (> 480px) along their direction vector to ~140px with a gentle 0.35 -> 1 fade.
 */
export function computeCursorGlide(params: {
  readonly dx: number;
  readonly dy: number;
  readonly ageMs: number;
  readonly reducedMotion: boolean;
}): CursorGlidePlan | null {
  if (params.reducedMotion) return null;
  if (!Number.isFinite(params.dx) || !Number.isFinite(params.dy)) return null;
  if (params.ageMs < 0 || params.ageMs > CURSOR_GLIDE_MAX_AGE_MS) return null;
  const dist = Math.hypot(params.dx, params.dy);
  if (dist < CURSOR_GLIDE_MIN_DELTA_PX) return null;

  if (
    Math.abs(params.dy) < CURSOR_GLIDE_SAME_LINE_MAX_DY_PX
    && Math.abs(params.dx) <= CURSOR_GLIDE_SAME_LINE_MAX_DX_PX
  ) {
    return {
      dx: params.dx,
      dy: params.dy,
      durationMs: CURSOR_GLIDE_SAME_LINE_MS,
      easing: CURSOR_GLIDE_EASING,
      fromOpacity: 1,
    };
  }

  if (dist > CURSOR_GLIDE_FAR_DISTANCE_PX) {
    const scale = CURSOR_GLIDE_FAR_CLAMP_PX / dist;
    return {
      dx: params.dx * scale,
      dy: params.dy * scale,
      durationMs: CURSOR_GLIDE_CROSS_BLOCK_MS,
      easing: CURSOR_GLIDE_EASING,
      fromOpacity: 0.35,
    };
  }

  return {
    dx: params.dx,
    dy: params.dy,
    durationMs: CURSOR_GLIDE_CROSS_BLOCK_MS,
    easing: CURSOR_GLIDE_EASING,
    fromOpacity: 1,
  };
}

interface CursorAnchor {
  readonly docX: number;
  readonly docY: number;
  readonly scrollEl: HTMLElement | null;
  readonly blockId?: string;
  readonly textOffset?: number;
  readonly at: number;
}

interface CursorMotionTracker {
  read(actorKey: string): CursorAnchor | undefined;
  write(actorKey: string, anchor: CursorAnchor): void;
  getScrollContainer(): HTMLElement | null;
  setScrollContainer(el: HTMLElement | null): void;
  clear(): void;
}

function createCursorMotionTracker(): CursorMotionTracker {
  const anchors = new Map<string, CursorAnchor>();
  let scrollContainer: HTMLElement | null = null;
  return {
    read(actorKey: string) {
      return anchors.get(actorKey);
    },
    write(actorKey: string, anchor: CursorAnchor) {
      anchors.set(actorKey, anchor);
    },
    getScrollContainer() {
      return scrollContainer;
    },
    setScrollContainer(el: HTMLElement | null) {
      scrollContainer = el;
    },
    clear() {
      anchors.clear();
    },
  };
}

const CursorMotionContext = createContext<CursorMotionTracker | null>(null);

/**
 * Channel-scoped FLIP coordinate registry for `PageCollaborativeCursor`.
 * Discards stored cursor positions automatically when switching channels or unmounting.
 * When `scrollContainer` is supplied, `useCursorGlide` reads it in O(1) without
 * walking ancestors via `getComputedStyle(node).overflowY` (avoiding forced style recalc).
 */
export function CursorMotionScopeProvider({
  scopeKey,
  scrollContainer = null,
  children,
}: {
  readonly scopeKey: string | null | undefined;
  readonly scrollContainer?: HTMLElement | null;
  readonly children: ReactNode;
}) {
  const tracker = useMemo(() => {
    void scopeKey;
    return createCursorMotionTracker();
  }, [scopeKey]);
  tracker.setScrollContainer(scrollContainer);
  return createElement(CursorMotionContext.Provider, { value: tracker }, children);
}

/**
 * Resolves the nearest vertical scroll container without invoking `getComputedStyle`
 * when inside a known timeline/virtuoso scroll root.
 */
export function findVerticalScrollContainer(el: HTMLElement): HTMLElement | null {
  const knownHost = el.closest<HTMLElement>(".app-message-timeline, [data-virtuoso-scroller]");
  if (knownHost && knownHost !== el) return knownHost;
  let node = el.parentElement;
  while (node && node !== document.body && node !== document.documentElement) {
    const overflowY = getComputedStyle(node).overflowY;
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

function measureCursorAnchor(
  el: HTMLElement,
  scrollEl: HTMLElement | null,
  now: number,
  blockId?: string,
  textOffset?: number,
): CursorAnchor | null {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  if (scrollEl) {
    const hostRect = scrollEl.getBoundingClientRect();
    return {
      docX: rect.left - hostRect.left + scrollEl.scrollLeft,
      docY: rect.top - hostRect.top + scrollEl.scrollTop,
      scrollEl,
      blockId,
      textOffset,
      at: now,
    };
  }
  return {
    docX: rect.left + window.scrollX,
    docY: rect.top + window.scrollY,
    scrollEl: null,
    blockId,
    textOffset,
    at: now,
  };
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Applies a compositor-only Web Animations API FLIP glide whenever a collaborative cursor
 * moves to a different block or text offset, while canceling cleanly on
 * user scroll so manual scrolling never produces ghost trails.
 */
export function useCursorGlide(
  ref: RefObject<HTMLElement | null>,
  actorKey: string | undefined,
  options?: { readonly blockId?: string; readonly textOffset?: number; readonly streaming?: boolean },
): void {
  const tracker = useContext(CursorMotionContext);
  const activeAnimRef = useRef<Animation | null>(null);
  const scrollCleanupRef = useRef<(() => void) | null>(null);
  const scrollElRef = useRef<HTMLElement | null>(null);
  const lastAnchorRef = useRef<CursorAnchor | null>(null);
  const blockId = options?.blockId;
  const textOffset = options?.textOffset;
  const streaming = Boolean(options?.streaming);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !actorKey || !tracker) return;

    const now = Date.now();
    const providedScrollEl = tracker.getScrollContainer();
    const scrollEl = providedScrollEl?.isConnected
      ? providedScrollEl
      : scrollElRef.current?.isConnected
        ? scrollElRef.current
        : (scrollElRef.current = findVerticalScrollContainer(el));

    const detachScrollListener = () => {
      scrollCleanupRef.current?.();
      scrollCleanupRef.current = null;
    };

    // If an animation is currently running, capture its live visual coordinate first
    // before canceling so mid-flight retargets glide seamlessly from the visible pixel.
    let origin = tracker.read(actorKey);
    if (activeAnimRef.current) {
      if (activeAnimRef.current.playState === "running") {
        const visualAnchor = measureCursorAnchor(el, scrollEl, now, origin?.blockId, origin?.textOffset);
        if (visualAnchor) origin = visualAnchor;
      }
      detachScrollListener();
      activeAnimRef.current.cancel();
      activeAnimRef.current = null;
    }

    // A time or status change can resize a neighboring flag. Follow that
    // layout immediately and glide only when the caret's text position moves.
    const skipSameBlockGlide = blockId !== undefined && origin?.blockId === blockId
      && (streaming || origin.textOffset === textOffset);
    const needsImmediateFlip = Boolean(
      !skipSameBlockGlide
      && origin
      && origin.scrollEl === scrollEl
      && now - origin.at >= 0
      && now - origin.at <= CURSOR_GLIDE_MAX_AGE_MS
      && typeof el.animate === "function"
      && !prefersReducedMotion(),
    );

    let cancelDeferredMeasure: (() => void) | null = null;
    if (!needsImmediateFlip) {
      // No FLIP glide is needed before paint (initial mount, channel switch,
      // same-block update, stale origin > 2s, or reduced-motion). Defer the
      // baseline anchor read past paint so Blink's natural layout pass handles
      // it with zero forced synchronous RecalcStyle/Layout.
      let timerId: ReturnType<typeof setTimeout> | null = null;
      const rafId = typeof window !== "undefined" && typeof window.requestAnimationFrame === "function"
        ? window.requestAnimationFrame(() => {
            timerId = setTimeout(() => {
              timerId = null;
              if (!el.isConnected) return;
              const measured = measureCursorAnchor(el, scrollEl, Date.now(), blockId, textOffset);
              if (!measured) return;
              lastAnchorRef.current = measured;
              tracker.write(actorKey, measured);
            }, 0);
          })
        : 0;
      cancelDeferredMeasure = () => {
        if (rafId) window.cancelAnimationFrame(rafId);
        if (timerId !== null) clearTimeout(timerId);
      };
    } else {
      const current = measureCursorAnchor(el, scrollEl, now, blockId, textOffset);
      if (current) {
        lastAnchorRef.current = current;
        tracker.write(actorKey, current);

        const plan = computeCursorGlide({
          dx: origin!.docX - current.docX,
          dy: origin!.docY - current.docY,
          ageMs: now - origin!.at,
          reducedMotion: false,
        });
        if (plan) {
          const fromFrame: Keyframe = {
            transform: `translate3d(${plan.dx}px, ${plan.dy}px, 0)`,
            ...(plan.fromOpacity < 1 ? { opacity: plan.fromOpacity } : {}),
          };
          const toFrame: Keyframe = {
            transform: "translate3d(0, 0, 0)",
            ...(plan.fromOpacity < 1 ? { opacity: 1 } : {}),
          };
          const anim = el.animate([fromFrame, toFrame], {
            duration: plan.durationMs,
            easing: plan.easing,
            fill: "none",
          });
          activeAnimRef.current = anim;

          const scrollTarget: EventTarget = scrollEl ?? window;
          const handleScroll = () => {
            if (activeAnimRef.current === anim) {
              anim.cancel();
              activeAnimRef.current = null;
            }
            detachScrollListener();
            const refreshed = measureCursorAnchor(el, scrollEl, Date.now(), blockId, textOffset);
            if (refreshed) {
              lastAnchorRef.current = refreshed;
              tracker.write(actorKey, refreshed);
            }
          };
          scrollTarget.addEventListener("scroll", handleScroll, { passive: true });
          scrollCleanupRef.current = () => {
            scrollTarget.removeEventListener("scroll", handleScroll);
          };

          const finishCleanup = () => {
            if (activeAnimRef.current === anim) activeAnimRef.current = null;
            detachScrollListener();
          };
          anim.addEventListener("finish", finishCleanup, { once: true });
          anim.addEventListener("cancel", finishCleanup, { once: true });
        }
      }
    }

    return () => {
      cancelDeferredMeasure?.();
      detachScrollListener();
      const committed = lastAnchorRef.current;
      if (committed && tracker.read(actorKey) === committed) {
        // Refresh the last committed post-layout anchor instead of re-measuring during unmount:
        // React removes sibling nodes (e.g. unwrapping a reading highlight) before unmount
        // cleanups run, so measuring mid-mutation DOM geometry would poison the FLIP origin.
        const refreshed: CursorAnchor = { ...committed, at: Date.now() };
        lastAnchorRef.current = refreshed;
        tracker.write(actorKey, refreshed);
      }
      if (activeAnimRef.current) {
        activeAnimRef.current.cancel();
        activeAnimRef.current = null;
      }
    };
  }, [actorKey, blockId, ref, streaming, textOffset, tracker]);
}
