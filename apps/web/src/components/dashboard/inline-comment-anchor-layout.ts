"use client";

import { commentInlineAnchorAlignment, commentVisualLineSlotPos } from "@xmatrix/core-mbt";

export const INLINE_COMMENT_CARD_MAX_WIDTH_PX = 448;
export const INLINE_COMMENT_POINTER_INSET_PX = 18;
const INLINE_COMMENT_LINE_WRAP_TOLERANCE_PX = 2;

export interface InlineCommentAnchorAlignment {
  readonly cardLeft: number;
  readonly pointerLeft: number;
  readonly showPointer: boolean;
}

export const DEFAULT_INLINE_COMMENT_ALIGNMENT: InlineCommentAnchorAlignment = {
  cardLeft: 0,
  pointerLeft: 0,
  showPointer: false,
};

export interface MeasuredReadCommentLayout {
  readonly lineBreaks: ReadonlyMap<string, number>;
  readonly alignments: ReadonlyMap<string, InlineCommentAnchorAlignment>;
}

export const EMPTY_READ_COMMENT_LAYOUT: MeasuredReadCommentLayout = {
  lineBreaks: new Map(),
  alignments: new Map(),
};

interface TextNodeRun {
  readonly node: Text;
  readonly start: number;
  readonly end: number;
}

export function computeInlineCommentAlignment(input: {
  readonly hasAnchor: boolean;
  readonly anchorLeft: number;
  readonly anchorRight: number;
  readonly containerWidth: number;
  readonly cardWidth?: number;
}): InlineCommentAnchorAlignment {
  const containerWidth = Math.max(0, Math.round(input.containerWidth));
  const cardWidth = Math.min(
    containerWidth,
    Math.max(0, Math.round(input.cardWidth ?? INLINE_COMMENT_CARD_MAX_WIDTH_PX)),
  );
  return commentInlineAnchorAlignment({
    hasAnchor: input.hasAnchor,
    anchorLeft: input.anchorLeft,
    anchorRight: input.anchorRight,
    containerWidth,
    cardWidth,
    pointerInset: INLINE_COMMENT_POINTER_INSET_PX,
  });
}

export function lastNonEmptyClientRect(element: Element): DOMRect | null {
  const rects = element.getClientRects();
  for (let i = rects.length - 1; i >= 0; i -= 1) {
    const rect = rects[i];
    if (rect && (rect.width > 0 || rect.height > 0)) return rect;
  }
  const bounding = element.getBoundingClientRect();
  return bounding.width > 0 || bounding.height > 0 ? bounding : null;
}

function collectBlockTextRuns(
  blockEl: Element,
  skipSelector = "[data-inline-comment-slot='true'], ul, ol",
): { readonly runs: readonly TextNodeRun[]; readonly totalLength: number } {
  const runs: TextNodeRun[] = [];
  let offset = 0;
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node as Text;
      const len = text.data.length;
      if (len > 0) {
        runs.push({ node: text, start: offset, end: offset + len });
        offset += len;
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (el !== blockEl && el.matches(skipSelector)) return;
    for (let child = el.firstChild; child; child = child.nextSibling) {
      walk(child);
    }
  };
  walk(blockEl);
  return { runs, totalLength: offset };
}

function locateCharInRuns(
  runs: readonly TextNodeRun[],
  charOffset: number,
): { readonly node: Text; readonly localOffset: number; readonly ch: string } | null {
  let lo = 0;
  let hi = runs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const run = runs[mid]!;
    if (charOffset < run.start) {
      hi = mid - 1;
    } else if (charOffset >= run.end) {
      lo = mid + 1;
    } else {
      const localOffset = charOffset - run.start;
      return { node: run.node, localOffset, ch: run.node.data[localOffset] ?? "" };
    }
  }
  return null;
}

function measureDirectCharRect(
  range: Range,
  runs: readonly TextNodeRun[],
  charOffset: number,
): DOMRect | null {
  const loc = locateCharInRuns(runs, charOffset);
  if (!loc) return null;
  range.setStart(loc.node, loc.localOffset);
  range.setEnd(loc.node, loc.localOffset + 1);
  const rects = range.getClientRects();
  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i];
    if (rect && rect.height > 0 && rect.width > 0) return rect;
  }
  const rect = range.getBoundingClientRect();
  return rect.height > 0 && rect.width > 0 ? rect : null;
}

function measureVisibleCharTopAtOrAfter(
  range: Range,
  runs: readonly TextNodeRun[],
  startOffset: number,
  totalLength: number,
): number | null {
  for (let idx = startOffset; idx < totalLength; idx += 1) {
    const rect = measureDirectCharRect(range, runs, idx);
    if (rect) return rect.top;
  }
  return null;
}

function findAnchorEndOffsetInRuns(
  runs: readonly TextNodeRun[],
  anchorSpan: Element,
): number | undefined {
  let endOffset: number | undefined;
  for (const run of runs) {
    if (anchorSpan.contains(run.node)) {
      endOffset = run.end;
    }
  }
  return endOffset;
}

/**
 * Finds the exact rendered character offset inside `blockEl` where the visual
 * line containing `anchorSpan` ends (pushing only subsequent visual lines below
 * the comment card without breaking the highlighted line).
 */
export function findVisualLineEndOffsetInElement(
  blockEl: Element,
  anchorSpan: Element,
  anchorBottom: number,
): { readonly anchorEndOffset: number; readonly lineEndOffset: number; readonly totalLength: number } | null {
  const doc = blockEl.ownerDocument;
  const { runs, totalLength } = collectBlockTextRuns(blockEl);
  if (totalLength === 0) return null;
  const anchorEndOffset = findAnchorEndOffsetInRuns(runs, anchorSpan);
  if (anchorEndOffset === undefined) return null;
  if (anchorEndOffset >= totalLength) {
    return { anchorEndOffset, lineEndOffset: totalLength, totalLength };
  }

  const range = doc.createRange();
  const nextLineThreshold = anchorBottom - INLINE_COMMENT_LINE_WRAP_TOLERANCE_PX;

  // Fast path: check if the trailing text of this block stays on the same visual line.
  let lastVisibleTop: number | null = null;
  for (let idx = totalLength - 1; idx >= anchorEndOffset; idx -= 1) {
    const rect = measureDirectCharRect(range, runs, idx);
    if (rect) {
      lastVisibleTop = rect.top;
      break;
    }
  }
  if (lastVisibleTop === null || lastVisibleTop < nextLineThreshold) {
    return { anchorEndOffset, lineEndOffset: totalLength, totalLength };
  }

  // Binary search for the first offset whose visible character starts on the next visual line.
  let lo = anchorEndOffset;
  let hi = totalLength - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const top = measureVisibleCharTopAtOrAfter(range, runs, mid, totalLength);
    if (top !== null && top >= nextLineThreshold) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }

  // Keep any wrapping space/tab/newline attached to the end of the upper visual line
  // so the continuation line never starts with a stray leading space or blank line.
  while (lo < totalLength) {
    const loc = locateCharInRuns(runs, lo);
    if (!loc || !/[ \t\r\n]/u.test(loc.ch)) break;
    const direct = measureDirectCharRect(range, runs, lo);
    if (!direct || direct.top < nextLineThreshold) {
      lo += 1;
      continue;
    }
    break;
  }

  return { anchorEndOffset, lineEndOffset: lo, totalLength };
}

function escapeAttributeValue(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/gu, "\\$&");
}

function findOwningLeafBlock(anchorEl: Element, rootEl: HTMLElement): HTMLElement | null {
  let cursor: Element | null = anchorEl.parentElement;
  while (cursor && cursor !== rootEl) {
    const tag = cursor.tagName.toLowerCase();
    if (
      tag === "p"
      || tag === "li"
      || tag === "h1"
      || tag === "h2"
      || tag === "h3"
      || tag === "h4"
      || tag === "h5"
      || tag === "h6"
      || tag === "pre"
      || tag === "table"
    ) {
      return cursor as HTMLElement;
    }
    cursor = cursor.parentElement;
  }
  return null;
}

function withUnsplitMeasurementBlock<T>(
  blockEl: HTMLElement,
  rootEl: HTMLElement,
  measure: (measureEl: HTMLElement, containerWidth: number, containerLeft: number) => T,
): T {
  const splitGroup = blockEl.dataset.commentSplitGroup;
  const tag = blockEl.tagName.toLowerCase();
  const blockRect = blockEl.getBoundingClientRect();
  const containerWidth = blockRect.width > 0 ? blockRect.width : rootEl.getBoundingClientRect().width;
  const containerLeft = blockRect.width > 0 ? blockRect.left : rootEl.getBoundingClientRect().left;

  const isSplitParagraph = tag === "p" && Boolean(splitGroup);
  const isTightSplitListItem =
    tag === "li"
    && Array.from(blockEl.children).some((child) => child.getAttribute("data-inline-comment-slot") === "true");

  if (!isSplitParagraph && !isTightSplitListItem) {
    return measure(blockEl, containerWidth, containerLeft);
  }

  const doc = rootEl.ownerDocument;
  const clone = doc.createElement(tag === "p" ? "p" : "div");
  clone.className = blockEl.className;
  clone.style.position = "absolute";
  clone.style.visibility = "hidden";
  clone.style.pointerEvents = "none";
  clone.style.left = "0";
  clone.style.top = "0";
  clone.style.margin = "0";
  clone.style.width = `${containerWidth}px`;
  clone.style.boxSizing = "border-box";

  if (isSplitParagraph && splitGroup) {
    const parent = blockEl.parentElement ?? rootEl;
    const parts = Array.from(
      parent.querySelectorAll(`:scope > p[data-comment-split-group="${escapeAttributeValue(splitGroup)}"]`),
    );
    for (const part of parts) {
      for (let child = part.firstChild; child; child = child.nextSibling) {
        clone.appendChild(child.cloneNode(true));
      }
    }
  } else {
    for (let child = blockEl.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        const childTag = el.tagName.toLowerCase();
        if (el.getAttribute("data-inline-comment-slot") === "true" || childTag === "ul" || childTag === "ol") {
          continue;
        }
      }
      clone.appendChild(child.cloneNode(true));
    }
  }

  const host = blockEl.parentElement ?? rootEl;
  host.appendChild(clone);
  try {
    const cloneRect = clone.getBoundingClientRect();
    return measure(clone, cloneRect.width || containerWidth, cloneRect.left);
  } finally {
    clone.remove();
  }
}

/**
 * Measures exact visual-line split offsets and Z3-proved horizontal card/pointer
 * alignments for every comment anchor rendered inside a Read-mode message body.
 */
export function measureReadMessageCommentLayout(
  rootEl: HTMLElement,
  commentIds: readonly string[],
): MeasuredReadCommentLayout {
  const lineBreaks = new Map<string, number>();
  const alignments = new Map<string, InlineCommentAnchorAlignment>();
  if (commentIds.length === 0) return { lineBreaks, alignments };

  const rootRect = rootEl.getBoundingClientRect();
  if (rootRect.width <= 0) return { lineBreaks, alignments };

  // Group anchors by their owning block (or split-group representative) so each
  // block is measured at most once per pass.
  const blockAnchors = new Map<HTMLElement, string[]>();
  const unanchoredIds: string[] = [];

  for (const id of commentIds) {
    const spans = rootEl.querySelectorAll(`[data-comment-id="${escapeAttributeValue(id)}"]`);
    const lastSpan = spans.length > 0 ? spans[spans.length - 1]! : null;
    if (!lastSpan) {
      unanchoredIds.push(id);
      continue;
    }
    const owningBlock = findOwningLeafBlock(lastSpan, rootEl);
    if (!owningBlock) {
      const rect = lastNonEmptyClientRect(lastSpan);
      alignments.set(
        id,
        rect
          ? computeInlineCommentAlignment({
              hasAnchor: true,
              anchorLeft: rect.left - rootRect.left,
              anchorRight: rect.right - rootRect.left,
              containerWidth: rootRect.width,
            })
          : DEFAULT_INLINE_COMMENT_ALIGNMENT,
      );
      continue;
    }
    const splitGroup = owningBlock.dataset.commentSplitGroup;
    const representative =
      splitGroup && owningBlock.parentElement
        ? (owningBlock.parentElement.querySelector(
            `:scope > p[data-comment-split-group="${escapeAttributeValue(splitGroup)}"]`,
          ) as HTMLElement | null) ?? owningBlock
        : owningBlock;
    const list = blockAnchors.get(representative);
    if (list) list.push(id);
    else blockAnchors.set(representative, [id]);
  }

  for (const id of unanchoredIds) {
    alignments.set(id, DEFAULT_INLINE_COMMENT_ALIGNMENT);
  }

  for (const [blockEl, ids] of blockAnchors) {
    const tag = blockEl.tagName.toLowerCase();
    const canSplitBlock = tag === "p" || tag === "li";
    withUnsplitMeasurementBlock(blockEl, rootEl, (measureEl, containerWidth, containerLeft) => {
      for (const id of ids) {
        const spans = measureEl.querySelectorAll(`[data-comment-id="${escapeAttributeValue(id)}"]`);
        const lastSpan = spans.length > 0 ? spans[spans.length - 1]! : null;
        const anchorRect = lastSpan ? lastNonEmptyClientRect(lastSpan) : null;
        if (!lastSpan || !anchorRect) {
          alignments.set(id, DEFAULT_INLINE_COMMENT_ALIGNMENT);
          continue;
        }
        alignments.set(
          id,
          computeInlineCommentAlignment({
            hasAnchor: true,
            anchorLeft: anchorRect.left - containerLeft,
            anchorRight: anchorRect.right - containerLeft,
            containerWidth,
          }),
        );
        if (canSplitBlock) {
          const visual = findVisualLineEndOffsetInElement(measureEl, lastSpan, anchorRect.bottom);
          if (visual) {
            const decision = commentVisualLineSlotPos({
              canSplitBlock: true,
              anchorEndPos: visual.anchorEndOffset,
              lineEndPos: visual.lineEndOffset,
              blockEndPos: visual.totalLength,
              blockAfterPos: visual.totalLength,
            });
            if (decision.splitInline) {
              lineBreaks.set(id, decision.slotPos);
            }
          }
        }
      }
    });
  }

  return { lineBreaks, alignments };
}

export function areReadCommentLayoutsEqual(
  a: MeasuredReadCommentLayout,
  b: MeasuredReadCommentLayout,
): boolean {
  if (a.lineBreaks.size !== b.lineBreaks.size || a.alignments.size !== b.alignments.size) {
    return false;
  }
  for (const [key, val] of a.lineBreaks) {
    if (b.lineBreaks.get(key) !== val) return false;
  }
  for (const [key, val] of a.alignments) {
    const other = b.alignments.get(key);
    if (
      !other
      || other.cardLeft !== val.cardLeft
      || other.pointerLeft !== val.pointerLeft
      || other.showPointer !== val.showPointer
    ) {
      return false;
    }
  }
  return true;
}
