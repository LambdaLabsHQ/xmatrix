"use client";

import { commentInlineAnchorAlignment, commentVisualLineCompare, commentVisualLineSlotPos } from "@xmatrix/core-mbt";

export const INLINE_COMMENT_CARD_MAX_WIDTH_PX = 448;
export const INLINE_COMMENT_POINTER_INSET_PX = 18;
const INLINE_COMMENT_LINE_WRAP_TOLERANCE_PX = 2;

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
    if (frame !== undefined || !(target instanceof win.Element) || !target.matches(".message-table-scroll, .page-table-scroll")) return;
    frame = win.requestAnimationFrame(() => { frame = undefined; measure(); });
  };
  root.addEventListener("scroll", onScroll, true);
  return () => { root.removeEventListener("scroll", onScroll, true); if (frame !== undefined) win.cancelAnimationFrame(frame); };
}

/** Observes width changes (> 1px) on a comment host element; shared by Read and ProseMirror modes. */
export function observeCommentBoxResize(el: HTMLElement, onResize: () => void): () => void {
  if (typeof ResizeObserver === "undefined") return () => {};
  let lastWidth = Math.round(el.getBoundingClientRect().width);
  const observer = new ResizeObserver((entries) => {
    const width = Math.round(entries[0]?.contentRect.width ?? el.getBoundingClientRect().width);
    if (Math.abs(width - lastWidth) <= 1) return;
    lastWidth = width;
    onResize();
  });
  observer.observe(el);
  return () => observer.disconnect();
}

const SKIP_MEASURE_SELECTOR = "[data-inline-comment-slot='true'], [data-page-cursor='true'], ul, ol";
const NON_PROSE_ATTRS = ["data-inline-comment-slot", "data-page-cursor"] as const;
const TYPOGRAPHY_PROPS = [
  "fontFamily", "fontSize", "fontWeight", "fontStyle", "lineHeight",
  "letterSpacing", "wordSpacing", "whiteSpace", "overflowWrap", "wordBreak", "textIndent",
] as const;

export interface VisualBox { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number; }
export interface ElementContentBox { readonly left: number; readonly width: number; }
export interface InlineCommentAnchorAlignment { readonly cardLeft: number; readonly pointerLeft: number; readonly showPointer: boolean; }
export interface MeasuredReadCommentLayout { readonly lineBreaks: ReadonlyMap<string, number>; readonly alignments: ReadonlyMap<string, InlineCommentAnchorAlignment>; }

export const DEFAULT_INLINE_COMMENT_ALIGNMENT: InlineCommentAnchorAlignment = { cardLeft: 0, pointerLeft: 0, showPointer: false };
export const EMPTY_READ_COMMENT_LAYOUT: MeasuredReadCommentLayout = { lineBreaks: new Map(), alignments: new Map() };

type MeasuredBlockRun =
  | { readonly kind: "text"; readonly node: Text; readonly start: number; readonly end: number }
  | { readonly kind: "atomic"; readonly el: Element; readonly start: number; readonly end: number };

interface SlotBlockOwner {
  readonly blockEl: HTMLElement;
  readonly canSplit: boolean;
  readonly slotParentIsSelf: boolean;
}

export function escapeAttributeValue(value: string): string {
  return typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(value) : value.replace(/["\\]/gu, "\\$&");
}

export function compareVisualLineBoxes(ref: VisualBox, cand: VisualBox): -1 | 0 | 1 {
  return commentVisualLineCompare({
    refTop: ref.top, refBottom: ref.bottom, candTop: cand.top, candBottom: cand.bottom,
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
  const cardWidth = Math.min(containerWidth, Math.max(0, Math.round(input.cardWidth ?? INLINE_COMMENT_CARD_MAX_WIDTH_PX)));
  return commentInlineAnchorAlignment({
    hasAnchor: input.hasAnchor, anchorLeft: input.anchorLeft, anchorRight: input.anchorRight,
    containerWidth, cardWidth, pointerInset: INLINE_COMMENT_POINTER_INSET_PX,
  });
}

const toVisualBox = (r: DOMRect | VisualBox): VisualBox => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });

function collectElementNonEmptyRects(element: Element): VisualBox[] {
  const out: VisualBox[] = [];
  for (const r of Array.from(element.getClientRects())) {
    if (r.width > 0 || r.height > 0) out.push(toVisualBox(r));
  }
  if (out.length === 0) {
    const b = element.getBoundingClientRect();
    if (b.width > 0 || b.height > 0) out.push(toVisualBox(b));
  }
  return out;
}

export function unionLastVisualLineBoxes(boxes: readonly VisualBox[]): VisualBox | null {
  if (boxes.length === 0) return null;
  let seed = boxes[0]!;
  for (let i = 1; i < boxes.length; i += 1) {
    const box = boxes[i]!;
    const cmp = compareVisualLineBoxes(seed, box);
    if (cmp > 0 || (cmp === 0 && (box.bottom - box.top) > (seed.bottom - seed.top))) seed = box;
  }
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const box of boxes) {
    if (compareVisualLineBoxes(seed, box) !== 0) continue;
    left = Math.min(left, box.left);
    right = Math.max(right, box.right);
    top = Math.min(top, box.top);
    bottom = Math.max(bottom, box.bottom);
  }
  return Number.isFinite(left) && Number.isFinite(right) ? { left, right, top, bottom } : seed;
}

export function measureAnchorLastVisualLine(spans: Iterable<Element>): VisualBox | null {
  const boxes: VisualBox[] = [];
  for (const span of spans) boxes.push(...collectElementNonEmptyRects(span));
  return unionLastVisualLineBoxes(boxes);
}

const parseCssPx = (value: string | undefined): number => {
  const n = value ? Number.parseFloat(value) : 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function measureElementContentBox(element: Element): ElementContentBox {
  const rect = element.getBoundingClientRect();
  const win = element.ownerDocument?.defaultView;
  const style = win && typeof win.getComputedStyle === "function" ? win.getComputedStyle(element) : null;
  const insetLeft = parseCssPx(style?.borderLeftWidth) + parseCssPx(style?.paddingLeft);
  const insetRight = parseCssPx(style?.borderRightWidth) + parseCssPx(style?.paddingRight);
  return { left: rect.left + insetLeft, width: Math.max(0, rect.width - insetLeft - insetRight) };
}

function collectBlockRuns(blockEl: Element): { readonly runs: readonly MeasuredBlockRun[]; readonly totalLength: number } {
  const runs: MeasuredBlockRun[] = [];
  let offset = 0;
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node as Text;
      if (text.data.length > 0) { runs.push({ kind: "text", node: text, start: offset, end: offset + text.data.length }); offset += text.data.length; }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (el !== blockEl && el.matches(SKIP_MEASURE_SELECTOR)) return;
    const rawLen = el !== blockEl ? Number(el.getAttribute("data-hast-len")) : NaN;
    if (Number.isSafeInteger(rawLen) && rawLen > 0) {
      runs.push({ kind: "atomic", el, start: offset, end: offset + rawLen });
      offset += rawLen;
      return;
    }
    for (let child = el.firstChild; child; child = child.nextSibling) walk(child);
  };
  walk(blockEl);
  return { runs, totalLength: offset };
}

function locateOffsetInRuns(runs: readonly MeasuredBlockRun[], charOffset: number) {
  let lo = 0, hi = runs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const run = runs[mid]!;
    if (charOffset < run.start) hi = mid - 1;
    else if (charOffset >= run.end) lo = mid + 1;
    else return { run, localOffset: charOffset - run.start };
  }
  return null;
}

function measureDirectOffsetBox(range: Range, runs: readonly MeasuredBlockRun[], charOffset: number, edge: "start" | "end" = "start"): VisualBox | null {
  const loc = locateOffsetInRuns(runs, charOffset);
  if (!loc) return null;
  if (loc.run.kind === "atomic") {
    const rects = collectElementNonEmptyRects(loc.run.el);
    return edge === "end" ? (rects.at(-1) ?? null) : (rects[0] ?? null);
  }
  range.setStart(loc.run.node, loc.localOffset);
  range.setEnd(loc.run.node, loc.localOffset + 1);
  for (const r of Array.from(range.getClientRects())) if (r.height > 0 && r.width > 0) return toVisualBox(r);
  const b = range.getBoundingClientRect();
  return b.height > 0 && b.width > 0 ? toVisualBox(b) : null;
}

export function findVisualLineEndOffsetInElement(
  blockEl: Element,
  anchorSpans: readonly Element[],
  anchorLineBox: VisualBox,
): { readonly anchorEndOffset: number; readonly lineEndOffset: number; readonly totalLength: number } | null {
  const { runs, totalLength } = collectBlockRuns(blockEl);
  if (totalLength === 0) return null;
  let anchorEndOffset: number | undefined;
  for (const run of runs) {
    const node: Node = run.kind === "text" ? run.node : run.el;
    if (anchorSpans.some((s) => s === node || s.contains(node) || (run.kind === "atomic" && run.el.contains(s)))) anchorEndOffset = run.end;
  }
  if (anchorEndOffset === undefined) return null;
  if (anchorEndOffset >= totalLength) return { anchorEndOffset, lineEndOffset: totalLength, totalLength };

  const range = blockEl.ownerDocument.createRange();
  let lastVisibleBox: VisualBox | null = null;
  for (let idx = totalLength - 1; idx >= anchorEndOffset; idx -= 1) {
    const loc = locateOffsetInRuns(runs, idx);
    if (!loc) continue;
    const box = measureDirectOffsetBox(range, runs, idx, "end");
    if (box) { lastVisibleBox = box; break; }
    if (loc.run.kind === "atomic") idx = loc.run.start;
  }
  if (!lastVisibleBox || compareVisualLineBoxes(anchorLineBox, lastVisibleBox) <= 0) {
    return { anchorEndOffset, lineEndOffset: totalLength, totalLength };
  }

  let lo = anchorEndOffset, hi = totalLength - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    let box: VisualBox | null = null;
    for (let idx = mid; idx < totalLength && !box; ) {
      const loc = locateOffsetInRuns(runs, idx);
      if (!loc) break;
      box = measureDirectOffsetBox(range, runs, idx, "start");
      idx = loc.run.kind === "atomic" ? loc.run.end : idx + 1;
    }
    if (box && compareVisualLineBoxes(anchorLineBox, box) > 0) hi = mid;
    else lo = mid + 1;
  }

  const landed = locateOffsetInRuns(runs, lo);
  if (landed?.run.kind === "atomic" && lo > landed.run.start && lo < landed.run.end) {
    const chipBox = collectElementNonEmptyRects(landed.run.el)[0] ?? null;
    lo = chipBox && compareVisualLineBoxes(anchorLineBox, chipBox) > 0 ? landed.run.start : landed.run.end;
  }
  while (lo < totalLength) {
    const loc = locateOffsetInRuns(runs, lo);
    if (!loc || loc.run.kind !== "text" || !/[ \t\r\n]/u.test(loc.run.node.data[loc.localOffset] ?? "")) break;
    const direct = measureDirectOffsetBox(range, runs, lo, "start");
    if (!direct || compareVisualLineBoxes(anchorLineBox, direct) <= 0) lo += 1;
    else break;
  }
  return { anchorEndOffset, lineEndOffset: lo, totalLength };
}

function findOwningSlotBlock(anchorEl: Element, rootEl: HTMLElement): SlotBlockOwner | null {
  for (let cur = anchorEl.parentElement; cur && cur !== rootEl; cur = cur.parentElement) {
    const tag = cur.tagName.toLowerCase();
    if (tag === "p") return { blockEl: cur as HTMLElement, canSplit: true, slotParentIsSelf: false };
    if (tag === "table") {
      const p = cur.parentElement;
      const host = p?.classList.contains("message-table-scroll") || p?.classList.contains("page-table-scroll") ? p : cur;
      return { blockEl: host as HTMLElement, canSplit: false, slotParentIsSelf: true };
    }
    if (/^(?:h[1-6]|pre)$/u.test(tag)) return { blockEl: cur as HTMLElement, canSplit: false, slotParentIsSelf: false };
    if (tag === "li" || (tag === "div" && cur.parentElement?.tagName.toLowerCase() === "li"
      && (cur.parentElement.classList.contains("task-list-item") || cur.parentElement.classList.contains("page-task")))) {
      return { blockEl: cur as HTMLElement, canSplit: true, slotParentIsSelf: true };
    }
  }
  return null;
}

function collectNonProseWidgets(root: Element, includeNestedLists: boolean): Element[] {
  const found: Element[] = [];
  const walk = (node: Element) => {
    for (let child = node.firstElementChild; child; child = child.nextElementSibling) {
      const tag = child.tagName.toLowerCase();
      if (tag === "ul" || tag === "ol") {
        if (includeNestedLists) found.push(child);
        continue;
      }
      if (NON_PROSE_ATTRS.some((attr) => child.getAttribute(attr) === "true")) found.push(child);
      else walk(child);
    }
  };
  walk(root);
  return found;
}

function withUnsplitMeasurementBlock<T>(
  owner: SlotBlockOwner,
  rootEl: HTMLElement,
  measure: (measureEl: HTMLElement, slotWidth: number, anchorOriginLeft: number) => T,
): T {
  const { blockEl, slotParentIsSelf } = owner;
  const splitGroup = blockEl.dataset.commentSplitGroup;
  const tag = blockEl.tagName.toLowerCase();
  const blockBox = measureElementContentBox(blockEl);
  const rawSlotBox = measureElementContentBox(slotParentIsSelf ? blockEl : (blockEl.parentElement ?? rootEl));
  const slotBox = rawSlotBox.width > 0 ? rawSlotBox : measureElementContentBox(rootEl);
  const isSplitParagraph = tag === "p" && Boolean(splitGroup);
  if (!isSplitParagraph && !(owner.canSplit && collectNonProseWidgets(blockEl, false).length > 0)) {
    return measure(blockEl, slotBox.width, slotBox.left);
  }

  const clone = rootEl.ownerDocument.createElement(tag === "p" ? "p" : "div");
  clone.className = blockEl.className;
  const win = blockEl.ownerDocument?.defaultView;
  if (win && typeof win.getComputedStyle === "function") {
    const computed = win.getComputedStyle(blockEl);
    for (const prop of TYPOGRAPHY_PROPS) clone.style[prop] = computed[prop];
  }
  Object.assign(clone.style, {
    position: "absolute", visibility: "hidden", pointerEvents: "none", left: "0", top: "0",
    margin: "0", padding: "0", border: "0", width: `${blockBox.width > 0 ? blockBox.width : slotBox.width}px`, boxSizing: "content-box",
  });
  const host = blockEl.parentElement ?? rootEl;
  const sources = isSplitParagraph && splitGroup
    ? Array.from(host.querySelectorAll(`:scope > p[data-comment-split-group="${escapeAttributeValue(splitGroup)}"]`))
    : [blockEl];
  for (const src of sources) {
    for (let child = src.firstChild; child; child = child.nextSibling) clone.appendChild(child.cloneNode(true));
  }
  for (const el of collectNonProseWidgets(clone, true)) el.remove();

  host.appendChild(clone);
  try {
    const cloneRect = clone.getBoundingClientRect();
    return measure(clone, slotBox.width || cloneRect.width, cloneRect.left - (blockBox.left - slotBox.left));
  } finally {
    clone.remove();
  }
}

export function measureReadMessageCommentLayout(rootEl: HTMLElement, commentIds: readonly string[]): MeasuredReadCommentLayout {
  const lineBreaks = new Map<string, number>();
  const alignments = new Map<string, InlineCommentAnchorAlignment>();
  if (commentIds.length === 0) return { lineBreaks, alignments };
  const rootBox = measureElementContentBox(rootEl);
  if (rootBox.width <= 0) return { lineBreaks, alignments };

  const blockAnchors = new Map<HTMLElement, { readonly owner: SlotBlockOwner; readonly ids: string[] }>();
  for (const id of commentIds) {
    const spans = Array.from(rootEl.querySelectorAll(`[data-comment-id="${escapeAttributeValue(id)}"]`));
    const lastSpan = spans.at(-1);
    if (!lastSpan) { alignments.set(id, DEFAULT_INLINE_COMMENT_ALIGNMENT); continue; }
    const owner = findOwningSlotBlock(lastSpan, rootEl);
    if (!owner) {
      const anchorLine = measureAnchorLastVisualLine(spans);
      alignments.set(id, anchorLine ? computeInlineCommentAlignment({
        hasAnchor: true, anchorLeft: anchorLine.left - rootBox.left, anchorRight: anchorLine.right - rootBox.left, containerWidth: rootBox.width,
      }) : DEFAULT_INLINE_COMMENT_ALIGNMENT);
      continue;
    }
    const splitGroup = owner.blockEl.dataset.commentSplitGroup;
    const rep = splitGroup && owner.blockEl.parentElement
      ? (owner.blockEl.parentElement.querySelector<HTMLElement>(`:scope > p[data-comment-split-group="${escapeAttributeValue(splitGroup)}"]`) ?? owner.blockEl)
      : owner.blockEl;
    const entry = blockAnchors.get(rep);
    if (entry) entry.ids.push(id);
    else blockAnchors.set(rep, { owner: rep === owner.blockEl ? owner : { ...owner, blockEl: rep }, ids: [id] });
  }

  for (const { owner, ids } of blockAnchors.values()) {
    withUnsplitMeasurementBlock(owner, rootEl, (measureEl, slotWidth, anchorOriginLeft) => {
      if (slotWidth > 0) {
        const widthPx = `${Math.round(slotWidth)}px`;
        for (const sticky of owner.blockEl.querySelectorAll<HTMLElement>("[data-table-comment-sticky='true']")) {
          if (sticky.style.width !== widthPx) sticky.style.width = widthPx;
        }
      }
      for (const id of ids) {
        const spans = Array.from(measureEl.querySelectorAll(`[data-comment-id="${escapeAttributeValue(id)}"]`));
        const anchorLine = measureAnchorLastVisualLine(spans);
        if (!anchorLine) { alignments.set(id, DEFAULT_INLINE_COMMENT_ALIGNMENT); continue; }
        alignments.set(id, computeInlineCommentAlignment({
          hasAnchor: true, anchorLeft: anchorLine.left - anchorOriginLeft, anchorRight: anchorLine.right - anchorOriginLeft, containerWidth: slotWidth,
        }));
        if (owner.canSplit) {
          const visual = findVisualLineEndOffsetInElement(measureEl, spans, anchorLine);
          const decision = visual && commentVisualLineSlotPos({
            canSplitBlock: true, anchorEndPos: visual.anchorEndOffset, lineEndPos: visual.lineEndOffset,
            blockEndPos: visual.totalLength, blockAfterPos: visual.totalLength,
          });
          if (decision?.splitInline) lineBreaks.set(id, decision.slotPos);
        }
      }
    });
  }
  return { lineBreaks, alignments };
}

export function mapsEqualAlignments(a: ReadonlyMap<string, InlineCommentAnchorAlignment>, b: ReadonlyMap<string, InlineCommentAnchorAlignment>): boolean {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) {
    const o = b.get(k);
    if (!o || o.cardLeft !== v.cardLeft || o.pointerLeft !== v.pointerLeft || o.showPointer !== v.showPointer) return false;
  }
  return true;
}

export function mapsEqualNumbers(a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): boolean {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (b.get(k) !== v) return false;
  return true;
}

export function areReadCommentLayoutsEqual(a: MeasuredReadCommentLayout, b: MeasuredReadCommentLayout): boolean {
  return mapsEqualNumbers(a.lineBreaks, b.lineBreaks) && mapsEqualAlignments(a.alignments, b.alignments);
}
