import { pageDocBlocks } from "@xmatrix/protocol/page-document";
import type { EditorView } from "prosemirror-view";

const PAGE_HEADING_TOP_OFFSET_PX = 16;

/** Target describing the exact section and/or focused prose lines to bring into view when opening a Memory page. */
export interface PageFocusTarget {
  readonly pageId: string;
  /** Section heading slug (`""` for document preamble or whole-page search). */
  readonly blockId: string;
  /** Plain-text snippets of changed/focused lines (e.g. from PageEditCard diff glimpses). */
  readonly focusTexts?: readonly string[];
  /** Alignment preference: `"center"` for deep-link focus jumps, `"start"` for outline jumps. */
  readonly align?: "center" | "start";
  /** Scroll behavior: `"instant"` for pre-paint open positioning, `"smooth"` for in-page navigation. */
  readonly behavior?: "instant" | "smooth";
  /** Monotonic sequence so repeated opens to the same target always re-trigger. */
  readonly seq: number;
}

export interface PageFocusResolution {
  readonly element: HTMLElement;
  readonly kind: "focus" | "heading";
}

const REFERENCE_TOKEN_RE = /\b(?:page|channel):[0-9a-f-]{8,}(?:#[^\s.,;:!?)]+)?|\brequest:[a-zA-Z0-9_-]+/giu;
const FOCUS_HIGHLIGHT_ATTR = "data-page-focus-target";
const FOCUS_HIGHLIGHT_MS = 1800;

const highlightTimers = new WeakMap<HTMLElement, number>();

/**
 * Normalizes raw Markdown diff lines or rendered DOM text into a stable comparison string:
 * strips list markers, task checkboxes, Markdown formatting, and collapses whitespace.
 */
export function normalizePageFocusText(text: string): string {
  return text
    .replace(/^\s*(?:>\s*)+/gu, "")
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/u, "")
    .replace(/^\[[ xX]\]\s+/u, "")
    .replace(/`+/gu, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/gu, "$1")
    .replace(/[*_~>#]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
}

/**
 * Extracts normalized search needles from raw diff lines.
 * When a line embeds `page:<uuid>` / `channel:<uuid>` tokens (which render as title chips in DOM),
 * we also extract the surrounding plain-text clauses so the rendered block still matches reliably.
 */
export function buildPageFocusNeedles(focusTexts: readonly string[] | undefined): string[] {
  if (!focusTexts?.length) return [];
  const raw: string[] = [];
  for (const snippet of focusTexts) {
    const full = normalizePageFocusText(snippet);
    if (full.length >= 3) raw.push(full);
    if (REFERENCE_TOKEN_RE.test(snippet)) {
      REFERENCE_TOKEN_RE.lastIndex = 0;
      const fragments = snippet
        .split(REFERENCE_TOKEN_RE)
        .map(normalizePageFocusText)
        .filter((part) => part.length >= 4)
        .sort((a, b) => b.length - a.length);
      if (fragments[0]) raw.push(fragments[0]);
    }
  }
  if (raw.length === 0) {
    for (const snippet of focusTexts) {
      const full = normalizePageFocusText(snippet);
      if (full.length > 0) raw.push(full);
    }
  }
  return [...new Set(raw)];
}

function headingDepth(element: Element | undefined): number {
  if (!element) return 0;
  const match = /^H([1-6])$/u.exec(element.tagName);
  return match ? Number(match[1]) : 0;
}

function matchesFocusNeedles(haystack: string, needles: readonly string[]): boolean {
  if (!haystack) return false;
  return needles.some((needle) =>
    haystack.includes(needle) || (haystack.length >= 12 && needle.includes(haystack)),
  );
}

/**
 * Collects fine-grained readable elements inside a top-level block so long lists, tables,
 * and blockquotes jump directly to the exact changed item/row instead of only the container.
 */
function collectFocusableUnits(block: HTMLElement): HTMLElement[] {
  const tag = block.tagName;
  if (tag === "UL" || tag === "OL") {
    const items = Array.from(block.querySelectorAll<HTMLElement>("li"));
    return items.length > 0 ? items : [block];
  }
  if (tag === "TABLE" || block.classList.contains("message-table-scroll") || block.classList.contains("page-table-scroll")) {
    const rows = Array.from(block.querySelectorAll<HTMLElement>("tr"));
    return rows.length > 0 ? rows : [block];
  }
  if (tag === "BLOCKQUOTE") {
    const inner = Array.from(block.querySelectorAll<HTMLElement>("p, li, pre"));
    return inner.length > 0 ? inner : [block];
  }
  return [block];
}

function findMatchingElementInRange(
  children: readonly Element[],
  startIdx: number,
  endIdx: number,
  needles: readonly string[],
): HTMLElement | null {
  if (needles.length === 0 || startIdx >= endIdx) return null;
  for (let i = startIdx; i < endIdx; i += 1) {
    const child = children[i];
    if (!(child instanceof HTMLElement)) continue;
    const units = collectFocusableUnits(child);
    let bestNested: HTMLElement | null = null;
    for (const unit of units) {
      const haystack = normalizePageFocusText(unit.textContent ?? "");
      if (!matchesFocusNeedles(haystack, needles)) continue;
      // Prefer the deepest/most specific nested list item when a parent `<li>` wraps a child `<ul><li>`.
      if (bestNested && bestNested.contains(unit)) {
        bestNested = unit;
      } else if (!bestNested) {
        bestNested = unit;
      }
    }
    if (bestNested) return bestNested;
  }
  return null;
}

/**
 * Resolves the most specific DOM element in a rendered `.page-document` (`PageDocumentStatic`
 * or `PageEditor`) matching `(blockId, focusTexts)`.
 *
 * Precedence:
 * 1. Exact matching paragraph / list item / table row inside `blockId`'s direct block range.
 * 2. Exact matching unit inside `blockId`'s full section (including child subheadings).
 * 3. `blockId`'s section heading itself.
 * 4. For preamble / whole-page targets (`blockId === ""`), matching unit in preamble then full doc.
 */
export function resolvePageFocusElement(
  root: HTMLElement,
  headings: ReadonlyMap<string, Element>,
  target: Pick<PageFocusTarget, "blockId" | "focusTexts">,
): PageFocusResolution | null {
  const children = Array.from(root.children);
  const needles = buildPageFocusNeedles(target.focusTexts);

  if (target.blockId) {
    const heading = headings.get(target.blockId);
    if (heading instanceof HTMLElement) {
      const startIdx = children.indexOf(heading);
      if (startIdx >= 0 && needles.length > 0) {
        const startDepth = headingDepth(heading);
        let nextAnyHeadingIdx = children.length;
        let nextSectionEndIdx = children.length;
        for (let i = startIdx + 1; i < children.length; i += 1) {
          const depth = headingDepth(children[i]);
          if (depth === 0) continue;
          if (nextAnyHeadingIdx === children.length) nextAnyHeadingIdx = i;
          if (startDepth > 0 && depth <= startDepth) {
            nextSectionEndIdx = i;
            break;
          }
        }
        const directMatch = findMatchingElementInRange(children, startIdx + 1, nextAnyHeadingIdx, needles);
        if (directMatch) return { element: directMatch, kind: "focus" };
        if (nextSectionEndIdx > nextAnyHeadingIdx) {
          const sectionMatch = findMatchingElementInRange(children, nextAnyHeadingIdx, nextSectionEndIdx, needles);
          if (sectionMatch) return { element: sectionMatch, kind: "focus" };
        }
      }
      return { element: heading, kind: "heading" };
    }
  }

  if (needles.length > 0) {
    let firstHeadingIdx = children.length;
    for (let i = 0; i < children.length; i += 1) {
      if (headingDepth(children[i]) > 0) {
        firstHeadingIdx = i;
        break;
      }
    }
    if (firstHeadingIdx > 0) {
      const preambleMatch = findMatchingElementInRange(children, 0, firstHeadingIdx, needles);
      if (preambleMatch) return { element: preambleMatch, kind: "focus" };
    }
    const wholeDocMatch = findMatchingElementInRange(children, 0, children.length, needles);
    if (wholeDocMatch) return { element: wholeDocMatch, kind: "focus" };
  }

  return null;
}

/** Collects `blockId -> heading DOM Element` from a live ProseMirror `EditorView`. */
export function collectEditorHeadings(view: EditorView): Map<string, Element> {
  const map = new Map<string, Element>();
  for (const block of pageDocBlocks(view.state.doc)) {
    const dom = view.nodeDOM(block.pos);
    if (dom instanceof Element) map.set(block.id, dom);
  }
  return map;
}

/** Applies a transient warm-paper focus highlight without touching diff markers (`ins`/`del`/`data-change`). */
export function pulsePageFocusElement(element: HTMLElement): void {
  const existing = highlightTimers.get(element);
  if (existing !== undefined) {
    window.clearTimeout(existing);
    highlightTimers.delete(element);
  }
  element.removeAttribute(FOCUS_HIGHLIGHT_ATTR);
  element.setAttribute(FOCUS_HIGHLIGHT_ATTR, "true");
  const reducedMotion = typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reducedMotion && typeof element.animate === "function") {
    const tint = "color-mix(in oklch, var(--m-ink-attention, var(--primary)) 16%, transparent)";
    const midTint = "color-mix(in oklch, var(--m-ink-attention, var(--primary)) 9%, transparent)";
    element.animate(
      [
        { backgroundColor: tint, boxShadow: `-8px 0 0 ${tint}, 8px 0 0 ${tint}`, borderRadius: "5px" },
        { backgroundColor: midTint, boxShadow: `-8px 0 0 ${midTint}, 8px 0 0 ${midTint}`, borderRadius: "5px", offset: 0.65 },
        { backgroundColor: "transparent", boxShadow: "-8px 0 0 transparent, 8px 0 0 transparent", borderRadius: "5px" },
      ],
      { duration: FOCUS_HIGHLIGHT_MS, easing: "ease-out" },
    );
  }
  const timer = window.setTimeout(() => {
    element.removeAttribute(FOCUS_HIGHLIGHT_ATTR);
    highlightTimers.delete(element);
  }, FOCUS_HIGHLIGHT_MS);
  highlightTimers.set(element, timer);
}

/**
 * Scrolls `scrollContainer` so the resolved focus element lands immediately in the reader's
 * visual sweet spot. Defaults to synchronous `scrollTop` assignment (`behavior: "instant"`) so
 * calling inside `useLayoutEffect` paints Frame 1 already at the target with zero scroll-from-top flash.
 */
export function positionPageFocusElement(
  element: HTMLElement,
  scrollContainer: HTMLElement | null,
  options: {
    readonly kind: "focus" | "heading";
    readonly align?: "center" | "start";
    readonly behavior?: "instant" | "smooth";
    readonly highlight?: boolean;
  },
): void {
  const behavior = options.behavior ?? "instant";
  if (scrollContainer) {
    const containerBox = scrollContainer.getBoundingClientRect();
    const elementBox = element.getBoundingClientRect();
    let desiredTop: number;
    if (options.align === "start") {
      desiredTop = containerBox.top + PAGE_HEADING_TOP_OFFSET_PX;
    } else if (options.kind === "heading") {
      desiredTop = containerBox.top + Math.min(88, Math.max(20, containerBox.height * 0.18));
    } else {
      desiredTop = containerBox.top + Math.min(
        containerBox.height * 0.3,
        Math.max(24, (containerBox.height - elementBox.height) / 2),
      );
    }
    const maxScroll = Math.max(0, scrollContainer.scrollHeight - scrollContainer.clientHeight);
    const nextScrollTop = Math.max(0, Math.min(maxScroll, scrollContainer.scrollTop + (elementBox.top - desiredTop)));
    if (Math.abs(nextScrollTop - scrollContainer.scrollTop) >= 0.5) {
      if (behavior === "smooth" && typeof scrollContainer.scrollTo === "function") {
        scrollContainer.scrollTo({ top: nextScrollTop, behavior: "smooth" });
      } else {
        scrollContainer.scrollTop = nextScrollTop;
      }
    }
  } else {
    element.scrollIntoView({
      block: options.align === "start" ? "start" : "center",
      behavior: behavior === "smooth" ? "smooth" : "auto",
    });
  }
  if (options.highlight) {
    pulsePageFocusElement(element);
  }
}
