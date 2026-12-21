"use client";

import {
  commentInlineAnchorAlignment,
  commentVisualLineCompare,
  commentVisualLineSlotPos,
} from "@xmatrix/core-mbt";

export const INLINE_COMMENT_CARD_MAX_WIDTH_PX = 448;
export const INLINE_COMMENT_POINTER_INSET_PX = 18;
const INLINE_COMMENT_LINE_WRAP_TOLERANCE_PX = 2;

/**
 * Shared slot wrapper class resetting inherited block typography (e.g. inside
 * headings, blockquotes, lists, or bold/italic runs) so embedded comment cards
 * always render with clean body typography.
 */
export const INLINE_COMMENT_SLOT_CLASS_NAME =
  "block w-full font-sans text-[13px] font-normal not-italic leading-normal tracking-normal text-left whitespace-normal";

export const TABLE_COMMENT_ROW_CLASS_NAME = "bg-transparent! hover:bg-transparent!";

export const TABLE_COMMENT_CELL_CLASS_NAME =
  "p-0! max-w-none! w-auto! bg-transparent! border-b border-[color-mix(in_oklab,var(--border)_70%,transparent)] [tr:last-child>&]:border-b-0!";

export const TABLE_COMMENT_STICKY_CLASS_NAME = "sticky left-0 max-w-full box-border pb-1.5";

/** Scroll events do not bubble. Measure all cards in a scrolled table once per frame. */
export function observeCommentTableScroll(root: HTMLElement, measure: () => void): () => void {
  const win = root.ownerDocument.defaultView;
  if (!win) return () => {};
  let frame: number | undefined;
  const onScroll = ({ target }: Event) => {
    if (frame !== undefined || !(target instanceof win.Element)
      || !target.matches(".message-table-scroll, .page-table-scroll")) return;
    frame = win.requestAnimationFrame(() => {
      frame = undefined;
      measure();
    });
  };
  root.addEventListener("scroll", onScroll, true);
  return () => {
    root.removeEventListener("scroll", onScroll, true);
    if (frame !== undefined) win.cancelAnimationFrame(frame);
  };
}

const SKIP_MEASURE_SELECTOR =
  "[data-inline-comment-slot='true'], [data-page-cursor='true'], ul, ol";

export interface VisualBox {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface ElementContentBox {
  readonly left: number;
  readonly width: number;
}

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

type MeasuredBlockRun =
  | { readonly kind: "text"; readonly node: Text; readonly start: number; readonly end: number }
  | { readonly kind: "atomic"; readonly el: Element; readonly start: number; readonly end: number };

interface SlotBlockOwner {
  readonly blockEl: HTMLElement;
  readonly canSplit: boolean;
  /** True when `<xmatrix-comment-slot>` mounts inside `blockEl` (tight `<li>` / task-list body) rather than as its sibling. */
  readonly slotParentIsSelf: boolean;
}

export function escapeAttributeValue(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/gu, "\\$&");
}

export function compareVisualLineBoxes(ref: VisualBox, cand: VisualBox): -1 | 0 | 1 {
  return commentVisualLineCompare({
    refTop: ref.top,
    refBottom: ref.bottom,
    candTop: cand.top,
    candBottom: cand.bottom,
    edgeTolerance: INLINE_COMMENT_LINE_WRAP_TOLERANCE_PX,
  });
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

function toVisualBox(rect: DOMRect | VisualBox): VisualBox {
  return {
    left: rect.left,
    right: rect.right,
    top: rect.top,
    bottom: rect.bottom,
  };
}

function collectElementNonEmptyRects(element: Element): VisualBox[] {
  const out: VisualBox[] = [];
  const rects = element.getClientRects();
  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i];
    if (rect && (rect.width > 0 || rect.height > 0)) out.push(toVisualBox(rect));
  }
  if (out.length === 0) {
    const bounding = element.getBoundingClientRect();
    if (bounding.width > 0 || bounding.height > 0) out.push(toVisualBox(bounding));
  }
  return out;
}

function firstNonEmptyVisualBox(element: Element): VisualBox | null {
  const rects = collectElementNonEmptyRects(element);
  return rects[0] ?? null;
}

function lastNonEmptyVisualBox(element: Element): VisualBox | null {
  const rects = collectElementNonEmptyRects(element);
  return rects.length > 0 ? rects[rects.length - 1]! : null;
}

/**
 * Computes the exact union box of ALL highlighted fragments lying on the
 * highlight's final visual line (pure geometry; also directly unit-testable).
 *
 * Ensures highlights spanning inline marks (e.g. plain prose + `` `code` `` +
 * `**bold**` on the same visual line) align the card & upward pointer to the
 * full highlighted phrase on that line rather than only the final `<span>`.
 */
export function unionLastVisualLineBoxes(boxes: readonly VisualBox[]): VisualBox | null {
  if (boxes.length === 0) return null;
  let seed = boxes[0]!;
  for (let i = 1; i < boxes.length; i += 1) {
    const box = boxes[i]!;
    const cmp = compareVisualLineBoxes(seed, box);
    if (cmp > 0) {
      seed = box;
    } else if (cmp === 0 && (box.bottom - box.top) > (seed.bottom - seed.top)) {
      seed = box;
    }
  }
  let left = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const box of boxes) {
    if (compareVisualLineBoxes(seed, box) !== 0) continue;
    left = Math.min(left, box.left);
    right = Math.max(right, box.right);
    top = Math.min(top, box.top);
    bottom = Math.max(bottom, box.bottom);
  }
  if (!Number.isFinite(left) || !Number.isFinite(right)) return seed;
  return { left, right, top, bottom };
}

/**
 * Measures the full last-visual-line bounding box across every rendered
 * `[data-comment-id="..."]` span belonging to one comment anchor.
 */
export function measureAnchorLastVisualLine(spans: Iterable<Element>): VisualBox | null {
  const boxes: VisualBox[] = [];
  for (const span of spans) {
    boxes.push(...collectElementNonEmptyRects(span));
  }
  return unionLastVisualLineBoxes(boxes);
}

function parseCssPx(value: string | undefined): number {
  if (!value) return 0;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Measures the CSS content-box horizontal geometry of `element`, subtracting
 * borders and horizontal padding so `cardLeft` and `maxWidth` match the exact
 * coordinate frame of `marginLeft` / `100%` inside `<div data-inline-comment-slot>`.
 */
export function measureElementContentBox(element: Element): ElementContentBox {
  const rect = element.getBoundingClientRect();
  const win = element.ownerDocument?.defaultView;
  const style = win && typeof win.getComputedStyle === "function" ? win.getComputedStyle(element) : null;
  const insetLeft = parseCssPx(style?.borderLeftWidth) + parseCssPx(style?.paddingLeft);
  const insetRight = parseCssPx(style?.borderRightWidth) + parseCssPx(style?.paddingRight);
  return {
    left: rect.left + insetLeft,
    width: Math.max(0, rect.width - insetLeft - insetRight),
  };
}

function readAtomicHastLen(el: Element): number | null {
  const raw = el.getAttribute("data-hast-len");
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function collectBlockRuns(
  blockEl: Element,
  skipSelector = SKIP_MEASURE_SELECTOR,
): { readonly runs: readonly MeasuredBlockRun[]; readonly totalLength: number } {
  const runs: MeasuredBlockRun[] = [];
  let offset = 0;
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node as Text;
      const len = text.data.length;
      if (len > 0) {
        runs.push({ kind: "text", node: text, start: offset, end: offset + len });
        offset += len;
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (el !== blockEl && el.matches(skipSelector)) return;
    const atomicLen = el !== blockEl ? readAtomicHastLen(el) : null;
    if (atomicLen !== null) {
      runs.push({ kind: "atomic", el, start: offset, end: offset + atomicLen });
      offset += atomicLen;
      return;
    }
    for (let child = el.firstChild; child; child = child.nextSibling) {
      walk(child);
    }
  };
  walk(blockEl);
  return { runs, totalLength: offset };
}

function locateOffsetInRuns(
  runs: readonly MeasuredBlockRun[],
  charOffset: number,
): { readonly run: MeasuredBlockRun; readonly localOffset: number } | null {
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
      return { run, localOffset: charOffset - run.start };
    }
  }
  return null;
}

function measureDirectOffsetBox(
  range: Range,
  runs: readonly MeasuredBlockRun[],
  charOffset: number,
  edge: "start" | "end" = "start",
): VisualBox | null {
  const loc = locateOffsetInRuns(runs, charOffset);
  if (!loc) return null;
  if (loc.run.kind === "atomic") {
    return edge === "end" ? lastNonEmptyVisualBox(loc.run.el) : firstNonEmptyVisualBox(loc.run.el);
  }
  range.setStart(loc.run.node, loc.localOffset);
  range.setEnd(loc.run.node, loc.localOffset + 1);
  const rects = range.getClientRects();
  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i];
    if (rect && rect.height > 0 && rect.width > 0) return toVisualBox(rect);
  }
  const rect = range.getBoundingClientRect();
  return rect.height > 0 && rect.width > 0 ? toVisualBox(rect) : null;
}

function measureVisibleBoxAtOrAfter(
  range: Range,
  runs: readonly MeasuredBlockRun[],
  startOffset: number,
  totalLength: number,
): VisualBox | null {
  let idx = startOffset;
  while (idx < totalLength) {
    const loc = locateOffsetInRuns(runs, idx);
    if (!loc) return null;
    if (loc.run.kind === "atomic") {
      const box = firstNonEmptyVisualBox(loc.run.el);
      if (box) return box;
      idx = loc.run.end;
      continue;
    }
    const box = measureDirectOffsetBox(range, runs, idx, "start");
    if (box) return box;
    idx += 1;
  }
  return null;
}

function findAnchorEndOffsetInRuns(
  runs: readonly MeasuredBlockRun[],
  anchorSpans: readonly Element[],
): number | undefined {
  let endOffset: number | undefined;
  for (const run of runs) {
    const targetNode: Node = run.kind === "text" ? run.node : run.el;
    const matched = anchorSpans.some(
      (span) => span === targetNode || span.contains(targetNode) || (run.kind === "atomic" && run.el.contains(span)),
    );
    if (matched) {
      endOffset = run.end;
    }
  }
  return endOffset;
}

/**
 * Finds the exact HAST-aligned character offset inside `blockEl` where the
 * visual line containing `anchorSpans` ends (pushing only subsequent visual
 * lines below the comment card without breaking the highlighted line or
 * splitting inside an atomic reference/mention chip).
 */
export function findVisualLineEndOffsetInElement(
  blockEl: Element,
  anchorSpans: readonly Element[],
  anchorLineBox: VisualBox,
): { readonly anchorEndOffset: number; readonly lineEndOffset: number; readonly totalLength: number } | null {
  const doc = blockEl.ownerDocument;
  const { runs, totalLength } = collectBlockRuns(blockEl);
  if (totalLength === 0) return null;
  const anchorEndOffset = findAnchorEndOffsetInRuns(runs, anchorSpans);
  if (anchorEndOffset === undefined) return null;
  if (anchorEndOffset >= totalLength) {
    return { anchorEndOffset, lineEndOffset: totalLength, totalLength };
  }

  const range = doc.createRange();

  // Fast path: check if the trailing visible character/chip stays on the same visual line.
  let lastVisibleBox: VisualBox | null = null;
  for (let idx = totalLength - 1; idx >= anchorEndOffset; idx -= 1) {
    const loc = locateOffsetInRuns(runs, idx);
    if (!loc) continue;
    if (loc.run.kind === "atomic") {
      const box = lastNonEmptyVisualBox(loc.run.el);
      if (box) {
        lastVisibleBox = box;
        break;
      }
      idx = loc.run.start;
      continue;
    }
    const box = measureDirectOffsetBox(range, runs, idx, "end");
    if (box) {
      lastVisibleBox = box;
      break;
    }
  }
  if (!lastVisibleBox || compareVisualLineBoxes(anchorLineBox, lastVisibleBox) <= 0) {
    return { anchorEndOffset, lineEndOffset: totalLength, totalLength };
  }

  // Binary search for the first offset whose visible character/chip starts on a subsequent visual line.
  let lo = anchorEndOffset;
  let hi = totalLength - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const box = measureVisibleBoxAtOrAfter(range, runs, mid, totalLength);
    if (box && compareVisualLineBoxes(anchorLineBox, box) > 0) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }

  // Never split inside an atomic chip (`page:<id>`, `@mention`, etc.).
  const landed = locateOffsetInRuns(runs, lo);
  if (landed?.run.kind === "atomic" && lo > landed.run.start && lo < landed.run.end) {
    const chipStartBox = firstNonEmptyVisualBox(landed.run.el);
    lo = chipStartBox && compareVisualLineBoxes(anchorLineBox, chipStartBox) > 0
      ? landed.run.start
      : landed.run.end;
  }

  // Keep wrapping space/tab/newline attached to the upper visual line so the
  // continuation line never starts with a stray leading space or blank line.
  while (lo < totalLength) {
    const loc = locateOffsetInRuns(runs, lo);
    if (!loc || loc.run.kind !== "text") break;
    const ch = loc.run.node.data[loc.localOffset] ?? "";
    if (!/[ \t\r\n]/u.test(ch)) break;
    const direct = measureDirectOffsetBox(range, runs, lo, "start");
    if (!direct || compareVisualLineBoxes(anchorLineBox, direct) <= 0) {
      lo += 1;
      continue;
    }
    break;
  }

  return { anchorEndOffset, lineEndOffset: lo, totalLength };
}

function findOwningSlotBlock(anchorEl: Element, rootEl: HTMLElement): SlotBlockOwner | null {
  let cursor: Element | null = anchorEl.parentElement;
  while (cursor && cursor !== rootEl) {
    const tag = cursor.tagName.toLowerCase();
    if (tag === "p") {
      return { blockEl: cursor as HTMLElement, canSplit: true, slotParentIsSelf: false };
    }
    if (tag === "table") {
      const scrollWrapper =
        cursor.parentElement?.classList.contains("message-table-scroll")
        || cursor.parentElement?.classList.contains("page-table-scroll")
          ? cursor.parentElement
          : cursor;
      return { blockEl: scrollWrapper as HTMLElement, canSplit: false, slotParentIsSelf: true };
    }
    if (
      tag === "h1"
      || tag === "h2"
      || tag === "h3"
      || tag === "h4"
      || tag === "h5"
      || tag === "h6"
      || tag === "pre"
    ) {
      return { blockEl: cursor as HTMLElement, canSplit: false, slotParentIsSelf: false };
    }
    if (
      tag === "div"
      && cursor.parentElement?.tagName.toLowerCase() === "li"
      && (
        cursor.parentElement.classList.contains("task-list-item")
        || cursor.parentElement.classList.contains("page-task")
      )
    ) {
      return { blockEl: cursor as HTMLElement, canSplit: true, slotParentIsSelf: true };
    }
    if (tag === "li") {
      return { blockEl: cursor as HTMLElement, canSplit: true, slotParentIsSelf: true };
    }
    cursor = cursor.parentElement;
  }
  return null;
}

function hasDirectOwnedNonProseWidget(blockEl: HTMLElement): boolean {
  const walk = (node: Element): boolean => {
    for (let child = node.firstElementChild; child; child = child.nextElementSibling) {
      const tag = child.tagName.toLowerCase();
      if (tag === "ul" || tag === "ol") continue;
      if (
        child.getAttribute("data-inline-comment-slot") === "true"
        || child.getAttribute("data-page-cursor") === "true"
      ) {
        return true;
      }
      if (walk(child)) return true;
    }
    return false;
  };
  return walk(blockEl);
}

function stripNonProseDescendants(root: Element): void {
  const toRemove: Element[] = [];
  const walk = (node: Element): void => {
    for (let child = node.firstElementChild; child; child = child.nextElementSibling) {
      const tag = child.tagName.toLowerCase();
      if (
        tag === "ul"
        || tag === "ol"
        || child.getAttribute("data-inline-comment-slot") === "true"
        || child.getAttribute("data-page-cursor") === "true"
      ) {
        toRemove.push(child);
        continue;
      }
      walk(child);
    }
  };
  walk(root);
  for (const el of toRemove) el.remove();
}

function copyComputedTypography(source: HTMLElement, target: HTMLElement): void {
  const win = source.ownerDocument?.defaultView;
  if (!win || typeof win.getComputedStyle !== "function") return;
  const computed = win.getComputedStyle(source);
  target.style.fontFamily = computed.fontFamily;
  target.style.fontSize = computed.fontSize;
  target.style.fontWeight = computed.fontWeight;
  target.style.fontStyle = computed.fontStyle;
  target.style.lineHeight = computed.lineHeight;
  target.style.letterSpacing = computed.letterSpacing;
  target.style.wordSpacing = computed.wordSpacing;
  target.style.whiteSpace = computed.whiteSpace;
  target.style.overflowWrap = computed.overflowWrap;
  target.style.wordBreak = computed.wordBreak;
  target.style.textIndent = computed.textIndent;
}

function withUnsplitMeasurementBlock<T>(
  owner: SlotBlockOwner,
  rootEl: HTMLElement,
  measure: (
    measureEl: HTMLElement,
    slotWidth: number,
    anchorOriginLeft: number,
  ) => T,
): T {
  const { blockEl, slotParentIsSelf } = owner;
  const splitGroup = blockEl.dataset.commentSplitGroup;
  const tag = blockEl.tagName.toLowerCase();
  const blockBox = measureElementContentBox(blockEl);
  const slotContainer = slotParentIsSelf ? blockEl : (blockEl.parentElement ?? rootEl);
  const rawSlotBox = measureElementContentBox(slotContainer);
  const rootBox = measureElementContentBox(rootEl);
  const slotBox = rawSlotBox.width > 0 ? rawSlotBox : rootBox;
  const measureWidth = blockBox.width > 0 ? blockBox.width : slotBox.width;

  const isSplitParagraph = tag === "p" && Boolean(splitGroup);
  const needsStrippedClone = isSplitParagraph || (owner.canSplit && hasDirectOwnedNonProseWidget(blockEl));

  if (!needsStrippedClone) {
    return measure(blockEl, slotBox.width, slotBox.left);
  }

  const doc = rootEl.ownerDocument;
  const clone = doc.createElement(tag === "p" ? "p" : "div");
  clone.className = blockEl.className;
  copyComputedTypography(blockEl, clone);
  clone.style.position = "absolute";
  clone.style.visibility = "hidden";
  clone.style.pointerEvents = "none";
  clone.style.left = "0";
  clone.style.top = "0";
  clone.style.margin = "0";
  clone.style.padding = "0";
  clone.style.border = "0";
  clone.style.width = `${measureWidth}px`;
  clone.style.boxSizing = "content-box";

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
      clone.appendChild(child.cloneNode(true));
    }
  }
  stripNonProseDescendants(clone);

  const host = blockEl.parentElement ?? rootEl;
  host.appendChild(clone);
  try {
    const cloneRect = clone.getBoundingClientRect();
    // Map clone-local X coordinates directly into the real slot container's content frame:
    // `(anchorX - cloneRect.left) + (blockBox.left - slotBox.left) == anchorX - (cloneRect.left - (blockBox.left - slotBox.left))`.
    const anchorOriginLeft = cloneRect.left - (blockBox.left - slotBox.left);
    return measure(clone, slotBox.width || cloneRect.width, anchorOriginLeft);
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

  const rootBox = measureElementContentBox(rootEl);
  if (rootBox.width <= 0) return { lineBreaks, alignments };

  const blockAnchors = new Map<HTMLElement, { readonly owner: SlotBlockOwner; readonly ids: string[] }>();
  const unanchoredIds: string[] = [];

  for (const id of commentIds) {
    const spans = Array.from(rootEl.querySelectorAll(`[data-comment-id="${escapeAttributeValue(id)}"]`));
    const lastSpan = spans.length > 0 ? spans[spans.length - 1]! : null;
    if (!lastSpan) {
      unanchoredIds.push(id);
      continue;
    }
    const owner = findOwningSlotBlock(lastSpan, rootEl);
    if (!owner) {
      const anchorLine = measureAnchorLastVisualLine(spans);
      alignments.set(
        id,
        anchorLine
          ? computeInlineCommentAlignment({
              hasAnchor: true,
              anchorLeft: anchorLine.left - rootBox.left,
              anchorRight: anchorLine.right - rootBox.left,
              containerWidth: rootBox.width,
            })
          : DEFAULT_INLINE_COMMENT_ALIGNMENT,
      );
      continue;
    }
    const splitGroup = owner.blockEl.dataset.commentSplitGroup;
    const representative =
      splitGroup && owner.blockEl.parentElement
        ? (owner.blockEl.parentElement.querySelector(
            `:scope > p[data-comment-split-group="${escapeAttributeValue(splitGroup)}"]`,
          ) as HTMLElement | null) ?? owner.blockEl
        : owner.blockEl;
    const existing = blockAnchors.get(representative);
    if (existing) {
      existing.ids.push(id);
    } else {
      blockAnchors.set(representative, {
        owner: representative === owner.blockEl ? owner : { ...owner, blockEl: representative },
        ids: [id],
      });
    }
  }

  for (const id of unanchoredIds) {
    alignments.set(id, DEFAULT_INLINE_COMMENT_ALIGNMENT);
  }

  for (const { owner, ids } of blockAnchors.values()) {
    withUnsplitMeasurementBlock(owner, rootEl, (measureEl, slotWidth, anchorOriginLeft) => {
      if (slotWidth > 0) {
        const stickyHosts = owner.blockEl.querySelectorAll<HTMLElement>("[data-table-comment-sticky='true']");
        const widthPx = `${Math.round(slotWidth)}px`;
        for (const stickyHost of stickyHosts) {
          if (stickyHost.style.width !== widthPx) stickyHost.style.width = widthPx;
        }
      }
      for (const id of ids) {
        const spans = Array.from(measureEl.querySelectorAll(`[data-comment-id="${escapeAttributeValue(id)}"]`));
        const anchorLine = measureAnchorLastVisualLine(spans);
        if (spans.length === 0 || !anchorLine) {
          alignments.set(id, DEFAULT_INLINE_COMMENT_ALIGNMENT);
          continue;
        }
        alignments.set(
          id,
          computeInlineCommentAlignment({
            hasAnchor: true,
            anchorLeft: anchorLine.left - anchorOriginLeft,
            anchorRight: anchorLine.right - anchorOriginLeft,
            containerWidth: slotWidth,
          }),
        );
        if (owner.canSplit) {
          const visual = findVisualLineEndOffsetInElement(measureEl, spans, anchorLine);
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

export function mapsEqualAlignments(
  a: ReadonlyMap<string, InlineCommentAnchorAlignment>,
  b: ReadonlyMap<string, InlineCommentAnchorAlignment>,
): boolean {
  if (a.size !== b.size) return false;
  for (const [key, val] of a) {
    const other = b.get(key);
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

export function mapsEqualNumbers(
  a: ReadonlyMap<string, number>,
  b: ReadonlyMap<string, number>,
): boolean {
  if (a.size !== b.size) return false;
  for (const [key, val] of a) {
    if (b.get(key) !== val) return false;
  }
  return true;
}

export function areReadCommentLayoutsEqual(
  a: MeasuredReadCommentLayout,
  b: MeasuredReadCommentLayout,
): boolean {
  return mapsEqualNumbers(a.lineBreaks, b.lineBreaks) && mapsEqualAlignments(a.alignments, b.alignments);
}
