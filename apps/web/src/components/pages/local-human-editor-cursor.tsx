"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from "react";
import { tableCanScrollHorizontally } from "@xmatrix/core-mbt";
import type { FaceOf } from "@xmatrix/protocol";
import type { EditorView } from "prosemirror-view";
import { cn } from "@/lib/utils";
import { useAnimationVisibility } from "@/components/ui/animation-visibility";
import { collaborativeSelectionBackground } from "../dashboard/collaborative-selection";
import { Face } from "../dashboard/face";
import {
  computeLocalHumanCursorLayout,
  LOCAL_CURSOR_DEFAULT_PILL_WIDTH_PX,
  isLocalHumanEditorSurfaceFocus,
  shouldShowLocalHumanCursor,
  shouldUseCustomLocalCaret,
  type LocalHumanCursorHorizontalClip,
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
  /** Concise status shown while actively typing (defaults to `"正在改"`). */
  readonly typingStatusText?: string;
  /** Concise status shown while the caret is parked/reading (defaults to `"在看"`). */
  readonly idleStatusText?: string;
}

const LOCAL_HUMAN_CURSOR_TYPING_SETTLE_MS = 450;
const LOCAL_HUMAN_CURSOR_GLIDE_TRANSITION = "transform 75ms cubic-bezier(0.22, 1, 0.36, 1)";

function findLocalCursorVerticalScrollParent(el: HTMLElement): HTMLElement | null {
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
  readonly hasContentAfterOnLine: boolean;
  readonly hasPlaceholder: boolean;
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
  readonly face: FaceOf;
  readonly hasPlaceholder: boolean;
  readonly editable: boolean;
  readonly hideFlag: boolean;
  readonly initialPlacement: LocalHumanCursorPillPlacement;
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
    face,
    hasPlaceholder,
    editable,
    hideFlag,
    initialPlacement,
    typingStatusText,
    idleStatusText,
  } = params;

  const barRef = useRef<HTMLSpanElement | null>(null);
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const internalSyncRef = useRef<(() => void) | null>(null);
  const surfaceElRef = useRef<HTMLElement | null>(null);
  const adapterFactoryRef = useRef(adapterFactory);
  adapterFactoryRef.current = adapterFactory;

  const [visible, setVisible] = useState(false);
  const [showBar, setShowBar] = useState(false);
  const [typing, setTyping] = useState(false);
  const [placement, setPlacement] = useState<LocalHumanCursorPillPlacement>(initialPlacement);
  const barVisibilityRef = useAnimationVisibility(visible && showBar && !typing);
  const setBarRef = useCallback(
    (node: HTMLSpanElement | null) => {
      barRef.current = node;
      return barVisibilityRef(node);
    },
    [barVisibilityRef],
  );

  const configRef = useRef({ color, hasPlaceholder, editable });

  useEffect(() => {
    configRef.current = { color, hasPlaceholder, editable };
    const surfaceEl = surfaceElRef.current;
    if (!surfaceEl) return;
    if (editable) {
      surfaceEl.dataset.localHumanSelection = "true";
      surfaceEl.style.setProperty("--local-human-selection-bg", collaborativeSelectionBackground(color));
    } else {
      delete surfaceEl.dataset.localHumanSelection;
      delete surfaceEl.dataset.localHumanCaret;
      surfaceEl.style.removeProperty("caret-color");
      surfaceEl.style.removeProperty("--local-human-selection-bg");
    }
    internalSyncRef.current?.();
  }, [color, hasPlaceholder, editable, label, hideFlag, typingStatusText, idleStatusText]);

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
    let instantNextFrame = true;
    let isTyping = false;
    let isVisible = false;
    let isBarShown = false;
    let currentPlacement: LocalHumanCursorPillPlacement = initialPlacement;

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
      }, LOCAL_HUMAN_CURSOR_TYPING_SETTLE_MS);
    };

    const syncNativeCaretAttr = (useCustom: boolean) => {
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
      const cfg = configRef.current;
      const focused = adapter.isFocused();
      const surfaceEditable = cfg.editable && adapter.isEditable();
      const canShow = shouldShowLocalHumanCursor({ focused, editable: surfaceEditable });
      const finePointer = isLocalCursorFinePointerDevice();
      const useCustomBar = shouldUseCustomLocalCaret({
        focused,
        editable: surfaceEditable,
        composing: composing || Boolean(adapter.isComposing?.()),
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
        hasContentAfterCaretOnLine: caretBox.hasContentAfterOnLine,
        hasPlaceholder: cfg.hasPlaceholder && caretBox.hasPlaceholder,
        availableSpaceAbove,
        horizontalClip: caretBox.horizontalClip ?? null,
      });

      if (!layout.visible) {
        instantNextFrame = true;
        commitShowBar(false);
        commitVisible(false);
        return;
      }

      const caretKey = `${layout.barLeft}:${layout.barTop}:${layout.barHeight}`;
      const moved = hasPaintedOnce && caretKey !== lastCaretKey;
      if (moved) markTypingActive();
      lastCaretKey = caretKey;

      const useGlide = hasPaintedOnce && !instantNextFrame && !localCursorPrefersReducedMotion();
      const transitionValue = useGlide ? LOCAL_HUMAN_CURSOR_GLIDE_TRANSITION : "none";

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
    const onBlur = () => place();

    internalSyncRef.current = onSync;
    if (syncRef) syncRef.current = onSync;

    const extraTeardown = adapter.setup?.({ onSync, onInstantSync });
    place();

    ownerDoc.addEventListener("selectionchange", onSync);
    surfaceEl.addEventListener("focus", onFocus);
    surfaceEl.addEventListener("blur", onBlur);
    surfaceEl.addEventListener("keydown", onSync);
    surfaceEl.addEventListener("input", onSync);
    surfaceEl.addEventListener("mousedown", onSync);
    surfaceEl.addEventListener("compositionstart", onCompositionStart);
    surfaceEl.addEventListener("compositionend", onCompositionEnd);

    const scrollTarget: EventTarget = scrollParent ?? window;
    scrollTarget.addEventListener("scroll", onInstantSync, { passive: true });
    surfaceEl.addEventListener("scroll", onInstantSync, { capture: true, passive: true });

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
      ownerDoc.removeEventListener("selectionchange", onSync);
      surfaceEl.removeEventListener("focus", onFocus);
      surfaceEl.removeEventListener("blur", onBlur);
      surfaceEl.removeEventListener("keydown", onSync);
      surfaceEl.removeEventListener("input", onSync);
      surfaceEl.removeEventListener("mousedown", onSync);
      surfaceEl.removeEventListener("compositionstart", onCompositionStart);
      surfaceEl.removeEventListener("compositionend", onCompositionEnd);
      scrollTarget.removeEventListener("scroll", onInstantSync);
      surfaceEl.removeEventListener("scroll", onInstantSync, { capture: true });
      resizeObserver?.disconnect();
      delete surfaceEl.dataset.localHumanCaret;
      delete surfaceEl.dataset.localHumanSelection;
      surfaceEl.style.removeProperty("caret-color");
      surfaceEl.style.removeProperty("--local-human-selection-bg");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, syncRef, initialPlacement, ...adapterDeps]);

  useEffect(() => {
    internalSyncRef.current?.();
  }, [visible, hasPlaceholder, editable, label, color, hideFlag]);

  const statusText = typing ? typingStatusText : idleStatusText;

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
        ref={setBarRef}
        data-local-human-cursor-bar="true"
        className={cn(
          "absolute left-0 top-0 block w-[2.5px] rounded-full",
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
          "absolute left-0 top-0 inline-flex h-[24px] max-w-[18rem] items-center gap-1.5 whitespace-nowrap rounded-full pl-[2px] pr-2.5 text-[12px] font-semibold leading-none not-italic text-white",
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
  typingStatusText = "正在改",
  idleStatusText = "在看",
}: LocalHumanEditorCursorProps) {
  return useLocalHumanCursorController({
    containerRef,
    syncRef,
    label,
    color,
    face,
    hasPlaceholder,
    editable,
    hideFlag,
    initialPlacement: "inline",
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
          let caretBox: { left: number; top: number; bottom: number } | null = null;
          try {
            caretBox = view.coordsAtPos(view.state.selection.head);
          } catch {
            return null;
          }
          if (!caretBox) return null;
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
          return {
            left: caretBox.left,
            top: caretBox.top,
            bottom: caretBox.bottom,
            hasContentAfterOnLine: detectContentAfterCaretOnLine(view, caretBox),
            hasPlaceholder: true,
            horizontalClip,
          };
        },
      };
    },
  });
}
