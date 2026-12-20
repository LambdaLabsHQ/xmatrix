"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { clearSelectionWithin } from "@/lib/clear-selection-within";
import {
  lookupLiveBlockEditorView,
  lookupLiveBlockEditorViewInside,
  resolveLiveBlockMarkdownOffsetAtDom,
} from "@/components/dashboard/live-block-view-registry";
import { restingMarkdownPoint } from "@/components/dashboard/resting-markdown-point";
import { resolveMarkdownCaretOffsetInSlice } from "@/components/dashboard/live-block-dom-helpers";
import { editableMarkdownOf, markdownCursorOffsetsOf, proseMirrorPosOfMarkdownOffset } from "@/components/dashboard/live-block-editor-helpers";
import { MESSAGE_BODY_ATTRIBUTE } from "@/components/dashboard/selection-discussion";
import { hasUnplacedAttachments } from "@/components/dashboard/inline-attachments";
import type { TimelineItem } from "@/components/dashboard/workspace-shell-message-model";
import { reportClipboardResult, selectionPoint, writeSelectionClipboard } from "./selection-clipboard";
import { documentProjection, projectsDocument, isProjectedProse, type ProjectionPoint } from "./document-projection";
import { directedRange, selectedText, sameDocumentSelection, type DocumentFragmentRange, type DocumentSelection } from "./document-range";
import type { DirectedDocumentRange } from "@xmatrix/protocol";
import { rangeInput } from "./document-range-input";
import { FOREIGN_EDITOR_UI_SELECTOR } from "./editor-foreign-ui";
import { isCoEditableFlowRow } from "./document-flow-continuity";
import {
  FLOW_MEDIA_SELECTED_CLASSES,
  isFlowMediaDragClickSuppressed,
  isMediaControlHit,
  rectIntersectsDragSweep,
  selectInlineMediaByDragSweep,
  suppressFlowMediaClickAfterDrag,
} from "./flow-media-selection";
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
  readonly projected?: ProjectionPoint;
  readonly mediaStartOffset?: number;
  readonly mediaEndOffset?: number;
  readonly inAttachmentGrid?: boolean;
  readonly clientX?: number;
  readonly clientY?: number;
}

interface CrossBlockSelectionState {
  readonly anchor: CrossBlockEndpoint;
  readonly focus: CrossBlockEndpoint;
  readonly singleRowAttachmentGrid?: boolean;
}

type RangeCommand =
  | { readonly kind: "range"; readonly document: DocumentSelection; readonly insertText: string; readonly cutMarkdown: string }
  | { readonly kind: "copy"; readonly cutMarkdown: string }
  | { readonly kind: "local"; readonly plan: FlowSelectionDeletePlan; readonly cutMarkdown: string };

function localCommand(slices: readonly SelectedFlowBlockSlice[], text: string): RangeCommand | null {
  const plan = planFlowSelectionDelete(slices, text);
  return plan ? { kind: "local", plan, cutMarkdown: plan.cutMarkdown } : null;
}

export interface RangeComment {
  readonly range: DirectedDocumentRange;
  readonly x: number;
  readonly y: number;
  readonly clear: () => void;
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
): { readonly dragAnchor: CrossBlockEndpoint | null; readonly activeCross: CrossBlockSelectionState | null } | null {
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
      ? {
          anchor: nextAnchor,
          focus: { ...focus, rowIndex: focus.rowIndex + shift },
          ...(previous.activeCross.singleRowAttachmentGrid ? { singleRowAttachmentGrid: true } : {}),
        }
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

function clearFlowMediaHighlights(highlightedFlowMedia: Set<HTMLElement>): void {
  for (const el of highlightedFlowMedia) {
    delete el.dataset.flowMediaSelected;
    el.classList.remove(...FLOW_MEDIA_SELECTED_CLASSES);
  }
  highlightedFlowMedia.clear();
}

function markFlowMediaHighlight(highlightedFlowMedia: Set<HTMLElement>, el: HTMLElement): void {
  el.dataset.flowMediaSelected = "true";
  el.classList.add(...FLOW_MEDIA_SELECTED_CLASSES);
  highlightedFlowMedia.add(el);
}

function clearCrossHighlight(highlightedFlowMedia: Set<HTMLElement>): void {
  clearFlowMediaHighlights(highlightedFlowMedia);
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return;
  (CSS as unknown as { highlights: Map<string, unknown> }).highlights.delete(CROSS_SELECT_HIGHLIGHT_NAME);
}

function rowCoversUnderWordsGrid(
  rowIndex: number,
  start: CrossBlockEndpoint,
  end: CrossBlockEndpoint,
  singleRowAttachmentGrid: boolean,
): boolean {
  if (singleRowAttachmentGrid) return rowIndex === start.rowIndex;
  if (rowIndex > start.rowIndex && rowIndex < end.rowIndex) return true;
  if (rowIndex === start.rowIndex && rowIndex < end.rowIndex) {
    return Boolean(start.inAttachmentGrid) || start.offset < start.body.length || start.body.length === 0;
  }
  if (rowIndex === end.rowIndex && rowIndex > start.rowIndex) {
    return Boolean(end.inAttachmentGrid);
  }
  return false;
}

function paintCrossHighlight(
  container: HTMLElement,
  mounted: readonly { readonly el: HTMLElement; readonly rowIndex: number }[],
  start: CrossBlockEndpoint,
  end: CrossBlockEndpoint,
  highlightedFlowMedia: Set<HTMLElement>,
  singleRowAttachmentGrid = false,
): void {
  clearFlowMediaHighlights(highlightedFlowMedia);
  const doc = container.ownerDocument;
  const ranges: Range[] = [];
  const startOff = start.mediaStartOffset ?? start.offset;
  const endOff = end.mediaEndOffset ?? end.offset;
  for (const entry of mounted) {
    const i = entry.rowIndex;
    if (i < start.rowIndex || i > end.rowIndex) continue;
    if (projectsDocument(entry.el)) {
      const projection = documentProjection(entry.el);
      const from = i === start.rowIndex ? start.projected?.offset : 0;
      const to = i === end.rowIndex ? end.projected?.offset : projection.text.length;
      if (from !== undefined && to !== undefined) ranges.push(...projection.ranges(from, to));
      continue;
    }
    const view = lookupLiveBlockEditorViewInside(entry.el);
    if (view && !view.isDestroyed && !singleRowAttachmentGrid) {
      const md = editableMarkdownOf(view.state.doc);
      const fromOff = i === start.rowIndex ? startOff : 0;
      const toOff = i === end.rowIndex ? endOff : md.length;
      const pmFrom = proseMirrorPosOfMarkdownOffset(view.state.doc, fromOff, md);
      const pmTo = proseMirrorPosOfMarkdownOffset(view.state.doc, toOff, md);
      if (pmTo > pmFrom) {
        view.state.doc.nodesBetween(pmFrom, pmTo, (node, pos) => {
          if (node.type.name === "image" && pos >= pmFrom && pos + node.nodeSize <= pmTo) {
            const nodeDom = view.nodeDOM(pos);
            if (nodeDom instanceof HTMLElement) markFlowMediaHighlight(highlightedFlowMedia, nodeDom);
          }
          return true;
        });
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
    } else if (!singleRowAttachmentGrid) {
      const bodyHost = entry.el.querySelector<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`) ?? entry.el;
      try {
        const r = doc.createRange();
        r.selectNodeContents(bodyHost);
        if (i === start.rowIndex && startOff > 0) {
          const from = restingMarkdownPoint(bodyHost, start.body, startOff, "start");
          if (from) r.setStart(from.node, from.offset);
        }
        if (i === end.rowIndex && endOff < end.body.length) {
          const to = restingMarkdownPoint(bodyHost, end.body, endOff, "end");
          if (to) r.setEnd(to.node, to.offset);
        }
        ranges.push(r);
        for (const media of bodyHost.querySelectorAll<HTMLElement>(".message-image-attachment, .message-video-attachment, .message-markdown-image")) {
          if (r.intersectsNode(media)) markFlowMediaHighlight(highlightedFlowMedia, media);
        }
      } catch {
        // Ignore detached ranges.
      }
    }
    if (rowCoversUnderWordsGrid(i, start, end, singleRowAttachmentGrid)) {
      const grid = entry.el.querySelector<HTMLElement>("[data-attachment-grid='true']");
      if (grid) {
        for (const media of grid.querySelectorAll<HTMLElement>(".message-image-attachment, .message-video-attachment")) {
          markFlowMediaHighlight(highlightedFlowMedia, media);
        }
      }
    }
  }
  if (typeof CSS === "undefined" || !("highlights" in CSS) || typeof Highlight === "undefined") return;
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
 * - Single-block selection inside one focused `.ProseMirror`: owned by the editor.
 * - Mouse drag crossing from one Flow block into another: transitions smoothly
 *   into a CSS Custom Highlight cross-block selection supporting `Backspace`,
 *   `Delete`, `Cmd/Ctrl+X`, `Cmd/Ctrl+C`, `Escape`, and replacement typing.
 * - Unfocused or programmatic multi-block DOM selections: resolved identically
 *   through the Z3-proved `planFlowSelectionDelete` planner.
 */
export function useFlowSelectionDelete({
  containerRef,
  enabled,
  openingTailMounted,
  rows,
  isRowStreaming,
  onApplyPlan,
  onReplace,
  onSelection,
}: {
  readonly containerRef: RefObject<HTMLElement | null>;
  readonly enabled: boolean;
  readonly openingTailMounted: boolean;
  readonly rows: readonly TimelineItem[];
  readonly isRowStreaming: (item: TimelineItem) => boolean;
  readonly onReplace: (selection: DocumentSelection, text: string) => Promise<boolean>;
  readonly onSelection: (comment: RangeComment | null) => void;
  readonly onApplyPlan: (plan: FlowSelectionDeletePlan) => void;
}) {
  const gesture = useRef<FlowGesture | null>(null);
  const dismiss = useRef<(() => void) | null>(null);
  const repaintSelection = useRef<(() => void) | null>(null);

  // Moving the opening rows into Virtuoso can collapse DOM ranges in the
  // vacated slots. Repaint after the new refs attach, keeping the gesture
  // and any pending clipboard write owned by the same selection.
  useLayoutEffect(() => {
    if (!openingTailMounted) repaintSelection.current?.();
  }, [openingTailMounted]);

  useLayoutEffect(() => {
    const previous = gesture.current;
    gesture.current = null;
    if (!enabled) { onSelection(null); return; }
    const container = containerRef.current;
    if (!container) return;

    const ownerDoc = container.ownerDocument;
    const receiver = rangeInput(ownerDoc, text => {
      if (!activeCross || ownerDoc.activeElement !== receiver.input) return;
      const plan = buildPlanFromCrossState(activeCross, text);
      if (plan && plan.kind !== "copy") void applySelectionEdit(plan);
    });
    const highlightedFlowMedia = new Set<HTMLElement>();
    const rowIndexById = new Map<string, number>();
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i]!;
      if (row.messageId) {
        rowIndexById.set(row.messageId, i);
      }
      rowIndexById.set(row.id, i);
    }

    const restored = restoreGesture(previous, rows, rowIndexById);
    if (!restored) onSelection(null);
    let dragAnchor: CrossBlockEndpoint | null = restored?.dragAnchor ?? null;
    let activeCross: CrossBlockSelectionState | null = restored?.activeCross ?? null;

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
      receiver.dispose();
      onSelection(null);
      clearCrossHighlight(highlightedFlowMedia);
    };

    dismiss.current = clearCrossSelection;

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
      paintCrossHighlight(container, readMountedRows(), start, end, highlightedFlowMedia, Boolean(selection.singleRowAttachmentGrid));
    };
    repaintSelection.current = () => {
      if (activeCross) paintSelection(activeCross);
    };
    repaintSelection.current();
    if (activeCross && !dragAnchor) receiver.focus(activeCross.focus);

    const buildPlanFromCrossState = (
      sel: CrossBlockSelectionState,
      replacement: string,
    ): RangeCommand | null => {
      const { start, end } = orderedEndpointsOf(sel);
      const startOff = start.mediaStartOffset ?? start.offset;
      const endOff = end.mediaEndOffset ?? end.offset;
      // Virtuoso can recycle either endpoint and any number of intervening
      // rows during a drag. The timeline owns the interval. Mounted editors
      // contribute live Markdown, never the membership or order of the range.
      const mounted = new Map(readMountedRows().map(entry => [entry.rowIndex, entry]));
      const parts: string[] = [];
      let projected = false;
      let exact = true;
      const fragments: DocumentFragmentRange[] = [];
      const slices: SelectedFlowBlockSlice[] = [];
      for (let i = start.rowIndex; i <= end.rowIndex; i += 1) {
        const item = rows[i]!;
        const boundary = i === start.rowIndex ? start : i === end.rowIndex ? end : null;
        const entry = mounted.get(i);
        const body = entry?.body ?? boundary?.body ?? item.body;
        if (boundary && body !== boundary.body) return null;
        if (entry && projectsDocument(entry.el)) {
          const projection = documentProjection(entry.el);
          if (i === start.rowIndex && start.projected?.snapshot !== projection.snapshot) return null;
          if (i === end.rowIndex && end.projected?.snapshot !== projection.snapshot) return null;
          const from = i === start.rowIndex ? startOff : 0;
          const to = i === end.rowIndex ? endOff : projection.text.length;
          const projectedFragments = projection.fragments(entry.blockId, body, from, to);
          if (!projectedFragments || !isCoEditableFlowRow(item, isRowStreaming) || item.attachments?.length) exact = false;
          else fragments.push(...projectedFragments);
          parts.push(projection.text.slice(from, to));
          projected = true;
          continue;
        }
        // A recycled or collapsed source must never become host Markdown.
        if (boundary?.projected || (!entry && body.includes("page:"))) return null;
        const attachmentCount = item.attachments?.length ?? 0;
        const hasAttachments = attachmentCount > 0;
        const coversUnderWords = rowCoversUnderWordsGrid(i, start, end, Boolean(sel.singleRowAttachmentGrid));
        const allInline = hasAttachments && !hasUnplacedAttachments(body, attachmentCount);
        const sliceStart = sel.singleRowAttachmentGrid
          ? 0
          : i === start.rowIndex ? startOff : 0;
        const sliceEnd = sel.singleRowAttachmentGrid
          ? body.length
          : i === end.rowIndex ? endOff : body.length;
        const deleteAttachments = hasAttachments && (
          allInline
          || (coversUnderWords && (body.trim().length === 0 || (sliceStart === 0 && sliceEnd >= body.length)))
        );
        if (item.messageId) fragments.push({ kind: "flow", blockId: item.messageId, body, from: sliceStart, to: sliceEnd });
        else exact = false;
        // Raw metadata of a card is never transferable prose.
        if (!isCoEditableFlowRow(item, isRowStreaming)) return null;
        parts.push(body.slice(sliceStart, sliceEnd));
        slices.push({
          blockId: item.messageId ?? item.id,
          body,
          editable: isCoEditableFlowRow(item, isRowStreaming),
          hasAttachments,
          deleteAttachments,
          startOffset: sliceStart,
          endOffset: sliceEnd,
        });
      }
      const textOnly = !sel.singleRowAttachmentGrid && slices.every(slice => !slice.hasAttachments);
      if (projected || textOnly || slices.some(slice => !slice.editable)) {
        const writable = exact && textOnly && fragments.length > 0 && slices.every(slice => slice.editable);
        const document = { fragments, backwards: start === sel.focus };
        const cutMarkdown = projected ? parts.filter(Boolean).join("\n\n") : selectedText(document);
        return writable
          ? { kind: "range", cutMarkdown, document, insertText: replacement }
          : { kind: "copy", cutMarkdown };
      }
      return localCommand(slices, replacement);
    };

    // Touch handles and keyboard selection deliver native endpoints. Project
    // them through the very same sources as pointer drags, leaving ranges
    // entirely within a nested editor to that editor.
    const nativeRange = (allowCaret = false): CrossBlockSelectionState | null => {
      const selection = ownerDoc.getSelection();
      if (!selection?.anchorNode || !selection.focusNode || selection.rangeCount !== 1 || (!allowCaret && selection.isCollapsed)
        || !container.contains(selection.anchorNode) || !container.contains(selection.focusNode)) return null;
      const resolve = (node: Node, offset: number, side: "start" | "end"): CrossBlockEndpoint | null => {
        const el = node instanceof Element ? node : node.parentElement;
        if (!el || (isExcludedNode(el) && !isProjectedProse(el))) return null;
        const row = el.closest<HTMLElement>("[data-timeline-row-id]");
        if (!row || !el.closest(`[${MESSAGE_BODY_ATTRIBUTE}]`)) return null;
        const blockId = resolveRowMessageId(row);
        const rowIndex = rowIndexById.get(blockId);
        if (rowIndex === undefined) return null;
        const body = rows[rowIndex]!.body;
        if (projectsDocument(row)) {
          const projected = documentProjection(row).point(node, offset);
          return projected ? { blockId, rowIndex, body, projected, offset: projected.offset } : null;
        }
        return { blockId, rowIndex, ...resolveBoundaryOffsetInRow(row, body, node, offset, side) };
      };
      const range = selection.getRangeAt(0);
      const backwards = selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset;
      const anchor = resolve(selection.anchorNode, selection.anchorOffset, backwards ? "end" : "start");
      const focus = resolve(selection.focusNode, selection.focusOffset, backwards ? "start" : "end");
      if (!anchor || !focus || (!allowCaret && anchor.blockId === focus.blockId && anchor.projected?.placement === focus.projected?.placement)) return null;
      return { anchor, focus };
    };

    const buildPlanFromDomSelection = (replacement: string): RangeCommand | null => {
      const native = nativeRange();
      if (native) return buildPlanFromCrossState(native, replacement);
      const selection = ownerDoc.getSelection();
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
      if (touched.length === 0 || touched.some(entry => projectsDocument(entry.el))) return null;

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
        const attachmentCount = entry.item.attachments?.length ?? 0;
        const hasAttachments = attachmentCount > 0;
        const gridEl = entry.el.querySelector<HTMLElement>("[data-attachment-grid='true']");
        let gridTouched = false;
        if (gridEl) {
          try {
            gridTouched = range.intersectsNode(gridEl);
          } catch {
            gridTouched = false;
          }
        }
        const allInline = hasAttachments && !hasUnplacedAttachments(resolvedBody, attachmentCount);
        const deleteAttachments = hasAttachments && (
          allInline
          || (gridTouched && (resolvedBody.trim().length === 0 || (startOffset === 0 && endOffset >= resolvedBody.length)))
        );
        return {
          blockId: entry.blockId,
          body: resolvedBody,
          editable: isCoEditableFlowRow(entry.item, isRowStreaming),
          hasAttachments,
          deleteAttachments,
          startOffset,
          endOffset,
        };
      });
      // A native range outside identifiable prose endpoints must not
      // be promoted to a series of independent writes.
      if (slices.length > 1) return null;
      return localCommand(slices, replacement);
    };

    const resolveEndpointAtPoint = (clientX: number, clientY: number): CrossBlockEndpoint | null => {
      const hit = ownerDoc.elementFromPoint(clientX, clientY);
      if (!hit || (isExcludedNode(hit) && !isProjectedProse(hit))) return null;
      const rowEl = hit.closest<HTMLElement>("[data-timeline-row-id]");
      if (!rowEl || !container.contains(rowEl)) return null;
      const blockId = resolveRowMessageId(rowEl);
      const rowIndex = rowIndexById.get(blockId);
      if (rowIndex === undefined) return null;
      const item = rows[rowIndex];
      if (!item?.messageId) return null;
      const liveView = lookupLiveBlockEditorViewInside(rowEl);
      const body = liveView && !liveView.isDestroyed ? editableMarkdownOf(liveView.state.doc) : item.body;
      if (projectsDocument(rowEl)) {
        const projected = documentProjection(rowEl).at(clientX, clientY);
        return projected ? { blockId, rowIndex, body, offset: projected.offset, projected, clientX, clientY } : null;
      }
      const inAttachmentGrid = Boolean(hit.closest("[data-attachment-grid='true']"));
      if (inAttachmentGrid) {
        return {
          blockId: item.messageId,
          rowIndex,
          body,
          offset: body.length,
          inAttachmentGrid: true,
          clientX,
          clientY,
        };
      }
      const mediaEl = hit.closest<HTMLElement>("[data-attachment-src]");
      if (mediaEl && liveView && !liveView.isDestroyed && liveView.dom.contains(mediaEl)) {
        let mediaSpan: { start: number; end: number } | null = null;
        liveView.state.doc.descendants((node, pos) => {
          if (mediaSpan || node.type.name !== "image") return false;
          if (liveView.nodeDOM(pos) === mediaEl) {
            const mapped = markdownCursorOffsetsOf(liveView.state.doc, pos, pos + node.nodeSize, pos);
            mediaSpan = { start: mapped.selectionStart, end: mapped.selectionEnd };
            return false;
          }
          return true;
        });
        if (mediaSpan) {
          const rect = mediaEl.getBoundingClientRect();
          const { start: mStart, end: mEnd } = mediaSpan as { start: number; end: number };
          const offset = clientX < rect.left + rect.width / 2 ? mStart : mEnd;
          return {
            blockId: item.messageId,
            rowIndex,
            body,
            offset,
            mediaStartOffset: mStart,
            mediaEndOffset: mEnd,
            clientX,
            clientY,
          };
        }
      }
      const offset = resolveMarkdownOffsetAtCoords(rowEl, body, clientX, clientY);
      return { blockId: item.messageId, rowIndex, body, offset, clientX, clientY };
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || (event.target instanceof Element && event.target.closest("[data-document-range-toolbar]"))) return;
      if (dragAnchor || activeCross || highlightedFlowMedia.size > 0) {
        clearCrossSelection();
      }
      // Touch drags normally scroll. Use the browser's native selection handles.
      if (event.pointerType === "touch" || (event.target instanceof Node && !container.contains(event.target))) return;
      if (isMediaControlHit(event.target, event.clientY)) return;
      const ep = resolveEndpointAtPoint(event.clientX, event.clientY);
      if (ep) dragAnchor = ep;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!dragAnchor || (event.buttons & 1) === 0) return;
      const current = resolveEndpointAtPoint(event.clientX, event.clientY);
      if (!current) return;
      if (current.blockId === dragAnchor.blockId && current.projected?.placement === dragAnchor.projected?.placement) {
        const startX = dragAnchor.clientX ?? event.clientX;
        const startY = dragAnchor.clientY ?? event.clientY;
        const movedEnough = Math.hypot(event.clientX - startX, event.clientY - startY) > 6;
        const hitRow = ownerDoc.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-timeline-row-id]") ?? null;
        const liveView = hitRow ? lookupLiveBlockEditorViewInside(hitRow) : null;
        if (movedEnough && liveView && !liveView.isDestroyed) {
          const anchorHit = ownerDoc.elementFromPoint(startX, startY);
          const anchorOutsideEditor = !anchorHit || !liveView.dom.contains(anchorHit);
          if (
            anchorOutsideEditor
            && selectInlineMediaByDragSweep(liveView, {
              startX,
              startY,
              endX: event.clientX,
              endY: event.clientY,
            })
          ) {
            event.preventDefault();
            suppressFlowMediaClickAfterDrag();
            if (activeCross) {
              activeCross = null;
              clearCrossHighlight(highlightedFlowMedia);
            }
            return;
          }
        }
        const gridEl = hitRow?.querySelector<HTMLElement>("[data-attachment-grid='true']") ?? null;
        const sweepsUnderWordsGrid = Boolean(
          movedEnough
          && gridEl
          && Array.from(gridEl.querySelectorAll<HTMLElement>(".message-image-attachment, .message-video-attachment"))
            .some((el) => rectIntersectsDragSweep(el.getBoundingClientRect(), {
              startX,
              startY,
              endX: event.clientX,
              endY: event.clientY,
            })),
        );
        if (sweepsUnderWordsGrid) {
          event.preventDefault();
          suppressFlowMediaClickAfterDrag();
          if (ownerDoc.activeElement instanceof HTMLElement && container.contains(ownerDoc.activeElement)) {
            ownerDoc.activeElement.blur();
          }
          clearSelectionWithin(container);
          activeCross = { anchor: dragAnchor, focus: current, singleRowAttachmentGrid: true };
          paintSelection(activeCross);
          return;
        }
        if (activeCross) {
          activeCross = null;
          clearCrossHighlight(highlightedFlowMedia);
        }
        return;
      }
      event.preventDefault();
      suppressFlowMediaClickAfterDrag();
      if (ownerDoc.activeElement instanceof HTMLElement && container.contains(ownerDoc.activeElement)) {
        ownerDoc.activeElement.blur();
      }
      clearSelectionWithin(container);
      activeCross = { anchor: dragAnchor, focus: current };
      paintSelection(activeCross);
    };

    const offerComment = (selection: CrossBlockSelectionState, point?: { clientX?: number; clientY?: number }) => {
      const selected = buildPlanFromCrossState(selection, "");
      const range = selected?.kind === "range" ? directedRange(selected.document) : null;
      if (!range?.quote?.trim()) return false;
      onSelection({
        range, x: point?.clientX ?? 0, y: point?.clientY ?? 0,
        clear: () => {
          dismiss.current?.();
          clearSelectionWithin(container);
        },
      });
      return true;
    };

    const handleNativeSelection = () => {
      if (activeCross || dragAnchor) return;
      const selected = nativeRange();
      if (!selected || !offerComment(selected, selectionPoint(ownerDoc))) onSelection(null);
    };

    const handlePointerUp = () => {
      if (activeCross) {
        suppressFlowMediaClickAfterDrag();
        receiver.focus(activeCross.focus);
        offerComment(activeCross, activeCross.focus);
      }
      dragAnchor = null;
    };

    const handleClickCapture = (event: MouseEvent) => {
      if (!isFlowMediaDragClickSuppressed()) return;
      const target = event.target instanceof Element ? event.target : null;
      if (
        target
        && container.contains(target)
        && (activeCross || target.closest("[data-attachment-src], [data-attachment-grid='true'], .message-image-attachment, .message-video-attachment, .message-markdown-image"))
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const isEventInExcludedSurface = (target: EventTarget | null): boolean =>
      (target instanceof Node && target !== receiver.input && isExcludedNode(target))
      || (ownerDoc.activeElement !== receiver.input && isExcludedNode(ownerDoc.activeElement));

    const applySelectionEdit = async (plan: RangeCommand) => {
      if (plan.kind === "copy") return false;
      clearCrossSelection();
      clearSelectionWithin(container);
      if (plan.kind === "range") return onReplace(plan.document, plan.insertText);
      onApplyPlan(plan.plan);
      return true;
    };

    // A plain-text clipboard cannot carry a block's files. In particular a
    // grid drag must never cut its caption or recall a video as a side effect.
    const transferable = (plan: RangeCommand | null, cut: boolean): plan is RangeCommand =>
      Boolean(plan?.cutMarkdown && !activeCross?.singleRowAttachmentGrid && !(cut && plan.kind === "local" && plan.plan.ops.some(op =>
        op.kind === "recall" && rows[rowIndexById.get(op.blockId) ?? -1]?.attachments?.length)));

    // A CSS highlight has no native range. Some browsers deliver only the
    // shortcut. Use the clipboard during user activation and recheck the
    // selection after any permission prompt, before deleting anything.
    const copyCrossSelection = async (selection: CrossBlockSelectionState, cut: boolean, clipboard: Clipboard) => {
      const original = buildPlanFromCrossState(selection, "");
      if (!transferable(original, cut)) {
        reportClipboardResult(ownerDoc, "unsupported", selection.focus);
        return;
      }
      try {
        await clipboard.writeText(original.cutMarkdown);
      } catch {
        reportClipboardResult(ownerDoc, "failed", selection.focus);
        return;
      }
      const plan = cut && activeCross === selection && !isEventInExcludedSurface(null)
        ? buildPlanFromCrossState(selection, "") : null;
      // Preserve source identity through an asynchronous permission prompt.
      if (transferable(plan, cut) && original.kind === plan.kind && plan.cutMarkdown === original.cutMarkdown
        && (original.kind !== "range" || (plan.kind === "range" && sameDocumentSelection(original.document, plan.document)))
        && await applySelectionEdit(plan)) {
        reportClipboardResult(ownerDoc, "cut", selection.focus);
      } else {
        reportClipboardResult(ownerDoc, "copied", selection.focus);
      }
    };

    // A native editor owns movement inside its own text. Once the moving
    // end reaches its edge, extend into the adjacent visible paragraph with
    // the original anchor intact. Never place a caret inside a grapheme.
    const extendSelection = (forward: boolean) => {
      if (receiver.input.value || activeCross?.singleRowAttachmentGrid) return false;
      const selected = activeCross ?? nativeRange(true);
      if (!selected) return false;
      const { anchor, focus } = selected;
      const mounted = readMountedRows();
      const current = mounted.find(entry => entry.rowIndex === focus.rowIndex);
      if (!current || current.body !== focus.body || current.item.attachments?.length) return false;
      const projection = projectsDocument(current.el) ? documentProjection(current.el) : null;
      if (projection?.snapshot !== focus.projected?.snapshot) return false;
      const text = projection?.text ?? focus.body;
      const boundary = forward ? focus.offset === text.length : focus.offset === 0;
      if (!activeCross && !boundary) return false;
      const target = boundary
        ? mounted.find(entry => entry.rowIndex === focus.rowIndex + (forward ? 1 : -1))
        : current;
      if (!target || target.item.attachments?.length || !isCoEditableFlowRow(target.item, isRowStreaming)) return false;
      const projected = target === current ? projection : projectsDocument(target.el) ? documentProjection(target.el) : null;
      let offset = forward ? 0 : (projected?.text ?? target.body).length;
      if (!boundary) {
        const cluster = new Intl.Segmenter(undefined, { granularity: "grapheme" })
          .segment(text).containing(forward ? focus.offset : focus.offset - 1);
        if (!cluster) return false;
        offset = forward ? cluster.index + cluster.segment.length : cluster.index;
      }
      const point = projected?.edge(offset, forward);
      if (projected && !point) return false;
      const box = target.el.getBoundingClientRect();
      const next = {
        blockId: target.blockId, rowIndex: target.rowIndex, body: target.body, offset: point?.offset ?? offset,
        projected: point ?? undefined, clientX: box.left + box.width / 2, clientY: box.top,
      };
      const extended = { anchor, focus: next };
      if (!buildPlanFromCrossState(extended, "")) return false;
      activeCross = extended;
      clearSelectionWithin(container);
      paintSelection(extended);
      receiver.focus(next);
      if (!offerComment(extended, next)) onSelection(null);
      if (boundary) target.el.scrollIntoView({ block: "nearest" });
      return true;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.isTrusted || event.defaultPrevented || event.isComposing || event.key === "Process") return;
      if (isEventInExcludedSurface(event.target)) return;
      if (event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey
        && (event.key === "ArrowLeft" || event.key === "ArrowRight")
        && extendSelection(event.key === "ArrowRight")) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (activeCross && event.key === "Tab") {
        clearCrossSelection();
        return;
      }
      if (activeCross && event.key === "Escape") {
        event.preventDefault();
        clearCrossSelection();
        return;
      }
      if (activeCross && event.target === receiver.input
        && (receiver.input.value || (!event.metaKey && !event.ctrlKey && event.key.length === 1))) return;
      if (event.metaKey || event.ctrlKey || event.altKey) {
        if (!activeCross || !event.isTrusted || event.altKey || event.shiftKey || event.metaKey === event.ctrlKey) return;
        const key = event.key.toLowerCase();
        if (key !== "c" && key !== "x") return;
        const clipboard = ownerDoc.defaultView?.navigator.clipboard;
        if (!clipboard?.writeText) return; // Native copy/cut events still work without the async API.
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) void copyCrossSelection(activeCross, key === "x", clipboard);
        return;
      }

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
      if (!plan || plan.kind === "copy") return;

      event.preventDefault();
      event.stopPropagation();
      void applySelectionEdit(plan);
    };

    const handleClipboard = (event: ClipboardEvent) => {
      if (event.defaultPrevented || !event.isTrusted || isEventInExcludedSurface(event.target)) return;
      if (event.target === receiver.input && receiver.input.value) return;
      const cut = event.type === "cut";
      const selected = activeCross ?? nativeRange();
      if (!selected && !cut) return;
      const plan = selected ? buildPlanFromCrossState(selected, "") : buildPlanFromDomSelection("");
      if (!plan && !activeCross) return;
      const point = activeCross?.focus ?? selectionPoint(ownerDoc);
      if (!transferable(plan, cut)) {
        event.preventDefault();
        event.stopPropagation();
        reportClipboardResult(ownerDoc, "unsupported", point);
        return;
      }
      if (!writeSelectionClipboard(event, plan.cutMarkdown)) {
        reportClipboardResult(ownerDoc, "failed", point);
        return;
      }
      if (!cut) reportClipboardResult(ownerDoc, "copied", point);
      else void applySelectionEdit(plan).then(applied => reportClipboardResult(ownerDoc, applied ? "cut" : "copied", point));
    };

    const handlePaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || !event.isTrusted || activeCross || isEventInExcludedSurface(event.target)) return;
      const native = nativeRange();
      if (!native) return;
      event.preventDefault();
      event.stopPropagation();
      const text = event.clipboardData?.getData("text/plain");
      if (!text) return;
      const plan = buildPlanFromCrossState(native, text);
      if (plan?.kind === "range") void applySelectionEdit(plan);
    };

    // A live history update may remount the listeners without firing a
    // selectionchange when the selected DOM nodes themselves survived.
    if (!ownerDoc.getSelection()?.isCollapsed) handleNativeSelection();
    ownerDoc.addEventListener("selectionchange", handleNativeSelection);
    ownerDoc.addEventListener("paste", handlePaste, true);
    ownerDoc.addEventListener("pointerdown", handlePointerDown, true);
    ownerDoc.addEventListener("pointermove", handlePointerMove, true);
    ownerDoc.addEventListener("pointerup", handlePointerUp, true);
    ownerDoc.addEventListener("click", handleClickCapture, true);
    ownerDoc.addEventListener("keydown", handleKeyDown, true);
    ownerDoc.addEventListener("copy", handleClipboard, true);
    ownerDoc.addEventListener("cut", handleClipboard, true);
    return () => {
      if (dragAnchor || activeCross) gesture.current = { rows, dragAnchor, activeCross };
      dismiss.current = null;
      repaintSelection.current = null;
      receiver.dispose();
      activeCross = null; // Revoke any outstanding cut owned by this render.
      clearCrossHighlight(highlightedFlowMedia);
      ownerDoc.removeEventListener("selectionchange", handleNativeSelection);
      ownerDoc.removeEventListener("paste", handlePaste, true);
      ownerDoc.removeEventListener("pointerdown", handlePointerDown, true);
      ownerDoc.removeEventListener("pointermove", handlePointerMove, true);
      ownerDoc.removeEventListener("pointerup", handlePointerUp, true);
      ownerDoc.removeEventListener("click", handleClickCapture, true);
      ownerDoc.removeEventListener("keydown", handleKeyDown, true);
      ownerDoc.removeEventListener("copy", handleClipboard, true);
      ownerDoc.removeEventListener("cut", handleClipboard, true);
    };
  }, [containerRef, enabled, isRowStreaming, onApplyPlan, onReplace, onSelection, rows]);
}
