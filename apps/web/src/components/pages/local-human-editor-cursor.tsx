"use client";

import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";
import { tableCanScrollHorizontally } from "@xmatrix/core-mbt";
import type { FaceOf } from "@xmatrix/protocol";
import type { EditorView } from "prosemirror-view";
import { cn } from "@/lib/utils";
import { collaborativeSelectionBackground } from "../dashboard/collaborative-selection";
import { Face } from "../dashboard/face";
import {
  computeLocalHumanCursorLayout,
  LOCAL_CURSOR_DEFAULT_PILL_WIDTH_PX,
  isLocalHumanEditorSurfaceFocus,
  shouldShowLocalHumanCursor,
  shouldUseCustomLocalCaret,
  type LocalHumanCursorPillPlacement,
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
  /** Collaborator face rendered inside the leftmost `20px` concentric avatar circle. */
  readonly face: FaceOf;
  /** True when an empty-editor placeholder sits at the start of the first line. */
  readonly hasPlaceholder?: boolean;
  /** False when the editor is read-only. */
  readonly editable?: boolean;
  /** Temporarily hides the pill flag (e.g. while a Page selection formatting bar sits above the selection). */
  readonly hideFlag?: boolean;
}

const TYPING_SETTLE_MS = 450;
const GLIDE_TRANSITION = "transform 75ms cubic-bezier(0.22, 1, 0.36, 1)";

function findVerticalScrollParent(el: HTMLElement): HTMLElement | null {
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

function findCaretHorizontalScrollport(view: EditorView): HTMLElement | null {
  try {
    const { node } = view.domAtPos(view.state.selection.head);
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

function isFinePointerDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(pointer: fine)").matches;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function detectContentAfterCaretOnLine(
  view: EditorView,
  caretBox: { readonly left: number; readonly top: number; readonly bottom: number },
): boolean {
  const { $head } = view.state.selection;
  if ($head.parentOffset >= $head.parent.content.size) return false;
  const afterNode = $head.nodeAfter;
  if (!afterNode) return false;
  if (afterNode.type.name === "hard_break") return false;
  if (afterNode.isText && afterNode.text?.startsWith("\n")) return false;
  const nextPos = Math.min(view.state.doc.content.size, $head.pos + 1);
  if (nextPos <= $head.pos) return false;
  try {
    const nextBox = view.coordsAtPos(nextPos);
    const lineHeight = Math.max(12, caretBox.bottom - caretBox.top);
    if (Math.abs(nextBox.top - caretBox.top) > Math.max(4, lineHeight * 0.45)) {
      return false;
    }
    return nextBox.left > caretBox.left + 1;
  } catch {
    return false;
  }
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
  face,
  hasPlaceholder = false,
  editable = true,
  hideFlag = false,
}: LocalHumanEditorCursorProps) {
  const barRef = useRef<HTMLSpanElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const internalSyncRef = useRef<(() => void) | null>(null);

  const [visible, setVisible] = useState(false);
  const [showBar, setShowBar] = useState(false);
  const [typing, setTyping] = useState(false);
  const [placement, setPlacement] = useState<LocalHumanCursorPillPlacement>("inline");

  const configRef = useRef({ color, hasPlaceholder, editable });

  useEffect(() => {
    configRef.current = { color, hasPlaceholder, editable };
    if (!view || view.isDestroyed) return;
    if (editable) {
      view.dom.dataset.localHumanSelection = "true";
      view.dom.style.setProperty("--local-human-selection-bg", collaborativeSelectionBackground(color));
    } else {
      delete view.dom.dataset.localHumanSelection;
      delete view.dom.dataset.localHumanCaret;
      view.dom.style.removeProperty("caret-color");
      view.dom.style.removeProperty("--local-human-selection-bg");
    }
  }, [view, color, hasPlaceholder, editable]);

  useEffect(() => {
    if (!view || view.isDestroyed) {
      if (syncRef) syncRef.current = null;
      return;
    }
    const container = containerRef.current;
    if (!container) return;

    const editorDom = view.dom;
    const scrollParent = findVerticalScrollParent(container);
    let composing = Boolean(view.composing);
    let frameId = 0;
    let typingTimer: number | null = null;
    let hasPaintedOnce = false;
    let lastCaretKey = "";
    let instantNextFrame = true;
    let isTyping = false;
    let isVisible = false;
    let isBarShown = false;
    let currentPlacement: LocalHumanCursorPillPlacement = "inline";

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
    const commitPlacement = (next: LocalHumanCursorPillPlacement) => {
      if (currentPlacement === next) return;
      currentPlacement = next;
      setPlacement(next);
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
      }, TYPING_SETTLE_MS);
    };

    const syncNativeCaretAttr = (useCustom: boolean) => {
      if (useCustom) {
        if (editorDom.dataset.localHumanCaret !== "true") {
          editorDom.dataset.localHumanCaret = "true";
        }
        editorDom.style.setProperty("caret-color", "transparent", "important");
      } else {
        if (editorDom.dataset.localHumanCaret !== undefined) {
          delete editorDom.dataset.localHumanCaret;
        }
        editorDom.style.removeProperty("caret-color");
      }
    };

    const place = () => {
      if (view.isDestroyed) return;
      const cfg = configRef.current;
      // Inline comment widgets live inside `editorDom`; their textareas must keep the
      // native caret, so only ProseMirror surface focus drives the custom bar.
      const focused = isLocalHumanEditorSurfaceFocus(editorDom, document.activeElement);
      const canShow = shouldShowLocalHumanCursor({ focused, editable: cfg.editable && view.editable });
      const finePointer = isFinePointerDevice();
      const useCustomBar = shouldUseCustomLocalCaret({
        focused,
        editable: cfg.editable && view.editable,
        composing: composing || Boolean(view.composing),
        finePointer,
      });

      syncNativeCaretAttr(useCustomBar);

      if (!canShow) {
        hasPaintedOnce = false;
        instantNextFrame = true;
        lastCaretKey = "";
        clearTypingTimer();
        commitTyping(false);
        commitShowBar(false);
        commitVisible(false);
        return;
      }

      let caretBox: { left: number; top: number; bottom: number } | null = null;
      try {
        caretBox = view.coordsAtPos(view.state.selection.head);
      } catch {
        caretBox = null;
      }
      if (!caretBox) {
        commitVisible(false);
        return;
      }

      const hostRect = container.getBoundingClientRect();
      const scale = container.offsetWidth > 0 ? (hostRect.width / container.offsetWidth || 1) : 1;
      const caretLeft = (caretBox.left - hostRect.left) / scale;
      const caretTop = (caretBox.top - hostRect.top) / scale;
      const caretHeight = (caretBox.bottom - caretBox.top) / scale;
      const containerWidth = container.offsetWidth > 0 ? container.offsetWidth : hostRect.width;

      const measuredPillWidth = pillRef.current?.offsetWidth ?? 0;
      const pillWidth = measuredPillWidth > 0 ? measuredPillWidth : LOCAL_CURSOR_DEFAULT_PILL_WIDTH_PX;
      const hasContentAfter = detectContentAfterCaretOnLine(view, caretBox);
      const scrollTopEdge = scrollParent ? scrollParent.getBoundingClientRect().top : 0;
      const availableSpaceAbove = (caretBox.top - scrollTopEdge) / scale;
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

      const layout = computeLocalHumanCursorLayout({
        caretLeft,
        caretTop,
        caretHeight,
        containerWidth,
        pillWidth,
        hasContentAfterCaretOnLine: hasContentAfter,
        hasPlaceholder: cfg.hasPlaceholder,
        availableSpaceAbove,
        horizontalClip,
      });

      if (!layout.visible) {
        instantNextFrame = true;
        commitShowBar(false);
        commitVisible(false);
        return;
      }

      const caretKey = `${layout.barLeft}:${layout.barTop}:${layout.barHeight}`;
      const moved = hasPaintedOnce && caretKey !== lastCaretKey;
      if (moved) {
        markTypingActive();
      }
      lastCaretKey = caretKey;

      const useGlide = hasPaintedOnce && !instantNextFrame && !prefersReducedMotion();
      const transitionValue = useGlide ? GLIDE_TRANSITION : "none";

      const barEl = barRef.current;
      if (barEl) {
        barEl.style.transition = transitionValue;
        barEl.style.height = `${layout.barHeight}px`;
        barEl.style.transform = `translate3d(${layout.barLeft}px, ${layout.barTop}px, 0)`;
      }

      const pillEl = pillRef.current;
      if (pillEl) {
        pillEl.style.transition = transitionValue;
        pillEl.style.transform = `translate3d(${layout.pillLeft}px, ${layout.pillTop}px, 0)`;
      }

      hasPaintedOnce = true;
      instantNextFrame = false;
      commitPlacement(layout.placement);
      commitShowBar(useCustomBar);
      commitVisible(true);
    };

    const schedule = (instant = false) => {
      if (instant) instantNextFrame = true;
      if (frameId !== 0) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = 0;
        place();
      });
    };

    const onSync = () => schedule(false);
    const onInstantSync = () => schedule(true);
    const onCompositionStart = () => {
      composing = true;
      schedule(true);
    };
    const onCompositionEnd = () => {
      composing = false;
      schedule(true);
    };
    const onFocus = () => {
      instantNextFrame = true;
      place();
    };
    const onBlur = () => {
      place();
    };

    internalSyncRef.current = onSync;
    if (syncRef) syncRef.current = onSync;

    place();

    document.addEventListener("selectionchange", onSync);
    editorDom.addEventListener("focus", onFocus);
    editorDom.addEventListener("blur", onBlur);
    editorDom.addEventListener("keydown", onSync);
    editorDom.addEventListener("input", onSync);
    editorDom.addEventListener("mousedown", onSync);
    editorDom.addEventListener("compositionstart", onCompositionStart);
    editorDom.addEventListener("compositionend", onCompositionEnd);

    const scrollTarget: EventTarget = scrollParent ?? window;
    scrollTarget.addEventListener("scroll", onInstantSync, { passive: true });
    // Capture non-bubbling horizontal scroll events from nested table/code scrollports
    // (`.message-table-scroll`, `<pre>`) so the overlay tracks and clips in real time.
    editorDom.addEventListener("scroll", onInstantSync, { capture: true, passive: true });

    const resizeObserver = typeof ResizeObserver === "function"
      ? new ResizeObserver(onInstantSync)
      : null;
    resizeObserver?.observe(container);
    resizeObserver?.observe(editorDom);
    if (pillRef.current) resizeObserver?.observe(pillRef.current);

    return () => {
      if (internalSyncRef.current === onSync) internalSyncRef.current = null;
      if (syncRef && syncRef.current === onSync) syncRef.current = null;
      if (frameId !== 0) window.cancelAnimationFrame(frameId);
      clearTypingTimer();
      document.removeEventListener("selectionchange", onSync);
      editorDom.removeEventListener("focus", onFocus);
      editorDom.removeEventListener("blur", onBlur);
      editorDom.removeEventListener("keydown", onSync);
      editorDom.removeEventListener("input", onSync);
      editorDom.removeEventListener("mousedown", onSync);
      editorDom.removeEventListener("compositionstart", onCompositionStart);
      editorDom.removeEventListener("compositionend", onCompositionEnd);
      scrollTarget.removeEventListener("scroll", onInstantSync);
      editorDom.removeEventListener("scroll", onInstantSync, { capture: true });
      resizeObserver?.disconnect();
      delete editorDom.dataset.localHumanCaret;
      delete editorDom.dataset.localHumanSelection;
      editorDom.style.removeProperty("caret-color");
      editorDom.style.removeProperty("--local-human-selection-bg");
    };
  }, [view, containerRef, syncRef]);

  useEffect(() => {
    internalSyncRef.current?.();
  }, [visible, hasPlaceholder, editable, label, color, hideFlag]);

  return (
    <div
      aria-hidden="true"
      data-local-human-cursor={visible ? "true" : "hidden"}
      data-local-human-cursor-placement={placement}
      data-local-human-cursor-typing={typing ? "true" : undefined}
      data-local-human-cursor-color={color}
      className="app-local-human-cursor pointer-events-none absolute inset-0 z-20 overflow-visible select-none"
    >
      <span
        ref={barRef}
        data-local-human-cursor-bar="true"
        className={cn(
          "absolute left-0 top-0 block w-[2.5px] rounded-full will-change-transform",
          (!visible || !showBar) && "hidden",
          typing
            ? "animate-none!"
            : "animate-[app-caret-breathe_1.05s_ease-in-out_infinite]! motion-reduce:animate-none!",
        )}
        style={{ backgroundColor: color }}
      />
      <span
        ref={pillRef}
        data-local-human-cursor-flag="true"
        className={cn(
          "absolute left-0 top-0 inline-flex h-[24px] max-w-[14rem] items-center gap-1.5 whitespace-nowrap rounded-full pl-[2px] pr-2.5 text-[12px] font-semibold leading-none not-italic text-white will-change-transform",
          (!visible || hideFlag || !label) && "hidden",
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
      </span>
    </div>
  );
}
