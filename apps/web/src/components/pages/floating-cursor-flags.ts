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
const INLINE_PROSE_SELECTOR = ".page-document, [data-message-row-content], [data-cursor-bounds='prose']";
const SKIP_SIBLING_SELECTOR = "[data-working-cursor-caret], .ProseMirror-trailingBreak, .ProseMirror-separator";

function parsePixelLimit(raw: string): number | null {
  if (!raw) return null;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Computes per-flag horizontal width ceilings (px) for a single line of colliding cursor flags. */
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
    return prevLimit != null && Number.isFinite(prevLimit) && measured >= prevLimit - 1 ? avail : measured;
  });
  const order = items.map((_, index) => index).sort((a, b) => demands[a]! - demands[b]! || a - b);
  const limits = Array.from({ length: count }, () => baseLimit);
  let remainingWidth = avail;
  let remainingCount = count;

  for (const index of order) {
    const share = cursorRowFlagLimit(remainingWidth, remainingCount, gap);
    const demand = demands[index]!;
    limits[index] = demand <= share ? Math.max(baseLimit, share) : share;
    remainingWidth = Math.max(0, remainingWidth - Math.min(demand, share) - gap);
    remainingCount -= 1;
  }
  return limits;
}

export interface FloatingFlagRowInput {
  readonly x: number;
  readonly width: number;
}

/** Computes per-flag `--cursor-flag-left` offsets so colliding flags stay strictly inside `[left, left + availWidth]`. */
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

/** Intersects `[scopeLeft, scopeRight]` with enclosing container boxes via Z3-verified `cursorIntersectSpan`. */
export function resolveConstrainedRowSpan(
  scopeLeft: number,
  scopeRight: number,
  containers: readonly BoundingBoxCandidate[],
): { readonly left: number; readonly right: number; readonly width: number } {
  let left = Math.ceil(scopeLeft);
  let right = Math.floor(scopeRight);
  for (const box of containers) {
    const span = cursorIntersectSpan(left, right, Math.ceil(box.left), Math.floor(box.right), box.inset);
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
) {
  let clip: Element | null = null;
  const containers: Element[] = [];
  const candidates: BoundingBoxCandidate[] = [];
  for (let node = caret.parentElement; node && node !== scope && scope.contains(node); node = node.parentElement) {
    const isScrollOrCard = node.matches(SCROLL_CLIP_SELECTOR) || node.matches(CARD_CLIP_SELECTOR);
    if (isScrollOrCard || node.matches(PROSE_CLIP_SELECTOR)) {
      clip ??= node;
      containers.push(node);
      const rect = node.getBoundingClientRect();
      candidates.push({
        left: rect.left / scaleX,
        right: rect.right / scaleX,
        inset: isScrollOrCard ? GAP : 0,
      });
    }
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

/** Chooses full nameplate vs 24px circular avatar when docking a collaborator in the desktop right margin. */
export function resolveDesktopMarginMode(rowRight: number, outerRight: number, gap = GAP): DesktopMarginMode {
  const marginLeft = rowRight + gap;
  const avail = Math.max(0, Math.floor(outerRight - marginLeft));
  if (avail >= MIN_MARGIN_LABEL_WIDTH) return { mode: "label", limit: avail, left: marginLeft };
  return {
    mode: "avatar",
    limit: AVATAR_FLAG_SIZE,
    left: avail >= AVATAR_FLAG_SIZE ? marginLeft : Math.max(rowRight, Math.floor(outerRight - AVATAR_FLAG_SIZE)),
  };
}

export interface MobileRowDecision {
  readonly inline: boolean;
  readonly availRight: number;
}

/** Decides whether a mobile line-end group of cursor flags fits inline without overlapping text or the rail. */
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
  const inline = params.flagCount > 0
    && cursorRowFlagLimit(Math.max(0, availRight - params.start), params.flagCount, gap) >= MIN_MOBILE_LABEL_WIDTH;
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
    if (yMid >= r.top / scaleY - 2 && yMid <= r.bottom / scaleY + 2) {
      maxRight = Math.max(maxRight, r.right / scaleX);
    }
  };
  const range = block.ownerDocument.createRange();
  const walk = (parent: Node) => {
    for (let child = parent.firstChild; child; child = child.nextSibling) {
      if (child === caret) continue;
      if (child instanceof Element) {
        if (child.matches(SKIP_SIBLING_SELECTOR)) continue;
        if (child !== block && child.matches("ul, ol, p, blockquote, pre, table")) continue;
        if (child.childNodes.length > 0 && !child.matches("img, svg, input, button, br")) walk(child);
        else recordRect(child.getBoundingClientRect());
      } else if (child.nodeType === Node.TEXT_NODE && child.nodeValue) {
        range.selectNodeContents(child);
        for (const r of Array.from(range.getClientRects())) recordRect(r);
      }
    }
  };
  walk(block);
  range.detach?.();
  return maxRight;
}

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
  for (let node: Node | null = caret; node && node !== block; node = node.parentNode) {
    for (let next = node.nextSibling; next; next = next.nextSibling) {
      if (next instanceof Element && next.matches(SKIP_SIBLING_SELECTOR)) continue;
      if (next.nodeType === Node.TEXT_NODE && !next.nodeValue) continue;
      return { linePlacement: "mid-line", lineTextRight };
    }
  }
  const singleLine = block.getBoundingClientRect().height / scaleY <= height + 1;
  return { linePlacement: singleLine ? "single-line-end" : "wrapped-line-end", lineTextRight };
}

function findOuterClipElement(scope: HTMLElement): HTMLElement {
  if (!scope.matches(PROSE_CLIP_SELECTOR)) return scope;
  for (let el = scope.parentElement; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const ox = getComputedStyle(el).overflowX;
    if (ox === "hidden" || ox === "clip" || ox === "auto" || ox === "scroll" || ox === "overlay") return el;
  }
  return document.documentElement;
}

function setPixels(flag: HTMLElement, key: string, value: number) {
  const px = `${value}px`;
  if (flag.style.getPropertyValue(key) !== px) flag.style.setProperty(key, px);
}

const clearRowWidthStart = (rowLeft: number, items: readonly FlagAnchor[]) =>
  Math.ceil(Math.max(rowLeft, ...items.map((item) => Math.max(item.x + 6.5, item.lineTextRight + GAP))));

const isRowCardOrScroll = (prose: Element) =>
  !prose.matches(INLINE_PROSE_SELECTOR) || Boolean(prose.closest(`${SCROLL_CLIP_SELECTOR}, ${CARD_CLIP_SELECTOR}`));

interface MarginFlag extends FlagAnchor {
  readonly right: number;
}

function placeMarginFlags(
  items: readonly MarginFlag[],
  origin: number,
  contentHeight: number,
  outerRight: number,
) {
  const positions = layoutMobileCursorRail(
    items.map(({ y, height }, index) => ({
      actorKey: String(index),
      direction: "in",
      targetY: y + height / 2 - origin,
      priority: 0,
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

  let anyLimitIncreased = false;
  row.forEach(({ flag, wasFallbackHidden }, index) => {
    const limit = limits[index]!;
    const prev = prevLimits[index];
    if (wasFallbackHidden || flag.hasAttribute("data-margin-avatar") || (prev !== null && limit > prev)) {
      anyLimitIncreased = true;
    }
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
  row.forEach(({ flag }, index) => setPixels(flag, "--cursor-flag-left", leftOffsets[index] ?? 0));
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
    if (childScope !== enclosingScope) activeFloatingFlagScopes.get(childScope)?.schedule();
  }
}

/**
 * One read pass per surface, including portal and Yjs widgets. The live collection
 * avoids walking the document when there are no collaborators.
 */
export function observeFloatingCursorFlags(scope: HTMLElement): () => void {
  const createRelease = (entry: FloatingFlagScopeRegistration) => {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      entry.count -= 1;
      if (entry.count > 0) return;
      if (activeFloatingFlagScopes.get(scope) === entry) activeFloatingFlagScopes.delete(scope);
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

  const cancelFrame = () => {
    if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
  const clearObservedSet = <T extends Element>(set: Set<T>) => {
    for (const el of set) resize.unobserve(el);
    set.clear();
  };
  const yieldIfEnclosed = (): boolean => {
    if (!hasEnclosingFloatingFlagScope(scope)) return false;
    cancelFrame();
    motion.clear();
    clearObservedSet(observed);
    clearObservedSet(observedContainers);
    return true;
  };

  const layout = () => {
    cancelFrame();
    if (yieldIfEnclosed()) return;
    for (const flag of observed) {
      if (!scope.contains(flag)) {
        resize.unobserve(flag);
        observed.delete(flag);
      }
    }
    if (!flags.length) {
      motion.clear();
      clearObservedSet(observedContainers);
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
      const entry: FlagAnchor = {
        flag,
        x,
        y,
        height,
        width: flagRect.width / scaleX,
        ...inspectCaretLine(caret, x, y, height, scaleX, scaleY),
        wasFallbackHidden,
      };
      const resolved = resolveCaretBounds(caret, scope, left, right, scaleX);
      for (const container of resolved.containers) activeContainers.add(container);
      const row = rows.find((line) => line.clip === resolved.clip && Math.abs(line.flags[0]!.y - y) < 4);
      if (row) row.flags.push(entry);
      else if (resolved.width > 0) rows.push({
        clip: resolved.clip,
        flags: [entry],
        left: resolved.left,
        width: resolved.width,
      });
    }
    for (const container of observedContainers) {
      if (!activeContainers.has(container)) {
        resize.unobserve(container);
        observedContainers.delete(container);
      }
    }
    for (const container of activeContainers) {
      if (!observedContainers.has(container)) {
        observedContainers.add(container);
        resize.observe(container);
      }
    }

    const animate = () => motion.update(rows.flatMap((row) => row.flags), mobileRailHost, scaleX, scaleY);
    if (isMobileRail) {
      const suggestionBox = outerScope.querySelector<HTMLElement>('[data-testid="page-suggestions"]')?.getBoundingClientRect() ?? null;
      const suggestionTop = suggestionBox ? suggestionBox.top / scaleY : null;
      const suggestionBottom = suggestionBox ? suggestionBox.bottom / scaleY : null;
      const suggestionLeft = suggestionBox ? suggestionBox.left / scaleX - GAP : null;

      const fallbackFlags: HTMLElement[] = [];
      const fallbackYs: number[] = [];
      const candidates: Array<{
        readonly flags: FlagAnchor[];
        readonly start: number;
        readonly rowRight: number;
        readonly isCardOrScroll: boolean;
        readonly yCenter: number;
        readonly lineCenterOffset: number;
        readonly maxRightClamp: number | null;
      }> = [];

      for (const row of rows) {
        const isCardOrScroll = isRowCardOrScroll(row.clip ?? scope);
        const rowRight = row.left + row.width;
        const start = clearRowWidthStart(row.left, row.flags);
        const yCenter = row.flags[0]!.y + row.flags[0]!.height / 2;
        const maxRightClamp = suggestionTop !== null && suggestionBottom !== null
          && yCenter >= suggestionTop - 14 && yCenter <= suggestionBottom + 14
          ? suggestionLeft
          : null;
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
        const decision = decideMobileInlineRow({
          start: candidate.start,
          rowRight: candidate.rowRight,
          outerRight,
          flagCount: candidate.flags.length,
          isCardOrScroll: candidate.isCardOrScroll,
          reserveRail: fallbackYs.some((fy) => Math.abs(fy - candidate.yCenter) < 32),
          maxRightClamp: candidate.maxRightClamp,
          gap: GAP,
        });
        if (decision.inline) {
          placeRow(candidate.flags, candidate.start, decision.availRight - candidate.start, scaleX, candidate.lineCenterOffset);
        } else {
          for (const item of candidate.flags) fallbackFlags.push(item.flag);
        }
      }

      for (const flag of fallbackFlags) {
        flag.toggleAttribute("data-mobile-rail-fallback", true);
        flag.removeAttribute("data-margin-docked");
        flag.removeAttribute("data-margin-avatar");
      }
      animate();
      return;
    }

    const margin: MarginFlag[] = [];
    for (const row of rows) {
      const prose = row.clip ?? scope;
      const rowRight = row.left + row.width;
      if (isRowCardOrScroll(prose)) {
        const isStrip = prose.matches("[data-working-cursor-strip]")
          || row.flags.every((item) => Boolean(item.flag.parentElement?.parentElement?.matches("[data-working-cursor-strip]")));
        const start = isStrip ? Math.ceil(Math.max(row.left, ...row.flags.map((item) => item.x + 6.5))) : row.left;
        placeRow(row.flags, start, Math.max(0, rowRight - start), scaleX, null);
        continue;
      }
      if (row.flags.every((item) => item.linePlacement === "single-line-end")) {
        const start = Math.ceil(Math.max(row.left, ...row.flags.map((item) => item.x + 6.5)));
        if (cursorRowFlagLimit(Math.max(0, rowRight - start), row.flags.length, GAP) >= MIN_LABEL_WIDTH) {
          placeRow(row.flags, start, rowRight - start, scaleX, null);
          continue;
        }
      }
      const clearLeft = clearRowWidthStart(row.left, row.flags);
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
    if (yieldIfEnclosed()) return;
    if (!frame && (observed.size || flags.length)) frame = requestAnimationFrame(layout);
  };
  const resize = new ResizeObserver((entries) => {
    if (entries.some(({ target }) => !motion.moving(target))) schedule();
  });
  resize.observe(scope);
  let observing = true;
  const mutations = new MutationObserver((records) => {
    if (yieldIfEnclosed()) return;
    const replaced = flags.length !== observed.size || Array.from(observed).some((flag) => !scope.contains(flag));
    const changedLabel = flags.length && records.some(({ target }) =>
      (target instanceof Element ? target : target.parentElement)?.closest("[data-working-cursor-flag]"),
    );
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
      cancelFrame();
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
