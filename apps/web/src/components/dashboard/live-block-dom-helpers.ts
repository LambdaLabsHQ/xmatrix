/**
 * Pure DOM helpers shared by the message timeline and LiveBlockEditor without
 * importing ProseMirror into the initial channel bundle.
 */

export function isInlineEditBypassTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      "a, button, input, textarea, select, summary, video, audio, .message-video-attachment, .media-download-progress, [data-inline-edit-bypass], [role='button'], [role='link'], [data-task-checkbox], [data-working-cursor-flag], [data-agent-edit-diff], [contenteditable='true']",
    ),
  );
}

const TAIL_KEYDOWN_BYPASS_SELECTOR =
  "input, textarea, select, [contenteditable='true'], [contenteditable=''], [role='textbox'], [data-live-block-editor], [data-live-block-editor-wrap], [role='dialog'], [role='alertdialog'], [role='menu'], [role='listbox'], [role='combobox']";

/**
 * True when the global channel-level "type anywhere to open tail draft" keydown
 * handler must NOT intercept the keystroke or IME/voice input because focus,
 * the event target, or an already-mounted inline editor owns the input.
 */
export function shouldIgnoreChannelTailKeydown(
  target: EventTarget | null,
  doc: Document | null | undefined = typeof document !== "undefined" ? document : null,
): boolean {
  const targetEl = target instanceof Element ? target : null;
  if (targetEl?.closest(TAIL_KEYDOWN_BYPASS_SELECTOR)) return true;
  const activeEl = doc?.activeElement instanceof Element ? doc.activeElement : null;
  if (activeEl?.closest(TAIL_KEYDOWN_BYPASS_SELECTOR)) return true;
  if (hasNonEmptyDocumentSelection()) return true;
  if (doc?.querySelector("[role='dialog'], [role='alertdialog'], [data-live-block-editor='edit'][data-live-block-focused='true'], [data-live-block-editor='insert']")) {
    return true;
  }
  return false;
}

/**
 * True when the browser currently has a non-collapsed text selection inside the
 * document (the user dragged to select text, so clicking must NOT hijack into edit mode).
 */
export function hasNonEmptyDocumentSelection(): boolean {
  if (typeof window === "undefined") return false;
  const selection = window.getSelection?.();
  return Boolean(selection && !selection.isCollapsed && selection.toString().length > 0);
}

export interface CapturedReadCaretAnchor {
  readonly offset: number;
  readonly anchorViewportTop: number;
}

const EXCLUDED_PROSE_OFFSET_SELECTOR =
  "[data-flow-embed-slot-key], [data-testid='flow-paragraph-inline-embeds'], [data-inline-comment-slot], [data-page-cursor], [data-working-cursor-flag], [data-memory-embed='true'], [contenteditable='false']";

function caretPositionAtPoint(
  doc: Document,
  clientX: number,
  clientY: number,
): { readonly node: Node; readonly offset: number } | null {
  const docWithPos = doc as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node | null; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  if (typeof docWithPos.caretPositionFromPoint === "function") {
    const pos = docWithPos.caretPositionFromPoint(clientX, clientY);
    if (pos?.offsetNode) return { node: pos.offsetNode, offset: pos.offset };
  }
  if (typeof docWithPos.caretRangeFromPoint === "function") {
    const range = docWithPos.caretRangeFromPoint(clientX, clientY);
    if (range?.startContainer) return { node: range.startContainer, offset: range.startOffset };
  }
  return null;
}

function isInsideExcludedProseOverlay(node: Node, root: HTMLElement): boolean {
  let el: Element | null = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  while (el && el !== root) {
    if (el.matches(EXCLUDED_PROSE_OFFSET_SELECTOR)) return true;
    el = el.parentElement;
  }
  return false;
}

function measureCaretViewportTop(doc: Document, node: Node, offset: number, fallbackY: number): number {
  try {
    const range = doc.createRange();
    if (node.nodeType === Node.TEXT_NODE) {
      const len = node.textContent?.length ?? 0;
      const clamped = Math.max(0, Math.min(offset, len));
      if (len > 0) {
        const start = clamped < len ? clamped : clamped - 1;
        range.setStart(node, start);
        range.setEnd(node, start + 1);
      } else {
        range.setStart(node, 0);
        range.setEnd(node, 0);
      }
    } else {
      const count = node.childNodes.length;
      const clamped = Math.max(0, Math.min(offset, count));
      range.setStart(node, clamped);
      range.setEnd(node, clamped);
    }
    const rect = range.getBoundingClientRect();
    if (rect && (rect.height > 0 || rect.width > 0)) return rect.top;
    const rects = range.getClientRects();
    if (rects.length > 0 && rects[0]!) return rects[0]!.top;
  } catch {
    // Fall back to pointer clientY.
  }
  return fallbackY;
}

function extractPassageVisibleTextBefore(
  passage: HTMLElement,
  targetNode: Node,
  targetOffset: number,
): { readonly before: string; readonly after: string } | null {
  try {
    const beforeRange = passage.ownerDocument.createRange();
    beforeRange.selectNodeContents(passage);
    beforeRange.setEnd(targetNode, targetOffset);
    const afterRange = passage.ownerDocument.createRange();
    afterRange.selectNodeContents(passage);
    afterRange.setStart(targetNode, targetOffset);

    const readClean = (range: Range): string => {
      const frag = range.cloneContents();
      for (const excluded of frag.querySelectorAll(EXCLUDED_PROSE_OFFSET_SELECTOR)) {
        excluded.remove();
      }
      for (const rawEl of frag.querySelectorAll<HTMLElement>("[data-comment-raw-text]")) {
        const raw = rawEl.dataset.commentRawText;
        if (raw) rawEl.textContent = raw;
      }
      return frag.textContent ?? "";
    };
    return { before: readClean(beforeRange), after: readClean(afterRange) };
  } catch {
    return null;
  }
}

/**
 * Pure helper mapping a `(beforeText, afterText)` caret split inside a known
 * Markdown passage slice `[passageStart, passageEnd]` to the exact UTF-16 offset
 * in `markdown`, handling repeated words and inline formatting delimiters.
 */
export function resolveMarkdownCaretOffsetInSlice(
  markdown: string,
  passageStart: number,
  passageEnd: number,
  beforeText: string,
  afterText: string,
): number {
  const start = Math.max(0, Math.min(passageStart, markdown.length));
  const end = Math.max(start, Math.min(passageEnd, markdown.length));
  const slice = markdown.slice(start, end);
  if (!slice) return start;

  // Walk visible characters of `slice` while skipping Markdown syntax markers
  // (`*`, `_`, `~`, `` ` ``, leading heading `# `, blockquote `> `, list `- `, link wrappers)
  // so `beforeText` length maps directly to the exact UTF-16 source position.
  const norm = (s: string) => s.replace(/\s+/gu, " ");
  const targetBefore = norm(beforeText);
  const targetAfter = norm(afterText);

  // Fast path: exact match of `beforeText` + `afterText` context window inside `slice`
  // anchored to the occurrence whose prefix length is closest to `beforeText.length`.
  const beforeTail = beforeText.slice(-24);
  const afterHead = afterText.slice(0, 24);
  const combined = beforeTail + afterHead;
  if (combined.length > 0) {
    const candidates: number[] = [];
    let searchFrom = 0;
    while (searchFrom <= slice.length) {
      const idx = slice.indexOf(combined, searchFrom);
      if (idx < 0) break;
      candidates.push(idx + beforeTail.length);
      searchFrom = idx + 1;
    }
    if (candidates.length === 1) return start + candidates[0]!;
    if (candidates.length > 1) {
      const expectedRatio = (beforeText.length + afterText.length) > 0
        ? beforeText.length / (beforeText.length + afterText.length)
        : 0;
      const expectedIdx = expectedRatio * slice.length;
      let best = candidates[0]!;
      let bestDist = Math.abs(best - expectedIdx);
      for (const candidate of candidates) {
        const dist = Math.abs(candidate - expectedIdx);
        if (dist < bestDist) {
          best = candidate;
          bestDist = dist;
        }
      }
      return start + best;
    }
  }

  // Fallback: match each non-formatting character of `targetBefore` greedily left-to-right in `slice`.
  let sliceIdx = 0;
  let beforeIdx = 0;
  while (sliceIdx < slice.length && beforeIdx < targetBefore.length) {
    const ch = slice[sliceIdx]!;
    const wanted = targetBefore[beforeIdx]!;
    if (ch === wanted || (/\s/u.test(ch) && /\s/u.test(wanted))) {
      sliceIdx += 1;
      beforeIdx += 1;
      continue;
    }
    // Skip inline Markdown syntax characters (`*`, `_`, `` ` ``, `~`, `[`, `]`, `\`).
    if ("*_`~[]\\#>-".includes(ch)) {
      sliceIdx += 1;
      continue;
    }
    // Skip link URL tail `(...url...)` when matching link label text.
    if (ch === "(" && sliceIdx > 0 && slice[sliceIdx - 1] === "]") {
      const closeParen = slice.indexOf(")", sliceIdx + 1);
      if (closeParen > sliceIdx) {
        sliceIdx = closeParen + 1;
        continue;
      }
    }
    sliceIdx += 1;
  }
  if (beforeIdx === targetBefore.length) {
    // If `afterHead` starts immediately after a closing formatting marker, stay before the next visible char.
    if (targetAfter.length > 0 && sliceIdx < slice.length) {
      const firstAfter = targetAfter[0]!;
      if (slice[sliceIdx] !== firstAfter) {
        const lookahead = slice.indexOf(firstAfter, sliceIdx);
        if (lookahead > sliceIdx && lookahead - sliceIdx <= 4) {
          const gap = slice.slice(sliceIdx, lookahead);
          if (/^[*_`~[\]\\]+$/u.test(gap)) {
            return start + lookahead;
          }
        }
      }
    }
    return start + sliceIdx;
  }
  const totalLen = beforeText.length + afterText.length;
  const ratio = totalLen > 0 ? Math.max(0, Math.min(1, beforeText.length / totalLen)) : 0;
  return start + Math.round(ratio * slice.length);
}

/**
 * Resolves a pointer press/click on a Read-mode Markdown container into an exact
 * Markdown UTF-16 offset + clicked character viewport Y synchronously BEFORE
 * switching to Edit mode. Prevents stale screen-coordinate drift and repeated-word
 * ambiguity when embeds or lazy chunks settle.
 */
export function captureReadCaretAnchor(
  container: HTMLElement,
  markdown: string,
  clientX: number,
  clientY: number,
): CapturedReadCaretAnchor | null {
  if (!markdown) return null;
  const doc = container.ownerDocument;
  if (!doc) return null;
  const hit = caretPositionAtPoint(doc, clientX, clientY);
  if (!hit || !container.contains(hit.node) || isInsideExcludedProseOverlay(hit.node, container)) {
    return null;
  }
  const anchorViewportTop = measureCaretViewportTop(doc, hit.node, hit.offset, clientY);
  const el = hit.node.nodeType === Node.ELEMENT_NODE ? (hit.node as Element) : hit.node.parentElement;
  const passage = el?.closest<HTMLElement>("[data-comment-passage]") ?? null;
  if (passage && container.contains(passage)) {
    const rawSpan = passage.dataset.commentPassage ?? "";
    const parts = rawSpan.split(":");
    const passageStart = Number(parts[0]);
    const passageEnd = Number(parts[1]);
    if (Number.isSafeInteger(passageStart) && Number.isSafeInteger(passageEnd) && passageStart >= 0 && passageEnd >= passageStart) {
      const split = extractPassageVisibleTextBefore(passage, hit.node, hit.offset);
      if (split) {
        const offset = resolveMarkdownCaretOffsetInSlice(
          markdown,
          passageStart,
          passageEnd,
          split.before,
          split.after,
        );
        return { offset, anchorViewportTop };
      }
    }
  }
  const split = extractPassageVisibleTextBefore(container, hit.node, hit.offset);
  if (!split) return null;
  const offset = resolveMarkdownCaretOffsetInSlice(markdown, 0, markdown.length, split.before, split.after);
  return { offset, anchorViewportTop };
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

function resolveIntentScope(scope?: Document | null): object {
  return scope ?? (typeof document !== "undefined" ? document : globalThis);
}

/**
 * Records the exact target block/document and character offset at `pointerdown`,
 * before any touch release or layout change can shift a different block/document
 * underneath the pointer.
 */
export function armPointerDownEditIntent(
  intent: Omit<PointerDownEditIntent, "capturedAt">,
  scope?: Document | null,
): void {
  pointerDownEditIntents.set(resolveIntentScope(scope), {
    ...intent,
    capturedAt: Date.now(),
  });
}

export function clearPointerDownEditIntent(scope?: Document | null): void {
  pointerDownEditIntents.delete(resolveIntentScope(scope));
}

/**
 * Returns true when an active fresh `pointerdown` / `touchstart` intent belongs
 * to a DIFFERENT document/block than `expectedTargetKey` (e.g., a collaborative
 * update shifted an embedded Memory window underneath the finger mid-tap).
 */
export function isCrossDocumentPointerIntent(
  expectedTargetKey: string,
  scope?: Document | null,
): boolean {
  const intent = pointerDownEditIntents.get(resolveIntentScope(scope)) ?? null;
  if (!intent) return false;
  if (Date.now() - intent.capturedAt > POINTER_EDIT_INTENT_MAX_AGE_MS) {
    pointerDownEditIntents.delete(resolveIntentScope(scope));
    return false;
  }
  return intent.targetKey !== expectedTargetKey;
}

export type PointerEditConsumeResult =
  | { readonly status: "none" }
  | { readonly status: "cross_target" }
  | { readonly status: "moved" }
  | { readonly status: "matched"; readonly anchor: CapturedReadCaretAnchor | null };

/**
 * Consumes the pending `pointerdown` intent on `click`:
 * - `"cross_target"`: pointer went down on a different block/document than the one receiving `click`
 *   (e.g., an embed shifted under the finger between press and release) -> caller MUST abort edit entry!
 * - `"moved"`: pointer drifted > 8px (scroll/drag gesture) -> caller MUST yield to user!
 * - `"matched"`: same target block & clean tap -> use the `pointerdown`-captured character offset!
 * - `"none"`: no prior pointerdown (e.g., keyboard/synthetic click).
 */
/** @testonly */
export function consumePointerDownEditIntent(
  expectedTargetKey: string,
  clientX: number,
  clientY: number,
  scope?: Document | null,
): PointerEditConsumeResult {
  const owner = resolveIntentScope(scope);
  const intent = pointerDownEditIntents.get(owner) ?? null;
  pointerDownEditIntents.delete(owner);
  if (!intent) return { status: "none" };
  if (Date.now() - intent.capturedAt > POINTER_EDIT_INTENT_MAX_AGE_MS) {
    return { status: "none" };
  }
  if (intent.targetKey !== expectedTargetKey) {
    return { status: "cross_target" };
  }
  const dx = clientX - intent.clientX;
  const dy = clientY - intent.clientY;
  if (Math.hypot(dx, dy) > POINTER_EDIT_INTENT_MAX_MOVE_PX) {
    return { status: "moved" };
  }
  return { status: "matched", anchor: intent.anchor };
}

export type ClickEditCaretResolution =
  | { readonly action: "abort" }
  | { readonly action: "open"; readonly caret: { readonly kind: "offset"; readonly offset: number; readonly anchorViewportTop: number } | { readonly kind: "coords"; readonly left: number; readonly top: number } };

/**
 * Resolves a click on a Read-mode Markdown block against the armed `pointerdown`
 * edit intent, returning `{ action: "abort" }` on cross-document hijack or drag,
 * or `{ action: "open", caret }` with the exact pointerdown-locked character offset.
 */
export function resolveClickEditCaretTarget(
  expectedTargetKey: string,
  container: HTMLElement,
  markdown: string,
  clientX: number,
  clientY: number,
): ClickEditCaretResolution {
  const pointerIntent = consumePointerDownEditIntent(expectedTargetKey, clientX, clientY, container.ownerDocument);
  if (pointerIntent.status === "cross_target" || pointerIntent.status === "moved") {
    return { action: "abort" };
  }
  const resolvedAnchor = pointerIntent.status === "matched"
    ? pointerIntent.anchor
    : captureReadCaretAnchor(container, markdown, clientX, clientY);
  if (resolvedAnchor) {
    return {
      action: "open",
      caret: {
        kind: "offset",
        offset: resolvedAnchor.offset,
        anchorViewportTop: resolvedAnchor.anchorViewportTop,
      },
    };
  }
  return { action: "open", caret: { kind: "coords", left: clientX, top: clientY } };
}
