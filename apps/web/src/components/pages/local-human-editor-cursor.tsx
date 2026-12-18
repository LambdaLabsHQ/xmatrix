"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";
import { tableCanScrollHorizontally } from "@xmatrix/core-mbt";
import type { FaceOf } from "@xmatrix/protocol";
import type { EditorView } from "prosemirror-view";
import { cn } from "@/lib/utils";
import { useAnimationVisibility } from "@/components/ui/animation-visibility";
import { collaborativeSelectionBackground } from "../dashboard/collaborative-selection";
import { isTargetOwnedByEditorDom } from "@/components/document/editor-foreign-ui";
import { Face } from "../dashboard/face";
import { findVerticalScrollContainer } from "./cursor-motion";
import { CURSOR_FLAG_FADE } from "./page-cursor-dom";
import {
  computeLocalHumanCursorLayout,
  isValidCaretViewportRect,
  LOCAL_CURSOR_DEFAULT_PILL_WIDTH_PX,
  isLocalHumanEditorSurfaceFocus,
  measureEdgeFromRects,
  shouldIgnoreLocalCursorMutation,
  shouldShowLocalHumanCursor,
  shouldShowLocalHumanCursorFlag,
  shouldUseCustomLocalCaret,
  type LocalHumanCursorCaretBox,
  type LocalHumanCursorHorizontalClip,
  type LocalHumanCursorPillPlacement,
  type LocalHumanCursorViewportRect,
} from "./local-human-cursor-layout";

export interface LocalHumanEditorCursorProps {
  /** Active ProseMirror view (`null` until mounted). */
  readonly view: EditorView | null;
  /** Positioned (`position: relative`) host container wrapping the editor DOM. */
  readonly containerRef: RefObject<HTMLElement | null>;
  /** Optional imperative ref populated with a zero-rerender sync callback for `dispatchTransaction`. */
  readonly syncRef?: MutableRefObject<(() => void) | null>;
  /** Human collaborator display name shown inside the solid `24px` pill. */
  readonly label: string;
  /** Solid collaborator ink color (matches `resolveWorkingCursorColor` / `pageAuthorColor`). */
  readonly color: string;
  /** Optional override for the vertical caret bar & selection highlight (e.g., calm paper ink on solo drafts). */
  readonly barColor?: string;
  /** Collaborator face rendered inside the leftmost `20px` concentric avatar circle. */
  readonly face: FaceOf;
  /** False when the editor is read-only. */
  readonly editable?: boolean;
  /** Temporarily hides the pill flag (e.g. while a Page selection formatting bar sits above the selection). */
  readonly hideFlag?: boolean;
  /** Concise status shown while actively typing (defaults to `"正在改"`). */
  readonly typingStatusText?: string;
  /** Concise status shown while the caret is parked/reading (defaults to `"在看"`). */
  readonly idleStatusText?: string;
}

const LOCAL_HUMAN_CURSOR_TYPING_SETTLE_MS = 450;
const LOCAL_HUMAN_CURSOR_GLIDE_TRANSITION = "transform 75ms cubic-bezier(0.22, 1, 0.36, 1)";
/**
 * Constant-velocity compositor glide used during continuous arrow-key repeat (~30ms cadence):
 * avoids restarting a 75ms ease-out curve on every repeat tick (which feels rubber-banded/sluggish),
 * while staying locked to 60/120Hz frame pacing.
 */
const LOCAL_HUMAN_CURSOR_REPEAT_TRANSITION = "transform 28ms linear";
const LOCAL_HUMAN_CURSOR_RAPID_MOVE_MS = 65;

function findLocalCursorVerticalScrollParent(el: HTMLElement): HTMLElement | null {
  return findVerticalScrollContainer(el);
}

function isLocalCursorFinePointerDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(pointer: fine)").matches;
}

function localCursorPrefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface LocalHumanCursorMeasuredCaret {
  readonly left: number;
  readonly top: number;
  readonly bottom: number;
  readonly lineHeight: number;
  /** A collapsed caret at the end of an unshared, single-line paragraph. */
  readonly clearLineEnd: boolean;
  readonly horizontalClip?: LocalHumanCursorHorizontalClip | null;
}

export interface LocalHumanCursorSurfaceAdapter {
  /** Underlying editable DOM element (`ProseMirror` root or `<textarea>`/`<input>`). */
  readonly element: HTMLElement;
  /** Returns true when this surface currently owns keyboard focus. */
  readonly isFocused: () => boolean;
  /** Returns true when the surface is editable right now. */
  readonly isEditable: () => boolean;
  /** Returns true while native IME composition is active (in addition to compositionstart/end). */
  readonly isComposing?: () => boolean;
  /** Returns viewport coordinates of the current caret, or `null` when unavailable. */
  readonly measureCaret: (hostRect: DOMRect, scale: number) => LocalHumanCursorMeasuredCaret | null;
  /** Optional extra listeners or teardown (e.g., mirror DOM node for textarea/input). */
  readonly setup?: (hooks: { readonly onSync: () => void; readonly onInstantSync: () => void }) => () => void;
}

function revealUnderPointer(
  flag: HTMLElement, pointer: { x: number; y: number },
  left: number, top: number, width: number, height: number,
) {
  const inside = pointer.x >= left && pointer.x < left + width && pointer.y >= top && pointer.y < top + height;
  flag.toggleAttribute("data-pointer-over", inside);
}

/**
 * Shared local human cursor controller used by BOTH ProseMirror editors (`LocalHumanEditorCursor`)
 * and inline comment `<textarea>`/`<input>` controls (`LocalHumanInputCursor`).
 * Guarantees identical solid-color `2.5px` bar + `24px` concentric avatar pill geometry,
 * glide motion, IME composition fallback, and touch-device native caret safety.
 */
export function useLocalHumanCursorController(params: {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly adapterFactory: () => LocalHumanCursorSurfaceAdapter | null;
  readonly adapterDeps: readonly unknown[];
  readonly syncRef?: MutableRefObject<(() => void) | null>;
  readonly label: string;
  readonly color: string;
  readonly barColor?: string;
  readonly face: FaceOf;
  readonly editable: boolean;
  readonly hideFlag: boolean;
  readonly typingStatusText?: string;
  readonly idleStatusText?: string;
}) {
  const {
    containerRef,
    adapterFactory,
    adapterDeps,
    syncRef,
    label,
    color,
    barColor,
    face,
    editable,
    hideFlag,
    typingStatusText,
    idleStatusText,
  } = params;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLSpanElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const internalSyncRef = useRef<(() => void) | null>(null);
  const surfaceElRef = useRef<HTMLElement | null>(null);
  const adapterFactoryRef = useRef(adapterFactory);
  adapterFactoryRef.current = adapterFactory;

  const [visible, setVisible] = useState(false);
  const [showBar, setShowBar] = useState(false);
  const [showFlag, setShowFlag] = useState(false);
  const [typing, setTyping] = useState(false);
  const barVisibilityRef = useAnimationVisibility(visible && showBar && !typing);
  const setBarRef = useCallback(
    (node: HTMLSpanElement | null) => {
      barRef.current = node;
      return barVisibilityRef(node);
    },
    [barVisibilityRef],
  );

  const effectiveBarColor = barColor ?? color;
  const configRef = useRef({ color: effectiveBarColor, editable });

  useEffect(() => {
    configRef.current = { color: effectiveBarColor, editable };
    const surfaceEl = surfaceElRef.current;
    if (!surfaceEl) return;
    if (editable) {
      surfaceEl.dataset.localHumanSelection = "true";
      surfaceEl.style.setProperty("--local-human-selection-bg", collaborativeSelectionBackground(effectiveBarColor));
    } else {
      delete surfaceEl.dataset.localHumanSelection;
      delete surfaceEl.dataset.localHumanCaret;
      surfaceEl.style.removeProperty("caret-color");
      surfaceEl.style.removeProperty("--local-human-selection-bg");
    }
    internalSyncRef.current?.();
  }, [effectiveBarColor, editable, label, hideFlag, typingStatusText, idleStatusText]);

  useEffect(() => {
    const container = containerRef.current;
    const adapter = container ? adapterFactoryRef.current() : null;
    if (!container || !adapter) {
      surfaceElRef.current = null;
      if (syncRef) syncRef.current = null;
      return;
    }

    const surfaceEl = adapter.element;
    surfaceElRef.current = surfaceEl;
    const ownerDoc = surfaceEl.ownerDocument;
    const scrollParent = findLocalCursorVerticalScrollParent(container);
    let composing = Boolean(adapter.isComposing?.());
    let frameId = 0;
    let typingTimer: number | null = null;
    let hasPaintedOnce = false;
    let lastCaretKey = "";
    let lastBarTop = 0;
    let lastMoveAt = 0;
    let repeatNavActive = false;
    let instantNextFrame = true;
    let userDrivenMovePending = false;
    let isTyping = false;
    let isVisible = false;
    let isBarShown = false;
    let isFlagShown = false;
    let appliedCustomCaret: boolean | null = null;
    let lastBarTransition = "";
    let lastBarHeight = -1;
    let lastPillTransition = "";
    let currentPlacement: LocalHumanCursorPillPlacement = "above";

    const finePointerMql = typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(pointer: fine)")
      : null;
    const reducedMotionMql = typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    let finePointer = finePointerMql ? finePointerMql.matches : isLocalCursorFinePointerDevice();
    let reducedMotion = reducedMotionMql ? reducedMotionMql.matches : localCursorPrefersReducedMotion();
    const onFinePointerChange = (e: MediaQueryListEvent) => { finePointer = e.matches; schedule(true, false); };
    const onReducedMotionChange = (e: MediaQueryListEvent) => { reducedMotion = e.matches; };
    finePointerMql?.addEventListener?.("change", onFinePointerChange);
    reducedMotionMql?.addEventListener?.("change", onReducedMotionChange);

    if (configRef.current.editable) {
      surfaceEl.dataset.localHumanSelection = "true";
      surfaceEl.style.setProperty("--local-human-selection-bg", collaborativeSelectionBackground(configRef.current.color));
    }

    const commitTyping = (next: boolean) => {
      if (isTyping === next) return;
      isTyping = next;
      setTyping(next);
    };
    const commitVisible = (next: boolean) => {
      if (isVisible === next) return;
      isVisible = next;
      setVisible(next);
    };
    const commitShowBar = (next: boolean) => {
      if (isBarShown === next) return;
      isBarShown = next;
      setShowBar(next);
    };
    const commitShowFlag = (next: boolean) => {
      if (isFlagShown === next) return;
      isFlagShown = next;
      setShowFlag(next);
    };
    const commitPlacement = (next: LocalHumanCursorPillPlacement) => {
      if (currentPlacement === next) return;
      currentPlacement = next;
      if (rootRef.current) {
        rootRef.current.dataset.localHumanCursorPlacement = next;
      }
    };
    const clearTypingTimer = () => {
      if (typingTimer !== null) {
        window.clearTimeout(typingTimer);
        typingTimer = null;
      }
    };
    const markTypingActive = () => {
      commitTyping(true);
      clearTypingTimer();
      typingTimer = window.setTimeout(() => {
        typingTimer = null;
        commitTyping(false);
      }, LOCAL_HUMAN_CURSOR_TYPING_SETTLE_MS);
    };

    const syncNativeCaretAttr = (useCustom: boolean) => {
      if (appliedCustomCaret === useCustom) return;
      appliedCustomCaret = useCustom;
      if (useCustom) {
        if (surfaceEl.dataset.localHumanCaret !== "true") {
          surfaceEl.dataset.localHumanCaret = "true";
        }
        surfaceEl.style.setProperty("caret-color", "transparent", "important");
      } else {
        if (surfaceEl.dataset.localHumanCaret !== undefined) {
          delete surfaceEl.dataset.localHumanCaret;
        }
        surfaceEl.style.removeProperty("caret-color");
      }
    };

    const place = () => {
      const isUserDriven = userDrivenMovePending;
      userDrivenMovePending = false;
      const cfg = configRef.current;
      const focused = adapter.isFocused();
      const surfaceEditable = cfg.editable && adapter.isEditable();
      const canShow = shouldShowLocalHumanCursor({ focused, editable: surfaceEditable });
      const useCustomBar = shouldUseCustomLocalCaret({
        focused,
        editable: surfaceEditable,
        composing: composing || Boolean(adapter.isComposing?.()),
        finePointer,
      });
      const canShowFlag = shouldShowLocalHumanCursorFlag({
        focused,
        editable: surfaceEditable,
        finePointer,
      });

      syncNativeCaretAttr(useCustomBar);

      if (!canShow || (!useCustomBar && !canShowFlag)) {
        hasPaintedOnce = false;
        instantNextFrame = true;
        repeatNavActive = false;
        lastCaretKey = "";
        clearTypingTimer();
        commitTyping(false);
        commitShowBar(false);
        commitShowFlag(false);
        commitVisible(false);
        return;
      }

      const hostRect = container.getBoundingClientRect();
      const scale = container.offsetWidth > 0 ? (hostRect.width / container.offsetWidth || 1) : 1;
      const caretBox = adapter.measureCaret(hostRect, scale);
      if (!caretBox) {
        commitVisible(false);
        return;
      }

      const caretLeft = (caretBox.left - hostRect.left) / scale;
      const caretTop = (caretBox.top - hostRect.top) / scale;
      const caretHeight = (caretBox.bottom - caretBox.top) / scale;
      const containerWidth = container.offsetWidth > 0 ? container.offsetWidth : hostRect.width;

      const measuredPillWidth = pillRef.current?.offsetWidth ?? 0;
      const pillWidth = measuredPillWidth > 0 ? measuredPillWidth : LOCAL_CURSOR_DEFAULT_PILL_WIDTH_PX;
      const scrollTopEdge = scrollParent ? scrollParent.getBoundingClientRect().top : 0;
      const availableSpaceAbove = (caretBox.top - scrollTopEdge) / scale;

      const layout = computeLocalHumanCursorLayout({
        caretLeft,
        caretTop,
        caretHeight,
        containerWidth,
        pillWidth,
        lineHeight: caretBox.lineHeight,
        availableSpaceAbove,
        horizontalClip: caretBox.horizontalClip ?? null,
      });

      if (!layout.visible) {
        instantNextFrame = true;
        commitShowBar(false);
        commitShowFlag(false);
        commitVisible(false);
        return;
      }

      const now = performance.now();
      const caretKey = `${layout.barLeft}:${layout.barTop}:${layout.barHeight}`;
      const moved = hasPaintedOnce && caretKey !== lastCaretKey;
      const rapidContinuousMove = moved && isUserDriven && (repeatNavActive || (now - lastMoveAt) <= LOCAL_HUMAN_CURSOR_RAPID_MOVE_MS);
      const wrappedLine = moved && Math.abs(layout.barTop - lastBarTop) > 4;
      if (moved && isUserDriven) {
        lastMoveAt = now;
        markTypingActive();
      }
      lastCaretKey = caretKey;
      lastBarTop = layout.barTop;

      const useGlide = hasPaintedOnce && !instantNextFrame && !reducedMotion;
      const transitionValue = !useGlide
        ? "none"
        : rapidContinuousMove
          ? (wrappedLine ? "none" : LOCAL_HUMAN_CURSOR_REPEAT_TRANSITION)
          : LOCAL_HUMAN_CURSOR_GLIDE_TRANSITION;

      const barEl = barRef.current;
      if (barEl) {
        if (lastBarTransition !== transitionValue) {
          barEl.style.transition = transitionValue;
          lastBarTransition = transitionValue;
        }
        if (lastBarHeight !== layout.barHeight) {
          barEl.style.height = `${layout.barHeight}px`;
          lastBarHeight = layout.barHeight;
        }
        barEl.style.transform = `translate3d(${layout.barLeft}px, ${layout.barTop}px, 0)`;
      }
      const pillEl = pillRef.current;
      if (pillEl) {
        // Keep measuring the actual name while hidden. A display:none flag
        // would oscillate between its fallback and measured widths near the edge.
        const fits = useCustomBar && caretBox.clearLineEnd && layout.placement === "above"
          && layout.pillLeft >= caretLeft + 2 && measuredPillWidth > 0;
        pillEl.style.visibility = fits ? "visible" : "hidden";
        if (lastPillTransition !== transitionValue) {
          if (transitionValue === "none") pillEl.style.removeProperty("--cursor-glide");
          else pillEl.style.setProperty("--cursor-glide", transitionValue);
          lastPillTransition = transitionValue;
        }
        pillEl.style.transform = `translate3d(${layout.pillLeft}px, ${layout.pillTop}px, 0)`;
        // The flag can also move under (or away from) a stationary mouse.
        if (pointerRef.current) {
          revealUnderPointer(pillEl, pointerRef.current,
            hostRect.left + layout.pillLeft * scale, hostRect.top + layout.pillTop * scale,
            pillWidth * scale, 24 * scale);
        }
      }

      hasPaintedOnce = true;
      instantNextFrame = false;
      commitPlacement(layout.placement);
      commitShowBar(useCustomBar);
      commitShowFlag(canShowFlag);
      commitVisible(true);
    };

    const schedule = (instant = false, userDriven = true) => {
      if (userDriven) {
        userDrivenMovePending = true;
        if (instant) instantNextFrame = true;
      } else if (!userDrivenMovePending) {
        instantNextFrame = true;
      }
      if (frameId !== 0) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = 0;
        place();
      });
    };

    const onSync = () => {
      if (!isVisible && !adapter.isFocused()) return;
      schedule(false, true);
    };
    const onInstantSync = () => {
      if (!isVisible && !adapter.isFocused()) return;
      schedule(true, false);
    };
    const onSurfaceSync = (event: Event) => {
      if (!isTargetOwnedByEditorDom(surfaceEl, event.target)) return;
      onSync();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTargetOwnedByEditorDom(surfaceEl, event.target)) return;
      if (
        event.repeat
        && (event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "ArrowUp" || event.key === "ArrowDown")
      ) {
        repeatNavActive = true;
      } else if (!event.repeat) {
        repeatNavActive = false;
      }
      schedule(false, true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (!isTargetOwnedByEditorDom(surfaceEl, event.target)) return;
      repeatNavActive = false;
    };
    const onCompositionStart = (event: CompositionEvent) => {
      if (!isTargetOwnedByEditorDom(surfaceEl, event.target)) return;
      composing = true;
      schedule(true, true);
    };
    const onCompositionEnd = (event: CompositionEvent) => {
      if (!isTargetOwnedByEditorDom(surfaceEl, event.target)) return;
      composing = false;
      schedule(true, true);
    };
    const onFocus = () => {
      instantNextFrame = true;
      place();
    };
    const onBlur = () => {
      repeatNavActive = false;
      place();
    };

    internalSyncRef.current = onSync;
    if (syncRef) syncRef.current = onSync;

    const extraTeardown = adapter.setup?.({ onSync, onInstantSync });
    place();

    ownerDoc.addEventListener("selectionchange", onSync);
    surfaceEl.addEventListener("focus", onFocus);
    surfaceEl.addEventListener("blur", onBlur);
    surfaceEl.addEventListener("keydown", onKeyDown);
    surfaceEl.addEventListener("keyup", onKeyUp);
    surfaceEl.addEventListener("input", onSurfaceSync);
    surfaceEl.addEventListener("mousedown", onSurfaceSync);
    surfaceEl.addEventListener("compositionstart", onCompositionStart);
    surfaceEl.addEventListener("compositionend", onCompositionEnd);

    const scrollTarget: EventTarget = scrollParent ?? window;
    scrollTarget.addEventListener("scroll", onInstantSync, { passive: true });
    surfaceEl.addEventListener("scroll", onInstantSync, { capture: true, passive: true });
    surfaceEl.addEventListener("load", onInstantSync, { capture: true });
    surfaceEl.addEventListener("transitionend", onInstantSync, { capture: true });
    surfaceEl.addEventListener("animationend", onInstantSync, { capture: true });
    const fontSet = ownerDoc.fonts;
    fontSet?.addEventListener?.("loadingdone", onInstantSync);

    // Observe inline DOM changes inside the editable surface (e.g. React portals,
    // dynamic inline widgets, attribute/class flips) that shift caret geometry
    // on the same line without resizing the outer container or changing selection.
    const mutationObserver = typeof MutationObserver === "function"
      ? new MutationObserver((records) => {
          if (!isVisible && !adapter.isFocused()) return;
          for (const record of records) {
            if (shouldIgnoreLocalCursorMutation(record, surfaceEl)) continue;
            onInstantSync();
            return;
          }
        })
      : null;
    mutationObserver?.observe(surfaceEl, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    });

    const resizeObserver = typeof ResizeObserver === "function"
      ? new ResizeObserver(onInstantSync)
      : null;
    resizeObserver?.observe(container);
    resizeObserver?.observe(surfaceEl);
    if (pillRef.current) resizeObserver?.observe(pillRef.current);

    return () => {
      if (internalSyncRef.current === onSync) internalSyncRef.current = null;
      if (syncRef && syncRef.current === onSync) syncRef.current = null;
      if (surfaceElRef.current === surfaceEl) surfaceElRef.current = null;
      if (frameId !== 0) window.cancelAnimationFrame(frameId);
      clearTypingTimer();
      extraTeardown?.();
      finePointerMql?.removeEventListener?.("change", onFinePointerChange);
      reducedMotionMql?.removeEventListener?.("change", onReducedMotionChange);
      ownerDoc.removeEventListener("selectionchange", onSync);
      surfaceEl.removeEventListener("focus", onFocus);
      surfaceEl.removeEventListener("blur", onBlur);
      surfaceEl.removeEventListener("keydown", onKeyDown);
      surfaceEl.removeEventListener("keyup", onKeyUp);
      surfaceEl.removeEventListener("input", onSurfaceSync);
      surfaceEl.removeEventListener("mousedown", onSurfaceSync);
      surfaceEl.removeEventListener("compositionstart", onCompositionStart);
      surfaceEl.removeEventListener("compositionend", onCompositionEnd);
      scrollTarget.removeEventListener("scroll", onInstantSync);
      surfaceEl.removeEventListener("scroll", onInstantSync, { capture: true });
      surfaceEl.removeEventListener("load", onInstantSync, { capture: true });
      surfaceEl.removeEventListener("transitionend", onInstantSync, { capture: true });
      surfaceEl.removeEventListener("animationend", onInstantSync, { capture: true });
      fontSet?.removeEventListener?.("loadingdone", onInstantSync);
      mutationObserver?.disconnect();
      resizeObserver?.disconnect();
      delete surfaceEl.dataset.localHumanCaret;
      delete surfaceEl.dataset.localHumanSelection;
      surfaceEl.style.removeProperty("caret-color");
      surfaceEl.style.removeProperty("--local-human-selection-bg");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, syncRef, ...adapterDeps]);

  useEffect(() => {
    internalSyncRef.current?.();
  }, [visible, editable, label, color, effectiveBarColor, hideFlag]);

  // The local flag must never intercept clicks or drag-selection. Only the
  // focused editor has a visible flag, so only that editor tracks a pointer.
  useEffect(() => {
    const flag = pillRef.current;
    if (!visible || !showFlag || hideFlag || !flag) return;
    const reveal = (event: PointerEvent) => {
      const rect = flag.getBoundingClientRect();
      pointerRef.current = { x: event.clientX, y: event.clientY };
      revealUnderPointer(flag, pointerRef.current, rect.left, rect.top, rect.width, rect.height);
    };
    const clear = () => { pointerRef.current = null; flag.removeAttribute("data-pointer-over"); };
    const releaseTouch = (event: PointerEvent) => { if (event.pointerType !== "mouse") clear(); };
    const doc = flag.ownerDocument;
    doc.addEventListener("pointermove", reveal, { passive: true });
    doc.addEventListener("pointerdown", reveal, { passive: true });
    doc.addEventListener("pointerleave", clear);
    doc.addEventListener("pointercancel", clear);
    doc.addEventListener("pointerup", releaseTouch);
    return () => {
      clear();
      doc.removeEventListener("pointermove", reveal);
      doc.removeEventListener("pointerdown", reveal);
      doc.removeEventListener("pointerleave", clear);
      doc.removeEventListener("pointercancel", clear);
      doc.removeEventListener("pointerup", releaseTouch);
    };
  }, [visible, showFlag, hideFlag]);

  const statusText = typing ? typingStatusText : idleStatusText;

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      data-local-human-cursor={visible ? "true" : "hidden"}
      data-local-human-cursor-placement="above"
      data-local-human-cursor-typing={typing ? "true" : undefined}
      data-local-human-cursor-color={effectiveBarColor}
      className={cn(
        "app-local-human-cursor pointer-events-none absolute inset-0 z-20 overflow-visible select-none",
        !visible && "hidden",
      )}
    >
      <span
        ref={setBarRef}
        data-local-human-cursor-bar="true"
        className={cn(
          "absolute left-0 top-0 block w-[2.5px] rounded-full",
          (!visible || !showBar) && "hidden",
          typing
            ? "animate-none!"
            : "animate-app-caret-breathe! motion-reduce:animate-none!",
        )}
        style={{ backgroundColor: effectiveBarColor }}
      />
      <span
        ref={pillRef}
        data-local-human-cursor-flag="true"
        className={cn(
          CURSOR_FLAG_FADE,
          "max-md:hidden! absolute left-0 top-0 inline-flex h-[24px] max-w-[min(18rem,100%)] items-center gap-1.5 whitespace-nowrap rounded-full pl-[2px] pr-2.5 text-[12px] font-semibold leading-none not-italic text-white",
          (!visible || !showFlag || hideFlag || !label) && "hidden",
        )}
        style={{ backgroundColor: color, color: "#ffffff" }}
      >
        <Face
          of={face}
          size="xs"
          shape="circle"
          showKindBadge={false}
          glass={false}
          className="size-5! shrink-0 rounded-full bg-white [&_.identity-avatar-face]:!size-5"
        />
        <span className="truncate">{label}</span>
        {statusText && (
          <span className="truncate font-medium text-white/95">
            · {statusText}
          </span>
        )}
      </span>
    </div>
  );
}

function findCaretHorizontalScrollport(view: EditorView): HTMLElement | null {
  // Fast-path: only tables and code blocks carry inner horizontal scrollports inside prose editors.
  // Skipping `domAtPos` + ancestor `scrollWidth`/`getComputedStyle` walks eliminates layout queries
  // on every arrow-key frame in normal paragraphs, headings, lists, and quotes.
  const { $head } = view.state.selection;
  let maybeScrollable = Boolean($head.parent.type.spec.code);
  if (!maybeScrollable) {
    for (let depth = $head.depth; depth > 0; depth -= 1) {
      if ($head.node(depth).type.spec.tableRole === "table") {
        maybeScrollable = true;
        break;
      }
    }
  }
  if (!maybeScrollable) return null;
  try {
    const { node } = view.domAtPos($head.pos);
    let cur: HTMLElement | null = node instanceof HTMLElement ? node : node.parentElement;
    while (cur && cur !== view.dom) {
      if (tableCanScrollHorizontally(cur.scrollWidth, cur.clientWidth)) {
        const overflowX = getComputedStyle(cur).overflowX;
        if (overflowX === "auto" || overflowX === "scroll" || overflowX === "overlay") {
          return cur;
        }
      }
      cur = cur.parentElement;
    }
  } catch {
    // Selection position can be transiently unresolved during DOM updates.
  }
  return null;
}

const UNRENDERED_SIBLING_SKIP_SELECTOR =
  ".ProseMirror-trailingBreak, .ProseMirror-separator, [data-working-cursor-caret]";
const BLOCK_FALLBACK_SELECTOR = "p, h1, h2, h3, h4, h5, h6, li, pre, td, th, blockquote, div";

function collectNodeRenderedRects(node: Node): LocalHumanCursorViewportRect[] {
  const out: LocalHumanCursorViewportRect[] = [];
  const push = (r: DOMRect) => {
    if (r.width > 0 && r.height > 0.5) {
      out.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
  };
  if (node.nodeType === Node.TEXT_NODE) {
    if (!node.nodeValue) return out;
    const range = node.ownerDocument?.createRange();
    if (!range) return out;
    range.selectNodeContents(node);
    for (const r of Array.from(range.getClientRects())) push(r);
    range.detach?.();
    return out;
  }
  if (!(node instanceof Element)) return out;
  if (node.matches(UNRENDERED_SIBLING_SKIP_SELECTOR)) return out;
  const box = node.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0.5) return out;
  for (const r of Array.from(node.getClientRects())) push(r);
  if (node.childNodes.length > 0) {
    const walker = node.ownerDocument.createTreeWalker(node, NodeFilter.SHOW_ELEMENT);
    for (let cur = walker.nextNode(); cur; cur = walker.nextNode()) {
      const el = cur as Element;
      if (el.matches(UNRENDERED_SIBLING_SKIP_SELECTOR)) continue;
      for (const r of Array.from(el.getClientRects())) push(r);
    }
  }
  return out;
}

/**
 * Resolves caret viewport geometry directly from rendered neighboring boxes
 * whenever `view.coordsAtPos` lands on an unrendered (`display: none`) DOM node
 * and returns a degenerate zero-height box. Purely DOM-geometric — carries no
 * knowledge of any specific inline widget or decoration class.
 */
function measureCaretBoxFromRenderedNeighbors(
  view: EditorView,
  domNode: Node,
  domOffset: number,
  fallbackLineHeight: number,
): LocalHumanCursorCaretBox | null {
  let block: Element | null = domNode instanceof Element ? domNode : domNode.parentElement;
  while (block && block !== view.dom) {
    const rect = block.getBoundingClientRect();
    if (rect.height > 0.5 && block.matches(BLOCK_FALLBACK_SELECTOR)) break;
    block = block.parentElement;
  }
  if (!block) block = view.dom;

  const scanSiblings = (start: Node | null, dir: "prev" | "next"): LocalHumanCursorCaretBox | null => {
    for (let cur = start; cur; cur = dir === "prev" ? cur.previousSibling : cur.nextSibling) {
      const rects = collectNodeRenderedRects(cur);
      const measured = measureEdgeFromRects(rects, dir === "prev" ? "end" : "start");
      if (measured) return measured;
    }
    return null;
  };

  if (domNode === block) {
    const prevStart = domOffset > 0 ? block.childNodes[domOffset - 1] ?? null : null;
    const nextStart = block.childNodes[domOffset] ?? null;
    const fromPrev = scanSiblings(prevStart, "prev");
    if (fromPrev) return fromPrev;
    const fromNext = scanSiblings(nextStart, "next");
    if (fromNext) return fromNext;
  } else {
    let cur: Node | null = domNode;
    while (cur && cur !== block) {
      const fromPrev = scanSiblings(cur.previousSibling, "prev");
      if (fromPrev) return fromPrev;
      cur = cur.parentNode;
    }
    cur = domNode;
    while (cur && cur !== block) {
      const fromNext = scanSiblings(cur.nextSibling, "next");
      if (fromNext) return fromNext;
      cur = cur.parentNode;
    }
  }

  const blockRect = block.getBoundingClientRect();
  if (blockRect.height <= 0.5) return null;
  const style = getComputedStyle(block);
  const padLeft = Number.parseFloat(style.paddingLeft) || 0;
  const padTop = Number.parseFloat(style.paddingTop) || 0;
  return {
    left: blockRect.left + padLeft,
    top: blockRect.top + padTop,
    bottom: blockRect.top + padTop + Math.max(16, fallbackLineHeight),
  };
}

function resolveCaretLineHeight(line: Element, block: Element | null, editorDom: HTMLElement, caretHeight: number): number {
  const lineParsed = parseFloat(getComputedStyle(line).lineHeight);
  if (Number.isFinite(lineParsed) && lineParsed > 0) return lineParsed;
  if (block) {
    const blockParsed = parseFloat(getComputedStyle(block).lineHeight);
    if (Number.isFinite(blockParsed) && blockParsed > 0) return blockParsed;
  }
  const editorParsed = parseFloat(getComputedStyle(editorDom).lineHeight);
  if (Number.isFinite(editorParsed) && editorParsed > 0) return editorParsed;
  return Math.max(16, caretHeight);
}

/**
 * Renders the local human editor's own cursor with the exact same visual language as AI
 * collaborative cursors (`2.5px` pure solid vertical bar + `24px` pure solid rounded-full
 * pill with leftmost `20px` concentric circular `<Face>` avatar and crisp white name).
 *
 * Lives in a `pointer-events: none` overlay sibling outside ProseMirror's contenteditable
 * DOM so typing, IME composition, undo/redo, and Yjs CRDT never see extra DOM nodes.
 */
export function LocalHumanEditorCursor({
  view,
  containerRef,
  syncRef,
  label,
  color,
  barColor,
  face,
  editable = true,
  hideFlag = false,
  typingStatusText = "正在改",
  idleStatusText = "在看",
}: LocalHumanEditorCursorProps) {
  return useLocalHumanCursorController({
    containerRef,
    syncRef,
    label,
    color,
    barColor,
    face,
    editable,
    hideFlag,
    typingStatusText,
    idleStatusText,
    adapterDeps: [view],
    adapterFactory: () => {
      if (!view || view.isDestroyed) return null;
      return {
        element: view.dom,
        isFocused: () => !view.isDestroyed && isLocalHumanEditorSurfaceFocus(view.dom, document.activeElement),
        isEditable: () => !view.isDestroyed && view.editable,
        isComposing: () => Boolean(view.composing),
        measureCaret: (hostRect, scale) => {
          if (view.isDestroyed) return null;
          const head = view.state.selection.head;
          let caretBox: LocalHumanCursorCaretBox | null = null;
          try {
            const forward = view.coordsAtPos(head, 1);
            if (isValidCaretViewportRect(forward)) {
              caretBox = forward;
            } else {
              const backward = view.coordsAtPos(head, -1);
              if (isValidCaretViewportRect(backward)) caretBox = backward;
            }
          } catch {
            return null;
          }
          let domPos: { node: Node; offset: number };
          try {
            domPos = view.domAtPos(head);
          } catch {
            return null;
          }
          const line = domPos.node instanceof Element ? domPos.node : domPos.node.parentElement ?? view.dom;
          const block = line.closest("p, h1, h2, h3, h4, h5, h6");
          const prelimLineHeight = resolveCaretLineHeight(line, block, view.dom, 20);
          if (!caretBox) {
            caretBox = measureCaretBoxFromRenderedNeighbors(view, domPos.node, domPos.offset, prelimLineHeight * scale);
          }
          if (!isValidCaretViewportRect(caretBox)) return null;
          const lineHeight = resolveCaretLineHeight(line, block, view.dom, (caretBox.bottom - caretBox.top) / scale);
          const horizontalScrollport = findCaretHorizontalScrollport(view);
          const horizontalClip = horizontalScrollport
            ? (() => {
                const clipRect = horizontalScrollport.getBoundingClientRect();
                return {
                  left: (clipRect.left - hostRect.left) / scale,
                  right: (clipRect.right - hostRect.left) / scale,
                };
              })()
            : null;
          const { empty, $head } = view.state.selection;
          return {
            left: caretBox.left,
            top: caretBox.top,
            bottom: caretBox.bottom,
            lineHeight,
            clearLineEnd: empty && $head.parentOffset === $head.parent.content.size
              && !!block && block.getBoundingClientRect().height <= lineHeight * scale + 1
              && !block.querySelector("[data-working-cursor-caret]"),
            horizontalClip,
          };
        },
      };
    },
  });
}
