import { cursorIntersectSpan, cursorRowFlagLimit } from "@xmatrix/core-mbt";
import { layoutMobileCursorRail } from "../dashboard/mobile-cursor-rail-layout";
import { readActiveGlideOffset } from "../dashboard/use-working-cursor";
import { layoutOffscreenCursorOffsets } from "../dashboard/working-cursor-state";
import { createCursorFlagMotion } from "./cursor-flag-motion";

export type CaretLinePlacement = "single-line-end" | "wrapped-line-end" | "mid-line";

interface FlagAnchor {
  readonly flag: HTMLElement;
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly linePlacement: CaretLinePlacement;
  readonly lineTextRight: number;
  readonly width: number;
  readonly wasFallbackHidden: boolean;
}

export const FLOATING_CURSOR_GAP_PX = 6;
const GAP = FLOATING_CURSOR_GAP_PX;

const SCROLL_CLIP_SELECTOR = ".message-table-scroll, .page-table-scroll, pre";
const CARD_CLIP_SELECTOR =
  "[data-reduction-request-card], .page-comment-card, .page-comment-box, .app-paper-card, [data-cursor-bounds='card']";
const PROSE_CLIP_SELECTOR =
  ".page-document, [data-message-row-content], [data-block-attached-cursors], [data-cursor-bounds='prose']";

function parsePixelLimit(raw: string): number | null {
  if (!raw) return null;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/**
 * Computes per-flag horizontal width ceilings (px) for a single line of colliding
 * cursor flags inside `availWidth` px. Short flags keep their natural width and
 * donate unused budget to longer peers on the same line, while every combination
 * is guaranteed to fit within `availWidth` without overflowing the container.
 */
export function computeFloatingFlagLimits(
  items: readonly { readonly width: number; readonly prevLimit?: number | null }[],
  availWidth: number,
  gap = GAP,
): readonly number[] {
  const count = items.length;
  if (count === 0) return [];
  const avail = Math.max(0, Math.floor(availWidth));
  const baseLimit = cursorRowFlagLimit(avail, count, gap);
  if (count === 1) return [baseLimit];

  const demands = items.map(({ width, prevLimit }) => {
    const measured = Math.ceil(Math.max(0, width));
    const wasClamped = prevLimit != null && Number.isFinite(prevLimit) && measured >= prevLimit - 1;
    return wasClamped ? avail : measured;
  });

  const order = items.map((_, index) => index).sort((a, b) => demands[a]! - demands[b]! || a - b);
  const limits = Array.from({ length: count }, () => baseLimit);
  let remainingWidth = avail;
  let remainingCount = count;

  for (const index of order) {
    const share = cursorRowFlagLimit(remainingWidth, remainingCount, gap);
    const demand = demands[index]!;
    if (demand <= share) {
      // Keep `--cursor-flag-limit` at least `share` so internal label truncation ratios
      // never squeeze short names, while lending unused pixels to longer peers.
      limits[index] = Math.max(baseLimit, share);
      remainingWidth = Math.max(0, remainingWidth - demand - gap);
    } else {
      limits[index] = share;
      remainingWidth = Math.max(0, remainingWidth - share - gap);
    }
    remainingCount -= 1;
  }

  return limits;
}

export interface FloatingFlagRowInput {
  readonly x: number;
  readonly width: number;
}

/**
 * Computes per-flag `--cursor-flag-left` offsets (px relative to each caret's X)
 * given precomputed per-flag width ceilings and measured widths so colliding flags
 * stay strictly inside `[left, left + availWidth]`.
 */
export function packFloatingFlagOffsets(
  items: readonly FloatingFlagRowInput[],
  limits: readonly number[],
  left: number,
  availWidth: number,
  gap = GAP,
): readonly number[] {
  if (items.length === 0) return [];
  const avail = Math.max(0, Math.floor(availWidth));
  const { offsets } = layoutOffscreenCursorOffsets(
    items.map(({ x, width: itemWidth }, index) => ({
      key: String(index),
      anchorX: x - left + 6.5,
      width: Math.min(limits[index] ?? avail, Math.ceil(Math.max(0, itemWidth))),
    })),
    avail,
    { gapPx: gap },
  );
  return items.map(({ x }, index) => (offsets.get(String(index)) ?? 0) + left - x);
}

export interface BoundingBoxCandidate {
  readonly left: number;
  readonly right: number;
  readonly inset: number;
}

/**
 * Intersects an outer visible span `[scopeLeft, scopeRight]` with zero or more
 * enclosing container boxes (comment card, horizontal scrollport, paper card,
 * prose column) using the Z3-verified `cursorIntersectSpan` core.
 */
export function resolveConstrainedRowSpan(
  scopeLeft: number,
  scopeRight: number,
  containers: readonly BoundingBoxCandidate[],
): { readonly left: number; readonly right: number; readonly width: number } {
  let left = Math.ceil(scopeLeft);
  let right = Math.floor(scopeRight);
  for (const box of containers) {
    const span = cursorIntersectSpan(
      left,
      right,
      Math.ceil(box.left),
      Math.floor(box.right),
      box.inset,
    );
    left = span.left;
    right = span.right;
  }
  return { left, right, width: Math.max(0, right - left) };
}

function resolveCaretBounds(
  caret: Element,
  scope: HTMLElement,
  scopeLeft: number,
  scopeRight: number,
  scaleX: number,
): {
  readonly clip: Element | null;
  readonly left: number;
  readonly width: number;
  readonly containers: readonly Element[];
} {
  let clip: Element | null = null;
  const containers: Element[] = [];
  const candidates: BoundingBoxCandidate[] = [];

  let node: Element | null = caret.parentElement;
  while (node && node !== scope && scope.contains(node)) {
    const isScrollOrCard = node.matches(SCROLL_CLIP_SELECTOR) || node.matches(CARD_CLIP_SELECTOR);
    const isProse = !isScrollOrCard && node.matches(PROSE_CLIP_SELECTOR);
    if (isScrollOrCard || isProse) {
      if (!clip) clip = node;
      containers.push(node);
      const rect = node.getBoundingClientRect();
      candidates.push({
        left: rect.left / scaleX,
        right: rect.right / scaleX,
        inset: isScrollOrCard ? GAP : 0,
      });
    }
    node = node.parentElement;
  }

  const span = resolveConstrainedRowSpan(scopeLeft, scopeRight, candidates);
  return { clip, left: span.left, width: span.width, containers };
}

export const AVATAR_FLAG_SIZE = 24;
export const MIN_LABEL_WIDTH = 88;
export const MIN_MARGIN_LABEL_WIDTH = 72;
export const MIN_MOBILE_LABEL_WIDTH = 72;
export const MOBILE_RAIL_RESERVE_PX = 38;

export interface DesktopMarginMode {
  readonly mode: "label" | "avatar";
  readonly limit: number;
  readonly left: number;
}

/**
 * Chooses how a desktop margin-docked collaborator renders to the right of prose:
 * expands into the full solid nameplate whenever the right margin holds at least
 * `MIN_MARGIN_LABEL_WIDTH` px, and falls back to the 24px clickable avatar only when the
 * right margin is too narrow.
 */
export function resolveDesktopMarginMode(
  rowRight: number,
  outerRight: number,
  gap = GAP,
): DesktopMarginMode {
  const marginLeft = rowRight + gap;
  const avail = Math.max(0, Math.floor(outerRight - marginLeft));
  if (avail >= MIN_MARGIN_LABEL_WIDTH) {
    return { mode: "label", limit: avail, left: marginLeft };
  }
  const left = avail >= AVATAR_FLAG_SIZE
    ? marginLeft
    : Math.max(rowRight, Math.floor(outerRight - AVATAR_FLAG_SIZE));
  return { mode: "avatar", limit: AVATAR_FLAG_SIZE, left };
}

export interface MobileRowDecision {
  readonly inline: boolean;
  readonly availRight: number;
}

/**
 * Decides whether a mobile line-end group of cursor flags fits inline in the trailing
 * blank space without overlapping text or any nearby `MobileCursorRail` avatar.
 */
export function decideMobileInlineRow(params: {
  readonly start: number;
  readonly rowRight: number;
  readonly outerRight: number;
  readonly flagCount: number;
  readonly isCardOrScroll: boolean;
  readonly reserveRail: boolean;
  readonly maxRightClamp?: number | null;
  readonly gap?: number;
}): MobileRowDecision {
  const gap = params.gap ?? GAP;
  let availRight = params.isCardOrScroll
    ? params.rowRight
    : (params.reserveRail ? Math.min(params.rowRight, params.outerRight - MOBILE_RAIL_RESERVE_PX) : params.outerRight);
  if (params.maxRightClamp != null && Number.isFinite(params.maxRightClamp)) {
    availRight = Math.min(availRight, params.maxRightClamp);
  }
  const width = Math.max(0, availRight - params.start);
  const inline = params.flagCount > 0
    && cursorRowFlagLimit(width, params.flagCount, gap) >= MIN_MOBILE_LABEL_WIDTH;
  return { inline, availRight };
}

function measureCaretLineTextRight(
  caret: HTMLElement,
  block: Element,
  caretX: number,
  caretY: number,
  caretHeight: number,
  scaleX: number,
  scaleY: number,
): number {
  const yMid = caretY + caretHeight / 2;
  let maxRight = caretX;
  const recordRect = (r: DOMRect) => {
    if (r.width <= 0 || r.height <= 0) return;
    const top = r.top / scaleY;
    const bottom = r.bottom / scaleY;
    if (yMid >= top - 2 && yMid <= bottom + 2) {
      maxRight = Math.max(maxRight, r.right / scaleX);
    }
  };
  const range = block.ownerDocument.createRange();
  const walk = (parent: Node) => {
    for (let child = parent.firstChild; child; child = child.nextSibling) {
      if (child === caret) continue;
      if (child instanceof Element) {
        if (child.matches("[data-working-cursor-caret], .ProseMirror-trailingBreak, .ProseMirror-separator")) {
          continue;
        }
        if (child !== block && child.matches("ul, ol, p, blockquote, pre, table")) continue;
        if (child.childNodes.length > 0 && !child.matches("img, svg, input, button, br")) {
          walk(child);
          continue;
        }
        recordRect(child.getBoundingClientRect());
      } else if (child.nodeType === Node.TEXT_NODE && child.nodeValue && child.nodeValue.length > 0) {
        range.selectNodeContents(child);
        for (const r of Array.from(range.getClientRects())) {
          recordRect(r);
        }
      }
    }
  };
  walk(block);
  range.detach?.();
  return maxRight;
}

// Classify whether the caret sits at the end of a single line, at the end of a
// wrapped block's last line, or mid-line, and measure the rightmost ink on the
// caret's visual line so nameplates can expand into the blank space to its right
// without ever covering a single character of text.
function inspectCaretLine(
  caret: HTMLElement,
  caretX: number,
  caretY: number,
  height: number,
  scaleX: number,
  scaleY: number,
): { readonly linePlacement: CaretLinePlacement; readonly lineTextRight: number } {
  if (caret.parentElement?.matches('[data-cursor-bounds="prose"], [data-block-attached-cursors], [data-working-cursor-strip]')) {
    return { linePlacement: "single-line-end", lineTextRight: caretX };
  }
  const block = caret.closest("p, h1, h2, h3, h4, h5, h6, li");
  if (!block) return { linePlacement: "mid-line", lineTextRight: caretX };
  const lineTextRight = measureCaretLineTextRight(caret, block, caretX, caretY, height, scaleX, scaleY);
  let hasFollowingContent = false;
  for (let node: Node | null = caret; node && node !== block; node = node.parentNode) {
    for (let next = node.nextSibling; next; next = next.nextSibling) {
      if (next instanceof Element && next.matches("[data-working-cursor-caret], .ProseMirror-trailingBreak, .ProseMirror-separator")) continue;
      if (next.nodeType === Node.TEXT_NODE && !next.nodeValue) continue;
      hasFollowingContent = true;
      break;
    }
    if (hasFollowingContent) break;
  }
  if (hasFollowingContent) {
    return { linePlacement: "mid-line", lineTextRight };
  }
  const singleLine = block.getBoundingClientRect().height / scaleY <= height + 1;
  return {
    linePlacement: singleLine ? "single-line-end" : "wrapped-line-end",
    lineTextRight,
  };
}

function findOuterClipElement(scope: HTMLElement): HTMLElement {
  if (!scope.matches(PROSE_CLIP_SELECTOR)) return scope;
  let el = scope.parentElement;
  while (el && el !== document.body && el !== document.documentElement) {
    const ox = getComputedStyle(el).overflowX;
    if (ox === "hidden" || ox === "clip" || ox === "auto" || ox === "scroll" || ox === "overlay") {
      return el;
    }
    el = el.parentElement;
  }
  return document.documentElement;
}

function setPixels(flag: HTMLElement, key: string, value: number) {
  const px = `${value}px`;
  if (flag.style.getPropertyValue(key) !== px) flag.style.setProperty(key, px);
}

interface MarginFlag extends FlagAnchor {
  readonly right: number;
}

// Keep the original clickable button and its accessible name. Reuse the rail's
// collision handling in document coordinates so scrolling needs no extra work.
// Expand into full nameplates whenever the desktop right margin has room; only
// collapse to a 24px circular avatar when the right margin is too narrow.
function placeMarginFlags(
  items: readonly MarginFlag[],
  origin: number,
  contentHeight: number,
  outerRight: number,
) {
  const positions = layoutMobileCursorRail(
    items.map(({ y, height }, index) => ({
      actorKey: String(index), direction: "in", targetY: y + height / 2 - origin, priority: 0,
    })),
    contentHeight,
    { avatarSize: AVATAR_FLAG_SIZE, topInset: AVATAR_FLAG_SIZE / 2, bottomInset: AVATAR_FLAG_SIZE / 2 },
  );
  for (const position of positions) {
    const { flag, right, x, y } = items[Number(position.actorKey)]!;
    const margin = resolveDesktopMarginMode(right, outerRight, GAP);
    flag.removeAttribute("data-mobile-rail-fallback");
    flag.toggleAttribute("data-margin-docked", true);
    flag.toggleAttribute("data-margin-avatar", margin.mode === "avatar");
    setPixels(flag, "--cursor-flag-limit", margin.limit);
    setPixels(flag, "--cursor-flag-left", margin.left - x);
    setPixels(flag, "--cursor-flag-top", position.y + origin - y);
  }
}

function markMobileRailFallback(flag: HTMLElement) {
  flag.toggleAttribute("data-mobile-rail-fallback", true);
  flag.removeAttribute("data-margin-docked");
  flag.removeAttribute("data-margin-avatar");
}

/** Keep the caret at its text position. Only move and compress the labels inside their visible container. */
function placeRow(
  row: FlagAnchor[],
  left: number,
  width: number,
  scaleX: number,
  topOffsetPx: number | null = null,
) {
  const avail = Math.max(0, Math.floor(width));
  const prevLimits = row.map(({ flag }) => parsePixelLimit(flag.style.getPropertyValue("--cursor-flag-limit")));
  const limits = computeFloatingFlagLimits(
    row.map(({ width: itemWidth }, index) => ({ width: itemWidth, prevLimit: prevLimits[index] })),
    avail,
    GAP,
  );

  // Apply updated limits first; if any flag's limit grew (e.g. a peer left or shrank,
  // or it just emerged from margin-avatar / mobile-rail-fallback), re-read its
  // post-expansion width before computing horizontal offsets so it never overshoots.
  let anyLimitIncreased = false;
  row.forEach(({ flag, wasFallbackHidden }, index) => {
    const limit = limits[index]!;
    const prev = prevLimits[index];
    const wasAvatar = flag.hasAttribute("data-margin-avatar");
    if (wasFallbackHidden || wasAvatar || (prev !== null && limit > prev)) anyLimitIncreased = true;
    flag.removeAttribute("data-mobile-rail-fallback");
    flag.removeAttribute("data-margin-docked");
    flag.removeAttribute("data-margin-avatar");
    if (topOffsetPx !== null) setPixels(flag, "--cursor-flag-top", topOffsetPx);
    else flag.style.removeProperty("--cursor-flag-top");
    setPixels(flag, "--cursor-flag-limit", limit);
  });

  const measuredWidths = anyLimitIncreased
    ? row.map(({ flag }) => flag.getBoundingClientRect().width / scaleX)
    : row.map(({ width: itemWidth }) => itemWidth);

  const leftOffsets = packFloatingFlagOffsets(
    row.map(({ x }, index) => ({ x, width: measuredWidths[index]! })),
    limits,
    left,
    avail,
    GAP,
  );

  row.forEach(({ flag }, index) => {
    setPixels(flag, "--cursor-flag-left", leftOffsets[index] ?? 0);
  });
}

interface FloatingFlagScopeRegistration {
  count: number;
  readonly schedule: () => void;
  readonly destroy: () => void;
}

const FLOATING_FLAG_SCOPE_ATTR = "data-floating-cursor-scope";
const activeFloatingFlagScopes = new WeakMap<HTMLElement, FloatingFlagScopeRegistration>();

function hasEnclosingFloatingFlagScope(scope: HTMLElement): boolean {
  for (let parent = scope.parentElement; parent; parent = parent.parentElement) {
    if (activeFloatingFlagScopes.has(parent)) return true;
  }
  return false;
}

function syncNestedFloatingFlagScopes(enclosingScope: HTMLElement): void {
  const nested = enclosingScope.querySelectorAll?.<HTMLElement>(`[${FLOATING_FLAG_SCOPE_ATTR}="true"]`);
  if (!nested) return;
  for (const childScope of nested) {
    if (childScope === enclosingScope) continue;
    activeFloatingFlagScopes.get(childScope)?.schedule();
  }
}

/**
 * One read pass per surface, including portal and Yjs widgets. The live
 * collection avoids walking the document when there are no collaborators.
 * Don't observe style writes or schedule work on ordinary vertical scroll.
 */
export function observeFloatingCursorFlags(scope: HTMLElement): () => void {
  const createRelease = (entry: FloatingFlagScopeRegistration) => {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      entry.count -= 1;
      if (entry.count > 0) return;
      if (activeFloatingFlagScopes.get(scope) === entry) {
        activeFloatingFlagScopes.delete(scope);
      }
      scope.removeAttribute?.(FLOATING_FLAG_SCOPE_ATTR);
      entry.destroy();
      syncNestedFloatingFlagScopes(scope);
    };
  };

  const existing = activeFloatingFlagScopes.get(scope);
  if (existing) {
    existing.count += 1;
    return createRelease(existing);
  }

  const motion = createCursorFlagMotion(scope);
  const flags = scope.getElementsByClassName("ProseMirror-yjs-cursor-label");
  let frame = 0;
  const observed = new Set<HTMLElement>();
  const observedContainers = new Set<Element>();
  const releaseObserved = () => {
    motion.clear();
    for (const flag of observed) resize.unobserve(flag);
    observed.clear();
    for (const container of observedContainers) resize.unobserve(container);
    observedContainers.clear();
  };
  const layout = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (hasEnclosingFloatingFlagScope(scope)) {
      releaseObserved();
      return;
    }
    for (const flag of observed) {
      if (scope.contains(flag)) continue;
      resize.unobserve(flag);
      observed.delete(flag);
    }
    if (!flags.length) {
      motion.clear();
      for (const container of observedContainers) {
        resize.unobserve(container);
        observedContainers.delete(container);
      }
      return;
    }
    const bounds = scope.getBoundingClientRect();
    const scaleX = scope.offsetWidth > 0 ? (bounds.width / scope.offsetWidth || 1) : 1;
    const scaleY = scope.offsetHeight > 0 ? (bounds.height / scope.offsetHeight || 1) : 1;
    const scopeInset = scope.matches(PROSE_CLIP_SELECTOR) ? 0 : GAP;
    const left = Math.ceil(bounds.left / scaleX + scope.clientLeft + scopeInset);
    const right = Math.floor(bounds.left / scaleX + scope.clientLeft + scope.clientWidth - scopeInset);
    if (right <= left) return motion.clear();
    motion.beforeLayout();

    const outerScope = findOuterClipElement(scope);
    const outerRect = outerScope === scope ? bounds : outerScope.getBoundingClientRect();
    const outerRight = outerScope === document.documentElement
      ? Math.floor(outerScope.clientWidth / scaleX) - GAP
      : Math.floor(outerRect.left / scaleX + outerScope.clientLeft + outerScope.clientWidth) - GAP;

    const mobileRailHost = scope.closest<HTMLElement>('[data-mobile-cursor-rail="true"]');
    const isMobileRail = Boolean(mobileRailHost)
      || (typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(max-width: 767px)").matches);

    const rows: { clip: Element | null; flags: FlagAnchor[]; left: number; width: number }[] = [];
    const activeContainers = new Set<Element>();
    if (outerScope !== scope && outerScope !== document.documentElement) activeContainers.add(outerScope);

    for (const flag of Array.from(flags)) {
      const caret = flag.parentElement;
      if (!(flag instanceof HTMLElement) || !caret?.hasAttribute("data-working-cursor-caret")) continue;
      if (!observed.has(flag)) {
        observed.add(flag);
        resize.observe(flag);
      }
      const rect = caret.getBoundingClientRect();
      if (!rect.height) continue;
      const wasFallbackHidden = flag.hasAttribute("data-mobile-rail-fallback");
      const flagRect = flag.getBoundingClientRect();
      if (!wasFallbackHidden && !flagRect.width && !flagRect.height) continue;
      const { dx, dy } = readActiveGlideOffset(caret);
      const x = rect.left / scaleX - dx;
      const y = rect.top / scaleY - dy;
      const height = rect.height / scaleY;
      const lineInfo = inspectCaretLine(caret, x, y, height, scaleX, scaleY);
      const entry: FlagAnchor = {
        flag,
        x,
        y,
        height,
        width: flagRect.width / scaleX,
        linePlacement: lineInfo.linePlacement,
        lineTextRight: lineInfo.lineTextRight,
        wasFallbackHidden,
      };
      const resolved = resolveCaretBounds(caret, scope, left, right, scaleX);
      for (const container of resolved.containers) activeContainers.add(container);
      const row = rows.find(line => line.clip === resolved.clip && Math.abs(line.flags[0]!.y - y) < 4);
      if (row) {
        row.flags.push(entry);
      } else if (resolved.width > 0) {
        rows.push({ clip: resolved.clip, flags: [entry], left: resolved.left, width: resolved.width });
      }
    }
    for (const container of observedContainers) {
      if (activeContainers.has(container)) continue;
      resize.unobserve(container);
      observedContainers.delete(container);
    }
    for (const container of activeContainers) {
      if (observedContainers.has(container)) continue;
      observedContainers.add(container);
      resize.observe(container);
    }

    const animate = () => motion.update(rows.flatMap(row => row.flags), mobileRailHost, scaleX, scaleY);
    if (isMobileRail) {
      const suggestionEl = outerScope.querySelector<HTMLElement>('[data-testid="page-suggestions"]');
      const suggestionBox = suggestionEl ? suggestionEl.getBoundingClientRect() : null;
      const suggestionTop = suggestionBox ? suggestionBox.top / scaleY : null;
      const suggestionBottom = suggestionBox ? suggestionBox.bottom / scaleY : null;
      const suggestionLeft = suggestionBox ? suggestionBox.left / scaleX - GAP : null;

      const fallbackFlags: HTMLElement[] = [];
      const fallbackYs: number[] = [];
      const candidates: {
        readonly flags: FlagAnchor[];
        readonly start: number;
        readonly rowRight: number;
        readonly isCardOrScroll: boolean;
        readonly yCenter: number;
        readonly lineCenterOffset: number;
        readonly maxRightClamp: number | null;
      }[] = [];

      for (const row of rows) {
        const prose = row.clip ?? scope;
        const isCardOrScroll = !prose.matches(".page-document, [data-message-row-content], [data-cursor-bounds='prose']")
          || Boolean(prose.closest(`${SCROLL_CLIP_SELECTOR}, ${CARD_CLIP_SELECTOR}`));
        const rowRight = row.left + row.width;
        const start = Math.ceil(Math.max(
          row.left,
          ...row.flags.map(item => Math.max(item.x + 6.5, item.lineTextRight + GAP)),
        ));
        const yCenter = row.flags[0]!.y + row.flags[0]!.height / 2;
        const overlapsSuggestion = suggestionTop !== null && suggestionBottom !== null
          && yCenter >= suggestionTop - 14 && yCenter <= suggestionBottom + 14;
        const maxRightClamp = overlapsSuggestion ? suggestionLeft : null;
        const initial = decideMobileInlineRow({
          start,
          rowRight,
          outerRight,
          flagCount: row.flags.length,
          isCardOrScroll,
          reserveRail: false,
          maxRightClamp,
          gap: GAP,
        });
        if (!initial.inline) {
          for (const item of row.flags) {
            fallbackFlags.push(item.flag);
            fallbackYs.push(item.y + item.height / 2);
          }
        } else {
          candidates.push({
            flags: row.flags,
            start,
            rowRight,
            isCardOrScroll,
            yCenter,
            lineCenterOffset: Math.round(row.flags[0]!.height / 2),
            maxRightClamp,
          });
        }
      }

      for (const candidate of candidates) {
        const nearFallback = fallbackYs.some(fy => Math.abs(fy - candidate.yCenter) < 32);
        const decision = decideMobileInlineRow({
          start: candidate.start,
          rowRight: candidate.rowRight,
          outerRight,
          flagCount: candidate.flags.length,
          isCardOrScroll: candidate.isCardOrScroll,
          reserveRail: nearFallback,
          maxRightClamp: candidate.maxRightClamp,
          gap: GAP,
        });
        if (decision.inline) {
          placeRow(
            candidate.flags,
            candidate.start,
            decision.availRight - candidate.start,
            scaleX,
            candidate.lineCenterOffset,
          );
        } else {
          for (const item of candidate.flags) {
            fallbackFlags.push(item.flag);
          }
        }
      }

      for (const flag of fallbackFlags) markMobileRailFallback(flag);
      animate();
      return;
    }

    const margin: MarginFlag[] = [];
    for (const row of rows) {
      // Cards and horizontal scrollports have their own clipping boundary.
      const prose = row.clip ?? scope;
      if (!prose.matches(".page-document, [data-message-row-content], [data-cursor-bounds='prose']") ||
          prose.closest(`${SCROLL_CLIP_SELECTOR}, ${CARD_CLIP_SELECTOR}`)) {
        const isStrip = prose.matches("[data-working-cursor-strip]")
          || row.flags.every(item => Boolean(item.flag.parentElement?.parentElement?.matches("[data-working-cursor-strip]")));
        const start = isStrip
          ? Math.ceil(Math.max(row.left, ...row.flags.map(item => item.x + 6.5)))
          : row.left;
        placeRow(row.flags, start, Math.max(0, row.left + row.width - start), scaleX, null);
        continue;
      }
      const rowRight = row.left + row.width;
      const allSingleLineEnd = row.flags.every(item => item.linePlacement === "single-line-end");
      if (allSingleLineEnd) {
        const start = Math.ceil(Math.max(row.left, ...row.flags.map(item => item.x + 6.5)));
        if (cursorRowFlagLimit(Math.max(0, rowRight - start), row.flags.length, GAP) >= MIN_LABEL_WIDTH) {
          placeRow(row.flags, start, rowRight - start, scaleX, null);
          continue;
        }
      }
      // Wrapped lines and mid-line carets: never float into the preceding line, but if
      // clear blank space exists to the right of ALL ink on this line (`lineTextRight + GAP`
      // through `outerRight`), expand full nameplates directly there centered on the line.
      // Only fall back to the vertical right-margin stack when this line is full or crowded.
      const clearLeft = Math.ceil(Math.max(
        row.left,
        ...row.flags.map(item => Math.max(item.x + 6.5, item.lineTextRight + GAP)),
      ));
      const freeRight = Math.max(0, outerRight - clearLeft);
      if (clearLeft < rowRight && cursorRowFlagLimit(freeRight, row.flags.length, GAP) >= MIN_MARGIN_LABEL_WIDTH) {
        placeRow(row.flags, clearLeft, freeRight, scaleX, Math.round(row.flags[0]!.height / 2));
      } else {
        for (const item of row.flags) margin.push({ ...item, right: rowRight });
      }
    }
    if (margin.length) {
      placeMarginFlags(margin, bounds.top / scaleY - scope.scrollTop, scope.scrollHeight, outerRight);
    }
    animate();
  };
  const schedule = () => {
    if (hasEnclosingFloatingFlagScope(scope)) {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      releaseObserved();
      return;
    }
    if (!frame && (observed.size || flags.length)) frame = requestAnimationFrame(layout);
  };
  const resize = new ResizeObserver(entries => {
    if (entries.some(({ target }) => !motion.moving(target))) schedule();
  });
  resize.observe(scope);
  let observing = true;
  const mutations = new MutationObserver(records => {
    if (hasEnclosingFloatingFlagScope(scope)) {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      releaseObserved();
      return;
    }
    // A cross-block move can replace a widget without changing the count.
    const replaced = flags.length !== observed.size || Array.from(observed).some(flag => !scope.contains(flag));
    const changedLabel = flags.length && records.some(({ target }) =>
      (target instanceof Element ? target : target.parentElement)?.closest("[data-working-cursor-flag]"),
    );
    // Let the caret's layout effect start its glide, then pack before paint.
    if (replaced || changedLabel) queueMicrotask(() => { if (observing) layout(); });
    else schedule();
  });
  mutations.observe(scope, { childList: true, characterData: true, subtree: true });
  const onScroll = (event: Event) => {
    if (event.target instanceof Element && event.target.matches(SCROLL_CLIP_SELECTOR)) schedule();
  };
  scope.addEventListener("scroll", onScroll, { capture: true, passive: true });
  const registration: FloatingFlagScopeRegistration = {
    count: 1,
    schedule,
    destroy: () => {
      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
      scope.removeEventListener("scroll", onScroll, true);
      observing = false;
      motion.destroy();
      mutations.disconnect();
      resize.disconnect();
    },
  };
  activeFloatingFlagScopes.set(scope, registration);
  scope.setAttribute?.(FLOATING_FLAG_SCOPE_ATTR, "true");
  syncNestedFloatingFlagScopes(scope);
  schedule();
  return createRelease(registration);
}
