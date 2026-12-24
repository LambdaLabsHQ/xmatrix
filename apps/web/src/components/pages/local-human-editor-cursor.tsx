"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";
import { tableCanScrollHorizontally } from "@xmatrix/core-mbt";
import type { FaceOf } from "@xmatrix/protocol";
import type { EditorView } from "prosemirror-view";
import { cn } from "@/lib/utils";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { useAnimationVisibility } from "@/components/ui/animation-visibility";
import { collaborativeSelectionBackground } from "../dashboard/collaborative-selection";
import { findEnclosingTablePos } from "../dashboard/live-block-node-views";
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
  readonly view: EditorView | null;
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly syncRef?: MutableRefObject<(() => void) | null>;
  readonly label: string;
  readonly color: string;
  readonly barColor?: string;
  readonly face: FaceOf;
  readonly editable?: boolean;
  readonly hideFlag?: boolean;
  readonly typingStatusText?: string;
  readonly idleStatusText?: string;
}

const LOCAL_HUMAN_CURSOR_TYPING_SETTLE_MS = 450;
const LOCAL_HUMAN_CURSOR_GLIDE_TRANSITION = "transform 75ms cubic-bezier(0.22, 1, 0.36, 1)";
/** Constant-velocity compositor glide used during continuous arrow-key repeat (~30ms cadence). */
const LOCAL_HUMAN_CURSOR_REPEAT_TRANSITION = "transform 28ms linear";
const LOCAL_HUMAN_CURSOR_RAPID_MOVE_MS = 65;

export interface LocalHumanCursorMeasuredCaret {
  readonly left: number;
  readonly top: number;
  readonly bottom: number;
  readonly lineHeight: number;
  readonly clearLineEnd: boolean;
  readonly horizontalClip?: LocalHumanCursorHorizontalClip | null;
}

export interface LocalHumanCursorSurfaceAdapter {
  readonly element: HTMLElement;
  readonly isFocused: () => boolean;
  readonly isEditable: () => boolean;
  readonly isComposing?: () => boolean;
  readonly measureCaret: (hostRect: DOMRect, scale: number) => LocalHumanCursorMeasuredCaret | null;
  readonly setup?: (hooks: { readonly onSync: () => void; readonly onInstantSync: () => void }) => () => void;
}

function revealUnderPointer(
  flag: HTMLElement,
  pointer: { x: number; y: number },
  left: number,
  top: number,
  width: number,
  height: number,
) {
  const inside = pointer.x >= left && pointer.x < left + width && pointer.y >= top && pointer.y < top + height;
  flag.toggleAttribute("data-pointer-over", inside);
}

function addListeners(
  entries: ReadonlyArray<readonly [EventTarget | null | undefined, string, EventListener, boolean | AddEventListenerOptions | undefined]>,
): () => void {
  for (const [target, type, fn, opts] of entries) target?.addEventListener(type, fn, opts);
  return () => {
    for (const [target, type, fn, opts] of entries) target?.removeEventListener(type, fn, opts);
  };
}

/**
 * Shared local human cursor controller used by BOTH ProseMirror editors (`LocalHumanEditorCursor`)
 * and inline comment `<textarea>`/`<input>` controls (`LocalHumanInputCursor`).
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
    containerRef, adapterFactory, adapterDeps, syncRef,
    label, color, barColor, face, editable, hideFlag, typingStatusText, idleStatusText,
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
  const setBarRef = useCallback((node: HTMLSpanElement | null) => {
    barRef.current = node;
    return barVisibilityRef(node);
  }, [barVisibilityRef]);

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
    const scrollParent = findVerticalScrollContainer(container);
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
    const flags = { typing: false, visible: false, bar: false, flag: false };
    let appliedCustomCaret: boolean | null = null;
    let lastBarTransition = "";
    let lastBarHeight = -1;
    let lastPillTransition = "";
    let currentPlacement: LocalHumanCursorPillPlacement = "above";

    const matchQuery = (q: string) =>
      typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(q) : null;
    const finePointerMql = matchQuery("(pointer: fine)");
    const reducedMotionMql = matchQuery("(prefers-reduced-motion: reduce)");
    let finePointer = finePointerMql ? finePointerMql.matches : true;
    let reducedMotion = reducedMotionMql ? reducedMotionMql.matches : false;
    const onFinePointerChange = (e: MediaQueryListEvent) => { finePointer = e.matches; schedule(true, false); };
    const onReducedMotionChange = (e: MediaQueryListEvent) => { reducedMotion = e.matches; };
    finePointerMql?.addEventListener?.("change", onFinePointerChange);
    reducedMotionMql?.addEventListener?.("change", onReducedMotionChange);

    if (configRef.current.editable) {
      surfaceEl.dataset.localHumanSelection = "true";
      surfaceEl.style.setProperty("--local-human-selection-bg", collaborativeSelectionBackground(configRef.current.color));
    }

    const commitFlag = (key: keyof typeof flags, next: boolean, setter: (v: boolean) => void) => {
      if (flags[key] === next) return;
      flags[key] = next;
      setter(next);
    };
    const clearTypingTimer = () => {
      if (typingTimer !== null) {
        window.clearTimeout(typingTimer);
        typingTimer = null;
      }
    };
    const markTypingActive = () => {
      commitFlag("typing", true, setTyping);
      clearTypingTimer();
      typingTimer = window.setTimeout(() => {
        typingTimer = null;
        commitFlag("typing", false, setTyping);
      }, LOCAL_HUMAN_CURSOR_TYPING_SETTLE_MS);
    };

    const syncNativeCaretAttr = (useCustom: boolean) => {
      if (appliedCustomCaret === useCustom) return;
      appliedCustomCaret = useCustom;
      if (useCustom) {
        if (surfaceEl.dataset.localHumanCaret !== "true") surfaceEl.dataset.localHumanCaret = "true";
        surfaceEl.style.setProperty("caret-color", "transparent", "important");
      } else {
        delete surfaceEl.dataset.localHumanCaret;
        surfaceEl.style.removeProperty("caret-color");
      }
    };

    const place = () => {
      const isUserDriven = userDrivenMovePending;
      userDrivenMovePending = false;
      const focused = adapter.isFocused();
      const surfaceEditable = configRef.current.editable && adapter.isEditable();
      const canShow = shouldShowLocalHumanCursor({ focused, editable: surfaceEditable });
      const useCustomBar = shouldUseCustomLocalCaret({
        focused,
        editable: surfaceEditable,
        composing: composing || Boolean(adapter.isComposing?.()),
        finePointer,
      });
      const canShowFlag = shouldShowLocalHumanCursorFlag({ focused, editable: surfaceEditable, finePointer });
      syncNativeCaretAttr(useCustomBar);

      if (!canShow || (!useCustomBar && !canShowFlag)) {
        hasPaintedOnce = false;
        instantNextFrame = true;
        repeatNavActive = false;
        lastCaretKey = "";
        clearTypingTimer();
        commitFlag("typing", false, setTyping);
        commitFlag("bar", false, setShowBar);
        commitFlag("flag", false, setShowFlag);
        commitFlag("visible", false, setVisible);
        return;
      }

      const hostRect = container.getBoundingClientRect();
      const scale = container.offsetWidth > 0 ? (hostRect.width / container.offsetWidth || 1) : 1;
      const caretBox = adapter.measureCaret(hostRect, scale);
      if (!caretBox) {
        commitFlag("visible", false, setVisible);
        return;
      }

      const caretLeft = (caretBox.left - hostRect.left) / scale;
      const caretTop = (caretBox.top - hostRect.top) / scale;
      const measuredPillWidth = pillRef.current?.offsetWidth ?? 0;
      const pillWidth = measuredPillWidth > 0 ? measuredPillWidth : LOCAL_CURSOR_DEFAULT_PILL_WIDTH_PX;
      const scrollTopEdge = scrollParent ? scrollParent.getBoundingClientRect().top : 0;

      const layout = computeLocalHumanCursorLayout({
        caretLeft,
        caretTop,
        caretHeight: (caretBox.bottom - caretBox.top) / scale,
        containerWidth: container.offsetWidth > 0 ? container.offsetWidth : hostRect.width,
        pillWidth,
        lineHeight: caretBox.lineHeight,
        availableSpaceAbove: (caretBox.top - scrollTopEdge) / scale,
        horizontalClip: caretBox.horizontalClip ?? null,
      });

      if (!layout.visible) {
        instantNextFrame = true;
        commitFlag("bar", false, setShowBar);
        commitFlag("flag", false, setShowFlag);
        commitFlag("visible", false, setVisible);
        return;
      }

      const now = performance.now();
      const caretKey = `${layout.barLeft}:${layout.barTop}:${layout.barHeight}`;
      const moved = hasPaintedOnce && caretKey !== lastCaretKey;
      const rapidContinuousMove = moved && isUserDriven && (repeatNavActive || now - lastMoveAt <= LOCAL_HUMAN_CURSOR_RAPID_MOVE_MS);
      const wrappedLine = moved && Math.abs(layout.barTop - lastBarTop) > 4;
      if (moved && isUserDriven) {
        lastMoveAt = now;
        markTypingActive();
      }
      lastCaretKey = caretKey;
      lastBarTop = layout.barTop;

      const transitionValue = !(hasPaintedOnce && !instantNextFrame && !reducedMotion)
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
        // Keep measuring the actual name while hidden to avoid oscillating near the edge.
        const fits = useCustomBar && caretBox.clearLineEnd && layout.placement === "above"
          && layout.pillLeft >= caretLeft + 2 && measuredPillWidth > 0;
        pillEl.style.visibility = fits ? "visible" : "hidden";
        if (lastPillTransition !== transitionValue) {
          if (transitionValue === "none") pillEl.style.removeProperty("--cursor-glide");
          else pillEl.style.setProperty("--cursor-glide", transitionValue);
          lastPillTransition = transitionValue;
        }
        pillEl.style.transform = `translate3d(${layout.pillLeft}px, ${layout.pillTop}px, 0)`;
        if (pointerRef.current) {
          revealUnderPointer(
            pillEl,
            pointerRef.current,
            hostRect.left + layout.pillLeft * scale,
            hostRect.top + layout.pillTop * scale,
            pillWidth * scale,
            24 * scale,
          );
        }
      }

      hasPaintedOnce = true;
      instantNextFrame = false;
      if (currentPlacement !== layout.placement) {
        currentPlacement = layout.placement;
        if (rootRef.current) rootRef.current.dataset.localHumanCursorPlacement = layout.placement;
      }
      commitFlag("bar", useCustomBar, setShowBar);
      commitFlag("flag", canShowFlag, setShowFlag);
      commitFlag("visible", true, setVisible);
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

    const onSync = () => { if (flags.visible || adapter.isFocused()) schedule(false, true); };
    const onInstantSync = () => { if (flags.visible || adapter.isFocused()) schedule(true, false); };
    const owned = <E extends Event>(fn: (e: E) => void): EventListener => (event) => {
      if (isTargetOwnedByEditorDom(surfaceEl, event.target)) fn(event as E);
    };
    const onKeyDown = owned<KeyboardEvent>((event) => {
      repeatNavActive = event.repeat && (event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "ArrowUp" || event.key === "ArrowDown");
      schedule(false, true);
    });
    const onKeyUp = owned<KeyboardEvent>(() => { repeatNavActive = false; });
    const onCompositionStart = owned<CompositionEvent>(() => {
      composing = true;
      schedule(true, true);
    });
    const onCompositionEnd = owned<CompositionEvent>(() => {
      composing = false;
      schedule(true, true);
    });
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

    const scrollTarget: EventTarget = scrollParent ?? window;
    const unbindEvents = addListeners([
      [ownerDoc, "selectionchange", onSync, undefined],
      [surfaceEl, "focus", onFocus, undefined],
      [surfaceEl, "blur", onBlur, undefined],
      [surfaceEl, "keydown", onKeyDown, undefined],
      [surfaceEl, "keyup", onKeyUp, undefined],
      [surfaceEl, "input", owned(onSync), undefined],
      [surfaceEl, "mousedown", owned(onSync), undefined],
      [surfaceEl, "compositionstart", onCompositionStart, undefined],
      [surfaceEl, "compositionend", onCompositionEnd, undefined],
      [scrollTarget, "scroll", onInstantSync, { passive: true }],
      [surfaceEl, "scroll", onInstantSync, { capture: true, passive: true }],
      [surfaceEl, "load", onInstantSync, { capture: true }],
      [surfaceEl, "transitionend", onInstantSync, { capture: true }],
      [surfaceEl, "animationend", onInstantSync, { capture: true }],
    ]);
    const fontSet = ownerDoc.fonts;
    fontSet?.addEventListener?.("loadingdone", onInstantSync);

    const mutationObserver = typeof MutationObserver === "function"
      ? new MutationObserver((records) => {
          if (!flags.visible && !adapter.isFocused()) return;
          if (records.some((record) => !shouldIgnoreLocalCursorMutation(record, surfaceEl))) onInstantSync();
        })
      : null;
    mutationObserver?.observe(surfaceEl, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    });

    const resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(onInstantSync) : null;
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
      unbindEvents();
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

  // The local flag must never intercept clicks or drag-selection; fade under pointer.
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
    const unbind = addListeners([
      [flag.ownerDocument, "pointermove", reveal as EventListener, { passive: true }],
      [flag.ownerDocument, "pointerdown", reveal as EventListener, { passive: true }],
      [flag.ownerDocument, "pointerleave", clear, undefined],
      [flag.ownerDocument, "pointercancel", clear, undefined],
      [flag.ownerDocument, "pointerup", releaseTouch as EventListener, undefined],
    ]);
    return () => {
      clear();
      unbind();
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
          typing ? "animate-none!" : "animate-app-caret-breathe! motion-reduce:animate-none!",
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
        {statusText && <span className="truncate font-medium text-white/95">· {statusText}</span>}
      </span>
    </div>
  );
}

function findCaretHorizontalScrollport(view: EditorView): HTMLElement | null {
  // Fast-path: only tables and code blocks carry inner horizontal scrollports inside prose editors.
  const { $head } = view.state.selection;
  if (!$head.parent.type.spec.code && findEnclosingTablePos(view.state, true) < 0) return null;
  try {
    const { node } = view.domAtPos($head.pos);
    for (let cur: HTMLElement | null = node instanceof HTMLElement ? node : node.parentElement; cur && cur !== view.dom; cur = cur.parentElement) {
      if (tableCanScrollHorizontally(cur.scrollWidth, cur.clientWidth)) {
        const overflowX = getComputedStyle(cur).overflowX;
        if (overflowX === "auto" || overflowX === "scroll" || overflowX === "overlay") return cur;
      }
    }
  } catch { /* transiently unresolved during DOM updates */ }
  return null;
}

const UNRENDERED_SIBLING_SKIP_SELECTOR =
  ".ProseMirror-trailingBreak, .ProseMirror-separator, [data-working-cursor-caret]";
const BLOCK_FALLBACK_SELECTOR = "p, h1, h2, h3, h4, h5, h6, li, pre, td, th, blockquote, div";

function collectNodeRenderedRects(node: Node): LocalHumanCursorViewportRect[] {
  const out: LocalHumanCursorViewportRect[] = [];
  const push = (r: DOMRect) => {
    if (r.width > 0 && r.height > 0.5) out.push({
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
    });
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
  if (!(node instanceof Element) || node.matches(UNRENDERED_SIBLING_SKIP_SELECTOR)) return out;
  const box = node.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0.5) return out;
  for (const r of Array.from(node.getClientRects())) push(r);
  if (node.childNodes.length > 0) {
    const walker = node.ownerDocument.createTreeWalker(node, NodeFilter.SHOW_ELEMENT);
    for (let cur = walker.nextNode(); cur; cur = walker.nextNode()) {
      const el = cur as Element;
      if (!el.matches(UNRENDERED_SIBLING_SKIP_SELECTOR)) {
        for (const r of Array.from(el.getClientRects())) push(r);
      }
    }
  }
  return out;
}

/** Resolves caret viewport geometry from rendered neighbors when `coordsAtPos` hits a hidden DOM node. */
function measureCaretBoxFromRenderedNeighbors(
  view: EditorView,
  domNode: Node,
  domOffset: number,
  fallbackLineHeight: number,
): LocalHumanCursorCaretBox | null {
  let block: Element | null = domNode instanceof Element ? domNode : domNode.parentElement;
  while (block && block !== view.dom) {
    if (block.getBoundingClientRect().height > 0.5 && block.matches(BLOCK_FALLBACK_SELECTOR)) break;
    block = block.parentElement;
  }
  if (!block) block = view.dom;

  const scanSiblings = (start: Node | null, dir: "prev" | "next"): LocalHumanCursorCaretBox | null => {
    for (let cur = start; cur; cur = dir === "prev" ? cur.previousSibling : cur.nextSibling) {
      const measured = measureEdgeFromRects(collectNodeRenderedRects(cur), dir === "prev" ? "end" : "start");
      if (measured) return measured;
    }
    return null;
  };

  if (domNode === block) {
    const hit = scanSiblings(domOffset > 0 ? block.childNodes[domOffset - 1] ?? null : null, "prev")
      ?? scanSiblings(block.childNodes[domOffset] ?? null, "next");
    if (hit) return hit;
  } else {
    for (const dir of ["prev", "next"] as const) {
      for (let cur: Node | null = domNode; cur && cur !== block; cur = cur.parentNode) {
        const hit = scanSiblings(dir === "prev" ? cur.previousSibling : cur.nextSibling, dir);
        if (hit) return hit;
      }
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

function resolveCaretLineHeight(
  line: Element,
  block: Element | null,
  editorDom: HTMLElement,
  caretHeight: number,
): number {
  for (const el of [line, block, editorDom]) {
    if (!el) continue;
    const parsed = parseFloat(getComputedStyle(el).lineHeight);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return Math.max(16, caretHeight);
}

/**
 * Renders the local human editor's own cursor in a `pointer-events: none` overlay sibling
 * outside ProseMirror's contenteditable DOM.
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
  typingStatusText,
  idleStatusText,
}: LocalHumanEditorCursorProps) {
  const locale = useReaderLocale();
  const resolvedTypingStatusText = typingStatusText ?? (locale === "zh" ? "正在改" : "Editing");
  const resolvedIdleStatusText = idleStatusText ?? (locale === "zh" ? "在看" : "Viewing");
  return useLocalHumanCursorController({
    containerRef,
    syncRef,
    label,
    color,
    barColor,
    face,
    editable,
    hideFlag,
    typingStatusText: resolvedTypingStatusText,
    idleStatusText: resolvedIdleStatusText,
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
          let domPos: { node: Node; offset: number };
          try {
            const forward = view.coordsAtPos(head, 1);
            if (isValidCaretViewportRect(forward)) caretBox = forward;
            else {
              const backward = view.coordsAtPos(head, -1);
              if (isValidCaretViewportRect(backward)) caretBox = backward;
            }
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
          const scrollport = findCaretHorizontalScrollport(view);
          const clipRect = scrollport?.getBoundingClientRect();
          const { empty, $head } = view.state.selection;
          return {
            left: caretBox.left,
            top: caretBox.top,
            bottom: caretBox.bottom,
            lineHeight,
            clearLineEnd: empty && $head.parentOffset === $head.parent.content.size
              && !!block && block.getBoundingClientRect().height <= lineHeight * scale + 1
              && !block.querySelector("[data-working-cursor-caret]"),
            horizontalClip: clipRect
              ? {
                left: (clipRect.left - hostRect.left) / scale,
                right: (clipRect.right - hostRect.left) / scale,
              }
              : null,
          };
        },
      };
    },
  });
}
