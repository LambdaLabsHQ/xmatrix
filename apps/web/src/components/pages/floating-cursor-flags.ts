import {
  fcfComputeFlagLimits,
  fcfDecideMobileInlineRow,
  fcfParsePixelLimit,
  fcfPlanLayout,
  fcfResolveDesktopMarginMode,
} from "#mbt/component_engines";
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
  const v = fcfParsePixelLimit(raw);
  return v >= 0 ? v : null;
}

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
  return fcfComputeFlagLimits(
    items.map((i) => i.width),
    items.map((i) => i.prevLimit != null && Number.isFinite(i.prevLimit)),
    items.map((i) => (i.prevLimit != null && Number.isFinite(i.prevLimit) ? i.prevLimit : 0)),
    avail,
    gap,
  );
}

export interface FloatingFlagRowInput {
  readonly x: number;
  readonly width: number;
}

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

function resolveCaretBounds(caret: Element, scope: HTMLElement, scopeLeft: number, scopeRight: number, scaleX: number) {
  let clip: Element | null = null;
  const containers: Element[] = [];
  const candidates: BoundingBoxCandidate[] = [];
  for (let node: Element | null = caret.parentElement; node && node !== scope && scope.contains(node); node = node.parentElement) {
    const isScrollOrCard = node.matches(SCROLL_CLIP_SELECTOR) || node.matches(CARD_CLIP_SELECTOR);
    if (isScrollOrCard || node.matches(PROSE_CLIP_SELECTOR)) {
      if (!clip) clip = node;
      containers.push(node);
      const rect = node.getBoundingClientRect();
      candidates.push({ left: rect.left / scaleX, right: rect.right / scaleX, inset: isScrollOrCard ? GAP : 0 });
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

export function resolveDesktopMarginMode(rowRight: number, outerRight: number, gap = GAP): DesktopMarginMode {
  return JSON.parse(fcfResolveDesktopMarginMode(rowRight, outerRight, gap)) as DesktopMarginMode;
}

export interface MobileRowDecision {
  readonly inline: boolean;
  readonly availRight: number;
}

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
  const plan = JSON.parse(fcfDecideMobileInlineRow(JSON.stringify({ ...params, gap }))) as {
    availRight: number;
    width: number;
  };
  const inline = params.flagCount > 0 && cursorRowFlagLimit(plan.width, params.flagCount, gap) >= MIN_MOBILE_LABEL_WIDTH;
  return { inline, availRight: plan.availRight };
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
    if (r.width > 0 && r.height > 0 && yMid >= r.top / scaleY - 2 && yMid <= r.bottom / scaleY + 2) {
      maxRight = Math.max(maxRight, r.right / scaleX);
    }
  };
  const range = block.ownerDocument.createRange();
  const walk = (parent: Node) => {
    for (let child = parent.firstChild; child; child = child.nextSibling) {
      if (child === caret) continue;
      if (child instanceof Element) {
        if (child.matches("[data-working-cursor-caret], .ProseMirror-trailingBreak, .ProseMirror-separator")) continue;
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

function inspectCaretLine(caret: HTMLElement, caretX: number, caretY: number, height: number, scaleX: number, scaleY: number): {
  readonly linePlacement: CaretLinePlacement;
  readonly lineTextRight: number;
} {
  if (caret.parentElement?.matches('[data-cursor-bounds="prose"], [data-block-attached-cursors], [data-working-cursor-strip]')) {
    return { linePlacement: "single-line-end", lineTextRight: caretX };
  }
  const block = caret.closest("p, h1, h2, h3, h4, h5, h6, li");
  if (!block) return { linePlacement: "mid-line", lineTextRight: caretX };
  const lineTextRight = measureCaretLineTextRight(caret, block, caretX, caretY, height, scaleX, scaleY);
  for (let node: Node | null = caret; node && node !== block; node = node.parentNode) {
    for (let next = node.nextSibling; next; next = next.nextSibling) {
      if (next instanceof Element && next.matches("[data-working-cursor-caret], .ProseMirror-trailingBreak, .ProseMirror-separator")) continue;
      if (next.nodeType === Node.TEXT_NODE && !next.nodeValue) continue;
      return { linePlacement: "mid-line", lineTextRight };
    }
  }
  return { linePlacement: block.getBoundingClientRect().height / scaleY <= height + 1 ? "single-line-end" : "wrapped-line-end", lineTextRight };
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

function placeMarginFlags(items: readonly (FlagAnchor & { readonly right: number })[], origin: number, contentHeight: number, outerRight: number) {
  const positions = layoutMobileCursorRail(
    items.map(({ y, height }, index) => ({ actorKey: String(index), direction: "in", targetY: y + height / 2 - origin, priority: 0 })),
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

function placeRow(row: FlagAnchor[], left: number, width: number, scaleX: number, topOffsetPx: number | null = null) {
  const avail = Math.max(0, Math.floor(width));
  const prevLimits = row.map(({ flag }) => parsePixelLimit(flag.style.getPropertyValue("--cursor-flag-limit")));
  const limits = computeFloatingFlagLimits(row.map(({ width: w }, i) => ({ width: w, prevLimit: prevLimits[i] })), avail, GAP);
  let anyLimitIncreased = false;
  row.forEach(({ flag, wasFallbackHidden }, index) => {
    const limit = limits[index]!;
    const prev = prevLimits[index];
    if (wasFallbackHidden || flag.hasAttribute("data-margin-avatar") || (prev !== null && limit > prev)) anyLimitIncreased = true;
    flag.removeAttribute("data-mobile-rail-fallback");
    flag.removeAttribute("data-margin-docked");
    flag.removeAttribute("data-margin-avatar");
    if (topOffsetPx !== null) setPixels(flag, "--cursor-flag-top", topOffsetPx);
    else flag.style.removeProperty("--cursor-flag-top");
    setPixels(flag, "--cursor-flag-limit", limit);
  });
  const measured = anyLimitIncreased ? row.map(({ flag }) => flag.getBoundingClientRect().width / scaleX) : row.map(({ width: w }) => w);
  const leftOffsets = packFloatingFlagOffsets(row.map(({ x }, i) => ({ x, width: measured[i]! })), limits, left, avail, GAP);
  row.forEach(({ flag }, i) => setPixels(flag, "--cursor-flag-left", leftOffsets[i] ?? 0));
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

export function observeFloatingCursorFlags(scope: HTMLElement): () => void {
  const createRelease = (entry: FloatingFlagScopeRegistration) => {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      if ((entry.count -= 1) > 0) return;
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
    if (hasEnclosingFloatingFlagScope(scope)) return releaseObserved();
    for (const flag of observed) {
      if (!scope.contains(flag)) { resize.unobserve(flag); observed.delete(flag); }
    }
    if (!flags.length) {
      motion.clear();
      for (const container of observedContainers) { resize.unobserve(container); observedContainers.delete(container); }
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

    const anchors: FlagAnchor[] = [];
    const flagInputs: Record<string, unknown>[] = [];
    const clipIds = new Map<Element | null, number>();
    const activeContainers = new Set<Element>();
    if (outerScope !== scope && outerScope !== document.documentElement) activeContainers.add(outerScope);

    for (const flag of Array.from(flags)) {
      const caret = flag.parentElement;
      if (!(flag instanceof HTMLElement) || !caret?.hasAttribute("data-working-cursor-caret")) continue;
      if (!observed.has(flag)) { observed.add(flag); resize.observe(flag); }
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
      const entry: FlagAnchor = { flag, x, y, height, width: flagRect.width / scaleX, ...lineInfo, wasFallbackHidden };
      const resolved = resolveCaretBounds(caret, scope, left, right, scaleX);
      for (const container of resolved.containers) activeContainers.add(container);
      let clipId = clipIds.get(resolved.clip);
      if (clipId === undefined) { clipId = clipIds.size; clipIds.set(resolved.clip, clipId); }
      const prose = resolved.clip ?? scope;
      const isCardOrScroll = !prose.matches(".page-document, [data-message-row-content], [data-cursor-bounds='prose']")
        || Boolean(prose.closest(`${SCROLL_CLIP_SELECTOR}, ${CARD_CLIP_SELECTOR}`));
      anchors.push(entry);
      flagInputs.push({
        clipId, x, y, height, width: entry.width, lineTextRight: entry.lineTextRight,
        linePlacement: entry.linePlacement, rowLeft: resolved.left, rowWidth: resolved.width,
        isCardOrScroll, isStrip: prose.matches("[data-working-cursor-strip]"),
        inStrip: Boolean(caret.parentElement?.matches("[data-working-cursor-strip]")),
      });
    }
    for (const c of observedContainers) { if (!activeContainers.has(c)) { resize.unobserve(c); observedContainers.delete(c); } }
    for (const c of activeContainers) { if (!observedContainers.has(c)) { observedContainers.add(c); resize.observe(c); } }

    const suggestionBox = isMobileRail ? outerScope.querySelector<HTMLElement>('[data-testid="page-suggestions"]')?.getBoundingClientRect() ?? null : null;
    const plan = JSON.parse(fcfPlanLayout(JSON.stringify({
      isMobileRail, outerRight, gap: GAP, flags: flagInputs,
      minLabelWidth: MIN_LABEL_WIDTH, minMarginLabelWidth: MIN_MARGIN_LABEL_WIDTH, mobileRailReservePx: MOBILE_RAIL_RESERVE_PX,
      hasSuggestion: Boolean(suggestionBox),
      ...(suggestionBox ? { suggestionTop: suggestionBox.top / scaleY, suggestionBottom: suggestionBox.bottom / scaleY, suggestionLeft: suggestionBox.left / scaleX - GAP } : {}),
    }))) as {
      placeRows: { flagIndices: number[]; left: number; width: number; topOffsetPx?: number }[];
      fallbackFlags: number[];
      marginFlags: { flagIndex: number; right: number }[];
    };

    for (const row of plan.placeRows) {
      if (isMobileRail && !decideMobileInlineRow({ start: row.left, rowRight: row.left + row.width, outerRight: row.left + row.width, flagCount: row.flagIndices.length, isCardOrScroll: true, reserveRail: false, gap: GAP }).inline) {
        plan.fallbackFlags.push(...row.flagIndices);
        continue;
      }
      placeRow(row.flagIndices.map((i) => anchors[i]!), row.left, row.width, scaleX, row.topOffsetPx ?? null);
    }
    for (const i of plan.fallbackFlags) {
      const f = anchors[i]!.flag;
      f.toggleAttribute("data-mobile-rail-fallback", true);
      f.removeAttribute("data-margin-docked");
      f.removeAttribute("data-margin-avatar");
    }
    if (plan.marginFlags.length > 0) {
      placeMarginFlags(
        plan.marginFlags.map(({ flagIndex, right: r }) => ({ ...anchors[flagIndex]!, right: r })),
        bounds.top / scaleY - scope.scrollTop,
        scope.scrollHeight,
        outerRight,
      );
    }
    motion.update(anchors, mobileRailHost, scaleX, scaleY);
  };

  const schedule = () => {
    if (hasEnclosingFloatingFlagScope(scope)) {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      return releaseObserved();
    }
    if (!frame && (observed.size || flags.length)) frame = requestAnimationFrame(layout);
  };
  const resize = new ResizeObserver((entries) => { if (entries.some(({ target }) => !motion.moving(target))) schedule(); });
  resize.observe(scope);
  let observing = true;
  const mutations = new MutationObserver((records) => {
    if (hasEnclosingFloatingFlagScope(scope)) {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      return releaseObserved();
    }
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
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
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
