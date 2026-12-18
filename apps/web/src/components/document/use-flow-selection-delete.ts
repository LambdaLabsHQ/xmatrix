"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { clearSelectionWithin } from "@/lib/clear-selection-within";
import {
  lookupLiveBlockEditorView,
  lookupLiveBlockEditorViewInside,
  resolveLiveBlockMarkdownOffsetAtDom,
} from "@/components/dashboard/live-block-view-registry";
import { resolveMarkdownCaretOffsetInSlice } from "@/components/dashboard/live-block-dom-helpers";
import { editableMarkdownOf, markdownCursorOffsetsOf, proseMirrorPosOfMarkdownOffset } from "@/components/dashboard/live-block-editor-helpers";
import { MESSAGE_BODY_ATTRIBUTE } from "@/components/dashboard/selection-discussion";
import type { TimelineItem } from "@/components/dashboard/workspace-shell-message-model";
import { FOREIGN_EDITOR_UI_SELECTOR } from "./editor-foreign-ui";
import { isCoEditableFlowRow } from "./document-flow-continuity";
import {
  planFlowSelectionDelete,
  type FlowSelectionDeletePlan,
  type SelectedFlowBlockSlice,
} from "./flow-selection-delete-plan";

const EXCLUDED_SELECTION_CONTAINER_SELECTOR =
  `input, textarea, select, [role='dialog'], [role='alertdialog'], ${FOREIGN_EDITOR_UI_SELECTOR}`;

const CROSS_SELECT_HIGHLIGHT_NAME = "flow-cross-select";

interface CrossBlockEndpoint {
  readonly blockId: string;
  readonly rowIndex: number;
  readonly body: string;
  readonly offset: number;
}

interface CrossBlockSelectionState {
  readonly anchor: CrossBlockEndpoint;
  readonly focus: CrossBlockEndpoint;
}

interface FlowGesture {
  readonly rows: readonly TimelineItem[];
  readonly dragAnchor: CrossBlockEndpoint | null;
  readonly activeCross: CrossBlockSelectionState | null;
}

// The timeline shares unchanged rows by identity. A prepend can shift both
// endpoints together, but never extend a selection over a new or changed row.
function restoreGesture(
  previous: FlowGesture | null,
  rows: readonly TimelineItem[],
  indices: ReadonlyMap<string, number>,
) {
  const anchor = previous?.activeCross?.anchor ?? previous?.dragAnchor;
  if (!previous || !anchor) return null;
  const index = indices.get(anchor.blockId);
  if (index === undefined) return null;
  const shift = index - anchor.rowIndex;
  const focus = previous.activeCross?.focus ?? anchor;
  const last = Math.max(anchor.rowIndex, focus.rowIndex);
  for (let i = Math.min(anchor.rowIndex, focus.rowIndex); i <= last; i += 1) {
    if (rows[i + shift] !== previous.rows[i]) return null;
  }
  const nextAnchor = { ...anchor, rowIndex: index };
  return {
    dragAnchor: previous.dragAnchor ? nextAnchor : null,
    activeCross: previous.activeCross
      ? { anchor: nextAnchor, focus: { ...focus, rowIndex: focus.rowIndex + shift } }
      : null,
  };
}

function isExcludedNode(node: Node | null): boolean {
  if (!node) return false;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  return Boolean(el?.closest(EXCLUDED_SELECTION_CONTAINER_SELECTOR));
}

function resolveRowMessageId(el: HTMLElement): string {
  const bodyId = el.querySelector<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`)?.getAttribute(MESSAGE_BODY_ATTRIBUTE)?.trim();
  if (bodyId) return bodyId;
  const raw = el.dataset.timelineRowId ?? "";
  return raw.startsWith("message:") ? raw.slice("message:".length) : raw;
}

function resolveFallbackOffsetInBody(
  bodyHost: HTMLElement,
  markdown: string,
  node: Node,
  offset: number,
): number {
  try {
    const beforeRange = bodyHost.ownerDocument.createRange();
    beforeRange.selectNodeContents(bodyHost);
    beforeRange.setEnd(node, offset);
    const afterRange = bodyHost.ownerDocument.createRange();
    afterRange.selectNodeContents(bodyHost);
    afterRange.setStart(node, offset);
    return resolveMarkdownCaretOffsetInSlice(
      markdown,
      0,
      markdown.length,
      beforeRange.toString(),
      afterRange.toString(),
    );
  } catch {
    return 0;
  }
}

function resolveBoundaryOffsetInRow(
  rowEl: HTMLElement,
  body: string,
  boundaryNode: Node,
  boundaryOffset: number,
  side: "start" | "end",
): { readonly body: string; readonly offset: number } {
  const view = lookupLiveBlockEditorViewInside(rowEl);
  if (view && view.dom.contains(boundaryNode)) {
    const resolved = resolveLiveBlockMarkdownOffsetAtDom(
      view,
      boundaryNode,
      boundaryOffset,
      side === "start" ? 1 : -1,
    );
    if (resolved) return { body: resolved.markdown, offset: resolved.offset };
  }
  const bodyHost = rowEl.querySelector<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`) ?? rowEl;
  if (bodyHost.contains(boundaryNode)) {
    return {
      body,
      offset: resolveFallbackOffsetInBody(bodyHost, body, boundaryNode, boundaryOffset),
    };
  }
  return { body, offset: side === "start" ? 0 : body.length };
}

function resolveMarkdownOffsetAtCoords(
  rowEl: HTMLElement,
  body: string,
  clientX: number,
  clientY: number,
): number {
  const view = lookupLiveBlockEditorViewInside(rowEl);
  if (view) {
    try {
      const found = view.posAtCoords({ left: clientX, top: clientY });
      if (found) {
        const clamped = Math.max(0, Math.min(found.pos, view.state.doc.content.size));
        return markdownCursorOffsetsOf(view.state.doc, clamped, clamped, clamped).caretOffset;
      }
    } catch {
      // Fall through to geometric bounds.
    }
    const rect = view.dom.getBoundingClientRect();
    const md = editableMarkdownOf(view.state.doc);
    return clientY < rect.top + rect.height / 2 ? 0 : md.length;
  }
  const bodyHost = rowEl.querySelector<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`) ?? rowEl;
  const doc = rowEl.ownerDocument as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node | null; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  let hitNode: Node | null = null;
  let hitOffset = 0;
  try {
    if (typeof doc.caretPositionFromPoint === "function") {
      const pos = doc.caretPositionFromPoint(clientX, clientY);
      if (pos?.offsetNode) {
        hitNode = pos.offsetNode;
        hitOffset = pos.offset;
      }
    } else if (typeof doc.caretRangeFromPoint === "function") {
      const range = doc.caretRangeFromPoint(clientX, clientY);
      if (range?.startContainer) {
        hitNode = range.startContainer;
        hitOffset = range.startOffset;
      }
    }
  } catch {
    // Fall through to vertical midpoint fallback.
  }
  if (hitNode && bodyHost.contains(hitNode)) {
    return resolveFallbackOffsetInBody(bodyHost, body, hitNode, hitOffset);
  }
  const rect = bodyHost.getBoundingClientRect();
  return clientY < rect.top + rect.height / 2 ? 0 : body.length;
}

function clearCrossHighlight(): void {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  (CSS as unknown as { highlights: Map<string, unknown> }).highlights.delete(CROSS_SELECT_HIGHLIGHT_NAME);
}

function paintCrossHighlight(
  container: HTMLElement,
  mounted: readonly { readonly el: HTMLElement; readonly rowIndex: number }[],
  start: CrossBlockEndpoint,
  end: CrossBlockEndpoint,
): void {
  if (typeof CSS === "undefined" || !("highlights" in CSS) || typeof Highlight === "undefined") return;
  const doc = container.ownerDocument;
  const ranges: Range[] = [];
  for (const entry of mounted) {
    const i = entry.rowIndex;
    if (i < start.rowIndex || i > end.rowIndex) continue;
    const view = lookupLiveBlockEditorViewInside(entry.el);
    if (view && !view.isDestroyed) {
      const md = editableMarkdownOf(view.state.doc);
      const fromOff = i === start.rowIndex ? start.offset : 0;
      const toOff = i === end.rowIndex ? end.offset : md.length;
      const pmFrom = proseMirrorPosOfMarkdownOffset(view.state.doc, fromOff, md);
      const pmTo = proseMirrorPosOfMarkdownOffset(view.state.doc, toOff, md);
      if (pmTo > pmFrom) {
        try {
          const domStart = view.domAtPos(pmFrom);
          const domEnd = view.domAtPos(pmTo);
          const r = doc.createRange();
          r.setStart(domStart.node, domStart.offset);
          r.setEnd(domEnd.node, domEnd.offset);
          ranges.push(r);
        } catch {
          // Ignore detached DOM ranges.
        }
      }
      continue;
    }
    const bodyHost = entry.el.querySelector<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`) ?? entry.el;
    try {
      const r = doc.createRange();
      r.selectNodeContents(bodyHost);
      ranges.push(r);
    } catch {
      // Ignore detached ranges.
    }
  }
  const registry = (CSS as unknown as { highlights: Map<string, unknown> }).highlights;
  if (ranges.length > 0) {
    registry.set(CROSS_SELECT_HIGHLIGHT_NAME, new Highlight(...ranges));
  } else {
    registry.delete(CROSS_SELECT_HIGHLIGHT_NAME);
  }
}

/**
 * Coordinates cross-block drag selection and deletion/cut/copy/replace across
 * Flow's always-live ProseMirror blocks (where Blink/WebKit trap native mouse
 * drags inside a single `contenteditable="true"` host):
 * - Single-block selection inside one focused `.ProseMirror`: untouched, 100% native.
 * - Mouse drag crossing from one Flow block into another: transitions smoothly
 *   into a CSS Custom Highlight cross-block selection supporting `Backspace`,
 *   `Delete`, `Cmd/Ctrl+X`, `Cmd/Ctrl+C`, `Escape`, and replacement typing.
 * - Unfocused or programmatic multi-block DOM selections: resolved identically
 *   through the Z3-proved `planFlowSelectionDelete` planner.
 */
export function useFlowSelectionDelete({
  containerRef,
  enabled,
  rows,
  isRowStreaming,
  onApplyPlan,
}: {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly enabled: boolean;
  readonly rows: readonly TimelineItem[];
  readonly isRowStreaming: (item: TimelineItem) => boolean;
  readonly onApplyPlan: (plan: FlowSelectionDeletePlan) => void;
}) {
  const gesture = useRef<FlowGesture | null>(null);
  useLayoutEffect(() => {
    const previous = gesture.current;
    gesture.current = null;
    if (!enabled) return;
    const container = containerRef.current;
    if (!container) return;

    const ownerDoc = container.ownerDocument;
    const rowIndexById = new Map<string, number>();
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i]!;
      if (row.messageId) {
        rowIndexById.set(row.messageId, i);
      }
      rowIndexById.set(row.id, i);
    }

    const restored = restoreGesture(previous, rows, rowIndexById);
    let dragAnchor = restored?.dragAnchor ?? null;
    let activeCross = restored?.activeCross ?? null;

    const readMountedRows = () => {
      const els = Array.from(container.querySelectorAll<HTMLElement>("[data-timeline-row-id]"));
      const out: { readonly el: HTMLElement; readonly rowIndex: number; readonly blockId: string; readonly item: TimelineItem; readonly body: string }[] = [];
      for (const el of els) {
        const id = resolveRowMessageId(el);
        const rowIndex = rowIndexById.get(id);
        if (rowIndex === undefined) continue;
        const item = rows[rowIndex];
        if (!item?.messageId) continue;
        const liveView = lookupLiveBlockEditorViewInside(el);
        const body = liveView && !liveView.isDestroyed ? editableMarkdownOf(liveView.state.doc) : item.body;
        out.push({ el, rowIndex, blockId: item.messageId, item, body });
      }
      return out;
    };

    const clearCrossSelection = () => {
      dragAnchor = null;
      activeCross = null;
      clearCrossHighlight();
    };

    const orderedEndpointsOf = (sel: CrossBlockSelectionState): {
      readonly start: CrossBlockEndpoint;
      readonly end: CrossBlockEndpoint;
    } => {
      if (sel.anchor.rowIndex < sel.focus.rowIndex) return { start: sel.anchor, end: sel.focus };
      if (sel.anchor.rowIndex > sel.focus.rowIndex) return { start: sel.focus, end: sel.anchor };
      return sel.anchor.offset <= sel.focus.offset
        ? { start: sel.anchor, end: sel.focus }
        : { start: sel.focus, end: sel.anchor };
    };

    const paintSelection = (selection: CrossBlockSelectionState) => {
      const { start, end } = orderedEndpointsOf(selection);
      paintCrossHighlight(container, readMountedRows(), start, end);
    };
    if (activeCross) paintSelection(activeCross);

    const buildPlanFromCrossState = (
      sel: CrossBlockSelectionState,
      replacement: string,
    ): FlowSelectionDeletePlan | null => {
      const { start, end } = orderedEndpointsOf(sel);
      if (start.blockId === end.blockId) return null;
      // Virtuoso can recycle either endpoint and any number of intervening
      // rows during a drag. The timeline owns the interval. Mounted editors
      // contribute live Markdown, never the membership or order of the range.
      const mounted = new Map(readMountedRows().map(entry => [entry.rowIndex, entry.body]));
      const slices: SelectedFlowBlockSlice[] = [];
      for (let i = start.rowIndex; i <= end.rowIndex; i += 1) {
        const item = rows[i]!;
        const boundary = i === start.rowIndex ? start : i === end.rowIndex ? end : null;
        const body = mounted.get(i) ?? boundary?.body ?? item.body;
        if (boundary && body !== boundary.body) return null;
        slices.push({
          blockId: item.messageId ?? item.id,
          body,
          editable: isCoEditableFlowRow(item, isRowStreaming),
          hasAttachments: Boolean(item.attachments?.length),
          startOffset: i === start.rowIndex ? start.offset : 0,
          endOffset: i === end.rowIndex ? end.offset : body.length,
        });
      }
      return planFlowSelectionDelete(slices, replacement);
    };

    const buildPlanFromDomSelection = (replacement: string): FlowSelectionDeletePlan | null => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
      const range = selection.getRangeAt(0);
      if (isExcludedNode(range.startContainer) || isExcludedNode(range.endContainer)) return null;
      if (!container.contains(range.commonAncestorContainer)) return null;

      const startPm = lookupLiveBlockEditorView(range.startContainer);
      const endPm = lookupLiveBlockEditorView(range.endContainer);
      if (startPm && endPm && startPm.dom === endPm.dom) {
        const active = ownerDoc.activeElement;
        if (active && (active === startPm.dom || startPm.dom.contains(active))) {
          return null;
        }
      }

      const ordered = readMountedRows();
      const touched = ordered.filter((entry) => {
        try {
          return range.intersectsNode(entry.el);
        } catch {
          return false;
        }
      });
      if (touched.length === 0) return null;

      const slices: SelectedFlowBlockSlice[] = touched.map((entry, idx) => {
        let resolvedBody = entry.body;
        let startOffset = 0;
        let endOffset = resolvedBody.length;
        if (idx === 0) {
          const start = resolveBoundaryOffsetInRow(entry.el, resolvedBody, range.startContainer, range.startOffset, "start");
          resolvedBody = start.body;
          startOffset = start.offset;
          endOffset = resolvedBody.length;
        }
        if (idx === touched.length - 1) {
          const end = resolveBoundaryOffsetInRow(entry.el, resolvedBody, range.endContainer, range.endOffset, "end");
          resolvedBody = end.body;
          endOffset = end.offset;
        }
        return {
          blockId: entry.blockId,
          body: resolvedBody,
          editable: isCoEditableFlowRow(entry.item, isRowStreaming),
          hasAttachments: Boolean(entry.item.attachments?.length),
          startOffset,
          endOffset,
        };
      });
      return planFlowSelectionDelete(slices, replacement);
    };

    const resolveEndpointAtPoint = (clientX: number, clientY: number): CrossBlockEndpoint | null => {
      const hit = ownerDoc.elementFromPoint(clientX, clientY);
      if (!hit || isExcludedNode(hit)) return null;
      const rowEl = hit.closest<HTMLElement>("[data-timeline-row-id]");
      if (!rowEl || !container.contains(rowEl)) return null;
      const blockId = resolveRowMessageId(rowEl);
      const rowIndex = rowIndexById.get(blockId);
      if (rowIndex === undefined) return null;
      const item = rows[rowIndex];
      if (!item?.messageId) return null;
      const liveView = lookupLiveBlockEditorViewInside(rowEl);
      const body = liveView && !liveView.isDestroyed ? editableMarkdownOf(liveView.state.doc) : item.body;
      const offset = resolveMarkdownOffsetAtCoords(rowEl, body, clientX, clientY);
      return { blockId: item.messageId, rowIndex, body, offset };
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || event.pointerType === "touch") return;
      clearCrossSelection();
      const ep = resolveEndpointAtPoint(event.clientX, event.clientY);
      if (ep) dragAnchor = ep;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!dragAnchor || (event.buttons & 1) === 0) return;
      const current = resolveEndpointAtPoint(event.clientX, event.clientY);
      if (!current) return;
      if (current.blockId === dragAnchor.blockId) {
        if (activeCross) {
          activeCross = null;
          clearCrossHighlight();
        }
        return;
      }
      event.preventDefault();
      if (ownerDoc.activeElement instanceof HTMLElement && container.contains(ownerDoc.activeElement)) {
        ownerDoc.activeElement.blur();
      }
      clearSelectionWithin(container);
      activeCross = { anchor: dragAnchor, focus: current };
      paintSelection(activeCross);
    };

    const handlePointerUp = () => {
      dragAnchor = null;
    };

    const isEventInExcludedSurface = (target: EventTarget | null): boolean =>
      (target instanceof Node && isExcludedNode(target))
      || isExcludedNode(ownerDoc.activeElement);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.key === "Process") return;
      if (isEventInExcludedSurface(event.target)) return;
      if (activeCross && event.key === "Escape") {
        event.preventDefault();
        clearCrossSelection();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      let replacement: string | null = null;
      if (event.key === "Backspace" || event.key === "Delete") {
        replacement = "";
      } else if (event.key.length === 1) {
        replacement = event.key;
      }
      if (replacement === null) return;

      const plan = activeCross
        ? buildPlanFromCrossState(activeCross, replacement)
        : buildPlanFromDomSelection(replacement);
      if (!plan || plan.ops.length === 0) return;

      event.preventDefault();
      event.stopPropagation();
      clearCrossSelection();
      clearSelectionWithin(container);
      onApplyPlan(plan);
    };

    const handleCopy = (event: ClipboardEvent) => {
      if (!activeCross || event.defaultPrevented) return;
      if (isEventInExcludedSurface(event.target)) return;
      const plan = buildPlanFromCrossState(activeCross, "");
      if (!plan?.cutMarkdown || !event.clipboardData) return;
      event.preventDefault();
      event.clipboardData.setData("text/plain", plan.cutMarkdown);
    };

    const handleCut = (event: ClipboardEvent) => {
      if (event.defaultPrevented) return;
      if (isEventInExcludedSurface(event.target)) return;
      const plan = activeCross
        ? buildPlanFromCrossState(activeCross, "")
        : buildPlanFromDomSelection("");
      if (!plan || plan.ops.length === 0) return;

      event.preventDefault();
      event.stopPropagation();
      if (plan.cutMarkdown && event.clipboardData) {
        event.clipboardData.setData("text/plain", plan.cutMarkdown);
      }
      clearCrossSelection();
      clearSelectionWithin(container);
      onApplyPlan(plan);
    };

    ownerDoc.addEventListener("pointerdown", handlePointerDown, true);
    ownerDoc.addEventListener("pointermove", handlePointerMove, true);
    ownerDoc.addEventListener("pointerup", handlePointerUp, true);
    ownerDoc.addEventListener("keydown", handleKeyDown, true);
    ownerDoc.addEventListener("copy", handleCopy, true);
    ownerDoc.addEventListener("cut", handleCut, true);
    return () => {
      if (dragAnchor || activeCross) gesture.current = { rows, dragAnchor, activeCross };
      clearCrossHighlight();
      ownerDoc.removeEventListener("pointerdown", handlePointerDown, true);
      ownerDoc.removeEventListener("pointermove", handlePointerMove, true);
      ownerDoc.removeEventListener("pointerup", handlePointerUp, true);
      ownerDoc.removeEventListener("keydown", handleKeyDown, true);
      ownerDoc.removeEventListener("copy", handleCopy, true);
      ownerDoc.removeEventListener("cut", handleCut, true);
    };
  }, [containerRef, enabled, isRowStreaming, onApplyPlan, rows]);
}
