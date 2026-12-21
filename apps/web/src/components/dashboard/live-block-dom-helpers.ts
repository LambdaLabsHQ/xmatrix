import { EXCLUDED_PROSE_OFFSET_SELECTOR, readProseFragment } from "../document/document-prose-dom";
import { visibleSourceIndex } from "./reduction-request";

export function isAppleContextMenuCtrlClick(event: { readonly ctrlKey: boolean }): boolean {
  return event.ctrlKey && typeof navigator !== "undefined" && /Mac|iPhone|iPad/iu.test(navigator.platform || navigator.userAgent);
}

const INLINE_EDIT_BYPASS_SELECTOR =
  "a, button, input, textarea, select, summary, video, audio, .message-video-attachment, .media-download-progress, [data-inline-edit-bypass], [role='button'], [role='link'], [data-task-checkbox], [data-working-cursor-flag], [data-agent-edit-diff], [contenteditable='true']";

export function isInlineEditBypassTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(INLINE_EDIT_BYPASS_SELECTOR));
}

const TAIL_KEYDOWN_BYPASS_SELECTOR =
  "input, textarea, select, [contenteditable='true'], [contenteditable=''], [role='textbox'], [data-live-block-editor], [data-live-block-editor-wrap], [role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox'], [role='combobox']";

export function shouldIgnoreChannelTailKeydown(
  target: EventTarget | null,
  doc: Document | null | undefined = typeof document !== "undefined" ? document : null,
): boolean {
  return (target instanceof Element && Boolean(target.closest(TAIL_KEYDOWN_BYPASS_SELECTOR)))
    || (doc?.activeElement instanceof Element && Boolean(doc.activeElement.closest(TAIL_KEYDOWN_BYPASS_SELECTOR)))
    || hasNonEmptyDocumentSelection()
    || Boolean(doc?.querySelector("[role='dialog'], [role='alertdialog'], [data-live-block-editor='edit'][data-live-block-focused='true'], [data-live-block-editor='insert']"));
}

export function hasNonEmptyDocumentSelection(): boolean {
  if (typeof window === "undefined") return false;
  const sel = window.getSelection?.();
  return Boolean(sel && !sel.isCollapsed && sel.toString().length > 0);
}

export interface CapturedReadCaretAnchor {
  readonly offset: number;
  readonly anchorViewportTop: number;
}

function splitScopeRanges(scope: HTMLElement, targetNode: Node, targetOffset: number) {
  try {
    const doc = scope.ownerDocument;
    const before = doc.createRange();
    before.selectNodeContents(scope);
    before.setEnd(targetNode, targetOffset);
    const after = doc.createRange();
    after.selectNodeContents(scope);
    after.setStart(targetNode, targetOffset);
    return { before, after };
  } catch {
    return null;
  }
}

function splitScopeText(scope: HTMLElement, targetNode: Node, targetOffset: number) {
  const ranges = splitScopeRanges(scope, targetNode, targetOffset);
  return ranges && {
    before: readProseFragment(ranges.before.cloneContents(), "offset"),
    after: readProseFragment(ranges.after.cloneContents(), "offset"),
  };
}

function pickNearestOffset(candidates: readonly number[], expectedRatio: number, spanLength: number): number {
  const target = expectedRatio * spanLength;
  return candidates.reduce((best, c) => (Math.abs(c - target) < Math.abs(best - target) ? c : best));
}

export function resolveMarkdownCaretOffsetInSlice(
  markdown: string,
  passageStart: number,
  passageEnd: number,
  beforeText: string,
  afterText: string,
): number {
  const start = Math.max(0, Math.min(passageStart, markdown.length));
  const slice = markdown.slice(start, Math.max(start, Math.min(passageEnd, markdown.length)));
  if (!slice) return start;
  const totalLen = beforeText.length + afterText.length;
  const ratio = totalLen > 0 ? Math.max(0, Math.min(1, beforeText.length / totalLen)) : 0;

  const beforeTail = beforeText.slice(-24);
  const combined = beforeTail + afterText.slice(0, 24);
  if (combined) {
    const hits: number[] = [];
    for (let i = slice.indexOf(combined); i >= 0; i = slice.indexOf(combined, i + 1)) hits.push(i + beforeTail.length);
    if (hits.length > 0) return start + pickNearestOffset(hits, ratio, slice.length);
  }

  const { normalized, starts, ends } = visibleSourceIndex(slice);
  if (!normalized) return start + Math.round(ratio * slice.length);
  const offsetOf = (idx: number) => idx <= 0 ? starts[0]! : idx >= normalized.length ? ends[normalized.length - 1]! : starts[idx]!;
  const normBefore = beforeText.replace(/\s+/gu, " ").trimStart();
  const visTail = normBefore.slice(-24);
  const visCombined = visTail + afterText.replace(/\s+/gu, " ").trimEnd().slice(0, 24);
  if (visCombined) {
    const hits: number[] = [];
    for (let i = normalized.indexOf(visCombined); i >= 0; i = normalized.indexOf(visCombined, i + 1)) hits.push(offsetOf(i + visTail.length));
    if (hits.length > 0) return start + pickNearestOffset(hits, ratio, slice.length);
  }
  const targetBefore = normBefore.trim();
  if (targetBefore && normalized.startsWith(targetBefore)) return start + offsetOf(targetBefore.length);
  return start + offsetOf(Math.round(ratio * normalized.length));
}

export function resolveDomSelectionRangeInMarkdown(
  root: HTMLElement,
  markdown: string,
  range: Range,
): { readonly start: number; readonly end: number } | null {
  const resolveEndpoint = (node: Node, offset: number) => {
    const split = splitScopeRanges(root, node, offset);
    if (!split) throw new Error("invalid range");
    return resolveMarkdownCaretOffsetInSlice(markdown, 0, markdown.length, split.before.toString(), split.after.toString());
  };
  try {
    const start = resolveEndpoint(range.startContainer, range.startOffset);
    const end = resolveEndpoint(range.endContainer, range.endOffset);
    return { start, end: Math.max(start, end) };
  } catch {
    return null;
  }
}

function hitTestReadCaret(container: HTMLElement, clientX: number, clientY: number) {
  const doc = container.ownerDocument as (Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node | null; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  }) | null;
  if (!doc) return null;
  const pos = doc.caretPositionFromPoint?.(clientX, clientY);
  const hit = pos?.offsetNode
    ? { node: pos.offsetNode, offset: pos.offset }
    : (() => { const r = doc.caretRangeFromPoint?.(clientX, clientY); return r?.startContainer ? { node: r.startContainer, offset: r.startOffset } : null; })();
  if (!hit || !container.contains(hit.node)) return null;
  const element = hit.node.nodeType === Node.ELEMENT_NODE ? (hit.node as Element) : hit.node.parentElement;
  for (let el = element; el && el !== container; el = el.parentElement) {
    if (el.matches(EXCLUDED_PROSE_OFFSET_SELECTOR)) return null;
  }
  let anchorViewportTop = clientY;
  try {
    const range = doc.createRange();
    if (hit.node.nodeType === Node.TEXT_NODE) {
      const len = hit.node.textContent?.length ?? 0;
      const clamped = Math.max(0, Math.min(hit.offset, len));
      const s = len > 0 ? (clamped < len ? clamped : clamped - 1) : 0;
      range.setStart(hit.node, s);
      range.setEnd(hit.node, len > 0 ? s + 1 : 0);
    } else {
      const clamped = Math.max(0, Math.min(hit.offset, hit.node.childNodes.length));
      range.setStart(hit.node, clamped);
      range.setEnd(hit.node, clamped);
    }
    const rect = range.getBoundingClientRect();
    anchorViewportTop = rect.height > 0 || rect.width > 0 ? rect.top : (range.getClientRects()[0]?.top ?? clientY);
  } catch { /* fall back to clientY */ }
  return { doc, node: hit.node, offset: hit.offset, anchorViewportTop, element };
}

export function captureReadCaretAnchor(container: HTMLElement, markdown: string, clientX: number, clientY: number): CapturedReadCaretAnchor | null {
  const doc = container.ownerDocument;
  if (!markdown || !doc) return null;
  const cell = doc.elementFromPoint?.(clientX, clientY)?.closest("td, th");
  if (cell && container.contains(cell)) return null;
  const hit = hitTestReadCaret(container, clientX, clientY);
  if (!hit) return null;
  const passage = hit.element?.closest<HTMLElement>("[data-comment-passage]") ?? null;
  if (passage && container.contains(passage)) {
    const [pStart, pEnd] = (passage.dataset.commentPassage ?? "").split(":").map(Number);
    if (Number.isSafeInteger(pStart) && Number.isSafeInteger(pEnd) && pStart! >= 0 && pEnd! >= pStart!) {
      const split = splitScopeText(passage, hit.node, hit.offset);
      if (split) return { offset: resolveMarkdownCaretOffsetInSlice(markdown, pStart!, pEnd!, split.before, split.after), anchorViewportTop: hit.anchorViewportTop };
    }
  }
  const split = splitScopeText(container, hit.node, hit.offset);
  return split && { offset: resolveMarkdownCaretOffsetInSlice(markdown, 0, markdown.length, split.before, split.after), anchorViewportTop: hit.anchorViewportTop };
}

const DIFF_ELIDED_SELECTOR = "[data-testid='memory-diff-elided-toggle']";
const DIFF_NON_LIVE_SELECTOR = "del, [data-testid='memory-diff-elided-toggle'], [data-testid='memory-diff-collapse-context']";

function pruneElidedAndRead(doc: Document, fragment: DocumentFragment, edge: "before" | "after"): { text: string; elided: boolean } {
  const elided = fragment.querySelectorAll(DIFF_ELIDED_SELECTOR);
  if (elided.length > 0) {
    const range = doc.createRange();
    range.selectNodeContents(fragment);
    if (edge === "before") range.setEndAfter(elided[elided.length - 1]!);
    else range.setStartBefore(elided[0]!);
    range.deleteContents();
  }
  for (const node of fragment.querySelectorAll(DIFF_NON_LIVE_SELECTOR)) node.remove();
  return { text: readProseFragment(fragment, "offset"), elided: elided.length > 0 };
}

export function resolveDiffCaretOffsetInMarkdown(
  markdown: string,
  rangeStart: number,
  rangeEnd: number,
  beforeText: string,
  afterText: string,
  options?: { readonly elidedBefore?: boolean },
): number {
  const start = Math.max(0, Math.min(rangeStart, markdown.length));
  const end = Math.max(start, Math.min(rangeEnd, markdown.length));
  if (!options?.elidedBefore) return resolveMarkdownCaretOffsetInSlice(markdown, start, end, beforeText, afterText);
  const slice = markdown.slice(start, end);
  const beforeTail = beforeText.slice(-24);
  const combined = beforeTail + afterText.slice(0, 24);
  const directIdx = combined ? slice.indexOf(combined) : -1;
  if (directIdx >= 0) return start + directIdx + beforeTail.length;
  const afterTrim = afterText.slice(0, 24).trim();
  for (const anchor of [beforeText.slice(0, 24).trim(), beforeText.slice(-16).trim(), afterTrim].filter((s) => s.length >= 2)) {
    const idx = slice.indexOf(anchor);
    if (idx >= 0) {
      return anchor === afterTrim && !beforeText.trim()
        ? start + idx
        : resolveMarkdownCaretOffsetInSlice(markdown, start + idx, end, beforeText, afterText);
    }
  }
  return resolveMarkdownCaretOffsetInSlice(markdown, start, end, beforeText, afterText);
}

export function captureDiffReadCaretAnchor(
  diffBlock: HTMLElement,
  markdown: string,
  clientX: number,
  clientY: number,
  blockRange?: { readonly start: number; readonly end: number } | null,
): CapturedReadCaretAnchor | null {
  if (!markdown) return null;
  const hit = hitTestReadCaret(diffBlock, clientX, clientY);
  if (!hit) return null;
  const cell = hit.element?.closest<HTMLElement>("td, th") ?? null;
  const ranges = splitScopeRanges(cell && diffBlock.contains(cell) ? cell : diffBlock, hit.node, hit.offset);
  if (!ranges) return null;
  const before = pruneElidedAndRead(hit.doc, ranges.before.cloneContents(), "before");
  const after = pruneElidedAndRead(hit.doc, ranges.after.cloneContents(), "after");
  return {
    offset: resolveDiffCaretOffsetInMarkdown(
      markdown, blockRange ? blockRange.start : 0, blockRange ? blockRange.end : markdown.length,
      before.text, after.text, { elidedBefore: before.elided || Boolean(cell) },
    ),
    anchorViewportTop: hit.anchorViewportTop,
  };
}

export interface PointerDownEditIntent {
  readonly targetKey: string;
  readonly anchor: CapturedReadCaretAnchor | null;
  readonly clientX: number;
  readonly clientY: number;
  readonly capturedAt: number;
}

const POINTER_EDIT_INTENT_MAX_AGE_MS = 4_000;
const POINTER_EDIT_INTENT_MAX_MOVE_PX = 8;
const pointerDownEditIntents = new WeakMap<object, PointerDownEditIntent>();
const intentScope = (scope?: Document | null): object => scope ?? (typeof document !== "undefined" ? document : globalThis);

export function armPointerDownEditIntent(intent: Omit<PointerDownEditIntent, "capturedAt">, scope?: Document | null): void {
  pointerDownEditIntents.set(intentScope(scope), { ...intent, capturedAt: Date.now() });
}

export function clearPointerDownEditIntent(scope?: Document | null): void {
  pointerDownEditIntents.delete(intentScope(scope));
}

export function isCrossDocumentPointerIntent(expectedTargetKey: string, scope?: Document | null): boolean {
  const owner = intentScope(scope);
  const intent = pointerDownEditIntents.get(owner);
  if (!intent) return false;
  if (Date.now() - intent.capturedAt > POINTER_EDIT_INTENT_MAX_AGE_MS) { pointerDownEditIntents.delete(owner); return false; }
  return intent.targetKey !== expectedTargetKey;
}

export type PointerEditConsumeResult =
  | { readonly status: "none" }
  | { readonly status: "cross_target" }
  | { readonly status: "moved" }
  | { readonly status: "matched"; readonly anchor: CapturedReadCaretAnchor | null };

/** @testonly */
export function consumePointerDownEditIntent(expectedTargetKey: string, clientX: number, clientY: number, scope?: Document | null): PointerEditConsumeResult {
  const owner = intentScope(scope);
  const intent = pointerDownEditIntents.get(owner);
  pointerDownEditIntents.delete(owner);
  if (!intent || Date.now() - intent.capturedAt > POINTER_EDIT_INTENT_MAX_AGE_MS) return { status: "none" };
  if (intent.targetKey !== expectedTargetKey) return { status: "cross_target" };
  return Math.hypot(clientX - intent.clientX, clientY - intent.clientY) > POINTER_EDIT_INTENT_MAX_MOVE_PX
    ? { status: "moved" }
    : { status: "matched", anchor: intent.anchor };
}

export type ClickEditCaretResolution =
  | { readonly action: "abort" }
  | { readonly action: "open"; readonly caret: { readonly kind: "offset"; readonly offset: number; readonly anchorViewportTop: number } | { readonly kind: "coords"; readonly left: number; readonly top: number } };

export function resolveClickEditCaretTarget(
  expectedTargetKey: string,
  container: HTMLElement,
  markdown: string,
  clientX: number,
  clientY: number,
  captureAnchor: (container: HTMLElement, markdown: string, clientX: number, clientY: number) => CapturedReadCaretAnchor | null = captureReadCaretAnchor,
): ClickEditCaretResolution {
  const intent = consumePointerDownEditIntent(expectedTargetKey, clientX, clientY, container.ownerDocument);
  if (intent.status === "cross_target" || intent.status === "moved") return { action: "abort" };
  const anchor = intent.status === "matched" ? intent.anchor : captureAnchor(container, markdown, clientX, clientY);
  return anchor
    ? { action: "open", caret: { kind: "offset", offset: anchor.offset, anchorViewportTop: anchor.anchorViewportTop } }
    : { action: "open", caret: { kind: "coords", left: clientX, top: clientY } };
}
