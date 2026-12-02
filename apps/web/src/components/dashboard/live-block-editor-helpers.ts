import type { Node as DocNode } from "prosemirror-model";
import { pageDocToMarkdown } from "@xmatrix/protocol/page-document";
import type { InlineMentionCandidate } from "./document-block-controls";

export const LIVE_BLOCK_AUTOCOMMIT_MS = 1_500;
export const LIVE_BLOCK_BROADCAST_THROTTLE_MS = 60;
export const LIVE_BLOCK_KEEPALIVE_MS = 10_000;

export interface MarkdownCursorOffsets {
  readonly markdown: string;
  readonly caretOffset: number;
  readonly selectionStart: number;
  readonly selectionEnd: number;
}

export interface ActiveMentionQuery {
  /** ProseMirror document position where `@` starts. */
  readonly from: number;
  /** ProseMirror document position of the caret. */
  readonly to: number;
  /** Query text immediately after `@`. */
  readonly query: string;
}

/**
 * Maps a character offset in `plainText` (extracted from ProseMirror) onto the
 * corresponding UTF-16 offset in `markdown` by aligning matching characters forward
 * while skipping Markdown syntax tokens (`#`, `*`, `_`, `` ` ``, `[`, etc.).
 */
export function mapPlainOffsetToMarkdown(
  markdown: string,
  plainText: string,
  plainOffset: number,
): number {
  const target = Math.max(0, Math.min(plainOffset, plainText.length));
  if (target === 0) return 0;
  if (target >= plainText.length) return markdown.length;

  let r = 0;
  let v = 0;
  while (v < target && r < markdown.length) {
    if (markdown.charCodeAt(r) === plainText.charCodeAt(v)) {
      r += 1;
      v += 1;
    } else if (plainText.charCodeAt(v) === 10 && markdown.charCodeAt(r) !== 10) {
      v += 1;
    } else {
      r += 1;
    }
  }
  return Math.max(0, Math.min(r, markdown.length));
}

/**
 * Serializes a ProseMirror `pageSchema` document to canonical Markdown and maps
 * ProseMirror `{ from, to, head }` selection positions to strictly valid UTF-16
 * offsets obeying `0 <= caretOffset <= markdown.length` and
 * `0 <= selectionStart <= selectionEnd <= markdown.length`.
 */
export function markdownCursorOffsetsOf(
  doc: DocNode,
  from: number,
  to: number,
  head: number,
): MarkdownCursorOffsets {
  const markdown = pageDocToMarkdown(doc).replace(/\n+$/u, "");
  const fullPlain = doc.textBetween(0, doc.content.size, "\n\n", "\n");
  const safeFrom = Math.max(0, Math.min(from, doc.content.size));
  const safeTo = Math.max(safeFrom, Math.min(to, doc.content.size));
  const safeHead = Math.max(0, Math.min(head, doc.content.size));

  const plainStart = doc.textBetween(0, safeFrom, "\n\n", "\n").length;
  const plainEnd = doc.textBetween(0, safeTo, "\n\n", "\n").length;
  const plainHead = doc.textBetween(0, safeHead, "\n\n", "\n").length;

  const mappedStart = mapPlainOffsetToMarkdown(markdown, fullPlain, plainStart);
  const mappedEnd = Math.max(mappedStart, mapPlainOffsetToMarkdown(markdown, fullPlain, plainEnd));
  const mappedHead = mapPlainOffsetToMarkdown(markdown, fullPlain, plainHead);

  return {
    markdown,
    caretOffset: Math.max(0, Math.min(mappedHead, markdown.length)),
    selectionStart: Math.max(0, Math.min(mappedStart, markdown.length)),
    selectionEnd: Math.max(Math.min(mappedStart, markdown.length), Math.min(mappedEnd, markdown.length)),
  };
}

/**
 * Detects an active `@query` mention trigger immediately before the caret inside a
 * ProseMirror textblock (excluding code blocks and email addresses).
 */
export function detectActiveMentionQuery(doc: DocNode, pos: number): ActiveMentionQuery | null {
  if (pos < 1 || pos > doc.content.size) return null;
  const $pos = doc.resolve(pos);
  if (!$pos.parent.isTextblock || $pos.parent.type.spec.code) return null;
  const blockStart = $pos.start();
  const textBefore = doc.textBetween(blockStart, pos, "\n", "\uFFFC");
  const match = /(?:^|[\s(（[【「『,，;；:：])@([^\s@()[\]{}.,;:!?/\\]{0,40})$/u.exec(textBefore);
  if (!match) return null;
  const query = match[1] ?? "";
  const from = pos - query.length - 1;
  if (from < blockStart) return null;
  return { from, to: pos, query };
}

/** Filters and ranks Channel mention candidates for a given `@query`. */
export function filterMentionCandidates(
  candidates: readonly InlineMentionCandidate[],
  query: string,
  limit = 8,
): readonly InlineMentionCandidate[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return candidates.slice(0, limit);
  const exactPrefix: InlineMentionCandidate[] = [];
  const substring: InlineMentionCandidate[] = [];
  for (const item of candidates) {
    const token = item.token.toLowerCase();
    const label = item.label.toLowerCase();
    if (token.startsWith(needle) || label.startsWith(needle)) {
      exactPrefix.push(item);
    } else if (token.includes(needle) || label.includes(needle)) {
      substring.push(item);
    }
  }
  return [...exactPrefix, ...substring].slice(0, limit);
}

/**
 * True when an HTML click target sits inside an interactive control that should
 * keep its own click behavior instead of opening inline block editing.
 */
export function isInlineEditBypassTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      "a, button, input, textarea, select, summary, [role='button'], [role='link'], [data-working-cursor-flag], [data-agent-edit-diff], [data-document-provenance-bar], [data-block-gap-after], [contenteditable='true']",
    ),
  );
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

/**
 * True when the primary input device is touch/coarse pointer (mobile/tablet) where
 * single tap should show provenance/actions rather than popping up the soft keyboard.
 */
export function isCoarsePointerDevice(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(pointer: coarse)").matches;
}
