"use client";

import type { Node as DocNode, ResolvedPos } from "prosemirror-model";
import { Decoration, type EditorView } from "prosemirror-view";
import { commentSlotPlacementDecision, commentVisualLineSlotPos } from "@xmatrix/core-mbt";
import { markForeignEditorUiRoot } from "@/components/document/editor-foreign-ui";
import { commentAnchorStyle, REDUCTION_ANCHOR_COLOR } from "./collaborative-selection";
import {
  compareVisualLineBoxes,
  computeInlineCommentAlignment,
  DEFAULT_INLINE_COMMENT_ALIGNMENT,
  escapeAttributeValue,
  mapsEqualNumbers,
  measureAnchorLastVisualLine,
  measureElementContentBox,
  observeCommentBoxResize,
  observeCommentTableScroll,
  TABLE_COMMENT_CELL_CLASS_NAME,
  TABLE_COMMENT_ROW_CLASS_NAME,
  TABLE_COMMENT_STICKY_CLASS_NAME,
  type InlineCommentAnchorAlignment,
  type VisualBox,
} from "./inline-comment-anchor-layout";

export interface ProseMirrorCommentMeasurementTarget {
  readonly id: string;
  readonly element: HTMLDivElement;
  readonly resolveRange: (view: EditorView) => { readonly from: number; readonly to: number } | null;
}

export interface MeasuredProseMirrorCommentLayout {
  readonly linePos: ReadonlyMap<string, number>;
  readonly alignments: ReadonlyMap<string, InlineCommentAnchorAlignment>;
}

export interface TableCommentRowMount { readonly colSpan: number; }

export interface ProseMirrorCommentHost {
  readonly resolved: ResolvedPos;
  readonly inTable: boolean;
  readonly tableColSpan?: number;
  readonly textblockEndPos: number;
  readonly hostAfterPos: number;
  readonly canSplit: boolean;
}

export type ProseMirrorInlineCommentPlacement =
  | { readonly mode: "inline_passage"; readonly highlightFrom: number; readonly highlightTo: number; readonly slotPos: number; readonly splitInline: boolean; readonly tableRow?: TableCommentRowMount }
  | { readonly mode: "end_fallback"; readonly widgetPos: number };

export interface InlineCommentDecorationSlot {
  readonly id: string;
  readonly key: string;
  readonly element: HTMLDivElement;
  readonly isDraft: boolean;
  readonly range: { readonly from: number; readonly to: number } | null;
  readonly inlineClass?: string;
  readonly conversationAttr?: string;
  readonly fallbackPos?: (defaultPos: number) => number;
}

export function resolveEndTextblockForRange(doc: DocNode, from: number, to: number): ResolvedPos | null {
  const clampedFrom = Math.max(0, Math.min(from, doc.content.size));
  const clampedTo = Math.max(clampedFrom, Math.min(to, doc.content.size));
  if (clampedFrom >= clampedTo) return null;
  for (let pos = Math.max(clampedFrom, clampedTo - 1); pos >= clampedFrom; pos -= 1) {
    const candidate = doc.resolve(pos);
    if (candidate.parent.isTextblock) return candidate;
  }
  return null;
}

export function canSplitProseMirrorTextblock(nodeTypeName: string): boolean {
  return nodeTypeName === "paragraph";
}

function tableColumnCount(tableNode: DocNode): number {
  let maxCols = 0;
  tableNode.forEach((row) => {
    let rowCols = 0;
    row.forEach((cell) => {
      const span = Number(cell.attrs?.colspan ?? 1);
      rowCols += Number.isFinite(span) && span > 0 ? Math.floor(span) : 1;
    });
    if (rowCols > maxCols) maxCols = rowCols;
  });
  return Math.max(1, maxCols);
}

export function resolveProseMirrorCommentHost(doc: DocNode, from: number, to: number): ProseMirrorCommentHost | null {
  const resolved = resolveEndTextblockForRange(doc, from, to);
  if (!resolved?.parent.isTextblock) return null;
  let tableDepth = -1, rowDepth = -1;
  for (let depth = resolved.depth; depth >= 1; depth -= 1) {
    const ancestor = resolved.node(depth);
    const role = ancestor.type.spec.tableRole;
    if (rowDepth < 0 && (role === "row" || ancestor.type.name === "table_row")) rowDepth = depth;
    if (role === "table" || ancestor.type.name === "table") { tableDepth = depth; break; }
  }
  const inTable = tableDepth >= 1;
  const mountsAsTableRow = inTable && rowDepth >= 1;
  return {
    resolved, inTable,
    ...(mountsAsTableRow ? { tableColSpan: tableColumnCount(resolved.node(tableDepth)) } : {}),
    textblockEndPos: resolved.end(),
    hostAfterPos: mountsAsTableRow ? resolved.after(rowDepth) : inTable ? resolved.after(tableDepth) : resolved.after(),
    canSplit: !inTable && canSplitProseMirrorTextblock(resolved.parent.type.name),
  };
}

export function resolveProseMirrorInlineCommentPlacement(
  doc: DocNode,
  range: { readonly from: number; readonly to: number } | null,
  measuredLineEnd?: number,
): ProseMirrorInlineCommentPlacement {
  const from = range?.from ?? 0, to = range?.to ?? 0;
  const host = range && from < to ? resolveProseMirrorCommentHost(doc, from, to) : null;
  const placement = commentSlotPlacementDecision({
    hasInlineRange: range !== null, fromPos: from, toPos: to, inTextblock: host !== null,
    textblockAfter: host ? host.hostAfterPos : doc.content.size, docEnd: doc.content.size,
  });
  if (placement.mode !== "inline_passage") return { mode: "end_fallback", widgetPos: placement.widgetPos };
  const textblockEnd = host ? host.textblockEndPos : placement.widgetPos;
  const visualSlot = commentVisualLineSlotPos({
    canSplitBlock: Boolean(host?.canSplit && measuredLineEnd !== undefined),
    anchorEndPos: Math.min(placement.highlightTo, textblockEnd),
    lineEndPos: measuredLineEnd ?? textblockEnd, blockEndPos: textblockEnd, blockAfterPos: placement.widgetPos,
  });
  return {
    mode: "inline_passage", highlightFrom: placement.highlightFrom, highlightTo: placement.highlightTo,
    slotPos: visualSlot.slotPos, splitInline: visualSlot.splitInline,
    ...(host?.tableColSpan ? { tableRow: { colSpan: host.tableColSpan } } : {}),
  };
}

const tableRowWidgetShells = new WeakMap<HTMLDivElement, { readonly tr: HTMLTableRowElement; readonly td: HTMLTableCellElement; readonly sticky: HTMLDivElement }>();

export function resolveProseMirrorInlineCommentWidgetDom(slotDiv: HTMLDivElement, tableRow?: TableCommentRowMount): HTMLElement {
  const ownerDoc = tableRow ? slotDiv?.ownerDocument : null;
  if (!tableRow || !ownerDoc || typeof ownerDoc.createElement !== "function") return slotDiv;
  let shell = tableRowWidgetShells.get(slotDiv);
  if (!shell) {
    const tr = ownerDoc.createElement("tr");
    tr.dataset.inlineCommentSlot = "true";
    tr.dataset.tableCommentRow = "true";
    tr.className = TABLE_COMMENT_ROW_CLASS_NAME;
    markForeignEditorUiRoot(tr);
    const td = ownerDoc.createElement("td");
    td.dataset.tableCommentCell = "true";
    td.className = TABLE_COMMENT_CELL_CLASS_NAME;
    const sticky = ownerDoc.createElement("div");
    sticky.dataset.tableCommentSticky = "true";
    sticky.className = TABLE_COMMENT_STICKY_CLASS_NAME;
    td.appendChild(sticky);
    tr.appendChild(td);
    shell = { tr, td, sticky };
    tableRowWidgetShells.set(slotDiv, shell);
  }
  if (shell.td.colSpan !== tableRow.colSpan) shell.td.colSpan = tableRow.colSpan;
  if (slotDiv.parentNode !== shell.sticky) shell.sticky.appendChild(slotDiv);
  return shell.tr;
}

/** Shared decoration builder for Flow `LiveBlockEditor` and Memory `PageEditor` inline comments. */
export function buildProseMirrorInlineCommentDecorations(
  doc: DocNode,
  slots: readonly InlineCommentDecorationSlot[],
  visualLinePosById?: ReadonlyMap<string, number>,
): Decoration[] {
  const decorations: Decoration[] = [];
  for (const slot of slots) {
    const placement = resolveProseMirrorInlineCommentPlacement(doc, slot.range, visualLinePosById?.get(slot.id));
    if (placement.mode === "inline_passage") {
      const attrs: Record<string, string> = {
        class: slot.inlineClass ?? "app-collaborative-selection app-reduction-anchor",
        "data-reduction-anchor": "true", "data-comment-id": slot.id,
        style: commentAnchorStyle(REDUCTION_ANCHOR_COLOR, slot.isDraft),
        ...(slot.conversationAttr ? { "data-conversation": slot.conversationAttr } : {}),
      };
      decorations.push(
        Decoration.inline(placement.highlightFrom, placement.highlightTo, attrs),
        Decoration.widget(placement.slotPos, resolveProseMirrorInlineCommentWidgetDom(slot.element, placement.tableRow), {
          side: placement.splitInline ? 1 : -1, key: placement.tableRow ? `${slot.key}:tr` : slot.key,
          stopEvent: () => true, ignoreSelection: true,
        }),
      );
    } else {
      const pos = slot.fallbackPos ? slot.fallbackPos(placement.widgetPos) : placement.widgetPos;
      decorations.push(Decoration.widget(pos, resolveProseMirrorInlineCommentWidgetDom(slot.element), {
        side: 1, key: slot.key, stopEvent: () => true, ignoreSelection: true,
      }));
    }
  }
  return decorations;
}

export function resolveProseMirrorCommentSlotContainer(viewDom: Element, lastSpan: Element, splitInline: boolean): Element {
  const tableEl = lastSpan.closest("table");
  if (tableEl && viewDom.contains(tableEl)) {
    const p = tableEl.parentElement;
    return p && viewDom.contains(p) && (p.classList.contains("message-table-scroll") || p.classList.contains("page-table-scroll")) ? p : tableEl;
  }
  const rawBlock = lastSpan.closest("p, h1, h2, h3, h4, h5, h6, pre, li, blockquote");
  const blockEl = rawBlock && viewDom.contains(rawBlock) ? rawBlock : null;
  if (splitInline) return blockEl ?? viewDom;
  return blockEl?.parentElement && viewDom.contains(blockEl.parentElement) ? blockEl.parentElement : (blockEl ?? viewDom);
}

function safeCoordsBoxAtPos(view: EditorView, pos: number, side: -1 | 1 = 1): VisualBox | null {
  try {
    if (side === 1 && view.state.doc.nodeAt(pos)?.isText) {
      const { node, offset: after } = view.domAtPos(pos + 1, -1);
      const offset = after - 1;
      if (node.nodeType === 3 && node.ownerDocument && offset >= 0 && offset < (node.nodeValue?.length ?? 0)) {
        const range = node.ownerDocument.createRange();
        range.setStart(node, offset);
        range.setEnd(node, offset + (node.nodeValue!.codePointAt(offset)! > 0xffff ? 2 : 1));
        const glyph = range.getClientRects()[0];
        if (glyph && glyph.height > 0) return glyph;
      }
    }
    const c = view.coordsAtPos(pos, side);
    return { left: c.left, right: c.right, top: c.top, bottom: Math.max(c.bottom, c.top + 1) };
  } catch {
    return null;
  }
}

export function findProseMirrorVisualLineEndPos(view: EditorView, anchorEndPos: number, textblockEndPos: number, anchorLineBox: VisualBox): number {
  if (anchorEndPos >= textblockEndPos) return textblockEndPos;
  const endBox = safeCoordsBoxAtPos(view, textblockEndPos, -1);
  if (!endBox || compareVisualLineBoxes(anchorLineBox, endBox) <= 0) return textblockEndPos;
  let lo = anchorEndPos, hi = textblockEndPos;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const box = safeCoordsBoxAtPos(view, mid, 1);
    if (box && compareVisualLineBoxes(anchorLineBox, box) > 0) hi = mid;
    else lo = mid + 1;
  }
  const doc = view.state.doc;
  while (lo < textblockEndPos) {
    const nextNode = doc.nodeAt(lo);
    if (nextNode?.type.name === "hard_break") { lo += nextNode.nodeSize; continue; }
    if (nextNode?.isText && nextNode.text && /[ \t\r\n]/u.test(nextNode.text[0] ?? "")) {
      const box = safeCoordsBoxAtPos(view, lo, 1);
      if (!box || compareVisualLineBoxes(anchorLineBox, box) <= 0) { lo += 1; continue; }
    }
    break;
  }
  return lo;
}

const HIDDEN_SLOT_STYLE = {
  position: "fixed", left: "-99999px", top: "0", width: "0", height: "0",
  margin: "0", padding: "0", border: "0", overflow: "hidden", opacity: "0", pointerEvents: "none",
} as const;

export function measureProseMirrorInlineCommentLayout(
  view: EditorView,
  targets: readonly ProseMirrorCommentMeasurementTarget[],
  previous: ReadonlyMap<string, number>,
): MeasuredProseMirrorCommentLayout | null {
  if (targets.length === 0 || view.isDestroyed || view.composing) return null;
  const ownerDoc = view.dom.ownerDocument;
  const activeEl = ownerDoc.activeElement instanceof HTMLElement ? ownerDoc.activeElement : null;
  const preserveFocus = Boolean(activeEl && targets.some((t) => t.element.contains(activeEl)));
  const textSelection = preserveFocus && (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement)
    ? { start: activeEl.selectionStart, end: activeEl.selectionEnd, direction: activeEl.selectionDirection ?? undefined } : null;

  const previousCssText = targets.map((t) => t.element.style.cssText);
  for (const target of targets) Object.assign(target.element.style, HIDDEN_SLOT_STYLE);

  const linePos = new Map<string, number>();
  const alignments = new Map<string, InlineCommentAnchorAlignment>();
  const stickyWidths = new Map<HTMLElement, number>();
  const editorBox = measureElementContentBox(view.dom);

  try {
    for (const target of targets) {
      const spans = Array.from(view.dom.querySelectorAll(`[data-comment-id="${escapeAttributeValue(target.id)}"]`));
      const lastSpan = spans.at(-1);
      const anchorLine = measureAnchorLastVisualLine(spans);
      if (!lastSpan || !anchorLine) { alignments.set(target.id, DEFAULT_INLINE_COMMENT_ALIGNMENT); continue; }
      const range = target.resolveRange(view);
      const host = range ? resolveProseMirrorCommentHost(view.state.doc, range.from, range.to) : null;
      let splitInline = false;
      if (range && host?.canSplit) {
        const anchorEndInBlock = Math.min(range.to, host.textblockEndPos);
        const visualSlot = commentVisualLineSlotPos({
          canSplitBlock: true, anchorEndPos: anchorEndInBlock,
          lineEndPos: findProseMirrorVisualLineEndPos(view, anchorEndInBlock, host.textblockEndPos, anchorLine),
          blockEndPos: host.textblockEndPos, blockAfterPos: host.hostAfterPos,
        });
        if (visualSlot.splitInline) { splitInline = true; linePos.set(target.id, visualSlot.slotPos); }
      }
      const measuredContainer = measureElementContentBox(resolveProseMirrorCommentSlotContainer(view.dom, lastSpan, splitInline));
      const containerBox = measuredContainer.width > 0 ? measuredContainer : editorBox;
      const stickyEl = target.element.closest<HTMLElement>("[data-table-comment-sticky='true']");
      if (stickyEl && containerBox.width > 0) stickyWidths.set(stickyEl, Math.round(containerBox.width));
      alignments.set(target.id, computeInlineCommentAlignment({
        hasAnchor: true, anchorLeft: anchorLine.left - containerBox.left, anchorRight: anchorLine.right - containerBox.left, containerWidth: containerBox.width,
      }));
    }
  } finally {
    targets.forEach((t, i) => { t.element.style.cssText = previousCssText[i] ?? ""; });
    for (const [stickyEl, width] of stickyWidths) {
      const nextWidth = `${width}px`;
      if (stickyEl.style.width !== nextWidth) stickyEl.style.width = nextWidth;
    }
    if (preserveFocus && activeEl && ownerDoc.activeElement !== activeEl) {
      activeEl.focus({ preventScroll: true });
      if (textSelection && (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement)) {
        activeEl.setSelectionRange(textSelection.start, textSelection.end, textSelection.direction);
      }
    }
  }

  const pinned = new Map(linePos);
  if (activeEl) {
    for (const t of targets) {
      const prevPos = t.element.contains(activeEl) ? previous.get(t.id) : undefined;
      if (prevPos !== undefined) pinned.set(t.id, prevPos);
    }
  }
  return { linePos: mapsEqualNumbers(previous, pinned) ? previous : pinned, alignments };
}

export function observeProseMirrorCommentLayout(view: EditorView, onMeasure: () => void, pendingAfterImeRef: { current: boolean }): () => void {
  const onCompEnd = () => { if (pendingAfterImeRef.current && !view.isDestroyed) { pendingAfterImeRef.current = false; onMeasure(); } };
  view.dom.addEventListener("compositionend", onCompEnd);
  const stopScroll = observeCommentTableScroll(view.dom, () => { if (!view.isDestroyed) onMeasure(); });
  const stopResize = observeCommentBoxResize(view.dom, onMeasure);
  return () => { view.dom.removeEventListener("compositionend", onCompEnd); stopScroll(); stopResize(); };
}
