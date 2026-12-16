import { cursorIntersectSpan, cursorRowFlagLimit } from "@xmatrix/core-mbt";
import { layoutMobileCursorRail } from "../dashboard/mobile-cursor-rail-layout";
import { readActiveGlideOffset } from "../dashboard/use-working-cursor";
import { layoutOffscreenCursorOffsets } from "../dashboard/working-cursor-state";

interface FlagAnchor {
  readonly flag: HTMLElement;
  readonly x: number;
  readonly y: number;
  readonly height: number;
  readonly atLineEnd: boolean;
  readonly width: number;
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
        left: rect.left,
        right: rect.right,
        inset: isScrollOrCard ? GAP : 0,
      });
    }
    node = node.parentElement;
  }

  const span = resolveConstrainedRowSpan(scopeLeft, scopeRight, candidates);
  return { clip, left: span.left, width: span.width, containers };
}

const AVATAR_FLAG_SIZE = 24;
const MIN_LABEL_WIDTH = 88;

// Only a single line ending at the caret has a clear upper-right corner.
// Wrapped lines put the preceding line of text in the top half of the flag.
// Walk the inline ancestors only, without measuring or scanning the text.
function hasClearLineEnd(caret: HTMLElement, height: number): boolean {
  const block = caret.closest("p, h1, h2, h3, h4, h5, h6, li");
  if (!block || block.getBoundingClientRect().height > height + 1) return false;
  for (let node: Node | null = caret; node && node !== block; node = node.parentNode) {
    for (let next = node.nextSibling; next; next = next.nextSibling) {
      if (next instanceof Element && next.matches("[data-working-cursor-caret], .ProseMirror-trailingBreak, .ProseMirror-separator")) continue;
      if (next.nodeType === Node.TEXT_NODE && !next.nodeValue) continue;
      return false;
    }
  }
  return true;
}

function setPixels(flag: HTMLElement, key: string, value: number) {
  const px = `${value}px`;
  if (flag.style.getPropertyValue(key) !== px) flag.style.setProperty(key, px);
}

interface MarginAvatar extends FlagAnchor {
  readonly right: number;
}

// Keep the original clickable button and its accessible name. Reuse the rail's
// collision handling in document coordinates so scrolling needs no extra work.
function placeMarginAvatars(items: readonly MarginAvatar[], origin: number, contentHeight: number) {
  const positions = layoutMobileCursorRail(
    items.map(({ y, height }, index) => ({
      actorKey: String(index), direction: "in", targetY: y + height / 2 - origin, priority: 0,
    })),
    contentHeight,
    { avatarSize: AVATAR_FLAG_SIZE, topInset: AVATAR_FLAG_SIZE / 2, bottomInset: AVATAR_FLAG_SIZE / 2 },
  );
  for (const position of positions) {
    const { flag, right, x, y } = items[Number(position.actorKey)]!;
    flag.toggleAttribute("data-margin-avatar", true);
    setPixels(flag, "--cursor-flag-limit", AVATAR_FLAG_SIZE);
    setPixels(flag, "--cursor-flag-left", right + GAP - x);
    setPixels(flag, "--cursor-flag-top", position.y + origin - y);
  }
}

/** Keep the caret at its text position. Only move and compress the labels inside their visible container. */
function placeRow(row: FlagAnchor[], left: number, width: number) {
  const avail = Math.max(0, Math.floor(width));
  const prevLimits = row.map(({ flag }) => parsePixelLimit(flag.style.getPropertyValue("--cursor-flag-limit")));
  const limits = computeFloatingFlagLimits(
    row.map(({ width: itemWidth }, index) => ({ width: itemWidth, prevLimit: prevLimits[index] })),
    avail,
    GAP,
  );

  // Apply updated limits first; if any flag's limit grew (e.g. a peer left or shrank),
  // re-read its post-expansion width before computing horizontal offsets so it never
  // overshoots the container's right edge for a frame.
  let anyLimitIncreased = false;
  row.forEach(({ flag }, index) => {
    const limit = limits[index]!;
    const prev = prevLimits[index];
    if (prev !== null && limit > prev) anyLimitIncreased = true;
    if (flag.hasAttribute("data-margin-avatar")) {
      flag.removeAttribute("data-margin-avatar");
      flag.style.removeProperty("--cursor-flag-top");
    }
    setPixels(flag, "--cursor-flag-limit", limit);
  });

  const measuredWidths = anyLimitIncreased
    ? row.map(({ flag }) => flag.getBoundingClientRect().width)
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

/**
 * One read pass per surface, including portal and Yjs widgets. The live
 * collection avoids walking the document when there are no collaborators.
 * Don't observe style writes or schedule work on ordinary vertical scroll.
 */
export function observeFloatingCursorFlags(scope: HTMLElement): () => void {
  const flags = scope.getElementsByClassName("ProseMirror-yjs-cursor-label");
  let frame = 0;
  const observed = new Set<HTMLElement>();
  const observedContainers = new Set<Element>();
  const layout = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    for (const flag of observed) {
      if (scope.contains(flag)) continue;
      resize.unobserve(flag);
      observed.delete(flag);
    }
    if (!flags.length) {
      for (const container of observedContainers) {
        resize.unobserve(container);
        observedContainers.delete(container);
      }
      return;
    }
    const bounds = scope.getBoundingClientRect();
    const scopeInset = scope.matches(PROSE_CLIP_SELECTOR) ? 0 : GAP;
    const left = Math.ceil(bounds.left + scope.clientLeft + scopeInset);
    const right = Math.floor(bounds.left + scope.clientLeft + scope.clientWidth - scopeInset);
    if (right <= left) return;
    const rows: { clip: Element | null; flags: FlagAnchor[]; left: number; width: number }[] = [];
    const activeContainers = new Set<Element>();
    for (const flag of Array.from(flags)) {
      const caret = flag.parentElement;
      if (!(flag instanceof HTMLElement) || !caret?.hasAttribute("data-working-cursor-caret")) continue;
      if (!observed.has(flag)) {
        observed.add(flag);
        resize.observe(flag);
      }
      const rect = caret.getBoundingClientRect();
      if (!rect.height) continue;
      const flagRect = flag.getBoundingClientRect();
      if (!flagRect.width && !flagRect.height) continue;
      const { dx, dy } = readActiveGlideOffset(caret);
      const y = rect.top - dy;
      const entry = {
        flag, x: rect.left - dx, y, height: rect.height, width: flagRect.width,
        atLineEnd: hasClearLineEnd(caret, rect.height),
      };
      const resolved = resolveCaretBounds(caret, scope, left, right);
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
    const margin: MarginAvatar[] = [];
    for (const row of rows) {
      // Cards and horizontal scrollports have their own clipping boundary.
      const prose = row.clip ?? scope;
      if (!prose.matches(".page-document, [data-message-row-content], [data-cursor-bounds='prose']") ||
          prose.closest(`${SCROLL_CLIP_SELECTOR}, ${CARD_CLIP_SELECTOR}`)) {
        placeRow(row.flags, row.left, row.width);
        continue;
      }
      const right = row.left + row.width;
      const start = Math.ceil(Math.max(row.left, ...row.flags.map(item => item.x + 6.5)));
      if (row.flags.every(item => item.atLineEnd) &&
          cursorRowFlagLimit(Math.max(0, right - start), row.flags.length, GAP) >= MIN_LABEL_WIDTH) {
        placeRow(row.flags, start, right - start);
      } else {
        for (const item of row.flags) margin.push({ ...item, right });
      }
    }
    if (margin.length) placeMarginAvatars(margin, bounds.top - scope.scrollTop, scope.scrollHeight);
  };
  const schedule = () => {
    if (!frame && (observed.size || flags.length)) frame = requestAnimationFrame(layout);
  };
  const resize = new ResizeObserver(schedule);
  resize.observe(scope);
  const mutations = new MutationObserver(records => {
    // A label can grow in the same frame as another collaborator appears.
    // Pack them before the next paint, even when a frame is already queued.
    if (flags.length !== observed.size || (flags.length && records.some(({ target }) =>
      (target instanceof Element ? target : target.parentElement)?.closest("[data-working-cursor-flag]"),
    ))) layout();
    else schedule();
  });
  mutations.observe(scope, { childList: true, characterData: true, subtree: true });
  const onScroll = (event: Event) => {
    if (event.target instanceof Element && event.target.matches(SCROLL_CLIP_SELECTOR)) schedule();
  };
  scope.addEventListener("scroll", onScroll, { capture: true, passive: true });
  schedule();
  return () => {
    if (frame) cancelAnimationFrame(frame);
    scope.removeEventListener("scroll", onScroll, true);
    mutations.disconnect();
    resize.disconnect();
  };
}
