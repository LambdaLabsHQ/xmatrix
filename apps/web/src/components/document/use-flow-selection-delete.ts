"use client";

import {
  fsdIsBackwardsSelection,
  fsdIsTransferable,
  fsdPlanCrossSelection,
  fsdPlanKeyDown,
  fsdResolveRowMessageId,
  fsdRestoreGesturePlan,
  fsdRowCoversUnderWordsGrid,
  fsdShouldDeleteSliceAttachments,
} from "#mbt/component_engines";
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { clearSelectionWithin } from "@/lib/clear-selection-within";
import { lookupLiveBlockEditorView, lookupLiveBlockEditorViewInside, resolveLiveBlockMarkdownOffsetAtDom } from "@/components/dashboard/live-block-view-registry";
import {
  clipRangeToProseTextNodes,
  restingMarkdownPoint,
  restingProseHighlightRanges,
} from "@/components/dashboard/resting-markdown-point";
import { resolveMarkdownCaretOffsetInSlice } from "@/components/dashboard/live-block-dom-helpers";
import { editableMarkdownOf, markdownCursorOffsetsOf, proseMirrorPosOfMarkdownOffset } from "@/components/dashboard/live-block-editor-helpers";
import { MESSAGE_BODY_ATTRIBUTE } from "@/components/dashboard/selection-discussion";
import { hasUnplacedAttachments, mediaEdge, removedInlineAttachments, unplacedAttachments } from "@/components/dashboard/inline-attachments";
import type { TimelineItem } from "@/components/dashboard/workspace-shell-message-model";
import { reportClipboardResult, selectionPoint, writeSelectionClipboard } from "./selection-clipboard";
import { documentProjection, projectsDocument, isProjectedProse, type ProjectionPoint } from "./document-projection";
import { commentAnchor, selectedText, sameDocumentSelection, type DocumentFragmentRange, type DocumentSelection } from "./document-range";
import type { DirectedDocumentRange } from "@xmatrix/protocol";
import { rangeInput } from "./document-range-input";
import { FOREIGN_EDITOR_UI_SELECTOR } from "./editor-foreign-ui";
import { isCoEditableFlowRow } from "./document-flow-continuity";
import {
  FLOW_MEDIA_SELECTED_CLASSES, isFlowMediaDragClickSuppressed, isMediaControlHit,
  rectIntersectsDragSweep, selectInlineMediaByDragSweep, suppressFlowMediaClickAfterDrag,
} from "./flow-media-selection";
import { planFlowSelectionDelete, type FlowSelectionDeletePlan, type SelectedFlowBlockSlice } from "./flow-selection-delete-plan";

const EXCLUDED_SELECTION_CONTAINER_SELECTOR = `input, textarea, select, [role='dialog'], [role='alertdialog'], ${FOREIGN_EDITOR_UI_SELECTOR}`;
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
  | { readonly kind: "range"; readonly includesMedia: boolean; readonly document: DocumentSelection; readonly insertText: string; readonly cutMarkdown: string }
  | { readonly kind: "copy"; readonly cutMarkdown: string }
  | { readonly kind: "local"; readonly plan: FlowSelectionDeletePlan; readonly cutMarkdown: string };

export interface RangeComment {
  readonly range: DirectedDocumentRange;
  readonly sources?: DocumentSelection;
  readonly x: number;
  readonly toolbarTop: number;
  readonly clear: () => void;
}

interface FlowGesture {
  readonly rows: readonly TimelineItem[];
  readonly dragAnchor: CrossBlockEndpoint | null;
  readonly activeCross: CrossBlockSelectionState | null;
}

function restoreGesture(previous: FlowGesture | null, rows: readonly TimelineItem[], indices: ReadonlyMap<string, number>) {
  const anchor = previous?.activeCross?.anchor ?? previous?.dragAnchor;
  const newIndex = anchor ? indices.get(anchor.blockId) : undefined;
  const focus = previous?.activeCross?.focus ?? anchor;
  let allSame = false;
  if (previous && anchor && focus && newIndex !== undefined) {
    const shift = newIndex - anchor.rowIndex;
    allSame = true;
    for (let i = Math.min(anchor.rowIndex, focus.rowIndex); i <= Math.max(anchor.rowIndex, focus.rowIndex); i += 1) {
      if (rows[i + shift] !== previous.rows[i]) { allSame = false; break; }
    }
  }
  const plan = JSON.parse(fsdRestoreGesturePlan(JSON.stringify({
    hasAnchor: Boolean(previous && anchor), hasNewIndex: newIndex !== undefined,
    anchorRowIndex: anchor?.rowIndex ?? 0, focusRowIndex: focus?.rowIndex ?? 0,
    newAnchorIndex: newIndex ?? 0, allSpanRowsIdentical: allSame,
  }))) as { restored: boolean; nextAnchorRowIndex?: number; nextFocusRowIndex?: number };
  if (!plan.restored || !previous || !anchor || !focus) return null;
  const nextAnchor = { ...anchor, rowIndex: plan.nextAnchorRowIndex! };
  return {
    dragAnchor: previous.dragAnchor ? nextAnchor : null,
    activeCross: previous.activeCross
      ? { anchor: nextAnchor, focus: { ...focus, rowIndex: plan.nextFocusRowIndex! }, ...(previous.activeCross.singleRowAttachmentGrid ? { singleRowAttachmentGrid: true } : {}) }
      : null,
  };
}

function isExcludedNode(node: Node | null): boolean {
  if (!node) return false;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  return Boolean(el?.closest(EXCLUDED_SELECTION_CONTAINER_SELECTOR));
}

function resolveRowMessageId(el: HTMLElement): string {
  const bodyAttr = el.querySelector<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`)?.getAttribute(MESSAGE_BODY_ATTRIBUTE) ?? "";
  return fsdResolveRowMessageId(bodyAttr, el.dataset.timelineRowId ?? "");
}

function resolveFallbackOffsetInBody(bodyHost: HTMLElement, markdown: string, node: Node, offset: number): number {
  try {
    const beforeRange = bodyHost.ownerDocument.createRange();
    beforeRange.selectNodeContents(bodyHost);
    beforeRange.setEnd(node, offset);
    const afterRange = bodyHost.ownerDocument.createRange();
    afterRange.selectNodeContents(bodyHost);
    afterRange.setStart(node, offset);
    const beforeText = clipRangeToProseTextNodes(bodyHost, beforeRange).map((r) => r.toString()).join("");
    const afterText = clipRangeToProseTextNodes(bodyHost, afterRange).map((r) => r.toString()).join("");
    return resolveMarkdownCaretOffsetInSlice(markdown, 0, markdown.length, beforeText, afterText);
  } catch { return 0; }
}

function resolveBoundaryOffsetInRow(rowEl: HTMLElement, body: string, boundaryNode: Node, boundaryOffset: number, side: "start" | "end") {
  const view = lookupLiveBlockEditorViewInside(rowEl);
  if (view && view.dom.contains(boundaryNode)) {
    const resolved = resolveLiveBlockMarkdownOffsetAtDom(view, boundaryNode, boundaryOffset, side === "start" ? 1 : -1);
    if (resolved) return { body: resolved.markdown, offset: resolved.offset };
  }
  const bodyHost = rowEl.querySelector<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`) ?? rowEl;
  if (bodyHost.contains(boundaryNode)) return { body, offset: resolveFallbackOffsetInBody(bodyHost, body, boundaryNode, boundaryOffset) };
  return { body, offset: side === "start" ? 0 : body.length };
}

function resolveMarkdownOffsetAtCoords(rowEl: HTMLElement, body: string, clientX: number, clientY: number): number {
  const view = lookupLiveBlockEditorViewInside(rowEl);
  if (view) {
    try {
      const found = view.posAtCoords({ left: clientX, top: clientY });
      if (found) {
        const clamped = Math.max(0, Math.min(found.pos, view.state.doc.content.size));
        return markdownCursorOffsetsOf(view.state.doc, clamped, clamped, clamped).caretOffset;
      }
    } catch {}
    const rect = view.dom.getBoundingClientRect();
    return clientY < rect.top + rect.height / 2 ? 0 : editableMarkdownOf(view.state.doc).length;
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
      if (pos?.offsetNode) { hitNode = pos.offsetNode; hitOffset = pos.offset; }
    } else if (typeof doc.caretRangeFromPoint === "function") {
      const range = doc.caretRangeFromPoint(clientX, clientY);
      if (range?.startContainer) { hitNode = range.startContainer; hitOffset = range.startOffset; }
    }
  } catch {}
  if (hitNode && bodyHost.contains(hitNode)) return resolveFallbackOffsetInBody(bodyHost, body, hitNode, hitOffset);
  const rect = bodyHost.getBoundingClientRect();
  return clientY < rect.top + rect.height / 2 ? 0 : body.length;
}

function clearFlowMediaHighlights(highlightedFlowMedia: Set<HTMLElement>): void {
  for (const el of highlightedFlowMedia) { delete el.dataset.flowMediaSelected; el.classList.remove(...FLOW_MEDIA_SELECTED_CLASSES); }
  highlightedFlowMedia.clear();
}

function markFlowMediaHighlight(highlightedFlowMedia: Set<HTMLElement>, el: HTMLElement): void {
  el.dataset.flowMediaSelected = "true";
  el.classList.add(...FLOW_MEDIA_SELECTED_CLASSES);
  highlightedFlowMedia.add(el);
}

function clearCrossHighlight(highlightedFlowMedia: Set<HTMLElement>): void {
  clearFlowMediaHighlights(highlightedFlowMedia);
  if (typeof CSS !== "undefined" && "highlights" in CSS) (CSS as unknown as { highlights: Map<string, unknown> }).highlights.delete(CROSS_SELECT_HIGHLIGHT_NAME);
}

function paintCrossHighlight(
  container: HTMLElement,
  mounted: readonly { readonly el: HTMLElement; readonly rowIndex: number; readonly body: string }[],
  start: CrossBlockEndpoint,
  end: CrossBlockEndpoint,
  highlightedFlowMedia: Set<HTMLElement>,
  singleRowAttachmentGrid = false,
): readonly Range[] {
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
      const pmFrom = proseMirrorPosOfMarkdownOffset(view.state.doc, i === start.rowIndex ? startOff : 0, md);
      const pmTo = proseMirrorPosOfMarkdownOffset(view.state.doc, i === end.rowIndex ? endOff : md.length, md);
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
          const boundary = doc.createRange();
          boundary.setStart(domStart.node, domStart.offset);
          boundary.setEnd(domEnd.node, domEnd.offset);
          ranges.push(...clipRangeToProseTextNodes(view.dom, boundary));
        } catch {}
      }
    } else if (!singleRowAttachmentGrid) {
      const bodyHost = entry.el.querySelector<HTMLElement>(`[${MESSAGE_BODY_ATTRIBUTE}]`) ?? entry.el;
      const rowBody = i === start.rowIndex ? start.body : i === end.rowIndex ? end.body : entry.body;
      const fromOff = i === start.rowIndex ? startOff : 0;
      const toOff = i === end.rowIndex ? endOff : rowBody.length;
      try {
        ranges.push(...restingProseHighlightRanges(bodyHost, rowBody, fromOff, toOff));
        const mediaNodes = bodyHost.querySelectorAll<HTMLElement>(".message-image-attachment, .message-video-attachment, .message-markdown-image");
        if (mediaNodes.length > 0 && toOff > fromOff) {
          const spanRange = doc.createRange();
          spanRange.selectNodeContents(bodyHost);
          if (fromOff > 0) { const f = restingMarkdownPoint(bodyHost, rowBody, fromOff, "start"); if (f) spanRange.setStart(f.node, f.offset); }
          if (toOff < rowBody.length) { const t = restingMarkdownPoint(bodyHost, rowBody, toOff, "end"); if (t) spanRange.setEnd(t.node, t.offset); }
          for (const media of mediaNodes) {
            if (spanRange.intersectsNode(media)) markFlowMediaHighlight(highlightedFlowMedia, media);
          }
        }
      } catch {}
    }
    if (fsdRowCoversUnderWordsGrid(i, start.rowIndex, end.rowIndex, start.offset, start.body.length, Boolean(start.inAttachmentGrid), Boolean(end.inAttachmentGrid), singleRowAttachmentGrid)) {
      for (const media of entry.el.querySelectorAll<HTMLElement>("[data-attachment-grid='true'] .message-image-attachment, [data-attachment-grid='true'] .message-video-attachment")) {
        markFlowMediaHighlight(highlightedFlowMedia, media);
      }
    }
  }
  if (typeof CSS === "undefined" || !("highlights" in CSS) || typeof Highlight === "undefined") return ranges;
  const registry = (CSS as unknown as { highlights: Map<string, unknown> }).highlights;
  if (ranges.length > 0) registry.set(CROSS_SELECT_HIGHLIGHT_NAME, new Highlight(...ranges));
  else registry.delete(CROSS_SELECT_HIGHLIGHT_NAME);
  return ranges;
}

export function useFlowSelectionDelete({
  containerRef, enabled, openingTailMounted, rows, isRowStreaming, onApplyPlan, onReplace, onSelection,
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

  useLayoutEffect(() => { if (!openingTailMounted) repaintSelection.current?.(); }, [openingTailMounted]);

  useEffect(() => {
    const previous = gesture.current;
    gesture.current = null;
    if (!enabled) { onSelection(null); return; }
    const container = containerRef.current;
    if (!container) return;

    const ownerDoc = container.ownerDocument;
    const receiver = rangeInput(ownerDoc, (text) => {
      if (!activeCross || ownerDoc.activeElement !== receiver.input) return;
      const plan = buildPlanFromCrossState(activeCross, text);
      if (plan && plan.kind !== "copy") void applySelectionEdit(plan);
    });
    const highlightedFlowMedia = new Set<HTMLElement>();
    const rowIndexById = new Map<string, number>();
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i]!;
      if (row.messageId) rowIndexById.set(row.messageId, i);
      rowIndexById.set(row.id, i);
    }

    const restored = restoreGesture(previous, rows, rowIndexById);
    if (!restored) onSelection(null);
    let dragAnchor: CrossBlockEndpoint | null = restored?.dragAnchor ?? null;
    let activeCross: CrossBlockSelectionState | null = restored?.activeCross ?? null;

    const readMountedRows = () => {
      const out: { readonly el: HTMLElement; readonly rowIndex: number; readonly blockId: string; readonly item: TimelineItem; readonly body: string }[] = [];
      for (const el of Array.from(container.querySelectorAll<HTMLElement>("[data-timeline-row-id]"))) {
        const rowIndex = rowIndexById.get(resolveRowMessageId(el));
        const item = rowIndex !== undefined ? rows[rowIndex] : undefined;
        if (rowIndex === undefined || !item?.messageId) continue;
        const liveView = lookupLiveBlockEditorViewInside(el);
        const body = liveView && !liveView.isDestroyed ? editableMarkdownOf(liveView.state.doc) : item.body;
        out.push({ el, rowIndex, blockId: item.messageId, item, body });
      }
      return out;
    };

    let painted: readonly Range[] = [];
    const clearPaint = () => {
      painted = [];
      activeCross = null;
      clearCrossHighlight(highlightedFlowMedia);
    };
    const clearCrossSelection = () => { dragAnchor = null; clearPaint(); receiver.dispose(); onSelection(null); };
    dismiss.current = clearCrossSelection;

    const orderedEndpointsOf = (sel: CrossBlockSelectionState) =>
      fsdIsBackwardsSelection(sel.anchor.rowIndex, sel.anchor.offset, sel.focus.rowIndex, sel.focus.offset)
        ? { start: sel.focus, end: sel.anchor }
        : { start: sel.anchor, end: sel.focus };

    const paintSelection = (sel: CrossBlockSelectionState) => {
      const { start, end } = orderedEndpointsOf(sel);
      painted = paintCrossHighlight(container, readMountedRows(), start, end, highlightedFlowMedia, Boolean(sel.singleRowAttachmentGrid));
    };
    repaintSelection.current = () => { if (activeCross) paintSelection(activeCross); };
    repaintSelection.current();
    if (activeCross && !dragAnchor) receiver.focus(activeCross.focus);

    const buildPlanFromCrossState = (sel: CrossBlockSelectionState, replacement: string): RangeCommand | null => {
      const { start, end } = orderedEndpointsOf(sel);
      const startOff = start.mediaStartOffset ?? start.offset;
      const endOff = end.mediaEndOffset ?? end.offset;
      const mounted = new Map(readMountedRows().map((entry) => [entry.rowIndex, entry]));
      const projectedFragsByRow = new Map<number, DocumentFragmentRange[]>();
      const rowBodies = new Map<number, string>();
      const rowInputs: Record<string, unknown>[] = [];
      for (let i = start.rowIndex; i <= end.rowIndex; i += 1) {
        const item = rows[i]!;
        const boundary = i === start.rowIndex ? start : i === end.rowIndex ? end : null;
        const entry = mounted.get(i);
        const body = entry?.body ?? boundary?.body ?? item.body;
        rowBodies.set(i, body);
        const coEditable = isCoEditableFlowRow(item, isRowStreaming);
        if (entry && projectsDocument(entry.el)) {
          const proj = documentProjection(entry.el);
          const from = i === start.rowIndex ? startOff : 0;
          const to = i === end.rowIndex ? endOff : proj.text.length;
          const pFrags = proj.fragments(entry.blockId, body, from, to);
          if (pFrags) projectedFragsByRow.set(i, pFrags);
          rowInputs.push({
            rowIndex: i, boundaryBodyMismatch: Boolean(boundary && body !== boundary.body), isProjected: true,
            snapshotMismatch: (i === start.rowIndex && start.projected?.snapshot !== proj.snapshot) || (i === end.rowIndex && end.projected?.snapshot !== proj.snapshot),
            hasProjectedFragments: Boolean(pFrags), coEditable, hasAttachments: Boolean(item.attachments?.length), projectedSlice: proj.text.slice(from, to),
          });
          continue;
        }
        const sliceStart = i === start.rowIndex ? startOff : 0;
        const sliceEnd = i === end.rowIndex ? endOff : body.length;
        const files = item.attachments ?? [];
        rowInputs.push({
          rowIndex: i, boundaryBodyMismatch: Boolean(boundary && body !== boundary.body), isProjected: false,
          staleProjectedOrPage: Boolean(boundary?.projected || (!entry && body.includes("page:"))),
          coEditable, messageId: item.messageId ?? "", body,
          unplacedCount: unplacedAttachments(body, files).length,
          removedInlineCount: removedInlineAttachments(body, files, sliceStart, sliceEnd).length,
          mediaEdgeMismatch: mediaEdge(body, sliceStart, false) !== sliceStart || mediaEdge(body, sliceEnd, true) !== sliceEnd,
        });
      }
      const plan = JSON.parse(fsdPlanCrossSelection(JSON.stringify({
        startRow: start.rowIndex, endRow: end.rowIndex, startOff, endOff,
        startInGrid: Boolean(start.inAttachmentGrid), endInGrid: Boolean(end.inAttachmentGrid),
        startBodyLen: start.body.length, singleRowAttachmentGrid: Boolean(sel.singleRowAttachmentGrid), rows: rowInputs,
      }))) as { kind: "null" | "range" | "copy"; projected: boolean; joinedParts: string; includesMedia: boolean; rowPlans: Array<{ kind: "projected" | "flow"; rowIndex: number; includeFragments?: boolean; from?: number; to?: number; coversGrid?: boolean }> };
      if (plan.kind === "null") return null;
      const fragments: DocumentFragmentRange[] = [];
      for (const rp of plan.rowPlans) {
        if (rp.kind === "projected") {
          if (rp.includeFragments) fragments.push(...(projectedFragsByRow.get(rp.rowIndex) ?? []));
        } else {
          const item = rows[rp.rowIndex]!;
          const body = rowBodies.get(rp.rowIndex)!;
          const files = item.attachments ?? [];
          const removeIds = [
            ...removedInlineAttachments(body, files, rp.from!, rp.to!),
            ...(rp.coversGrid ? unplacedAttachments(body, files).map((f) => f.id) : []),
          ];
          fragments.push({ kind: "flow", blockId: item.messageId!, body, from: rp.from!, to: rp.to!, ...(removeIds.length ? { removeAttachmentIds: removeIds } : {}) });
        }
      }
      const document = { fragments, backwards: start === sel.focus };
      const cutMarkdown = plan.projected ? plan.joinedParts : selectedText(document);
      return plan.kind === "range" && fragments.length > 0
        ? { kind: "range", cutMarkdown, includesMedia: plan.includesMedia, document, insertText: replacement }
        : { kind: "copy", cutMarkdown };
    };

    const nativeRange = (allowCaret = false): CrossBlockSelectionState | null => {
      const sel = ownerDoc.getSelection();
      if (!sel?.anchorNode || !sel.focusNode || sel.rangeCount !== 1 || (!allowCaret && sel.isCollapsed) || !container.contains(sel.anchorNode) || !container.contains(sel.focusNode)) return null;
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
      const range = sel.getRangeAt(0);
      const backwards = sel.anchorNode === range.endContainer && sel.anchorOffset === range.endOffset;
      const anchor = resolve(sel.anchorNode, sel.anchorOffset, backwards ? "end" : "start");
      const focus = resolve(sel.focusNode, sel.focusOffset, backwards ? "start" : "end");
      if (!anchor || !focus || (!allowCaret && anchor.blockId === focus.blockId && anchor.projected?.placement === focus.projected?.placement)) return null;
      return { anchor, focus };
    };

    const buildPlanFromDomSelection = (replacement: string): RangeCommand | null => {
      const native = nativeRange();
      if (native) return buildPlanFromCrossState(native, replacement);
      const sel = ownerDoc.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
      const range = sel.getRangeAt(0);
      if (isExcludedNode(range.startContainer) || isExcludedNode(range.endContainer) || !container.contains(range.commonAncestorContainer)) return null;
      const startPm = lookupLiveBlockEditorView(range.startContainer);
      const endPm = lookupLiveBlockEditorView(range.endContainer);
      if (startPm && endPm && startPm.dom === endPm.dom && ownerDoc.activeElement && (ownerDoc.activeElement === startPm.dom || startPm.dom.contains(ownerDoc.activeElement))) return null;
      const touched = readMountedRows().filter((e) => { try { return range.intersectsNode(e.el); } catch { return false; } });
      if (touched.length !== 1 || projectsDocument(touched[0]!.el)) return null;
      const entry = touched[0]!;
      const start = resolveBoundaryOffsetInRow(entry.el, entry.body, range.startContainer, range.startOffset, "start");
      const end = resolveBoundaryOffsetInRow(entry.el, start.body, range.endContainer, range.endOffset, "end");
      const hasAttachments = (entry.item.attachments?.length ?? 0) > 0;
      const gridEl = entry.el.querySelector<HTMLElement>("[data-attachment-grid='true']");
      let gridTouched = false;
      if (gridEl) { try { gridTouched = range.intersectsNode(gridEl); } catch {} }
      const slice: SelectedFlowBlockSlice = {
        blockId: entry.blockId, body: end.body, editable: isCoEditableFlowRow(entry.item, isRowStreaming), hasAttachments,
        deleteAttachments: fsdShouldDeleteSliceAttachments(hasAttachments, !hasUnplacedAttachments(end.body, entry.item.attachments ?? []), gridTouched, end.body.trim().length === 0, start.offset, end.offset, end.body.length),
        startOffset: start.offset, endOffset: end.offset,
      };
      const plan = planFlowSelectionDelete([slice], replacement);
      return plan ? { kind: "local", plan, cutMarkdown: plan.cutMarkdown } : null;
    };

    const resolveEndpointAtPoint = (clientX: number, clientY: number): CrossBlockEndpoint | null => {
      const hit = ownerDoc.elementFromPoint(clientX, clientY);
      if (!hit || (isExcludedNode(hit) && !isProjectedProse(hit))) return null;
      const rowEl = hit.closest<HTMLElement>("[data-timeline-row-id]");
      if (!rowEl || !container.contains(rowEl)) return null;
      const rowIndex = rowIndexById.get(resolveRowMessageId(rowEl));
      const item = rowIndex !== undefined ? rows[rowIndex] : undefined;
      if (rowIndex === undefined || !item?.messageId) return null;
      const liveView = lookupLiveBlockEditorViewInside(rowEl);
      const body = liveView && !liveView.isDestroyed ? editableMarkdownOf(liveView.state.doc) : item.body;
      if (projectsDocument(rowEl)) {
        const projected = documentProjection(rowEl).at(clientX, clientY);
        return projected ? { blockId: item.messageId, rowIndex, body, offset: projected.offset, projected, clientX, clientY } : null;
      }
      if (hit.closest("[data-attachment-grid='true']")) return { blockId: item.messageId, rowIndex, body, offset: body.length, inAttachmentGrid: true, clientX, clientY };
      const mediaEl = hit.closest<HTMLElement>("[data-attachment-src]");
      if (mediaEl && liveView && !liveView.isDestroyed && liveView.dom.contains(mediaEl)) {
        let span: { start: number; end: number } | null = null;
        liveView.state.doc.descendants((node, pos) => {
          if (span || node.type.name !== "image") return false;
          if (liveView.nodeDOM(pos) === mediaEl) {
            const m = markdownCursorOffsetsOf(liveView.state.doc, pos, pos + node.nodeSize, pos);
            span = { start: m.selectionStart, end: m.selectionEnd };
            return false;
          }
          return true;
        });
        if (span) {
          const rect = mediaEl.getBoundingClientRect();
          const { start: mStart, end: mEnd } = span as { start: number; end: number };
          return { blockId: item.messageId, rowIndex, body, offset: clientX < rect.left + rect.width / 2 ? mStart : mEnd, mediaStartOffset: mStart, mediaEndOffset: mEnd, clientX, clientY };
        }
      }
      return { blockId: item.messageId, rowIndex, body, offset: resolveMarkdownOffsetAtCoords(rowEl, body, clientX, clientY), clientX, clientY };
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0 || (event.target instanceof Element && event.target.closest("[data-document-range-toolbar]"))) return;
      if (dragAnchor || activeCross || highlightedFlowMedia.size > 0) clearCrossSelection();
      if (event.pointerType === "touch" || (event.target instanceof Node && !container.contains(event.target)) || isMediaControlHit(event.target, event.clientY)) return;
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
        const moved = Math.hypot(event.clientX - startX, event.clientY - startY) > 6;
        const hitRow = ownerDoc.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-timeline-row-id]") ?? null;
        const liveView = hitRow ? lookupLiveBlockEditorViewInside(hitRow) : null;
        const anchorHit = moved ? ownerDoc.elementFromPoint(startX, startY) : null;
        if (moved && liveView && !liveView.isDestroyed && (!anchorHit || !liveView.dom.contains(anchorHit)) && selectInlineMediaByDragSweep(liveView, { startX, startY, endX: event.clientX, endY: event.clientY })) {
          event.preventDefault(); suppressFlowMediaClickAfterDrag();
          if (activeCross) clearPaint();
          return;
        }
        const sweepsGrid = Boolean(moved && Array.from(hitRow?.querySelectorAll<HTMLElement>("[data-attachment-grid='true'] .message-image-attachment, [data-attachment-grid='true'] .message-video-attachment") ?? [])
          .some((el) => rectIntersectsDragSweep(el.getBoundingClientRect(), { startX, startY, endX: event.clientX, endY: event.clientY })));
        if (sweepsGrid) {
          event.preventDefault(); suppressFlowMediaClickAfterDrag();
          if (ownerDoc.activeElement instanceof HTMLElement && container.contains(ownerDoc.activeElement)) ownerDoc.activeElement.blur();
          clearSelectionWithin(container);
          activeCross = { anchor: dragAnchor, focus: current, singleRowAttachmentGrid: true };
          paintSelection(activeCross);
          return;
        }
        if (activeCross) clearPaint();
        return;
      }
      event.preventDefault(); suppressFlowMediaClickAfterDrag();
      if (ownerDoc.activeElement instanceof HTMLElement && container.contains(ownerDoc.activeElement)) ownerDoc.activeElement.blur();
      clearSelectionWithin(container);
      activeCross = { anchor: dragAnchor, focus: current };
      paintSelection(activeCross);
    };

    const offerComment = (sel: CrossBlockSelectionState) => {
      const selected = buildPlanFromCrossState(sel, "");
      if (selected?.kind !== "range") return false;
      const range = commentAnchor(selected.document);
      if (!range?.quote?.trim()) return false;
      // Measure only the two ends when opening the toolbar, never during a drag.
      const selection = activeCross ? null : ownerDoc.getSelection();
      const native = selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect() : undefined;
      const first = native ?? painted[0]?.getBoundingClientRect();
      const last = native ?? painted.at(-1)?.getBoundingClientRect();
      const { start, end } = orderedEndpointsOf(sel);
      const gap = 8;
      const toolbarHeight = 36;
      const above = (first?.top ?? start.clientY ?? 0) - gap - toolbarHeight;
      const below = (last?.bottom ?? end.clientY ?? 0) + gap;
      const viewportHeight = ownerDoc.defaultView?.innerHeight ?? 0;
      const fitsBelow = below + toolbarHeight + gap <= viewportHeight;
      const fitsAbove = above >= gap;
      const useBelow = fitsBelow && (end === sel.focus || !fitsAbove);
      // Dock at the viewport edge when the selection fills the screen.
      const dock = !fitsAbove && !fitsBelow;
      onSelection({
        ...(selected.document.fragments.some((p) => p.kind === "page") ? { sources: selected.document } : {}),
        range,
        x: dock ? (ownerDoc.defaultView?.innerWidth ?? 0) : sel.focus.clientX ?? native?.right ?? 0,
        toolbarTop: useBelow ? below : Math.max(gap, above),
        clear: () => { dismiss.current?.(); clearSelectionWithin(container); },
      });
      return true;
    };

    const handleNativeSelection = () => {
      if (activeCross || dragAnchor) return;
      const selected = nativeRange();
      if (!selected || !offerComment(selected)) onSelection(null);
    };

    const handlePointerUp = () => {
      if (activeCross) { suppressFlowMediaClickAfterDrag(); receiver.focus(activeCross.focus); offerComment(activeCross); }
      dragAnchor = null;
    };

    const handleClickCapture = (event: MouseEvent) => {
      if (!isFlowMediaDragClickSuppressed()) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target && container.contains(target) && (activeCross || target.closest("[data-attachment-src], [data-attachment-grid='true'], .message-image-attachment, .message-video-attachment, .message-markdown-image"))) {
        event.preventDefault(); event.stopPropagation();
      }
    };

    const isEventInExcludedSurface = (target: EventTarget | null) =>
      (target instanceof Node && target !== receiver.input && isExcludedNode(target)) || (ownerDoc.activeElement !== receiver.input && isExcludedNode(ownerDoc.activeElement));

    const applySelectionEdit = async (plan: RangeCommand) => {
      if (plan.kind === "copy") return false;
      clearCrossSelection(); clearSelectionWithin(container);
      if (plan.kind === "range") return onReplace(plan.document, plan.insertText);
      onApplyPlan(plan.plan);
      return true;
    };

    const transferable = (plan: RangeCommand | null, cut: boolean): plan is RangeCommand => fsdIsTransferable(
      Boolean(plan?.cutMarkdown), Boolean(activeCross?.singleRowAttachmentGrid), cut,
      plan?.kind === "range", plan?.kind === "range" ? plan.includesMedia : false,
      plan?.kind === "local" ? plan.plan.ops.some((op) => op.kind === "recall" && Boolean(rows[rowIndexById.get(op.blockId) ?? -1]?.attachments?.length)) : false,
    );

    const copyCrossSelection = async (sel: CrossBlockSelectionState, cut: boolean, clipboard: Clipboard) => {
      const original = buildPlanFromCrossState(sel, "");
      if (!transferable(original, cut)) return reportClipboardResult(ownerDoc, "unsupported", sel.focus);
      try { await clipboard.writeText(original.cutMarkdown); } catch { return reportClipboardResult(ownerDoc, "failed", sel.focus); }
      const plan = cut && activeCross === sel && !isEventInExcludedSurface(null) ? buildPlanFromCrossState(sel, "") : null;
      if (transferable(plan, cut) && original.kind === plan.kind && plan.cutMarkdown === original.cutMarkdown
        && (original.kind !== "range" || (plan.kind === "range" && sameDocumentSelection(original.document, plan.document)))
        && await applySelectionEdit(plan)) reportClipboardResult(ownerDoc, "cut", sel.focus);
      else reportClipboardResult(ownerDoc, "copied", sel.focus);
    };

    const extendSelection = (forward: boolean) => {
      if (receiver.input.value || activeCross?.singleRowAttachmentGrid) return false;
      const selected = activeCross ?? nativeRange(true);
      if (!selected) return false;
      const { anchor, focus } = selected;
      const mounted = readMountedRows();
      const current = mounted.find((e) => e.rowIndex === focus.rowIndex);
      if (!current || current.body !== focus.body) return false;
      const projection = projectsDocument(current.el) ? documentProjection(current.el) : null;
      if (projection?.snapshot !== focus.projected?.snapshot) return false;
      const text = projection?.text ?? focus.body;
      const boundary = forward ? focus.offset === text.length : focus.offset === 0;
      if (!activeCross && !boundary) return false;
      const target = boundary ? mounted.find((e) => e.rowIndex === focus.rowIndex + (forward ? 1 : -1)) : current;
      if (!target || !isCoEditableFlowRow(target.item, isRowStreaming)) return false;
      const projected = target === current ? projection : projectsDocument(target.el) ? documentProjection(target.el) : null;
      let offset = forward ? 0 : (projected?.text ?? target.body).length;
      if (!boundary) {
        const cluster = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text).containing(forward ? focus.offset : focus.offset - 1);
        if (!cluster) return false;
        offset = forward ? cluster.index + cluster.segment.length : cluster.index;
        if (!projected) offset = mediaEdge(text, offset, forward);
      }
      const point = projected?.edge(offset, forward);
      if (projected && !point) return false;
      const box = target.el.getBoundingClientRect();
      const next: CrossBlockEndpoint = { blockId: target.blockId, rowIndex: target.rowIndex, body: target.body, offset: point?.offset ?? offset, projected: point ?? undefined, clientX: box.left + box.width / 2, clientY: box.top };
      const extended = { anchor, focus: next };
      if (!buildPlanFromCrossState(extended, "")) return false;
      activeCross = extended; clearSelectionWithin(container); paintSelection(extended); receiver.focus(next);
      if (!offerComment(extended)) onSelection(null);
      if (boundary) target.el.scrollIntoView({ block: "nearest" });
      return true;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const clipboard = ownerDoc.defaultView?.navigator.clipboard;
      const plan = JSON.parse(fsdPlanKeyDown(JSON.stringify({
        isTrusted: event.isTrusted, defaultPrevented: event.defaultPrevented, isComposing: event.isComposing,
        key: event.key, excluded: isEventInExcludedSurface(event.target), shiftKey: event.shiftKey,
        altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey, hasActiveCross: Boolean(activeCross),
        isReceiverTarget: event.target === receiver.input, receiverHasValue: Boolean(receiver.input.value),
        hasClipboard: Boolean(clipboard?.writeText), repeat: event.repeat,
      }))) as { action: "ignore" | "extend" | "clear" | "clipboard" | "edit"; forward?: boolean; prevent?: boolean; cut?: boolean; run?: boolean; replacement?: string };
      if (plan.action === "ignore") return;
      if (plan.action === "extend") { if (extendSelection(Boolean(plan.forward))) { event.preventDefault(); event.stopPropagation(); } return; }
      if (plan.action === "clear") { if (plan.prevent) event.preventDefault(); clearCrossSelection(); return; }
      if (plan.action === "clipboard") {
        event.preventDefault(); event.stopPropagation();
        if (plan.run && activeCross && clipboard) void copyCrossSelection(activeCross, Boolean(plan.cut), clipboard);
        return;
      }
      const cmd = activeCross ? buildPlanFromCrossState(activeCross, plan.replacement!) : buildPlanFromDomSelection(plan.replacement!);
      if (!cmd || cmd.kind === "copy") return;
      event.preventDefault(); event.stopPropagation();
      void applySelectionEdit(cmd);
    };

    const handleClipboard = (event: ClipboardEvent) => {
      if (event.defaultPrevented || !event.isTrusted || isEventInExcludedSurface(event.target) || (event.target === receiver.input && receiver.input.value)) return;
      const cut = event.type === "cut";
      const selected = activeCross ?? nativeRange();
      if (!selected && !cut) return;
      const plan = selected ? buildPlanFromCrossState(selected, "") : buildPlanFromDomSelection("");
      if (!plan && !activeCross) return;
      const point = activeCross?.focus ?? selectionPoint(ownerDoc);
      if (!transferable(plan, cut)) { event.preventDefault(); event.stopPropagation(); reportClipboardResult(ownerDoc, "unsupported", point); return; }
      if (!writeSelectionClipboard(event, plan.cutMarkdown)) return reportClipboardResult(ownerDoc, "failed", point);
      if (!cut) reportClipboardResult(ownerDoc, "copied", point);
      else void applySelectionEdit(plan).then((applied) => reportClipboardResult(ownerDoc, applied ? "cut" : "copied", point));
    };

    const handlePaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented || !event.isTrusted || activeCross || isEventInExcludedSurface(event.target)) return;
      const native = nativeRange();
      if (!native) return;
      event.preventDefault(); event.stopPropagation();
      const text = event.clipboardData?.getData("text/plain");
      if (!text) return;
      const plan = buildPlanFromCrossState(native, text);
      if (plan?.kind === "range") void applySelectionEdit(plan);
    };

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
      dismiss.current = null; repaintSelection.current = null; receiver.dispose(); clearPaint();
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
