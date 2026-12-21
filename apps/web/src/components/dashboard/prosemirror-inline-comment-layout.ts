"use client";

import type { Node as DocNode, ResolvedPos } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { commentSlotPlacementDecision, commentVisualLineSlotPos } from "@xmatrix/core-mbt";
import { markForeignEditorUiRoot } from "@/components/document/editor-foreign-ui";
import {
  compareVisualLineBoxes,
  computeInlineCommentAlignment,
  DEFAULT_INLINE_COMMENT_ALIGNMENT,
  escapeAttributeValue,
  measureAnchorLastVisualLine,
  measureElementContentBox,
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

/**
 * Resolves the owning textblock at the END of `[from, to)` so multi-block
 * highlights anchor their comment card cleanly beneath the final highlighted
 * block rather than splitting between the first and second blocks.
 */
export function resolveEndTextblockForRange(
  doc: DocNode,
  from: number,
  to: number,
): ResolvedPos | null {
  const clampedFrom = Math.max(0, Math.min(from, doc.content.size));
  const clampedTo = Math.max(clampedFrom, Math.min(to, doc.content.size));
  if (clampedFrom >= clampedTo) return null;
  const startProbe = Math.max(clampedFrom, clampedTo - 1);
  const direct = doc.resolve(startProbe);
  if (direct.parent.isTextblock) return direct;
  for (let pos = startProbe - 1; pos >= clampedFrom; pos -= 1) {
    const candidate = doc.resolve(pos);
    if (candidate.parent.isTextblock) return candidate;
  }
  return null;
}

export interface TableCommentRowMount {
  readonly colSpan: number;
}

export interface ProseMirrorCommentHost {
  readonly resolved: ResolvedPos;
  readonly inTable: boolean;
  /** Column span when the comment mounts as a full-width `<tr>` directly after the owning `table_row`. */
  readonly tableColSpan?: number;
  /** End position inside the owning textblock (used for mid-paragraph visual-line splitting). */
  readonly textblockEndPos: number;
  /**
   * Position directly after the atomic block host where an unsplit inline comment
   * widget mounts. For textblocks inside a table (`table_cell` / `table_header`),
   * this mounts directly after the owning `table_row` node (`resolved.after(rowDepth)`)
   * as a full-width `<tr data-table-comment-row="true"><td colspan="N">…</td></tr>`
   * so the comment stays anchored immediately beneath the commented row without
   * altering column count.
   */
  readonly hostAfterPos: number;
  readonly canSplit: boolean;
}

export type ProseMirrorInlineCommentPlacement =
  | {
      readonly mode: "inline_passage";
      readonly highlightFrom: number;
      readonly highlightTo: number;
      readonly slotPos: number;
      readonly splitInline: boolean;
      readonly tableRow?: TableCommentRowMount;
    }
  | {
      readonly mode: "end_fallback";
      readonly widgetPos: number;
    };

/**
 * Only normal paragraphs split mid-block at a visual line wrap inside
 * ProseMirror; headings and code blocks stay intact with the comment mounted
 * cleanly beneath the block.
 */
export function canSplitProseMirrorTextblock(nodeTypeName: string): boolean {
  return nodeTypeName === "paragraph";
}

function tableColumnCount(tableNode: DocNode): number {
  let maxCols = 0;
  tableNode.forEach((row) => {
    let rowCols = 0;
    row.forEach((cell) => {
      const rawSpan = Number(cell.attrs?.colspan ?? 1);
      rowCols += Number.isFinite(rawSpan) && rawSpan > 0 ? Math.floor(rawSpan) : 1;
    });
    if (rowCols > maxCols) maxCols = rowCols;
  });
  return Math.max(1, maxCols);
}

/**
 * Resolves the atomic ProseMirror host block owning the inline comment range
 * `[from, to)`. Textblocks inside a table (`table_cell` / `table_header`) mount
 * directly after their owning `table_row` (`resolved.after(rowDepth)`) as a
 * full-width `<tr><td colspan="N">…</td></tr>` row inside the table body.
 */
export function resolveProseMirrorCommentHost(
  doc: DocNode,
  from: number,
  to: number,
): ProseMirrorCommentHost | null {
  const resolved = resolveEndTextblockForRange(doc, from, to);
  if (!resolved || !resolved.parent.isTextblock) return null;
  let tableDepth = -1;
  let rowDepth = -1;
  for (let depth = resolved.depth; depth >= 1; depth -= 1) {
    const ancestor = resolved.node(depth);
    const role = ancestor.type.spec.tableRole;
    if (rowDepth < 0 && (role === "row" || ancestor.type.name === "table_row")) {
      rowDepth = depth;
    }
    if (role === "table" || ancestor.type.name === "table") {
      tableDepth = depth;
    }
  }
  const inTable = tableDepth >= 1;
  const mountsAsTableRow = inTable && rowDepth >= 1;
  return {
    resolved,
    inTable,
    ...(mountsAsTableRow ? { tableColSpan: tableColumnCount(resolved.node(tableDepth)) } : {}),
    textblockEndPos: resolved.end(),
    hostAfterPos: mountsAsTableRow
      ? resolved.after(rowDepth)
      : inTable
        ? resolved.after(tableDepth)
        : resolved.after(),
    canSplit: !inTable && canSplitProseMirrorTextblock(resolved.parent.type.name),
  };
}

/**
 * Shared placement resolver for ProseMirror inline comments (`PageEditor` and
 * `LiveBlockEditor`), pairing `resolveProseMirrorCommentHost` with Z3-proved
 * `commentSlotPlacementDecision` and `commentVisualLineSlotPos`.
 */
export function resolveProseMirrorInlineCommentPlacement(
  doc: DocNode,
  range: { readonly from: number; readonly to: number } | null,
  measuredLineEnd?: number,
): ProseMirrorInlineCommentPlacement {
  const hasInlineRange = range !== null;
  const from = range?.from ?? 0;
  const to = range?.to ?? 0;
  const host = hasInlineRange && from < to ? resolveProseMirrorCommentHost(doc, from, to) : null;
  const placement = commentSlotPlacementDecision({
    hasInlineRange,
    fromPos: from,
    toPos: to,
    inTextblock: host !== null,
    textblockAfter: host ? host.hostAfterPos : doc.content.size,
    docEnd: doc.content.size,
  });
  if (placement.mode !== "inline_passage") {
    return { mode: "end_fallback", widgetPos: placement.widgetPos };
  }
  const canSplitBlock = Boolean(host?.canSplit && measuredLineEnd !== undefined);
  const textblockEnd = host ? host.textblockEndPos : placement.widgetPos;
  const anchorEndInBlock = Math.min(placement.highlightTo, textblockEnd);
  const visualSlot = commentVisualLineSlotPos({
    canSplitBlock,
    anchorEndPos: anchorEndInBlock,
    lineEndPos: measuredLineEnd ?? textblockEnd,
    blockEndPos: textblockEnd,
    blockAfterPos: placement.widgetPos,
  });
  return {
    mode: "inline_passage",
    highlightFrom: placement.highlightFrom,
    highlightTo: placement.highlightTo,
    slotPos: visualSlot.slotPos,
    splitInline: visualSlot.splitInline,
    ...(host?.tableColSpan ? { tableRow: { colSpan: host.tableColSpan } } : {}),
  };
}

interface TableRowWidgetShell {
  readonly tr: HTMLTableRowElement;
  readonly td: HTMLTableCellElement;
  readonly sticky: HTMLDivElement;
}

const tableRowWidgetShells = new WeakMap<HTMLDivElement, TableRowWidgetShell>();

/**
 * Wraps a persistent portal `slotDiv` inside a valid `<tr data-table-comment-row>`
 * shell when mounted inside a table body, keeping `slotDiv` stable across renders
 * so active reply/composer focus and CJK IME composition are never disrupted.
 */
export function resolveProseMirrorInlineCommentWidgetDom(
  slotDiv: HTMLDivElement,
  tableRow?: TableCommentRowMount,
): HTMLElement {
  if (!tableRow) return slotDiv;
  const ownerDoc = slotDiv?.ownerDocument;
  if (!ownerDoc || typeof ownerDoc.createElement !== "function") return slotDiv;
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
  if (shell.td.colSpan !== tableRow.colSpan) {
    shell.td.colSpan = tableRow.colSpan;
  }
  if (slotDiv.parentNode !== shell.sticky) {
    shell.sticky.appendChild(slotDiv);
  }
  return shell.tr;
}

/**
 * Resolves the exact CSS containing block where `<div data-inline-comment-slot>`
 * mounts for `lastSpan` so horizontal card/pointer offsets match the slot's real
 * coordinate frame across paragraphs, lists, blockquotes, and scrolled tables.
 */
export function resolveProseMirrorCommentSlotContainer(
  viewDom: Element,
  lastSpan: Element,
  splitInline: boolean,
): Element {
  const tableEl = lastSpan.closest("table");
  if (tableEl && viewDom.contains(tableEl)) {
    const parent = tableEl.parentElement;
    return parent
      && viewDom.contains(parent)
      && (parent.classList.contains("message-table-scroll")
        || parent.classList.contains("page-table-scroll"))
      ? parent
      : tableEl;
  }

  const rawBlockEl = lastSpan.closest("p, h1, h2, h3, h4, h5, h6, pre, li, blockquote");
  const blockEl = rawBlockEl && viewDom.contains(rawBlockEl) ? rawBlockEl : null;
  if (splitInline) return blockEl ?? viewDom;
  return blockEl?.parentElement && viewDom.contains(blockEl.parentElement)
    ? blockEl.parentElement
    : (blockEl ?? viewDom);
}

function safeCoordsBoxAtPos(view: EditorView, pos: number, side: -1 | 1 = 1): VisualBox | null {
  try {
    // A collapsed caret at a soft wrap can report the end of the previous
    // line. Measure the next glyph itself so moving a pending comment widget
    // to its confirmed position cannot move the split by one character.
    if (side === 1 && view.state.doc.nodeAt(pos)?.isText) {
      // A positive-side widget at pos makes domAtPos(pos, 1) point at
      // the widget's parent. Resolve from inside the following text instead.
      const { node, offset: after } = view.domAtPos(pos + 1, -1);
      const offset = after - 1;
      if (node.nodeType === 3 && node.ownerDocument && offset >= 0 && offset < (node.nodeValue?.length ?? 0)) {
        const range = node.ownerDocument.createRange();
        const codePoint = node.nodeValue!.codePointAt(offset)!;
        range.setStart(node, offset);
        range.setEnd(node, offset + (codePoint > 0xffff ? 2 : 1));
        const glyph = range.getClientRects()[0];
        if (glyph && glyph.height > 0) return glyph;
      }
    }
    const coords = view.coordsAtPos(pos, side);
    if (coords.bottom <= coords.top) {
      return { left: coords.left, right: coords.right, top: coords.top, bottom: coords.top + 1 };
    }
    return { left: coords.left, right: coords.right, top: coords.top, bottom: coords.bottom };
  } catch {
    return null;
  }
}

/**
 * Finds the exact ProseMirror position inside a paragraph where the visual
 * line containing `anchorLineBox` ends, using the Z3-proved visual-line band
 * comparator and keeping wrapping whitespace / `hard_break` attached to the
 * upper line.
 */
export function findProseMirrorVisualLineEndPos(
  view: EditorView,
  anchorEndPos: number,
  textblockEndPos: number,
  anchorLineBox: VisualBox,
): number {
  if (anchorEndPos >= textblockEndPos) return textblockEndPos;
  const endBox = safeCoordsBoxAtPos(view, textblockEndPos, -1);
  if (!endBox || compareVisualLineBoxes(anchorLineBox, endBox) <= 0) {
    return textblockEndPos;
  }

  let lo = anchorEndPos;
  let hi = textblockEndPos;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const box = safeCoordsBoxAtPos(view, mid, 1);
    if (box && compareVisualLineBoxes(anchorLineBox, box) > 0) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }

  // Keep wrapping spaces/tabs or a boundary `hard_break` attached to the upper
  // line so the continuation text below the card never opens with a blank gap.
  const doc = view.state.doc;
  while (lo < textblockEndPos) {
    const nextNode = doc.nodeAt(lo);
    if (nextNode?.type.name === "hard_break") {
      lo += nextNode.nodeSize;
      continue;
    }
    if (nextNode?.isText && nextNode.text) {
      const ch = nextNode.text[0] ?? "";
      if (/[ \t\r\n]/u.test(ch)) {
        const box = safeCoordsBoxAtPos(view, lo, 1);
        if (!box || compareVisualLineBoxes(anchorLineBox, box) <= 0) {
          lo += 1;
          continue;
        }
      }
    }
    break;
  }

  return lo;
}

/**
 * Shared IME-safe measurement pass for both Channel `LiveBlockEditor` and
 * `PageEditor` inline comments:
 * - Skips DOM mutation during active IME composition (`view.composing`).
 * - Measures the full multi-span last visual line of each highlight.
 * - Computes visual-line split position BEFORE choosing the post-update CSS
 *   containing block (`blockEl` when split inline vs `blockEl.parentElement`
 *   when mounted after the block) so `cardLeft` and `pointerLeft` have zero
 *   coordinate-frame drift.
 */
export function measureProseMirrorInlineCommentLayout(
  view: EditorView,
  targets: readonly ProseMirrorCommentMeasurementTarget[],
): MeasuredProseMirrorCommentLayout | null {
  if (targets.length === 0 || view.isDestroyed || view.composing) return null;

  const ownerDoc = view.dom.ownerDocument;
  const activeEl = ownerDoc.activeElement instanceof HTMLElement ? ownerDoc.activeElement : null;
  const preserveFocus = Boolean(activeEl && targets.some((target) => target.element.contains(activeEl)));
  const textSelection =
    preserveFocus && (activeEl instanceof HTMLTextAreaElement || activeEl instanceof HTMLInputElement)
      ? {
          start: activeEl.selectionStart,
          end: activeEl.selectionEnd,
          direction: activeEl.selectionDirection ?? undefined,
        }
      : null;

  // Collapse comment slots out of normal flow WITHOUT `display: none` so a
  // focused comment `<textarea>` / `<input>` never receives a synthetic `blur`
  // or loses an active CJK IME composition while measuring visual line wraps.
  const previousCssText = targets.map((target) => target.element.style.cssText);
  for (const target of targets) {
    const s = target.element.style;
    s.position = "fixed";
    s.left = "-99999px";
    s.top = "0";
    s.width = "0";
    s.height = "0";
    s.margin = "0";
    s.padding = "0";
    s.border = "0";
    s.overflow = "hidden";
    s.opacity = "0";
    s.pointerEvents = "none";
  }

  const linePos = new Map<string, number>();
  const alignments = new Map<string, InlineCommentAnchorAlignment>();
  const stickyWidths = new Map<HTMLElement, number>();
  const editorBox = measureElementContentBox(view.dom);

  try {
    for (const target of targets) {
      const spans = Array.from(view.dom.querySelectorAll(`[data-comment-id="${escapeAttributeValue(target.id)}"]`));
      const lastSpan = spans.length > 0 ? spans[spans.length - 1]! : null;
      const anchorLine = measureAnchorLastVisualLine(spans);
      if (!lastSpan || !anchorLine) {
        alignments.set(target.id, DEFAULT_INLINE_COMMENT_ALIGNMENT);
        continue;
      }

      const range = target.resolveRange(view);
      const host = range ? resolveProseMirrorCommentHost(view.state.doc, range.from, range.to) : null;
      let splitInline = false;

      if (range && host?.canSplit) {
        const textblockEnd = host.textblockEndPos;
        const anchorEndInBlock = Math.min(range.to, textblockEnd);
        const lineEndPos = findProseMirrorVisualLineEndPos(
          view,
          anchorEndInBlock,
          textblockEnd,
          anchorLine,
        );
        const visualSlot = commentVisualLineSlotPos({
          canSplitBlock: true,
          anchorEndPos: anchorEndInBlock,
          lineEndPos,
          blockEndPos: textblockEnd,
          blockAfterPos: host.hostAfterPos,
        });
        if (visualSlot.splitInline) {
          splitInline = true;
          linePos.set(target.id, visualSlot.slotPos);
        }
      }

      const slotContainerEl = resolveProseMirrorCommentSlotContainer(view.dom, lastSpan, splitInline);
      const measuredContainer = measureElementContentBox(slotContainerEl);
      const containerBox = measuredContainer.width > 0 ? measuredContainer : editorBox;
      const stickyEl = target.element.closest<HTMLElement>("[data-table-comment-sticky='true']");
      if (stickyEl && containerBox.width > 0) {
        stickyWidths.set(stickyEl, Math.round(containerBox.width));
      }

      alignments.set(
        target.id,
        computeInlineCommentAlignment({
          hasAnchor: true,
          anchorLeft: anchorLine.left - containerBox.left,
          anchorRight: anchorLine.right - containerBox.left,
          containerWidth: containerBox.width,
        }),
      );
    }
  } finally {
    for (let i = 0; i < targets.length; i += 1) {
      targets[i]!.element.style.cssText = previousCssText[i] ?? "";
    }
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

  return { linePos, alignments };
}

/**
 * Keeps any inline comment slot that currently holds DOM focus pinned at its
 * previous `slotPos` during resize/remote-edit re-measurement so ProseMirror
 * never reparents a focused `<textarea>` / `<input>` via `insertBefore` (which
 * fires a real `blur` event and aborts active CJK IME composition).
 */
export function preserveFocusedCommentLinePositions(
  view: EditorView,
  targets: readonly { readonly id: string; readonly element: HTMLElement }[],
  prevLinePos: ReadonlyMap<string, number>,
  measuredLinePos: ReadonlyMap<string, number>,
): Map<string, number> {
  const next = new Map(measuredLinePos);
  const activeEl = view.dom.ownerDocument.activeElement;
  if (!activeEl) return next;
  for (const target of targets) {
    if (!target.element.contains(activeEl)) continue;
    const prevPos = prevLinePos.get(target.id);
    if (prevPos !== undefined) next.set(target.id, prevPos);
  }
  return next;
}

/**
 * Shared subscription helper for ProseMirror inline-comment surfaces
 * (`useLiveBlockComments` and `usePageInlineComments`): re-runs measurement
 * once width changes or after a deferred CJK IME composition finishes.
 */
export function observeProseMirrorCommentLayout(
  view: EditorView,
  onMeasure: () => void,
  pendingAfterImeRef: { current: boolean },
): () => void {
  const handleCompositionEnd = () => {
    if (pendingAfterImeRef.current && !view.isDestroyed) {
      pendingAfterImeRef.current = false;
      onMeasure();
    }
  };
  view.dom.addEventListener("compositionend", handleCompositionEnd);

  let scrollFrame = 0;
  const handleTableScroll = (event: Event) => {
    const target = event.target;
    if (
      !(target instanceof Element)
      || (!target.classList.contains("message-table-scroll")
        && !target.classList.contains("page-table-scroll"))
    ) {
      return;
    }
    if (typeof window === "undefined") {
      onMeasure();
      return;
    }
    if (scrollFrame) return;
    scrollFrame = window.requestAnimationFrame(() => {
      scrollFrame = 0;
      if (!view.isDestroyed) onMeasure();
    });
  };
  view.dom.addEventListener("scroll", handleTableScroll, true);

  let observer: ResizeObserver | null = null;
  if (typeof ResizeObserver !== "undefined") {
    let lastWidth = Math.round(view.dom.getBoundingClientRect().width);
    observer = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width ?? view.dom.getBoundingClientRect().width);
      if (Math.abs(width - lastWidth) <= 1) return;
      lastWidth = width;
      onMeasure();
    });
    observer.observe(view.dom);
  }
  return () => {
    view.dom.removeEventListener("compositionend", handleCompositionEnd);
    view.dom.removeEventListener("scroll", handleTableScroll, true);
    if (scrollFrame && typeof window !== "undefined") {
      window.cancelAnimationFrame(scrollFrame);
      scrollFrame = 0;
    }
    observer?.disconnect();
  };
}
